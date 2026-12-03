// D6-5 battery — server-side Salvor suppression loader + decision logic
// (GY-D6-SPEC-002 v1.16-draft §14.1, §7.2/§7.4/§7.5; D6-OD-3/10/14).
//
// REMEDIATION EDITION (review findings 1 + 2): the loader runs the FULL D6-0
// owner-commit §7.2 verification on every load — a matching digest is never
// approval — and derives the suppression scope from the verified
// approved-version HISTORY (current + prior versions, §8.6 Cases A/B), a
// durable auditable source (the owner's repository history), never
// process-local memory.
//
// The GitHub owner-commit source is faked at the fetch boundary (the loader
// performs read-only REST GETs); every fixture hostname is under .invalid
// semantics and no test reaches a real endpoint. The route-level §17.6
// battery lives in d6Acceptance17x6.test.ts; watchlist display rules in
// d6WatchlistDisplay.test.ts.

/// <reference types="bun-types" />
import { describe, test, expect } from "bun:test";
import { PublicKey } from "@solana/web3.js";

import {
  applySalvorSuppressionToView,
  canonicalWalletKey,
  evaluateSuppression,
  loadSuppressionInventory,
  loadSuppressionVerificationConfig,
  SALVOR_SUPPRESSION_NOTE,
  SALVOR_SUPPRESSION_UNRESOLVED_HISTORY_NOTE,
  SALVOR_SUPPRESSION_UNDETERMINABLE_NOTE,
  SALVOR_SUPPRESSION_AMBIGUOUS_NOTE,
  type LastKnownGoodMembership,
  type SuppressionDecision,
  type SuppressionInventoryLoadResult,
} from "../d6/suppression";
import {
  canonicalDigest,
  D6_COMPLETENESS_ATTESTATION_TEXT,
  INVENTORY_SCHEMA_ID,
  parseInventoryDocument,
} from "../d6/inventory";
import { CLAIMS_ACTIONABILITY_GATE_NOTE } from "../claimsSource";
import { PROGRAM_IDS } from "../data";

function pk(byte: number): string {
  const b = new Uint8Array(32);
  b[0] = byte;
  return new PublicKey(b).toBase58();
}

const OWNER_LOGIN = "salvor-owner-fixture";
const SALVOR_V1 = pk(0x71); // approved in v1, removed by rotation in v2
const SALVOR_V2 = pk(0x72); // approved in v2 (rotation addition)
const HOLDER = pk(0x11);
const POOL = pk(0x42);
const MINT = pk(0x44);
const VAULT = PROGRAM_IDS.graveVault;
const AMM = pk(0x43);
const REPO = "GraveYield/graveyield-console";
const ODR_REPO = "GraveYield/salvor-bots";
const INVENTORY_PATH = "config/d6/salvor-inventory.v1.json";
const ODR_PATH = "docs/specs/D6_Owner_Decision_Record.md";

function inventoryDoc(wallets: string[], version = 1): Record<string, unknown> {
  return {
    schema: INVENTORY_SCHEMA_ID,
    version,
    scope: {
      cluster: "devnet",
      pool_address: POOL,
      lp_mint: MINT,
      gravevault_program_id: VAULT,
      expected_amm_program_id: AMM,
    },
    wallets: wallets.map((w) => ({ wallet: w, label: "salvor executor", role: "executor", added_in_version: 1 })),
    attestation: { text: D6_COMPLETENESS_ATTESTATION_TEXT, effective_date: "2026-12-01" },
    approval_reference: "GY-D6-ODR-001 (owner decision record)",
  };
}

function envFor(pinnedDigest: string | null): Record<string, string | null> {
  return {
    GY_D6_APPROVER_ALLOWLIST: OWNER_LOGIN,
    GY_D6_INVENTORY_DIGEST: pinnedDigest,
    GY_D6_INVENTORY_GITHUB_REPO: REPO,
    GY_D6_INVENTORY_PATH: INVENTORY_PATH,
    GY_D6_INVENTORY_DECISION_RECORD_REPO: ODR_REPO,
    GY_D6_INVENTORY_FRESHNESS_DAYS: "30",
    GY_D6_INVENTORY_STALE_POLICY: "warn",
    GY_D6_INVENTORY_SCOPE_CLUSTER: "devnet",
    GY_D6_INVENTORY_SCOPE_POOL_ADDRESS: POOL,
    GY_D6_INVENTORY_SCOPE_LP_MINT: MINT,
    GY_D6_INVENTORY_SCOPE_GRAVEVAULT_PROGRAM_ID: VAULT,
    GY_D6_INVENTORY_SCOPE_EXPECTED_AMM_PROGRAM_ID: AMM,
    GY_D6_INVENTORY_GITHUB_TOKEN: null,
  };
}

/** A self-consistent owner-committed inventory HISTORY (v1 → v2 rotation). */
function buildHistory(
  opts: {
    unsigned?: boolean;
    wrongAuthor?: boolean;
    /** v1's document carries a deployment scope that does NOT match the configured environment (defect 1). */
    v1ScopeMismatch?: boolean;
    /** The decision-record endpoint answers 500 (historical evidence UNAVAILABLE — defect 1). */
    odrUnavailable?: boolean;
    /** The main-ref blob is a genuine 404 while the per-commit blobs exist (defect 3). */
    mainBlobMissing?: boolean;
    /** The main-ref blob endpoint answers 500 (transient source failure — defect 3). */
    mainBlobFailure?: boolean;
    /** The repo does not exist (commits list 404 — defect 3). */
    repoNotFound?: boolean;
    /** A middle commit REMOVED the inventory path (honestly skipped — no version). */
    deletionCommit?: boolean;
  } = {},
) {
  const docV1Scope = {
    cluster: "devnet",
    pool_address: POOL,
    lp_mint: MINT,
    gravevault_program_id: VAULT,
    expected_amm_program_id: AMM,
  };
  const docV1 = inventoryDoc([SALVOR_V1], 1);
  if (opts.v1ScopeMismatch) {
    (docV1 as Record<string, unknown>).scope = { ...docV1Scope, pool_address: pk(0x52) };
  }
  const docV2 = inventoryDoc([SALVOR_V2], 2);
  const digestV1 = canonicalDigest(docV1);
  const digestV2 = canonicalDigest(docV2);
  const odrText = `# Owner Decision Record\napproved inventory version 1 (digest ${digestV1}); approved inventory version 2 (digest ${digestV2}); GY-D6-ODR-001 (owner decision record).`;
  const b64 = (doc: unknown) => Buffer.from(JSON.stringify(doc)).toString("base64");
  const verification = opts.unsigned
    ? { verified: false, reason: "unsigned" }
    : { verified: true, reason: "valid" };
  const author = { login: opts.wrongAuthor ? "some-engineer" : OWNER_LOGIN };
  const commits = [
    {
      sha: "c".repeat(40), // v2 (newest)
      commit: { author: { name: OWNER_LOGIN, email: "o@example", date: "2026-11-30T00:00:00Z" }, message: "inventory v2", verification },
      author,
      committer: author,
    },
    ...(opts.deletionCommit
      ? [
          {
            sha: "d".repeat(40), // intermediate DELETION (no version to verify)
            commit: { author: { name: OWNER_LOGIN, email: "o@example", date: "2026-11-25T00:00:00Z" }, message: "remove inventory (rework)", verification },
            author,
            committer: author,
          },
        ]
      : []),
    {
      sha: "a".repeat(40), // v1 (prior — rotation-removed wallet)
      commit: { author: { name: OWNER_LOGIN, email: "o@example", date: "2026-11-20T00:00:00Z" }, message: "inventory v1", verification },
      author,
      committer: author,
    },
  ];
  const filesFor = (sha: string) =>
    opts.deletionCommit && sha === "d".repeat(40)
      ? [{ filename: INVENTORY_PATH, status: "removed" }]
      : [
          { filename: INVENTORY_PATH, status: "modified" },
          { filename: "config/d6/notes.md", status: "added" },
        ];
  const handler = (call: { url: string; method: string }): Response | null => {
    const u = new URL(call.url);
    const path = u.pathname;
    if (call.method !== "GET") return null;
    // History enumeration (getJsonAllPages — page below cap, no Link header).
    if (path === `/repos/${REPO}/commits` && u.searchParams.get("path") === INVENTORY_PATH) {
      if (opts.repoNotFound) return new Response(null, { status: 404 });
      return Response.json(commits);
    }
    // No associated PRs for any fixture commit (GitHub answers 200 []).
    if (path === `/repos/${REPO}/commits/${"c".repeat(40)}/pulls` || path === `/repos/${REPO}/commits/${"a".repeat(40)}/pulls`) {
      return Response.json([]);
    }
    const detail = path.match(/^\/repos\/([^/]+(?:\/[^/]+)?)\/commits\/([0-9a-f]{40})$/);
    if (detail) {
      const c = commits.find((x) => x.sha === detail[2]);
      if (c === undefined) return null;
      return Response.json({ ...c, files: filesFor(c.sha) });
    }
    const blob = path.match(/^\/repos\/([^/]+(?:\/[^/]+)?)\/contents\/(.+)$/);
    if (blob) {
      const ref = u.searchParams.get("ref");
      if (blob[1] === REPO && decodeURIComponent(blob[2]) === INVENTORY_PATH) {
        if (ref === "main") {
          if (opts.mainBlobMissing) return new Response(null, { status: 404 });
          if (opts.mainBlobFailure) return new Response("source down", { status: 500 });
          return Response.json({ encoding: "base64", content: b64(docV2) });
        }
        if (ref === "c".repeat(40)) return Response.json({ encoding: "base64", content: b64(docV2) });
        if (ref === "a".repeat(40)) return Response.json({ encoding: "base64", content: b64(docV1) });
        return null;
      }
      if (blob[1] === ODR_REPO && decodeURIComponent(blob[2]) === ODR_PATH) {
        if (opts.odrUnavailable) return new Response("source down", { status: 500 });
        return Response.json({ encoding: "base64", content: Buffer.from(odrText).toString("base64") });
      }
    }
    return null;
  };
  return { handler, digestV1, digestV2 };
}

async function loadWith(
  handler: (call: { url: string; method: string }) => Response | null,
  pinnedDigest: string | null,
): Promise<SuppressionInventoryLoadResult> {
  return loadSuppressionInventory(envFor(pinnedDigest) as never, {
    nowMs: Date.parse("2026-12-02T12:00:00Z"),
    fetchImpl: (async (input: RequestInfo | URL) =>
      handler({ url: typeof input === "string" ? input : input.toString(), method: "GET" })) as unknown as typeof fetch,
  });
}

// ---------------------------------------------------------------- parser

describe("D6-5: suppression inventory parser (§7 strict schema, D6-0 semantics)", () => {
  test("a well-formed document parses with its canonical digest", () => {
    const doc = inventoryDoc([SALVOR_V1]);
    const r = parseInventoryDocument(doc);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.digest).toBe(canonicalDigest(doc));
    expect(r.doc.wallets.length).toBe(1);
  });

  test("the attestation is mandatory and must match the fixed text verbatim", () => {
    const missing = parseInventoryDocument({ ...inventoryDoc([SALVOR_V1]), attestation: undefined });
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.code).toBe("attestation-missing");
    const altered = parseInventoryDocument({
      ...inventoryDoc([SALVOR_V1]),
      attestation: { text: `${D6_COMPLETENESS_ATTESTATION_TEXT} (amended)`, effective_date: "2026-12-01" },
    });
    expect(altered.ok).toBe(false);
    if (!altered.ok) expect(altered.code).toBe("attestation-altered");
  });

  test("duplicate 32-byte wallets reject the WHOLE document (base58 canonicalization)", () => {
    const a = new PublicKey(new Uint8Array(32).fill(9)).toBase58();
    const b = new PublicKey(new Uint8Array(32).fill(9)).toBase58();
    const r = parseInventoryDocument(inventoryDoc([a, b]));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("wallet-duplicate");
  });

  test("malformed entries, extra keys, conflated identities, and wrong schema reject whole", () => {
    expect(parseInventoryDocument({ ...inventoryDoc([SALVOR_V1]), schema: "gy.d6-salvor-inventory.v2" }).ok).toBe(false);
    expect(parseInventoryDocument({ ...inventoryDoc([SALVOR_V1]), extra: true }).ok).toBe(false);
    expect(
      parseInventoryDocument({
        ...inventoryDoc([SALVOR_V1]),
        scope: { cluster: "devnet", pool_address: POOL, lp_mint: MINT, gravevault_program_id: VAULT, expected_amm_program_id: VAULT },
      }).ok,
    ).toBe(false);
    expect(parseInventoryDocument(inventoryDoc(["not-a-wallet"])).ok).toBe(false);
    expect(parseInventoryDocument("this is not json {").ok).toBe(false);
  });
});

// ---------------------------------------------------------------- loader

describe("D6-5: suppression loader — full §7.2 approval verification (finding 1)", () => {
  test("approved: owner-verified commit + allowlist + decision record + digest pin — the digest alone was NEVER the approval", async () => {
    const { handler, digestV2 } = buildHistory();
    const r = await loadWith(handler, digestV2);
    expect(r.status).toBe("approved");
    expect(r.reason).toBeNull();
    expect(r.currentVersion).not.toBeNull();
    expect(r.currentVersion!.approverLogin).toBe(OWNER_LOGIN);
    expect(r.currentVersion!.signatureVerified).toBe(true);
    expect(r.currentVersion!.commitSha).toBe("c".repeat(40));
    expect(r.currentVersion!.approvalReference).toBe("GY-D6-ODR-001 (owner decision record)");
    expect(r.configSummary?.allowlistSize).toBe(1);
  });

  test("a matching digest pin with an UNSIGNED owner commit is REJECTED (commit-unsigned) — the digest proves identity, never approval", async () => {
    const { handler, digestV2 } = buildHistory({ unsigned: true });
    const r = await loadWith(handler, digestV2);
    // Review round 2, defect 1: the version is NEVER silently skipped — the
    // load fails closed as history-incomplete, with the failing evidence
    // identified (rejected kind), and NOTHING is reported as verified.
    expect(r.status).toBe("rejected");
    expect(r.reasonCode).toBe("history-incomplete");
    expect(r.currentVersion).toBeNull();
    expect(r.historyComplete).toBe(false);
    expect(r.historyFailure?.kind).toBe("rejected");
    expect(r.historyFailure?.code).toBe("commit-unsigned");
    expect(r.reason).toContain("history incomplete");
    expect(r.members.size).toBe(0); // the unverified history contributes NOTHING
  });

  test("a matching digest pin with a NON-ALLOWLISTED author is REJECTED (approver-not-allowlisted; D6-OD-14)", async () => {
    const { handler, digestV2 } = buildHistory({ wrongAuthor: true });
    const r = await loadWith(handler, digestV2);
    expect(r.status).toBe("rejected");
    expect(r.reasonCode).toBe("history-incomplete");
    expect(r.historyComplete).toBe(false);
    expect(r.historyFailure?.code).toBe("approver-not-allowlisted");
    expect(r.historyFailure?.kind).toBe("rejected");
    expect(r.currentVersion).toBeNull();
  });

  test("a digest-mismatch pin is REJECTED (digest-mismatch) — but the verified HISTORY still supplies the fail-closed scope (Cases A/B)", async () => {
    const { handler } = buildHistory();
    const r = await loadWith(handler, "f".repeat(64));
    expect(r.status).toBe("rejected");
    expect(r.reasonCode).toBe("digest-mismatch");
    expect(r.currentVersion).toBeNull();
    // Review round 2, defects 1+2: the history verified COMPLETELY (the
    // failure is the current version only) and its verified membership is
    // returned DIRECTLY from the durable load — usable without any cache.
    expect(r.historyComplete).toBe(true);
    expect(r.historyFailure).toBeNull();
    expect(r.approvedVersions.length).toBe(2);
    expect(r.members.has(canonicalWalletKey(SALVOR_V1)!)).toBe(true);
  });

  test("an absent allowlist fails closed with the D6-0 code, before any network call (D6-OD-14)", async () => {
    const env = { ...envFor("a".repeat(64)), GY_D6_APPROVER_ALLOWLIST: "" } as never;
    const r = await loadSuppressionInventory(env, { nowMs: 1_800_000_000_000, fetchImpl: fetch });
    expect(r.status).toBe("rejected");
    expect(r.reasonCode).toBe("allowlist-absent");
    expect(r.reason).toContain("D6-OD-14");
  });

  test("a missing digest pin fails closed — engineering never invents the pin", async () => {
    const env = { ...envFor(null), GY_D6_INVENTORY_DIGEST: null } as never;
    const r = await loadSuppressionInventory(env, { nowMs: 1_800_000_000_000, fetchImpl: fetch });
    expect(r.status).toBe("rejected");
    expect(r.reasonCode).toBe("allowlist-absent");
    expect(r.reason).toContain("cannot be invented");
  });

  test("no governance configured at all → missing (§8.6 Case C): no scope, nothing claimed", async () => {
    const env = {
      ...envFor(null),
      GY_D6_APPROVER_ALLOWLIST: null,
      GY_D6_INVENTORY_DIGEST: null,
    } as never;
    const r = await loadSuppressionInventory(env, { nowMs: 1_800_000_000_000, fetchImpl: fetch });
    expect(r.status).toBe("missing");
    expect(r.reason).toContain("Case C");
    expect(r.members.size).toBe(0);
    expect(r.configSummary).toBeNull();
  });

  test("a dead verification source is unverifiable (verification-unavailable) — completeness cannot be established", async () => {
    const r = await loadWith(() => null, "a".repeat(64));
    expect(r.status).toBe("unverifiable");
    expect(r.reasonCode).toBe("verification-unavailable");
  });
});

// --------------------------------------------------- prior-version history

describe("D6-5: approved-version history (§8.6 Cases A/B — finding 2)", () => {
  test("rotation: the v1 wallet removed in v2 REMAINS in suppression scope (durable verified history)", async () => {
    const { handler, digestV2 } = buildHistory();
    const r = await loadWith(handler, digestV2);
    expect(r.status).toBe("approved");
    // Union membership: the current version's wallet…
    expect(r.members.has(canonicalWalletKey(SALVOR_V2)!)).toBe(true);
    // …AND the prior version's rotation-removed wallet (§8.6 rows 9/10; Cases A/B).
    expect(r.members.has(canonicalWalletKey(SALVOR_V1)!)).toBe(true);
    expect(r.approvedVersions.map((v) => v.version)).toContain(1);
    expect(r.approvedVersions.map((v) => v.version)).toContain(2);
    // Row-9 semantics: each version keeps the inventory_id it was verified under.
    const v1 = r.approvedVersions.find((v) => v.version === 1)!;
    expect(v1.commitSha).toBe("a".repeat(40));
    const v2 = r.approvedVersions.find((v) => v.version === 2)!;
    expect(v2.commitSha).toBe("c".repeat(40));
  });

  test("a non-inventory wallet is never granted membership by any version (Case C)", async () => {
    const { handler, digestV2 } = buildHistory();
    const r = await loadWith(handler, digestV2);
    expect(r.members.has(canonicalWalletKey(HOLDER)!)).toBe(false);
  });
});

// -------------------------------------------------------------- decision

const lkgFrom = (r: SuppressionInventoryLoadResult): LastKnownGoodMembership => ({
  members: r.members,
  checkedAtUnixMs: r.checkedAtUnixMs,
  source: "verified-history",
});
void lkgFrom;

describe("D6-5: suppression decision (§14.1 items 2–5, D6-OD-10, Cases A/B/C)", () => {
  test("approved load: any approved-version member (current OR prior) is suppressed with the exact §14.1 note", async () => {
    const { handler, digestV2 } = buildHistory();
    const r = await loadWith(handler, digestV2);
    const decision = evaluateSuppression(canonicalWalletKey(SALVOR_V1), r, null);
    expect(decision.suppressed).toBe(true);
    expect(decision.reasonCode).toBe("inventory-controlled");
    expect(decision.note).toBe(SALVOR_SUPPRESSION_NOTE);
    expect(decision.basis).toBe("approved-history");
    expect(SALVOR_SUPPRESSION_NOTE).toContain("Console-side control, not on-chain enforcement");
    const v2Decision = evaluateSuppression(canonicalWalletKey(SALVOR_V2), r, null);
    expect(v2Decision.suppressed).toBe(true);
  });

  test("approved load: non-inventory wallets are NOT suppressed (behavior unchanged, §14.1 item 5)", () => {
    const approved: SuppressionInventoryLoadResult = {
      status: "approved",
      reason: null,
      reasonCode: null,
      approvedVersions: [],
      currentVersion: null,
      members: new Set([canonicalWalletKey(SALVOR_V1)!]),
      stale: null,
      historyComplete: true,
      historyFailure: null,
      configSummary: null,
      checkedAtUnixMs: 1,
    };
    for (const w of [HOLDER, pk(0xab), pk(0x00)]) {
      const d = evaluateSuppression(canonicalWalletKey(w), approved, null);
      expect(d.suppressed).toBe(false);
      expect(d.reasonCode).toBeNull();
      expect(d.ambiguousWithhold).toBe(false);
    }
  });

  test("undeterminable load + known-good: last-known-good match suppressed with the D6-OD-10 note; unmatched unchanged", () => {
    const undeterminable: SuppressionInventoryLoadResult = {
      status: "unverifiable",
      reason: "verification source unavailable",
      reasonCode: "verification-unavailable",
      approvedVersions: [],
      currentVersion: null,
      members: new Set(),
      stale: null,
      historyComplete: true,
      historyFailure: null,
      configSummary: null,
      checkedAtUnixMs: 2,
    };
    const lkg: LastKnownGoodMembership = {
      members: new Set([canonicalWalletKey(SALVOR_V1)!]),
      checkedAtUnixMs: 1,
      source: "verified-history",
    };
    const matched = evaluateSuppression(canonicalWalletKey(SALVOR_V1), undeterminable, lkg);
    expect(matched.suppressed).toBe(true);
    expect(matched.reasonCode).toBe("inventory-undeterminable-lkg-match");
    expect(matched.note).toBe(SALVOR_SUPPRESSION_UNDETERMINABLE_NOTE);
    expect(matched.basis).toBe("last-known-good");
    expect(SALVOR_SUPPRESSION_UNDETERMINABLE_NOTE).toContain("fail closed");
    const unmatched = evaluateSuppression(canonicalWalletKey(HOLDER), undeterminable, lkg);
    expect(unmatched.suppressed).toBe(false);
    expect(unmatched.ambiguousWithhold).toBe(false);
  });

  test("undeterminable load with NO known-good: every wallet is ambiguous — the gated source withholds preparation (§14.1 item 4)", () => {
    const undeterminable: SuppressionInventoryLoadResult = {
      status: "rejected",
      reason: "approver-not-allowlisted: …",
      reasonCode: "approver-not-allowlisted",
      approvedVersions: [],
      currentVersion: null,
      members: new Set(),
      stale: null,
      historyComplete: true,
      historyFailure: null,
      configSummary: null,
      checkedAtUnixMs: 3,
    };
    for (const w of [HOLDER, SALVOR_V1]) {
      const d = evaluateSuppression(canonicalWalletKey(w), undeterminable, null);
      expect(d.suppressed).toBe(false); // no verified membership basis
      expect(d.ambiguousWithhold).toBe(true);
      expect(d.reasonCode).toBe("inventory-unverifiable-no-known-good");
      expect(d.note).toBe(SALVOR_SUPPRESSION_AMBIGUOUS_NOTE);
      expect(SALVOR_SUPPRESSION_AMBIGUOUS_NOTE).toContain("Console-side control, not on-chain enforcement");
    }
  });

  test("missing governance: Case C — nobody suppressed, nothing claimed", () => {
    const missing: SuppressionInventoryLoadResult = {
      status: "missing",
      reason: "governance not configured",
      reasonCode: null,
      approvedVersions: [],
      currentVersion: null,
      members: new Set(),
      stale: null,
      historyComplete: null,
      historyFailure: null,
      configSummary: null,
      checkedAtUnixMs: 4,
    };
    const d = evaluateSuppression(canonicalWalletKey(SALVOR_V1), missing, {
      members: new Set([canonicalWalletKey(SALVOR_V1)!]),
      checkedAtUnixMs: 1,
      source: "process-cache",
    });
    expect(d.suppressed).toBe(false);
    expect(d.ambiguousWithhold).toBe(false);
    expect(d.reasonCode).toBeNull();
  });

  test("an undecodable wallet key is never suppressed", () => {
    expect(canonicalWalletKey("not-a-wallet")).toBeNull();
    const approved: SuppressionInventoryLoadResult = {
      status: "approved",
      reason: null,
      reasonCode: null,
      approvedVersions: [],
      currentVersion: null,
      members: new Set([canonicalWalletKey(SALVOR_V1)!]),
      stale: null,
      historyComplete: true,
      historyFailure: null,
      configSummary: null,
      checkedAtUnixMs: 5,
    };
    expect(evaluateSuppression(null, approved, null).suppressed).toBe(false);
  });
});

// ------------------------------------------------------- view strip

describe("D6-5: applySalvorSuppressionToView (§14.1 item 2 — composes with the gate strip)", () => {
  const baseView: import("../claimsContract").WalletClaimView = {
    wallet: SALVOR_V1,
    poolAddress: POOL,
    claimRecordPda: null,
    state: "claimable",
    reason: null,
    entry: { lpBalanceAtSnapshot: "1000", leaf: "aa", proof: [] },
    proofStatus: "verified",
    claimRecord: null,
    claimableLamports: "42",
    claimedLamports: null,
    remainingLamports: null,
    preparedClaim: { programId: VAULT, data: "00", keys: [{ pubkey: SALVOR_V1, isSigner: true, isWritable: false }] } as import("../claimsContract").PreparedClaimInstruction,
    amountNote: "note",
  };

  const suppressedDecision: SuppressionDecision = {
    suppressed: true,
    reasonCode: "inventory-controlled",
    note: SALVOR_SUPPRESSION_NOTE,
    basis: "approved-history",
    ambiguousWithhold: false,
  };
  const ambiguousDecision: SuppressionDecision = {
    suppressed: false,
    reasonCode: "inventory-unverifiable-no-known-good",
    note: SALVOR_SUPPRESSION_AMBIGUOUS_NOTE,
    basis: null,
    ambiguousWithhold: true,
  };

  test("suppression strips ONLY preparedClaim + amountNote — grounding and evidence untouched", () => {
    const out = applySalvorSuppressionToView(baseView, suppressedDecision, null);
    expect(out.preparedClaim).toBeNull();
    // The suppression note rides FIRST; the view's prior honest amount note
    // is preserved after it (nothing the operator relied on disappears).
    expect(out.amountNote).toBe(`${SALVOR_SUPPRESSION_NOTE} note`);
    expect(out.state).toBe("claimable");
    expect(out.entry).toEqual(baseView.entry);
    expect(out.proofStatus).toBe("verified");
    expect(out.claimableLamports).toBe("42");
    expect(baseView.preparedClaim).not.toBeNull(); // input never mutated
  });

  test("a claimed inventory wallet keeps its claim evidence (never hidden) — only preparation is stripped", () => {
    const claimed: import("../claimsContract").WalletClaimView = {
      ...baseView,
      state: "claimed",
      preparedClaim: null,
      amountNote: null,
      claimRecord: { pda: "p", amountLamports: "5", lpBalanceAtSnapshot: "1000", claimedAtSlot: "1", claimedAtTs: 2 },
    };
    const out = applySalvorSuppressionToView(claimed, suppressedDecision, null);
    expect(out.state).toBe("claimed");
    expect(out.claimRecord).toEqual(claimed.claimRecord);
    expect(out.preparedClaim).toBeNull();
  });

  test("composition: when the gate also stripped, BOTH honest notes ride (suppression first)", () => {
    const gated: import("../claimsContract").WalletClaimView = { ...baseView, preparedClaim: null, amountNote: CLAIMS_ACTIONABILITY_GATE_NOTE };
    const out = applySalvorSuppressionToView(gated, suppressedDecision, CLAIMS_ACTIONABILITY_GATE_NOTE);
    expect(out.preparedClaim).toBeNull();
    expect(out.amountNote).toBe(`${SALVOR_SUPPRESSION_NOTE} ${CLAIMS_ACTIONABILITY_GATE_NOTE}`);
  });

  test("ambiguous withhold strips ONLY a view that actually carries a prepared instruction (gated source)", () => {
    const withInstruction = applySalvorSuppressionToView(baseView, ambiguousDecision, null);
    expect(withInstruction.preparedClaim).toBeNull();
    expect(withInstruction.amountNote).toBe(`${SALVOR_SUPPRESSION_AMBIGUOUS_NOTE} note`);
    // A view with NO instruction (gate off / non-claimable) is untouched.
    const bare: import("../claimsContract").WalletClaimView = { ...baseView, preparedClaim: null, amountNote: null };
    expect(applySalvorSuppressionToView(bare, ambiguousDecision, null)).toBe(bare);
  });

  test("non-suppressed, non-ambiguous decision returns the view unchanged", () => {
    const decision: SuppressionDecision = { suppressed: false, reasonCode: null, note: null, basis: null, ambiguousWithhold: false };
    expect(applySalvorSuppressionToView(baseView, decision, null)).toBe(baseView);
  });

  test("D6-A-6.10 copy contract: suppression NEVER claims on-chain prevention", () => {
    for (const note of [SALVOR_SUPPRESSION_NOTE, SALVOR_SUPPRESSION_UNDETERMINABLE_NOTE, SALVOR_SUPPRESSION_AMBIGUOUS_NOTE]) {
      expect(note).toContain("Console-side control, not on-chain enforcement");
      expect(note.toLowerCase()).not.toMatch(/prevent|block|cannot claim on-chain|stopped on-chain/);
    }
  });
});

// -------------------------------------- review round 2: defects 1 + 2 + 3

describe("D6-5 round 2: historical verification fail-closed (defect 1)", () => {
  test("a historical version with a MISMATCHED deployment scope is rejected — never silently skipped (scope validation, §10.4)", async () => {
    const { handler } = buildHistory({ v1ScopeMismatch: true });
    const r = await loadWith(handler, "f".repeat(64)); // pin irrelevant: history fails first
    expect(r.status).toBe("rejected");
    expect(r.reasonCode).toBe("history-incomplete");
    expect(r.historyComplete).toBe(false);
    expect(r.historyFailure?.kind).toBe("rejected");
    expect(r.historyFailure?.code).toBe("identity-mismatch");
    expect(r.historyFailure?.message).toContain("scope");
    expect(r.historyFailure?.message).toContain("pool_address");
    // The verified PREFIX (v2, newer than the failure) is returned; the
    // rejected v1 contributes NOTHING.
    expect(r.approvedVersions.map((v) => v.version)).toEqual([2]);
    expect(r.members.has(canonicalWalletKey(SALVOR_V2)!)).toBe(true);
    expect(r.members.has(canonicalWalletKey(SALVOR_V1)!)).toBe(false);
    // Defect 2: the verified prefix is used DIRECTLY for suppression — even
    // with NO last-known-good cache (cold instance).
    const d = evaluateSuppression(canonicalWalletKey(SALVOR_V2), r, null);
    expect(d.suppressed).toBe(true);
    expect(d.reasonCode).toBe("inventory-controlled");
    expect(d.basis).toBe("approved-history");
    // Round 3 (blocking finding): the history is INCOMPLETE — versions older
    // than the failing one were never examined, so NO unmatched wallet is
    // established as a non-member. The v1 wallet (rejected evidence) gets no
    // verified membership AND is unresolved…
    const d1 = evaluateSuppression(canonicalWalletKey(SALVOR_V1), r, null);
    expect(d1.suppressed).toBe(false);
    expect(d1.ambiguousWithhold).toBe(true);
    expect(d1.reasonCode).toBe("inventory-history-incomplete-unresolved");
    expect(d1.note).toBe(SALVOR_SUPPRESSION_UNRESOLVED_HISTORY_NOTE);
    // …and so is the never-inventory wallet (Case C does NOT apply — its
    // non-membership is not established by an incomplete history).
    const dh = evaluateSuppression(canonicalWalletKey(HOLDER), r, null);
    expect(dh.suppressed).toBe(false);
    expect(dh.ambiguousWithhold).toBe(true);
    expect(dh.reasonCode).toBe("inventory-history-incomplete-unresolved");
  });

  test("round 3: incomplete history + CACHED last-known-good — unmatched wallets are still unresolved; LKG matches stay suppressed", async () => {
    const { handler } = buildHistory({ v1ScopeMismatch: true });
    const r = await loadWith(handler, "f".repeat(64));
    // A prior complete verified load cached SALVOR_V1's membership (the
    // disclosed last-known-good fallback, D6-OD-10):
    const lkg = {
      inventoryId: "lkg".padEnd(64, "0"),
      verifiedAtUnixMs: 1,
      checkedAtUnixMs: 1,
      source: "verified-history" as const,
      members: new Set([canonicalWalletKey(SALVOR_V1)!]),
    };
    // LKG match → suppressed (D6-OD-10):
    const dl = evaluateSuppression(canonicalWalletKey(SALVOR_V1), r, lkg);
    expect(dl.suppressed).toBe(true);
    expect(dl.reasonCode).toBe("inventory-undeterminable-lkg-match");
    expect(dl.basis).toBe("last-known-good");
    // Unmatched wallet → STILL unresolved despite the cache (the incomplete
    // history cannot establish non-membership):
    const dh = evaluateSuppression(canonicalWalletKey(HOLDER), r, lkg);
    expect(dh.suppressed).toBe(false);
    expect(dh.ambiguousWithhold).toBe(true);
    expect(dh.reasonCode).toBe("inventory-history-incomplete-unresolved");
  });

  test("round 3: complete verified history + current rejection — unmatched wallets are established non-members (ordinary behavior preserved)", async () => {
    const { handler } = buildHistory();
    const r = await loadWith(handler, "f".repeat(64)); // digest-mismatch, history COMPLETE
    expect(r.historyComplete).toBe(true);
    const dh = evaluateSuppression(canonicalWalletKey(HOLDER), r, null);
    expect(dh.suppressed).toBe(false);
    expect(dh.ambiguousWithhold).toBe(false); // Case C: non-membership established
    expect(dh.reasonCode).toBeNull();
  });

  test("HISTORICAL approval evidence that cannot be retrieved fails closed as verification-unavailable (distinct from rejected)", async () => {
    const { handler } = buildHistory({ odrUnavailable: true });
    const r = await loadWith(handler, "f".repeat(64));
    expect(r.status).toBe("unverifiable");
    expect(r.reasonCode).toBe("verification-unavailable");
    expect(r.historyComplete).toBeNull();
    expect(r.historyFailure).toBeNull();
    expect(r.members.size).toBe(0);
  });

  test("an intermediate DELETION commit is honestly skipped — no version to verify, history stays complete", async () => {
    const { handler, digestV2 } = buildHistory({ deletionCommit: true });
    const r = await loadWith(handler, digestV2);
    expect(r.status).toBe("approved");
    expect(r.historyComplete).toBe(true);
    expect(r.historyFailure).toBeNull();
    expect(r.approvedVersions.map((v) => v.version)).toEqual([2, 1]);
    expect(r.members.has(canonicalWalletKey(SALVOR_V1)!)).toBe(true);
    expect(r.members.has(canonicalWalletKey(SALVOR_V2)!)).toBe(true);
  });
});

describe("D6-5 round 2: verified historical membership survives current failures (defect 2)", () => {
  test("current approval REJECTED (digest mismatch) + cold instance: the verified rotation wallet is suppressed DIRECTLY from history — no cache involved", async () => {
    const { handler } = buildHistory();
    const r = await loadWith(handler, "f".repeat(64)); // current pin mismatch
    expect(r.status).toBe("rejected");
    expect(r.reasonCode).toBe("digest-mismatch");
    expect(r.historyComplete).toBe(true);
    // Defect 2 — suppression does NOT depend on the process-local cache:
    const d = evaluateSuppression(canonicalWalletKey(SALVOR_V1), r, null);
    expect(d.suppressed).toBe(true);
    expect(d.reasonCode).toBe("inventory-controlled");
    expect(d.basis).toBe("approved-history");
    expect(d.note).toBe(SALVOR_SUPPRESSION_NOTE);
    // The current version's rotation addition (v2) is ALSO verified history:
    const d2 = evaluateSuppression(canonicalWalletKey(SALVOR_V2), r, null);
    expect(d2.suppressed).toBe(true);
    // Non-inventory wallets keep ordinary behavior (D6-OD-10 scoping):
    const dh = evaluateSuppression(canonicalWalletKey(HOLDER), r, null);
    expect(dh.suppressed).toBe(false);
    expect(dh.ambiguousWithhold).toBe(false);
  });

  test("current approval UNAVAILABLE (source failure) + verified history: governed wallets stay suppressed, unmatched wallets unchanged", async () => {
    const { handler } = buildHistory({ mainBlobFailure: true });
    const r = await loadWith(handler, "f".repeat(64));
    expect(r.status).toBe("unverifiable");
    expect(r.reasonCode).toBe("verification-unavailable");
    expect(r.historyComplete).toBe(true);
    expect(r.members.has(canonicalWalletKey(SALVOR_V1)!)).toBe(true);
    const d = evaluateSuppression(canonicalWalletKey(SALVOR_V1), r, null);
    expect(d.suppressed).toBe(true);
    expect(d.reasonCode).toBe("inventory-controlled");
    expect(d.basis).toBe("approved-history");
    const dh = evaluateSuppression(canonicalWalletKey(HOLDER), r, null);
    expect(dh.suppressed).toBe(false);
    expect(dh.ambiguousWithhold).toBe(false);
  });

  test("verifiable evidence for a wallet's membership is impossible AND no cache exists → ambiguity withheld (§14.1 item 4) — unchanged", () => {
    // Covered by the existing no-known-good test above; asserted here for the
    // round-2 contract: no verified membership of ANY kind ⇒ ambiguousWithhold.
    const undeterminable: SuppressionInventoryLoadResult = {
      status: "unverifiable",
      reason: "source down",
      reasonCode: "verification-unavailable",
      approvedVersions: [],
      currentVersion: null,
      members: new Set(),
      stale: null,
      historyComplete: null,
      historyFailure: null,
      configSummary: null,
      checkedAtUnixMs: 9,
    };
    const d = evaluateSuppression(canonicalWalletKey(HOLDER), undeterminable, null);
    expect(d.ambiguousWithhold).toBe(true);
    expect(d.reasonCode).toBe("inventory-unverifiable-no-known-good");
  });
});

describe("D6-5 round 2: source-failure handling inside the loading boundary (defect 3)", () => {
  test("a GENUINE missing blob on main (healthy source) is a rejection (inventory-absent) — not an exception, not 'unavailable'", async () => {
    const { handler } = buildHistory({ mainBlobMissing: true });
    const r = await loadWith(handler, "f".repeat(64));
    expect(r.status).toBe("rejected");
    expect(r.reasonCode).toBe("inventory-absent");
    expect(r.historyComplete).toBe(true); // per-commit blobs verified fine
    expect(r.members.size).toBe(2);
  });

  test("a TRANSIENT read failure on the current blob maps to unverifiable with the verified history preserved — never an escaped exception", async () => {
    const { handler } = buildHistory({ mainBlobFailure: true });
    const r = await loadWith(handler, "f".repeat(64));
    expect(r.status).toBe("unverifiable");
    expect(r.reasonCode).toBe("verification-unavailable");
    expect(r.historyComplete).toBe(true);
    expect(r.members.has(canonicalWalletKey(SALVOR_V1)!)).toBe(true);
  });

  test("a nonexistent repository is verification-unavailable (source problem), distinct from a missing file", async () => {
    const { handler } = buildHistory({ repoNotFound: true });
    const r = await loadWith(handler, "f".repeat(64));
    expect(r.status).toBe("unverifiable");
    expect(r.reasonCode).toBe("verification-unavailable");
    expect(r.members.size).toBe(0);
  });
});

// ------------------------------------------------------------ config

describe("D6-5: verification config (owner supply, D6-OD-1 location defaults)", () => {
  test("governance configured → config with D6-OD-1/OD-3 defaults and split allowlist", () => {
    const cfg = loadSuppressionVerificationConfig(envFor("a".repeat(64)) as never);
    expect(cfg).not.toBeNull();
    expect(cfg!.inventoryGithubRepo).toBe(REPO);
    expect(cfg!.inventoryPath).toBe(INVENTORY_PATH);
    expect(cfg!.inventoryFreshnessDays).toBe(30);
    expect(cfg!.stalePolicy).toBe("warn");
    expect(cfg!.approverAllowlist).toEqual([OWNER_LOGIN]);
    expect(cfg!.scope.poolAddress).toBe(POOL);
  });

  test("nothing configured → null (Case C posture)", () => {
    expect(
      loadSuppressionVerificationConfig({ ...envFor(null), GY_D6_APPROVER_ALLOWLIST: null, GY_D6_INVENTORY_DIGEST: null } as never),
    ).toBeNull();
  });
});
