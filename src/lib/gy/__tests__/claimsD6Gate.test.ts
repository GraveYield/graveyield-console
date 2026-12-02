// D6-1 battery — claims route wiring correction (D6-F01) behind the
// server-side actionability gate.
//
// Governing: GY-D6-SPEC-002 v1.15-draft §14.5 (the gate), §17.6 (D6-A-6.1),
// §18.2 (release-safety rules); GY-D6-ODR-001 v1.3 D6-OD-13 (the gate-off
// state is GLOBAL: every wallet on the stable-pointer source, ordinary LP
// holders included, receives no prepared claim).
//
// Three layers, in order:
//   1. the policy function itself — pure, exhaustive over gate values and
//      source kinds;
//   2. the REAL route handler (GET /api/gy/claims) — the HTTP composition
//      D6-F01 broke — driven end to end: the route's own fetch walks a fake
//      GitHub stable-pointer chain through the real resolver, the real
//      on-chain reader decodes fabricated accounts, the real state machine
//      and policy produce the wallet view;
//   3. the D6-A-6.1 intermediate-deployment acceptance: route fix in,
//      GY_CLAIMS_GITHUB_REPO configured, valid artifact, gate OFF.
//
// Scope honesty: D6-A-6.2–6.4 (gate on × inventory wallet) require the
// D6-5 inventory-aware suppression, which does not exist yet. The gate-on
// route test below proves ONLY that the pre-D6-1 stable-pointer behavior is
// preserved behind the gate — it is NOT the D6-A-6.2 acceptance, and no
// inventory wallet is known to this code.
//
// Harness note: bun shares the module cache across test files, so
// @solana/web3.js captured the real global fetch long before this file runs
// and a per-test fetch swap cannot reach `Connection`. The on-chain half is
// therefore faked at the Connection boundary (Connection.prototype.getAccountInfo,
// restored after every test) — the real readClaimsOnchain and the vendored
// decoders still run over the fabricated bytes. The RPC host is pinned to an
// .invalid name so no test can reach a real network endpoint; everything the
// route fetches itself (GitHub chain, RPC epoch probe) goes through a
// recording fake installed on globalThis.fetch, also restored after each test.

/// <reference types="bun-types" />
import { describe, test, expect, beforeEach, afterEach } from "bun:test";
import { createHash } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Connection, PublicKey } from "@solana/web3.js";

import { SnapshotMerkleTree } from "../vendor/graveyield-sdk/merkle";
import { AccountDisc } from "../vendor/graveyield-sdk/discriminators";
import { decodeClaimRecord, decodePoolRegistry } from "../vendor/graveyield-sdk/accountDecoders";
import { claimRecordPda, poolRegistryPda } from "../vendor/graveyield-sdk/pdas";
import {
  parseAndVerifyDistributionFromText,
  walletClaimView,
  type RegistryFacts,
  type WalletClaimState,
  type WalletClaimView,
} from "../claimsContract";
import {
  CLAIMS_ACTIONABILITY_GATE_NOTE,
  enforceActionableClaimsSourcePolicy,
  isClaimsActionabilityGateInvalid,
  parseClaimsActionabilityGate,
} from "../claimsSource";
import { hydrateClaimsPayload, type ClaimsTransportPayload } from "../claimsTransport";
import { PROGRAM_IDS } from "../data";
import { GET as routeGET } from "../../../app/api/gy/claims/route";

// ---------------------------------------------------------------- fixtures

function pk(byte: number): PublicKey {
  const b = new Uint8Array(32);
  b[0] = byte;
  return new PublicKey(b);
}
function hex(b: Uint8Array): string {
  return Buffer.from(b).toString("hex");
}
function sha256(b: Uint8Array): string {
  return createHash("sha256").update(b).digest("hex");
}
function u64le(v: bigint): Buffer {
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(v);
  return b;
}
function i64le(v: bigint): Buffer {
  const b = Buffer.alloc(8);
  b.writeBigInt64LE(v);
  return b;
}

// Three ordinary LP holders — the third has already claimed on-chain — and a
// wallet that holds no leaf. NONE of them is "inventory": D6-1 has no
// inventory concept, and the gate-off state must hold for all of them alike.
const HOLDERS = [pk(0x11), pk(0x22), pk(0x33)];
const CLAIMED_HOLDER = HOLDERS[2]!;
const NON_HOLDER = pk(0xee);
const BALANCES = [1_000n, 2_000n, 3_000n];
const SUPPLY = BALANCES.reduce((a, b) => a + b, 0n);
const TREE = SnapshotMerkleTree.fromEntries(HOLDERS.map((o, i) => ({ owner: o, lpBalance: BALANCES[i]! })));
const POOL = pk(0x42).toBase58();
const AMM = pk(0x43).toBase58();
const MINT = pk(0x44).toBase58();
const SALVOR = pk(0x77);
const VAULT_PROGRAM = PROGRAM_IDS.graveVault;
const UNCX = "GsSCS3vPWrtJ5Y9aEVVT65fmrex5P5RGHXdZvsdbWgfo";
const SLOT = 331_902_118;
const LP_POOL_TOTAL = 1_000_000n;
const CLAIMED_AMOUNT = 500_000n;
const REPO = "fixtures/claims-artifacts";
const STABLE_REF = "claims-artifact-prod";
const VERSIONED_TAG = "claims-artifact-prod-20261127T000000Z-aaaaaaaaaaaa";
const TAG_OBJECT_SHA = "9".repeat(40);
const SOURCE_COMMIT = "a".repeat(40);
const RPC_HOST = "d6-1-test-rpc.invalid";
const ARTIFACT_URL = "https://artifacts.example/gy/distribution.json";

function artifactText(overrides: Record<string, unknown> = {}): string {
  const doc = {
    format_version: 2,
    pool_address: POOL,
    amm_program_id: AMM,
    lp_mint: MINT,
    snapshot_slot: SLOT,
    lp_total_supply_at_snapshot: Number(SUPPLY),
    merkle_root: hex(TREE.root()),
    leaf_count: HOLDERS.length,
    tree_depth: TREE.treeDepth(),
    entries: HOLDERS.map((o, i) => ({
      owner: o.toBase58(),
      lp_balance: Number(BALANCES[i]),
      leaf: hex(TREE.leaf(i)!),
      proof: TREE.proof(i)!.map((p) => hex(p)),
    })),
    reconciliation: {
      enumerated_total: Number(SUPPLY),
      entries_total: Number(SUPPLY),
      sink_exclusions_total: 0,
    },
    exclusions: [],
    locked: { lock_records_seen: 0, total_locked: 0, attributions: [], custody: null },
    provenance: {
      sink_ledger: null,
      lock_evidence: {
        source: "rpc",
        program_id: UNCX,
        commitment: "confirmed",
        anchor_slot: SLOT,
        records_seen: 0,
        total_locked: 0,
      },
    },
    ...overrides,
  };
  return JSON.stringify(doc);
}

function registryFacts(): RegistryFacts {
  return {
    merkleRoot: hex(TREE.root()),
    ammProgramId: AMM,
    lpTotalSupplyAtSnapshot: SUPPLY,
    lpHolderPoolTotalLamports: LP_POOL_TOTAL,
  };
}

/** A self-consistent GitHub publication (ref → tag → pointer → 3 assets). */
interface ChainOptions {
  /** GitHub answers 404 for the stable ref (stage "stable-ref"). */
  missingStableRef?: boolean;
  /** The pointer's artifact digest no longer matches the published bytes. */
  tamperArtifactDigest?: boolean;
  /** The pointer's manifest digest no longer matches the published manifest. */
  tamperManifestDigest?: boolean;
  /** Publish DIFFERENT artifact bytes, consistently (pointer/manifest/checksum all agree). */
  artifactBytes?: Uint8Array<ArrayBuffer>;
}

function buildChain(opts: ChainOptions = {}) {
  const artifact: Uint8Array<ArrayBuffer> = opts.artifactBytes ?? new TextEncoder().encode(artifactText());
  const artifactDigest = sha256(artifact);
  const manifestDoc = {
    manifestSchema: "graveyield.claims-artifact-manifest.v1",
    artifact: {
      asset: "claims-artifact.json",
      sha256: artifactDigest,
      byteLength: artifact.byteLength,
      formatVersion: 2,
      pool: POOL,
      lpMint: MINT,
      snapshotSlot: SLOT,
      merkleRoot: hex(TREE.root()),
      producer: { identity: "grave-snapshotter-cli", version: "1" },
    },
    sourceCommit: SOURCE_COMMIT,
    publishedAtUnixMs: 1_800_000_000_000,
  };
  const manifest = Buffer.from(JSON.stringify(manifestDoc), "utf8");
  const checksum = Buffer.from(`${artifactDigest}  claims-artifact.json\n`, "utf8");
  const pointerDoc = {
    pointerSchema: "graveyield.claims-artifact-stable-pointer.v1",
    stableRef: STABLE_REF,
    versionedTag: VERSIONED_TAG,
    sourceCommit: SOURCE_COMMIT,
    publishedAtUnixMs: 1_800_000_000_000,
    artifact: {
      name: "claims-artifact.json",
      sha256: opts.tamperArtifactDigest ? "f".repeat(64) : artifactDigest,
      byteLength: artifact.byteLength,
    },
    manifest: {
      name: "claims-artifact-manifest.json",
      sha256: opts.tamperManifestDigest ? "f".repeat(64) : sha256(manifest),
      byteLength: manifest.byteLength,
    },
    checksum: { name: "claims-artifact.sha256", sha256: sha256(checksum), byteLength: checksum.byteLength },
    artifactSchemaVersion: 2,
    pool: POOL,
    lpMint: MINT,
    snapshotSlot: SLOT,
    merkleRoot: hex(TREE.root()),
    producer: { identity: "grave-snapshotter-cli", version: "1" },
    previousVersionedTag: null,
    previousTagObjectSha: null,
  };
  return { artifact, manifest, checksum, pointerDoc, artifactDigest };
}

// ------------------------------------------------------------ network fake

interface FetchCall {
  url: string;
  method: string;
  body: string | null;
}

/**
 * Everything the route itself fetches goes through this recorder. The
 * handler returns a Response, or null for "not served" (→ 404).
 */
function installFetch(handler: (call: FetchCall) => Response | null | Promise<Response | null>): FetchCall[] {
  const calls: FetchCall[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const body = typeof init?.body === "string" ? init.body : null;
    const call = { url, method: init?.method ?? "GET", body };
    calls.push(call);
    const res = await handler(call);
    return res ?? new Response(null, { status: 404 });
  }) as unknown as typeof fetch;
  return calls;
}

/**
 * GitHub stable-pointer chain for REPO + the Solana JSON-RPC epoch probe.
 * `extra` is consulted first (for GY_CLAIMS_URL tests) and may return null to
 * fall through to the chain.
 */
function networkHandler(opts: ChainOptions = {}, extra?: (call: FetchCall) => Response | null) {
  const chain = buildChain(opts);
  return (call: FetchCall): Response | null => {
    if (call.method === "POST" && call.url === `https://${RPC_HOST}`) {
      // Real Solana shape: getEpochInfo answers the fields directly under `result`.
      const req = JSON.parse(call.body ?? "{}") as { id?: number; method?: string };
      if (req.method === "getEpochInfo") {
        return Response.json({ jsonrpc: "2.0", id: req.id, result: { epoch: 70, slotsInEpoch: 432_000 } });
      }
      return Response.json({ jsonrpc: "2.0", id: req.id, error: { code: -32601, message: "not faked" } });
    }
    const relay = extra?.(call);
    if (relay !== null && relay !== undefined) return relay;
    const path = new URL(call.url).pathname;
    if (path === `/repos/${REPO}/git/ref/tags/${STABLE_REF}`) {
      return opts.missingStableRef ? null : Response.json({ object: { sha: TAG_OBJECT_SHA, type: "tag" } });
    }
    if (path === `/repos/${REPO}/git/tags/${TAG_OBJECT_SHA}`) {
      return Response.json({
        message: JSON.stringify(chain.pointerDoc),
        object: { sha: SOURCE_COMMIT, type: "commit" },
      });
    }
    if (path === `/${REPO}/releases/download/${VERSIONED_TAG}/claims-artifact.json`) {
      return new Response(chain.artifact, { status: 200 });
    }
    if (path === `/${REPO}/releases/download/${VERSIONED_TAG}/claims-artifact-manifest.json`) {
      return new Response(chain.manifest, { status: 200 });
    }
    if (path === `/${REPO}/releases/download/${VERSIONED_TAG}/claims-artifact.sha256`) {
      return new Response(chain.checksum, { status: 200 });
    }
    return null;
  };
}

// -------------------------------------------------------- on-chain fake

/** GraveVault PoolRegistry account bytes in the vendored decoder's layout. */
function poolRegistryAccount(facts: RegistryFacts): Buffer {
  return Buffer.concat([
    Buffer.from(AccountDisc.PoolRegistry),
    new PublicKey(facts.ammProgramId).toBuffer(),
    new PublicKey(POOL).toBuffer(),
    SALVOR.toBuffer(),
    Buffer.from(facts.merkleRoot, "hex"),
    u64le(facts.lpTotalSupplyAtSnapshot),
    u64le(facts.lpHolderPoolTotalLamports),
    u64le(0n), // lpHolderPoolClaimedLamports
    u64le(BigInt(SLOT)), // salvagedAtSlot
    i64le(1_800_000_000n), // salvagedAtTs (unix seconds)
    Buffer.from([255]), // bump
  ]);
}

/** GraveVault ClaimRecord account bytes in the vendored decoder's layout. */
function claimRecordAccount(holder: PublicKey, amountLamports: bigint): Buffer {
  return Buffer.concat([
    Buffer.from(AccountDisc.ClaimRecord),
    new PublicKey(POOL).toBuffer(),
    holder.toBuffer(),
    u64le(amountLamports),
    u64le(BALANCES[HOLDERS.findIndex((h) => h.equals(holder))]!),
    u64le(BigInt(SLOT + 1)), // claimedAtSlot
    i64le(1_800_000_100n), // claimedAtTs (unix seconds)
    Buffer.from([255]), // bump
  ]);
}

interface ChainAccountsOptions {
  /** Registry facts served on-chain; null = the PoolRegistry account is absent. */
  facts?: RegistryFacts | null;
  /** Holders whose (pool, holder) ClaimRecord exists on-chain. */
  claimed?: Array<{ holder: PublicKey; amountLamports: bigint }>;
}

/**
 * Serve fabricated accounts at the Connection boundary. Every other address
 * (vault, salvage receipt, unclaimed holders' records) is "not found".
 */
function installChainAccounts(opts: ChainAccountsOptions = {}): Map<string, Buffer> {
  const vault = new PublicKey(VAULT_PROGRAM);
  const pool = new PublicKey(POOL);
  const accounts = new Map<string, Buffer>();
  if (opts.facts !== null) accounts.set(poolRegistryPda(vault, pool).toBase58(), poolRegistryAccount(opts.facts ?? registryFacts()));
  for (const c of opts.claimed ?? []) {
    accounts.set(claimRecordPda(vault, pool, c.holder).toBase58(), claimRecordAccount(c.holder, c.amountLamports));
  }
  const fake = async (address: PublicKey | string) => {
    const key = typeof address === "string" ? address : address.toBase58();
    const data = accounts.get(key);
    if (data === undefined) return null;
    return { data, executable: false, lamports: 1_000_000_000, owner: vault };
  };
  Connection.prototype.getAccountInfo = fake as unknown as Connection["getAccountInfo"];
  return accounts;
}

// ------------------------------------------------------------- harness

const ENV_KEYS = [
  "GY_CLAIMS_PATH",
  "GY_CLAIMS_URL",
  "GY_CLAIMS_GITHUB_REPO",
  "GY_CLAIMS_ACTIONABILITY_GATE",
  "GY_CLAIMS_MAX_AGE_MS",
  "GY_CLAIMS_RPC_HOST",
] as const;
const ORIGINAL_FETCH = globalThis.fetch;
const ORIGINAL_GET_ACCOUNT_INFO = Connection.prototype.getAccountInfo;
const ORIGINAL_WARN = console.warn;
let savedEnv: Partial<Record<(typeof ENV_KEYS)[number], string | undefined>> = {};

beforeEach(() => {
  savedEnv = {};
  for (const k of ENV_KEYS) {
    savedEnv[k] = process.env[k];
    delete process.env[k];
  }
});

afterEach(() => {
  for (const k of ENV_KEYS) {
    const v = savedEnv[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  globalThis.fetch = ORIGINAL_FETCH;
  Connection.prototype.getAccountInfo = ORIGINAL_GET_ACCOUNT_INFO;
  console.warn = ORIGINAL_WARN;
});

async function callRoute(wallet: PublicKey | string | null): Promise<{ res: Response; body: ClaimsTransportPayload }> {
  const q = wallet === null ? "" : `?wallet=${typeof wallet === "string" ? wallet : wallet.toBase58()}`;
  const res = await routeGET(new Request(`https://console.example/api/gy/claims${q}`));
  const body = (await res.json()) as ClaimsTransportPayload;
  return { res, body };
}

/** Count every non-null `preparedClaim` anywhere in a payload. */
function preparedClaimCount(value: unknown): number {
  if (value === null || typeof value !== "object") return 0;
  if (Array.isArray(value)) return value.reduce((n, v) => n + preparedClaimCount(v), 0);
  let n = 0;
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (k === "preparedClaim" && v !== null) n += 1;
    n += preparedClaimCount(v);
  }
  return n;
}

function withoutActionability(v: WalletClaimView): Omit<WalletClaimView, "preparedClaim" | "amountNote"> {
  const { preparedClaim, amountNote, ...rest } = v;
  void preparedClaim;
  void amountNote;
  return rest;
}

function viewFor(wallet: PublicKey, overrides: Partial<Parameters<typeof walletClaimView>[0]> = {}): WalletClaimView {
  return walletClaimView({
    wallet: wallet.toBase58(),
    artifact: parseAndVerifyDistributionFromText(artifactText()),
    registry: registryFacts(),
    registryAbsent: false,
    registryError: null,
    claimRecord: null,
    claimRecordError: false,
    vaultProgramId: VAULT_PROGRAM,
    ...overrides,
  });
}

const claimableView = (): WalletClaimView => viewFor(HOLDERS[0]!);
const claimedView = (): WalletClaimView =>
  viewFor(CLAIMED_HOLDER, {
    claimRecord: {
      pda: claimRecordPda(new PublicKey(VAULT_PROGRAM), new PublicKey(POOL), CLAIMED_HOLDER).toBase58(),
      amountLamports: CLAIMED_AMOUNT.toString(10),
      lpBalanceAtSnapshot: BALANCES[2]!.toString(10),
      claimedAtSlot: String(SLOT + 1),
      claimedAtTs: 1_800_000_100_000,
    },
  });
const notEligibleView = (): WalletClaimView => viewFor(NON_HOLDER);
const unavailableView = (): WalletClaimView => viewFor(HOLDERS[0]!, { artifact: null, registry: null });

const INFORMATIONAL_NOTE = /informational-only|stable pointer/;

// ============================================================ 1. policy

describe("D6-1: actionability gate — policy function (§14.5)", () => {
  test("the gate note is the exact §14.5 wording", () => {
    expect(CLAIMS_ACTIONABILITY_GATE_NOTE).toBe(
      "stable-pointer actionability is gated off pending Salvor suppression deployment",
    );
  });

  test("gate parsing: ONLY the exact literal \"on\" opens the gate", () => {
    expect(parseClaimsActionabilityGate("on")).toBe("on");
    for (const raw of [
      "off", "", "  ", "\t", "ON", "On", "oN", "true", "TRUE", "1", "0", "yes", "no", "enable", "enabled",
      " on", "on ", "on\n", "\non", "o n", "on;off", "off;on", "null", "undefined", "on\x00",
    ]) {
      expect(parseClaimsActionabilityGate(raw)).toBe("off");
    }
    expect(parseClaimsActionabilityGate(null)).toBe("off");
    expect(parseClaimsActionabilityGate(undefined)).toBe("off");
  });

  test("misconfiguration detection: unset / blank / on / off are valid; every other value is flagged", () => {
    for (const raw of [undefined, null, "", "   ", "\t", "on", "off"]) {
      expect(isClaimsActionabilityGateInvalid(raw)).toBe(false);
    }
    for (const raw of [
      "ON", "On", "oN", "OFF", "Off", "true", "TRUE", "false", "1", "0", "yes", "no", "enable", "enabled",
      " on", "on ", "on\n", "off ", " off", "o", "onn", "on;off", "off;on", "null", "undefined",
    ]) {
      expect(isClaimsActionabilityGateInvalid(raw)).toBe(true);
    }
  });

  test("stable-pointer + gate OFF: view stays claimable and grounded, preparedClaim stripped, exact gate note", () => {
    const before = claimableView();
    expect(before.state).toBe("claimable");
    expect(before.preparedClaim).not.toBeNull();
    const v = enforceActionableClaimsSourcePolicy(before, "stable-pointer", "off");
    expect(v.state).toBe("claimable");
    expect(v.preparedClaim).toBeNull();
    expect(v.amountNote).toBe(CLAIMS_ACTIONABILITY_GATE_NOTE);
    // Everything else is untouched — the artifact still grounds the view:
    // own entry, verified proof, expected amount, claim-record PDA.
    expect(withoutActionability(v)).toEqual(withoutActionability(before));
    expect(v.claimableLamports).toBe(before.claimableLamports);
    expect(v.proofStatus).toBe("verified");
    expect(v.entry?.leaf).toBe(hex(TREE.leaf(0)!));
    expect(v.claimRecordPda).toBe(before.claimRecordPda);
    // The input is not mutated.
    expect(before.preparedClaim).not.toBeNull();
    expect(before.amountNote).not.toBe(CLAIMS_ACTIONABILITY_GATE_NOTE);
  });

  test("stable-pointer + gate ON: the pre-D6-1 stable-pointer behavior is preserved (instruction kept)", () => {
    const before = claimableView();
    const v = enforceActionableClaimsSourcePolicy(before, "stable-pointer", "on");
    expect(v).toBe(before);
    expect(v.state).toBe("claimable");
    expect(v.preparedClaim).toEqual(before.preparedClaim);
    expect(v.preparedClaim!.programId).toBe(VAULT_PROGRAM);
    expect(v.amountNote).toBe(before.amountNote);
    expect(v.amountNote).not.toBe(CLAIMS_ACTIONABILITY_GATE_NOTE);
  });

  test("missing or invalid gate configuration NEVER yields a prepared claim through the stable-pointer path", () => {
    const raws: Array<string | null | undefined> = [
      undefined, null, "", " ", "off", "OFF", "Off", "false", "true", "1", "0", "yes", "on ", " on", "on\n",
      "ON", "On", "o", "onn", "enabled", "on;off", "off;on",
    ];
    for (const raw of raws) {
      const v = enforceActionableClaimsSourcePolicy(claimableView(), "stable-pointer", raw);
      expect(v.preparedClaim).toBeNull();
      expect(v.amountNote).toBe(CLAIMS_ACTIONABILITY_GATE_NOTE);
      expect(v.state).toBe("claimable");
    }
    // The pre-D6-1 two-argument call shape is the default-off state.
    const legacy = enforceActionableClaimsSourcePolicy(claimableView(), "stable-pointer");
    expect(legacy.preparedClaim).toBeNull();
    expect(legacy.amountNote).toBe(CLAIMS_ACTIONABILITY_GATE_NOTE);
  });

  test("non-stable-pointer sources keep their existing informational-only rule under EVERY gate value", () => {
    const kinds = ["path", "url", "none"] as const;
    const gates = [undefined, null, "off", "on", "true", ""] as const;
    for (const kind of kinds) {
      for (const gate of gates) {
        const v = enforceActionableClaimsSourcePolicy(claimableView(), kind, gate);
        expect(v.state).toBe("claimable");
        expect(v.preparedClaim).toBeNull();
        expect(v.amountNote).toMatch(INFORMATIONAL_NOTE);
        expect(v.amountNote).not.toBe(CLAIMS_ACTIONABILITY_GATE_NOTE);
      }
    }
  });

  test("the gate cannot bypass the source-kind rule: gate ON still strips path/url/none views", () => {
    for (const kind of ["path", "url", "none"] as const) {
      const v = enforceActionableClaimsSourcePolicy(claimableView(), kind, "on");
      expect(v.preparedClaim).toBeNull();
      expect(v.amountNote).toMatch(INFORMATIONAL_NOTE);
    }
  });

  test("non-claimable stable-pointer views pass through untouched — their own reason stands", () => {
    const views: Array<[WalletClaimState, WalletClaimView]> = [
      ["claimed", claimedView()],
      ["wallet-not-eligible", notEligibleView()],
      ["snapshot-unavailable", unavailableView()],
    ];
    for (const [state, view] of views) {
      expect(view.state).toBe(state);
      expect(view.preparedClaim).toBeNull();
      for (const gate of [undefined, null, "off", "on", "garbage"]) {
        const v = enforceActionableClaimsSourcePolicy(view, "stable-pointer", gate);
        expect(v).toBe(view);
        expect(v.preparedClaim).toBeNull();
        expect(v.amountNote).toBeNull();
      }
    }
  });

  test("a non-claimable view that somehow carried a prepared claim is still stripped", () => {
    const contraband: WalletClaimView = { ...claimedView(), preparedClaim: claimableView().preparedClaim };
    const v = enforceActionableClaimsSourcePolicy(contraband, "stable-pointer", "off");
    expect(v.state).toBe("claimed");
    expect(v.preparedClaim).toBeNull();
    expect(v.amountNote).toBeNull();
    expect(withoutActionability(v)).toEqual(withoutActionability(claimedView()));
  });
});

// ================================================ 2. route composition

describe("D6-1: route composition — GET /api/gy/claims (D6-F01 regression)", () => {
  beforeEach(() => {
    // Every route test pins the RPC host to an .invalid name: the on-chain
    // reader must never leave the process.
    process.env.GY_CLAIMS_RPC_HOST = RPC_HOST;
  });

  test("harness self-check: fabricated accounts decode to the fixture facts through the vendored decoders", () => {
    const reg = decodePoolRegistry(new Uint8Array(poolRegistryAccount(registryFacts())));
    expect(hex(reg.lpSnapshotMerkleRoot)).toBe(hex(TREE.root()));
    expect(reg.ammProgramId.toBase58()).toBe(AMM);
    expect(reg.poolAddress.toBase58()).toBe(POOL);
    expect(reg.salvor.toBase58()).toBe(SALVOR.toBase58());
    expect(reg.lpTotalSupplyAtSnapshot).toBe(SUPPLY);
    expect(reg.lpHolderPoolTotalLamports).toBe(LP_POOL_TOTAL);
    expect(reg.salvagedAtSlot).toBe(BigInt(SLOT));
    const rec = decodeClaimRecord(new Uint8Array(claimRecordAccount(CLAIMED_HOLDER, CLAIMED_AMOUNT)));
    expect(rec.lpHolder.toBase58()).toBe(CLAIMED_HOLDER.toBase58());
    expect(rec.poolAddress.toBase58()).toBe(POOL);
    expect(rec.amountLamports).toBe(CLAIMED_AMOUNT);
    expect(rec.lpBalanceAtSnapshot).toBe(BALANCES[2]);
  });

  test("A1+A2 — GY_CLAIMS_GITHUB_REPO is forwarded: the route's own fetch walks the whole stable-pointer chain", async () => {
    process.env.GY_CLAIMS_GITHUB_REPO = REPO;
    const calls = installFetch(networkHandler());
    installChainAccounts({ claimed: [{ holder: CLAIMED_HOLDER, amountLamports: CLAIMED_AMOUNT }] });

    const { res, body } = await callRoute(HOLDERS[0]);

    // The resolver was reached THROUGH the route: its five chain fetches,
    // in resolver order, then the epoch probe — and nothing else.
    expect(calls).toEqual([
      { url: `https://api.github.com/repos/${REPO}/git/ref/tags/${STABLE_REF}`, method: "GET", body: null },
      { url: `https://api.github.com/repos/${REPO}/git/tags/${TAG_OBJECT_SHA}`, method: "GET", body: null },
      { url: `https://github.com/${REPO}/releases/download/${VERSIONED_TAG}/claims-artifact.json`, method: "GET", body: null },
      { url: `https://github.com/${REPO}/releases/download/${VERSIONED_TAG}/claims-artifact-manifest.json`, method: "GET", body: null },
      { url: `https://github.com/${REPO}/releases/download/${VERSIONED_TAG}/claims-artifact.sha256`, method: "GET", body: null },
      { url: `https://${RPC_HOST}`, method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getEpochInfo", params: [] }) },
    ]);
    // The envelope names exactly that source, with the verified versioned tag.
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(body.source).toEqual({ kind: "stable-pointer", uri: `${REPO}@${VERSIONED_TAG}` });
    expect(body.artifactState).toBe("valid");
    expect(body.dataState).toBe("real");
    expect(body.reason).toBeNull();
    expect(body.reasonCode).toBeNull();
    // Integrity checks all ran: schema + Merkle, bound to the on-chain root.
    expect(body.distribution?.merkleRoot).toBe(hex(TREE.root()));
    expect(body.distribution?.leafCount).toBe(HOLDERS.length);
    expect(body.distribution?.integrity).toBe("verified");
    expect(body.distribution?.poolAddress).toBe(POOL);
    expect(body.onchain?.poolRegistry.found).toBe(true);
    expect(body.onchain?.poolRegistry.merkleRoot).toBe(hex(TREE.root()));
    // Gate unset → default OFF (D6-1): no instruction for anyone.
    expect(body.wallet?.state).toBe("claimable");
    expect(body.wallet?.preparedClaim).toBeNull();
    expect(body.wallet?.amountNote).toBe(CLAIMS_ACTIONABILITY_GATE_NOTE);
  });

  test("A3 — no source configured: honest NO_SOURCE_CONFIGURED, nothing fetched, no wallet data", async () => {
    const calls = installFetch(networkHandler());
    installChainAccounts();
    const { res, body } = await callRoute(HOLDERS[0]);
    expect(res.status).toBe(200);
    expect(body.artifactState).toBe("missing");
    expect(body.reasonCode).toBe("NO_SOURCE_CONFIGURED");
    expect(body.source).toEqual({ kind: "none", uri: null });
    expect(body.distribution).toBeNull();
    expect(body.onchain).toBeNull();
    expect(body.wallet?.state).toBe("snapshot-unavailable");
    expect(body.wallet?.preparedClaim).toBeNull();
    expect(calls).toHaveLength(0);
  });

  test("A3 — malformed GY_CLAIMS_GITHUB_REPO fails closed at stable-ref, before any network call", async () => {
    // None of these is an owner/repo pair (exactly one "/" between two non-empty parts).
    for (const bad of ["https://github.com/o/r", "o/r/tree/main", "owner//repo", "/or", "or/", "o", ""]) {
      process.env.GY_CLAIMS_GITHUB_REPO = bad;
      process.env.GY_CLAIMS_ACTIONABILITY_GATE = "on"; // even with the gate on
      const calls = installFetch(networkHandler());
      installChainAccounts();
      const { res, body } = await callRoute(HOLDERS[0]);
      expect(res.status).toBe(200);
      if (bad === "") {
        // An empty string is "unset", not malformed: honest NO_SOURCE_CONFIGURED.
        expect(body.reasonCode).toBe("NO_SOURCE_CONFIGURED");
        expect(body.source?.kind).toBe("none");
      } else {
        expect(body.artifactState).toBe("missing");
        expect(body.dataState).toBe("unavailable");
        expect(body.reasonCode).toBe("FETCH_FAILED");
        expect(body.reason).toMatch(/stage "stable-ref": GY_CLAIMS_GITHUB_REPO must be configured as owner\/repo/);
        expect(body.source?.kind).toBe("stable-pointer");
      }
      expect(body.distribution).toBeNull();
      expect(body.onchain).toBeNull();
      expect(body.wallet?.state).toBe("snapshot-unavailable");
      expect(body.wallet?.preparedClaim).toBeNull();
      expect(preparedClaimCount(body)).toBe(0);
      expect(calls).toHaveLength(0);
      globalThis.fetch = ORIGINAL_FETCH;
    }
  });

  test("A3 — a second source next to the repo is a SOURCE_CONFLICT, never an accidental fallback", async () => {
    process.env.GY_CLAIMS_GITHUB_REPO = REPO;
    process.env.GY_CLAIMS_URL = ARTIFACT_URL;
    const calls = installFetch(networkHandler());
    installChainAccounts();
    const { body } = await callRoute(HOLDERS[0]);
    expect(body.artifactState).toBe("missing");
    expect(body.reasonCode).toBe("SOURCE_CONFLICT");
    expect(body.reason).toMatch(/Multiple claims sources configured/);
    expect(body.source).toEqual({ kind: "none", uri: null });
    expect(body.wallet?.preparedClaim).toBeNull();
    expect(calls).toHaveLength(0);
  });

  test("A3 — the stable ref does not exist (404): missing at stable-ref, no instruction whatever the gate", async () => {
    for (const gate of [undefined, "on"]) {
      process.env.GY_CLAIMS_GITHUB_REPO = REPO;
      if (gate === undefined) delete process.env.GY_CLAIMS_ACTIONABILITY_GATE;
      else process.env.GY_CLAIMS_ACTIONABILITY_GATE = gate;
      const calls = installFetch(networkHandler({ missingStableRef: true }));
      installChainAccounts();
      const { body } = await callRoute(HOLDERS[0]);
      expect(body.artifactState).toBe("missing");
      expect(body.reasonCode).toBe("FETCH_FAILED");
      expect(body.reason).toMatch(/stage "stable-ref": GitHub API answered HTTP 404/);
      expect(body.source).toEqual({ kind: "stable-pointer", uri: `${REPO}@${STABLE_REF}` });
      expect(body.distribution).toBeNull();
      expect(body.wallet?.state).toBe("snapshot-unavailable");
      expect(preparedClaimCount(body)).toBe(0);
      expect(calls).toHaveLength(1); // stopped at the first hop
      globalThis.fetch = ORIGINAL_FETCH;
    }
  });

  test("A4 — a broken publication (tampered digests) is corrupt, with no instruction whatever the gate", async () => {
    const cases: Array<[ChainOptions, string]> = [
      [{ tamperArtifactDigest: true }, "asset-integrity"],
      [{ tamperManifestDigest: true }, "asset-integrity"],
    ];
    for (const [opts, stage] of cases) {
      for (const gate of ["off", "on"]) {
        process.env.GY_CLAIMS_GITHUB_REPO = REPO;
        process.env.GY_CLAIMS_ACTIONABILITY_GATE = gate;
        installFetch(networkHandler(opts));
        installChainAccounts();
        const { body } = await callRoute(HOLDERS[0]);
        expect(body.artifactState).toBe("corrupt");
        expect(body.dataState).toBe("unavailable");
        expect(body.reasonCode).toBe("FETCH_FAILED");
        expect(body.reason).toMatch(new RegExp(`stage "${stage}"`));
        expect(body.distribution).toBeNull();
        expect(body.onchain).toBeNull();
        expect(body.wallet?.state).toBe("snapshot-unavailable");
        expect(preparedClaimCount(body)).toBe(0);
        // The honest envelope is still accepted by the client-side gate.
        expect(hydrateClaimsPayload(JSON.parse(JSON.stringify(body)), Date.now())).not.toBeNull();
        globalThis.fetch = ORIGINAL_FETCH;
      }
    }
  });

  test("A4 — resolver success is not enough: a consistently-published LEGACY v1 document is refused (PARSE_FAILED)", async () => {
    process.env.GY_CLAIMS_GITHUB_REPO = REPO;
    process.env.GY_CLAIMS_ACTIONABILITY_GATE = "on";
    const legacy = Buffer.from(artifactText({ format_version: 1 }), "utf8");
    installFetch(networkHandler({ artifactBytes: legacy }));
    installChainAccounts();
    const { body } = await callRoute(HOLDERS[0]);
    expect(body.source?.kind).toBe("stable-pointer");
    expect(body.artifactState).toBe("corrupt");
    expect(body.reasonCode).toBe("PARSE_FAILED");
    expect(body.reason).toMatch(/rejected by the fail-closed contract/);
    expect(body.distribution).toBeNull();
    expect(body.wallet?.state).toBe("snapshot-unavailable");
    expect(preparedClaimCount(body)).toBe(0);
  });

  test("A4 — resolver success is not enough: a self-consistent publication with a BAD PROOF is refused (INTEGRITY_FAILED)", async () => {
    process.env.GY_CLAIMS_GITHUB_REPO = REPO;
    process.env.GY_CLAIMS_ACTIONABILITY_GATE = "on";
    const doc = JSON.parse(artifactText()) as { entries: Array<{ proof: string[] }> };
    doc.entries[0]!.proof[0] = "00".repeat(32);
    installFetch(networkHandler({ artifactBytes: Buffer.from(JSON.stringify(doc), "utf8") }));
    installChainAccounts();
    const { body } = await callRoute(HOLDERS[0]);
    expect(body.artifactState).toBe("corrupt");
    expect(body.reasonCode).toBe("INTEGRITY_FAILED");
    expect(body.distribution).toBeNull();
    expect(preparedClaimCount(body)).toBe(0);
  });

  test("A4 — a valid artifact whose root is NOT the on-chain registry root yields no instruction, gate on or off", async () => {
    for (const gate of ["off", "on"]) {
      process.env.GY_CLAIMS_GITHUB_REPO = REPO;
      process.env.GY_CLAIMS_ACTIONABILITY_GATE = gate;
      installFetch(networkHandler());
      installChainAccounts({ facts: { ...registryFacts(), merkleRoot: "f".repeat(64) } });
      const { body } = await callRoute(HOLDERS[0]);
      expect(body.artifactState).toBe("valid");
      expect(body.wallet?.state).toBe("snapshot-unavailable");
      expect(body.wallet?.preparedClaim).toBeNull();
      expect(preparedClaimCount(body)).toBe(0);
      globalThis.fetch = ORIGINAL_FETCH;
    }
  });

  test("A5 — the response envelope is unchanged: shape, 200-always, no-store, and client hydration round trip", async () => {
    process.env.GY_CLAIMS_GITHUB_REPO = REPO;
    installFetch(networkHandler());
    installChainAccounts({ claimed: [{ holder: CLAIMED_HOLDER, amountLamports: CLAIMED_AMOUNT }] });
    const { res, body } = await callRoute(HOLDERS[0]);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    // D6-5: the envelope gains ONE machine-readable field — the Salvor
    // suppression state (§14.1 "reason surfaced"). Every pre-D6-5 key and
    // convention (200-always, no-store, JSON envelope) is unchanged.
    expect(Object.keys(body).sort()).toEqual(
      ["artifactState", "dataState", "reason", "reasonCode", "source", "checkedAtUnixMs", "ageMs", "maxAgeMs", "distribution", "onchain", "wallet", "salvorSuppression"].sort(),
    );
    // No inventory configured → no suppression scope exists (§8.6 Case C):
    // the state is served honestly as `missing` with nothing applied.
    expect(body.salvorSuppression).toMatchObject({
      status: "missing",
      suppressionApplied: false,
      suppressionReasonCode: null,
      suppressionBasis: null,
    });
    expect(body.ageMs).toBe(0);
    expect(body.checkedAtUnixMs).toBeGreaterThan(0);
    // Privacy: the per-holder entry set is never served — only the queried wallet's own row.
    expect((body.distribution as unknown as Record<string, unknown>)["entries"]).toBeUndefined();
    expect(body.wallet?.wallet).toBe(HOLDERS[0]!.toBase58());
    expect(body.wallet?.entry?.lpBalanceAtSnapshot).toBe("1000");
    const roundTrip = hydrateClaimsPayload(JSON.parse(JSON.stringify(body)), Date.now());
    expect(roundTrip).not.toBeNull();
    expect(roundTrip?.wallet?.preparedClaim).toBeNull();
    expect(roundTrip?.wallet?.amountNote).toBe(CLAIMS_ACTIONABILITY_GATE_NOTE);
    // Without ?wallet= the payload carries no wallet view at all.
    const noWallet = await callRoute(null);
    expect(noWallet.body.wallet).toBeNull();
    expect(noWallet.body.artifactState).toBe("valid");
    expect(preparedClaimCount(noWallet.body)).toBe(0);
  });

  test("A6 — GY_CLAIMS_PATH behavior is unchanged (informational-only; the gate is irrelevant to it)", async () => {
    const dir = mkdtempSync(join(tmpdir(), "gy-claims-d6-"));
    const file = join(dir, "distribution.json");
    writeFileSync(file, artifactText());
    process.env.GY_CLAIMS_PATH = file;
    // The GitHub chain is fully reachable in the fake — and must never be touched.
    const calls = installFetch(networkHandler());
    installChainAccounts();
    for (const gate of [undefined, "on"] as const) {
      if (gate === undefined) delete process.env.GY_CLAIMS_ACTIONABILITY_GATE;
      else process.env.GY_CLAIMS_ACTIONABILITY_GATE = gate;
      const { body } = await callRoute(HOLDERS[0]);
      expect(body.source).toEqual({ kind: "path", uri: file });
      expect(body.artifactState).toBe("valid");
      expect(body.wallet?.state).toBe("claimable");
      expect(body.wallet?.preparedClaim).toBeNull();
      expect(body.wallet?.amountNote).toMatch(INFORMATIONAL_NOTE);
      expect(body.wallet?.amountNote).not.toBe(CLAIMS_ACTIONABILITY_GATE_NOTE);
      expect(body.distribution?.merkleRoot).toBe(hex(TREE.root()));
    }
    expect(calls.filter((c) => c.url.includes("github"))).toHaveLength(0);
  });

  test("A7 — GY_CLAIMS_URL behavior is unchanged (informational-only; the gate is irrelevant to it)", async () => {
    process.env.GY_CLAIMS_URL = ARTIFACT_URL;
    installFetch(
      networkHandler({}, (call) =>
        call.url === ARTIFACT_URL ? new Response(Buffer.from(artifactText(), "utf8"), { status: 200 }) : null,
      ),
    );
    installChainAccounts();
    for (const gate of ["off", "on"] as const) {
      process.env.GY_CLAIMS_ACTIONABILITY_GATE = gate;
      const { body } = await callRoute(HOLDERS[0]);
      expect(body.source).toEqual({ kind: "url", uri: ARTIFACT_URL });
      expect(body.artifactState).toBe("valid");
      expect(body.wallet?.state).toBe("claimable");
      expect(body.wallet?.preparedClaim).toBeNull();
      expect(body.wallet?.amountNote).toMatch(INFORMATIONAL_NOTE);
      expect(body.wallet?.amountNote).not.toBe(CLAIMS_ACTIONABILITY_GATE_NOTE);
    }
  });
});

// ================================================ 3. D6-A-6.1 (mandatory)

/**
 * D6-A-6.1 — "intermediate deployment acceptance": the D6-1 route fix is in,
 * GY_CLAIMS_GITHUB_REPO is configured, a valid artifact is published, and the
 * actionability gate is OFF (or unset). For EVERY wallet on that source —
 * ordinary LP holders included — the payload is valid and grounded, but no
 * claim instruction exists anywhere in it, while the watchlist data (the
 * privacy-stripped distribution + the on-chain settlement facts) still flows.
 */
async function assertIntermediateDeploymentState(): Promise<void> {
  const calls = installFetch(networkHandler());
  installChainAccounts({ claimed: [{ holder: CLAIMED_HOLDER, amountLamports: CLAIMED_AMOUNT }] });
  const wallets: Array<[string, PublicKey, WalletClaimState]> = [
    ["ordinary LP holder #1", HOLDERS[0]!, "claimable"],
    ["ordinary LP holder #2", HOLDERS[1]!, "claimable"],
    ["wallet with no LP at snapshot", NON_HOLDER, "wallet-not-eligible"],
    ["holder who already claimed on-chain", CLAIMED_HOLDER, "claimed"],
  ];

  for (const [label, wallet, expectedState] of wallets) {
    const { res, body } = await callRoute(wallet);
    // (a) the payload state is valid and the artifact is grounded
    expect([label, res.status]).toEqual([label, 200]);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(body.artifactState).toBe("valid");
    expect(body.dataState).toBe("real");
    expect(body.reason).toBeNull();
    expect(body.source).toEqual({ kind: "stable-pointer", uri: `${REPO}@${VERSIONED_TAG}` });
    expect(body.distribution?.merkleRoot).toBe(hex(TREE.root()));
    expect(body.distribution?.poolAddress).toBe(POOL);
    expect(body.distribution?.leafCount).toBe(HOLDERS.length);
    expect(body.distribution?.integrity).toBe("verified");
    expect(body.distribution?.lpTotalSupplyAtSnapshot).toBe(SUPPLY.toString(10));
    // (b) NO prepared claim for this wallet, and nowhere else in the payload
    expect(body.wallet?.wallet).toBe(wallet.toBase58());
    expect(body.wallet?.state).toBe(expectedState);
    expect(body.wallet?.preparedClaim).toBeNull();
    expect(preparedClaimCount(body)).toBe(0);
    // (c) the state machine's own reasons are preserved
    if (expectedState === "claimable") {
      expect(body.wallet?.amountNote).toBe(CLAIMS_ACTIONABILITY_GATE_NOTE);
      expect(body.wallet?.proofStatus).toBe("verified");
      expect(body.wallet?.entry?.proof.length).toBeGreaterThan(0);
      expect(body.wallet?.claimableLamports).toBe(
        ((LP_POOL_TOTAL * BALANCES[HOLDERS.findIndex((h) => h.equals(wallet))]!) / SUPPLY).toString(10),
      );
      expect(body.wallet?.reason).toBeNull();
    } else {
      // The non-claimable states explain themselves through their OWN fields
      // (never through the gate note, which belongs to claimable rows only).
      expect(body.wallet?.amountNote).toBeNull();
      if (expectedState === "claimed") {
        // "claimed" explains itself through the on-chain record, not a reason string.
        expect(body.wallet?.reason).toBeNull();
        expect(body.wallet?.claimRecord?.amountLamports).toBe(CLAIMED_AMOUNT.toString(10));
        expect(body.wallet?.claimRecord?.lpBalanceAtSnapshot).toBe(BALANCES[2]!.toString(10));
        expect(body.wallet?.claimedLamports).toBe(CLAIMED_AMOUNT.toString(10));
        expect(body.wallet?.remainingLamports).toBe("0");
      } else {
        expect(body.wallet?.reason).not.toBeNull();
        expect(body.wallet?.reason).not.toContain(CLAIMS_ACTIONABILITY_GATE_NOTE);
      }
    }
    // (d) watchlist data flows: the on-chain settlement half is populated
    expect(body.onchain).not.toBeNull();
    expect(body.onchain?.poolRegistry.found).toBe(true);
    expect(body.onchain?.poolRegistry.merkleRoot).toBe(hex(TREE.root()));
    expect(body.onchain?.poolRegistry.ammProgramId).toBe(AMM);
    expect(body.onchain?.poolRegistry.salvor).toBe(SALVOR.toBase58());
    expect(body.onchain?.poolRegistry.lpHolderPoolTotalLamports).toBe(LP_POOL_TOTAL.toString(10));
    expect(body.onchain?.rpcHost).toBe(RPC_HOST);
    // (e) the client-side gate accepts the payload and still sees no instruction
    const hydrated = hydrateClaimsPayload(JSON.parse(JSON.stringify(body)), Date.now());
    expect(hydrated).not.toBeNull();
    expect(hydrated?.wallet?.preparedClaim).toBeNull();
    expect(preparedClaimCount(hydrated)).toBe(0);
  }

  // Each request re-resolves the chain itself (no caching): 4 requests ×
  // (5 chain fetches + 1 epoch probe), and nothing else was contacted.
  expect(calls.filter((c) => c.url.includes("github"))).toHaveLength(5 * wallets.length);
  expect(calls.filter((c) => c.method === "POST")).toHaveLength(wallets.length);
  expect(calls).toHaveLength(6 * wallets.length);
}

describe("D6-A-6.1: intermediate deployment — route fix in, repo configured, valid artifact, gate OFF", () => {
  beforeEach(() => {
    process.env.GY_CLAIMS_RPC_HOST = RPC_HOST;
    process.env.GY_CLAIMS_GITHUB_REPO = REPO;
  });

  test("gate explicitly \"off\": every wallet on the stable-pointer source gets valid data and NO claim instruction", async () => {
    process.env.GY_CLAIMS_ACTIONABILITY_GATE = "off";
    await assertIntermediateDeploymentState();
  });

  test("gate unset (the default): identical outcome — fail-closed", async () => {
    delete process.env.GY_CLAIMS_ACTIONABILITY_GATE;
    await assertIntermediateDeploymentState();
  });

  test("no wallet parameter: the distribution + on-chain data still serve the watchlist, no wallet view at all", async () => {
    process.env.GY_CLAIMS_ACTIONABILITY_GATE = "off";
    installFetch(networkHandler());
    installChainAccounts();
    const { res, body } = await callRoute(null);
    expect(res.status).toBe(200);
    expect(body.artifactState).toBe("valid");
    expect(body.dataState).toBe("real");
    expect(body.distribution?.merkleRoot).toBe(hex(TREE.root()));
    expect(body.onchain?.poolRegistry.found).toBe(true);
    expect(body.wallet).toBeNull();
    expect(preparedClaimCount(body)).toBe(0);
    const text = JSON.stringify(body);
    expect(text).not.toContain("preparedClaim\":{");
    expect(text).not.toMatch(/claim_lp_proceeds|"instruction"/);
  });

  test("an invalid wallet parameter still degrades to wallet: null (F1 regression guard)", async () => {
    process.env.GY_CLAIMS_ACTIONABILITY_GATE = "off";
    installFetch(networkHandler());
    installChainAccounts();
    const { res, body } = await callRoute("invalid-base58-openssesame!!");
    expect(res.status).toBe(200);
    expect(body.artifactState).toBe("valid");
    expect(body.wallet).toBeNull();
    expect(preparedClaimCount(body)).toBe(0);
  });
});

// ============================================ 4. gate ON (boundary only)

describe("D6-1: gate ON — pre-D6-1 stable-pointer behavior preserved (NOT D6-A-6.2–6.4)", () => {
  beforeEach(() => {
    process.env.GY_CLAIMS_RPC_HOST = RPC_HOST;
    process.env.GY_CLAIMS_GITHUB_REPO = REPO;
    process.env.GY_CLAIMS_ACTIONABILITY_GATE = "on";
  });

  test("with the gate on, an eligible holder is served a prepared GraveVault claim instruction again", async () => {
    installFetch(networkHandler());
    installChainAccounts({ claimed: [{ holder: CLAIMED_HOLDER, amountLamports: CLAIMED_AMOUNT }] });
    const { body } = await callRoute(HOLDERS[0]);
    expect(body.source).toEqual({ kind: "stable-pointer", uri: `${REPO}@${VERSIONED_TAG}` });
    expect(body.artifactState).toBe("valid");
    expect(body.wallet?.state).toBe("claimable");
    expect(body.wallet?.preparedClaim).not.toBeNull();
    expect(body.wallet?.preparedClaim?.programId).toBe(VAULT_PROGRAM);
    expect(body.wallet?.amountNote).not.toBe(CLAIMS_ACTIONABILITY_GATE_NOTE);
    expect(hydrateClaimsPayload(JSON.parse(JSON.stringify(body)), Date.now())?.wallet?.preparedClaim).not.toBeNull();
  });

  test("the gate is NOT an authorization bypass: every non-claimable state keeps its instruction at null", async () => {
    installFetch(networkHandler());
    installChainAccounts({ claimed: [{ holder: CLAIMED_HOLDER, amountLamports: CLAIMED_AMOUNT }] });
    const claimed = await callRoute(CLAIMED_HOLDER);
    expect(claimed.body.wallet?.state).toBe("claimed");
    expect(claimed.body.wallet?.preparedClaim).toBeNull();
    const nonHolder = await callRoute(NON_HOLDER);
    expect(nonHolder.body.wallet?.state).toBe("wallet-not-eligible");
    expect(nonHolder.body.wallet?.preparedClaim).toBeNull();
    // registry absent on-chain → state-machine rule 3: "no-claim-record"
    installChainAccounts({ facts: null, claimed: [] });
    const noRegistry = await callRoute(HOLDERS[0]);
    expect(noRegistry.body.artifactState).toBe("valid");
    expect(noRegistry.body.onchain?.poolRegistry.found).toBe(false);
    expect(noRegistry.body.wallet?.state).toBe("no-claim-record");
    expect(noRegistry.body.wallet?.preparedClaim).toBeNull();
  });

  test("the gate cannot override integrity: a broken chain or an unbound artifact yields nothing even when on", async () => {
    installFetch(networkHandler({ tamperManifestDigest: true }));
    installChainAccounts();
    const corrupt = await callRoute(HOLDERS[0]);
    expect(corrupt.body.artifactState).toBe("corrupt");
    expect(preparedClaimCount(corrupt.body)).toBe(0);
    installFetch(networkHandler());
    installChainAccounts({ facts: { ...registryFacts(), ammProgramId: pk(0x99).toBase58() } });
    const drifted = await callRoute(HOLDERS[0]);
    expect(drifted.body.wallet?.state).toBe("snapshot-unavailable");
    expect(preparedClaimCount(drifted.body)).toBe(0);
  });

  test("the gate does not change the other source kinds: path and url stay informational-only with the gate on", async () => {
    const dir = mkdtempSync(join(tmpdir(), "gy-claims-d6-"));
    const file = join(dir, "distribution.json");
    writeFileSync(file, artifactText());
    delete process.env.GY_CLAIMS_GITHUB_REPO;
    process.env.GY_CLAIMS_PATH = file;
    installFetch(networkHandler());
    installChainAccounts();
    const viaPath = await callRoute(HOLDERS[0]);
    expect(viaPath.body.source?.kind).toBe("path");
    expect(viaPath.body.wallet?.preparedClaim).toBeNull();
    expect(viaPath.body.wallet?.amountNote).toMatch(INFORMATIONAL_NOTE);
    delete process.env.GY_CLAIMS_PATH;
    process.env.GY_CLAIMS_URL = ARTIFACT_URL;
    installFetch(
      networkHandler({}, (call) =>
        call.url === ARTIFACT_URL ? new Response(Buffer.from(artifactText(), "utf8"), { status: 200 }) : null,
      ),
    );
    const viaUrl = await callRoute(HOLDERS[0]);
    expect(viaUrl.body.source?.kind).toBe("url");
    expect(viaUrl.body.wallet?.preparedClaim).toBeNull();
    expect(viaUrl.body.wallet?.amountNote).toMatch(INFORMATIONAL_NOTE);
  });
});

// ====================================== 5. invalid gate value at the route

describe("D6-1: invalid gate value through the route — fail closed and say so", () => {
  beforeEach(() => {
    process.env.GY_CLAIMS_RPC_HOST = RPC_HOST;
    process.env.GY_CLAIMS_GITHUB_REPO = REPO;
  });

  test("an invalid value behaves exactly like OFF and is logged once per request (raw value never echoed)", async () => {
    const GATE_WARNING =
      '[gy/claims] GY_CLAIMS_ACTIONABILITY_GATE is neither "on" nor "off" — failing closed to off (stable-pointer claim preparation is disabled).';
    for (const bad of ["true", "TRUE", "1", "yes", "on ", " enabled", "on;off", "o n"]) {
      process.env.GY_CLAIMS_ACTIONABILITY_GATE = bad;
      installFetch(networkHandler());
      installChainAccounts({ claimed: [{ holder: CLAIMED_HOLDER, amountLamports: CLAIMED_AMOUNT }] });
      const warnings: string[] = [];
      console.warn = (...args: unknown[]) => {
        warnings.push(args.map((a) => String(a)).join(" "));
      };
      const { body } = await callRoute(HOLDERS[0]);
      const claimed = await callRoute(CLAIMED_HOLDER);
      console.warn = ORIGINAL_WARN;
      expect(body.artifactState).toBe("valid");
      expect(body.wallet?.state).toBe("claimable");
      expect(body.wallet?.preparedClaim).toBeNull();
      expect(body.wallet?.amountNote).toBe(CLAIMS_ACTIONABILITY_GATE_NOTE);
      expect(claimed.body.wallet?.preparedClaim).toBeNull();
      expect(preparedClaimCount(body)).toBe(0);
      // Exactly the fixed server-side message, once per request — so the raw
      // value (which could be anything an operator typed) is never echoed.
      expect(warnings).toEqual([GATE_WARNING, GATE_WARNING]);
      globalThis.fetch = ORIGINAL_FETCH;
    }
  });

  test("a valid gate value (on / off / unset / blank) is never logged as a misconfiguration", async () => {
    for (const good of ["on", "off", "", "   ", undefined] as const) {
      if (good === undefined) delete process.env.GY_CLAIMS_ACTIONABILITY_GATE;
      else process.env.GY_CLAIMS_ACTIONABILITY_GATE = good;
      installFetch(networkHandler());
      installChainAccounts();
      const warnings: string[] = [];
      console.warn = (...args: unknown[]) => {
        warnings.push(args.map((a) => String(a)).join(" "));
      };
      await callRoute(HOLDERS[0]);
      console.warn = ORIGINAL_WARN;
      expect(warnings).toHaveLength(0);
      globalThis.fetch = ORIGINAL_FETCH;
    }
  });
});
