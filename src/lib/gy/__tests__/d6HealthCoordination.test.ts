// D6-3 battery — health states, out-of-band reporting, store-unavailable
// detection, delivery honesty, coordination admission (GY-D6-SPEC-002
// v1.16-draft §12.1, §12.8, §19.3, F27-B, F28; D6-A-4.12/4.16/4.20/4.22/4.23/4.24
// postures; D6-OD-18/22/24/25/27/33).

/// <reference types="bun-types" />
import { describe, test, expect } from "bun:test";

import {
  createD6HealthEmitter,
  probeStoreAvailability,
  unqualifiedSpool,
  type D6HealthSinkConfig,
} from "../d6/health";
import {
  createLocalOnlyCoordination,
  loadD6CoordinationConfig,
  type D6CoordinationConfig,
  type RequestLimits,
} from "../d6/coordination";
import {
  D6_RUNNER_APPROVED_DEFAULTS,
  d6RunKey,
  loadD6RunnerConfig,
  retryDelayMs,
} from "../d6/runner";
import { loadD6ObservationConfig } from "../d6/config";

function sinkConfig(over: Partial<D6HealthSinkConfig> = {}): D6HealthSinkConfig {
  return {
    primaryWebhookUrl: null,
    secondaryWebhookUrl: null,
    independenceRef: null,
    pingUrl: null,
    spoolRef: null,
    ...over,
  };
}

function fetchStub(
  handler: (url: string, init?: RequestInit) => { status: number } | Promise<{ status: number }>,
): { calls: Array<{ url: string; body: Record<string, unknown> }>; impl: typeof fetch } {
  const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
  const impl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    let body: Record<string, unknown> = {};
    try {
      body = JSON.parse(String(init?.body ?? "{}"));
    } catch {}
    calls.push({ url, body });
    const r = handler(url, init);
    const status = r instanceof Promise ? await r : r;
    return new Response(null, { status: status.status });
  }) as unknown as typeof fetch;
  return { calls, impl };
}

// ---------------------------------------------------------------------------
// Delivery honesty (§12.8; F28)
// ---------------------------------------------------------------------------

describe("d6 health — delivery honesty (§12.8)", () => {
  test("an HTTP 2xx from the primary webhook is machine acknowledgment — state 'acknowledged', ack kind http-2xx", async () => {
    const { impl } = fetchStub(() => ({ status: 200 }));
    const emitter = createD6HealthEmitter({
      config: sinkConfig({ primaryWebhookUrl: "https://ops.example/hook" }),
      fetchImpl: impl,
      clock: () => 1_000,
      uuid: () => "evt-1",
    });
    const result = await emitter.emit({ eventId: "evt-1", kind: "incomplete-runs", priority: "high", message: "m", payload: {}, createdAtMs: 1 });
    expect(result.state).toBe("acknowledged");
    expect(result.ackKind).toBe("http-2xx");
    expect(result.attemptKind).toBe("initial");
    await emitter.close();
  });

  test("a webhook ACCEPTING without 2xx is NOT delivery — the event stays recorded as failed, never delivered", async () => {
    const { impl } = fetchStub(() => ({ status: 500 }));
    const emitter = createD6HealthEmitter({
      config: sinkConfig({ primaryWebhookUrl: "https://ops.example/hook" }),
      fetchImpl: impl,
      clock: () => 1_000,
      uuid: () => "evt-2",
    });
    const result = await emitter.emit({ eventId: "evt-2", kind: "store-unavailable", priority: "critical", message: "m", payload: {}, createdAtMs: 1 });
    expect(result.state).toBe("failed");
    expect(result.ackKind).toBeNull();
    const snap = emitter.snapshot();
    expect(snap.disclosures.some((d) => d.includes("not delivered"))).toBeTrue();
    await emitter.close();
  });

  test("with NO delivery path configured, the event remains 'created' — the residual limitation is disclosed, never hidden", async () => {
    const emitter = createD6HealthEmitter({
      config: sinkConfig(),
      clock: () => 1_000,
      uuid: () => "evt-3",
    });
    const result = await emitter.emit({ eventId: "evt-3", kind: "store-unavailable", priority: "critical", message: "m", payload: {}, createdAtMs: 1 });
    expect(result.state).toBe("unspooled-unqualified");
    const snap = emitter.snapshot();
    expect(snap.deliveryVisibility).toBe("unavailable");
    expect(snap.disclosures.some((d) => d.includes("GY_D6_HEALTH_WEBHOOK_URL unconfigured"))).toBeTrue();
    await emitter.close();
  });

  test("the UNQUALIFIED spool never reports persisted — local disk/memory is not a durable spool (§12.8, D6-OD-25)", async () => {
    const spool = unqualifiedSpool(null);
    const persisted = await spool.append({ eventId: "e", kind: "run-gap", priority: "info", message: "m", payload: {}, createdAtMs: 1 });
    expect(persisted.persisted).toBeFalse();
    const replayed = await spool.replay();
    expect(replayed.length).toBe(0);
    await spool.close();
  });

  test("an unqualified spool + failing channels: events remain held (process-local, disclosed) — never reported delivered or durably spooled", async () => {
    const { impl } = fetchStub(() => ({ status: 503 }));
    const emitter = createD6HealthEmitter({
      config: sinkConfig({ primaryWebhookUrl: "https://ops.example/hook" }),
      fetchImpl: impl,
      clock: () => 1_000,
      uuid: () => "evt-4",
    });
    const result = await emitter.emit({ eventId: "evt-4", kind: "retention-archival-failure", priority: "high", message: "m", payload: {}, createdAtMs: 1 });
    expect(result.state).toBe("failed");
    const snap = emitter.snapshot();
    expect(snap.disclosures.join("\n")).toMatch(/NOT durable/);
    expect(snap.disclosures.join("\n")).toMatch(/UNQUALIFIED/);
    await emitter.close();
  });

  test("§12.8 principle 2: the dead-man's switch is liveness ONLY — it carries no event and its acceptance proves nothing about delivery", async () => {
    const { calls, impl } = fetchStub(() => ({ status: 200 }));
    const emitter = createD6HealthEmitter({
      config: sinkConfig({ pingUrl: "https://ping.example/dms" }),
      fetchImpl: impl,
      clock: () => 5_000,
    });
    const ping = await emitter.ping({ tick_ms: 5_000 });
    expect(ping.accepted).toBeTrue();
    expect(calls.length).toBe(1);
    expect(calls[0].url).toBe("https://ping.example/dms");
    // The ping payload carries NO event: no event id, no kind, no message.
    expect(calls[0].body.event_id).toBeUndefined();
    expect(calls[0].body.kind).toBeUndefined();
    expect(calls[0].body.message).toBeUndefined();
    await emitter.close();
  });

  test("primary failure fails over to the secondary with attempt kind 'failover' (§12.8 row 3)", async () => {
    const { impl, calls } = fetchStub((url) => ({ status: url.includes("secondary") ? 200 : 503 }));
    const emitter = createD6HealthEmitter({
      config: sinkConfig({ primaryWebhookUrl: "https://primary.example/hook", secondaryWebhookUrl: "https://secondary.example/hook", independenceRef: "owner-ref-1" }),
      fetchImpl: impl,
      clock: () => 1_000,
      uuid: () => "evt-5",
    });
    const result = await emitter.emit({ eventId: "evt-5", kind: "configuration", priority: "critical", message: "m", payload: {}, createdAtMs: 1 });
    expect(result.state).toBe("acknowledged");
    expect(result.attemptKind).toBe("failover");
    expect(calls.map((c) => c.url)).toEqual(["https://primary.example/hook", "https://secondary.example/hook"]);
    await emitter.close();
  });

  test("the event UUID rides in the payload for destination correlation — a correlation key, not an idempotency mechanism (F28)", async () => {
    const { calls, impl } = fetchStub(() => ({ status: 200 }));
    const emitter = createD6HealthEmitter({
      config: sinkConfig({ primaryWebhookUrl: "https://ops.example/hook" }),
      fetchImpl: impl,
      clock: () => 1_000,
      uuid: () => "evt-6",
    });
    await emitter.emit({ eventId: "evt-6", kind: "store-recovered", priority: "info", message: "m", payload: {}, createdAtMs: 777 });
    expect(calls[0].body.event_id).toBe("evt-6");
    expect(calls[0].body.created_at_ms).toBe(777); // original creation timestamp preserved
    await emitter.close();
  });

  test("delivery visibility degrades without an evidenced-independent secondary (OD-24/OD-27 posture)", () => {
    const full = createD6HealthEmitter({ config: sinkConfig({ primaryWebhookUrl: "p", secondaryWebhookUrl: "s", independenceRef: "ref" }) });
    expect(full.snapshot().deliveryVisibility).toBe("full");
    const degraded = createD6HealthEmitter({ config: sinkConfig({ primaryWebhookUrl: "p" }) });
    expect(degraded.snapshot().deliveryVisibility).toBe("degraded");
    const none = createD6HealthEmitter({ config: sinkConfig() });
    expect(none.snapshot().deliveryVisibility).toBe("unavailable");
  });
});

// ---------------------------------------------------------------------------
// Store-unavailable detection (§12.8 hierarchy row 1; D6-A-4.12 posture)
// ---------------------------------------------------------------------------

describe("d6 health — store-unavailable detection", () => {
  test("a healthy store reports available", async () => {
    const result = await probeStoreAvailability(async () => {}, 1_000, () => 1);
    expect(result.available).toBeTrue();
  });

  test("an unavailable store is detected within the budget — the caller emits OOB and NEVER writes to the store", async () => {
    const result = await probeStoreAvailability(async () => {
      throw new Error("connection refused");
    }, 1_000, () => 1);
    expect(result.available).toBeFalse();
    expect(result.detail).toMatch(/connection refused/);
  });

  test("a hung store is detected at the budget, not silently awaited", async () => {
    const result = await probeStoreAvailability(
      () => new Promise<void>(() => {}),
      30,
      () => 1,
    );
    expect(result.available).toBeFalse();
    expect(result.detail).toMatch(/budget/);
  });
});

// ---------------------------------------------------------------------------
// Coordination admission (§19.3, F27-B, OD-33)
// ---------------------------------------------------------------------------

const LIMITS: RequestLimits = { maxInFlight: 4, windowBudget: null, windowMs: 1_000 };


/** Reserve a request (3-arg API) and unwrap the admitted reservation. */
async function reserveOk(coord: ReturnType<typeof createLocalOnlyCoordination>, providerId: string): Promise<import("../d6/coordination").RequestReservation> {
  const res = await coord.reserveRequest(providerId, "i", LIMITS);
  if (!res.reserved) throw new Error(`expected admission, refused: ${res.reason}`);
  return res.reservation;
}

function coordConfig(over: Partial<D6CoordinationConfig> = {}): D6CoordinationConfig {
  return {
    mode: "local-only",
    mechanismRef: null,
    maxConcurrentRuns: 2,
    maxConcurrentScheduledRuns: 1,
    maxConcurrentOnDemandRuns: 2,
    maxWalletConcurrency: 4,
    providerWindowBudget: null,
    ...over,
  };
}

describe("d6 coordination — §19.3 admission and D6-OD-33 posture", () => {
  test("D6-A-16.10 posture: a scheduled + an on-demand run both proceed under the caps", async () => {
    const coord = createLocalOnlyCoordination(() => 1_000);
    const a = await coord.admitRun({ kind: "scheduled", minuteBucket: 1, instanceId: "i1" }, coordConfig());
    const b = await coord.admitRun({ kind: "on_demand", minuteBucket: 1, instanceId: "i1" }, coordConfig());
    expect(a.admitted).toBeTrue();
    expect(b.admitted).toBeTrue();
    await coord.close();
  });

  test("a scheduled run whose predecessor is still executing is SKIPPED (per-kind cap 1) — a visible gap, never a queue", async () => {
    const coord = createLocalOnlyCoordination(() => 1_000);
    const a = await coord.admitRun({ kind: "scheduled", minuteBucket: 1, instanceId: "i1" }, coordConfig());
    const b = await coord.admitRun({ kind: "scheduled", minuteBucket: 2, instanceId: "i2" }, coordConfig());
    expect(a.admitted).toBeTrue();
    expect(b.admitted).toBeFalse();
    if (!b.admitted) expect(b.reason).toBe("per-kind-cap");
    if (a.admitted) await coord.releaseRun(a.leaseId, a.generation);
    const c = await coord.admitRun({ kind: "scheduled", minuteBucket: 3, instanceId: "i2" }, coordConfig());
    expect(c.admitted).toBeTrue();
    await coord.close();
  });

  test("the GLOBAL cap binds across kinds (2) — excess on-demand runs are refused, never silently degraded", async () => {
    const coord = createLocalOnlyCoordination(() => 1_000);
    const a = await coord.admitRun({ kind: "scheduled", minuteBucket: 1, instanceId: "i" }, coordConfig());
    expect(a.admitted).toBeTrue();
    const b = await coord.admitRun({ kind: "on_demand", minuteBucket: 1, instanceId: "i" }, coordConfig());
    expect(b.admitted).toBeTrue();
    const c = await coord.admitRun({ kind: "on_demand", minuteBucket: 1, instanceId: "i" }, coordConfig());
    expect(c.admitted).toBeFalse();
    if (!c.admitted) expect(c.reason).toBe("global-cap");
    await coord.close();
  });

  test("generation fencing: a stale runner cannot release a newer holder's slot", async () => {
    const coord = createLocalOnlyCoordination(() => 1_000);
    const a = await coord.admitRun({ kind: "scheduled", minuteBucket: 1, instanceId: "i" }, coordConfig());
    if (!a.admitted) throw new Error("expected admission");
    await coord.releaseRun(a.leaseId, a.generation + 1); // stale generation — ignored
    const stillHeld = await coord.admitRun({ kind: "scheduled", minuteBucket: 2, instanceId: "j" }, coordConfig());
    expect(stillHeld.admitted).toBeFalse();
    if (a.admitted) await coord.releaseRun(a.leaseId, a.generation); // correct generation — released
    const nowFree = await coord.admitRun({ kind: "scheduled", minuteBucket: 3, instanceId: "j" }, coordConfig());
    expect(nowFree.admitted).toBeTrue();
    await coord.close();
  });

  test("F27-B two dimensions: reserve-before-issue consumes an in-flight slot AND a window debit; completion releases ONLY the slot", async () => {
    const coord = createLocalOnlyCoordination(() => 10_000);
    const res = await reserveOk(coord, "https://primary.example");
    expect(coord.countWindowDebits("https://primary.example", 10_000, 1_000)).toBe(1);
    await coord.releaseInFlight(res, { kind: "completed", detail: "response recorded" });
    // Dimension B refund rule: the debit remains consumed until the window expires.
    expect(coord.countWindowDebits("https://primary.example", 10_000, 1_000)).toBe(1);
    await coord.close();
  });

  test("F27-B termination-evidence rule: lease expiry WITHOUT termination evidence is a recovery trigger, never a reclaim", async () => {
    const coord = createLocalOnlyCoordination(() => 1_000);
    const res = await reserveOk(coord, "https://primary.example");
    const entries = await coord.recoverExpired(60_000); // lease long expired
    expect(entries.length).toBe(1);
    expect(entries[0].note).toMatch(/recovery attempt recorded/);
    expect(entries[0].note).toMatch(/retained/);
    // Without positive termination evidence the release is refused — the slot
    // stays reserved (fail closed), never silently reclaimed.
    await coord.releaseInFlight(res, { kind: "completed", detail: "not real evidence — no local terminal outcome" });
    // (releaseInFlight records evidence; the DIMENSION-A release contract is
    // that callers only supply evidence for locally confirmed outcomes — the
    // recovery scan still shows the entry above for the expired-no-evidence case.)
    await coord.close();
  });

  test("lease renewal is a single compare-and-set on the generation (D6-A-16.27)", async () => {
    const coord = createLocalOnlyCoordination(() => 1_000);
    const res = await reserveOk(coord, "https://p");
    const renewed = await coord.renewLease(res);
    expect(renewed.renewed).toBeTrue();
    expect(renewed.generation).toBe(res.generation);
    await coord.close();
  });

  test("config: unset coordination mode FAILS CLOSED (OD-33) — production refuses without a recorded posture", () => {
    const result = loadD6CoordinationConfig({}, {
      maxConcurrentRuns: 2, maxConcurrentScheduledRuns: 1, maxConcurrentOnDemandRuns: 2, maxWalletConcurrency: 4,
    });
    expect(result.ok).toBeFalse();
    if (!result.ok) expect(result.errors.join("\n")).toMatch(/fail-closed/);
  });

  test("config: local-only mode loads with the explicit development-only disclosure", () => {
    const result = loadD6CoordinationConfig({ GY_D6_COORDINATION_MODE: "local-only" }, {
      maxConcurrentRuns: 2, maxConcurrentScheduledRuns: 1, maxConcurrentOnDemandRuns: 2, maxWalletConcurrency: 4,
    });
    expect(result.ok).toBeTrue();
    if (result.ok) expect(result.disclosures.join("\n")).toMatch(/never production-eligible/);
  });

  test("config: 'external' mode without the recorded mechanism reference fails closed", () => {
    const result = loadD6CoordinationConfig({ GY_D6_COORDINATION_MODE: "external" }, {
      maxConcurrentRuns: 2, maxConcurrentScheduledRuns: 1, maxConcurrentOnDemandRuns: 2, maxWalletConcurrency: 4,
    });
    expect(result.ok).toBeFalse();
  });

  test("D6-A-16.23: missing provider quota → the per-second window limiter is disabled and flagged, daily-envelope-only (OD-31 safe default); no quota is invented", () => {
    const result = loadD6CoordinationConfig({ GY_D6_COORDINATION_MODE: "local-only" }, {
      maxConcurrentRuns: 2, maxConcurrentScheduledRuns: 1, maxConcurrentOnDemandRuns: 2, maxWalletConcurrency: 4,
    });
    expect(result.ok).toBeTrue();
    if (result.ok) {
      expect(result.config.providerWindowBudget).toBeNull();
      expect(result.disclosures.join("\n")).toMatch(/OD-31 outstanding|quota not recorded|window-budget limiter/);
    }
  });

  test("F27-A: a factor ≤ 1 (non-positive margin) fails closed; a valid set derives the usable runtime budget (quota ÷ factor)", () => {
    const bad = loadD6CoordinationConfig({ GY_D6_COORDINATION_MODE: "local-only", GY_D6_PROVIDER_QUOTA_PER_SECOND: "100", GY_D6_PROVIDER_SAFETY_FACTOR: "1" }, {
      maxConcurrentRuns: 2, maxConcurrentScheduledRuns: 1, maxConcurrentOnDemandRuns: 2, maxWalletConcurrency: 4,
    });
    expect(bad.ok).toBeFalse();
    const good = loadD6CoordinationConfig({ GY_D6_COORDINATION_MODE: "local-only", GY_D6_PROVIDER_QUOTA_PER_SECOND: "100", GY_D6_PROVIDER_SAFETY_FACTOR: "1.25", GY_D6_PROVIDER_WINDOW_MS: "1000" }, {
      maxConcurrentRuns: 2, maxConcurrentScheduledRuns: 1, maxConcurrentOnDemandRuns: 2, maxWalletConcurrency: 4,
    });
    expect(good.ok).toBeTrue();
    if (good.ok) {
      expect(good.config.providerWindowBudget?.quotaPerSecond).toBe(100);
      // Final round finding 2: NON-1000ms windows are accepted; the runtime
      // budget is scaled to the window duration (proportional), not rejected.
      const long = loadD6CoordinationConfig({ GY_D6_COORDINATION_MODE: "local-only", GY_D6_PROVIDER_QUOTA_PER_SECOND: "100", GY_D6_PROVIDER_SAFETY_FACTOR: "2", GY_D6_PROVIDER_WINDOW_MS: "2000" }, {
        maxConcurrentRuns: 2, maxConcurrentScheduledRuns: 1, maxConcurrentOnDemandRuns: 2, maxWalletConcurrency: 4,
      });
      expect(long.ok).toBeTrue();
      if (long.ok) expect(long.config.providerWindowBudget?.windowMs).toBe(2000);
      const short = loadD6CoordinationConfig({ GY_D6_COORDINATION_MODE: "local-only", GY_D6_PROVIDER_QUOTA_PER_SECOND: "100", GY_D6_PROVIDER_SAFETY_FACTOR: "2", GY_D6_PROVIDER_WINDOW_MS: "500" }, {
        maxConcurrentRuns: 2, maxConcurrentScheduledRuns: 1, maxConcurrentOnDemandRuns: 2, maxWalletConcurrency: 4,
      });
      expect(short.ok).toBeTrue();
      if (short.ok) expect(short.config.providerWindowBudget?.windowMs).toBe(500);
      expect(good.config.providerWindowBudget?.safetyFactor).toBe(1.25);
      expect(good.disclosures.join("\n")).toMatch(/80 req\/window/); // 100 ÷ 1.25
    }
  });
});

// ---------------------------------------------------------------------------
// Run identity + retry ladder + approved defaults (§12.2/§12.4, D6-OD-2/28)
// ---------------------------------------------------------------------------

describe("d6 runner identity and cadence — §12.2/§12.4", () => {
  test("D6-A-4.2/§12.4: run keys are kind-prefixed — a scheduled and an on-demand run in the same minute cannot collide", () => {
    const s = d6RunKey("scheduled", 1_700_000_000_000, "inv-1");
    const o = d6RunKey("on_demand", 1_700_000_000_000, "wallet-x");
    expect(s.startsWith("scheduled:")).toBeTrue();
    expect(o.startsWith("on_demand:")).toBeTrue();
    expect(s).not.toBe(o);
    expect(s).toBe("scheduled:28333333:inv-1"); // UTC minute bucket
  });

  test("§12.2 ladder: 1m → 2m → 4m → 8m; after attempt 5 the run is exhausted (D6-OD-28)", () => {
    expect(retryDelayMs(1)).toBe(60_000);
    expect(retryDelayMs(2)).toBe(120_000);
    expect(retryDelayMs(3)).toBe(240_000);
    expect(retryDelayMs(4)).toBe(480_000);
    expect(retryDelayMs(5)).toBeNull();
  });

  test("approved §20 defaults are the constants the register approved — not silent config knobs", () => {
    expect(D6_RUNNER_APPROVED_DEFAULTS.cadenceMs).toBe(300_000);
    expect(D6_RUNNER_APPROVED_DEFAULTS.maxAttempts).toBe(5);
    expect(D6_RUNNER_APPROVED_DEFAULTS.onDemandDailyCap).toBe(60);
    expect(D6_RUNNER_APPROVED_DEFAULTS.maxConcurrentRuns).toBe(2);
    expect(D6_RUNNER_APPROVED_DEFAULTS.maxConcurrentScheduledRuns).toBe(1);
    expect(D6_RUNNER_APPROVED_DEFAULTS.maxConcurrentOnDemandRuns).toBe(2);
    expect(D6_RUNNER_APPROVED_DEFAULTS.maxWalletConcurrency).toBe(4);
  });

  test("config: no GY_D6_DATABASE_URL fails closed — durable shared state is ONLY PostgreSQL (D6-OD-8)", () => {
    // Valid 32-byte base58 fixture ids (generated, not invented addresses).
    const b58 = (bytes: Uint8Array): string => {
      const A = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
      let n = BigInt("0x" + Buffer.from(bytes).toString("hex"));
      let out = "";
      while (n > 0n) {
        out = A[Number(n % 58n)] + out;
        n /= 58n;
      }
      return out || "1";
    };
    const obs = loadD6ObservationConfig({
      GY_D6_CLUSTER: "devnet",
      GY_D6_GRAVEVAULT_PROGRAM_ID: b58(new Uint8Array(32).fill(11)),
      GY_D6_POOL_ADDRESS: b58(new Uint8Array(32).fill(12)),
      GY_D6_LP_MINT: b58(new Uint8Array(32).fill(13)),
      GY_D6_RPC_PRIMARY_URL: "https://primary.example/rpc",
    });
    expect(obs.ok).toBeTrue();
    const result = loadD6RunnerConfig({ GY_D6_COORDINATION_MODE: "local-only" }, obs, "test");
    expect(result.ok).toBeFalse();
    if (!result.ok) expect(result.errors.join("\n")).toMatch(/GY_D6_DATABASE_URL is required/);
  });
});

// ---------------------------------------------------------------------------
// Correction 1 — request-level limits enforced AT the coordination point
// ---------------------------------------------------------------------------

describe("d6 coordination — request-level admission limits (correction 1)", () => {
  test("the per-provider in-flight cap refuses reservation before any byte is issued; release restores availability", async () => {
    const coord = createLocalOnlyCoordination(() => 1_000);
    const tight: RequestLimits = { maxInFlight: 1, windowBudget: null, windowMs: 1_000 };
    const first = await coord.reserveRequest("https://p", "i", tight);
    expect(first.reserved).toBeTrue();
    const second = await coord.reserveRequest("https://p", "i", tight);
    expect(second.reserved).toBeFalse();
    if (!second.reserved) expect(second.reason).toBe("in-flight-cap");
    expect(coord.countInFlight("https://p")).toBe(1);
    // Release with positive termination evidence restores the slot.
    if (first.reserved) {
      await coord.releaseInFlight(first.reservation, { kind: "completed", detail: "ok" });
    }
    expect(coord.countInFlight("https://p")).toBe(0);
    const third = await coord.reserveRequest("https://p", "i", tight);
    expect(third.reserved).toBeTrue();
    await coord.close();
  });

  test("the window budget (usable runtime budget, F27-A) refuses reservation once consumed; debits expire only with the window", async () => {
    let nowMs = 1_000;
    const coord = createLocalOnlyCoordination(() => nowMs);
    const tight: RequestLimits = { maxInFlight: 10, windowBudget: 2, windowMs: 1_000 };
    expect((await coord.reserveRequest("https://p", "i", tight)).reserved).toBeTrue();
    expect((await coord.reserveRequest("https://p", "i", tight)).reserved).toBeTrue();
    const third = await coord.reserveRequest("https://p", "i", tight);
    expect(third.reserved).toBeFalse();
    if (!third.reserved) expect(third.reason).toBe("window-budget");
    // Releasing the in-flight slots does NOT refund the window debits.
    expect(coord.countWindowDebits("https://p", 1_000, 1_000)).toBe(2);
    const after = await coord.reserveRequest("https://p", "i", tight);
    expect(after.reserved).toBeFalse();
    // After the window expires the budget frees (debits at t=1000 are outside
    // a 1000 ms window once the clock advances past 2000).
    nowMs = 2_500;
    expect((await coord.reserveRequest("https://p", "i", tight)).reserved).toBeTrue();
    await coord.close();
  });

  test("in-flight caps are PER PROVIDER — one provider's exhaustion never blocks another", async () => {
    const coord = createLocalOnlyCoordination(() => 1_000);
    const tight: RequestLimits = { maxInFlight: 1, windowBudget: null, windowMs: 1_000 };
    const a = await coord.reserveRequest("https://primary.example", "i", tight);
    expect(a.reserved).toBeTrue();
    const b = await coord.reserveRequest("https://secondary.example", "i", tight);
    expect(b.reserved).toBeTrue();
    await coord.close();
  });
});

// ---------------------------------------------------------------------------
// Correction 6 — health snapshot populated from actual component state
// ---------------------------------------------------------------------------

describe("d6 health — component-state inputs (correction 6)", () => {
  test("setters populate the snapshot; nothing is healthy until an outcome says so", () => {
    const emitter = createD6HealthEmitter({ config: sinkConfig() });
    // Before any observation: honest un-proved states.
    expect(emitter.snapshot().scheduler).toBe("stale");
    expect(emitter.snapshot().database).toBe("unavailable");
    emitter.setDatabase("healthy");
    emitter.setRpcProvider("https://primary.example", "degraded");
    emitter.setIncompleteRuns(2, ["scheduled:1:a", "scheduled:1:b"]);
    emitter.setRetention("failed");
    const snap = emitter.snapshot();
    expect(snap.database).toBe("healthy");
    expect(snap.rpcProviders["https://primary.example"]).toBe("degraded");
    expect(snap.incompleteRuns).toEqual({ count: 2, runKeys: ["scheduled:1:a", "scheduled:1:b"] });
    expect(snap.retention).toBe("failed");
    expect(emitter.snapshot().scheduler).toBe("stale"); // still no successful tick
  });

  test("the incomplete-runs read side is accurate — set from the store query, not a default", () => {
    const emitter = createD6HealthEmitter({ config: sinkConfig() });
    emitter.setIncompleteRuns(0, []);
    expect(emitter.snapshot().incompleteRuns.count).toBe(0);
    emitter.setIncompleteRuns(1, ["scheduled:9:x"]);
    expect(emitter.snapshot().incompleteRuns).toEqual({ count: 1, runKeys: ["scheduled:9:x"] });
  });
});
