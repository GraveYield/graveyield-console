// D6-2 battery — the read-only claim-observation service, identity binding,
// and the §9 RPC contract.
//
// Governing: GY-D6-SPEC-002 v1.16-draft §8.4 (record validation), §9 (RPC
// finality/freshness/agreement), §10 (identity controls), §17.3/§17.5
// acceptance rows (D6-A-3.*, D6-A-5.*), §16.1 (read-only by construction).
//
// Harness: every RPC interaction runs against injected fakes implementing
// the D6Rpc surface — NO test reaches a real network endpoint (the spec
// requires provider-independent deterministic behavior). The adapter's
// JSON-RPC level is exercised separately with a scripted fetch against an
// .invalid host. Fixtures (program ids, pool, wallets, account bytes) are
// SYNTHETIC test fixtures only — no real chain identity is claimed.

/// <reference types="bun-types" />
import { describe, test, expect } from "bun:test";
import { PublicKey } from "@solana/web3.js";

import {
  D6_GENESIS_HASH_TABLE,
  isBase58_32Bytes,
  loadD6ObservationConfig,
} from "../d6/config";
import { httpRpcAdapter, D6RpcError, type D6Rpc, type D6AccountView } from "../d6/rpc";
import {
  bindIdentityToScope,
  deriveObservationPdas,
  isRetiredGraveVaultProgramId,
  qualifyProviderIndependence,
  verifyProviderGenesis,
  type D6IndependenceRecord,
  type D6ProviderQualification,
} from "../d6/identity";
import { observeWalletClaimEvidence, type D6ObservationRunResult } from "../d6/observation";
import { AccountDisc } from "../vendor/graveyield-sdk/discriminators";

// ------------------------------------------------------------------ fixtures

function pk(byte: number, second = 0): string {
  const b = new Uint8Array(32);
  b[0] = byte;
  b[1] = second;
  return new PublicKey(b).toBase58();
}

const DEVNET = D6_GENESIS_HASH_TABLE.devnet;
const VAULT = pk(0x71);
const POOL = pk(0x72);
const LP_MINT = pk(0x73);
const WALLET = pk(0x74);
const AMM = pk(0x75);
const SALVOR = pk(0x76);
const ROOT = new Uint8Array(32).fill(0xab);

const SLOT = 424_242;
const SALVAGED_AT_SLOT = 420_000n;

function encodePoolRegistry(overrides: Partial<Parameters<typeof encodePoolRegistryBase>[0]> = {}): Uint8Array {
  return encodePoolRegistryBase(overrides);
}

function encodePoolRegistryBase(o: {
  amm?: string;
  pool?: string;
  disc?: Uint8Array;
  owner?: string; // handled at the fake-RPC level (account owner ≠ data)
  totalLamports?: bigint;
  salvagedAtSlot?: bigint;
} = {}): Uint8Array {
  const buf = Buffer.alloc(8 + 32 + 32 + 32 + 32 + 8 + 8 + 8 + 8 + 8 + 1);
  Buffer.from(o.disc ?? AccountDisc.PoolRegistry).copy(buf, 0);
  Buffer.from(new PublicKey(o.amm ?? AMM).toBytes()).copy(buf, 8);
  Buffer.from(new PublicKey(o.pool ?? POOL).toBytes()).copy(buf, 40);
  Buffer.from(new PublicKey(SALVOR).toBytes()).copy(buf, 72);
  Buffer.from(ROOT).copy(buf, 104);
  buf.writeBigUInt64LE(3_000n, 136); // lpTotalSupplyAtSnapshot
  buf.writeBigUInt64LE(o.totalLamports ?? 1_000_000n, 144); // lpHolderPoolTotalLamports
  buf.writeBigUInt64LE(0n, 152); // lpHolderPoolClaimedLamports
  buf.writeBigUInt64LE(o.salvagedAtSlot ?? SALVAGED_AT_SLOT, 160);
  buf.writeBigInt64LE(1_700_000_000n, 168); // salvagedAtTs
  buf.writeUInt8(255, 176); // bump
  return new Uint8Array(buf);
}

function encodeClaimRecord(o: {
  pool?: string;
  holder?: string;
  amount?: bigint;
  claimedAtSlot?: bigint;
  disc?: Uint8Array;
} = {}): Uint8Array {
  const buf = Buffer.alloc(8 + 32 + 32 + 8 + 8 + 8 + 8 + 1);
  Buffer.from(o.disc ?? AccountDisc.ClaimRecord).copy(buf, 0);
  Buffer.from(new PublicKey(o.pool ?? POOL).toBytes()).copy(buf, 8);
  Buffer.from(new PublicKey(o.holder ?? WALLET).toBytes()).copy(buf, 40);
  buf.writeBigUInt64LE(o.amount ?? 250_000n, 72);
  buf.writeBigUInt64LE(1_000n, 80); // lpBalanceAtSnapshot
  buf.writeBigUInt64LE(o.claimedAtSlot ?? 421_000n, 88); // claimedAtSlot (> salvagedAtSlot)
  buf.writeBigInt64LE(1_700_000_100n, 96); // claimedAtTs
  buf.writeUInt8(255, 104);
  return new Uint8Array(buf);
}

function acct(data: Uint8Array, owner: string = VAULT): D6AccountView {
  return { owner, data, lamports: 200_000 };
}

interface FakeProviderScript {
  genesis?: string | Error;
  probe?: number | Error;
  batch?: { contextSlot?: number; values: Array<D6AccountView | null> } | Error | "short-batch";
  singles?: Map<string, { contextSlot?: number; account: D6AccountView | null } | Error>;
}

/** Recording fake implementing the read-only D6Rpc surface. */
class FakeRpc implements D6Rpc {
  readonly calls: Array<{ method: string; keysOrKey?: string[] | string; minContextSlot?: number }> = [];
  constructor(private readonly script: FakeProviderScript) {}
  async getGenesisHash(): Promise<string> {
    this.calls.push({ method: "getGenesisHash" });
    const g = this.script.genesis ?? DEVNET;
    if (g instanceof Error) throw g;
    return g;
  }
  async getSlotFinalized(): Promise<number> {
    this.calls.push({ method: "getSlot" });
    const p = this.script.probe ?? SLOT;
    if (p instanceof Error) throw p;
    return p;
  }
  async getMultipleAccountsFinalized(keys: string[], minContextSlot: number) {
    this.calls.push({ method: "getMultipleAccounts", keysOrKey: keys, minContextSlot });
    const b = this.script.batch ?? { values: [null, null] };
    if (b === "short-batch") return { contextSlot: SLOT + 2, values: [null] };
    if (b instanceof Error) throw b;
    const contextSlot = b.contextSlot ?? SLOT + 2;
    if (contextSlot < minContextSlot) {
      throw new D6RpcError("stale", `served at slot ${contextSlot} below minContextSlot ${minContextSlot}`);
    }
    return { contextSlot, values: b.values };
  }
  async getAccountFinalized(key: string, minContextSlot?: number) {
    this.calls.push({ method: "getAccountInfo", keysOrKey: key, minContextSlot });
    const s = this.script.singles?.get(key);
    if (s instanceof Error) throw s;
    if (!s) return { contextSlot: SLOT + 2, account: null };
    const contextSlot = s.contextSlot ?? SLOT + 2;
    if (minContextSlot !== undefined && contextSlot < minContextSlot) {
      throw new D6RpcError("stale", `served below minContextSlot ${minContextSlot}`);
    }
    return { contextSlot, account: s.account };
  }
}

function baseEnv(overrides: Record<string, string | undefined> = {}): Record<string, string | undefined> {
  return {
    GY_D6_CLUSTER: "devnet",
    GY_D6_GRAVEVAULT_PROGRAM_ID: VAULT,
    GY_D6_POOL_ADDRESS: POOL,
    GY_D6_LP_MINT: LP_MINT,
    GY_D6_RPC_PRIMARY_URL: "https://primary.example/",
    GY_D6_RPC_SECONDARY_URL: "https://secondary.example/",
    ...overrides,
  };
}

function loadOk(overrides: Record<string, string | undefined> = {}) {
  const res = loadD6ObservationConfig(baseEnv(overrides));
  if (!res.ok) throw new Error(`config unexpectedly rejected: ${JSON.stringify(res.errors)}`);
  return res.config;
}

const INDEPENDENCE_OK = () => independenceRecordFixture();

/** A complete, qualified owner-recorded qualification fixture (overridable). */
function qualificationFixture(o: Partial<D6ProviderQualification> & { organization: string }): D6ProviderQualification {
  return {
    administrativeControl: `${o.organization} — admin plane (fixture)`,
    upstreamInfrastructure: `${o.organization} upstream backend (fixture)`,
    upstreamDisclosure: "disclosed",
    sharedDependencies: [],
    ...o,
  };
}

function independenceRecordFixture(
  o: Partial<D6IndependenceRecord> = {},
): D6IndependenceRecord {
  return {
    primary: o.primary ?? qualificationFixture({ organization: "Org A" }),
    secondary: o.secondary ?? qualificationFixture({ organization: "Org B" }),
  };
}

interface ProviderSpec {
  role: "primary" | "secondary";
  rpc: FakeRpc;
  providerId: string;
}

function run(
  providers: FakeRpc[],
  overrides: Partial<Parameters<typeof observeWalletClaimEvidence>[0]> = {},
  configOverrides: Record<string, string | undefined> = {},
): Promise<D6ObservationRunResult> {
  const specs: ProviderSpec[] = providers.map((rpc, i) => ({
    role: i === 0 ? "primary" : "secondary",
    rpc,
    providerId: i === 0 ? "https://primary.example/" : "https://secondary.example/",
  }));
  return observeWalletClaimEvidence({
    config: loadOk(configOverrides),
    wallet: WALLET,
    providers: specs,
    independenceResolver: INDEPENDENCE_OK,
    inventoryId: "test-inventory-digest",
    clock: () => 1_700_000_000_000,
    ...overrides,
  });
}

function defaultScript(): { claimRecord: D6AccountView | null; registry: D6AccountView | null } {
  return { claimRecord: null, registry: acct(encodePoolRegistry()) };
}

function scriptWith(s: Partial<FakeProviderScript> & { claimRecord?: D6AccountView | null; registry?: D6AccountView | null } = {}): FakeRpc {
  const d = defaultScript();
  d.claimRecord = s.claimRecord !== undefined ? s.claimRecord : d.claimRecord;
  const registry = s.registry !== undefined ? s.registry : d.registry;
  const values: Array<D6AccountView | null> = [d.claimRecord, registry];
  const rest = { ...s } as Record<string, unknown>;
  delete rest.claimRecord;
  delete rest.registry;
  return new FakeRpc({ batch: { values }, ...rest } as FakeProviderScript);
}

// ------------------------------------------------------------------ §10.3 config

describe("D6-2 config contract (§10.3; D6-A-5.1/5.2)", () => {
  test("D6-A-5.1: missing GY_D6_GRAVEVAULT_PROGRAM_ID fails closed", () => {
    const res = loadD6ObservationConfig(baseEnv({ GY_D6_GRAVEVAULT_PROGRAM_ID: undefined }));
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.errors.some((e) => e.variable === "GY_D6_GRAVEVAULT_PROGRAM_ID" && e.kind === "required-missing")).toBe(true);
    }
  });

  test("D6-A-5.2: a RETIRED GraveVault generation id fails closed", () => {
    const retired = "Bd5smhQgMrvcRw9j659MNTKySpBJsKZLBKtinCAGs7rg"; // ns2 (data.ts)
    expect(isRetiredGraveVaultProgramId(retired)).toBe(true);
    const res = loadD6ObservationConfig(baseEnv({ GY_D6_GRAVEVAULT_PROGRAM_ID: retired }));
    expect(res.ok).toBe(false);
  });

  test("the genesis table entries match verified live clusters (devnet/mainnet-beta 2026-12-02, testnet DR-018)", () => {
    expect(D6_GENESIS_HASH_TABLE.devnet).toBe("EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG");
    expect(D6_GENESIS_HASH_TABLE.testnet).toBe("4uhcVJyU9pJkvQyS88uRDiswHXSCkY3zQawwpjk2NsNY");
    expect(D6_GENESIS_HASH_TABLE["mainnet-beta"]).toBe("5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d");
  });

  test("accepts GY_D6_CLUSTER=testnet and binds expectedGenesisHash to Solana Testnet (P4.5.7)", () => {
    const cfg = loadOk({ GY_D6_CLUSTER: "testnet" });
    expect(cfg.cluster).toBe("testnet");
    expect(cfg.expectedGenesisHash).toBe("4uhcVJyU9pJkvQyS88uRDiswHXSCkY3zQawwpjk2NsNY");
  });

  test("GraveVault and AMM pins must be DISTINCT identities; AMM pin is optional", () => {
    const conflated = loadD6ObservationConfig(baseEnv({ GY_D6_EXPECTED_AMM_PROGRAM_ID: VAULT }));
    expect(conflated.ok).toBe(false);
    const ok = loadOk({ GY_D6_EXPECTED_AMM_PROGRAM_ID: AMM });
    expect(ok.expectedAmmProgramId).toBe(AMM);
    expect(loadOk().expectedAmmProgramId).toBeNull();
  });

  test("unset primary RPC URL fails closed — no devnet public default exists (§10.3)", () => {
    const res = loadD6ObservationConfig(baseEnv({ GY_D6_RPC_PRIMARY_URL: undefined }));
    expect(res.ok).toBe(false);
  });

  test("HTTP or credential-embedding endpoints are rejected; refs are token-validated", () => {
    expect(loadD6ObservationConfig(baseEnv({ GY_D6_RPC_PRIMARY_URL: "http://primary.example/" })).ok).toBe(false);
    expect(loadD6ObservationConfig(baseEnv({ GY_D6_RPC_PRIMARY_URL: "https://user:pass@primary.example/" })).ok).toBe(false);
    const badRef = loadD6ObservationConfig(baseEnv({ GY_D6_PROVIDER_INDEPENDENCE_REF: "two tokens" }));
    expect(badRef.ok).toBe(false);
    if (!badRef.ok) expect(badRef.errors[0]?.kind).toBe("owner-outstanding-invalid");
  });

  test("owner-outstanding classification: refs may be absent (degradation, not error) but never defaulted", () => {
    const cfg = loadOk();
    expect(cfg.providerIndependenceRef).toBeNull();
    expect(cfg.d5AcceptanceRef).toBeNull();
    // The absence is carried as null and the §10.7/§11.5 gates fail closed.
  });

  test("isBase58_32Bytes rejects wrong-length and non-base58 values", () => {
    expect(isBase58_32Bytes(VAULT)).toBe(true);
    expect(isBase58_32Bytes("0OIl")).toBe(false);
    expect(isBase58_32Bytes("abc")).toBe(false);
  });
});

// ------------------------------------------------------------------ §9.8/§10.5 genesis

describe("D6-2 identity binding — genesis (§9.8, §10.5)", () => {
  test("D6-A-3.23: wrong secondary genesis excludes the secondary (provisional; no authoritative agreement)", async () => {
    const primary = scriptWith({});
    const secondary = scriptWith({ genesis: D6_GENESIS_HASH_TABLE["mainnet-beta"] });
    const runRes = await run([primary, secondary]);
    expect(runRes.aborted).toBeNull();
    const secRows = runRes.observations.filter((r) => r.role === "secondary");
    expect(secRows.length).toBe(1);
    expect(secRows[0]!.evidenceClass).toBe("provisional");
    expect(secRows[0]!.reasonCode).toBe("cluster-mismatch");
    expect(runRes.requiredSignals.some((s) => s.kind === "provider-identity-failure" && s.priority === "high")).toBe(true);
    // With the secondary identity unverified, no dual-provider agreement is
    // possible this run — the primary read IS a primary-only read, so its
    // row is provisional too (§1.4 decision 2 / §9.1 F2, at the observation
    // layer — not merely at the composer).
    const priRows = runRes.observations.filter((r) => r.role === "primary");
    expect(priRows[0]!.evidenceClass).toBe("provisional");
    expect(priRows[0]!.reasonCode).toBe("cluster-mismatch");
    expect(priRows[0]!.reasonDetail).toContain("primary-only evidence is provisional forever");
  });

  test("D6-A-3.24: a genesis hash that differs from its OWN previously recorded value is a provider fault", async () => {
    const primary = scriptWith({});
    const runRes = await run([primary], {
      previousGenesisHashes: { primary: D6_GENESIS_HASH_TABLE["mainnet-beta"] }, // ≠ today's verified value
    });
    expect(runRes.aborted).not.toBeNull();
    expect(runRes.aborted?.reasonCode).toBe("cluster-mismatch");
    expect(runRes.requiredSignals.some((s) => s.kind === "provider-identity-failure" && s.priority === "critical")).toBe(true);
    expect(runRes.observations.every((r) => r.claimEvidence === "record-unavailable")).toBe(true);
  });

  test("D6-A-3.25: genesis check UNAVAILABLE ⇒ the provider is provisional this run", async () => {
    const primary = scriptWith({});
    const secondary = scriptWith({ genesis: new D6RpcError("timeout", "genesis check timed out") });
    const runRes = await run([primary, secondary]);
    expect(runRes.aborted).toBeNull();
    const secRows = runRes.observations.filter((r) => r.role === "secondary");
    expect(secRows[0]!.genesisStatus).toBe("unavailable");
    expect(secRows[0]!.evidenceClass).toBe("provisional");
    expect(runRes.requiredSignals.some((s) => s.kind === "provider-identity-failure")).toBe(true);
  });

  test("primary genesis mismatch aborts the run — zero accepted observations (§9.8/§10.5)", async () => {
    const primary = scriptWith({ genesis: D6_GENESIS_HASH_TABLE["mainnet-beta"] });
    const secondary = scriptWith({});
    const runRes = await run([primary, secondary]);
    expect(runRes.aborted?.reasonCode).toBe("cluster-mismatch");
    expect(runRes.observations.length).toBe(2);
    expect(runRes.observations.every((r) => r.claimEvidence === "record-unavailable" && r.reasonCode === "cluster-mismatch")).toBe(true);
    expect(runRes.requiredSignals.some((s) => s.priority === "critical")).toBe(true);
  });

  test("verifyProviderGenesis never passes on failure — unit level", async () => {
    const failing: D6Rpc = {
      getGenesisHash: async () => {
        throw new D6RpcError("unavailable", "down");
      },
      getSlotFinalized: async () => SLOT,
      getMultipleAccountsFinalized: async () => ({ contextSlot: SLOT, values: [] }),
      getAccountFinalized: async () => null,
    };
    const check = await verifyProviderGenesis(failing, DEVNET, "primary", null);
    expect(check.status).toBe("unavailable");
    expect(check.observed).toBeNull();
    const ok = await verifyProviderGenesis(
      { ...failing, getGenesisHash: async () => DEVNET },
      DEVNET,
      "primary",
      DEVNET,
    );
    expect(ok.status).toBe("verified");
    expect(ok.changedFromPrevious).toBe(false);
  });
});

// ------------------------------------------------------------------ §9.3 freshness

describe("D6-2 freshness (§9.3; D6-A-3.11/3.21)", () => {
  test("D6-A-3.11: secondary finalized head beyond tolerance ⇒ freshness-suspect; its rows are provisional; headLag persisted", async () => {
    const primary = scriptWith({});
    // Secondary probes 33 slots BEHIND the primary but serves its own batch
    // above its own probe (the scenario v1.1's tautological check missed).
    const secondary = scriptWith({ probe: SLOT - 33 });
    const runRes = await run([primary, secondary]);
    expect(runRes.headLag).toBe(33);
    const secFresh = runRes.freshness.find((f) => f.role === "secondary");
    expect(secFresh?.status).toBe("freshness-suspect");
    const secRows = runRes.observations.filter((r) => r.role === "secondary");
    expect(secRows[0]!.evidenceClass).toBe("provisional");
    expect(runRes.requiredSignals.some((s) => s.kind === "provider-freshness" && s.priority === "high")).toBe(true);
  });

  test("D6-A-3.21: head lag within tolerance keeps BOTH providers freshness-eligible (negative of 3.11)", async () => {
    const primary = scriptWith({});
    const secondary = scriptWith({ probe: SLOT - 32 });
    // The owner-recorded independence ref is REQUIRED for any authoritative
    // use of the secondary (§10.7) — configured here, resolved by the fixture.
    const runRes = await run([primary, secondary], {}, { GY_D6_PROVIDER_INDEPENDENCE_REF: "owner-ref" });
    expect(runRes.headLag).toBe(32);
    expect(runRes.freshness.every((f) => f.status === "eligible")).toBe(true);
    expect(runRes.independence?.qualified).toBe(true);
    expect(runRes.observations.every((r) => r.evidenceClass === "authoritative")).toBe(true);
  });

  test("a probe failure makes ALL evidence provisional this run (§9.3 consequences)", async () => {
    const primary = scriptWith({ probe: new D6RpcError("timeout", "probe timed out") });
    const secondary = scriptWith({});
    const runRes = await run([primary, secondary]);
    expect(runRes.freshness.find((f) => f.role === "primary")?.status).toBe("unavailable");
    expect(runRes.observations.find((r) => r.role === "primary")?.claimEvidence).toBe("record-unavailable");
    expect(runRes.observations.find((r) => r.role === "secondary")?.evidenceClass).toBe("provisional");
    expect(runRes.observations.every((r) => r.evidenceClass === "provisional")).toBe(true);
    expect(runRes.requiredSignals.some((s) => s.priority === "warning")).toBe(true);
  });

  test("§9.3 run-wide downgrade: PRIMARY probe failure downgrades the fully-qualified secondary too — every observation row provisional", async () => {
    // The secondary is otherwise FULLY qualified: verified genesis, own probe
    // served, freshness-eligible, shared batch at finalized, independence
    // qualified. Its rows must STILL be provisional: one failed probe means
    // no cross-check was possible, so no evidence in this run is authoritative.
    const primary = scriptWith({ probe: new D6RpcError("timeout", "probe timed out") });
    const secondary = scriptWith({});
    const runRes = await run([primary, secondary], {}, { GY_D6_PROVIDER_INDEPENDENCE_REF: "owner-ref" });
    expect(runRes.independence?.qualified).toBe(true);
    const sec = runRes.observations.find((r) => r.role === "secondary")!;
    expect(sec.genesisStatus).toBe("verified");
    expect(runRes.freshness.find((f) => f.role === "secondary")?.status).toBe("eligible");
    expect(sec.sharedBatch).toBe(true);
    expect(sec.claimEvidence).toBe("record-absent"); // the read itself succeeded
    expect(runRes.observations.every((r) => r.evidenceClass === "provisional")).toBe(true);
    expect(sec.reasonCode).toBe("rpc-unavailable");
    expect(sec.reasonDetail).toContain("ALL evidence in this run is provisional");
    expect(runRes.observations.find((r) => r.role === "primary")!.evidenceClass).toBe("provisional");
  });

  test("§9.3 run-wide downgrade: SECONDARY probe failure downgrades the fully-qualified primary too — every observation row provisional; positive evidence preserved", async () => {
    const primary = scriptWith({ claimRecord: acct(encodeClaimRecord()) }); // healthy + positive evidence
    const secondary = scriptWith({ probe: new D6RpcError("timeout", "probe timed out") });
    const runRes = await run([primary, secondary], {}, { GY_D6_PROVIDER_INDEPENDENCE_REF: "owner-ref" });
    expect(runRes.independence?.qualified).toBe(true);
    const prim = runRes.observations.find((r) => r.role === "primary")!;
    expect(prim.claimEvidence).toBe("record-present"); // positive evidence preserved in full
    expect(runRes.observations.every((r) => r.evidenceClass === "provisional")).toBe(true);
    expect(prim.reasonCode).toBe("rpc-unavailable");
    expect(prim.reasonDetail).toContain("ALL evidence in this run is provisional");
    expect(runRes.observations.find((r) => r.role === "secondary")!.evidenceClass).toBe("provisional");
  });
});

// ------------------------------------------------------------------ §9.2 batch contract

describe("D6-2 batch contract (§9.2; D6-A-3.10/3.12/3.13)", () => {
  test("one request carries BOTH PDAs at finalized with minContextSlot = the provider's own probe", async () => {
    const pdas = deriveObservationPdas(VAULT, POOL, WALLET);
    const primary = scriptWith({});
    await run([primary]);
    const calls = primary.calls.filter((c) => c.method === "getMultipleAccounts");
    expect(calls.length).toBe(1);
    expect(calls[0]!.keysOrKey).toEqual([pdas.claimRecordPda, pdas.poolRegistryPda]);
    expect(calls[0]!.minContextSlot).toBe(SLOT);
  });

  test("D6-A-3.10: a batch served below minContextSlot is rejected (below_min_context → rpc-stale-context → unverified)", async () => {
    const primary = scriptWith({ batch: { contextSlot: SLOT - 1, values: [null, null] } });
    const runRes = await run([primary]);
    const row = runRes.observations[0]!;
    expect(row.responseStatus).toBe("below_min_context");
    expect(row.claimEvidence).toBe("record-unavailable");
    expect(row.reasonCode).toBe("rpc-stale-context");
  });

  test("D6-A-3.12: a provider that cannot serve the batch falls back to separate calls — evidence provisional (rpc-batch-unavailable)", async () => {
    const registry = acct(encodePoolRegistry());
    const primary = scriptWith({
      batch: "short-batch",
      singles: new Map([
        [deriveObservationPdas(VAULT, POOL, WALLET).claimRecordPda, { account: null }],
        [deriveObservationPdas(VAULT, POOL, WALLET).poolRegistryPda, { account: registry }],
      ]),
    });
    const runRes = await run([primary]);
    const row = runRes.observations[0]!;
    expect(row.sharedBatch).toBe(false);
    expect(row.evidenceClass).toBe("provisional");
    expect(row.responseStatus).toBe("batch_unavailable");
    expect(row.reasonCode).toBe("rpc-batch-unavailable");
    expect(row.claimEvidence).toBe("record-absent"); // honest absence, but provisional
  });

  test("D6-A-3.13 (negative): reference slot and batch are SEPARATE requests — no cross-request atomicity exists in code", async () => {
    const primary = scriptWith({});
    const runRes = await run([primary]);
    const methods = primary.calls.map((c) => c.method);
    // getSlot and getMultipleAccounts are distinct recorded calls; nothing
    // merges them into one atomic snapshot.
    expect(methods).toContain("getSlot");
    expect(methods).toContain("getMultipleAccounts");
    expect(primary.calls.filter((c) => c.method === "getSlot").length).toBe(1);
    // The batch context slot is recorded as advisory metadata — a separate
    // number from the probe, never treated as one snapshot with it.
    const row = runRes.observations[0]!;
    expect(row.contextSlot).not.toBe(row.probeSlot);
  });
});

// ------------------------------------------------------------------ §8.4 validation

describe("D6-2 ClaimRecord/PoolRegistry validation (§8.4; D6-A-3.1/3.14/3.15/3.16/3.17)", () => {
  test("D6-A-3.1: valid ClaimRecord at finalized (batch, identity OK) ⇒ record-present, authoritative row", async () => {
    // Dual-provider run: authoritative rows require a verified,
    // independence-qualified secondary in the run (§1.4/§9.1 F2) — the
    // acceptance scenario is exercised in that dual-provider context.
    const runRes = await run([scriptWith({ claimRecord: acct(encodeClaimRecord()) }), scriptWith({ claimRecord: acct(encodeClaimRecord()) })], {}, { GY_D6_PROVIDER_INDEPENDENCE_REF: "owner-ref" });
    const row = runRes.observations[0]!;
    expect(row.claimEvidence).toBe("record-present");
    expect(row.evidenceClass).toBe("authoritative");
    expect(row.record?.amountLamports).toBe("250000");
    expect(row.record?.anomalies).toEqual([]);
    expect(row.registry?.status).toBe("validated");
    expect(row.registry?.decoded?.ammProgramId).toBe(AMM);
    expect(row.genesisHash).toBe(DEVNET);
    expect(row.commitment).toBe("finalized");
    expect(row.contextSlot).toBe(SLOT + 2);
  });

  test("D6-A-3.14: amount_lamports == 0 is EXPLICITLY VALID positive evidence (no anomaly)", async () => {
    const runRes = await run([scriptWith({ claimRecord: acct(encodeClaimRecord({ amount: 0n })) })]);
    const row = runRes.observations[0]!;
    expect(row.claimEvidence).toBe("record-present");
    expect(row.record?.amountLamports).toBe("0");
    expect(row.record?.anomalies).toEqual([]);
  });

  test("D6-A-3.15: anomalous-but-decodable fields are flagged — record-present NEVER erased", async () => {
    const runRes = await run([
      scriptWith({
        claimRecord: acct(encodeClaimRecord({ amount: 2_000_000n })), // > registry total 1_000_000
      }),
    ]);
    const row = runRes.observations[0]!;
    expect(row.claimEvidence).toBe("record-present");
    expect(row.record?.anomalies.length).toBe(1);
    expect(row.record?.anomalies[0]).toContain("amount_lamports > registry.lp_holder_pool_total_lamports");
  });

  test("claimed_at_slot below the registry's salvage slot is an anomaly, not an eraser", async () => {
    const runRes = await run([scriptWith({ claimRecord: acct(encodeClaimRecord({ claimedAtSlot: 1n })) })]);
    const row = runRes.observations[0]!;
    expect(row.claimEvidence).toBe("record-present");
    expect(row.record?.anomalies[0]).toContain("claimed_at_slot < registry.salvaged_at_slot");
  });

  test("D6-A-5.3/3.17: account owner ≠ GraveVault program ⇒ program-mismatch; the account is NEVER decoded", async () => {
    const runRes = await run([
      scriptWith({
        registry: acct(encodePoolRegistry(), pk(0x99)), // wrong owner on the registry
        claimRecord: acct(encodeClaimRecord(), pk(0x98)), // wrong owner on the record
      }),
    ]);
    const row = runRes.observations[0]!;
    expect(row.claimEvidence).toBe("record-unavailable");
    expect(row.reasonCode).toBe("program-mismatch");
    expect(row.record).toBeNull(); // never decoded
    expect(row.registry?.status).toBe("program-mismatch");
    expect(row.registry?.decoded).toBeNull();
  });

  test("invalid discriminator / layout ⇒ decode-failure (neither present nor absent)", async () => {
    const runRes = await run([
      scriptWith({ claimRecord: acct(encodeClaimRecord({ disc: new Uint8Array(8).fill(1) })) }),
    ]);
    const row = runRes.observations[0]!;
    expect(row.claimEvidence).toBe("record-unavailable");
    expect(row.reasonCode).toBe("decode-failure");
  });

  test("decoded fields out of domain (pool/holder mismatch) ⇒ claim-record-error", async () => {
    const runRes = await run([
      scriptWith({ claimRecord: acct(encodeClaimRecord({ holder: pk(0x77) })) }),
    ]);
    const row = runRes.observations[0]!;
    expect(row.claimEvidence).toBe("record-unavailable");
    expect(row.reasonCode).toBe("claim-record-error");
    expect(row.reasonDetail).toContain("lp_holder");
  });

  test("D6-A-3.16: ClaimRecord absent AND registry absent ⇒ absence recorded with registry-absent context — never a confirmed-unclaimed fact by itself", async () => {
    const runRes = await run([scriptWith({ claimRecord: null, registry: null })]);
    const row = runRes.observations[0]!;
    expect(row.claimEvidence).toBe("record-absent");
    expect(row.reasonCode).toBe("registry-absent");
  });

  test("registry field mismatch (pool_address ≠ configured pool) fails closed", async () => {
    const runRes = await run([
      scriptWith({ registry: acct(encodePoolRegistry({ pool: pk(0x78) })) }),
    ]);
    const row = runRes.observations[0]!;
    expect(row.registry?.status).toBe("field-mismatch");
  });
});

// ------------------------------------------------------------------ §9.5 failures

describe("D6-2 transient failures (§9.5; D6-A-3.8)", () => {
  test("RPC timeout ⇒ record-unavailable (rpc-timeout) — never a fact", async () => {
    const runRes = await run([scriptWith({ batch: new D6RpcError("timeout", "timed out") })]);
    const row = runRes.observations[0]!;
    expect(row.claimEvidence).toBe("record-unavailable");
    expect(row.responseStatus).toBe("timeout");
    expect(row.reasonCode).toBe("rpc-timeout");
  });

  test("RPC unavailable / malformed response ⇒ record-unavailable (rpc-unavailable)", async () => {
    const down = await run([scriptWith({ batch: new D6RpcError("unavailable", "HTTP 503") })]);
    expect(down.observations[0]!.reasonCode).toBe("rpc-unavailable");
    const malformed = await run([scriptWith({ batch: new D6RpcError("malformed", "bad body") })]);
    expect(malformed.observations[0]!.reasonCode).toBe("rpc-unavailable");
    expect(malformed.observations[0]!.claimEvidence).toBe("record-unavailable");
  });

  test("unavailable account data (null values in the batch) ⇒ record-absent + registry absent context", async () => {
    const runRes = await run([scriptWith({ claimRecord: null, registry: null })]);
    expect(runRes.observations[0]!.responseStatus).toBe("ok");
    expect(runRes.observations[0]!.claimEvidence).toBe("record-absent");
  });
});

// ------------------------------------------------------------------ §10.7 independence

describe("D6-2 provider independence qualification (§10.7; D6-A-11.3/11.4)", () => {
  test("D6-A-11.4: independence ref absent ⇒ secondary provisional-only + configuration alert", async () => {
    const primary = scriptWith({});
    const secondary = scriptWith({});
    const runRes = await run([primary, secondary], { independenceResolver: INDEPENDENCE_OK }, {
      // baseEnv without GY_D6_PROVIDER_INDEPENDENCE_REF — it is absent by default
    });
    expect(runRes.independence?.qualified).toBe(false);
    const secRows = runRes.observations.filter((r) => r.role === "secondary");
    expect(secRows[0]!.evidenceClass).toBe("provisional");
    expect(runRes.requiredSignals.some((s) => s.kind === "configuration" && s.priority === "high")).toBe(true);
    // §10.7: "the run proceeds primary-only with ALL evidence provisional" —
    // the primary row is provisional at the observation layer too.
    const priRows = runRes.observations.filter((r) => r.role === "primary");
    expect(priRows[0]!.evidenceClass).toBe("provisional");
    expect(priRows[0]!.reasonCode).toBe("rpc-unavailable");
    expect(priRows[0]!.reasonDetail).toContain("primary-only with ALL evidence provisional");
  });

  test("D6-A-11.3: records naming the SAME organization do not qualify (two URLs of one operator)", async () => {
    const q = await qualifyProviderIndependence(
      "ref-1",
      () =>
        independenceRecordFixture({
          primary: qualificationFixture({ organization: "Same Org" }),
          secondary: qualificationFixture({ organization: "Same Org" }),
        }),
    );
    expect(q.qualified).toBe(false);
    if (!q.qualified) expect(q.reason).toBe("same-organization");
  });

  test("an unresolvable ref fails closed; a COMPLETE record with distinct organizations qualifies; NO evidence is ever invented", async () => {
    const unresolvable = await qualifyProviderIndependence("ref-2", () => null);
    expect(unresolvable.qualified).toBe(false);
    if (!unresolvable.qualified) expect(unresolvable.reason).toBe("ref-unresolvable");
    const qualified = await qualifyProviderIndependence("ref-3", () => independenceRecordFixture());
    expect(qualified.qualified).toBe(true);
  });

  test("§10.7(a)/D6-OD-21: records naming the SAME administrative-control identity do not qualify even with distinct organizations", async () => {
    const q = await qualifyProviderIndependence(
      "ref-4",
      () =>
        independenceRecordFixture({
          primary: qualificationFixture({ organization: "Org A", administrativeControl: "one-admin-plane" }),
          secondary: qualificationFixture({ organization: "Org B", administrativeControl: "one-admin-plane" }),
        }),
    );
    expect(q.qualified).toBe(false);
    if (!q.qualified) expect(q.reason).toBe("same-administrative-control");
  });

  test("§10.7(b): both providers disclosing the SAME upstream/backing infrastructure identity do not qualify", async () => {
    const q = await qualifyProviderIndependence(
      "ref-5",
      () =>
        independenceRecordFixture({
          primary: qualificationFixture({ organization: "Org A", upstreamInfrastructure: "shared-backend" }),
          secondary: qualificationFixture({ organization: "Org B", upstreamInfrastructure: "shared-backend" }),
        }),
    );
    expect(q.qualified).toBe(false);
    if (!q.qualified) expect(q.reason).toBe("shared-infrastructure");
  });

  test("§10.7(c): a shared dependency disclosed by BOTH providers disqualifies (fail closed, never silently eliminated)", async () => {
    const q = await qualifyProviderIndependence(
      "ref-6",
      () =>
        independenceRecordFixture({
          primary: qualificationFixture({ organization: "Org A", sharedDependencies: ["same fronting load-balancer"] }),
          secondary: qualificationFixture({ organization: "Org B", sharedDependencies: ["same fronting load-balancer"] }),
        }),
    );
    expect(q.qualified).toBe(false);
    if (!q.qualified) expect(q.reason).toBe("shared-infrastructure");
    // A dependency disclosed by only ONE provider is recorded, not shared.
    const oneSided = await qualifyProviderIndependence(
      "ref-6b",
      () =>
        independenceRecordFixture({
          primary: qualificationFixture({ organization: "Org A", sharedDependencies: ["same cloud region"] }),
          secondary: qualificationFixture({ organization: "Org B" }),
        }),
    );
    expect(oneSided.qualified).toBe(true);
  });

  test("§10.7 item 4: undisclosed upstream infrastructure is a legal EXPLICIT disclosure — qualifies at the administrative-control level", async () => {
    const q = await qualifyProviderIndependence(
      "ref-7",
      () =>
        independenceRecordFixture({
          primary: qualificationFixture({ organization: "Org A", upstreamDisclosure: "undisclosed", upstreamInfrastructure: null }),
          secondary: qualificationFixture({ organization: "Org B" }),
        }),
    );
    expect(q.qualified).toBe(true);
  });

  test("incomplete evidence fails closed — every required field must be present and self-consistent", async () => {
    const cases: Array<Partial<D6ProviderQualification>> = [
      { organization: "" }, // missing organization
      { administrativeControl: "" }, // missing administrative-control identity
      { upstreamDisclosure: "disclosed", upstreamInfrastructure: "" }, // disclosed but empty identity
      { upstreamDisclosure: "undisclosed", upstreamInfrastructure: "phantom-upstream" }, // inconsistent disclosure
      { sharedDependencies: [""] }, // ill-formed dependency list
    ];
    for (const overrides of cases) {
      const q = await qualifyProviderIndependence(
        "ref-incomplete",
        () =>
          independenceRecordFixture({
            primary: qualificationFixture({ organization: "Org A", ...overrides }),
            secondary: qualificationFixture({ organization: "Org B" }),
          }),
      );
      expect(q.qualified).toBe(false);
      if (!q.qualified) expect(q.reason).toBe("record-incomplete");
    }
  });

  test("without an independence resolver the secondary is NEVER authoritative — even with a ref present", async () => {
    const runRes = await run([scriptWith({}), scriptWith({})], {
      independenceResolver: null,
    }, { GY_D6_PROVIDER_INDEPENDENCE_REF: "some-owner-ref" });
    expect(runRes.independence?.qualified).toBe(false);
    const secRows = runRes.observations.filter((r) => r.role === "secondary");
    expect(secRows[0]!.evidenceClass).toBe("provisional");
    // Fail-closed run-wide: no dual-provider agreement ⇒ every row provisional.
    expect(runRes.observations.every((r) => r.evidenceClass === "provisional")).toBe(true);
  });

  test("§1.4/§9.1 F2: a single-provider run (no secondary configured) marks NO row authoritative — the limitation lives on the observation row itself", async () => {
    // The review regression: even a fully-valid primary read (verified
    // genesis, own probe served, freshness-eligible, shared finalized batch,
    // legal absence) must NOT be labeled `authoritative` at the observation
    // layer when no secondary participates in the run. D6-3 will persist
    // these rows; a persisted authoritative single-provider absence would
    // leave misleading evidence in the monitoring history.
    const runRes = await run([scriptWith({})]);
    expect(runRes.observations.length).toBe(1);
    const row = runRes.observations[0]!;
    expect(row.claimEvidence).toBe("record-absent"); // §8.1-honest chain fact: absence, never an error
    expect(row.sharedBatch).toBe(true);
    expect(row.genesisStatus).toBe("verified");
    expect(row.responseStatus).toBe("ok");
    expect(row.evidenceClass).toBe("provisional"); // NEVER authoritative (§1.4 decision 2, §9.1 F2)
    expect(row.reasonCode).toBe("rpc-unavailable");
    expect(row.reasonDetail).toContain("no secondary provider configured");
    expect(row.reasonDetail).toContain("primary-only evidence is provisional forever");
  });
});

// ------------------------------------------------------------------ §10.4 scope binding

describe("D6-2 scope binding (§10.4)", () => {
  const config = loadOk({ GY_D6_EXPECTED_AMM_PROGRAM_ID: AMM });
  const goodScope = {
    cluster: "devnet",
    pool_address: POOL,
    lp_mint: LP_MINT,
    gravevault_program_id: VAULT,
    expected_amm_program_id: AMM,
  };
  test("matching scope binds cleanly", () => {
    expect(bindIdentityToScope(config, goodScope).ok).toBe(true);
  });
  test("any mismatched scope field refuses (fail closed)", () => {
    for (const field of ["cluster", "pool_address", "lp_mint", "gravevault_program_id"] as const) {
      const bad = { ...goodScope, [field]: field === "cluster" ? "mainnet-beta" : pk(0x7a) };
      const res = bindIdentityToScope(config, bad);
      expect(res.ok).toBe(false);
    }
  });
  test("conflated AMM/GraveVault pins refuse", () => {
    const res = bindIdentityToScope(config, { ...goodScope, expected_amm_program_id: pk(0x7b) });
    expect(res.ok).toBe(false);
  });
  test("missing scope (inventory unavailable) fails closed", () => {
    expect(bindIdentityToScope(config, null).ok).toBe(false);
  });
});

// ------------------------------------------------------------------ adapter JSON-RPC level

describe("D6-2 httpRpcAdapter (read methods only; JSON-RPC contract)", () => {
  function fakeFetch(responses: Array<{ method: string; body: unknown }>) {
    const seen: Array<{ method: string; params: unknown[] }> = [];
    const impl = async (url: string | URL, init?: RequestInit): Promise<Response> => {
      const parsed = JSON.parse(String(init?.body)) as { method: string; params: unknown[] };
      seen.push({ method: parsed.method, params: parsed.params });
      const match = responses.find((r) => r.method === parsed.method);
      if (!match) return new Response("no route", { status: 404 });
      return new Response(JSON.stringify(match.body), { status: 200, headers: { "content-type": "application/json" } });
    };
    return { impl: impl as typeof fetch, seen };
  }

  test("getMultipleAccounts requests finalized + minContextSlot and validates context.slot; rejects below-min", async () => {
    const f = fakeFetch([
      { method: "getMultipleAccounts", body: { jsonrpc: "2.0", id: 1, result: { context: { slot: SLOT + 5 }, value: [null, null] } } },
    ]);
    const rpc = httpRpcAdapter({ url: new URL("https://rpc.invalid/"), fetchImpl: f.impl });
    const res = await rpc.getMultipleAccountsFinalized(["k1", "k2"], SLOT);
    expect(res.contextSlot).toBe(SLOT + 5);
    expect(f.seen[0]!.params[1]).toMatchObject({ commitment: "finalized", minContextSlot: SLOT, encoding: "base64" });
    // Below-min: the provider answers with the slot anyway — the adapter rejects.
    const f2 = fakeFetch([
      { method: "getMultipleAccounts", body: { jsonrpc: "2.0", id: 1, result: { context: { slot: SLOT - 1 }, value: [] } } },
    ]);
    const rpc2 = httpRpcAdapter({ url: new URL("https://rpc.invalid/"), fetchImpl: f2.impl });
    await expect(rpc2.getMultipleAccountsFinalized(["k1"], SLOT)).rejects.toBeInstanceOf(D6RpcError);
  });

  test("getAccountInfo forwards minContextSlot when supplied; omits it when not; client-side context-slot validation retained", async () => {
    // With a supplied slot the request params MUST carry it (§9.2 fallback).
    const f = fakeFetch([
      { method: "getAccountInfo", body: { jsonrpc: "2.0", id: 1, result: { context: { slot: SLOT + 5 }, value: null } } },
    ]);
    const rpc = httpRpcAdapter({ url: new URL("https://rpc.invalid/"), fetchImpl: f.impl });
    const res = await rpc.getAccountFinalized("k1", SLOT);
    expect(res?.account).toBeNull();
    expect(f.seen[0]!.params[0]).toBe("k1");
    // The ACTUAL JSON-RPC request parameters:
    expect(f.seen[0]!.params[1]).toMatchObject({ commitment: "finalized", encoding: "base64", minContextSlot: SLOT });
    // Without a supplied slot the request carries no minContextSlot field.
    const f2 = fakeFetch([
      { method: "getAccountInfo", body: { jsonrpc: "2.0", id: 1, result: { context: { slot: SLOT - 1 }, value: null } } },
    ]);
    const rpc2 = httpRpcAdapter({ url: new URL("https://rpc.invalid/"), fetchImpl: f2.impl });
    const res2 = await rpc2.getAccountFinalized("k1");
    expect(f2.seen[0]!.params[1]).not.toHaveProperty("minContextSlot");
    expect(res2?.contextSlot).toBe(SLOT - 1);
    // Client-side validation retained: a response below a SUPPLIED slot is rejected.
    const f3 = fakeFetch([
      { method: "getAccountInfo", body: { jsonrpc: "2.0", id: 1, result: { context: { slot: SLOT - 1 }, value: null } } },
    ]);
    const rpc3 = httpRpcAdapter({ url: new URL("https://rpc.invalid/"), fetchImpl: f3.impl });
    await expect(rpc3.getAccountFinalized("k1", SLOT)).rejects.toMatchObject({ kind: "stale" });
  });

  test("malformed / failing responses map to typed D6RpcError kinds", async () => {
    const noContext = httpRpcAdapter({
      url: new URL("https://rpc.invalid/"),
      fetchImpl: fakeFetch([{ method: "getSlot", body: { jsonrpc: "2.0", id: 1, result: "not-a-slot" } }]).impl,
    });
    await expect(noContext.getSlotFinalized()).rejects.toMatchObject({ kind: "malformed" });
    const httpErr = httpRpcAdapter({
      url: new URL("https://rpc.invalid/"),
      fetchImpl: fakeFetch([]).impl,
    });
    await expect(httpErr.getSlotFinalized()).rejects.toMatchObject({ kind: "unavailable" });
    const slow = httpRpcAdapter({
      url: new URL("https://rpc.invalid/"),
      fetchImpl: (async () => {
        await new Promise((r) => setTimeout(r, 30));
        throw Object.assign(new Error("aborted"), { name: "AbortError" });
      }) as unknown as typeof fetch,
      timeoutMs: 10,
    });
    await expect(slow.getSlotFinalized()).rejects.toMatchObject({ kind: "timeout" });
  });

  test("the adapter surface exposes ONLY the four read methods (§16.1)", () => {
    const rpc = httpRpcAdapter({ url: new URL("https://rpc.invalid/") });
    expect(Object.keys(rpc).sort()).toEqual(["getAccountFinalized", "getGenesisHash", "getMultipleAccountsFinalized", "getSlotFinalized"]);
  });
});
