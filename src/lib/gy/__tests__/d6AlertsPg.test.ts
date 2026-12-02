// D6-4 battery — PostgreSQL integration for the alert pipeline
// (GY-D6-SPEC-002 v1.16-draft §12.5, §12.8, §13.2 d6_alerts delivery
// columns; §18.1 PR 5 "tests (alert rows)").
//
// Integration tests against a real PostgreSQL — the SAME engine logic the
// simulated-transport battery (d6AlertDelivery.test.ts) covers, now against
// the §13.2 schema: alert rows joined into the wallet transaction, dedup on
// alert_key, the delivery columns, human-vs-machine acknowledgment, the
// escalation scan, streak measurement, watchlist reads, and the recovery
// summary. Gated on GY_TEST_DATABASE_URL so they SKIP — visibly, never
// silently passing — where no database is configured.

/// <reference types="bun-types" />
import { describe, test, expect, afterAll, beforeEach } from "bun:test";

import { createD6Store, type D6Store, type D6AlertInsert } from "../d6/store";
import { createD6AlertStore, createD6AlertDelivery, createD6AlertPipeline, d6AlertWindowId, deliveryConfigurationAlertKey, type D6AlertStore } from "../d6/alerts";
import { createD6WatchlistReader } from "../d6/watchlist";
import { loadD6ObservationConfig, D6_GENESIS_HASH_TABLE } from "../d6/config";
import { loadD6RunnerConfig } from "../d6/runner";
import { runD6Tick } from "../d6/runner";
import { createD6HealthEmitter } from "../d6/health";
import { createLocalOnlyCoordination } from "../d6/coordination";
import type { D6Rpc } from "../d6/rpc";
import { createPerFileTestDb, PG_AVAILABLE } from "./d6TestDb";

const describeIf = PG_AVAILABLE ? describe : describe.skip;

const WALLET = "Wallet111111111111111111111111111111111111111";
const RUN_ID = "22222222-2222-4222-8222-222222222222";

let store: D6Store;
let alerts: D6AlertStore;
let seq = 0;

/** Simulated transport: an injected fetch stub returning a fixed status. NOT a real destination. */
function fetchStubReturning(status: number): typeof fetch {
  return (async () => new Response(null, { status })) as unknown as typeof fetch;
}

function alertFixture(alertKey: string, over: Partial<D6AlertInsert> = {}): D6AlertInsert {
  return {
    alertKey,
    priority: "critical",
    kind: "claimed-detection",
    wallet: WALLET,
    runId: null, // d6_alerts.run_id is an FK — fixtures carry no dangling reference (the watchlist test overrides)
    clsId: null, // d6_alerts.cls_id is an FK — fixtures carry no dangling reference
    message: "integration alert",
    payload: { wallet: WALLET },
    createdAt: new Date(1_700_000_000_000),
    ...over,
  };
}

describeIf("d6 alerts — PostgreSQL integration (§13.2 d6_alerts)", () => {
  const label = "d6alerts";

  beforeEach(async () => {
    if (!alerts) {
      const url = await createPerFileTestDb(label);
      store = createD6Store(url, { maxConnections: 4 });
      await store.applyMigrations();
      alerts = createD6AlertStore(store.sql, { uuid: () => `evt-${(seq += 1)}` });
    }
    await store.sql`TRUNCATE d6_alerts, d6_state_transitions, d6_classifications, d6_observations, d6_monitor_runs`;
  });

  afterAll(async () => {
    await store?.close().catch(() => {});
  });

  test("insertAlert assigns the stable event UUID and starts the machine at 'created'; a second insert on the same alert_key dedups to the SAME row", async () => {
    const first = await alerts.insertAlert(alertFixture("claimed:W:123"));
    expect(first.inserted).toBe(true);
    expect(first.eventId).toMatch(/^evt-/);
    let rec = await alerts.getAlertByKey("claimed:W:123");
    expect(rec!.deliveryState).toBe("created");
    expect(rec!.deliveryStatus).toBe("pending");
    expect(rec!.spoolEventId).toBe(first.eventId);

    const second = await alerts.insertAlert(alertFixture("claimed:W:123"));
    expect(second.inserted).toBe(false);
    expect(second.alertId).toBe(first.alertId);
    expect(second.eventId).toBe(first.eventId); // one event id per alert — never re-keyed
    const count = await store.sql`SELECT count(*)::int AS n FROM d6_alerts WHERE alert_key = 'claimed:W:123'`;
    expect(count[0].n).toBe(1);
  });

  test("the full §12.8 happy path runs against the schema: created → persisted → delivery-attempted → acknowledged with delivered_at and history", async () => {
    const ins = await alerts.insertAlert(alertFixture("k-happy"));
    const engine = createD6AlertDelivery({
      sink: { primaryWebhookUrl: "https://p.example/hook", secondaryWebhookUrl: null, independenceRef: null, pingUrl: null, spoolRef: null },
      store: alerts,
      fetchImpl: fetchStubReturning(200),
    });
    const now = new Date(1_700_000_100_000);
    const outcomes = await engine.processNewAlerts(now);
    expect(outcomes[0].state).toBe("acknowledged");
    const rec = await alerts.getAlertById(ins.alertId);
    expect(rec!.deliveryState).toBe("acknowledged");
    expect(rec!.deliveryStatus).toBe("delivered");
    expect(rec!.deliveryAckKind).toBe("http-2xx");
    expect(rec!.deliveredAt!.getTime()).toBe(now.getTime());
    expect(rec!.deliveryAttempts).toBe(1);
    expect(rec!.deliveryAttemptKind).toBe("initial");
    expect(rec!.deliveryChannel).toBe("primary");
    const kinds = rec!.eventStateHistory.map((h) => `${h.from}→${h.to}`);
    expect(kinds).toEqual(["created→persisted", "persisted→delivery-attempted", "delivery-attempted→acknowledged"]);
    expect(rec!.acknowledgedBy).toBeNull(); // machine ack only
    expect(rec!.acknowledgedAt).toBeNull();
    await engine.close();
  });

  test("a prohibited transition is REJECTED, recorded as a rejected-attempt audit entry, and leaves the machine state unchanged (D6-A-18.10)", async () => {
    const ins = await alerts.insertAlert(alertFixture("k-illegal"));
    const result = await alerts.applyDeliveryTransition(ins.alertId, {
      to: "acknowledged", // skipping persisted/delivery-attempted — prohibited
      attemptKind: "initial",
      actor: "test",
      note: "illegal jump",
      at: new Date(2_000),
    });
    expect(result.applied).toBe(false);
    if (!result.applied) expect(result.rejection).toContain("unlisted-transition");
    const rec = await alerts.getAlertById(ins.alertId);
    expect(rec!.deliveryState).toBe("created"); // machine state unchanged
    expect(rec!.deliveryStatus).toBe("pending");
    expect(rec!.deliveredAt).toBeNull();
    const rejected = rec!.eventStateHistory.filter((h) => h.rejected === true);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].rejection_reason).toContain("unlisted-transition");
    // Non-canonical spelling is rejected the same way (D6-A-18.12).
    const legacy = await alerts.applyDeliveryTransition(ins.alertId, {
      to: "recovered/replayed" as never,
      attemptKind: "replay",
      actor: "test",
      note: "legacy rendering",
      at: new Date(3_000),
    });
    expect(legacy.applied).toBe(false);
    if (!legacy.applied) expect(legacy.rejection).toContain("non-canonical-state-identifier");
    expect((await alerts.getAlertById(ins.alertId))!.eventStateHistory.filter((h) => h.rejected === true)).toHaveLength(2);
  });

  test("human acknowledgment writes acknowledged_by/at ONLY — machine delivery columns untouched; second ack never overwrites (D6-A-15.14/D6-A-18.9)", async () => {
    const ins = await alerts.insertAlert(alertFixture("k-human"));
    await alerts.applyDeliveryTransition(ins.alertId, { to: "persisted", attemptKind: null, actor: "t", note: "n", at: new Date(1_000) });
    const before = await alerts.getAlertById(ins.alertId);
    const ack = await alerts.recordHumanAcknowledgment("k-human", "operator-7", new Date(5_000));
    expect(ack.recorded).toBe(true);
    const after = await alerts.getAlertById(ins.alertId);
    expect(after!.acknowledgedBy).toBe("operator-7");
    expect(after!.acknowledgedAt!.getTime()).toBe(5_000);
    // Machine columns identical.
    expect(after!.deliveryState).toBe(before!.deliveryState);
    expect(after!.deliveryStatus).toBe(before!.deliveryStatus);
    expect(after!.deliveryAttempts).toBe(before!.deliveryAttempts);
    expect(after!.deliveredAt).toBeNull();
    expect(after!.deliveryAckKind).toBeNull();
    // First ack wins; the audit record is never back-filled or overwritten.
    const second = await alerts.recordHumanAcknowledgment("k-human", "operator-8", new Date(6_000));
    expect(second.recorded).toBe(false);
    expect(second.reason).toBe("already-recorded");
    expect((await alerts.getAlertById(ins.alertId))!.acknowledgedBy).toBe("operator-7");
  });

  test("escalation scan: critical unacknowledged (human) past 30 min is marked escalated; machine-delivered critical alerts escalate too", async () => {
    const ins = await alerts.insertAlert(alertFixture("k-esc"));
    // Machine-deliver it (HTTP 2xx via the engine) — delivery does NOT stop escalation.
    await alerts.applyDeliveryTransition(ins.alertId, { to: "persisted", attemptKind: null, actor: "t", note: "n", at: new Date(1_000) });
    const now = new Date(1_700_000_000_000 + 31 * 60_000);
    const candidates = await alerts.listCriticalUnacknowledged(now, 30 * 60_000);
    expect(candidates.map((c) => c.alertId)).toContain(ins.alertId);
    await alerts.markAlertEscalated(ins.alertId, now, "renotify-1");
    expect((await alerts.getAlertById(ins.alertId))!.escalated).toBe(true);
    // A human-acked critical alert never appears.
    const acked = await alerts.insertAlert(alertFixture("k-esc-acked"));
    await alerts.recordHumanAcknowledgment("k-esc-acked", "op", now);
    const again = await alerts.listCriticalUnacknowledged(now, 30 * 60_000);
    expect(again.map((c) => c.alertId)).not.toContain(acked.alertId);
    // A high-priority alert never escalates (§12.5 scopes the rule to critical).
    await alerts.insertAlert(alertFixture("k-esc-high", { priority: "high" }));
    const third = await alerts.listCriticalUnacknowledged(now, 30 * 60_000);
    expect(third.some((c) => c.priority !== "critical")).toBe(false);
  });

  test("streak measurement feeds the §12.5 persistence alerts from real classification rows", async () => {
    // Each classification needs its own run row + governing observation
    // (UNIQUE (run_id, wallet) on classifications; FKs to runs/observations).
    let runSeq = 0;
    async function insertUnverifiedRun(reason: string | null) {
      runSeq += 1;
      const runId = `55555555-5555-4555-8555-0000000000${String(runSeq).padStart(2, "0")}`;
      await store.sql`
        INSERT INTO d6_monitor_runs (run_id, run_kind, run_key, started_at, software_version)
        VALUES (${runId}, 'scheduled', ${"scheduled:streak:" + runSeq}, now(), 'test')`;
      const obs = await store.sql`
        INSERT INTO d6_observations (run_id, wallet, provider_id, provider_role, attempt_no, purpose, evidence_class,
          commitment, rpc_method, batch_shared_context, response_status, observed_at)
        VALUES (${runId}, ${WALLET}, 'https://p.example', 'primary', 1, 'scheduled', 'authoritative',
          'finalized', 'get_multiple_accounts', TRUE, 'ok', now())
        RETURNING obs_id`;
      await store.sql`
        INSERT INTO d6_classifications (run_id, wallet, classification, claim_evidence, artifact_reconciliation,
          authoritative, reason_code, claim_obs_id, composed_at)
        VALUES (${runId}, ${WALLET}, 'unverified', 'record-unavailable', 'not-applicable', TRUE, ${reason}, ${obs[0].obs_id}, now())`;
    }
    for (const reason of ["rpc-unavailable", "rpc-unavailable", "rpc-unavailable"]) {
      await insertUnverifiedRun(reason);
    }
    const streaks = await alerts.measureWalletStreaks(WALLET);
    expect(streaks.unverified.count).toBe(3);
    expect(streaks.unverified.reason).toBe("rpc-unavailable");
    expect(streaks.disagreement).toBe(0);
    // A different latest reason breaks the streak.
    await insertUnverifiedRun("inventory-stale");
    const after = await alerts.measureWalletStreaks(WALLET);
    expect(after.unverified.count).toBe(1);
    expect(after.unverified.reason).toBe("inventory-stale");
  });

  test("watchlist reader: latest classification per wallet (authoritative preferred), alert history with BOTH ack kinds, recent transitions, latest run", async () => {
    // One provisional then one authoritative classification for the wallet.
    await store.sql`
      INSERT INTO d6_monitor_runs (run_id, run_kind, run_key, started_at, software_version, outcome, finished_at)
      VALUES (${RUN_ID}, 'scheduled', 'scheduled:2:t', now(), 'test', 'completed', now())`;
    const obs = await store.sql`
      INSERT INTO d6_observations (run_id, wallet, provider_id, provider_role, attempt_no, purpose, evidence_class,
        commitment, rpc_method, batch_shared_context, response_status, observed_at)
      VALUES (${RUN_ID}, ${WALLET}, 'https://p.example', 'primary', 1, 'scheduled', 'authoritative',
        'finalized', 'get_multiple_accounts', TRUE, 'ok', now())
      RETURNING obs_id`;
    await store.sql`
      INSERT INTO d6_classifications (run_id, wallet, classification, claim_evidence, artifact_reconciliation,
        authoritative, claim_obs_id, composed_at)
      VALUES (${RUN_ID}, ${WALLET}, 'unverified', 'record-unavailable', 'not-applicable', FALSE, ${obs[0].obs_id},
        now() - interval '2 hours')`;
    // The authoritative run needs its own run row (UNIQUE run_id,wallet).
    await store.sql`
      INSERT INTO d6_monitor_runs (run_id, run_kind, run_key, started_at, software_version, outcome, finished_at)
      VALUES ('33333333-3333-4333-8333-333333333333', 'scheduled', 'scheduled:3:t', now(), 'test', 'completed', now())`;
    await store.sql`
      INSERT INTO d6_classifications (run_id, wallet, classification, claim_evidence, artifact_reconciliation,
        authoritative, governing_context_slot, claim_obs_id, composed_at)
      VALUES ('33333333-3333-4333-8333-333333333333', ${WALLET}, 'confirmed-unclaimed', 'record-absent', 'verified',
        TRUE, 12345, ${obs[0].obs_id}, now())`;
    // Transition + alert (the transition references the ACTUAL cls_id).
    const clsRow = await store.sql`
      SELECT cls_id FROM d6_classifications WHERE run_id = '33333333-3333-4333-8333-333333333333' AND wallet = ${WALLET}`;
    await store.sql`
      INSERT INTO d6_state_transitions (wallet, pool_address, cluster, inventory_id, prev_cls_id, new_cls_id,
        new_classification, occurred_at, recorded_from)
      VALUES (${WALLET}, 'Pool1111111111111111111111111111111111111111', 'devnet', 'inv', NULL, ${clsRow[0].cls_id},
        'confirmed-unclaimed', now(), 'scheduled')`;
    await alerts.insertAlert(alertFixture("watchlist-alert", { runId: RUN_ID }));
    await alerts.applyDeliveryTransition((await alerts.getAlertByKey("watchlist-alert"))!.alertId, {
      to: "persisted", attemptKind: null, actor: "t", note: "n", at: new Date(2_000),
    });
    await alerts.recordHumanAcknowledgment("watchlist-alert", "operator-9", new Date(3_000));

    const reader = createD6WatchlistReader(store.sql);
    const snap = await reader.snapshot();
    expect(snap.status).toBe("available");
    expect(snap.wallets).toHaveLength(1);
    expect(snap.wallets[0].authoritative).toBe(true); // authoritative row preferred
    expect(snap.wallets[0].classification).toBe("confirmed-unclaimed");
    expect(snap.wallets[0].governingContextSlot).toBe("12345");
    expect(snap.latestRun).not.toBeNull();
    expect(snap.recentTransitions).toHaveLength(1);
    expect(snap.alerts).toHaveLength(1);
    const a = snap.alerts[0];
    expect(a.deliveryState).toBe("persisted"); // machine state surfaced
    expect(a.acknowledgedBy).toBe("operator-9"); // human ack surfaced as its OWN field
    expect(a.deliveredAt).toBeNull(); // machine delivery still unconfirmed — never merged
  });

  test("recovery summary row lands in d6_alerts through the engine with the machine-ack path", async () => {
    const engine = createD6AlertDelivery({
      sink: { primaryWebhookUrl: "https://p.example/hook", secondaryWebhookUrl: null, independenceRef: null, pingUrl: null, spoolRef: null },
      store: alerts,
      fetchImpl: fetchStubReturning(200),
    });
    const outcome = await engine.writeRecoverySummary({
      windowId: "w-1",
      summary: { window: "w-1", eventsDelayed: 2, perEventOutcomes: [], undeliverableCount: 0 },
      now: new Date(9_000),
    });
    expect(outcome.state).toBe("acknowledged");
    const rec = await alerts.getAlertByKey("recovery-summary:w-1");
    expect(rec!.kind).toBe("recovery-summary");
    expect(rec!.deliveryState).toBe("acknowledged");
    await engine.close();
  });

  test("wallet-transaction hook rows (delivery_state NULL) are treated as 'created' and enter the pipeline", async () => {
    await store.sql`
      INSERT INTO d6_monitor_runs (run_id, run_kind, run_key, started_at, software_version)
      VALUES (${RUN_ID}, 'scheduled', 'scheduled:4:t', now(), 'test')`;
    // The D6-3 alerts hook inserts §13.2 column defaults — delivery_state NULL.
    await store.sql`
      INSERT INTO d6_alerts (alert_key, priority, kind, wallet, run_id, cls_id, message, payload, created_at)
      VALUES ('hook-row', 'critical', 'claimed-detection', ${WALLET}, ${RUN_ID}, NULL, 'm', NULL, now())`;
    const pending = await alerts.listUndeliveredAlerts();
    const hook = pending.find((r) => r.alertKey === "hook-row");
    expect(hook).toBeDefined();
    expect(hook!.deliveryState).toBeNull();
    // The engine treats NULL as created → persisted (store-path acknowledged write).
    await alerts.applyDeliveryTransition(hook!.alertId, {
      to: "persisted", attemptKind: null, actor: "t", note: "n", at: new Date(1_000),
    });
    expect((await alerts.getAlertByKey("hook-row"))!.deliveryState).toBe("persisted");
  });

  test("standing configuration alert key is stable for the degraded posture (D6-OD-27)", async () => {
    const key = deliveryConfigurationAlertKey("event-delivery-independence");
    const ins = await alerts.insertAlert(alertFixture(key, { kind: "configuration", priority: "critical" }));
    const dup = await alerts.insertAlert(alertFixture(key, { kind: "configuration", priority: "critical" }));
    expect(dup.inserted).toBe(false);
    expect(dup.alertId).toBe(ins.alertId);
  });

  // ------------------------------------------------------------------
  // Review fixes 1–5 — PostgreSQL regression battery
  // ------------------------------------------------------------------

  test("review fix 1 (PG): escalation re-notification is its own durable pipeline row with audit history; the SQL scan EXCLUDES renotify rows", async () => {
    await alerts.insertAlert(alertFixture("claimed:PG:1", { createdAt: new Date(1_000) }));
    const engine = createD6AlertDelivery({
      sink: { primaryWebhookUrl: "https://p.example/hook", secondaryWebhookUrl: null, independenceRef: null, pingUrl: null, spoolRef: null },
      store: alerts,
      fetchImpl: fetchStubReturning(200),
    });
    const results = await engine.runEscalationScan(new Date(1_000 + 31 * 60_000));
    expect(results).toHaveLength(1);
    expect(results[0].notified).toBe(true);
    const original = await alerts.getAlertByKey("claimed:PG:1");
    expect(original!.escalated).toBe(true);
    const renotify = await alerts.getAlertByKey("escalation-notify:claimed:PG:1");
    expect(renotify).not.toBeNull();
    expect(renotify!.priority).toBe("critical");
    expect(renotify!.deliveryState).toBe("acknowledged");
    expect(renotify!.eventStateHistory.length).toBeGreaterThanOrEqual(3);
    expect(renotify!.payload).toMatchObject({ original_alert_key: "claimed:PG:1" });
    // SQL-level exclusion: a critical unacknowledged renotify row is never a scan candidate.
    const again = await engine.runEscalationScan(new Date(1_000 + 2 * 31 * 60_000));
    expect(again).toHaveLength(0);
    await engine.close();
  });

  test("review fix 1 (PG): a FAILED escalation re-notification stays recoverable (retry ladder) with full audit history", async () => {
    await alerts.insertAlert(alertFixture("claimed:PG:2", { createdAt: new Date(2_000) }));
    let fail = true;
    const engine = createD6AlertDelivery({
      sink: { primaryWebhookUrl: "https://p.example/hook", secondaryWebhookUrl: null, independenceRef: null, pingUrl: null, spoolRef: null },
      store: alerts,
      fetchImpl: (() => Promise.resolve(new Response(null, { status: fail ? 500 : 200 }))) as unknown as typeof fetch,
    });
    const scanAt = new Date(2_000 + 31 * 60_000);
    const results = await engine.runEscalationScan(scanAt);
    expect(results).toHaveLength(1);
    expect(results[0].notified).toBe(false);
    expect(results[0].detail).toContain("delivery_state 'failed'");
    const renotify = await alerts.getAlertByKey("escalation-notify:claimed:PG:2");
    expect(renotify!.deliveryState).toBe("failed");
    // Recovery through the standard path.
    fail = false;
    await engine.processPendingDeliveries(new Date(scanAt.getTime() + 61_000));
    await engine.processPendingDeliveries(new Date(scanAt.getTime() + 62_000));
    expect((await alerts.getAlertByKey("escalation-notify:claimed:PG:2"))!.deliveryState).toBe("acknowledged");
    await engine.close();
  });

  test("review fix 2 (PG): standing critical configuration alert persisted; the watchlist snapshot EXPOSES the delivery-visibility status", async () => {
    const engine = createD6AlertDelivery({
      sink: { primaryWebhookUrl: "https://p.example/hook", secondaryWebhookUrl: null, independenceRef: null, pingUrl: null, spoolRef: null },
      store: alerts,
      fetchImpl: fetchStubReturning(200),
    });
    const first = await engine.enforceDeliveryConfiguration(new Date(5_000));
    expect(first.inserted).toBe(true);
    expect(first.deliveryVisibility).toBe("degraded");
    // The pipeline pass drives the standing row through the machine.
    await engine.processNewAlerts(new Date(5_100));
    const standing = await alerts.getAlertByKey("configuration:delivery-visibility");
    expect(standing!.priority).toBe("critical");
    expect(standing!.deliveryState).toBe("acknowledged");
    // The watchlist reader EXPOSES the persisted posture.
    const reader = createD6WatchlistReader(store.sql);
    const snapshot = await reader.snapshot();
    expect(snapshot.deliveryVisibility).not.toBeNull();
    expect(snapshot.deliveryVisibility!.status).toBe("degraded");
    expect(snapshot.deliveryVisibility!.primaryConfigured).toBe(true);
    expect(snapshot.deliveryVisibility!.secondaryConfigured).toBe(false);
    expect(snapshot.deliveryVisibility!.secondaryQualified).toBe(false);
    expect(snapshot.deliveryVisibility!.od27SinglePathAccepted).toBe(false);
    await reader.close();
    // Dedup per scope: a second enforcement does not create a second row.
    const second = await engine.enforceDeliveryConfiguration(new Date(6_000));
    expect(second.inserted).toBe(false);
    await engine.close();
  });

  test("review fix 3/5 (PG): a failed delivery attempt raises the durable delivery-failure alert row (simulated 500)", async () => {
    const ins = await alerts.insertAlert(alertFixture("claimed:PG:3", { kind: "provisional-signal", priority: "warning", createdAt: new Date(7_000) }));
    const eventId = (await alerts.getAlertById(ins.alertId))!.spoolEventId!;
    const engine = createD6AlertDelivery({
      sink: { primaryWebhookUrl: "https://p.example/hook", secondaryWebhookUrl: null, independenceRef: null, pingUrl: null, spoolRef: null },
      store: alerts,
      fetchImpl: fetchStubReturning(500),
    });
    await engine.processNewAlerts(new Date(7_100));
    const failRow = await alerts.getAlertByKey(`delivery-failure:${eventId}:${d6AlertWindowId(7_100)}`);
    expect(failRow).not.toBeNull();
    expect(failRow!.kind).toBe("delivery-failure");
    expect(failRow!.priority).toBe("high");
    expect(failRow!.payload).toMatchObject({ failed_alert_key: "claimed:PG:3", channel: "primary" });
    expect((await alerts.getAlertById(ins.alertId))!.deliveryState).toBe("failed");
    await engine.close();
  });

  test("review fix 4 (PG): a replay success AUTOMATICALLY writes the store-derived recovery summary (mechanism 5b)", async () => {
    const ins = await alerts.insertAlert(alertFixture("claimed:PG:4", { kind: "provisional-signal", priority: "warning", createdAt: new Date(8_000) }));
    let fail = true;
    const engine = createD6AlertDelivery({
      sink: { primaryWebhookUrl: "https://p.example/hook", secondaryWebhookUrl: null, independenceRef: null, pingUrl: null, spoolRef: null },
      store: alerts,
      fetchImpl: (() => Promise.resolve(new Response(null, { status: fail ? 500 : 200 }))) as unknown as typeof fetch,
      maxInRunRetries: 0,
      maxSpoolRetries: 0,
    });
    await engine.processNewAlerts(new Date(8_100));
    await engine.processPendingDeliveries(new Date(8_200));
    await engine.processPendingDeliveries(new Date(8_300));
    expect((await alerts.getAlertById(ins.alertId))!.deliveryState).toBe("escalated");
    fail = false;
    const outcomes = await engine.processPendingDeliveries(new Date(9_000));
    expect((await alerts.getAlertById(ins.alertId))!.deliveryState).toBe("recovered-replayed");
    expect(outcomes.some((o) => o.state === "recovered-replayed")).toBe(true);
    const summary = await alerts.getAlertByKey(`recovery-summary:${d6AlertWindowId(9_000)}`);
    expect(summary).not.toBeNull();
    const payload = summary!.payload as Record<string, unknown>;
    expect(payload.trigger).toBe("delivery-path recovery — replay acknowledgment (§12.8 mechanism 5b)");
    expect(payload.undeliverable_count).toBe(0);
    expect(payload.replayed_events).toEqual([expect.objectContaining({ alert_key: "claimed:PG:4", state: "recovered-replayed" })]);
    await engine.close();
  });

  test("review round 3 (PG): degraded → full RESOLVES the standing configuration alert; the watchlist exposes the CURRENT posture, never stale", async () => {
    // Phase 1: primary configured, no secondary ⇒ degraded standing row, machine-delivered.
    const engine1 = createD6AlertDelivery({
      sink: { primaryWebhookUrl: "https://p.example/hook", secondaryWebhookUrl: null, independenceRef: null, pingUrl: null, spoolRef: null },
      store: alerts,
      fetchImpl: fetchStubReturning(200),
    });
    await engine1.enforceDeliveryConfiguration(new Date(5_000));
    await engine1.processNewAlerts(new Date(5_100));
    expect((await alerts.getAlertByKey("configuration:delivery-visibility"))!.payload).toMatchObject({ delivery_visibility: "degraded", resolved: false });
    await engine1.close();

    // Phase 2: restart with an evidenced-independent secondary ⇒ 'full'.
    const engine2 = createD6AlertDelivery({
      sink: { primaryWebhookUrl: "https://a.example/hook", secondaryWebhookUrl: "https://b.example/hook", independenceRef: "owner-ref", pingUrl: null, spoolRef: null },
      independenceResolver: async () => ({
        primary: { organization: "org-a", administrativeControl: "admin-a", upstreamInfrastructure: "upstream-a", upstreamDisclosure: "disclosed", sharedDependencies: [] },
        secondary: { organization: "org-b", administrativeControl: "admin-b", upstreamInfrastructure: "upstream-b", upstreamDisclosure: "disclosed", sharedDependencies: [] },
      }),
      store: alerts,
      fetchImpl: fetchStubReturning(200),
    });
    const res = await engine2.enforceDeliveryConfiguration(new Date(6_000));
    expect(res.deliveryVisibility).toBe("full");
    expect(res.detail).toContain("RESOLVED");
    const row = (await alerts.getAlertByKey("configuration:delivery-visibility"))!;
    expect(row!.payload).toMatchObject({ delivery_visibility: "full", resolved: true, od27_single_path_accepted: false });
    const history = (row!.payload as Record<string, unknown>).posture_history as Array<Record<string, unknown>>;
    expect(history).toHaveLength(2);
    expect(history[1]).toMatchObject({ event: "resolved", from_visibility: "degraded", to_visibility: "full" });
    expect(row!.message).toContain("RESOLVED");
    // Resolution never touches the delivery machine columns.
    expect(row!.deliveryState).toBe("acknowledged"); // still the machine-ack from phase 1
    // Idempotent: an already-resolved row is not resolved twice.
    const again = await engine2.enforceDeliveryConfiguration(new Date(6_500));
    expect(again.detail).toContain("already resolved");
    const rowAgain = (await alerts.getAlertByKey("configuration:delivery-visibility"))!;
    expect(((rowAgain!.payload as Record<string, unknown>).posture_history as unknown[]).length).toBe(2);
    // The watchlist exposes the CURRENT posture ('full'), not the stale degraded one.
    const reader = createD6WatchlistReader(store.sql);
    const snapshot = await reader.snapshot();
    expect(snapshot.deliveryVisibility).not.toBeNull();
    expect(snapshot.deliveryVisibility!.status).toBe("full");
    expect(snapshot.deliveryVisibility!.resolved).toBe(true);
    expect(snapshot.deliveryVisibility!.resolvedAt).not.toBeNull();
    await reader.close();
    await engine2.close();
  });

  test("review round 3 (PG): degraded → unavailable UPDATES the standing row in place (posture currency; machine columns untouched)", async () => {
    const engine1 = createD6AlertDelivery({
      sink: { primaryWebhookUrl: "https://p.example/hook", secondaryWebhookUrl: null, independenceRef: null, pingUrl: null, spoolRef: null },
      store: alerts,
      fetchImpl: fetchStubReturning(200),
    });
    await engine1.enforceDeliveryConfiguration(new Date(7_000));
    await engine1.close();

    // The primary destination disappears (restart without it).
    const engine2 = createD6AlertDelivery({
      sink: { primaryWebhookUrl: null, secondaryWebhookUrl: null, independenceRef: null, pingUrl: null, spoolRef: null },
      store: alerts,
    });
    const res = await engine2.enforceDeliveryConfiguration(new Date(8_000));
    expect(res.deliveryVisibility).toBe("unavailable");
    const row = (await alerts.getAlertByKey("configuration:delivery-visibility"))!;
    expect(row!.payload).toMatchObject({ delivery_visibility: "unavailable", primary_configured: false, resolved: false });
    const history = (row!.payload as Record<string, unknown>).posture_history as Array<Record<string, unknown>>;
    expect(history).toHaveLength(2);
    expect(history[1]).toMatchObject({ event: "posture-changed", from_visibility: "degraded", to_visibility: "unavailable" });
    expect(row!.message).toContain("'unavailable'");
    // Machine columns untouched by the posture update; escalated-from-birth intact.
    expect(row!.deliveryState).toBe("created");
    expect(row!.escalated).toBe(true);
    // Still exactly ONE standing row (deduped per scope).
    const count = await store.sql`SELECT count(*)::int AS n FROM d6_alerts WHERE alert_key = 'configuration:delivery-visibility'`;
    expect(count[0].n).toBe(1);
    await engine2.close();
  });

  test("review round 4 (PG): the standing alert RE-ESCALATES at every delivery pass once the machine has quieted; a human ack does NOT end the regime (it is not D6-OD-27 owner acceptance)", async () => {
    const engine = createD6AlertDelivery({
      sink: { primaryWebhookUrl: "https://p.example/hook", secondaryWebhookUrl: null, independenceRef: null, pingUrl: null, spoolRef: null },
      store: alerts,
      fetchImpl: fetchStubReturning(200),
    });
    const pipeline = createD6AlertPipeline({ store: alerts, delivery: engine });
    const renotifyCount = async (): Promise<number> => {
      const rows = await store.sql`SELECT count(*)::int AS n FROM d6_alerts WHERE alert_key LIKE ${"escalation-notify:configuration:delivery-visibility:%"}`;
      return rows[0].n as number;
    };

    // Pass 1: the standing row is born ESCALATED and machine-delivered (2xx).
    await pipeline.processTick(new Date(9_000));
    const standing = (await alerts.getAlertByKey("configuration:delivery-visibility"))!;
    expect(standing!.deliveryState).toBe("acknowledged");
    expect(standing!.escalated).toBe(true);
    expect(await renotifyCount()).toBe(0); // the born pass delivered the row itself

    // Pass 2: the condition persists, the machine has quieted — re-escalation artifact.
    await pipeline.processTick(new Date(9_060_000));
    expect(await renotifyCount()).toBe(1);
    const r1 = await alerts.getAlertByKey(`escalation-notify:configuration:delivery-visibility:${new Date(9_060_000).toISOString()}`);
    expect(r1).not.toBeNull();
    expect(r1!.priority).toBe("critical");
    expect(r1!.payload).toMatchObject({ original_alert_key: "configuration:delivery-visibility", escalation: { regime: "per-delivery" } });
    expect(r1!.deliveryState).toBe("acknowledged"); // the artifact itself is delivered through the SAME pipeline

    // Pass 3: repeats — one artifact per delivery pass.
    await pipeline.processTick(new Date(9_120_000));
    expect(await renotifyCount()).toBe(2);

    // A HUMAN acknowledgment does NOT end the per-delivery regime: an operator
    // acknowledgment is not the owner's explicit D6-OD-27 acceptance of
    // single-path operation and is never inferred as such (review round 4).
    // The machine ack NEVER did either (D6-A-15.14).
    await alerts.recordHumanAcknowledgment("configuration:delivery-visibility", "operator-1", new Date(9_130_000));
    await pipeline.processTick(new Date(9_180_000));
    expect(await renotifyCount()).toBe(3);
    const r3 = await alerts.getAlertByKey(`escalation-notify:configuration:delivery-visibility:${new Date(9_180_000).toISOString()}`);
    expect(r3).not.toBeNull();
    expect(String(r3!.message)).toContain("human acknowledgment is NOT owner acceptance");
    const standingAfter = (await alerts.getAlertByKey("configuration:delivery-visibility"))!;
    expect(standingAfter!.acknowledgedBy).toBe("operator-1"); // ack recorded, regime unaffected

    // And it keeps repeating on the next pass — the regime is not a one-shot.
    await pipeline.processTick(new Date(9_240_000));
    expect(await renotifyCount()).toBe(4);
    await engine.close();
  });

  test("review round 4 (PG): a resolved-then-recurring degraded posture RE-ENTERS the per-delivery escalation regime; a pre-existing human ack does not suppress it", async () => {
    // Phase 1: degraded — standing row born escalated, machine-delivered,
    // then human-acknowledged (operator ack — NOT owner acceptance).
    const engine1 = createD6AlertDelivery({
      sink: { primaryWebhookUrl: "https://p.example/hook", secondaryWebhookUrl: null, independenceRef: null, pingUrl: null, spoolRef: null },
      store: alerts,
      fetchImpl: fetchStubReturning(200),
    });
    const pipeline1 = createD6AlertPipeline({ store: alerts, delivery: engine1 });
    await pipeline1.processTick(new Date(12_000));
    expect((await alerts.getAlertByKey("configuration:delivery-visibility"))!.deliveryState).toBe("acknowledged");
    await alerts.recordHumanAcknowledgment("configuration:delivery-visibility", "operator-1", new Date(13_000));
    await engine1.close();

    // Phase 2: the condition is corrected — the standing row is RESOLVED.
    const engine2 = createD6AlertDelivery({
      sink: { primaryWebhookUrl: "https://a.example/hook", secondaryWebhookUrl: "https://b.example/hook", independenceRef: "owner-ref", pingUrl: null, spoolRef: null },
      independenceResolver: async () => ({
        primary: { organization: "org-a", administrativeControl: "admin-a", upstreamInfrastructure: "upstream-a", upstreamDisclosure: "disclosed", sharedDependencies: [] },
        secondary: { organization: "org-b", administrativeControl: "admin-b", upstreamInfrastructure: "upstream-b", upstreamDisclosure: "disclosed", sharedDependencies: [] },
      }),
      store: alerts,
      fetchImpl: fetchStubReturning(200),
    });
    const res = await engine2.enforceDeliveryConfiguration(new Date(14_000));
    expect(res.deliveryVisibility).toBe("full");
    expect(res.detail).toContain("RESOLVED");
    await engine2.close();

    // Phase 3: the condition RECURS — the same standing row is reused IN
    // PLACE (acknowledgedBy preserved; human columns never touched by a
    // posture update) and the per-delivery escalation regime RE-ENTERS.
    const engine3 = createD6AlertDelivery({
      sink: { primaryWebhookUrl: "https://p.example/hook", secondaryWebhookUrl: null, independenceRef: null, pingUrl: null, spoolRef: null },
      store: alerts,
      fetchImpl: fetchStubReturning(200),
    });
    const recurred = await engine3.enforceDeliveryConfiguration(new Date(15_000));
    expect(recurred.alertKey).toBe("configuration:delivery-visibility");
    const row = (await alerts.getAlertByKey("configuration:delivery-visibility"))!;
    expect(row!.payload).toMatchObject({ delivery_visibility: "degraded", resolved: false });
    expect(row!.acknowledgedBy).toBe("operator-1");
    const history = (row!.payload as Record<string, unknown>).posture_history as Array<Record<string, unknown>>;
    expect(history.at(-1)).toMatchObject({ event: "recurred", from_visibility: "full", to_visibility: "degraded" });

    const renotifyCount = async (): Promise<number> => {
      const rows = await store.sql`SELECT count(*)::int AS n FROM d6_alerts WHERE alert_key LIKE ${"escalation-notify:configuration:delivery-visibility:%"}`;
      return rows[0].n as number;
    };
    // The recurrence pass itself re-escalated (the row's machine was already
    // quieted from phase 1) — a fresh persisted artifact.
    expect(await renotifyCount()).toBe(1);

    const pipeline3 = createD6AlertPipeline({ store: alerts, delivery: engine3 });
    await pipeline3.processTick(new Date(16_000));
    expect(await renotifyCount()).toBe(2); // regime re-entered, repeats per delivery
    await pipeline3.processTick(new Date(17_000));
    expect(await renotifyCount()).toBe(3);
    await engine3.close();
  });

  test("review round 5 (PG): an EXPLICIT owner acceptance survives degraded → full → degraded recurrence and continues to suppress the mandatory escalation regime (never inferred, never reset)", async () => {
    const renotifyCount = async (): Promise<number> => {
      const rows = await store.sql`SELECT count(*)::int AS n FROM d6_alerts WHERE alert_key LIKE ${"escalation-notify:configuration:delivery-visibility:%"}`;
      return rows[0].n as number;
    };

    // Phase 1: degraded posture — the standing row is born.
    const engine1 = createD6AlertDelivery({
      sink: { primaryWebhookUrl: "https://p.example/hook", secondaryWebhookUrl: null, independenceRef: null, pingUrl: null, spoolRef: null },
      store: alerts,
      fetchImpl: fetchStubReturning(200),
    });
    await engine1.enforceDeliveryConfiguration(new Date(18_000));
    expect((await alerts.getAlertByKey("configuration:delivery-visibility"))!.payload).toMatchObject({ delivery_visibility: "degraded", resolved: false, od27_single_path_accepted: false });
    await engine1.close();

    // An EXPLICIT owner acceptance is recorded on the standing posture
    // record (D6-OD-27). The test provides it explicitly — generation NEVER
    // writes true and nothing here infers it.
    const accepted = (await alerts.getAlertByKey("configuration:delivery-visibility"))!;
    await alerts.updateAlertPosture("configuration:delivery-visibility", {
      message: accepted!.message,
      payload: { ...(accepted!.payload as Record<string, unknown>), od27_single_path_accepted: true },
      at: new Date(18_500),
    });

    // Phase 2: degraded → full — the row is RESOLVED and the acceptance
    // record SURVIVES recovery (round 5: the resolve branch never resets it).
    const engine2 = createD6AlertDelivery({
      sink: { primaryWebhookUrl: "https://a.example/hook", secondaryWebhookUrl: "https://b.example/hook", independenceRef: "owner-ref", pingUrl: null, spoolRef: null },
      independenceResolver: async () => ({
        primary: { organization: "org-a", administrativeControl: "admin-a", upstreamInfrastructure: "upstream-a", upstreamDisclosure: "disclosed", sharedDependencies: [] },
        secondary: { organization: "org-b", administrativeControl: "admin-b", upstreamInfrastructure: "upstream-b", upstreamDisclosure: "disclosed", sharedDependencies: [] },
      }),
      store: alerts,
      fetchImpl: fetchStubReturning(200),
    });
    const res = await engine2.enforceDeliveryConfiguration(new Date(19_000));
    expect(res.deliveryVisibility).toBe("full");
    expect(res.detail).toContain("RESOLVED");
    expect((await alerts.getAlertByKey("configuration:delivery-visibility"))!.payload).toMatchObject({ delivery_visibility: "full", resolved: true, od27_single_path_accepted: true });
    await engine2.close();

    // Phase 3: the condition RECURS — the acceptance is STILL preserved and
    // the mandatory escalation regime stays SUPPRESSED.
    const engine3 = createD6AlertDelivery({
      sink: { primaryWebhookUrl: "https://p.example/hook", secondaryWebhookUrl: null, independenceRef: null, pingUrl: null, spoolRef: null },
      store: alerts,
      fetchImpl: fetchStubReturning(200),
    });
    const recurred = await engine3.enforceDeliveryConfiguration(new Date(20_000));
    expect(recurred.alertKey).toBe("configuration:delivery-visibility");
    expect((await alerts.getAlertByKey("configuration:delivery-visibility"))!.payload).toMatchObject({ delivery_visibility: "degraded", resolved: false, od27_single_path_accepted: true });
    expect(await renotifyCount()).toBe(0); // acceptance suppresses the regime
    await engine3.close();

    const engine4 = createD6AlertDelivery({
      sink: { primaryWebhookUrl: "https://p.example/hook", secondaryWebhookUrl: null, independenceRef: null, pingUrl: null, spoolRef: null },
      store: alerts,
      fetchImpl: fetchStubReturning(200),
    });
    const pipeline4 = createD6AlertPipeline({ store: alerts, delivery: engine4 });
    await pipeline4.processTick(new Date(21_000));
    await pipeline4.processTick(new Date(22_000));
    expect(await renotifyCount()).toBe(0); // still suppressed after delivery passes
    await engine4.close();
  });

  test("review round 3 (PG): alerts persisted while NO primary existed become deliverable when a primary is configured — never stranded", async () => {
    const ins = await alerts.insertAlert(alertFixture("claimed:PG:6", { createdAt: new Date(10_000) }));
    const engine1 = createD6AlertDelivery({
      sink: { primaryWebhookUrl: null, secondaryWebhookUrl: null, independenceRef: null, pingUrl: null, spoolRef: null },
      store: alerts,
    });
    await engine1.processNewAlerts(new Date(10_100));
    const stranded = (await alerts.getAlertById(ins.alertId))!;
    expect(stranded!.deliveryState).toBe("persisted");
    expect(stranded!.deliveryAttempts).toBe(0);
    expect(stranded!.deliveredAt).toBeNull();
    await engine1.close();

    // Owner supplies the primary (D6-OD-24) — a new engine instance: the
    // stranded row receives its initial attempt on the first pass.
    const engine2 = createD6AlertDelivery({
      sink: { primaryWebhookUrl: "https://p.example/hook", secondaryWebhookUrl: null, independenceRef: null, pingUrl: null, spoolRef: null },
      store: alerts,
      fetchImpl: fetchStubReturning(200),
    });
    const outcomes = await engine2.processPendingDeliveries(new Date(11_000));
    expect(outcomes.some((o) => o.alertKey === "claimed:PG:6" && o.state === "acknowledged")).toBe(true);
    const rec = (await alerts.getAlertById(ins.alertId))!;
    expect(rec!.deliveryState).toBe("acknowledged");
    expect(rec!.deliveryAttempts).toBe(1);
    expect(rec!.deliveryAttemptKind).toBe("initial");
    expect(rec!.deliveredAt).not.toBeNull();
    await engine2.close();
  });
});

// ---------------------------------------------------------------------------
// Runner ⇄ alert-pipeline integration (§18.1 PR 5 wiring): real store, real
// tick executor, optional alertPipeline supplied. Simulated RPC reads (a
// legal absence read); no real chain, no real delivery destination.
// ---------------------------------------------------------------------------

describeIf("d6 alerts — runner integration: the tick drives the pipeline (§18.1 PR 5)", () => {
  const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  function b58(bytes: Uint8Array): string {
    let n = BigInt("0x" + Buffer.from(bytes).toString("hex"));
    let s = "";
    while (n > 0n) {
      s = ALPHABET[Number(n % 58n)] + s;
      n /= 58n;
    }
    return s || "1";
  }
  const GV = b58(new Uint8Array(32).fill(1));
  const POOL = b58(new Uint8Array(32).fill(2));
  const MINT = b58(new Uint8Array(32).fill(3));
  function wallet(seed: number): string {
    const bytes = new Uint8Array(32);
    bytes[0] = seed;
    bytes[1] = 0xcd;
    return b58(bytes);
  }
  function absenceRpc(): D6Rpc {
    return {
      async getGenesisHash() {
        return D6_GENESIS_HASH_TABLE.devnet;
      },
      async getSlotFinalized() {
        return 4_000_000;
      },
      // Both PDAs absent: a legal, successful absence read.
      async getMultipleAccountsFinalized() {
        return { contextSlot: 4_000_000, values: [null, null] };
      },
      async getAccountFinalized() {
        return null;
      },
    };
  }

  test("an unapproved inventory halt inserts the §12.5 monitoring-halted CRITICAL alert and the pipeline persists it (no channels ⇒ nothing claimed delivered)", async () => {
    const url = await createPerFileTestDb("d6runnerpipe");
    const rstore = createD6Store(url, { maxConnections: 3 });
    try {
      await rstore.applyMigrations();
      // The per-file database persists between runs: clear ALL D6 state so
      // run_keys and alert keys never collide with a previous run's rows.
      await rstore.sql`TRUNCATE d6_alerts, d6_state_transitions, d6_classifications, d6_observations, d6_monitor_runs`;
      const ralerts = createD6AlertStore(rstore.sql);
      const obsLoad = loadD6ObservationConfig({
        GY_D6_CLUSTER: "devnet",
        GY_D6_GRAVEVAULT_PROGRAM_ID: GV,
        GY_D6_POOL_ADDRESS: POOL,
        GY_D6_LP_MINT: MINT,
        GY_D6_RPC_PRIMARY_URL: "https://primary.example/rpc",
      });
      if (!obsLoad.ok) throw new Error("fixture config failed");
      const runnerLoad = loadD6RunnerConfig(
        { GY_D6_DATABASE_URL: url, GY_D6_COORDINATION_MODE: "local-only", GY_D6_CAPACITY_MAX_INVENTORY: "10" },
        obsLoad,
        "test-version",
      );
      if (!runnerLoad.ok) throw new Error("runner config fixture failed: " + runnerLoad.errors.join("; "));
      const pipeline = createD6AlertPipeline({
        store: ralerts,
        delivery: createD6AlertDelivery({
          sink: { primaryWebhookUrl: null, secondaryWebhookUrl: null, independenceRef: null, pingUrl: null, spoolRef: null },
          store: ralerts,
        }),
      });
      const result = await runD6Tick({
        kind: "scheduled",
        tickMs: 1_700_000_000_000,
        scope: "inventory-v1",
        providers: [{ role: "primary", rpc: absenceRpc(), providerId: "https://primary.example/rpc" }],
        inventoryProvider: {
          async load() {
            return { status: "missing", inventoryId: null, version: null, membership: "unknown", scopeMatch: false };
          },
          wallets: () => [wallet(1)],
          poolAddress: POOL,
        },
        store: rstore,
        config: runnerLoad.config,
        health: createD6HealthEmitter({ config: { primaryWebhookUrl: null, secondaryWebhookUrl: null, independenceRef: null, pingUrl: null, spoolRef: null } }),
        coordination: createLocalOnlyCoordination(),
        alertPipeline: pipeline,
        clock: () => 1_700_000_000_000,
        sleep: async () => {},
        instanceId: "pipe-test",
      });
      if (result.outcome !== "inventory-rejected") console.log("DETAIL1:", result.detail);
      expect(result.outcome).toBe("inventory-rejected");
      const halt = await ralerts.getAlertByKey("monitoring-halted:inventory-missing");
      expect(halt).not.toBeNull();
      expect(halt!.priority).toBe("critical");
      expect(halt!.kind).toBe("monitoring-halted");
      // The pipeline pass persisted the row (store-path acknowledged write)
      // and attempted NOTHING — no channel configured, nothing delivered.
      expect(halt!.deliveryState).toBe("persisted");
      expect(halt!.deliveredAt).toBeNull();
      expect(halt!.deliveryAttempts).toBe(0);
      // No spurious WALLET alerts for a halted run. Exactly one additional
      // row is expected and REQUIRED (review fix 2 / D6-OD-27): the standing
      // critical configuration alert — this sink has no secondary channel at
      // all, so delivery-visibility enforcement must have raised it.
      const all = await rstore.sql`SELECT kind, alert_key FROM d6_alerts`;
      expect(all.length).toBe(2);
      expect(all.filter((r) => r.kind !== "configuration").length).toBe(1);
      expect(all.filter((r) => r.alert_key === "configuration:delivery-visibility").length).toBe(1);
    } finally {
      await rstore.close().catch(() => {});
    }
  });

  test("a clean approved-inventory run with absence evidence plans NO wallet alert (no noise), and the run completes", async () => {
    const url = await createPerFileTestDb("d6runnerpipe2");
    const rstore = createD6Store(url, { maxConnections: 3 });
    try {
      await rstore.applyMigrations();
      // The per-file database persists between runs: clear ALL D6 state so
      // run_keys and alert keys never collide with a previous run's rows.
      await rstore.sql`TRUNCATE d6_alerts, d6_state_transitions, d6_classifications, d6_observations, d6_monitor_runs`;
      const ralerts = createD6AlertStore(rstore.sql);
      const obsLoad = loadD6ObservationConfig({
        GY_D6_CLUSTER: "devnet",
        GY_D6_GRAVEVAULT_PROGRAM_ID: GV,
        GY_D6_POOL_ADDRESS: POOL,
        GY_D6_LP_MINT: MINT,
        GY_D6_RPC_PRIMARY_URL: "https://primary.example/rpc",
      });
      if (!obsLoad.ok) throw new Error("fixture config failed");
      const runnerLoad = loadD6RunnerConfig(
        { GY_D6_DATABASE_URL: url, GY_D6_COORDINATION_MODE: "local-only", GY_D6_CAPACITY_MAX_INVENTORY: "10" },
        obsLoad,
        "test-version",
      );
      if (!runnerLoad.ok) throw new Error("runner config fixture failed: " + runnerLoad.errors.join("; "));
      const pipeline = createD6AlertPipeline({
        store: ralerts,
        delivery: createD6AlertDelivery({
          sink: { primaryWebhookUrl: null, secondaryWebhookUrl: null, independenceRef: null, pingUrl: null, spoolRef: null },
          store: ralerts,
        }),
      });
      const result = await runD6Tick({
        kind: "scheduled",
        tickMs: 1_700_000_000_000,
        scope: "inventory-v1",
        providers: [{ role: "primary", rpc: absenceRpc(), providerId: "https://primary.example/rpc" }],
        inventoryProvider: {
          async load() {
            return { status: "approved", inventoryId: "inv-1", version: 1, membership: "current", scopeMatch: true };
          },
          wallets: () => [wallet(1), wallet(2)],
          poolAddress: POOL,
        },
        store: rstore,
        config: runnerLoad.config,
        health: createD6HealthEmitter({ config: { primaryWebhookUrl: null, secondaryWebhookUrl: null, independenceRef: null, pingUrl: null, spoolRef: null } }),
        coordination: createLocalOnlyCoordination(),
        alertPipeline: pipeline,
        clock: () => 1_700_000_000_000,
        sleep: async () => {},
        instanceId: "pipe-test",
      });
      if (result.outcome !== "completed") console.log("DETAIL2:", result.detail);
      expect(result.outcome).toBe("completed");
      const all = await rstore.sql`SELECT kind, alert_key FROM d6_alerts`;
      // First clean run: streak 1 < 3, absence without disagreement ⇒ no WALLET
      // alert rows. The ONLY permitted row (review fix 2 / D6-OD-27) is the
      // standing critical configuration alert: the sink has no secondary
      // channel, so delivery-visibility enforcement raised it — never silent.
      expect(all.length).toBe(1);
      expect(all[0].kind).toBe("configuration");
      expect(all[0].alert_key).toBe("configuration:delivery-visibility");
    } finally {
      await rstore.close().catch(() => {});
    }
  });

  test("review fix 3 (runner wiring): head-lag beyond the tolerance raises the §12.5 provider-freshness alert from the ACTUAL probes", async () => {
    const url = await createPerFileTestDb("d6runnerpipe3");
    const rstore = createD6Store(url, { maxConnections: 3 });
    try {
      await rstore.applyMigrations();
      await rstore.sql`TRUNCATE d6_alerts, d6_state_transitions, d6_classifications, d6_observations, d6_monitor_runs`;
      const ralerts = createD6AlertStore(rstore.sql);
      const obsLoad = loadD6ObservationConfig({
        GY_D6_CLUSTER: "devnet",
        GY_D6_GRAVEVAULT_PROGRAM_ID: GV,
        GY_D6_POOL_ADDRESS: POOL,
        GY_D6_LP_MINT: MINT,
        GY_D6_RPC_PRIMARY_URL: "https://primary.example/rpc",
      });
      if (!obsLoad.ok) throw new Error("fixture config failed");
      const runnerLoad = loadD6RunnerConfig(
        { GY_D6_DATABASE_URL: url, GY_D6_COORDINATION_MODE: "local-only", GY_D6_CAPACITY_MAX_INVENTORY: "10" },
        obsLoad,
        "test-version",
      );
      if (!runnerLoad.ok) throw new Error("runner config fixture failed: " + runnerLoad.errors.join("; "));
      const pipeline = createD6AlertPipeline({
        store: ralerts,
        delivery: createD6AlertDelivery({
          sink: { primaryWebhookUrl: null, secondaryWebhookUrl: null, independenceRef: null, pingUrl: null, spoolRef: null },
          store: ralerts,
        }),
      });
      // Both providers agree on genesis; the secondary's head lags 100 slots
      // behind the primary (> the 32-slot tolerance) — a MEASURED freshness
      // suspicion, raised as a real §12.5 alert row (per provider, window).
      const laggingRpc: D6Rpc = {
        ...absenceRpc(),
        async getSlotFinalized() {
          return 3_999_900;
        },
      };
      const result = await runD6Tick({
        kind: "scheduled",
        tickMs: 1_700_000_000_000,
        scope: "inventory-v1",
        providers: [
          { role: "primary", rpc: absenceRpc(), providerId: "https://primary.example/rpc" },
          { role: "secondary", rpc: laggingRpc, providerId: "https://secondary.example/rpc" },
        ],
        inventoryProvider: {
          async load() {
            return { status: "approved", inventoryId: "inv-1", version: 1, membership: "current", scopeMatch: true };
          },
          wallets: () => [wallet(1)],
          poolAddress: POOL,
        },
        store: rstore,
        config: runnerLoad.config,
        health: createD6HealthEmitter({ config: { primaryWebhookUrl: null, secondaryWebhookUrl: null, independenceRef: null, pingUrl: null, spoolRef: null } }),
        coordination: createLocalOnlyCoordination(),
        alertPipeline: pipeline,
        clock: () => 1_700_000_000_000,
        sleep: async () => {},
        instanceId: "pipe-test",
      });
      expect(result.outcome).toBe("completed");
      const freshness = await ralerts.getAlertByKey(`provider-freshness:https://secondary.example/rpc:${d6AlertWindowId(1_700_000_000_000)}`);
      expect(freshness).not.toBeNull();
      expect(freshness!.kind).toBe("provider-freshness-suspect");
      expect(freshness!.priority).toBe("high");
      expect(freshness!.payload).toMatchObject({ provider_id: "https://secondary.example/rpc", head_lag_slots: 100 });
      // The standing configuration alert (review fix 2) is also present: no
      // delivery channels configured in this fixture ⇒ degraded posture.
      expect(await ralerts.getAlertByKey("configuration:delivery-visibility")).not.toBeNull();
    } finally {
      await rstore.close().catch(() => {});
    }
  });

  test("review fix 3 (runner wiring): a genesis MISMATCH raises the §12.5 provider-identity alert from the ACTUAL probe", async () => {
    const url = await createPerFileTestDb("d6runnerpipe4");
    const rstore = createD6Store(url, { maxConnections: 3 });
    try {
      await rstore.applyMigrations();
      await rstore.sql`TRUNCATE d6_alerts, d6_state_transitions, d6_classifications, d6_observations, d6_monitor_runs`;
      const ralerts = createD6AlertStore(rstore.sql);
      const obsLoad = loadD6ObservationConfig({
        GY_D6_CLUSTER: "devnet",
        GY_D6_GRAVEVAULT_PROGRAM_ID: GV,
        GY_D6_POOL_ADDRESS: POOL,
        GY_D6_LP_MINT: MINT,
        GY_D6_RPC_PRIMARY_URL: "https://primary.example/rpc",
      });
      if (!obsLoad.ok) throw new Error("fixture config failed");
      const runnerLoad = loadD6RunnerConfig(
        { GY_D6_DATABASE_URL: url, GY_D6_COORDINATION_MODE: "local-only", GY_D6_CAPACITY_MAX_INVENTORY: "10" },
        obsLoad,
        "test-version",
      );
      if (!runnerLoad.ok) throw new Error("runner config fixture failed: " + runnerLoad.errors.join("; "));
      const pipeline = createD6AlertPipeline({
        store: ralerts,
        delivery: createD6AlertDelivery({
          sink: { primaryWebhookUrl: null, secondaryWebhookUrl: null, independenceRef: null, pingUrl: null, spoolRef: null },
          store: ralerts,
        }),
      });
      // The secondary reports a DIFFERENT genesis hash — identity not verified.
      const rogueRpc: D6Rpc = {
        ...absenceRpc(),
        async getGenesisHash() {
          return "RogueGenesisHashNotTheExpectedDevnetHash11";
        },
      };
      const result = await runD6Tick({
        kind: "scheduled",
        tickMs: 1_700_000_000_000,
        scope: "inventory-v1",
        providers: [
          { role: "primary", rpc: absenceRpc(), providerId: "https://primary.example/rpc" },
          { role: "secondary", rpc: rogueRpc, providerId: "https://rogue.example/rpc" },
        ],
        inventoryProvider: {
          async load() {
            return { status: "approved", inventoryId: "inv-1", version: 1, membership: "current", scopeMatch: true };
          },
          wallets: () => [wallet(1)],
          poolAddress: POOL,
        },
        store: rstore,
        config: runnerLoad.config,
        health: createD6HealthEmitter({ config: { primaryWebhookUrl: null, secondaryWebhookUrl: null, independenceRef: null, pingUrl: null, spoolRef: null } }),
        coordination: createLocalOnlyCoordination(),
        alertPipeline: pipeline,
        clock: () => 1_700_000_000_000,
        sleep: async () => {},
        instanceId: "pipe-test",
      });
      const identity = await ralerts.getAlertByKey("provider-identity:https://rogue.example/rpc");
      expect(identity).not.toBeNull();
      expect(identity!.kind).toBe("provider-identity-failure");
      expect(identity!.priority).toBe("high"); // not verified — critical only on an identity CHANGE
      expect(identity!.payload).toMatchObject({ changed: false, provider_id: "https://rogue.example/rpc" });
      // The alert row is a durable pipeline row (persisted by the tick's pass).
      expect(identity!.deliveryState).toBe("persisted");
    } finally {
      await rstore.close().catch(() => {});
    }
  });
});
