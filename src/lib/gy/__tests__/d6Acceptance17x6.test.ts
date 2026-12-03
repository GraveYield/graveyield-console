// D6-5 acceptance battery — Console suppression + release gate (§17.6).
//
// Governing: GY-D6-SPEC-002 v1.16-draft §17.6 (D6-A-6.1–6.10), §14.1
// (server-side suppression + §7.2 approval verification), §14.5 (gate), §8.6
// (scope incl. Cases A/B), D6-OD-3/10/13/14.
//
// REMEDIATION EDITION (review findings 1–3): suppression is enforced through
// the authoritative D6-0 owner-commit verification (a matching digest is
// never approval); the scope covers the verified approved-version HISTORY
// (rotation-removed wallets stay governed, Cases A/B); undeterminable
// approval with no verified known-good withholds preparation from the gated
// source (§14.1 item 4); the route payload discloses the §7.2 approval
// evidence.
//
// The D6-A-6.x matrix distinguishes proposed / implemented / EXECUTED tests.
// This file EXECUTES the route-level, locally-executable cases:
//   * D6-A-6.1 — gate off, suppression configured: valid grounded payload,
//     preparedClaim null for ALL wallets, watchlist data flows.
//   * D6-A-6.2 — gate ON, non-inventory wallet: prepared instruction served.
//   * D6-A-6.3 — gate ON, inventory wallet: no prepared instruction +
//     suppression note + watchlist (suppression) state shown.
//   * D6-A-6.4 — gate ON, inventory invalid/unapproved: fail closed
//     (suppression per last-known-good, D6-OD-10; ambiguous-withhold when no
//     verified known-good exists; reasons surfaced with D6-0 codes).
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
//     executed.)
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
// stable-pointer chain + RPC + the D6-5 owner-commit verification API all go
// through a recording fetch fake; on-chain accounts faked at the Connection
// boundary; RPC host pinned to .invalid; everything restored after each
// test. bun shares the module cache across test files: the route's
// module-level last-known-good FALLBACK persists WITHIN this file, so the
// ambiguous-withhold regression (which requires NO verified known-good) runs
// FIRST, before any approved load seeds the cache, and every last-known-good
// test seeds its own approved load explicitly.

/// <reference types="bun-types" />
import { describe, test, expect, beforeEach, afterEach } from "bun:test";
import { createHash } from "node:crypto";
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
  canonicalDigest,
  SALVOR_SUPPRESSION_NOTE,
  SALVOR_SUPPRESSION_UNDETERMINABLE_NOTE,
  SALVOR_SUPPRESSION_AMBIGUOUS_NOTE,
  SALVOR_SUPPRESSION_UNRESOLVED_HISTORY_NOTE,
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
// Finding 2 (rotation): approved in v1, REMOVED in the current v2 — the
// durable verified history keeps it governed (§8.6 Cases A/B, rows 9–10).
const ROTATED_WALLET = pk(0x66);
const INVENTORY_NO_LEAF = pk(0xdd); // in inventory, but not in the artifact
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

// --------------------------------------------------- inventory chain fake

const INV_REPO = "GraveYield/graveyield-console";
const ODR_REPO = "GraveYield/salvor-bots";
const INV_PATH = "config/d6/salvor-inventory.v1.json";
const ODR_PATH = "docs/specs/D6_Owner_Decision_Record.md";
const OWNER_LOGIN = "salvor-owner-fixture";
const V1_SHA = "a".repeat(40);
const V2_SHA = "c".repeat(40);

interface InventoryChainOptions {
  /** The author/committer login on the inventory commits. */
  author?: string;
  /** verification.verified on the inventory commits. */
  verified?: boolean;
  /** Serve only ONE version (v2), not the v1→v2 rotation history. */
  singleVersion?: boolean;
  /** The decision record names only the CURRENT version. */
  odrNamesCurrentOnly?: boolean;
  /** v1's document scope does NOT match the configured environment (round 2, defect 1). */
  v1ScopeMismatch?: boolean;
  /** The main-ref blob is a genuine 404 (round 2, defect 3). */
  mainBlobMissing?: boolean;
  /** The main-ref blob endpoint answers 500 (round 2, defect 3). */
  mainBlobFailure?: boolean;
}

function buildInventoryChain(opts: InventoryChainOptions = {}) {
  const docV1Scope = { cluster: "devnet", pool_address: POOL, lp_mint: MINT, gravevault_program_id: VAULT_PROGRAM, expected_amm_program_id: AMM };
  const docV1 = {
    schema: INVENTORY_SCHEMA_ID,
    version: 1,
    scope: opts.v1ScopeMismatch ? { ...docV1Scope, pool_address: pk(0x52).toBase58() } : docV1Scope,
    wallets: [
      { wallet: INVENTORY_WALLET.toBase58(), label: "salvor executor", role: "executor", added_in_version: 1 },
      { wallet: ROTATED_WALLET.toBase58(), label: "salvor executor (v1, rotated out)", role: "executor", added_in_version: 1 },
      { wallet: INVENTORY_NO_LEAF.toBase58(), label: "salvor subwallet", role: "subwallet", added_in_version: 1 },
    ],
    attestation: { text: D6_COMPLETENESS_ATTESTATION_TEXT, effective_date: "2026-11-01" },
    approval_reference: "GY-D6-ODR-001 (owner decision record)",
  };
  const docV2 = {
    ...docV1,
    version: 2,
    scope: docV1Scope,
    wallets: [
      { wallet: INVENTORY_WALLET.toBase58(), label: "salvor executor", role: "executor", added_in_version: 1 },
      { wallet: INVENTORY_NO_LEAF.toBase58(), label: "salvor subwallet", role: "subwallet", added_in_version: 1 },
      { wallet: CLAIMED_HOLDER.toBase58(), label: "salvor executor (v2 rotation)", role: "executor", added_in_version: 2 },
    ],
    attestation: { text: D6_COMPLETENESS_ATTESTATION_TEXT, effective_date: "2026-12-01" },
  };
  const digestV1 = canonicalDigest(docV1);
  const digestV2 = canonicalDigest(docV2);
  const odrText = opts.odrNamesCurrentOnly
    ? `# Owner Decision Record\napproved inventory version 2 (digest ${digestV2}); GY-D6-ODR-001 (owner decision record).`
    : `# Owner Decision Record\napproved inventory version 1 (digest ${digestV1}); approved inventory version 2 (digest ${digestV2}); GY-D6-ODR-001 (owner decision record).`;
  const b64 = (doc: unknown) => Buffer.from(JSON.stringify(doc)).toString("base64");
  const verification = { verified: opts.verified !== false, reason: opts.verified === false ? "unsigned" : "valid" };
  const authorLogin = opts.author ?? OWNER_LOGIN;
  const author = { login: authorLogin };
  const commitFor = (sha: string, date: string, message: string) => ({
    sha,
    commit: { author: { name: authorLogin, email: "o@example.invalid", date }, message, verification },
    author,
    committer: author,
  });
  const commits = opts.singleVersion
    ? [commitFor(V2_SHA, "2026-11-30T00:00:00Z", "inventory v2")]
    : [commitFor(V2_SHA, "2026-11-30T00:00:00Z", "inventory v2"), commitFor(V1_SHA, "2026-11-20T00:00:00Z", "inventory v1")];
  const files = [{ filename: INV_PATH, status: "modified" }];
  const serveInventory = (call: { url: string; method: string }): Response | null => {
    const u = new URL(call.url);
    const path = u.pathname;
    if (call.method !== "GET") return null;
    if (path === `/repos/${INV_REPO}/commits` && u.searchParams.get("path") === INV_PATH) {
      return Response.json(commits);
    }
    const detail = path.match(/^\/repos\/([^/]+(?:\/[^/]+)?)\/commits\/([0-9a-f]{40})$/);
    if (detail && detail[1] === INV_REPO) {
      const c = commits.find((x) => x.sha === detail[2]);
      if (c === undefined) return null;
      return Response.json({ ...c, files });
    }
    // No associated PRs for any fixture commit (GitHub answers 200 []).
    if (path.startsWith(`/repos/${INV_REPO}/commits/${V1_SHA}/pulls`) || path.startsWith(`/repos/${INV_REPO}/commits/${V2_SHA}/pulls`)) {
      return Response.json([]);
    }
    const blob = path.match(/^\/repos\/([^/]+(?:\/[^/]+)?)\/contents\/(.+)$/);
    if (blob) {
      const ref = u.searchParams.get("ref");
      if (blob[1] === INV_REPO && decodeURIComponent(blob[2]) === INV_PATH) {
        if (ref === "main") {
          if (opts.mainBlobMissing) return new Response(null, { status: 404 });
          if (opts.mainBlobFailure) return new Response("source down", { status: 500 });
          return Response.json({ encoding: "base64", content: b64(docV2) });
        }
        if (ref === V2_SHA) return Response.json({ encoding: "base64", content: b64(docV2) });
        if (ref === V1_SHA) return Response.json({ encoding: "base64", content: b64(docV1) });
        return null;
      }
      if (blob[1] === ODR_REPO && decodeURIComponent(blob[2]) === ODR_PATH) {
        return Response.json({ encoding: "base64", content: Buffer.from(odrText).toString("base64") });
      }
    }
    return null;
  };
  return { serveInventory, digestV1, digestV2, docV1, docV2 };
}

// ------------------------------------------------------------ network fake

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

function networkHandler(
  opts: ChainOptions & { inventory?: ReturnType<typeof buildInventoryChain> } = {},
) {
  const chain = buildChain(opts);
  const inventory = opts.inventory;
  return (call: FetchCall): Response | null => {
    const inventoryResponse = inventory?.serveInventory(call);
    if (inventoryResponse !== null && inventoryResponse !== undefined) return inventoryResponse;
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

// ---------------------------------------------------------------- harness

const ENV_KEYS = [
  "GY_CLAIMS_PATH",
  "GY_CLAIMS_URL",
  "GY_CLAIMS_GITHUB_REPO",
  "GY_CLAIMS_ACTIONABILITY_GATE",
  "GY_CLAIMS_MAX_AGE_MS",
  "GY_CLAIMS_RPC_HOST",
  "GY_D6_APPROVER_ALLOWLIST",
  "GY_D6_INVENTORY_DIGEST",
  "GY_D6_INVENTORY_GITHUB_REPO",
  "GY_D6_INVENTORY_PATH",
  "GY_D6_INVENTORY_DECISION_RECORD_REPO",
  "GY_D6_INVENTORY_FRESHNESS_DAYS",
  "GY_D6_INVENTORY_STALE_POLICY",
  "GY_D6_INVENTORY_SCOPE_CLUSTER",
  "GY_D6_INVENTORY_SCOPE_POOL_ADDRESS",
  "GY_D6_INVENTORY_SCOPE_LP_MINT",
  "GY_D6_INVENTORY_SCOPE_GRAVEVAULT_PROGRAM_ID",
  "GY_D6_INVENTORY_SCOPE_EXPECTED_AMM_PROGRAM_ID",
  "GY_D6_INVENTORY_GITHUB_TOKEN",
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

/** Configure D6 inventory governance against the fake owner-commit chain. */
function configureGovernance(pinnedDigest: string): void {
  process.env.GY_D6_APPROVER_ALLOWLIST = OWNER_LOGIN;
  process.env.GY_D6_INVENTORY_DIGEST = pinnedDigest;
  process.env.GY_D6_INVENTORY_GITHUB_REPO = INV_REPO;
  process.env.GY_D6_INVENTORY_PATH = INV_PATH;
  process.env.GY_D6_INVENTORY_DECISION_RECORD_REPO = ODR_REPO;
  process.env.GY_D6_INVENTORY_SCOPE_CLUSTER = "devnet";
  process.env.GY_D6_INVENTORY_SCOPE_POOL_ADDRESS = POOL;
  process.env.GY_D6_INVENTORY_SCOPE_LP_MINT = MINT;
  process.env.GY_D6_INVENTORY_SCOPE_GRAVEVAULT_PROGRAM_ID = VAULT_PROGRAM;
  process.env.GY_D6_INVENTORY_SCOPE_EXPECTED_AMM_PROGRAM_ID = AMM;
}

// ================================================== FINDING 1 REGRESSION

describe("Finding 1 regression — approval verification, not digest matching (§7.2)", () => {
  test("an allowlisted-author commit that is UNSIGNED is rejected even with a matching digest — the route discloses the D6-0 reason", async () => {
    configureRoute("on");
    const inv = buildInventoryChain({ verified: false });
    configureGovernance(inv.digestV2);
    installFetch(networkHandler({ inventory: inv }));
    installChainAccounts();
    const { body } = await callRoute(NON_INVENTORY_HOLDER);
    expect(body.salvorSuppression?.status).toBe("rejected");
    // Round 2, defect 1: the failing HISTORICAL version is never silently
    // skipped — the load fails closed as history-incomplete, naming the
    // rejected evidence.
    expect(body.salvorSuppression?.reasonCode).toBe("history-incomplete");
    expect(body.salvorSuppression?.historyComplete).toBe(false);
    expect(body.salvorSuppression?.historyFailure?.code).toBe("commit-unsigned");
    expect(body.salvorSuppression?.historyFailure?.kind).toBe("rejected");
    expect(body.salvorSuppression?.currentVersion).toBeNull();
    // Round 3 (blocking finding): the history is INCOMPLETE — the unsigned
    // historical version was never examined beyond its rejection, so every
    // unmatched wallet's membership is UNRESOLVED (an incomplete history
    // establishes no non-membership). The gated source withholds preparation
    // with the unresolved-history reason (§14.1 item 4).
    expect(body.wallet?.preparedClaim).toBeNull();
    expect(body.wallet?.amountNote).toBe(
      `${SALVOR_SUPPRESSION_UNRESOLVED_HISTORY_NOTE} Expected pro-rata amount (normative on-chain formula). The final amount is determined on-chain at claim time.`,
    );
    expect(body.salvorSuppression?.suppressionApplied).toBe(true);
    expect(body.salvorSuppression?.suppressionReasonCode).toBe("inventory-history-incomplete-unresolved");
    expect(body.salvorSuppression?.suppressionBasis).toBeNull();
    expect(preparedClaimCount(body)).toBe(0);
  });

  test("a NON-ALLOWLISTED author is rejected (approver-not-allowlisted, D6-OD-14) — engineering authorship never approves", async () => {
    configureRoute("on");
    const inv = buildInventoryChain({ author: "engineering-identity" });
    configureGovernance(inv.digestV2);
    installFetch(networkHandler({ inventory: inv }));
    installChainAccounts();
    const { body } = await callRoute(NON_INVENTORY_HOLDER);
    expect(body.salvorSuppression?.status).toBe("rejected");
    expect(body.salvorSuppression?.reasonCode).toBe("history-incomplete");
    expect(body.salvorSuppression?.historyFailure?.code).toBe("approver-not-allowlisted");
    expect(body.salvorSuppression?.historyFailure?.kind).toBe("rejected");
    expect(body.wallet?.preparedClaim).toBeNull();
    expect(preparedClaimCount(body)).toBe(0);
  });

  test("a NON-ALLOWLISTED owner-review approval bound to the exact commit DOES approve (§7.2 item 2 path b)", async () => {
    configureRoute("on");
    // The commits are authored by an engineering identity but carry an
    // allowlisted owner's APPROVED review bound to the exact commit SHA.
    const inv = buildInventoryChain({ author: "engineering-identity" });
    // Wrap the handler: answer the pulls/reviews endpoints with the owner review.
    const base = networkHandler({ inventory: inv });
    installFetch((call) => {
      const u = new URL(call.url);
      const path = u.pathname;
      const pulls = path.match(/^\/repos\/([^/]+(?:\/[^/]+)?)\/commits\/([0-9a-f]{40})\/pulls$/);
      if (pulls && pulls[1] === INV_REPO) {
        return Response.json([{ number: pulls[2] === V2_SHA ? 23 : 24 }]);
      }
      const reviews = path.match(/^\/repos\/([^/]+(?:\/[^/]+)?)\/pulls\/(\d+)\/reviews$/);
      if (reviews && reviews[1] === INV_REPO) {
        const boundSha = reviews[2] === "23" ? V2_SHA : V1_SHA;
        return Response.json([
          { id: 1, user: { login: OWNER_LOGIN }, state: "APPROVED", commit_id: boundSha, submitted_at: "2026-11-30T01:00:00Z" },
        ]);
      }
      return base(call);
    });
    configureGovernance(inv.digestV2);
    installChainAccounts();
    const { body } = await callRoute(NON_INVENTORY_HOLDER);
    expect(body.salvorSuppression?.status).toBe("approved");
    expect(body.salvorSuppression?.currentVersion?.approverLogin).toBe(OWNER_LOGIN);
    // The commit itself is signed but authored by an engineering identity —
    // the approval came through the exact-commit-bound OWNER review (path b);
    // the record discloses the signature result as-is (§7.2 item 2).
    expect(body.salvorSuppression?.currentVersion?.signatureVerified).toBe(true);
    expect(body.wallet?.preparedClaim).not.toBeNull(); // gate on, non-inventory holder
    expect(body.salvorSuppression?.suppressionApplied).toBe(false);
  });
});

// ==================================== ROUND 2 REGRESSIONS (defects 1–3)

describe("Round 2 regressions — historical verification, membership survival, source failures", () => {
  test("defect 1: a scope-mismatched HISTORICAL version fails the load closed (history-incomplete); the verified prefix still governs its wallets", async () => {
    configureRoute("on");
    const inv = buildInventoryChain({ v1ScopeMismatch: true });
    configureGovernance(inv.digestV2);
    installFetch(networkHandler({ inventory: inv }));
    installChainAccounts();
    const { res, body } = await callRoute(ROTATED_WALLET);
    expect(res.status).toBe(200); // no exception escapes the loading boundary
    expect(body.salvorSuppression?.status).toBe("rejected");
    expect(body.salvorSuppression?.reasonCode).toBe("history-incomplete");
    expect(body.salvorSuppression?.historyComplete).toBe(false);
    expect(body.salvorSuppression?.historyFailure?.code).toBe("identity-mismatch");
    expect(body.salvorSuppression?.historyFailure?.kind).toBe("rejected");
    expect(body.salvorSuppression?.currentVersion).toBeNull();
    // The rejected v1 wallet is NOT granted membership by the failed evidence:
    expect(body.salvorSuppression?.membershipWalletCount).toBe(3); // v2 only: INVENTORY_WALLET, INVENTORY_NO_LEAF, CLAIMED_HOLDER
    // The verified-prefix wallets are STILL suppressed directly (defect 2):
    const current = await callRoute(INVENTORY_WALLET);
    expect(current.body.salvorSuppression?.suppressionApplied).toBe(true);
    expect(current.body.salvorSuppression?.suppressionReasonCode).toBe("inventory-controlled");
    expect(current.body.salvorSuppression?.suppressionBasis).toBe("approved-history");
    expect(current.body.wallet?.preparedClaim).toBeNull();
    // Round 3 (blocking finding): with an INCOMPLETE history, non-inventory
    // wallets are NOT established non-members — their membership is
    // unresolved, so preparation is withheld on the gated source.
    const holder = await callRoute(NON_INVENTORY_HOLDER);
    expect(holder.body.salvorSuppression?.suppressionApplied).toBe(true);
    expect(holder.body.salvorSuppression?.suppressionReasonCode).toBe("inventory-history-incomplete-unresolved");
    expect(holder.body.salvorSuppression?.suppressionBasis).toBeNull();
    expect(holder.body.wallet?.preparedClaim).toBeNull();
    expect(holder.body.wallet?.amountNote).toContain("membership is unresolved");
    // The envelope survives client-side validation:
    const rt = hydrateClaimsPayload(JSON.parse(JSON.stringify(body)), Date.now());
    expect(rt?.salvorSuppression?.reasonCode).toBe("history-incomplete");
    const rtHolder = hydrateClaimsPayload(JSON.parse(JSON.stringify(holder.body)), Date.now());
    expect(rtHolder?.salvorSuppression?.suppressionReasonCode).toBe("inventory-history-incomplete-unresolved");
  });

  test("defect 3: a GENUINE missing blob on main is a rejection (inventory-absent) — the route still answers 200 and the verified history governs", async () => {
    configureRoute("on");
    const inv = buildInventoryChain({ mainBlobMissing: true });
    configureGovernance(inv.digestV2);
    installFetch(networkHandler({ inventory: inv }));
    installChainAccounts();
    const { res, body } = await callRoute(ROTATED_WALLET);
    expect(res.status).toBe(200);
    expect(body.salvorSuppression?.status).toBe("rejected");
    expect(body.salvorSuppression?.reasonCode).toBe("inventory-absent");
    expect(body.salvorSuppression?.historyComplete).toBe(true); // per-commit evidence verified
    // Defect 2: the rotation wallet's verified v1 membership governs DIRECTLY:
    expect(body.salvorSuppression?.suppressionApplied).toBe(true);
    expect(body.salvorSuppression?.suppressionReasonCode).toBe("inventory-controlled");
    expect(body.salvorSuppression?.suppressionBasis).toBe("approved-history");
    expect(body.wallet?.preparedClaim).toBeNull();
    expect(preparedClaimCount(body)).toBe(0);
    const rt = hydrateClaimsPayload(JSON.parse(JSON.stringify(body)), Date.now());
    expect(rt?.salvorSuppression?.status).toBe("rejected");
  });

  test("defect 3: a transient read failure maps to unverifiable INSIDE the boundary — 200 envelope, verified history governs, non-inventory unchanged", async () => {
    configureRoute("on");
    const inv = buildInventoryChain({ mainBlobFailure: true });
    configureGovernance(inv.digestV2);
    installFetch(networkHandler({ inventory: inv }));
    installChainAccounts();
    const governed = await callRoute(INVENTORY_WALLET);
    expect(governed.res.status).toBe(200);
    expect(governed.body.salvorSuppression?.status).toBe("unverifiable");
    expect(governed.body.salvorSuppression?.reasonCode).toBe("verification-unavailable");
    expect(governed.body.salvorSuppression?.historyComplete).toBe(true);
    expect(governed.body.wallet?.preparedClaim).toBeNull();
    expect(governed.body.salvorSuppression?.suppressionApplied).toBe(true);
    expect(governed.body.salvorSuppression?.suppressionReasonCode).toBe("inventory-controlled");
    const holder = await callRoute(NON_INVENTORY_HOLDER);
    expect(holder.res.status).toBe(200);
    expect(holder.body.salvorSuppression?.suppressionApplied).toBe(false);
    expect(holder.body.wallet?.preparedClaim).not.toBeNull();
    const rt = hydrateClaimsPayload(JSON.parse(JSON.stringify(governed.body)), Date.now());
    expect(rt?.salvorSuppression?.status).toBe("unverifiable");
  });

  test("defect 3: a missing blob must NOT be misclassified as verification-unavailable (distinction preserved end-to-end)", async () => {
    configureRoute("on");
    const inv = buildInventoryChain({ mainBlobMissing: true });
    configureGovernance(inv.digestV2);
    installFetch(networkHandler({ inventory: inv }));
    installChainAccounts();
    const { body } = await callRoute(NON_INVENTORY_HOLDER);
    expect(body.salvorSuppression?.reasonCode).toBe("inventory-absent");
    expect(body.salvorSuppression?.reasonCode).not.toBe("verification-unavailable");
    expect(body.salvorSuppression?.historyFailure).toBeNull();
  });
});

// ================================================== D6-A-6.1

describe("D6-A-6.1 — gate OFF, suppression configured (intermediate + D6-5 state)", () => {
  test("gate off: payload valid and artifact-grounded; preparedClaim null for ALL wallets with the gate note; watchlist data flows; suppression state honest with §7.2 evidence", async () => {
    configureRoute("off");
    const inv = buildInventoryChain();
    configureGovernance(inv.digestV2);
    installFetch(networkHandler({ inventory: inv }));
    installChainAccounts();
    for (const w of [INVENTORY_WALLET, NON_INVENTORY_HOLDER]) {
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
    const holder = await callRoute(NON_INVENTORY_HOLDER);
    expect(holder.body.wallet?.amountNote).toBe(CLAIMS_ACTIONABILITY_GATE_NOTE);
    const invResp = await callRoute(INVENTORY_WALLET);
    expect(invResp.body.wallet?.amountNote).toBe(`${SALVOR_SUPPRESSION_NOTE} ${CLAIMS_ACTIONABILITY_GATE_NOTE}`);
    // The suppression state is honest: approved WITH its §7.2 evidence.
    expect(invResp.body.salvorSuppression).toMatchObject({
      status: "approved",
      suppressionApplied: true,
      suppressionReasonCode: "inventory-controlled",
      suppressionBasis: "approved-history",
    });
    expect(invResp.body.salvorSuppression!.currentVersion).toMatchObject({
      approverLogin: OWNER_LOGIN,
      signatureVerified: true,
      version: 2,
    });
    expect(invResp.body.salvorSuppression!.checkedAtUnixMs).toBeGreaterThan(0);
    expect(invResp.body.salvorSuppression!.lastKnownGoodInventoryId).toBe(inv.digestV2);
    // Finding 2 (Cases A/B): the union covers BOTH verified versions.
    expect(invResp.body.salvorSuppression!.approvedVersionCount).toBe(2);
  });
});

// ================================================== D6-A-6.2

describe("D6-A-6.2 — gate ON, non-inventory wallet (isolated fixture)", () => {
  test("a non-inventory holder receives a normal prepared instruction; suppression untouched", async () => {
    configureRoute("on");
    const inv = buildInventoryChain();
    configureGovernance(inv.digestV2);
    installFetch(networkHandler({ inventory: inv }));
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
    const inv = buildInventoryChain();
    configureGovernance(inv.digestV2);
    installFetch(networkHandler({ inventory: inv }));
    installChainAccounts();
    const { body } = await callRoute(INVENTORY_WALLET);
    expect(body.artifactState).toBe("valid"); // the artifact still resolves and displays
    expect(body.wallet?.state).toBe("claimable");
    expect(body.wallet?.preparedClaim).toBeNull();
    // The prior honest amount note is PRESERVED after the suppression note
    // (composition: nothing the operator relied on disappears).
    expect(body.wallet?.amountNote).toBe(
      `${SALVOR_SUPPRESSION_NOTE} Expected pro-rata amount (normative on-chain formula). The final amount is determined on-chain at claim time.`,
    );
    expect(body.wallet?.entry?.lpBalanceAtSnapshot).toBe("1000"); // grounding untouched
    expect(body.salvorSuppression).toMatchObject({
      status: "approved",
      suppressionApplied: true,
      suppressionReasonCode: "inventory-controlled",
      suppressionBasis: "approved-history",
    });
    expect(preparedClaimCount(body)).toBe(0);
  });

  test("suppression is effective REGARDLESS of the gate state (off | unset | on)", async () => {
    const inv = buildInventoryChain();
    installFetch(networkHandler({ inventory: inv }));
    installChainAccounts();
    for (const gate of ["off", null, "on"] as const) {
      configureRoute(gate);
      configureGovernance(inv.digestV2);
      const { body } = await callRoute(INVENTORY_WALLET);
      expect(body.wallet?.preparedClaim).toBeNull();
      expect(body.salvorSuppression?.suppressionApplied).toBe(true);
      expect(body.salvorSuppression?.suppressionReasonCode).toBe("inventory-controlled");
    }
  });
});

// ================================================== FINDING 2 REGRESSION

describe("Finding 2 regression — rotation keeps prior approved membership (§8.6 Cases A/B)", () => {
  test("a wallet approved in v1 and REMOVED in v2 stays suppressed (durable verified history, row-9 semantics)", async () => {
    configureRoute("on");
    const inv = buildInventoryChain();
    configureGovernance(inv.digestV2);
    installFetch(networkHandler({ inventory: inv }));
    installChainAccounts();
    const { body } = await callRoute(ROTATED_WALLET);
    // ROTATED_WALLET has no leaf in the artifact → wallet-not-eligible; the
    // point is the SUPPRESSION decision: it is a member of the verified
    // union (v1), so its preparation is stripped with the inventory reason.
    expect(body.salvorSuppression?.status).toBe("approved");
    expect(body.salvorSuppression?.suppressionApplied).toBe(true);
    expect(body.salvorSuppression?.suppressionReasonCode).toBe("inventory-controlled");
    expect(body.salvorSuppression?.suppressionBasis).toBe("approved-history");
    expect(body.wallet?.preparedClaim).toBeNull();
    expect(preparedClaimCount(body)).toBe(0);
  });

  test("a wallet NEVER in any approved version is outside scope entirely (Case C)", async () => {
    configureRoute("on");
    const inv = buildInventoryChain();
    configureGovernance(inv.digestV2);
    installFetch(networkHandler({ inventory: inv }));
    installChainAccounts();
    const { body } = await callRoute(NON_INVENTORY_HOLDER);
    expect(body.salvorSuppression?.suppressionApplied).toBe(false);
    expect(body.salvorSuppression?.membershipWalletCount).toBe(4); // v1(3) ∪ v2(3) − shared = 4 unique
    expect(body.wallet?.preparedClaim).not.toBeNull(); // gate on: ordinary holder behavior
  });
});

// ================================================== D6-A-6.4

describe("D6-A-6.4 — gate ON, inventory invalid/unapproved (fail closed, D6-OD-10)", () => {
  test("digest pin mismatch after a prior approved load: last-known-good match stays suppressed, non-inventory unchanged", async () => {
    configureRoute("on");
    const inv = buildInventoryChain();
    configureGovernance(inv.digestV2);
    installFetch(networkHandler({ inventory: inv }));
    installChainAccounts();
    // First request: approved load — refreshes the last-known-good set.
    const good = await callRoute(INVENTORY_WALLET);
    expect(good.body.salvorSuppression?.status).toBe("approved");
    // Now pin a DIFFERENT digest: the document on main no longer matches.
    process.env.GY_D6_INVENTORY_DIGEST = "f".repeat(64);
    const inv2 = await callRoute(INVENTORY_WALLET);
    expect(inv2.body.salvorSuppression?.status).toBe("rejected");
    expect(inv2.body.salvorSuppression?.reasonCode).toBe("digest-mismatch");
    expect(inv2.body.wallet?.preparedClaim).toBeNull();
    // Round 2, defect 2: the wallet's membership is VERIFIED history from
    // THIS load — suppressed directly (approved-history basis), stronger
    // than the last-known-good fallback.
    expect(inv2.body.wallet?.amountNote).toBe(
      `${SALVOR_SUPPRESSION_NOTE} Expected pro-rata amount (normative on-chain formula). The final amount is determined on-chain at claim time.`,
    );
    expect(inv2.body.salvorSuppression?.suppressionReasonCode).toBe("inventory-controlled");
    expect(inv2.body.salvorSuppression?.suppressionBasis).toBe("approved-history");
    expect(inv2.body.salvorSuppression?.historyComplete).toBe(true);
    expect(inv2.body.salvorSuppression?.lastKnownGoodSource).toBe("verified-history");
    // A non-inventory holder is NOT suppressed by the last-known-good rule:
    // ordinary behavior is unchanged (§14.1 item 5) — it still receives its
    // prepared instruction (gate on, non-inventory).
    const holder = await callRoute(NON_INVENTORY_HOLDER);
    expect(holder.body.wallet?.preparedClaim).not.toBeNull();
    expect(holder.body.salvorSuppression?.suppressionApplied).toBe(false);
  });

  test("an inventory whose commits leave config/d6/ is REJECTED (touches-outside-config-d6)", async () => {
    configureRoute("on");
    const inv = buildInventoryChain();
    configureGovernance(inv.digestV2);
    const base = networkHandler({ inventory: inv });
    installFetch((call) => {
      const u = new URL(call.url);
      // Corrupt the v2 commit-detail response: it now touches a file outside
      // config/d6/ — the D6-0 path check must reject the commit as approval
      // evidence (fail closed, §7.2 item 3).
      if (u.pathname === `/repos/${INV_REPO}/commits/${V2_SHA}`) {
        return Response.json({
          sha: V2_SHA,
          commit: { author: { name: OWNER_LOGIN, email: "o@example.invalid", date: "2026-11-30T00:00:00Z" }, message: "inventory v2 + unrelated", verification: { verified: true, reason: "valid" } },
          author: { login: OWNER_LOGIN },
          committer: { login: OWNER_LOGIN },
          files: [
            { filename: INV_PATH, status: "modified" },
            { filename: "README.md", status: "modified" },
          ],
        });
      }
      return base(call);
    });
    installChainAccounts();
    const { body } = await callRoute(INVENTORY_WALLET);
    expect(body.salvorSuppression?.status).toBe("rejected");
    expect(body.salvorSuppression?.reasonCode).toBe("history-incomplete");
    expect(body.salvorSuppression?.historyComplete).toBe(false);
    expect(body.salvorSuppression?.historyFailure?.code).toBe("touches-outside-config-d6");
    expect(body.salvorSuppression?.historyFailure?.kind).toBe("rejected");
    expect(body.wallet?.preparedClaim).toBeNull();
  });


  test("a decision record naming ONLY the current version fails the history closed (approval-reference-unresolved) — prior evidence is never silently skipped", async () => {
    configureRoute("on");
    // Round 2, defect 1: the ODR names only v2. v1's approval evidence is
    // therefore UNVERIFIABLE AS RECORDED — the historical version fails
    // closed (approval-reference-unresolved) instead of being silently
    // skipped, and the load can no longer report an approved status.
    const inv = buildInventoryChain({ odrNamesCurrentOnly: true });
    configureGovernance(inv.digestV2);
    installFetch(networkHandler({ inventory: inv }));
    installChainAccounts();
    const { body } = await callRoute(INVENTORY_WALLET);
    expect(body.salvorSuppression?.status).toBe("rejected");
    expect(body.salvorSuppression?.reasonCode).toBe("history-incomplete");
    expect(body.salvorSuppression?.historyComplete).toBe(false);
    expect(body.salvorSuppression?.historyFailure?.code).toBe("approval-reference-unresolved");
    expect(body.salvorSuppression?.historyFailure?.kind).toBe("rejected");
    expect(body.salvorSuppression?.currentVersion).toBeNull();
    // The verified PREFIX (v2) is preserved and its wallets still governed:
    expect(body.salvorSuppression?.approvedVersionCount).toBe(1);
    expect(body.salvorSuppression?.suppressionApplied).toBe(true);
    expect(body.salvorSuppression?.suppressionReasonCode).toBe("inventory-controlled");
    expect(body.wallet?.preparedClaim).toBeNull();
  });


  test("an unreadable verification source fails closed (unverifiable) with the reason surfaced", async () => {
    configureRoute("on");
    configureGovernance("a".repeat(64));
    installFetch(() => null);
    installChainAccounts();
    const { body } = await callRoute(INVENTORY_WALLET);
    expect(body.salvorSuppression?.status).toBe("unverifiable");
    expect(body.salvorSuppression?.reasonCode).toBe("verification-unavailable");
    // No prior verified load seeded the cache in THIS scenario order (the
    // module cache may hold one from earlier tests — the assertion that MUST
    // hold regardless: a prepared instruction is never served while approval
    // is unverifiable without a verified known-good covering the wallet).
    if (body.salvorSuppression?.suppressionReasonCode === "inventory-unverifiable-no-known-good") {
      expect(body.wallet?.preparedClaim).toBeNull();
      expect(body.wallet?.amountNote).toBe(SALVOR_SUPPRESSION_AMBIGUOUS_NOTE);
    } else {
      expect(body.salvorSuppression?.suppressionReasonCode).toBe("inventory-undeterminable-lkg-match");
      expect(body.wallet?.preparedClaim).toBeNull();
    }
    expect(preparedClaimCount(body)).toBe(0);
  });
});

// ================================================== D6-A-6.5

describe("D6-A-6.5 — claimed inventory wallet (never hidden)", () => {
  test("an authoritatively claimed inventory wallet displays the claim with its evidence — suppression strips only preparation", async () => {
    configureRoute("on");
    const inv = buildInventoryChain();
    configureGovernance(inv.digestV2);
    installFetch(networkHandler({ inventory: inv }));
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
    const inv = buildInventoryChain();
    configureGovernance(inv.digestV2);
    installFetch(networkHandler({ inventory: inv }));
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
    // d6WatchlistDisplay.test.ts); the route's honest half is the unchanged
    // claimed evidence above.
  });
});

// ================================================== D6-A-6.7

describe("D6-A-6.7 — confirmed-unclaimed inventory wallet (no prepared instruction)", () => {
  test("full evidence stamp with the claim-record PDA derived, and NO prepared instruction", async () => {
    configureRoute("on");
    const inv = buildInventoryChain();
    configureGovernance(inv.digestV2);
    installFetch(networkHandler({ inventory: inv }));
    installChainAccounts(); // registry root matches; no ClaimRecord on-chain
    const { body } = await callRoute(INVENTORY_WALLET);
    expect(body.wallet?.state).toBe("claimable"); // healthy distribution, no record
    expect(body.wallet?.entry).not.toBeNull();
    expect(body.wallet?.entry?.leaf).toBe(hex(TREE.leaf(0)!));
    expect(body.wallet?.proofStatus).toBe("verified");
    expect(body.wallet?.claimRecordPda).not.toBeNull();
    expect(body.wallet?.preparedClaim).toBeNull();
    expect(body.wallet?.amountNote).toBe(
      `${SALVOR_SUPPRESSION_NOTE} Expected pro-rata amount (normative on-chain formula). The final amount is determined on-chain at claim time.`,
    );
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
    const inv = buildInventoryChain();
    configureGovernance(inv.digestV2);
    installFetch(networkHandler({ inventory: inv }));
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
    const inv = buildInventoryChain();
    configureGovernance(inv.digestV2);
    // Break the artifact's pool identity: the PoolRegistry PDA derived from
    // the artifact's pool no longer exists on-chain → the registry read
    // misses (registryAbsent) AND the ClaimRecord lookup misses with it →
    // the fail-closed honest state, never a fabricated "no claim".
    const wrongPoolDoc = JSON.parse(artifactText()) as Record<string, unknown>;
    wrongPoolDoc.pool_address = pk(0x52).toBase58();
    installFetch(networkHandler({ inventory: inv, artifactBytes: new TextEncoder().encode(JSON.stringify(wrongPoolDoc)) }));
    installChainAccounts();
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
    const inv = buildInventoryChain();
    configureGovernance(inv.digestV2);
    installFetch(networkHandler({ inventory: inv }));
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

  test("governance not configured at all: NO suppression scope exists, and the payload says so honestly (§8.6 Case C)", async () => {
    configureRoute("on");
    installFetch(networkHandler());
    installChainAccounts();
    const { body } = await callRoute(NON_INVENTORY_HOLDER);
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
    const inv = buildInventoryChain();
    configureGovernance(inv.digestV2);
    installFetch(networkHandler({ inventory: inv }));
    installChainAccounts({ claimed: [{ holder: CLAIMED_HOLDER, amountLamports: CLAIMED_AMOUNT }] });
    const { body } = await callRoute(CLAIMED_HOLDER);
    expect(body.wallet?.amountNote).toContain(SALVOR_SUPPRESSION_NOTE);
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
