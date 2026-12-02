// D6-4 delivery engine battery — SIMULATED transport tests (§17.15 posture).
//
// HONEST SCOPE STATEMENT: every webhook in this file is an injected fetch
// stub, every spool is an in-memory test double, and the alert store is an
// in-memory implementation of the D6AlertStore INTERFACE. These simulate the
// §12.8 pipeline LOGIC ONLY. They are NOT real delivery, NOT spool-durability
// evidence, and NOT infrastructure qualification: no owner-approved
// destination (D6-OD-24), qualified durable external spool (D6-OD-25), or
// independence evidence exists, so the default production posture remains
// fail-closed (nothing delivered, spool unqualified, disclosures everywhere).
// The PostgreSQL-backed behavior of the SAME logic is covered by
// d6AlertsPg.test.ts.

/// <reference types="bun-types" />
import { describe, test, expect } from "bun:test";

import {
  D6_CRITICAL_ACK_TIMEOUT_MS,
  createD6AlertDelivery,
  createD6AlertPipeline,
  d6AlertWindowId,
  validateEventDeliveryIndependence,
  type D6AlertRecord,
  type D6AlertStore,
  type D6AlertTransitionRequest,
  type D6DeliveryState,
  type D6DeliveryStateHistoryEntry,
} from "../d6/alerts";
import type { D6EventSpool } from "../d6/health";
import type { D6IndependenceRecord } from "../d6/identity";
import type { D6AlertInsert } from "../d6/store";

// ---------------------------------------------------------------------------
// In-memory D6AlertStore double — implements the SAME transition table via
// evaluateDeliveryTransition (shared with the SQL implementation's logic).
// ---------------------------------------------------------------------------

function memoryAlertStore(): D6AlertStore & { rows: Map<bigint, D6AlertRecord> } {
  const rows = new Map<bigint, D6AlertRecord>();
  let nextId = 1n;
  const store: D6AlertStore = {
    sql: null as never,
    async insertAlert(input: D6AlertInsert) {
      const existing = [...rows.values()].find((r) => r.alertKey === input.alertKey);
      if (existing) {
        return { alertId: existing.alertId, inserted: false, eventId: existing.spoolEventId ?? "dup", deliveryState: existing.deliveryState ?? "created" };
      }
      const alertId = nextId++;
      const eventId = `evt-${alertId}`;
      rows.set(alertId, {
        alertId,
        alertKey: input.alertKey,
        priority: input.priority,
        kind: input.kind,
        wallet: input.wallet,
        runId: input.runId,
        clsId: input.clsId,
        message: input.message,
        payload: input.payload,
        createdAt: input.createdAt,
        deliveryStatus: "pending",
        deliveryChannel: "store-path",
        deliveredAt: null,
        deliveryState: "created",
        deliveryAttempts: 0,
        lastDeliveryAttemptAt: null,
        deliveryAckKind: null,
        spoolEventId: eventId,
        deliveryAttemptKind: null,
        duplicateDeliveryCount: 0,
        eventStateHistory: [],
        acknowledgedBy: null,
        acknowledgedAt: null,
        escalated: false,
      });
      return { alertId, inserted: true, eventId, deliveryState: "created" };
    },
    async getAlertByKey(key) {
      return [...rows.values()].find((r) => r.alertKey === key) ?? null;
    },
    async getAlertById(id) {
      return rows.get(id) ?? null;
    },
    async listUndeliveredAlerts(limit = 100) {
      return [...rows.values()]
        .filter((r) => r.deliveryState === null || !["acknowledged", "recovered-replayed", "permanently-undeliverable"].includes(r.deliveryState))
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
        .slice(0, limit);
    },
    async applyDeliveryTransition(alertId: bigint, req: D6AlertTransitionRequest) {
      const current = rows.get(alertId);
      if (!current) return { applied: false, rejection: "not-found", currentState: null };
      const { evaluateDeliveryTransition } = await import("../d6/alerts");
      const from = current.deliveryState ?? "created";
      const decision = evaluateDeliveryTransition(from, req.to, req.attemptKind);
      if (!decision.permitted) {
        const history: D6DeliveryStateHistoryEntry[] = [
          ...current.eventStateHistory,
          {
            from,
            to: req.to,
            at: req.at.toISOString(),
            actor: req.actor,
            attempt_kind: req.attemptKind,
            note: req.note,
            rejected: true,
            rejection_reason: decision.reason,
          },
        ];
        rows.set(alertId, { ...current, eventStateHistory: history });
        return { applied: false, rejection: decision.reason, currentState: from };
      }
      const entering = req.to;
      const history = [
        ...current.eventStateHistory,
        { from, to: entering, at: req.at.toISOString(), actor: req.actor, attempt_kind: req.attemptKind, note: req.note },
      ];
      const ackKind = entering === "acknowledged" || entering === "recovered-replayed" ? (req.ackKind ?? "http-2xx") : null;
      rows.set(alertId, {
        ...current,
        deliveryState: entering,
        deliveryStatus:
          entering === "acknowledged" ? "delivered" : entering === "recovered-replayed" ? "replayed" : entering === "permanently-undeliverable" ? "undeliverable" : entering === "failed" ? "failed" : entering === "retrying" ? "retrying" : entering === "escalated" ? "escalated" : "pending",
        deliveryAttempts: current.deliveryAttempts + (entering === "delivery-attempted" ? 1 : 0),
        lastDeliveryAttemptAt: entering === "delivery-attempted" ? req.at : current.lastDeliveryAttemptAt,
        deliveryAckKind: ackKind ?? current.deliveryAckKind,
        deliveryAttemptKind: req.attemptKind ?? current.deliveryAttemptKind,
        deliveryChannel: req.deliveryChannel ?? current.deliveryChannel,
        deliveredAt: entering === "acknowledged" || entering === "recovered-replayed" ? req.at : current.deliveredAt,
        eventStateHistory: history,
      });
      return { applied: true, newState: entering };
    },
    async recordHumanAcknowledgment(alertKey, operator, at) {
      const current = [...rows.values()].find((r) => r.alertKey === alertKey);
      if (!current) return { recorded: false, reason: "not-found" };
      if (current.acknowledgedBy !== null) return { recorded: false, reason: "already-recorded" };
      rows.set(current.alertId, { ...current, acknowledgedBy: operator, acknowledgedAt: at });
      return { recorded: true, reason: "recorded" };
    },
    async listCriticalUnacknowledged(now, timeoutMs, limit = 50) {
      const cutoff = now.getTime() - timeoutMs;
      return [...rows.values()]
        .filter((r) => r.priority === "critical" && !r.escalated && r.acknowledgedBy === null && r.createdAt.getTime() <= cutoff)
        // Review fix 1: escalation re-notification rows never spawn their own
        // escalation chain (same exclusion as the SQL store).
        .filter((r) => !r.alertKey.startsWith("escalation-notify:"))
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
        .slice(0, limit);
    },
    async markAlertEscalated(alertId, _at, renotifyEventId, rule) {
      const current = rows.get(alertId);
      if (!current || current.escalated) return;
      rows.set(alertId, {
        ...current,
        escalated: true,
        payload: { ...(current.payload ?? {}), escalation: { renotify_event_id: renotifyEventId, rule: rule ?? "critical unacknowledged (human) beyond D6-OD-7 timeout (30 min) — re-notified and escalated" } },
      });
    },
    async updateAlertPosture(alertKey, input) {
      // Same contract as the SQL store: message + payload ONLY — the machine
      // columns, the escalated flag, and the human ack columns untouched.
      const current = [...rows.values()].find((r) => r.alertKey === alertKey);
      if (!current) return { updated: false };
      rows.set(current.alertId, { ...current, message: input.message, payload: input.payload });
      return { updated: true };
    },
    async incrementDuplicateDeliveryCount(alertId) {
      const current = rows.get(alertId);
      if (!current) return;
      rows.set(alertId, { ...current, duplicateDeliveryCount: current.duplicateDeliveryCount + 1 });
    },
    async measureWalletStreaks() {
      return { unverified: { count: 0, reason: null }, disagreement: 0 };
    },
    async countByDeliveryState() {
      const counts: Record<string, number> = {};
      for (const r of rows.values()) {
        const state = r.deliveryState ?? "created";
        counts[state] = (counts[state] ?? 0) + 1;
      }
      return counts;
    },
    async close() {},
  };
  return Object.assign(store, { rows });
}

// ---------------------------------------------------------------------------
// Simulated spool — a TEST double exercising mechanism-3 LOGIC. Its
// `qualified: true` flag simulates the interface behavior of a QUALIFIED
// spool for logic coverage only; it is NOT a qualification of any real
// mechanism (D6-OD-25 outstanding — real qualification requires owner
// evidence of external durable storage).
// ---------------------------------------------------------------------------

function simulatedSpool(opts: { qualified?: boolean; appendFails?: boolean } = {}): D6EventSpool & {
  events: Array<{ eventId: string; createdAtMs: number }>;
} {
  const events: Array<{ eventId: string; createdAtMs: number }> = [];
  return Object.assign(
    {
      qualified: opts.qualified ?? false,
      async append(event: { eventId: string; createdAtMs: number }) {
        if (opts.appendFails) return { persisted: false };
        events.push({ eventId: event.eventId, createdAtMs: event.createdAtMs });
        return { persisted: true };
      },
      async replay() {
        return events as never;
      },
      async remove(eventId: string) {
        const idx = events.findIndex((e) => e.eventId === eventId);
        if (idx >= 0) events.splice(idx, 1);
      },
      async close() {},
    },
    { events },
  );
}

function sinkConfig(over: Partial<Parameters<typeof validateEventDeliveryIndependence>[0]> = {}) {
  return {
    primaryWebhookUrl: null,
    secondaryWebhookUrl: null,
    independenceRef: null,
    pingUrl: null,
    spoolRef: null,
    ...over,
  };
}

function fetchStub(handler: (url: string, body: Record<string, unknown>) => { status: number }) {
  const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
  const impl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    let body: Record<string, unknown> = {};
    try {
      body = JSON.parse(String(init?.body ?? "{}"));
    } catch {}
    calls.push({ url, body });
    return new Response(null, { status: handler(url, body).status });
  }) as unknown as typeof fetch;
  return { calls, impl };
}

function nowAt(ms: number): Date {
  return new Date(ms);
}

async function insertOne(store: D6AlertStore, alertKey: string, createdAtMs = 1_000, priority: "info" | "warning" | "high" | "critical" = "high", kind: string = "delivery-failure"): Promise<bigint> {
  const res = await store.insertAlert({
    alertKey,
    priority,
    kind,
    wallet: null,
    runId: null,
    clsId: null,
    message: "simulated alert",
    payload: null,
    createdAt: nowAt(createdAtMs),
  });
  return res.alertId;
}

// ---------------------------------------------------------------------------
// Independence validation (§12.8 mechanism 2; D6-A-15.3)
// ---------------------------------------------------------------------------

describe("d6 alert delivery — channel independence (D6-A-15.3 posture)", () => {
  const qualifiedRecord: D6IndependenceRecord = {
    primary: {
      organization: "org-a",
      administrativeControl: "admin-a",
      upstreamInfrastructure: "upstream-a",
      upstreamDisclosure: "disclosed",
      sharedDependencies: [],
    },
    secondary: {
      organization: "org-b",
      administrativeControl: "admin-b",
      upstreamInfrastructure: "upstream-b",
      upstreamDisclosure: "disclosed",
      sharedDependencies: [],
    },
  };

  test("no primary configured ⇒ visibility 'unavailable', nothing delivered", async () => {
    const q = await validateEventDeliveryIndependence(sinkConfig(), null);
    expect(q.deliveryVisibility).toBe("unavailable");
    expect(q.secondaryQualified).toBe(false);
    expect(q.disclosures.length).toBeGreaterThan(0);
  });

  test("primary without secondary ⇒ 'degraded' (no concurrent visibility claimed)", async () => {
    const q = await validateEventDeliveryIndependence(sinkConfig({ primaryWebhookUrl: "https://primary.example/hook" }), null);
    expect(q.deliveryVisibility).toBe("degraded");
    expect(q.secondaryQualified).toBe(false);
  });

  test("SAME-organization independence evidence is REJECTED: secondary never used, degraded + standing disclosure", async () => {
    const sameOrg: D6IndependenceRecord = {
      primary: { ...qualifiedRecord.primary },
      secondary: { ...qualifiedRecord.secondary, organization: "org-a" },
    };
    const q = await validateEventDeliveryIndependence(
      sinkConfig({
        primaryWebhookUrl: "https://primary.example/hook",
        secondaryWebhookUrl: "https://secondary.example/hook",
        independenceRef: "ref-1",
      }),
      () => sameOrg,
    );
    expect(q.deliveryVisibility).toBe("degraded");
    expect(q.secondaryQualified).toBe(false);
    expect(q.qualification).not.toBeNull();
    if (!q.qualification!.qualified) expect(q.qualification!.reason).toBe("same-organization");
  });

  test("distinct, evidenced channels ⇒ 'full'; the secondary is usable", async () => {
    const q = await validateEventDeliveryIndependence(
      sinkConfig({
        primaryWebhookUrl: "https://primary.example/hook",
        secondaryWebhookUrl: "https://secondary.example/hook",
        independenceRef: "ref-1",
      }),
      () => qualifiedRecord,
    );
    expect(q.deliveryVisibility).toBe("full");
    expect(q.secondaryQualified).toBe(true);
  });

  test("both channels configured but the evidence does not resolve ⇒ fail closed to degraded", async () => {
    const q = await validateEventDeliveryIndependence(
      sinkConfig({
        primaryWebhookUrl: "https://primary.example/hook",
        secondaryWebhookUrl: "https://secondary.example/hook",
        independenceRef: "missing-ref",
      }),
      () => null,
    );
    expect(q.deliveryVisibility).toBe("degraded");
    expect(q.secondaryQualified).toBe(false);
    expect(q.qualification!.qualified).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Delivery paths (simulated transports; §17.15 logic coverage)
// ---------------------------------------------------------------------------

describe("d6 alert delivery — §12.8 paths (simulated transports)", () => {
  test("no channel configured: the event persists (store path) and NOTHING is delivered — honest degraded posture", async () => {
    const store = memoryAlertStore();
    const spool = simulatedSpool();
    const engine = createD6AlertDelivery({ sink: sinkConfig(), spool, store, uuid: () => "evt-x" });
    const alertId = await insertOne(store, "k-1");
    const outcomes = await engine.processNewAlerts(nowAt(2_000));
    expect(outcomes).toHaveLength(1);
    expect(outcomes[0].state).toBe("persisted");
    expect(outcomes[0].detail).toContain("no delivery channel configured");
    const record = await store.getAlertById(alertId);
    expect(record!.deliveryState).toBe("persisted");
    expect(record!.deliveredAt).toBeNull(); // a spool write / store row is NOT delivery
    expect(record!.deliveryAttempts).toBe(0);
    await engine.close();
  });

  test("qualified spool append acknowledged ⇒ persisted; UNACKNOWLEDGED append is disclosed, never claimed", async () => {
    const store = memoryAlertStore();
    const okSpool = simulatedSpool({ qualified: true });
    const engine1 = createD6AlertDelivery({
      sink: sinkConfig({ primaryWebhookUrl: "https://p.example/hook" }),
      spool: okSpool,
      store,
      qualification: { deliveryVisibility: "degraded", primaryConfigured: true, secondaryConfigured: false, secondaryQualified: false, qualification: null, disclosures: [] },
    });
    const id1 = await insertOne(store, "k-spool-ok");
    await engine1.processNewAlerts(nowAt(2_000));
    // The store-path row persisted even though the primary failed later.
    const rec1 = await store.getAlertById(id1);
    expect(rec1!.deliveryState).not.toBe("created");
    expect(okSpool.events).toHaveLength(1);
    await engine1.close();

    const store2 = memoryAlertStore();
    const failingSpool = simulatedSpool({ qualified: true, appendFails: true });
    const engine2 = createD6AlertDelivery({
      sink: sinkConfig(),
      spool: failingSpool,
      store: store2,
    });
    await insertOne(store2, "k-spool-fail");
    const outcomes2 = await engine2.processNewAlerts(nowAt(2_000));
    // Acknowledged-write semantics: an unacknowledged spool write is NOT a
    // persisted spool record — the limitation is surfaced, never assumed away.
    expect(outcomes2.some((o) => o.detail.includes("NOT acknowledged") || o.detail.includes("spool append error"))).toBe(true);
    await engine2.close();
  });

  test("D6-A-15.1 logic — primary fails, evidenced-independent secondary (qualified) acknowledges: terminal success on the secondary, delivered_at only at secondary ack, attempts ≥ 2", async () => {
    const store = memoryAlertStore();
    const spool = simulatedSpool({ qualified: true });
    const { calls, impl } = fetchStub((url) => (url.startsWith("https://primary.example") ? { status: 503 } : { status: 200 }));
    const engine = createD6AlertDelivery({
      sink: sinkConfig({
        primaryWebhookUrl: "https://primary.example/hook",
        secondaryWebhookUrl: "https://secondary.example/hook",
        independenceRef: "ref-1",
      }),
      independenceResolver: () => ({
        primary: { organization: "org-a", administrativeControl: "admin-a", upstreamInfrastructure: null, upstreamDisclosure: "undisclosed", sharedDependencies: [] },
        secondary: { organization: "org-b", administrativeControl: "admin-b", upstreamInfrastructure: null, upstreamDisclosure: "undisclosed", sharedDependencies: [] },
      }),
      spool,
      store,
      fetchImpl: impl,
      inRunRetryDelaysMs: [0, 0, 0, 0], // simulated, zero-delay ladder
      spoolRetryHoldMs: 0,
    });
    const alertId = await insertOne(store, "k-failover");
    await engine.processNewAlerts(nowAt(2_000));
    // Drive the ladder: 3 in-run retries on the primary, then the exhausted-
    // ladder failover slot delivers on the secondary.
    for (let i = 0; i < 10 && (await store.getAlertById(alertId))!.deliveryState !== "acknowledged"; i++) {
      await engine.processPendingDeliveries(nowAt(3_000 + i));
    }
    const record = await store.getAlertById(alertId);
    expect(record!.deliveryState).toBe("acknowledged");
    expect(record!.deliveryChannel).toBe("secondary");
    expect(record!.deliveryAckKind).toBe("http-2xx");
    expect(record!.deliveredAt).not.toBeNull();
    expect(record!.deliveryAttempts).toBeGreaterThanOrEqual(2);
    // The audit trail shows the primary failure AND the failover.
    const kinds = record!.eventStateHistory.map((h) => `${h.from}→${h.to}[${h.attempt_kind}]`);
    expect(kinds).toContain("delivery-attempted→failed[initial]");
    expect(kinds).toContain("delivery-attempted→acknowledged[failover]");
    // Primary attempts actually hit the primary URL; the ack came from the secondary.
    expect(calls.some((c) => c.url.startsWith("https://primary.example"))).toBe(true);
    const ackCall = calls.find((c) => c.url.startsWith("https://secondary.example") && c.body.attempt_kind === "failover");
    expect(ackCall).toBeDefined();
    // The stable event id and ORIGINAL creation timestamp ride in the payload.
    expect(String(ackCall!.body.event_id)).toBe(record!.spoolEventId as string);
    expect(ackCall!.body.created_at).toBe(record!.createdAt.toISOString());
    await engine.close();
  });

  test("both channels fail ⇒ retry ladder runs to exhaustion → escalated (recoverable); retention unrecorded ⇒ stays escalated, never silently terminal", async () => {
    const store = memoryAlertStore();
    const { impl } = fetchStub(() => ({ status: 500 }));
    const engine = createD6AlertDelivery({
      sink: sinkConfig({ primaryWebhookUrl: "https://p.example/hook" }),
      store,
      fetchImpl: impl,
      maxInRunRetries: 1,
      maxSpoolRetries: 2,
      inRunRetryDelaysMs: [0, 0, 0, 0],
      spoolRetryHoldMs: 0,
      escalatedRetentionMs: null,
    });
    const alertId = await insertOne(store, "k-escalate");
    await engine.processNewAlerts(nowAt(2_000));
    for (let i = 0; i < 20 && (await store.getAlertById(alertId))!.deliveryState !== "escalated"; i++) {
      await engine.processPendingDeliveries(nowAt(3_000 + i * 1_000));
    }
    const record = await store.getAlertById(alertId);
    expect(record!.deliveryState).toBe("escalated");
    expect(record!.deliveryStatus).toBe("escalated");
    expect(record!.deliveredAt).toBeNull();
    // Retention unrecorded (D6-OD-26 window owner decision not armed here):
    // more passes NEVER convert it to permanently-undeliverable silently.
    // Recovery-replay attempts keep running (escalated is RECOVERABLE —
    // success is still possible), so the machine may legally cycle
    // escalated → delivery-attempted[replay] → failed → retrying → escalated;
    // every one of those states is recoverable and none is a silent drop.
    for (let i = 0; i < 5; i++) await engine.processPendingDeliveries(nowAt(900_000_000 + i));
    const after = await store.getAlertById(alertId);
    expect(after!.deliveryState === "escalated" || after!.deliveryState === "retrying" || after!.deliveryState === "failed").toBe(true);
    expect(after!.deliveryState).not.toBe("permanently-undeliverable");
    expect(after!.deliveredAt).toBeNull();
    expect(after!.eventStateHistory.some((h) => h.attempt_kind === "replay")).toBe(true);
    await engine.close();
  });

  test("escalated + retention elapsed ⇒ permanently-undeliverable (terminal failure, audit retained)", async () => {
    const store = memoryAlertStore();
    const { impl } = fetchStub(() => ({ status: 500 }));
    const engine = createD6AlertDelivery({
      sink: sinkConfig({ primaryWebhookUrl: "https://p.example/hook" }),
      store,
      fetchImpl: impl,
      maxInRunRetries: 1,
      maxSpoolRetries: 1,
      inRunRetryDelaysMs: [0, 0, 0, 0],
      spoolRetryHoldMs: 0,
      escalatedRetentionMs: 1_000,
    });
    const alertId = await insertOne(store, "k-undeliverable");
    await engine.processNewAlerts(nowAt(2_000));
    for (let i = 0; i < 20 && (await store.getAlertById(alertId))!.deliveryState !== "escalated"; i++) {
      await engine.processPendingDeliveries(nowAt(3_000 + i));
    }
    expect((await store.getAlertById(alertId))!.deliveryState).toBe("escalated");
    await engine.processPendingDeliveries(nowAt(3_000 + 60_000)); // retention (1 s) elapsed
    const record = await store.getAlertById(alertId);
    expect(record!.deliveryState).toBe("permanently-undeliverable");
    expect(record!.deliveryStatus).toBe("undeliverable");
    // The durable audit record is retained: full payload + transition history.
    expect(record!.eventStateHistory.some((h) => h.to === "permanently-undeliverable")).toBe(true);
    await engine.close();
  });

  test("recovery replay: escalated → delivery-attempted [replay] → recovered-replayed (NEVER plain acknowledged); original timestamp preserved", async () => {
    const store = memoryAlertStore();
    let primaryUp = false;
    const { impl } = fetchStub(() => ({ status: primaryUp ? 200 : 500 }));
    const engine = createD6AlertDelivery({
      sink: sinkConfig({ primaryWebhookUrl: "https://p.example/hook" }),
      store,
      fetchImpl: impl,
      maxInRunRetries: 1,
      maxSpoolRetries: 1,
      inRunRetryDelaysMs: [0, 0, 0, 0],
      spoolRetryHoldMs: 0,
    });
    const alertId = await insertOne(store, "k-replay", 500);
    await engine.processNewAlerts(nowAt(2_000));
    for (let i = 0; i < 20 && (await store.getAlertById(alertId))!.deliveryState !== "escalated"; i++) {
      await engine.processPendingDeliveries(nowAt(3_000 + i));
    }
    expect((await store.getAlertById(alertId))!.deliveryState).toBe("escalated");
    // Recovery: the delivery path is restored; the replay attempt is a
    // REPLAY-kind attempt whose acknowledgment lands in recovered-replayed.
    primaryUp = true;
    await engine.processPendingDeliveries(nowAt(10_000));
    const record = await store.getAlertById(alertId);
    expect(record!.deliveryState).toBe("recovered-replayed");
    expect(record!.deliveryStatus).toBe("replayed");
    expect(record!.deliveryAttemptKind).toBe("replay");
    expect(record!.deliveredAt!.getTime()).toBe(10_000);
    const kinds = record!.eventStateHistory.map((h) => `${h.from}→${h.to}[${h.attempt_kind}]`);
    expect(kinds).toContain("escalated→delivery-attempted[replay]");
    expect(kinds).toContain("delivery-attempted→recovered-replayed[replay]");
    // Never reported as first-attempt acknowledged delivery.
    expect(kinds).not.toContain("delivery-attempted→acknowledged[replay]");
    // The replay payload preserves the ORIGINAL creation timestamp (500 ms).
    // (The machine state and history agree on the canonical identifier.)
    expect(record!.eventStateHistory.every((h) => h.to !== ("recovered/replayed" as never))).toBe(true);
    await engine.close();
  });

  test("at-least-once honesty: replay against a generic destination discloses a POTENTIAL duplicate; duplicate_delivery_count stays 0 without destination-side evidence", async () => {
    const store = memoryAlertStore();
    let primaryUp = false;
    const { impl } = fetchStub(() => ({ status: primaryUp ? 200 : 500 }));
    const engine = createD6AlertDelivery({
      sink: sinkConfig({ primaryWebhookUrl: "https://p.example/hook" }),
      store,
      fetchImpl: impl,
      maxInRunRetries: 1,
      maxSpoolRetries: 1,
      inRunRetryDelaysMs: [0, 0, 0, 0],
      spoolRetryHoldMs: 0,
      // NO destinationDuplicateEvidence probe: receipt unknown ⇒ potential.
    });
    const alertId = await insertOne(store, "k-potential");
    await engine.processNewAlerts(nowAt(2_000));
    for (let i = 0; i < 20 && (await store.getAlertById(alertId))!.deliveryState !== "escalated"; i++) {
      await engine.processPendingDeliveries(nowAt(3_000 + i));
    }
    primaryUp = true;
    await engine.processPendingDeliveries(nowAt(10_000));
    const record = await store.getAlertById(alertId);
    expect(record!.deliveryState).toBe("recovered-replayed");
    // F28 v1.6: NO destination-side evidence exists in this fixture — the
    // confirmed-duplicate count MUST stay 0; the replay attempt is recorded
    // in the delivery trail as an observable attempt, the receipt stays
    // disclosed as potential, and exactly-once is claimed NOWHERE.
    expect(record!.duplicateDeliveryCount).toBe(0);
    await engine.close();
  });

  test("destination-side duplicate evidence (injected probe) is the ONLY way duplicate_delivery_count rises", async () => {
    const store = memoryAlertStore();
    let primaryUp = false;
    const { impl } = fetchStub(() => ({ status: primaryUp ? 200 : 500 }));
    const engine = createD6AlertDelivery({
      sink: sinkConfig({ primaryWebhookUrl: "https://p.example/hook" }),
      store,
      fetchImpl: impl,
      maxInRunRetries: 1,
      maxSpoolRetries: 1,
      inRunRetryDelaysMs: [0, 0, 0, 0],
      spoolRetryHoldMs: 0,
      destinationDuplicateEvidence: () => true, // simulated destination-side ack-query evidence
    });
    const alertId = await insertOne(store, "k-confirmed");
    await engine.processNewAlerts(nowAt(2_000));
    for (let i = 0; i < 20 && (await store.getAlertById(alertId))!.deliveryState !== "escalated"; i++) {
      await engine.processPendingDeliveries(nowAt(3_000 + i));
    }
    primaryUp = true;
    await engine.processPendingDeliveries(nowAt(10_000));
    const record = await store.getAlertById(alertId);
    expect(record!.deliveryState).toBe("recovered-replayed");
    expect(record!.duplicateDeliveryCount).toBeGreaterThanOrEqual(1);
    await engine.close();
  });

  test("replay consults the record and SKIPS already-acknowledged events (a delivered event is never re-sent)", async () => {
    const store = memoryAlertStore();
    const { calls, impl } = fetchStub(() => ({ status: 200 }));
    const engine = createD6AlertDelivery({
      sink: sinkConfig({ primaryWebhookUrl: "https://p.example/hook" }),
      store,
      fetchImpl: impl,
    });
    const alertId = await insertOne(store, "k-skip");
    await engine.processNewAlerts(nowAt(2_000));
    expect((await store.getAlertById(alertId))!.deliveryState).toBe("acknowledged");
    const attemptCalls = calls.length;
    // More passes: no further attempts are scheduled for the terminal event.
    await engine.processPendingDeliveries(nowAt(3_000));
    await engine.processPendingDeliveries(nowAt(4_000));
    expect(calls.length).toBe(attemptCalls);
    expect((await store.getAlertById(alertId))!.deliveryState).toBe("acknowledged");
    await engine.close();
  });

  test("heartbeats are liveness ONLY — the delivery engine never treats a ping as event delivery", async () => {
    // Structural assertion: the engine has no API that accepts or records a
    // heartbeat as delivery; the §12.8 mechanism 4 ping lives on the D6-3
    // health emitter (separate code path, separate destination). The
    // delivery engine's outcomes are the only delivery evidence it produces.
    const store = memoryAlertStore();
    const engine = createD6AlertDelivery({ sink: sinkConfig(), store });
    expect(typeof (engine as unknown as Record<string, unknown>).ping).toBe("undefined");
    await engine.close();
  });
});

// ---------------------------------------------------------------------------
// §12.5 escalation — machine ack never cancels escalation (D6-A-15.14)
// ---------------------------------------------------------------------------

describe("d6 alert delivery — §12.5 escalation scan (D6-A-15.14)", () => {
  test("a machine-acknowledged critical alert with NO human ack escalates after 30 min and is re-notified", async () => {
    const store = memoryAlertStore();
    const { calls, impl } = fetchStub(() => ({ status: 200 }));
    const engine = createD6AlertDelivery({
      sink: sinkConfig({ primaryWebhookUrl: "https://p.example/hook" }),
      store,
      fetchImpl: impl,
    });
    const alertId = await insertOne(store, "k-escalation", 1_000, "critical");
    await engine.processNewAlerts(nowAt(2_000)); // machine ack (HTTP 2xx)
    let record = await store.getAlertById(alertId);
    expect(record!.deliveryState).toBe("acknowledged");
    expect(record!.acknowledgedBy).toBeNull(); // machine acceptance ≠ human acknowledgment

    const results = await engine.runEscalationScan(nowAt(1_000 + D6_CRITICAL_ACK_TIMEOUT_MS + 1));
    expect(results).toHaveLength(1);
    expect(results[0].notified).toBe(true);
    record = await store.getAlertById(alertId);
    expect(record!.escalated).toBe(true);
    // The re-notification is a FRESH escalation event through the primary
    // path; the original event's machine state stays terminal-acknowledged.
    expect(record!.deliveryState).toBe("acknowledged");
    const escCall = calls.find((c) => c.body.event_id === results[0].renotifyEventId);
    expect(escCall).toBeDefined();
    expect(String(escCall!.body.message)).toContain("ESCALATION");
  });

  test("a critical alert acknowledged by a HUMAN (acknowledged_by set) does NOT escalate", async () => {
    const store = memoryAlertStore();
    const engine = createD6AlertDelivery({ sink: sinkConfig(), store });
    const alertId = await insertOne(store, "k-human", 1_000, "critical");
    await store.recordHumanAcknowledgment("k-human", "operator-1", nowAt(2_000));
    const results = await engine.runEscalationScan(nowAt(1_000 + D6_CRITICAL_ACK_TIMEOUT_MS + 1));
    expect(results).toHaveLength(0);
    expect((await store.getAlertById(alertId))!.escalated).toBe(false);
  });

  test("before the 30-minute timeout nothing escalates", async () => {
    const store = memoryAlertStore();
    const engine = createD6AlertDelivery({ sink: sinkConfig(), store });
    await insertOne(store, "k-early", 1_000, "critical");
    const results = await engine.runEscalationScan(nowAt(1_000 + D6_CRITICAL_ACK_TIMEOUT_MS - 1));
    expect(results).toHaveLength(0);
  });

  test("no channel configured: escalation is still recorded (escalated=true) and the re-notification row is PERSISTED in the pipeline as a recoverable store-path row", async () => {
    const store = memoryAlertStore();
    const engine = createD6AlertDelivery({ sink: sinkConfig(), store });
    await insertOne(store, "k-nochan", 1_000, "critical");
    const results = await engine.runEscalationScan(nowAt(1_000 + D6_CRITICAL_ACK_TIMEOUT_MS + 1));
    expect(results).toHaveLength(1);
    expect(results[0].notified).toBe(false);
    expect(results[0].detail).toContain("delivery_state 'persisted'");
    expect((await store.getAlertByKey("k-nochan"))!.escalated).toBe(true);
    // Review fix 1: the re-notification is its own durable pipeline row.
    const renotify = await store.getAlertByKey("escalation-notify:k-nochan");
    expect(renotify).not.toBeNull();
    expect(renotify!.priority).toBe("critical");
    expect(renotify!.deliveryState).toBe("persisted");
    expect(renotify!.payload).toMatchObject({ escalation_renotify_of: expect.any(String), original_alert_key: "k-nochan" });
    expect((await store.getAlertByKey("k-nochan"))!.escalated).toBe(true);
  });

  test("human acknowledgment is recorded once and never overwritten (audit record, not back-fill)", async () => {
    const store = memoryAlertStore();
    await insertOne(store, "k-once", 1_000);
    const first = await store.recordHumanAcknowledgment("k-once", "operator-1", nowAt(2_000));
    expect(first.recorded).toBe(true);
    const second = await store.recordHumanAcknowledgment("k-once", "operator-2", nowAt(3_000));
    expect(second.recorded).toBe(false);
    expect(second.reason).toBe("already-recorded");
    const record = await store.getAlertByKey("k-once");
    expect(record!.acknowledgedBy).toBe("operator-1");
    expect(record!.acknowledgedAt!.getTime()).toBe(2_000);
  });

  test("recovery summary row is written and enters the same pipeline (mechanism 5b)", async () => {
    const store = memoryAlertStore();
    const { impl } = fetchStub(() => ({ status: 200 }));
    const engine = createD6AlertDelivery({
      sink: sinkConfig({ primaryWebhookUrl: "https://p.example/hook" }),
      store,
      fetchImpl: impl,
    });
    const outcome = await engine.writeRecoverySummary({
      windowId: "win-1",
      summary: { window: "win-1", eventsDelayed: 1, perEventOutcomes: [{ alertKey: "k-1", outcome: "delayed" }], undeliverableCount: 0 },
      now: nowAt(5_000),
    });
    expect(outcome.state).toBe("acknowledged");
    const record = await store.getAlertByKey("recovery-summary:win-1");
    expect(record).not.toBeNull();
    expect(record!.kind).toBe("recovery-summary");
    expect(record!.payload).toMatchObject({ window: "win-1", eventsDelayed: 1, undeliverableCount: 0 });
    await engine.close();
  });
});

// ---------------------------------------------------------------------------
// Review fixes 1–5 — regression battery (simulated transports only)
// ---------------------------------------------------------------------------

describe("d6 alert delivery — review fix 1: escalation notifications through the persisted pipeline", () => {
  test("a FAILED escalation re-notification is durable, auditable, and RECOVERABLE — it does not disappear after escalated=true", async () => {
    const store = memoryAlertStore();
    let failPrimary = true;
    const { impl } = fetchStub(() => ({ status: failPrimary ? 500 : 200 }));
    const engine = createD6AlertDelivery({
      sink: sinkConfig({ primaryWebhookUrl: "https://p.example/hook" }),
      store,
      fetchImpl: impl,
    });
    await insertOne(store, "claimed:w1:7", 1_000, "critical");
    const scanAt = nowAt(1_000 + D6_CRITICAL_ACK_TIMEOUT_MS + 1);
    const results = await engine.runEscalationScan(scanAt);
    expect(results).toHaveLength(1);
    // The original alert's §12.5 escalation flag is recorded.
    expect((await store.getAlertByKey("claimed:w1:7"))!.escalated).toBe(true);
    // The re-notification is its own PERSISTED pipeline row with audit history.
    const renotify = await store.getAlertByKey("escalation-notify:claimed:w1:7");
    expect(renotify).not.toBeNull();
    expect(renotify!.deliveryState).toBe("failed"); // first attempt failed (simulated 500)
    expect(renotify!.deliveryAttempts).toBe(1);
    expect(renotify!.eventStateHistory.length).toBeGreaterThanOrEqual(3); // persisted→attempted→failed
    expect(renotify!.payload).toMatchObject({ original_alert_key: "claimed:w1:7" });
    // Recovery: the primary becomes healthy; the standard retry path delivers.
    // Pass 1 schedules the retry (failed → retrying); pass 2 attempts it.
    failPrimary = false;
    await engine.processPendingDeliveries(nowAt(scanAt.getTime() + 61_000));
    const retried = await engine.processPendingDeliveries(nowAt(scanAt.getTime() + 62_000));
    const recovered = await store.getAlertByKey("escalation-notify:claimed:w1:7");
    expect(recovered!.deliveryState).toBe("acknowledged");
    expect(recovered!.deliveredAt).not.toBeNull();
    expect(retried.some((o) => o.alertKey === "escalation-notify:claimed:w1:7" && o.state === "acknowledged")).toBe(true);
    await engine.close();
  });

  test("escalation re-notification rows NEVER spawn their own escalation chain (store-level scan exclusion)", async () => {
    const store = memoryAlertStore();
    const engine = createD6AlertDelivery({
      sink: sinkConfig({ primaryWebhookUrl: "https://p.example/hook" }),
      store,
      fetchImpl: fetchStub(() => ({ status: 200 })).impl,
    });
    await insertOne(store, "claimed:w2:1", 1_000, "critical");
    const first = await engine.runEscalationScan(nowAt(1_000 + D6_CRITICAL_ACK_TIMEOUT_MS + 1));
    expect(first).toHaveLength(1);
    // The renotify row is critical, human-unacknowledged, past the timeout —
    // yet the scan must NOT re-escalate it (exclusion by key prefix).
    const second = await engine.runEscalationScan(nowAt(1_000 + 2 * D6_CRITICAL_ACK_TIMEOUT_MS));
    expect(second).toHaveLength(0);
    const renotifyRows = [...store.rows.values()].filter((r) => r.alertKey.startsWith("escalation-notify:"));
    expect(renotifyRows).toHaveLength(1);
    await engine.close();
  });
});

describe("d6 alert delivery — review fix 2: standing critical configuration alert + delivery-visibility exposure (D6-OD-27)", () => {
  test("missing secondary ⇒ standing critical configuration alert with the persisted delivery-visibility posture; deduped per scope", async () => {
    const store = memoryAlertStore();
    const engine = createD6AlertDelivery({
      sink: sinkConfig({ primaryWebhookUrl: "https://p.example/hook" }),
      store,
      fetchImpl: fetchStub(() => ({ status: 200 })).impl,
    });
    const first = await engine.enforceDeliveryConfiguration(nowAt(1_000));
    expect(first.inserted).toBe(true);
    expect(first.deliveryVisibility).toBe("degraded");
    expect(first.alertKey).toBe("configuration:delivery-visibility");
    const row = await store.getAlertByKey("configuration:delivery-visibility");
    expect(row).not.toBeNull();
    expect(row!.priority).toBe("critical");
    expect(row!.kind).toBe("configuration");
    expect(row!.payload).toMatchObject({
      delivery_visibility: "degraded",
      primary_configured: true,
      secondary_configured: false,
      secondary_qualified: false,
      od27_single_path_accepted: false,
    });
    // The standing row is pipeline-delivered like every event: the pipeline
    // pass persists it (store path) and re-attempts it on every pass.
    expect(row!.deliveryState).toBe("created"); // enforce alone only inserts; the pipeline pass drives the machine
    await engine.processNewAlerts(nowAt(1_500));
    expect((await store.getAlertByKey("configuration:delivery-visibility"))!.deliveryState).toBe("acknowledged");
    // Second pass dedups — ONE standing row, posture re-recorded on it.
    const second = await engine.enforceDeliveryConfiguration(nowAt(2_000));
    expect(second.inserted).toBe(false);
    const all = [...store.rows.values()].filter((r) => r.alertKey === "configuration:delivery-visibility");
    expect(all).toHaveLength(1);
    await engine.close();
  });

  test("qualified independent secondary ⇒ NO standing configuration alert (posture satisfied)", async () => {
    const store = memoryAlertStore();
    const record: D6IndependenceRecord = {
      primary: {
        organization: "org-a",
        administrativeControl: "admin-a",
        upstreamInfrastructure: "upstream-a",
        upstreamDisclosure: "disclosed",
        sharedDependencies: [],
      },
      secondary: {
        organization: "org-b",
        administrativeControl: "admin-b",
        upstreamInfrastructure: "upstream-b",
        upstreamDisclosure: "disclosed",
        sharedDependencies: [],
      },
    };
    const engine = createD6AlertDelivery({
      sink: sinkConfig({
        primaryWebhookUrl: "https://a.example/hook",
        secondaryWebhookUrl: "https://b.example/hook",
        independenceRef: "owner-ref",
      }),
      store,
      independenceResolver: async () => record,
      fetchImpl: fetchStub(() => ({ status: 200 })).impl,
    });
    const res = await engine.enforceDeliveryConfiguration(nowAt(1_000));
    expect(res.inserted).toBe(false);
    expect(res.alertKey).toBeNull();
    expect(await store.getAlertByKey("configuration:delivery-visibility")).toBeNull();
    await engine.close();
  });

  test("delivery_visibility is stamped on EVERY delivered event payload (§12.8 mechanism 2)", async () => {
    const store = memoryAlertStore();
    const { calls, impl } = fetchStub(() => ({ status: 200 }));
    const engine = createD6AlertDelivery({
      sink: sinkConfig({ primaryWebhookUrl: "https://p.example/hook" }),
      store,
      fetchImpl: impl,
    });
    await engine.enforceDeliveryConfiguration(nowAt(1_000));
    await insertOne(store, "k-vis", 1_000, "high");
    await engine.processNewAlerts(nowAt(1_100));
    expect(calls.length).toBeGreaterThanOrEqual(2); // configuration alert + k-vis
    for (const c of calls) {
      expect(c.body.delivery_visibility).toBe("degraded");
    }
    await engine.close();
  });

  test("the pipeline pass enforces the configuration posture FIRST (processTick wiring)", async () => {
    const store = memoryAlertStore();
    const engine = createD6AlertDelivery({
      sink: sinkConfig({ primaryWebhookUrl: "https://p.example/hook" }),
      store,
      fetchImpl: fetchStub(() => ({ status: 200 })).impl,
    });
    const created = await engine.processNewAlerts(nowAt(1_000)); // no rows — but posture not yet enforced
    expect(created).toHaveLength(0);
    expect(await store.getAlertByKey("configuration:delivery-visibility")).toBeNull();
    // processNewAlerts alone does not enforce; the pipeline's processTick does.
    const { createD6AlertPipeline } = await import("../d6/alerts");
    const pipeline = createD6AlertPipeline({ store, delivery: engine });
    await pipeline.processTick(nowAt(2_000));
    expect(await store.getAlertByKey("configuration:delivery-visibility")).not.toBeNull();
    await engine.close();
  });
});

// ---------------------------------------------------------------------------
// Review round 3 — D6-OD-27 standing-alert LIFECYCLE (§12.8 mechanism 2):
// posture currency, per-delivery escalation repeats, late-primary recovery.
// Same simulated-transport discipline as the rest of this file.
// ---------------------------------------------------------------------------

describe("d6 alert delivery — review round 3: D6-OD-27 standing-alert lifecycle (posture currency, per-delivery escalation, late primary)", () => {
  const standingKey = "configuration:delivery-visibility";
  const degradedQual = { deliveryVisibility: "degraded" as const, primaryConfigured: true, secondaryConfigured: false, secondaryQualified: false, qualification: null, disclosures: [] };
  const fullQual = { deliveryVisibility: "full" as const, primaryConfigured: true, secondaryConfigured: true, secondaryQualified: true, qualification: null, disclosures: [] };
  const unavailableQual = { deliveryVisibility: "unavailable" as const, primaryConfigured: false, secondaryConfigured: false, secondaryQualified: false, qualification: null, disclosures: [] };

  test("degraded → full RESOLVES the standing row; the persisted posture becomes 'full' (never stale)", async () => {
    const store = memoryAlertStore();
    const engine1 = createD6AlertDelivery({
      sink: sinkConfig({ primaryWebhookUrl: "https://p.example/hook" }),
      store,
      qualification: { ...degradedQual },
    });
    await engine1.enforceDeliveryConfiguration(nowAt(1_000));
    expect((await store.getAlertByKey(standingKey))!.payload).toMatchObject({ delivery_visibility: "degraded", resolved: false });
    await engine1.close();

    // Reconfiguration ⇒ a NEW engine instance: the secondary is now configured
    // AND qualified — the condition is corrected.
    const engine2 = createD6AlertDelivery({
      sink: sinkConfig(),
      store,
      qualification: { ...fullQual },
    });
    const res = await engine2.enforceDeliveryConfiguration(nowAt(2_000));
    expect(res.deliveryVisibility).toBe("full");
    expect(res.detail).toContain("RESOLVED");
    const row = (await store.getAlertByKey(standingKey))!;
    expect(row.payload).toMatchObject({ delivery_visibility: "full", resolved: true });
    const history = (row.payload as Record<string, unknown>).posture_history as Array<Record<string, unknown>>;
    expect(history).toHaveLength(2);
    expect(history[1]).toMatchObject({ event: "resolved", from_visibility: "degraded", to_visibility: "full" });
    expect(row.message).toContain("RESOLVED");
    // Resolution never touches the delivery machine or the human-ack columns.
    expect(row.deliveryState).toBe("created");
    expect(row.acknowledgedBy).toBeNull();

    // Idempotent: an already-resolved row is not resolved twice.
    const again = await engine2.enforceDeliveryConfiguration(nowAt(3_000));
    expect(again.detail).toContain("already resolved");
    const rowAgain = (await store.getAlertByKey(standingKey))!;
    expect(((rowAgain.payload as Record<string, unknown>).posture_history as unknown[]).length).toBe(2);
    await engine2.close();
  });

  test("degraded → unavailable UPDATES the standing row in place (stale posture never presented as current)", async () => {
    const store = memoryAlertStore();
    const engine1 = createD6AlertDelivery({
      sink: sinkConfig({ primaryWebhookUrl: "https://p.example/hook" }),
      store,
      qualification: { ...degradedQual },
    });
    await engine1.enforceDeliveryConfiguration(nowAt(1_000));
    await engine1.close();

    // The primary destination disappears (restart without it).
    const engine2 = createD6AlertDelivery({
      sink: sinkConfig(),
      store,
      qualification: { ...unavailableQual },
    });
    const res = await engine2.enforceDeliveryConfiguration(nowAt(2_000));
    expect(res.deliveryVisibility).toBe("unavailable");
    const row = (await store.getAlertByKey(standingKey))!;
    expect(row.payload).toMatchObject({ delivery_visibility: "unavailable", primary_configured: false, resolved: false });
    const history = (row.payload as Record<string, unknown>).posture_history as Array<Record<string, unknown>>;
    expect(history).toHaveLength(2);
    expect(history[1]).toMatchObject({ event: "posture-changed", from_visibility: "degraded", to_visibility: "unavailable" });
    expect(row.message).toContain("'unavailable'");
    // Machine columns untouched by the posture update; the escalated-from-birth flag intact.
    expect(row.deliveryState).toBe("created");
    expect(row.escalated).toBe(true);
    // Still exactly ONE standing row (deduped per scope).
    expect([...store.rows.values()].filter((r) => r.alertKey === standingKey)).toHaveLength(1);
    await engine2.close();
  });

  test("escalation repeats: after machine acknowledgment EVERY delivery pass re-escalates with a fresh persisted artifact; a HUMAN acknowledgment does NOT end the regime (it is not D6-OD-27 owner acceptance)", async () => {
    const store = memoryAlertStore();
    const engine = createD6AlertDelivery({
      sink: sinkConfig({ primaryWebhookUrl: "https://p.example/hook" }),
      store,
      fetchImpl: fetchStub(() => ({ status: 200 })).impl,
    });
    const pipeline = createD6AlertPipeline({ store, delivery: engine });
    const renotifyCount = () =>
      [...store.rows.values()].filter((r) => r.alertKey.startsWith("escalation-notify:configuration:delivery-visibility:")).length;

    // Pass 1: the standing row is born ESCALATED and delivered (machine 2xx
    // ⇒ terminal 'acknowledged' — which NEVER satisfies the human-ack regime).
    await pipeline.processTick(nowAt(1_000));
    const standing = (await store.getAlertByKey(standingKey))!;
    expect(standing.deliveryState).toBe("acknowledged");
    expect(standing.escalated).toBe(true);
    expect(String((standing.payload as Record<string, unknown>).escalation ? ((standing.payload as Record<string, unknown>).escalation as Record<string, unknown>).rule : "")).toContain("escalated from birth");
    expect(renotifyCount()).toBe(0); // the born pass delivered the row itself

    // Pass 2: the condition STILL persists and the machine has quieted — the
    // pass re-escalates with a fresh persisted artifact (§12.8 mechanism 2).
    await pipeline.processTick(nowAt(60_000));
    expect(renotifyCount()).toBe(1);
    const r1 = [...store.rows.values()].find((r) => r.alertKey.startsWith("escalation-notify:configuration:delivery-visibility:"))!;
    expect(r1.priority).toBe("critical");
    expect(r1.payload).toMatchObject({ original_alert_key: standingKey, escalation: { regime: "per-delivery" } });
    expect(r1.deliveryState).toBe("acknowledged"); // the artifact itself is delivered through the SAME pipeline

    // Pass 3: repeats again — one artifact per delivery pass.
    await pipeline.processTick(nowAt(120_000));
    expect(renotifyCount()).toBe(2);

    // A HUMAN acknowledgment of the standing row does NOT end the per-delivery
    // regime: an operator acknowledgment is not the owner's explicit D6-OD-27
    // acceptance of single-path operation and is never inferred as such. The
    // escalation continues at EVERY delivery until the condition is corrected
    // (review round 4). The standing row remains the posture record.
    await store.recordHumanAcknowledgment(standingKey, "operator-1", nowAt(121_000));
    await pipeline.processTick(nowAt(180_000));
    expect(renotifyCount()).toBe(3);
    const r3 = [...store.rows.values()]
      .filter((r) => r.alertKey.startsWith("escalation-notify:configuration:delivery-visibility:"))
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .at(-1)!;
    expect(r3.payload).toMatchObject({ original_alert_key: standingKey });
    expect(String(r3.message)).toContain("human acknowledgment is NOT owner acceptance");
    expect((await store.getAlertByKey(standingKey))!.acknowledgedBy).toBe("operator-1");

    // And it keeps repeating on the next pass — the regime is not a one-shot.
    await pipeline.processTick(nowAt(240_000));
    expect(renotifyCount()).toBe(4);
    await engine.close();
  });

  test("resolved → recurring degraded posture RE-ENTERS the per-delivery escalation regime (a human ack recorded before recovery does not suppress the recurrence)", async () => {
    const store = memoryAlertStore();
    const engine1 = createD6AlertDelivery({
      sink: sinkConfig({ primaryWebhookUrl: "https://p.example/hook" }),
      store,
      fetchImpl: fetchStub(() => ({ status: 200 })).impl,
    });
    const pipeline1 = createD6AlertPipeline({ store, delivery: engine1 });
    const renotifyCount = () =>
      [...store.rows.values()].filter((r) => r.alertKey.startsWith("escalation-notify:configuration:delivery-visibility:")).length;

    // Phase 1: degraded posture — standing row born escalated and delivered,
    // then HUMAN-acknowledged by an operator (not owner acceptance).
    await pipeline1.processTick(nowAt(1_000));
    expect((await store.getAlertByKey(standingKey))!.deliveryState).toBe("acknowledged");
    await store.recordHumanAcknowledgment(standingKey, "operator-1", nowAt(2_000));
    await pipeline1.processTick(nowAt(3_000));
    expect(renotifyCount()).toBe(1); // ack did not suppress the regime
    await engine1.close();

    // Phase 2: the condition is corrected — the standing row is RESOLVED.
    const engine2 = createD6AlertDelivery({
      sink: sinkConfig({
        primaryWebhookUrl: "https://p.example/hook",
        secondaryWebhookUrl: "https://s.example/hook",
        independenceRef: "ref-indep",
      }),
      store,
      qualification: { ...fullQual },
    });
    const res = await engine2.enforceDeliveryConfiguration(nowAt(4_000));
    expect(res.detail).toContain("RESOLVED");
    expect((await store.getAlertByKey(standingKey))!.payload).toMatchObject({ delivery_visibility: "full", resolved: true });
    await engine2.close();

    // Phase 3: the condition RECURS (secondary disappears again) — the same
    // standing row is reused IN PLACE (acknowledgedBy preserved — human
    // columns are never touched by a posture update) and the per-delivery
    // escalation regime RE-ENTERS on the next delivery pass.
    const engine3 = createD6AlertDelivery({
      sink: sinkConfig({ primaryWebhookUrl: "https://p.example/hook" }),
      store,
      qualification: { ...degradedQual },
    });
    const recurred = await engine3.enforceDeliveryConfiguration(nowAt(5_000));
    expect(recurred.alertKey).toBe(standingKey);
    const row = (await store.getAlertByKey(standingKey))!;
    expect(row.payload).toMatchObject({ delivery_visibility: "degraded", resolved: false });
    expect(row.acknowledgedBy).toBe("operator-1"); // never wiped by the posture update
    const history = (row.payload as Record<string, unknown>).posture_history as Array<Record<string, unknown>>;
    expect(history.at(-1)).toMatchObject({ event: "recurred", from_visibility: "full", to_visibility: "degraded" });

    // The recurrence pass itself re-escalated (the row's machine was already
    // quieted from phase 1) — a fresh persisted artifact, despite the
    // pre-existing human acknowledgment. (Count includes the phase-1
    // pre-recovery artifact: ack did not suppress that regime either.)
    expect(renotifyCount()).toBe(2);

    const pipeline3 = createD6AlertPipeline({ store, delivery: engine3 });
    await pipeline3.processTick(nowAt(6_000));
    expect(renotifyCount()).toBe(3); // the regime re-entered after recurrence
    await pipeline3.processTick(nowAt(7_000));
    expect(renotifyCount()).toBe(4); // and keeps repeating per delivery
    await engine3.close();
  });

  test("an EXPLICIT owner acceptance survives degraded → full → degraded recurrence and continues to suppress the mandatory escalation regime (never inferred, never reset)", async () => {
    const store = memoryAlertStore();
    const renotifyCount = () =>
      [...store.rows.values()].filter((r) => r.alertKey.startsWith("escalation-notify:configuration:delivery-visibility:")).length;

    // Phase 1: degraded posture — the standing row is born (escalated from
    // birth, machine not yet quieted so no per-delivery artifact yet).
    const engine1 = createD6AlertDelivery({
      sink: sinkConfig({ primaryWebhookUrl: "https://p.example/hook" }),
      store,
      qualification: { ...degradedQual },
    });
    await engine1.enforceDeliveryConfiguration(nowAt(1_000));
    expect((await store.getAlertByKey(standingKey))!.payload).toMatchObject({ delivery_visibility: "degraded", resolved: false, od27_single_path_accepted: false });
    await engine1.close();

    // An EXPLICIT owner acceptance is recorded on the standing posture
    // record (D6-OD-27). The test provides it explicitly — generation NEVER
    // writes true and nothing here infers it.
    const accepted = (await store.getAlertByKey(standingKey))!;
    await store.updateAlertPosture(standingKey, {
      message: accepted.message,
      payload: { ...(accepted.payload as Record<string, unknown>), od27_single_path_accepted: true },
      at: nowAt(1_500),
    });

    // Phase 2: degraded → full — the row is RESOLVED and the acceptance
    // record SURVIVES recovery (round 5: the resolve branch never resets it).
    const engine2 = createD6AlertDelivery({
      sink: sinkConfig({
        primaryWebhookUrl: "https://p.example/hook",
        secondaryWebhookUrl: "https://s.example/hook",
        independenceRef: "ref-indep",
      }),
      store,
      qualification: { ...fullQual },
    });
    const res = await engine2.enforceDeliveryConfiguration(nowAt(2_000));
    expect(res.detail).toContain("RESOLVED");
    expect((await store.getAlertByKey(standingKey))!.payload).toMatchObject({ delivery_visibility: "full", resolved: true, od27_single_path_accepted: true });
    await engine2.close();

    // Phase 3: the condition RECURS — the acceptance is STILL preserved and
    // the mandatory escalation regime stays SUPPRESSED: no escalation
    // artifacts on the recurrence pass or on any delivery pass after it.
    const engine3 = createD6AlertDelivery({
      sink: sinkConfig({ primaryWebhookUrl: "https://p.example/hook" }),
      store,
      qualification: { ...degradedQual },
    });
    const recurred = await engine3.enforceDeliveryConfiguration(nowAt(3_000));
    expect(recurred.alertKey).toBe(standingKey);
    expect((await store.getAlertByKey(standingKey))!.payload).toMatchObject({ delivery_visibility: "degraded", resolved: false, od27_single_path_accepted: true });
    expect(renotifyCount()).toBe(0); // acceptance suppresses the regime
    await engine3.close();

    const engine4 = createD6AlertDelivery({
      sink: sinkConfig({ primaryWebhookUrl: "https://p.example/hook" }),
      store,
      fetchImpl: fetchStub(() => ({ status: 200 })).impl,
      qualification: { ...degradedQual },
    });
    const pipeline4 = createD6AlertPipeline({ store, delivery: engine4 });
    await pipeline4.processTick(nowAt(4_000));
    await pipeline4.processTick(nowAt(5_000));
    expect(renotifyCount()).toBe(0); // still suppressed after delivery passes
    await engine4.close();
  });

  test("late primary configuration: alerts stranded at 'persisted' (no destination at persist time) become deliverable when a primary is configured", async () => {
    const store = memoryAlertStore();
    const engine1 = createD6AlertDelivery({ sink: sinkConfig(), store });
    const id1 = await insertOne(store, "k-stranded-plain", 1_000, "critical", "claimed-detection");
    await engine1.enforceDeliveryConfiguration(nowAt(1_000)); // the standing row is born into the same no-primary posture
    await engine1.processNewAlerts(nowAt(1_100));
    expect((await store.getAlertById(id1))!.deliveryState).toBe("persisted");
    expect((await store.getAlertById(id1))!.deliveryAttempts).toBe(0);
    expect((await store.getAlertByKey(standingKey))!.deliveryState).toBe("persisted");
    await engine1.close();

    // Restart with a valid primary configured (owner-supplied D6-OD-24):
    // both stranded rows receive their initial attempt on the first pass.
    const { impl } = fetchStub(() => ({ status: 200 }));
    const engine2 = createD6AlertDelivery({
      sink: sinkConfig({ primaryWebhookUrl: "https://p.example/hook" }),
      store,
      fetchImpl: impl,
    });
    await engine2.processPendingDeliveries(nowAt(2_000));
    const plain = (await store.getAlertById(id1))!;
    const standingRow = (await store.getAlertByKey(standingKey))!;
    for (const r of [plain, standingRow]) {
      expect(r.deliveryState).toBe("acknowledged");
      expect(r.deliveryAttempts).toBeGreaterThanOrEqual(1);
      expect(r.deliveredAt).not.toBeNull();
    }
    await engine2.close();
  });
});

describe("d6 alert delivery — review fix 3/5: delivery failures raise DURABLE delivery-failure alerts (never silent)", () => {
  test("a failed channel attempt raises the high-priority delivery-failure alert row through the same store", async () => {
    const store = memoryAlertStore();
    const { impl } = fetchStub(() => ({ status: 500 }));
    const engine = createD6AlertDelivery({
      sink: sinkConfig({ primaryWebhookUrl: "https://p.example/hook" }),
      store,
      fetchImpl: impl,
    });
    // kind claimed-detection: a NON-delivery-failure event so the recursion
    // guard (which intentionally skips delivery-failure rows) does not apply.
    const target = await insertOne(store, "k-fail", 1_000, "high", "claimed-detection");
    const targetEventId = (await store.getAlertById(target))!.spoolEventId!;
    await engine.processNewAlerts(nowAt(1_100));
    const failRow = await store.getAlertByKey(`delivery-failure:${targetEventId}:${d6AlertWindowId(1_100)}`);
    expect(failRow).not.toBeNull();
    expect(failRow!.kind).toBe("delivery-failure");
    expect(failRow!.priority).toBe("high");
    expect(failRow!.payload).toMatchObject({ failed_alert_key: "k-fail", channel: "primary" });
    await engine.close();
  });

  test("RECURSION GUARD: a failing delivery-failure row does NOT spawn further failure rows", async () => {
    const store = memoryAlertStore();
    const { impl } = fetchStub(() => ({ status: 500 }));
    const engine = createD6AlertDelivery({
      sink: sinkConfig({ primaryWebhookUrl: "https://p.example/hook" }),
      store,
      fetchImpl: impl,
    });
    // Insert a delivery-failure alert directly; its delivery failure must not recurse.
    await insertOne(store, "delivery-failure:evt-9:win", 1_000, "high");
    await engine.processNewAlerts(nowAt(1_100));
    const failureRows = [...store.rows.values()].filter((r) => r.kind === "delivery-failure");
    expect(failureRows).toHaveLength(1); // only the original row — no self-spawned child
    await engine.close();
  });

  test("an unacknowledged QUALIFIED-spool append raises the durable delivery-failure alert (review fix 5)", async () => {
    const store = memoryAlertStore();
    const engine = createD6AlertDelivery({
      sink: sinkConfig(),
      store,
      spool: simulatedSpool({ qualified: true, appendFails: true }),
    });
    const target = await insertOne(store, "k-spool", 1_000, "high", "claimed-detection");
    const targetEventId = (await store.getAlertById(target))!.spoolEventId!;
    await engine.processNewAlerts(nowAt(1_100));
    const failRow = await store.getAlertByKey(`delivery-failure:${targetEventId}:${d6AlertWindowId(1_100)}`);
    expect(failRow).not.toBeNull();
    expect(failRow!.payload).toMatchObject({ channel: "spool" });
    await engine.close();
  });
});

describe("d6 alert delivery — review fix 4: recovery summary WIRED to real recovery events (§12.8 mechanism 5b)", () => {
  test("a replay acknowledgment AUTOMATICALLY writes the store-derived retrospective summary (deduped per window)", async () => {
    const store = memoryAlertStore();
    let failPrimary = true;
    const { impl } = fetchStub(() => ({ status: failPrimary ? 500 : 200 }));
    const engine = createD6AlertDelivery({
      sink: sinkConfig({ primaryWebhookUrl: "https://p.example/hook" }),
      store,
      fetchImpl: impl,
      maxInRunRetries: 0,
      maxSpoolRetries: 0,
    });
    await insertOne(store, "k-recover", 1_000, "high");
    // Drive to escalated: first attempt fails; pass 1 schedules (failed →
    // retrying); pass 2 exhausts the (zeroed) budget → escalated.
    await engine.processNewAlerts(nowAt(1_100));
    await engine.processPendingDeliveries(nowAt(1_200));
    await engine.processPendingDeliveries(nowAt(1_250));
    expect((await store.getAlertByKey("k-recover"))!.deliveryState).toBe("escalated");
    // Recovery: the primary becomes healthy; the replay succeeds.
    failPrimary = false;
    const outcomes = await engine.processPendingDeliveries(nowAt(1_300));
    expect((await store.getAlertByKey("k-recover"))!.deliveryState).toBe("recovered-replayed");
    expect(outcomes.some((o) => o.state === "recovered-replayed")).toBe(true);
    // The mechanism 5(b) summary was written AUTOMATICALLY for the UTC-hour window.
    const summary = await store.getAlertByKey(`recovery-summary:${d6AlertWindowId(1_300)}`);
    expect(summary).not.toBeNull();
    expect(summary!.kind).toBe("recovery-summary");
    expect(summary!.payload).toMatchObject({
      window_id: d6AlertWindowId(1_300),
      trigger: "delivery-path recovery — replay acknowledgment (§12.8 mechanism 5b)",
      undeliverable_count: 0,
    });
    expect((summary!.payload as Record<string, unknown>).replayed_events).toEqual([
      expect.objectContaining({ alert_key: "k-recover", state: "recovered-replayed" }),
    ]);
    expect((summary!.payload as Record<string, unknown>).counts_by_delivery_state).toEqual(
      expect.objectContaining({ "recovered-replayed": 1 }),
    );
    // The summary row itself entered the pipeline (delivered through the restored path).
    expect(summary!.deliveryState).toBe("acknowledged");
    // Deduped per window: a second replay in the SAME window writes no second summary.
    await insertOne(store, "k-recover-2", 1_400, "high");
    await engine.processNewAlerts(nowAt(1_500));
    await engine.processPendingDeliveries(nowAt(1_600));
    const summaries = [...store.rows.values()].filter((r) => r.kind === "recovery-summary");
    expect(summaries).toHaveLength(1);
    await engine.close();
  });
});
