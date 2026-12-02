// D6-3 battery — runner semantics (GY-D6-SPEC-002 v1.16-draft §12.1–§12.4,
// §19.1/§19.3; D6-A-4.1/4.2/4.12/4.16/4.20 postures, D6-A-16.1/16.10/16.11
// instrumentation). Runs against an in-memory store fake and stub RPC — the
// store-level persistence proofs live in d6Store.test.ts (real PostgreSQL).

/// <reference types="bun-types" />
import { describe, test, expect } from "bun:test";

import {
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
function stubRpc(opts: { failBatchFirst?: boolean } = {}): D6Rpc & { counts: { genesis: number; probes: number; batches: number } } {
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
function fakeStore(opts: { unhealthy?: boolean } = {}): D6Store & { recorded: Map<string, RecordedRun> } {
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
      for (const r of recorded.values()) if (r.registration.runId === runId) r.completion = completion;
    },
    async persistWalletEvidence(input: D6WalletWriteInput): Promise<D6WalletWriteResult> {
      if (opts.unhealthy) throw new Error("store unhealthy");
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
    const shared = deps({ store, config: cfg, providers: providers(stubRpc()), inventoryProvider: inventoryProvider([wallet(1)]) });
    const first = await runD6Tick(shared);
    expect(first.status).toBe("executed");
    const second = await runD6Tick({ ...shared, providers: providers(stubRpc()) });
    expect(second.status).toBe("skipped-duplicate-run-key");
    expect(second.detail).toMatch(/no-ops on the unique constraint/);
    // The duplicate added NO wallet writes.
    expect(store.recorded.get(first.runKey)!.writes.length).toBe(1);
  });

  test("D6-A-4.20 posture: store unavailable ⇒ NO DB write is attempted, an OOB store-unavailable event is emitted, and the heartbeat still fires", async () => {
    const store = fakeStore({ unhealthy: true });
    const health = healthStub();
    const cfg = runnerConfig({ capacityMaxInventory: 10 });
    const result = await runD6Tick(deps({ store, health, config: cfg, providers: providers(stubRpc()), inventoryProvider: inventoryProvider([wallet(1)]) }));
    expect(result.status).toBe("store-unavailable");
    expect(result.detail).toMatch(/no DB write attempted/);
    // No run row, no wallet unit — the outage marker is never written into the
    // unavailable store (§12.8).
    expect(store.recorded.size).toBe(0);
    // The OOB event went through the health emitter, not the store.
    const evt = health.events.find((e) => e.type === "event");
    expect(evt).toBeDefined();
    expect((evt as Record<string, unknown>).kind).toBe("store-unavailable");
    expect((evt as Record<string, unknown>).priority).toBe("critical");
    // §12.8 mechanism 4: the heartbeat fired regardless of store state.
    expect(health.pings).toBe(1);
  });

  test("D6-A-4.16 posture: the dead-man's-switch ping fires at every completed tick (liveness only)", async () => {
    const store = fakeStore();
    const health = healthStub();
    const cfg = runnerConfig({ capacityMaxInventory: 10 });
    await runD6Tick(deps({ store, health, config: cfg, providers: providers(stubRpc()), inventoryProvider: inventoryProvider([wallet(1)]) }));
    expect(health.pings).toBe(1);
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
    const shared = deps({ store, config: cfg, providers: providers(stubRpc()), inventoryProvider: inventoryProvider([wallet(1)]) });
    // Hold the scheduled lease externally (predecessor still executing).
    const held = await coord.admitRun({ kind: "scheduled", minuteBucket: Math.floor(1_700_000_000_000 / 60_000), instanceId: "other" }, cfg.coordination);
    expect(held.admitted).toBeTrue();
    const result = await runD6Tick({ ...shared, coordination: coord });
    expect(result.status).toBe("skipped-overlap");
    expect(result.detail).toMatch(/overlapping tick skipped/);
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
