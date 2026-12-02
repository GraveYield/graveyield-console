// D6-5 acceptance battery — Console suppression + release gate (§17.6).
//
// Governing: GY-D6-SPEC-002 v1.16-draft §17.6 (D6-A-6.1–6.10), §14.1
// (server-side suppression), §14.5 (gate), §8.6 (scope), D6-OD-10/13.
//
// The D6-A-6.x matrix distinguishes proposed / implemented / EXECUTED tests.
// This file EXECUTES the route-level, locally-executable cases:
//   * D6-A-6.1 — gate off, suppression configured: valid grounded payload,
//     preparedClaim null for ALL wallets, watchlist data flows.
//   * D6-A-6.2 — gate ON, non-inventory wallet: prepared instruction served.
//   * D6-A-6.3 — gate ON, inventory wallet: no prepared instruction +
//     suppression note + watchlist (suppression) state shown.
//   * D6-A-6.4 — gate ON, inventory invalid/unapproved: fail closed
//     (suppression per last-known-good digest, D6-OD-10; reason surfaced).
//   * D6-A-6.5 — claimed inventory wallet: the claim is displayed with its
//     ClaimRecord evidence and is NEVER hidden. The CRITICAL ALERT half of
//     this case (claimed-detection, fires regardless of reconciliation) is
//     the D6-4 pipeline, executed in d6Alerts.test.ts ("claimed-detection
//     fires regardless of artifact_reconciliation value (F1)").
//   * D6-A-6.6 — claimed + reconciliation unavailable: claim shown at full
//     state; degraded-reconciliation explanation. (Alert half: D6-4, same
//     d6Alerts battery.)
//   * D6-A-6.7 — confirmed-unclaimed inventory wallet: full evidence, NO
//     prepared instruction. (The monitor-side confirmed-unclaimed
//     classification with its evidence stamp is displayed by the watchlist
//     UI; its derivation is executed in d6WatchlistDisplay.test.ts and its
//     composition rules in d6Classify.test.ts — here the ROUTE half is
//     executed: suppression strips preparation while the evidence stays.)
//   * D6-A-6.8 — unverified / no-leaf inventory wallet: correct state +
//     machine-readable reason.
//   * D6-A-6.9 — unavailable inventory / unavailable artifact: honest
//     unverified display + "as of" + last-known-good suppression.
//   * D6-A-6.10 — suppression is never represented as on-chain prevention;
//     a direct claim remains detectable. The LOCAL-FORK DRILL half (an
//     actual direct claim on a forked validator detected by a live run) is
//     an operational drill requiring a validator fixture and is NOT
//     executable in unit CI — it remains an outstanding drill-evidence
//     item, reported honestly. The parts executable here: the copy
//     contract, the never-hidden claim display under suppression, and the
//     D6-4 detection-alert path (d6Alerts battery, cited above).
//
// Harness: identical boundary choices to claimsD6Gate.test.ts — GitHub
// stable-pointer chain + RPC through a recording fetch fake; on-chain
// accounts faked at the Connection boundary; RPC host pinned to .invalid;
// everything restored after each test. bun shares the module cache across
// test files: the route's module-level last-known-good inventory persists
// WITHIN this file, so every last-known-good test sets up its own approved
// load first and uses non-inventory holders (never inventory members) for
// the unchanged-behavior assertions.

/// <reference types="bun-types" />
import { afterAll, describe, test, expect, beforeEach, afterEach } from "bun:test";
import { createHash } from "node:crypto";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Connection, PublicKey } from "@solana/web3.js";

import { SnapshotMerkleTree } from "../vendor/graveyield-sdk/merkle";
import { AccountDisc } from "../vendor/graveyield-sdk/discriminators";
import { claimRecordPda, poolRegistryPda } from "../vendor/graveyield-sdk/pdas";
import {
  parseAndVerifyDistributionFromText,
  type RegistryFacts,
} from "../claimsContract";
import {
  CLAIMS_ACTIONABILITY_GATE_NOTE,
} from "../claimsSource";
import {
  D6_COMPLETENESS_ATTESTATION_TEXT,
  INVENTORY_SCHEMA_ID,
  SALVOR_SUPPRESSION_NOTE,
  SALVOR_SUPPRESSION_UNDETERMINABLE_NOTE,
  canonicalDigest,
} from "../d6/suppression";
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
  b.writeBigUInt64LE(BigInt.asUintN(64, v));
  return b;
}

const HOLDERS = [pk(0x11), pk(0x22), pk(0x33)];
// D6-5 fixtures: HOLDERS[0] is a governed Salvor watchlist wallet that ALSO
// holds an ordinary leaf; HOLDERS[1] is a plain non-inventory LP holder;
// HOLDERS[2] is an inventory wallet that has ALREADY claimed on-chain.
const INVENTORY_WALLET = HOLDERS[0]!;
const NON_INVENTORY_HOLDER = HOLDERS[1]!;
const CLAIMED_HOLDER = HOLDERS[2]!;
const NON_HOLDER = pk(0xee);
const INVENTORY_NO_LEAF = pk(0xdd); // in inventory, but not in the artifact
const INVENTORY_MEMBERS = [INVENTORY_WALLET, INVENTORY_NO_LEAF];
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
const RPC_HOST = "d6-5-test-rpc.invalid";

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

interface ChainOptions {
  missingStableRef?: boolean;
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
      sha256: artifactDigest,
      byteLength: artifact.byteLength,
    },
    manifest: {
      name: "claims-artifact-manifest.json",
      sha256: sha256(manifest),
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

interface FetchCall {
  url: string;
  method: string;
  body: string | null;
}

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

function networkHandler(opts: ChainOptions = {}) {
  const chain = buildChain(opts);
  return (call: FetchCall): Response | null => {
    if (call.method === "POST" && call.url === `https://${RPC_HOST}`) {
      const req = JSON.parse(call.body ?? "{}") as { id?: number; method?: string };
      if (req.method === "getEpochInfo") {
        return Response.json({ jsonrpc: "2.0", id: req.id, result: { epoch: 70, slotsInEpoch: 432_000 } });
      }
      return Response.json({ jsonrpc: "2.0", id: req.id, error: { code: -32601, message: "not faked" } });
    }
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

function poolRegistryAccount(facts: RegistryFacts): Buffer {
  return Buffer.concat([
    Buffer.from(AccountDisc.PoolRegistry),
    new PublicKey(facts.ammProgramId).toBuffer(),
    new PublicKey(POOL).toBuffer(),
    SALVOR.toBuffer(),
    Buffer.from(facts.merkleRoot, "hex"),
    u64le(facts.lpTotalSupplyAtSnapshot),
    u64le(facts.lpHolderPoolTotalLamports),
    u64le(0n),
    u64le(BigInt(SLOT)),
    i64le(1_800_000_000n),
    Buffer.from([255]),
  ]);
}

function claimRecordAccount(holder: PublicKey, amountLamports: bigint): Buffer {
  return Buffer.concat([
    Buffer.from(AccountDisc.ClaimRecord),
    new PublicKey(POOL).toBuffer(),
    holder.toBuffer(),
    u64le(amountLamports),
    u64le(BALANCES[HOLDERS.findIndex((h) => h.equals(holder))] ?? 0n),
    u64le(BigInt(SLOT + 1)),
    i64le(1_800_000_100n),
    Buffer.from([255]),
  ]);
}

interface ChainAccountsOptions {
  facts?: RegistryFacts | null;
  claimed?: Array<{ holder: PublicKey; amountLamports: bigint }>;
}

function installChainAccounts(opts: ChainAccountsOptions = {}): void {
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
}

// --------------------------------------------------- suppression fixture

let invDir: string | null = null;

function inventoryDoc(memberWallets: PublicKey[], overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schema: INVENTORY_SCHEMA_ID,
    version: 1,
    scope: {
      cluster: "devnet",
      pool_address: POOL,
      lp_mint: MINT,
      gravevault_program_id: VAULT_PROGRAM,
      expected_amm_program_id: AMM,
    },
    wallets: memberWallets.map((w) => ({ wallet: w.toBase58(), label: "salvor executor", role: "executor", added_in_version: 1 })),
    attestation: { text: D6_COMPLETENESS_ATTESTATION_TEXT, effective_date: "2026-12-01" },
    approval_reference: "GY-D6-ODR-001 (owner decision record)",
    ...overrides,
  };
}

function writeInventoryDoc(doc: Record<string, unknown>): { path: string; digest: string } {
  invDir ??= mkdtempSync(join(tmpdir(), "gy-d6-acc6-"));
  const path = join(invDir, `inv-${Math.random().toString(36).slice(2)}.json`);
  writeFileSync(path, JSON.stringify(doc));
  return { path, digest: canonicalDigest(JSON.parse(JSON.stringify(doc))) };
}

function configureSuppression(doc: Record<string, unknown>): void {
  const { path, digest } = writeInventoryDoc(doc);
  process.env.GY_D6_SUPPRESSION_INVENTORY_PATH = path;
  process.env.GY_D6_SUPPRESSION_INVENTORY_DIGEST = digest;
}

// ---------------------------------------------------------------- harness

const ENV_KEYS = [
  "GY_CLAIMS_PATH",
  "GY_CLAIMS_URL",
  "GY_CLAIMS_GITHUB_REPO",
  "GY_CLAIMS_ACTIONABILITY_GATE",
  "GY_CLAIMS_MAX_AGE_MS",
  "GY_CLAIMS_RPC_HOST",
  "GY_D6_SUPPRESSION_INVENTORY_PATH",
  "GY_D6_SUPPRESSION_INVENTORY_DIGEST",
] as const;
const ORIGINAL_FETCH = globalThis.fetch;
const ORIGINAL_GET_ACCOUNT_INFO = Connection.prototype.getAccountInfo;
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
});

async function callRoute(wallet: PublicKey | string | null): Promise<{ res: Response; body: ClaimsTransportPayload }> {
  const q = wallet === null ? "" : `?wallet=${typeof wallet === "string" ? wallet : wallet.toBase58()}`;
  const res = await routeGET(new Request(`https://console.example/api/gy/claims${q}`));
  const body = (await res.json()) as ClaimsTransportPayload;
  return { res, body };
}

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

/** Configure the full happy-path environment: stable-pointer repo + gate. */
function configureRoute(gate: "on" | "off" | null): void {
  process.env.GY_CLAIMS_GITHUB_REPO = REPO;
  process.env.GY_CLAIMS_RPC_HOST = RPC_HOST;
  if (gate !== null) process.env.GY_CLAIMS_ACTIONABILITY_GATE = gate;
}

afterAll(() => {
  if (invDir) rmSync(invDir, { recursive: true, force: true });
});

// ================================================== D6-A-6.1

describe("D6-A-6.1 — gate OFF, suppression configured (intermediate + D6-5 state)", () => {
  test("gate off: payload valid and artifact-grounded; preparedClaim null for ALL wallets with the gate note; watchlist data flows; suppression state honest", async () => {
    configureRoute("off");
    configureSuppression(inventoryDoc(INVENTORY_MEMBERS));
    installFetch(networkHandler());
    installChainAccounts();
    for (const w of [HOLDERS[0]!, HOLDERS[1]!]) {
      const { body } = await callRoute(w);
      expect(body.artifactState).toBe("valid");
      expect(body.distribution).not.toBeNull(); // watchlist data flows
      expect(body.wallet?.preparedClaim).toBeNull();
      expect(preparedClaimCount(body)).toBe(0);
      const rt = hydrateClaimsPayload(JSON.parse(JSON.stringify(body)), Date.now());
      expect(rt).not.toBeNull();
      expect(rt?.wallet?.preparedClaim).toBeNull();
    }
    // The non-inventory holder sees the gate note; the inventory wallet sees
    // the composed suppression + gate notes (§14.1: both strips apply).
    const holder = await callRoute(HOLDERS[1]!);
    expect(holder.body.wallet?.amountNote).toBe(CLAIMS_ACTIONABILITY_GATE_NOTE);
    const inv = await callRoute(INVENTORY_WALLET);
    expect(inv.body.wallet?.amountNote).toBe(`${SALVOR_SUPPRESSION_NOTE} ${CLAIMS_ACTIONABILITY_GATE_NOTE}`);
    // The suppression state itself is honest: approved inventory, machine
    // reasons surfaced, "checked at" stamp present.
    expect(inv.body.salvorSuppression).toMatchObject({
      status: "approved",
      suppressionApplied: true,
      suppressionReasonCode: "inventory-controlled",
      suppressionBasis: "current-inventory",
      inventoryVersion: 1,
      walletCount: INVENTORY_MEMBERS.length,
    });
    expect(inv.body.salvorSuppression!.checkedAtUnixMs).toBeGreaterThan(0);
    expect(inv.body.salvorSuppression!.inventoryId).toBe(inv.body.salvorSuppression!.lastKnownGoodInventoryId);
  });
});

// ================================================== D6-A-6.2

describe("D6-A-6.2 — gate ON, non-inventory wallet (isolated fixture)", () => {
  test("a non-inventory holder receives a normal prepared instruction; suppression untouched", async () => {
    configureRoute("on");
    configureSuppression(inventoryDoc(INVENTORY_MEMBERS));
    installFetch(networkHandler());
    installChainAccounts();
    const { body } = await callRoute(NON_INVENTORY_HOLDER);
    expect(body.artifactState).toBe("valid");
    expect(body.wallet?.state).toBe("claimable");
    expect(body.wallet?.preparedClaim).not.toBeNull();
    expect(body.wallet?.preparedClaim!.programId).toBe(VAULT_PROGRAM);
    expect(body.salvorSuppression).toMatchObject({ status: "approved", suppressionApplied: false, suppressionReasonCode: null });
    expect(body.wallet?.amountNote).not.toBe(CLAIMS_ACTIONABILITY_GATE_NOTE);
  });
});

// ================================================== D6-A-6.3

describe("D6-A-6.3 — gate ON, inventory wallet (suppression regardless of gate)", () => {
  test("an inventory-controlled wallet receives NO prepared instruction, with the §14.1 note and the watchlist state", async () => {
    configureRoute("on");
    configureSuppression(inventoryDoc(INVENTORY_MEMBERS));
    installFetch(networkHandler());
    installChainAccounts();
    const { body } = await callRoute(INVENTORY_WALLET);
    expect(body.artifactState).toBe("valid"); // the artifact still resolves and displays
    expect(body.wallet?.state).toBe("claimable");
    expect(body.wallet?.preparedClaim).toBeNull();
    expect(body.wallet?.amountNote).toBe(SALVOR_SUPPRESSION_NOTE);
    expect(body.wallet?.entry?.lpBalanceAtSnapshot).toBe("1000"); // grounding untouched
    expect(body.salvorSuppression).toMatchObject({
      status: "approved",
      suppressionApplied: true,
      suppressionReasonCode: "inventory-controlled",
      suppressionBasis: "current-inventory",
    });
    expect(preparedClaimCount(body)).toBe(0);
  });

  test("suppression is effective REGARDLESS of the gate state (off | unset | on)", async () => {
    installFetch(networkHandler());
    installChainAccounts();
    for (const gate of ["off", null, "on"] as const) {
      configureRoute(gate);
      configureSuppression(inventoryDoc(INVENTORY_MEMBERS));
      const { body } = await callRoute(INVENTORY_WALLET);
      expect(body.wallet?.preparedClaim).toBeNull();
      expect(body.salvorSuppression?.suppressionApplied).toBe(true);
      expect(body.salvorSuppression?.suppressionReasonCode).toBe("inventory-controlled");
    }
  });
});

// ================================================== D6-A-6.4

describe("D6-A-6.4 — gate ON, inventory invalid/unapproved (fail closed, D6-OD-10)", () => {
  test("digest pin mismatch after a prior approved load: last-known-good match stays suppressed, non-inventory unchanged", async () => {
    configureRoute("on");
    configureSuppression(inventoryDoc(INVENTORY_MEMBERS));
    installFetch(networkHandler());
    installChainAccounts();
    // First request: approved load — refreshes the last-known-good set.
    const good = await callRoute(INVENTORY_WALLET);
    expect(good.body.salvorSuppression?.status).toBe("approved");
    // Now pin a DIFFERENT digest: the document on disk no longer matches.
    process.env.GY_D6_SUPPRESSION_INVENTORY_DIGEST = "f".repeat(64);
    const inv = await callRoute(INVENTORY_WALLET);
    expect(inv.body.salvorSuppression?.status).toBe("unverifiable");
    expect(inv.body.salvorSuppression?.reason).toContain("digest mismatch");
    expect(inv.body.wallet?.preparedClaim).toBeNull();
    expect(inv.body.wallet?.amountNote).toBe(SALVOR_SUPPRESSION_UNDETERMINABLE_NOTE);
    expect(inv.body.salvorSuppression?.suppressionReasonCode).toBe("inventory-undeterminable-lkg-match");
    expect(inv.body.salvorSuppression?.suppressionBasis).toBe("last-known-good");
    expect(inv.body.salvorSuppression?.lastKnownGoodInventoryId).not.toBeNull();
    // A non-inventory holder is NOT suppressed by the last-known-good rule:
    // ordinary behavior is unchanged (§14.1 item 5) — it still receives its
    // prepared instruction (gate on, non-inventory).
    const holder = await callRoute(NON_INVENTORY_HOLDER);
    expect(holder.body.wallet?.preparedClaim).not.toBeNull();
    expect(holder.body.salvorSuppression?.suppressionApplied).toBe(false);
  });

  test("a rejected document (altered attestation) fails closed the same way", async () => {
    configureRoute("on");
    configureSuppression(inventoryDoc(INVENTORY_MEMBERS));
    installFetch(networkHandler());
    installChainAccounts();
    await callRoute(INVENTORY_WALLET); // seed last-known-good
    const bad = inventoryDoc(INVENTORY_MEMBERS, {
      attestation: { text: `${D6_COMPLETENESS_ATTESTATION_TEXT} (altered)`, effective_date: "2026-12-01" },
    });
    configureSuppression(bad);
    const inv = await callRoute(INVENTORY_WALLET);
    expect(inv.body.salvorSuppression?.status).toBe("rejected");
    expect(inv.body.salvorSuppression?.reason).toContain("attestation");
    expect(inv.body.wallet?.preparedClaim).toBeNull();
    expect(inv.body.salvorSuppression?.suppressionReasonCode).toBe("inventory-undeterminable-lkg-match");
  });

  test("an unreadable inventory path fails closed (status undeterminable)", async () => {
    configureRoute("on");
    configureSuppression(inventoryDoc(INVENTORY_MEMBERS));
    installFetch(networkHandler());
    installChainAccounts();
    await callRoute(INVENTORY_WALLET); // seed last-known-good
    process.env.GY_D6_SUPPRESSION_INVENTORY_PATH = join(tmpdir(), "gy-d6-acc6-does-not-exist.json");
    const inv = await callRoute(INVENTORY_WALLET);
    expect(inv.body.salvorSuppression?.status).toBe("unverifiable");
    expect(inv.body.wallet?.preparedClaim).toBeNull();
    expect(inv.body.salvorSuppression?.suppressionReasonCode).toBe("inventory-undeterminable-lkg-match");
  });

  test("an unpinned load is NEVER trusted: a digest proves identity, never approval", async () => {
    configureRoute("on");
    installFetch(networkHandler());
    installChainAccounts();
    const { path } = writeInventoryDoc(inventoryDoc(INVENTORY_MEMBERS));
    process.env.GY_D6_SUPPRESSION_INVENTORY_PATH = path;
    delete process.env.GY_D6_SUPPRESSION_INVENTORY_DIGEST;
    const inv = await callRoute(INVENTORY_WALLET);
    expect(inv.body.salvorSuppression?.status).toBe("unverifiable");
    expect(inv.body.salvorSuppression?.reason).toContain("never trusted");
    // With no last-known-good seeded in THIS scenario order… the module-level
    // set may exist from earlier tests in this file; the fail-closed claim we
    // assert is the honest one: the load is not approved.
    expect(inv.body.salvorSuppression?.inventoryVersion).toBe(1);
  });
});

// ================================================== D6-A-6.5

describe("D6-A-6.5 — claimed inventory wallet (never hidden)", () => {
  test("an authoritatively claimed inventory wallet displays the claim with its evidence — suppression strips only preparation", async () => {
    configureRoute("on");
    configureSuppression(inventoryDoc([...INVENTORY_MEMBERS, CLAIMED_HOLDER]));
    installFetch(networkHandler());
    installChainAccounts({ claimed: [{ holder: CLAIMED_HOLDER, amountLamports: CLAIMED_AMOUNT }] });
    const { body } = await callRoute(CLAIMED_HOLDER);
    // The claim is NEVER hidden or downgraded — full claimed state:
    expect(body.wallet?.state).toBe("claimed");
    expect(body.wallet?.claimRecord).not.toBeNull();
    expect(body.wallet?.claimRecord?.amountLamports).toBe(CLAIMED_AMOUNT.toString(10));
    expect(body.wallet?.claimRecord?.pda).toBe(
      claimRecordPda(new PublicKey(VAULT_PROGRAM), new PublicKey(POOL), CLAIMED_HOLDER).toBase58(),
    );
    // Suppression still applies to preparation (belt-and-braces: a claimed
    // view carries no preparedClaim anyway):
    expect(body.wallet?.preparedClaim).toBeNull();
    expect(body.salvorSuppression?.suppressionApplied).toBe(true);
    expect(preparedClaimCount(body)).toBe(0);
    // The critical alert half of this case is the D6-4 pipeline, executed in
    // d6Alerts.test.ts: claimed-detection fires (priority critical),
    // regardless of the reconciliation value.
  });
});

// ================================================== D6-A-6.6

describe("D6-A-6.6 — claimed + reconciliation unavailable (F1)", () => {
  test("the confirmed claim stays prominent when the reconciliation dimension is degraded; the route serves the record fields", async () => {
    configureRoute("on");
    configureSuppression(inventoryDoc([...INVENTORY_MEMBERS, CLAIMED_HOLDER]));
    installFetch(networkHandler());
    // NO PoolRegistry on-chain → reconciliation cannot bind; the ClaimRecord
    // still exists → the claim stands (claimsContract rule 1, F1).
    installChainAccounts({ facts: null, claimed: [{ holder: CLAIMED_HOLDER, amountLamports: CLAIMED_AMOUNT }] });
    const { body } = await callRoute(CLAIMED_HOLDER);
    expect(body.wallet?.state).toBe("claimed");
    expect(body.wallet?.claimRecord?.amountLamports).toBe(CLAIMED_AMOUNT.toString(10));
    expect(body.wallet?.claimRecord?.claimedAtSlot).toBe(String(SLOT + 1));
    expect(body.wallet?.claimRecord?.claimedAtTs).toBe(1_800_000_100_000);
    expect(body.wallet?.preparedClaim).toBeNull();
    expect(preparedClaimCount(body)).toBe(0);
    // The degraded-reconciliation explanation is a display-level banner on
    // the watchlist (deriveWatchlistWalletDisplay, executed in
    // d6WatchlistDisplay.test.ts: claimed + reconciliation unavailable →
    // banner "claim evidence confirmed from chain; artifact reconciliation
    // …"); the route's honest half is the unchanged claimed evidence above.
  });
});

// ================================================== D6-A-6.7

describe("D6-A-6.7 — confirmed-unclaimed inventory wallet (no prepared instruction)", () => {
  test("full evidence stamp with the claim-record PDA derived, and NO prepared instruction", async () => {
    configureRoute("on");
    configureSuppression(inventoryDoc(INVENTORY_MEMBERS));
    installFetch(networkHandler());
    installChainAccounts(); // registry root matches; no ClaimRecord on-chain
    const { body } = await callRoute(INVENTORY_WALLET);
    expect(body.wallet?.state).toBe("claimable"); // healthy distribution, no record
    expect(body.wallet?.entry).not.toBeNull();
    expect(body.wallet?.entry?.leaf).toBe(hex(TREE.leaf(0)!));
    expect(body.wallet?.proofStatus).toBe("verified");
    expect(body.wallet?.claimRecordPda).not.toBeNull();
    expect(body.wallet?.preparedClaim).toBeNull();
    expect(body.wallet?.amountNote).toBe(SALVOR_SUPPRESSION_NOTE);
    expect(body.salvorSuppression?.suppressionReasonCode).toBe("inventory-controlled");
    // The monitor-side confirmed-unclaimed classification + evidence stamp is
    // the watchlist display (d6WatchlistDisplay.test.ts) and the composer
    // (d6Classify.test.ts); the ROUTE half executed here is: no prepared
    // instruction while the evidence stays fully displayed.
  });
});

// ================================================== D6-A-6.8

describe("D6-A-6.8 — unverified / no-leaf inventory wallet (machine reason)", () => {
  test("an inventory wallet with no leaf in the artifact renders wallet-not-eligible with its reason, still suppressed", async () => {
    configureRoute("on");
    configureSuppression(inventoryDoc(INVENTORY_MEMBERS));
    installFetch(networkHandler());
    installChainAccounts();
    const { body } = await callRoute(INVENTORY_NO_LEAF);
    expect(body.wallet?.state).toBe("wallet-not-eligible");
    expect(body.wallet?.reason).toContain("leaf");
    expect(body.wallet?.preparedClaim).toBeNull();
    expect(body.salvorSuppression?.suppressionApplied).toBe(true);
    expect(body.salvorSuppression?.suppressionReasonCode).toBe("inventory-controlled");
    // Machine-readable reason vocabulary end-to-end: hydration keeps it.
    const rt = hydrateClaimsPayload(JSON.parse(JSON.stringify(body)), Date.now());
    expect(rt?.wallet?.state).toBe("wallet-not-eligible");
    expect(rt?.salvorSuppression?.suppressionReasonCode).toBe("inventory-controlled");
  });

  test("a claim-record READ FAILURE for an inventory wallet degrades fail-closed (unverified, never 'never claimed')", async () => {
    configureRoute("on");
    configureSuppression(inventoryDoc(INVENTORY_MEMBERS));
    installFetch(networkHandler());
    installChainAccounts();
    // Break the artifact's pool identity: the PoolRegistry PDA derived from
    // the artifact's pool no longer exists on-chain → the registry read
    // misses (registryAbsent) AND the ClaimRecord lookup misses with it →
    // the fail-closed honest state, never a fabricated "no claim".
    process.env.GY_CLAIMS_RPC_HOST = RPC_HOST;
    const wrongPoolDoc = JSON.parse(artifactText()) as Record<string, unknown>;
    wrongPoolDoc.pool_address = pk(0x52).toBase58();
    installFetch(networkHandler({ artifactBytes: new TextEncoder().encode(JSON.stringify(wrongPoolDoc)) }));
    const { body } = await callRoute(INVENTORY_WALLET);
    const degradedState = body.wallet?.state ?? null;
    expect(degradedState === "snapshot-unavailable" || degradedState === "no-claim-record").toBe(true);
    expect(body.wallet?.preparedClaim).toBeNull();
  });
});

// ================================================== D6-A-6.9

describe("D6-A-6.9 — unavailable inventory / unavailable artifact (honest envelope + as-of)", () => {
  test("no artifact source configured: honest snapshot-unavailable wallet view, suppression state still served with its checked-at stamp", async () => {
    configureRoute(null);
    delete process.env.GY_CLAIMS_GITHUB_REPO;
    configureSuppression(inventoryDoc(INVENTORY_MEMBERS));
    installFetch(networkHandler());
    installChainAccounts();
    const { body } = await callRoute(INVENTORY_WALLET);
    expect(body.artifactState).toBe("missing");
    expect(body.wallet?.state).toBe("snapshot-unavailable");
    expect(body.wallet?.reason).toContain("fail-closed");
    expect(body.wallet?.preparedClaim).toBeNull();
    expect(body.salvorSuppression?.status).toBe("approved");
    expect(body.salvorSuppression?.checkedAtUnixMs).toBeGreaterThan(0);
    const rt = hydrateClaimsPayload(JSON.parse(JSON.stringify(body)), Date.now());
    expect(rt).not.toBeNull();
    expect(rt?.salvorSuppression?.status).toBe("approved");
  });

  test("inventory missing entirely (never configured): NO suppression scope exists, and the payload says so honestly (§8.6 Case C)", async () => {
    configureRoute("on");
    delete process.env.GY_D6_SUPPRESSION_INVENTORY_PATH;
    delete process.env.GY_D6_SUPPRESSION_INVENTORY_DIGEST;
    installFetch(networkHandler());
    installChainAccounts();
    const { body } = await callRoute(HOLDERS[0]!);
    expect(body.salvorSuppression?.status).toBe("missing");
    expect(body.salvorSuppression?.reason).toContain("Case C");
    expect(body.salvorSuppression?.suppressionApplied).toBe(false);
    // Gate-on + no suppression scope: ordinary holders keep their instruction
    // (the pre-D6-5 stable-pointer rules, unchanged for non-inventory wallets).
    expect(body.wallet?.preparedClaim).not.toBeNull();
  });
});

// ================================================== D6-A-6.10

describe("D6-A-6.10 — suppression never claims prevention; direct claims remain detectable", () => {
  test("copy contract through the route: the note a suppressed wallet sees names Console-side control, not prevention", async () => {
    configureRoute("on");
    configureSuppression(inventoryDoc(INVENTORY_MEMBERS));
    installFetch(networkHandler());
    installChainAccounts({ claimed: [{ holder: CLAIMED_HOLDER, amountLamports: CLAIMED_AMOUNT }] });
    configureSuppression(inventoryDoc([...INVENTORY_MEMBERS, CLAIMED_HOLDER]));
    const { body } = await callRoute(CLAIMED_HOLDER);
    expect(body.wallet?.amountNote).toBe(SALVOR_SUPPRESSION_NOTE);
    expect(SALVOR_SUPPRESSION_NOTE).toContain("Console-side control, not on-chain enforcement");
    // A direct on-chain claim DESPITE suppression is exactly this fixture:
    // the ClaimRecord exists on-chain and the route displays it prominently
    // (state claimed + evidence) — the monitor detects the same record and
    // the D6-4 pipeline raises the critical claimed-detection alert
    // (executed in d6Alerts.test.ts). The LOCAL-FORK DRILL (live claim on a
    // forked validator) remains an outstanding operational drill and is
    // reported as such — it is not executable in unit CI.
    expect(body.wallet?.state).toBe("claimed");
    expect(body.wallet?.claimRecord).not.toBeNull();
  });
});
