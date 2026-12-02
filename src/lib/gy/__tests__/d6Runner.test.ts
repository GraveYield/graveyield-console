// D6-3 battery — runner semantics (GY-D6-SPEC-002 v1.16-draft §12.1–§12.4,
// §19.1/§19.3; D6-A-4.1/4.2/4.12/4.16/4.20 postures, D6-A-16.1/16.10/16.11
// instrumentation). Runs against an in-memory store fake and stub RPC — the
// store-level persistence proofs live in d6Store.test.ts (real PostgreSQL).

/// <reference types="bun-types" />
import { describe, test, expect } from "bun:test";

import {
  governingObsIndices,
  scaledProviderWindowBudget,
  D6_RUNNER_APPROVED_DEFAULTS,
  loadD6RunnerConfig,
  runD6Tick,
  d6RunKey,
  type D6TickDeps,
  type D6InventoryProvider,
} from "../d6/runner";
import { createD6HealthEmitter, type D6HealthEmitter } from "../d6/health";
import { createLocalOnlyCoordination, type D6CoordinationPoint } from "../d6/coordination";
import { loadD6ObservationConfig, D6_GENESIS_HASH_TABLE, type D6ObservationConfig } from "../d6/config";
import type { D6Store, D6WalletWriteInput, D6WalletWriteResult, D6RunRegistration, D6RunCompletion } from "../d6/store";
import type { D6ObservationInsert } from "../d6/store";
import type { D6ProviderInput } from "../d6/observation";
import type { D6Rpc } from "../d6/rpc";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function b58(bytes: Uint8Array): string {
  let n = BigInt("0x" + Buffer.from(bytes).toString("hex"));
  let s = "";
  while (n > 0n) {
    s = ALPHABET[Number(n % 58n)] + s;
    n /= 58n;
  }
  for (const b of bytes) {
    if (b !== 0) break;
    s = "1" + s;
  }
  return s || "1";
}
function wallet(seed: number): string {
  const bytes = new Uint8Array(32);
  bytes[0] = seed & 0xff;
  bytes[1] = (seed >> 8) & 0xff;
  bytes[2] = 0xee;
  return b58(bytes);
}
const GRAVEVAULT = b58(new Uint8Array(32).fill(1));
const POOL = b58(new Uint8Array(32).fill(2));
const LP_MINT = b58(new Uint8Array(32).fill(3));

function observationConfig(): D6ObservationConfig {
  const load = loadD6ObservationConfig({
    GY_D6_CLUSTER: "devnet",
    GY_D6_GRAVEVAULT_PROGRAM_ID: GRAVEVAULT,
    GY_D6_POOL_ADDRESS: POOL,
    GY_D6_LP_MINT: LP_MINT,
    GY_D6_RPC_PRIMARY_URL: "https://primary.example/rpc",
  });
  if (!load.ok) throw new Error("fixture config failed: " + JSON.stringify(load.errors));
  return load.config;
}

/** Stub RPC. `failFirst` makes getMultipleAccounts throw once (per provider)
 * to drive the retry ladder. All calls are counted (D6-A-16.1). */
function stubRpc(opts: { failBatchFirst?: boolean; failEveryBatch?: boolean } = {}): D6Rpc & { counts: { genesis: number; probes: number; batches: number } } {
  let genesis = 0;
  let probes = 0;
  let batches = 0;
  let failed = false;
  return {
    counts: { get genesis() { return genesis; }, get probes() { return probes; }, get batches() { return batches; } },
    async getGenesisHash() {
      genesis += 1;
      return D6_GENESIS_HASH_TABLE.devnet;
    },
    async getSlotFinalized() {
      probes += 1;
      return 4_000_000;
    },
    async getMultipleAccountsFinalized(_keys: string[], _minContextSlot: number) {
      batches += 1;
      if (opts.failEveryBatch) {
        throw new Error("simulated provider outage (every batch)");
      }
      if (opts.failBatchFirst && !failed) {
        failed = true;
        throw new Error("simulated provider outage");
      }
      // Both PDAs absent: a legal, successful absence read.
      return { contextSlot: 4_000_000, values: [null, null] };
    },
    async getAccountFinalized() {
      return null;
    },
  };
}

function providers(rpc: D6Rpc, withSecondary = true): D6ProviderInput[] {
  const out: D6ProviderInput[] = [{ role: "primary", rpc, providerId: "https://primary.example/rpc" }];
  if (withSecondary) out.push({ role: "secondary", rpc, providerId: "https://secondary.example/rpc" });
  return out;
}

function inventoryProvider(wallets: string[], approved = true): D6InventoryProvider {
  return {
    async load() {
      return {
        status: approved ? "approved" : "missing",
        inventoryId: approved ? "inv-1" : null,
        version: approved ? 1 : null,
        membership: "current",
        scopeMatch: true,
      };
    },
    wallets: () => wallets,
    poolAddress: POOL,
  };
}

interface RecordedRun { registration: D6RunRegistration; completion: D6RunCompletion | null; writes: D6WalletWriteInput[] }
function fakeStore(opts: { unhealthy?: boolean; onDemandUsedToday?: number; failWallet?: string; failCompleteRun?: boolean } = {}): D6Store & { recorded: Map<string, RecordedRun> } {
  const onDemandUsedToday = opts.onDemandUsedToday ?? 0;
  const recorded = new Map<string, RecordedRun>();
  return {
    recorded,
    async applyMigrations() {},
    async registerRun(reg: D6RunRegistration) {
      if (opts.unhealthy) throw new Error("store unhealthy");
      if (recorded.has(reg.runKey)) return { runId: recorded.get(reg.runKey)!.registration.runId, alreadyPresent: true };
      recorded.set(reg.runKey, { registration: reg, completion: null, writes: [] });
      return { runId: reg.runId, alreadyPresent: false };
    },
    async completeRun(runId: string, completion: D6RunCompletion) {
      if (opts.failCompleteRun) throw new Error("simulated completeRun failure");
      for (const r of recorded.values()) if (r.registration.runId === runId) r.completion = completion;
    },
    async persistWalletEvidence(input: D6WalletWriteInput): Promise<D6WalletWriteResult> {
      if (opts.unhealthy) throw new Error("store unhealthy");
      if (opts.failWallet === input.wallet) throw new Error(`simulated wallet-unit failure for ${input.wallet}`);
      const run = [...recorded.values()].find((r) => r.registration.runId === input.runId);
      run?.writes.push(input);
      return {
        lockKey: 1n,
        prevState: null,
        acceptedContextSlot: null,
        insertedObservationIds: input.observations.map((_, i) => BigInt(i + 1)),
        staleMarks: input.observations.map(() => false),
        classificationInserted: true,
        transitionInserted: input.transition !== null,
        transitionRefusal: null,
      };
    },
    async walletPreState() {
      return { authoritative: null, acceptedContextSlot: null };
    },
    async incompleteRuns() {
      return [];
    },
    async registerOnDemandRun(
      reg: D6RunRegistration,
      dailyCap: number,
      dayStart: Date,
    ): Promise<{ runId: string; inserted: boolean; reason: "cap-exhausted" | "duplicate-run-key" | null }> {
      // Synchronous simulation of the atomic store op (the REAL atomicity is
      // proven by the PostgreSQL concurrency test at the cap boundary).
      const usedToday = [...recorded.values()].filter(
        (r) => r.registration.runKind === "on_demand" && r.registration.startedAt >= dayStart,
      ).length;
      if (usedToday >= dailyCap) return { runId: reg.runId, inserted: false, reason: "cap-exhausted" };
      const recorded1 = { registration: reg, completion: null as D6RunCompletion | null, writes: [] as D6WalletWriteInput[] };
      if (recorded.has(reg.runKey)) return { runId: recorded.get(reg.runKey)!.registration.runId, inserted: false, reason: "duplicate-run-key" };
      recorded.set(reg.runKey, recorded1);
      return { runId: reg.runId, inserted: true, reason: null };
    },
    async lastCompletedScheduledRun() {
      return null;
    },
    async ping() {
      if (opts.unhealthy) throw new Error("store unhealthy");
    },
    async close() {},
  } as unknown as D6Store & { recorded: Map<string, RecordedRun> };
}

function healthStub(): D6HealthEmitter & { readonly events: Array<Record<string, unknown>>; readonly pings: number } {
  const emitter = createD6HealthEmitter({ config: { primaryWebhookUrl: null, secondaryWebhookUrl: null, independenceRef: null, pingUrl: null, spoolRef: null } });
  const events: Array<Record<string, unknown>> = [];
  let pings = 0;
  return {
    ...emitter,
    get events() {
      return events;
    },
    get pings() {
      return pings;
    },
    async ping(metadata: Record<string, unknown>) {
      pings += 1;
      events.push({ type: "ping", ...metadata });
      return { accepted: false, detail: "no ping URL configured" };
    },
    async emit(event: Parameters<D6HealthEmitter["emit"]>[0]) {
      events.push({ type: "event", ...event });
      return { eventId: event.eventId, state: "created" as const, ackKind: null, attemptKind: "initial" as const, detail: "no path" };
    },
  } as unknown as D6HealthEmitter & { readonly events: Array<Record<string, unknown>>; readonly pings: number };
}

function coordinationStub(): D6CoordinationPoint & { refusals: number } {
  const coord = createLocalOnlyCoordination();
  return { ...coord, refusals: 0 } as unknown as D6CoordinationPoint & { refusals: number };
}

function runnerConfig(over: { capacityMaxInventory?: number | null } = {}) {
  const env = {
    GY_D6_DATABASE_URL: "postgresql://db/gy",
    GY_D6_COORDINATION_MODE: "local-only",
    ...(over.capacityMaxInventory !== undefined ? { GY_D6_CAPACITY_MAX_INVENTORY: String(over.capacityMaxInventory) } : {}),
  };
  const load = loadD6RunnerConfig(env, { ok: true, config: observationConfig() }, "test-version");
  if (!load.ok) throw new Error("runner config fixture failed: " + load.errors.join("; "));
  return load.config;
}

function deps(over: Partial<D6TickDeps> & { store: D6Store; config: ReturnType<typeof runnerConfig> }): D6TickDeps {
  const { store, config, ...rest } = over;
  return Object.assign(
    {
      kind: "scheduled" as const,
      tickMs: 1_700_000_000_000,
      scope: "inventory-v1",
      providers: providers(stubRpc()),
      inventoryProvider: inventoryProvider([wallet(1), wallet(2), wallet(3)]),
      store,
      config,
      health: healthStub(),
      coordination: coordinationStub(),
      clock: () => 1_700_000_000_000,
      sleep: async () => {},
      instanceId: "test-instance",
    },
    rest,
  ) as D6TickDeps;
}

// ---------------------------------------------------------------------------
// Request arithmetic (§19.1, D6-A-16.1/16.2)
// ---------------------------------------------------------------------------

describe("d6 runner — §19.1 call-pattern instrumentation (D6-A-16.1/16.2)", () => {
  test("one run attempt with N wallets issues exactly 4 shared + 2N per-wallet requests — shared probes are NOT per-wallet", async () => {
    const rpc = stubRpc();
    const store = fakeStore();
    const cfg = runnerConfig({ capacityMaxInventory: 10 });
    const ws = [wallet(1), wallet(2), wallet(3)];
    const result = await runD6Tick(deps({ store, config: cfg, providers: providers(rpc), inventoryProvider: inventoryProvider(ws) }));
    expect(result.status).toBe("executed");
    expect(result.outcome).toBe("completed");
    // 2 providers × (1 genesis + 1 probe) = 4 shared — issued ONCE per attempt.
    expect(rpc.counts.genesis).toBe(2);
    expect(rpc.counts.probes).toBe(2);
    // 1 batched getMultipleAccounts per wallet per provider = 2N.
    expect(rpc.counts.batches).toBe(2 * ws.length);
    expect(result.requestCounts.shared).toBe(4);
    expect(result.requestCounts.perWallet).toBe(2 * ws.length);
  });

  test("§12.2: every retry attempt re-issues the shared probes (attempt 2 = +4 shared, +2 per wallet)", async () => {
    const rpc = stubRpc({ failBatchFirst: true }); // attempt 1 fails, attempt 2 succeeds
    const store = fakeStore();
    const cfg = runnerConfig({ capacityMaxInventory: 10 });
    const ws = [wallet(1)];
    const result = await runD6Tick(deps({ store, config: cfg, providers: providers(rpc), inventoryProvider: inventoryProvider(ws) }));
    expect(result.outcome).toBe("completed");
    expect(rpc.counts.genesis).toBe(4); // 2 providers × 2 attempts
    expect(rpc.counts.probes).toBe(4);
    expect(rpc.counts.batches).toBe(4); // attempt 1 (fail) + attempt 2 (ok), 1 wallet × 2 providers
    // Each attempt is its own observation row (§13.2).
    const writes = store.recorded.get(result.runKey)?.writes ?? [];
    expect(writes.length).toBe(1);
    expect(writes[0].observations.map((o) => o.attemptNo).sort()).toEqual([1, 1, 2, 2]);
  });
});

// ---------------------------------------------------------------------------
// Lifecycle behaviors
// ---------------------------------------------------------------------------

describe("d6 runner — lifecycle (D6-A-4.1/4.12/4.16/4.20 postures)", () => {
  test("D6-A-4.1: a duplicate run_key no-ops (second worker never re-executes the wallets)", async () => {
    const store = fakeStore();
    const cfg = runnerConfig({ capacityMaxInventory: 10 });
    const health = healthStub();
    const shared = deps({ store, health, config: cfg, providers: providers(stubRpc()), inventoryProvider: inventoryProvider([wallet(1)]) });
    const first = await runD6Tick(shared);
    expect(first.status).toBe("executed");
    const second = await runD6Tick({ ...shared, providers: providers(stubRpc()) });
    expect(second.status).toBe("skipped-duplicate-run-key");
    expect(second.detail).toMatch(/no-ops on the unique constraint/);
    // The duplicate added NO wallet writes.
    expect(store.recorded.get(first.runKey)!.writes.length).toBe(1);
  });

  test("correction 2 / D6-A-4.20: store unavailable ⇒ OOB store-unavailable event WITHOUT any DB write, and the read-only claim-evidence observation CONTINUES", async () => {
    const rpc = stubRpc();
    const store = fakeStore({ unhealthy: true });
    const health = healthStub();
    const observed: string[] = [];
    const cfg = runnerConfig({ capacityMaxInventory: 10 });
    const ws = [wallet(1), wallet(2)];
    const result = await runD6Tick(deps({
      store, health, config: cfg, providers: providers(rpc),
      inventoryProvider: inventoryProvider(ws),
      onWalletObserved: (r) => observed.push(r.wallet),
    }));
    expect(result.status).toBe("store-unavailable");
    expect(result.detail).toMatch(/read-only claim-evidence observation continued/);
    expect(result.detail).toMatch(/NO database write attempted/);
    // The observation CONTINUED: every inventory wallet was observed (§12.1
    // degraded-mode table), through the coordinated RPC surface.
    expect(observed.sort()).toEqual([...ws].sort());
    expect(result.walletResults.map((w) => w.wallet).sort()).toEqual([...ws].sort());
    expect(result.walletResults.every((w) => w.persisted === false)).toBeTrue();
    expect(result.requestCounts.perWallet).toBe(2 * ws.length);
    expect(rpc.counts.batches).toBe(2 * ws.length);
    // NO database write is attempted: no run row, no wallet unit (the outage
    // marker is never written into the unavailable store, §12.8).
    expect(store.recorded.size).toBe(0);
    // The OOB event went through the health emitter, not the store.
    const evt = health.events.find((e) => e.type === "event");
    expect(evt).toBeDefined();
    expect((evt as Record<string, unknown>).kind).toBe("store-unavailable");
    expect((evt as Record<string, unknown>).priority).toBe("critical");
    // The database health state reflects the ACTUAL outage (finding 6).
    expect(health.snapshot().database).toBe("unavailable");
    // §12.8 liveness semantics (final round, finding 1): the read-only pass
    // COMPLETED during the outage — a terminal outcome — so the runner pings
    // (liveness ≠ successful monitoring). The ping carries the actual
    // outcome; the run is still not persisted.
    expect(health.pings).toBe(1);
    const roPing = health.events.find((e) => e.type === "ping") as Record<string, unknown> | undefined;
    expect(roPing?.outcome).toBe("not-started");
    expect(roPing?.run_id).toBeNull();
  });

  test("correction 2: on-demand during a store outage refuses — the daily cap is unverifiable without the store (fail closed)", async () => {
    const store = fakeStore({ unhealthy: true });
    const cfg = runnerConfig({ capacityMaxInventory: 10 });
    const result = await runD6Tick(deps({ store, config: cfg, kind: "on_demand", scope: wallet(1), providers: providers(stubRpc()), inventoryProvider: inventoryProvider([wallet(1)]) }));
    expect(result.status).toBe("store-unavailable");
    expect(result.detail).toMatch(/daily cap is unverifiable/);
    expect(store.recorded.size).toBe(0);
  });

  test("D6-A-4.16 posture: the dead-man's-switch ping fires after a completed tick — liveness metadata, not monitoring success (final round finding 1)", async () => {
    const store = fakeStore();
    const health = healthStub();
    const cfg = runnerConfig({ capacityMaxInventory: 10 });
    const result = await runD6Tick(deps({ store, health, config: cfg, providers: providers(stubRpc()), inventoryProvider: inventoryProvider([wallet(1)]) }));
    expect(result.outcome).toBe("completed");
    expect(health.pings).toBe(1);
    // The heartbeat carries the completed run's identity (liveness metadata).
    const ping = health.events.find((e) => e.type === "ping");
    expect((ping as Record<string, unknown>).run_id).toBe(result.runId);
    // The scheduler health state comes from the ACTUAL outcome (finding 6).
    expect(health.snapshot().scheduler).toBe("healthy");
    // RPC provider health from actual outcomes (finding 6).
    const snap = health.snapshot();
    expect(Object.keys(snap.rpcProviders).length).toBe(2);
    expect(Object.values(snap.rpcProviders).every((v) => v === "healthy")).toBeTrue();
  });

  test("correction 6: health snapshot defaults are the honest un-proved states — never healthy", () => {
    const snap = createD6HealthEmitter({ config: { primaryWebhookUrl: null, secondaryWebhookUrl: null, independenceRef: null, pingUrl: null, spoolRef: null } }).snapshot();
    expect(snap.scheduler).toBe("stale");
    expect(snap.database).toBe("unavailable");
    expect(snap.retention).toBe("idle");
  });

  test("§12.5 coverage rule: an unapproved inventory halts the run as inventory-rejected — never reduced coverage", async () => {
    const store = fakeStore();
    const cfg = runnerConfig({ capacityMaxInventory: 10 });
    const result = await runD6Tick(deps({ store, config: cfg, providers: providers(stubRpc()), inventoryProvider: inventoryProvider([wallet(1)], false) }));
    expect(result.outcome).toBe("inventory-rejected");
    const run = store.recorded.get(result.runKey)!;
    expect(run.completion?.outcome).toBe("inventory-rejected");
    expect(run.writes.length).toBe(0);
  });

  test("D6-A-16.13: capacity input N unrecorded ⇒ the tick refuses (fail closed), the lease is released", async () => {
    const store = fakeStore();
    const cfg = runnerConfig(); // capacityMaxInventory outstanding (default)
    const result = await runD6Tick(deps({ store, config: cfg, providers: providers(stubRpc()), inventoryProvider: inventoryProvider([wallet(1)]) }));
    expect(result.status).toBe("refused-capacity-unresolved");
    expect(store.recorded.size).toBe(0);
  });

  test("D6-A-16.10/§19.3: an overlapping scheduled tick is SKIPPED while the predecessor executes", async () => {
    const store = fakeStore();
    const cfg = runnerConfig({ capacityMaxInventory: 10 });
    const coord = createLocalOnlyCoordination();
    const health = healthStub();
    const shared = deps({ store, health, config: cfg, providers: providers(stubRpc()), inventoryProvider: inventoryProvider([wallet(1)]) });
    // Hold the scheduled lease externally (predecessor still executing).
    const held = await coord.admitRun({ kind: "scheduled", minuteBucket: Math.floor(1_700_000_000_000 / 60_000), instanceId: "other" }, cfg.coordination);
    expect(held.admitted).toBeTrue();
    const result = await runD6Tick({ ...shared, coordination: coord });
    expect(result.status).toBe("skipped-overlap");
    expect(result.detail).toMatch(/overlapping tick skipped/);
    // §12.8 liveness (final round finding 1): a refusal is still a terminal
    // tick outcome — the runner proves it is alive even when it skips.
    expect(health.pings).toBe(1);
    await coord.close();
  });

  test("an absent inventory provider fails closed to inventory-missing (never an invented membership)", async () => {
    const store = fakeStore();
    const cfg = runnerConfig({ capacityMaxInventory: 10 });
    const result = await runD6Tick(deps({ store, config: cfg, providers: providers(stubRpc()), inventoryProvider: null }));
    expect(result.outcome).toBe("inventory-rejected");
  });
});

// ---------------------------------------------------------------------------
// Configuration fail-closed (§19.1/§19.3/OD-28)
// ---------------------------------------------------------------------------

describe("d6 runner — configuration disclosure and fail-closed postures", () => {
  test("the outstanding owner inputs are named in disclosures — never silently defaulted", () => {
    const cfg = runnerConfig();
    expect(cfg.capacityMaxInventory).toBeNull();
    expect(cfg.disclosures.join("\n")).toMatch(/GY_D6_CAPACITY_MAX_INVENTORY/);
    expect(cfg.disclosures.join("\n")).toMatch(/OD-28/);
    expect(cfg.disclosures.join("\n")).toMatch(/coordination mode 'local-only'/);
    expect(cfg.disclosures.join("\n")).toMatch(/GY_D6_HEALTH_WEBHOOK_URL unconfigured/);
    expect(cfg.disclosures.join("\n")).toMatch(/spool UNQUALIFIED/);
    expect(cfg.disclosures.join("\n")).toMatch(/GY_D6_HEALTH_PING_URL unconfigured/);
  });

  test("recorded capacity N and health URLs load without errors", () => {
    const env = {
      GY_D6_DATABASE_URL: "postgresql://db/gy",
      GY_D6_COORDINATION_MODE: "local-only",
      GY_D6_CAPACITY_MAX_INVENTORY: "50",
      GY_D6_HEALTH_WEBHOOK_URL: "https://ops.example/hook",
      GY_D6_HEALTH_PING_URL: "https://ping.example/dms",
      GY_D6_HEALTH_SPOOL_REF: "owner-spool-ref-1",
    };
    const load = loadD6RunnerConfig(env, { ok: true, config: observationConfig() }, "test");
    expect(load.ok).toBeTrue();
    if (load.ok) {
      expect(load.config.capacityMaxInventory).toBe(50);
      expect(load.config.health.primaryWebhookUrl).toBe("https://ops.example/hook");
      expect(load.config.health.pingUrl).toBe("https://ping.example/dms");
      expect(load.config.onDemandDailyCap).toBe(D6_RUNNER_APPROVED_DEFAULTS.onDemandDailyCap);
    }
  });

  test("run-key minute bucketing matches the §12.4 format", () => {
    expect(d6RunKey("scheduled", 1_700_000_000_000, "inv")).toBe("scheduled:28333333:inv");
  });
});

// ---------------------------------------------------------------------------
// Correction 1 — provider request coordination enforced THROUGH the runner
// ---------------------------------------------------------------------------

describe("d6 runner — §19.3 request coordination is enforced through the tick (correction 1)", () => {
  test("every RPC request is admission-controlled: in-flight slots are released on completion AND on failure (no leaks through the runner)", async () => {
    const coord = createLocalOnlyCoordination();
    // Failure path: the provider fails every batched read → attempts fail →
    // ladder exhausts; every reserved slot must STILL be released (positive
    // termination evidence on the failure path).
    const failingRpc = stubRpc({ failEveryBatch: true });
    const store = fakeStore();
    const cfg = runnerConfig({ capacityMaxInventory: 10 });
    const result = await runD6Tick(deps({
      store, config: cfg, coordination: coord,
      providers: providers(failingRpc),
      inventoryProvider: inventoryProvider([wallet(1), wallet(2)]),
    }));
    expect(result.outcome).toBe("retry-exhausted");
    // No leaked in-flight slots after a fully failed run.
    expect(coord.countInFlight("https://primary.example/rpc")).toBe(0);
    expect(coord.countInFlight("https://secondary.example/rpc")).toBe(0);
    // Completion path: a healthy run also leaks nothing.
    const coord2 = createLocalOnlyCoordination();
    const okRpc = stubRpc();
    await runD6Tick(deps({
      store: fakeStore(), config: cfg, coordination: coord2,
      providers: providers(okRpc),
      inventoryProvider: inventoryProvider([wallet(3)]),
    }));
    expect(coord2.countInFlight("https://primary.example/rpc")).toBe(0);
    await coord.close();
    await coord2.close();
  });

  test("the provider window budget is enforced BEFORE requests are issued: requests beyond the usable runtime budget are refused (D6-A-16.22 posture)", async () => {
    // quota 3 / factor 1.5, standard 1000 ms window ⇒ usable budget
    // 3 × (1000/1000) ÷ 1.5 = 2 (finding 2: the budget scales with the
    // window). Attempt 1's shared probes (1 genesis + 1 probe per provider)
    // consume the entire budget; every per-wallet batched read must then be
    // REFUSED at admission — the provider must never see request 3 in that
    // window.
    const env = {
      GY_D6_DATABASE_URL: "postgresql://db/gy",
      GY_D6_COORDINATION_MODE: "local-only",
      GY_D6_CAPACITY_MAX_INVENTORY: "10",
      GY_D6_PROVIDER_QUOTA_PER_SECOND: "3",
      GY_D6_PROVIDER_SAFETY_FACTOR: "1.5",
      GY_D6_PROVIDER_WINDOW_MS: "1000",
    };
    const cfg = loadD6RunnerConfig(env, { ok: true, config: observationConfig() }, "test");
    if (!cfg.ok) throw new Error(cfg.errors.join("; "));
    const rpc = stubRpc();
    const store = fakeStore();
    const result = await runD6Tick(deps({
      store, config: cfg.config, providers: providers(rpc),
      inventoryProvider: inventoryProvider([wallet(1)]),
    }));
    // The read beyond the budget was refused (retry ladder exhausts on the
    // frozen clock — the window never frees).
    expect(result.outcome).toBe("retry-exhausted");
    // EXACTLY the budgeted requests hit the provider: 1 genesis + 1 probe per
    // provider (attempt 1 only — every later request is refused at admission,
    // including the shared probes of attempts 2–5).
    expect(rpc.counts.genesis).toBe(2);
    expect(rpc.counts.probes).toBe(2);
    expect(rpc.counts.batches).toBe(0);
    // The refusal is recorded as honest failed-read evidence, never hidden.
    const writes = store.recorded.get(result.runKey)?.writes ?? [];
    expect(writes[0].observations.every((o) => o.responseStatus === "error")).toBeTrue();
  });

  test("correction 1: the on-demand daily cap (D6-OD-19/28) is enforced through the runner via the ATOMIC admission", async () => {
    const cfg = runnerConfig({ capacityMaxInventory: 10 });
    // Fill the cap (60) through the same admission path the runner uses.
    const store = fakeStore();
    for (let i = 0; i < 60; i++) {
      await store.registerOnDemandRun({
        runId: `cap-fill-${i}`, runKind: "on_demand", runKey: `on_demand:capfill:${i}`,
        triggerContext: {}, startedAt: new Date(1_700_000_000_000), softwareVersion: "test",
        cluster: "devnet", genesisHash: "genesis-devnet-DEMO1111111111111111111111111111111111",
      }, 60, new Date(Math.floor(1_700_000_000_000 / 86_400_000) * 86_400_000));
    }
    const health = healthStub();
    const result = await runD6Tick(deps({
      store, health, config: cfg, kind: "on_demand", scope: wallet(1),
      providers: providers(stubRpc()), inventoryProvider: inventoryProvider([wallet(1)]),
    }));
    expect(result.status).toBe("refused-on-demand-cap");
    expect(result.detail).toMatch(/daily cap reached atomically/);
    expect(result.detail).toMatch(/D6-OD-19\/28/);
    // Terminal outcome ⇒ heartbeat (liveness), even for a refusal.
    expect(health.pings).toBe(1);
    // The refused request inserted NOTHING (no row, no wallet unit).
    expect(store.recorded.size).toBe(60);
    // At 59: the run proceeds.
    const store2 = fakeStore();
    for (let i = 0; i < 59; i++) {
      await store2.registerOnDemandRun({
        runId: `cap-fill2-${i}`, runKind: "on_demand", runKey: `on_demand:capfill2:${i}`,
        triggerContext: {}, startedAt: new Date(1_700_000_000_000), softwareVersion: "test",
        cluster: "devnet", genesisHash: "genesis-devnet-DEMO1111111111111111111111111111111111",
      }, 60, new Date(Math.floor(1_700_000_000_000 / 86_400_000) * 86_400_000));
    }
    const result2 = await runD6Tick(deps({
      store: store2, config: cfg, kind: "on_demand", scope: wallet(1),
      providers: providers(stubRpc()), inventoryProvider: inventoryProvider([wallet(1)]),
    }));
    expect(result2.outcome).toBe("completed");
    expect(store2.recorded.size).toBe(60);
  });
});

// ---------------------------------------------------------------------------
// Correction 5 — wallet failure isolation, run-state recording, lease cleanup
// ---------------------------------------------------------------------------

describe("d6 runner — wallet isolation and guaranteed cleanup (correction 5)", () => {
  test("a failed wallet transaction does not abort unrelated wallets; the affected wallet and run are recorded as incomplete", async () => {
    const ws = [wallet(1), wallet(2), wallet(3)];
    const store = fakeStore({ failWallet: ws[1] });
    const health = healthStub();
    const cfg = runnerConfig({ capacityMaxInventory: 10 });
    const result = await runD6Tick(deps({
      store, health, config: cfg, providers: providers(stubRpc()),
      inventoryProvider: inventoryProvider(ws),
    }));
    // Unrelated wallets were persisted.
    const run = store.recorded.get(result.runKey)!;
    const persistedWallets = new Set(run.writes.flatMap((w) => w.observations.map((o) => o.wallet)));
    expect(persistedWallets.has(ws[0])).toBeTrue();
    expect(persistedWallets.has(ws[2])).toBeTrue();
    expect(persistedWallets.has(ws[1])).toBeFalse();
    // The affected wallet is recorded, honestly, in the tick result.
    const failed = result.walletResults.find((w) => w.wallet === ws[1]);
    expect(failed?.persisted).toBeFalse();
    expect(failed?.error).toMatch(/simulated wallet-unit failure/);
    // The run is recorded as incomplete ('aborted') with the affected wallets named.
    expect(result.outcome).toBe("aborted");
    expect(run.completion?.outcome).toBe("aborted");
    expect(run.completion?.errorSummary).toMatch(new RegExp(ws[1].slice(0, 8)));
    expect(run.completion?.errorSummary).toMatch(/run incomplete/);
    // The failure was surfaced as a health event (never silent).
    const evt = health.events.find((e) => e.type === "event" && (e as Record<string, unknown>).kind === "incomplete-runs");
    expect(evt).toBeDefined();
  });

  test("an exception during the run lifecycle records the run aborted and still releases the run lease (finally-guaranteed cleanup)", async () => {
    const coord = createLocalOnlyCoordination();
    // Occupy nothing beforehand; after the failed tick the scheduled lease
    // must be FREE again (a new scheduled run admits).
    const store = fakeStore({ failCompleteRun: true });
    // Force an exception late in the lifecycle: inventory rejection calls
    // completeRun — make THAT throw; the catch records aborted (best effort,
    // also failing) and the finally releases the lease.
    const health = healthStub();
    const cfg = runnerConfig({ capacityMaxInventory: 10 });
    const result = await runD6Tick(deps({
      store, health, config: cfg, coordination: coord,
      providers: providers(stubRpc()),
      inventoryProvider: inventoryProvider([wallet(1)], false), // inventory-missing ⇒ completeRun path
    }));
    expect(result.status).toBe("failed");
    expect(result.outcome).toBe("aborted");
    // Lease cleanup is guaranteed despite the exception path.
    const reAdmit = await coord.admitRun({ kind: "scheduled", minuteBucket: Math.floor(1_700_000_000_000 / 60_000) + 5, instanceId: "next" }, cfg.coordination);
    expect(reAdmit.admitted).toBeTrue();
    // The failure was emitted out of band (run-failed).
    const evt = health.events.find((e) => e.type === "event" && (e as Record<string, unknown>).kind === "run-failed");
    expect(evt).toBeDefined();
    await coord.close();
  });
});

// ---------------------------------------------------------------------------
// Final corrections round — findings 2, 3, 4
// ---------------------------------------------------------------------------

describe("d6 runner — heartbeat liveness semantics (final round finding 1: ping after EVERY terminal outcome)", () => {
  test("a retry-exhausted tick still pings (liveness) — but scheduler health stays degraded", async () => {
    const store = fakeStore();
    const health = healthStub();
    const cfg = runnerConfig({ capacityMaxInventory: 10 });
    const result = await runD6Tick(deps({
      store, health, config: cfg,
      providers: providers(stubRpc({ failEveryBatch: true })),
      inventoryProvider: inventoryProvider([wallet(1), wallet(2)]),
    }));
    expect(result.outcome).toBe("retry-exhausted");
    expect(health.pings).toBe(1); // liveness: the runner is alive, monitoring failed
    const rxPing = health.events.find((e) => e.type === "ping") as Record<string, unknown> | undefined;
    expect(rxPing?.outcome).toBe("retry-exhausted");
    expect(health.snapshot().scheduler).toBe("degraded");
    // The run is still recorded honestly.
    expect(store.recorded.get(result.runKey)?.completion?.outcome).toBe("retry-exhausted");
  });

  test("a run with wallet-persistence failures still pings (liveness) — but scheduler health stays degraded", async () => {
    const ws = [wallet(1), wallet(2)];
    const store = fakeStore({ failWallet: ws[1] });
    const health = healthStub();
    const cfg = runnerConfig({ capacityMaxInventory: 10 });
    const result = await runD6Tick(deps({
      store, health, config: cfg, providers: providers(stubRpc()),
      inventoryProvider: inventoryProvider(ws),
    }));
    expect(result.outcome).toBe("aborted");
    expect(result.walletResults.find((w) => w.wallet === ws[1])?.persisted).toBeFalse();
    expect(health.pings).toBe(1); // liveness
    const wfPing = health.events.find((e) => e.type === "ping") as Record<string, unknown> | undefined;
    expect(wfPing?.outcome).toBe("aborted");
    expect(health.snapshot().scheduler).toBe("degraded");
  });
});

describe("d6 runner — provider request-window budget scaling (final round finding 2)", () => {
  const base = { quotaPerSecond: 120, safetyFactor: 2 };
  test("standard 1000 ms window: budget = quota ÷ factor", () => {
    expect(scaledProviderWindowBudget({ ...base, windowMs: 1_000 })).toBe(60);
  });
  test("shorter 500 ms window: budget scales DOWN proportionally", () => {
    expect(scaledProviderWindowBudget({ ...base, windowMs: 500 })).toBe(30);
  });
  test("longer 2000 ms window: budget scales UP proportionally", () => {
    expect(scaledProviderWindowBudget({ ...base, windowMs: 2_000 })).toBe(120);
  });
  test("a window so short it floors to 0 disables issuance (fail closed, never over-quota)", () => {
    expect(scaledProviderWindowBudget({ quotaPerSecond: 10, safetyFactor: 2, windowMs: 10 })).toBe(0);
  });
});

describe("d6 runner — claim_obs_id governor rule (final correction 3)", () => {
  const mkRow = (over: Partial<D6ObservationInsert>): D6ObservationInsert => ({
    runId: "r", attemptNo: 1, wallet: "w", providerRole: "primary", providerId: "https://a",
    purpose: "scheduled", evidenceClass: "authoritative", responseStatus: "ok", contextSlot: 100n,
    claimRecordPresent: false, recordUnavailableReason: null, claimRecordPda: null, claimRecordData: null,
    claimedAtSlot: null, claimedAtTsSec: null, commitment: "finalized", rpcMethod: "get_multiple_accounts",
    errorCode: null, errorDetail: null, claimRecordProgramId: null, expectedAmmProgramId: null,
    inventoryId: null, inventoryStatus: "approved", genesisHash: null, poolRegistryAmmProgramId: null,
    artifactSha256: null, artifactStatus: null, ...over,
  } as D6ObservationInsert);

  test("positive evidence in a PROVISIONAL observation is still the claim governor — an authoritative absence row never substitutes", () => {
    const rows = [
      // provisional record-PRESENT (freshness-stale read) at slot 150:
      mkRow({ wallet: "w", providerId: "https://a", contextSlot: 150n, claimRecordPresent: true, evidenceClass: "provisional" }),
      // authoritative record-ABSENT at a HIGHER slot 200:
      mkRow({ wallet: "w", providerId: "https://b", contextSlot: 200n, claimRecordPresent: false }),
    ];
    const { claim, recon } = governingObsIndices(rows, 1, true);
    expect(claim).toBe(0); // the provisional positive row — NOT the higher-slot absence row
    expect(recon).toBe(1); // counter-evidence preserved separately
  });

  test("no positive observation persisted ⇒ claim reference stays NULL (never an absence fallback)", () => {
    const rows = [
      mkRow({ wallet: "w", providerId: "https://a", contextSlot: 100n, claimRecordPresent: false }),
      mkRow({ wallet: "w", providerId: "https://b", contextSlot: 200n, claimRecordPresent: false }),
    ];
    expect(governingObsIndices(rows, 1, true).claim).toBeNull();
    // record-absent classifications likewise carry a NULL claim reference:
    expect(governingObsIndices(rows, 1, false).claim).toBeNull();
  });

  test("among multiple positive rows the highest-slot one governs (any evidence class)", () => {
    const rows = [
      mkRow({ wallet: "w", providerId: "https://a", contextSlot: 120n, claimRecordPresent: true, evidenceClass: "provisional" }),
      mkRow({ wallet: "w", providerId: "https://b", contextSlot: 180n, claimRecordPresent: true, evidenceClass: "authoritative" }),
    ];
    expect(governingObsIndices(rows, 1, true).claim).toBe(1);
  });
});

describe("d6 runner — health-state wiring (final correction 4)", () => {
  test("coordination health reflects the ACTUAL admission outcome", async () => {
    const coord = createLocalOnlyCoordination();
    const store = fakeStore();
    const health = healthStub();
    const cfg = runnerConfig({ capacityMaxInventory: 10 });
    await runD6Tick(deps({
      store, health, config: cfg, coordination: coord,
      providers: providers(stubRpc()), inventoryProvider: inventoryProvider([wallet(1)]),
    }));
    expect(health.snapshot().coordination).toBe("local-only"); // actual visibility, not a default
    await coord.close();
  });

  test("a coordination outage sets the coordination state to 'unavailable' — never a stale value", async () => {
    const coord = createLocalOnlyCoordination();
    const throwingCoord: D6CoordinationPoint = {
      ...coord,
      admitRun: async () => { throw new Error("simulated coordination store outage"); },
    };
    const health = healthStub();
    const cfg = runnerConfig({ capacityMaxInventory: 10 });
    const result = await runD6Tick(deps({
      store: fakeStore(), health, config: cfg, coordination: throwingCoord,
      providers: providers(stubRpc()), inventoryProvider: inventoryProvider([wallet(1)]),
    }));
    expect(result.status).toBe("refused-coordination");
    expect(health.snapshot().coordination).toBe("unavailable"); // actual outcome, never a default
    // Terminal outcome ⇒ heartbeat (liveness): the runner itself is alive
    // even though the coordination store is not (§12.8 liveness ≠ health).
    expect(health.pings).toBe(1);
    await coord.close();
  });

  test("provider health is updated during READ-ONLY observation when the database is unavailable", async () => {
    const rpc = stubRpc({ failEveryBatch: true });
    const health = healthStub();
    const cfg = runnerConfig({ capacityMaxInventory: 10 });
    const result = await runD6Tick(deps({
      store: fakeStore({ unhealthy: true }), health, config: cfg,
      providers: providers(rpc), inventoryProvider: inventoryProvider([wallet(1)]),
    }));
    expect(result.status).toBe("store-unavailable");
    // Both providers' reads were refused/failed during the degraded pass.
    const snap = health.snapshot();
    expect(snap.rpcProviders["https://primary.example/rpc"]).toBe("unavailable");
    expect(snap.rpcProviders["https://secondary.example/rpc"]).toBe("unavailable");
    expect(snap.database).toBe("unavailable");
  });
});
