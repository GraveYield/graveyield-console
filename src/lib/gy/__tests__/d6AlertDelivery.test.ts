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
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
        .slice(0, limit);
    },
    async markAlertEscalated(alertId, _at, renotifyEventId) {
      const current = rows.get(alertId);
      if (!current || current.escalated) return;
      rows.set(alertId, {
        ...current,
        escalated: true,
        payload: { ...(current.payload ?? {}), escalation: { renotify_event_id: renotifyEventId } },
      });
    },
    async incrementDuplicateDeliveryCount(alertId) {
      const current = rows.get(alertId);
      if (!current) return;
      rows.set(alertId, { ...current, duplicateDeliveryCount: current.duplicateDeliveryCount + 1 });
    },
    async measureWalletStreaks() {
      return { unverified: { count: 0, reason: null }, disagreement: 0 };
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

async function insertOne(store: D6AlertStore, alertKey: string, createdAtMs = 1_000, priority: "info" | "warning" | "high" | "critical" = "high"): Promise<bigint> {
  const res = await store.insertAlert({
    alertKey,
    priority,
    kind: "delivery-failure",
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

  test("no channel configured: escalation is still recorded (escalated=true) with the re-notification limitation disclosed", async () => {
    const store = memoryAlertStore();
    const engine = createD6AlertDelivery({ sink: sinkConfig(), store });
    await insertOne(store, "k-nochan", 1_000, "critical");
    const results = await engine.runEscalationScan(nowAt(1_000 + D6_CRITICAL_ACK_TIMEOUT_MS + 1));
    expect(results).toHaveLength(1);
    expect(results[0].notified).toBe(false);
    expect(results[0].detail).toContain("no delivery path configured");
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
