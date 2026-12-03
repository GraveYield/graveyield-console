// D6-5 — server-side Salvor suppression loader + decision (GY-D6-SPEC-002
// v1.16-draft §14.1, §7.2/§7.4/§7.5, §8.6 Cases A/B/C; D6-OD-3/10/14).
//
// UI-only hiding is insufficient: the CLAIMS ROUTE enforces suppression
// server-side. This module answers one question per queried wallet: is THIS
// wallet a governed Salvor watchlist wallet (current or any PRIOR approved
// inventory version), and must its prepared claim instruction be stripped?
//
// APPROVAL BOUNDARY (§7.2 — the finding-1 remediation):
//   A matching pinned digest is NEVER treated as proof of owner approval.
//   Approval is verified on EVERY load by the authoritative D6-0 owner-commit
//   verification mechanism (ownerCommit.ts — a verbatim-semantics port, not a
//   weaker parallel path): strict schema, verbatim completeness attestation,
//   §10.4 scope binding, the introducing commit on main, config/d6/-only
//   paths, cryptographically verified commit by a D6-OD-14 allowlisted OWNER
//   account (or an exact-commit-bound allowlisted owner review), a resolvable
//   approval_reference naming the version, the digest pin, and the D6-OD-3
//   freshness budget. ANY failing step ⇒ approval not verifiable ⇒ fail
//   closed (§7.5). Engineering identities hold NO approver authority and
//   D6-OD-14 is not amended by this module.
//
// PRIOR-VERSION MEMBERSHIP (§8.6 Cases A/B — the finding-2 remediation):
//   The verified APPROVED-VERSION HISTORY (every commit on main touching the
//   inventory path whose blob passed the same §7.2 verification) contributes
//   its membership to a UNION with the current version. Rotation NEVER
//   silently drops historical membership (§8.6 rows 9–10: history is
//   immutable; §14.1 F23 scope note: suppression covers "current or any
//   prior approved version"). This union is read from the owner's
//   repository history — a DURABLE, AUDITABLE source — never from
//   process-local memory; the in-process copy of the last verified union is
//   a disclosed FALLBACK cache only, never presented as durable history.
//
// FAIL-CLOSED DECISION (D6-OD-10):
//   - verified membership match ⇒ suppressed (basis `approved-history`),
//     reason `inventory-controlled`, effective regardless of the
//     actionability gate.
//   - current verification undeterminable ⇒ suppression persists for
//     wallets matched by the last-known-good verified membership, with the
//     reason surfaced; unmatched wallets keep ordinary behavior (§14.1
//     item 5).
//   - undeterminable with NO verified known-good membership at all ⇒ EVERY
//     wallet is ambiguous: preparation is withheld on the gated
//     stable-pointer source (the only source permitted to carry a prepared
//     instruction) — a prepared instruction is never served for an
//     ambiguous wallet (§14.1 item 4).
//   - no governance configured at all ⇒ no suppression scope exists (§8.6
//     Case C): behavior unchanged, nothing claimed.
//
// READ-ONLY by construction: read-only GitHub REST GETs (no RPC, no chain
// access, no signers, no instruction builders, no writes).

import { PublicKey } from "@solana/web3.js";

import {
  createGitHubOwnerCommitSource,
  verifyApprovedVersionHistory,
  verifyInventoryApproval,
  type D6ApprovedVersionHistory,
  type D6InventoryVerificationConfig,
  type D6InventoryVersionRecord,
  type InventoryRejectionCode,
} from "./ownerCommit";

// Parser surface re-exported for the route/tests (the contract now lives in
// inventory.ts, mirroring the D6-0 module layout).
export {
  canonicalDigest,
  canonicalJsonBytes,
  D6_COMPLETENESS_ATTESTATION_TEXT,
  INVENTORY_SCHEMA_ID,
  parseInventoryDocument,
} from "./inventory";
export type { D6InventoryParseResult } from "./inventory";

/**
 * The exact §14.1 suppression note. It rides on every suppressed wallet view
 * — do not reword it: the spec quotes it, and the D6-A-6.3 acceptance test
 * asserts it verbatim.
 */
export const SALVOR_SUPPRESSION_NOTE =
  "wallet is a governed Salvor watchlist wallet; claim preparation is disabled by P2 monitoring policy. This is a Console-side control, not on-chain enforcement.";

/**
 * The §14.1 item 4 fail-closed note — shown when inventory status is
 * undeterminable and the wallet is suppressed via the last known-good
 * verified membership (D6-OD-10). Machine reason:
 * `inventory-undeterminable-lkg-match`.
 */
export const SALVOR_SUPPRESSION_UNDETERMINABLE_NOTE =
  "inventory status could not be determined; claim preparation is suppressed for wallets matched by the last known-good approved inventory (fail closed, D6-OD-10). This is a Console-side control, not on-chain enforcement.";

/**
 * The §14.1 item 4 ambiguity note — shown when inventory approval cannot be
 * verified AND no owner-approved inventory version has ever been verified in
 * this deployment, so EVERY wallet's membership is undeterminable. A
 * prepared instruction is never served for an ambiguous wallet (§14.1 item
 * 4); the withhold applies to the gated stable-pointer source (the only
 * source permitted to carry a prepared instruction, §14.5). Machine reason:
 * `inventory-unverifiable-no-known-good`.
 */
export const SALVOR_SUPPRESSION_AMBIGUOUS_NOTE =
  "inventory approval could not be verified and no owner-approved inventory version is verifiable in this deployment; claim preparation is withheld for ambiguous wallets served through the gated stable-pointer source until an owner-approved inventory is verifiable (fail closed, §7.5/§14.1 item 4). This is a Console-side control, not on-chain enforcement.";

/**
 * §14.1 item 4 (review round 3): the verified history is INCOMPLETE — a
 * historical version's approval evidence failed verification, so versions
 * older than the failure point were never examined. For a wallet NOT in the
 * verified prefix (and not covered by the last-known-good fallback), membership
 * is UNRESOLVED: an incomplete history cannot establish that the wallet was
 * never included in an older approved inventory (§8.6 Case C applies only to
 * wallets established as never included via a COMPLETE verified history). A
 * prepared instruction is never served for such a wallet on the gated
 * stable-pointer source (§14.5). Machine reason:
 * `inventory-history-incomplete-unresolved`.
 */
export const SALVOR_SUPPRESSION_UNRESOLVED_HISTORY_NOTE =
  "the owner-approved inventory history is incomplete (a historical version's approval evidence failed verification), so this wallet's inventory membership is unresolved; claim preparation is withheld for wallets whose membership is unresolved, served through the gated stable-pointer source, until a complete owner-approved inventory history is verifiable (fail closed, §7.5/§14.1 item 4). This is a Console-side control, not on-chain enforcement.";
/** Machine-readable suppression reason codes (§8.5 vocabulary discipline). */
export type SalvorSuppressionReasonCode =
  | "inventory-controlled"
  | "inventory-undeterminable-lkg-match"
  | "inventory-unverifiable-no-known-good"
  | "inventory-history-incomplete-unresolved"
  | null;

// ---------------------------------------------------------------------------
// Configuration (owner/operator supply — never invented)
// ---------------------------------------------------------------------------

export interface SuppressionLoadEnv {
  /** D6-OD-14 allowlist: owner GitHub accounts, comma-separated. */
  GY_D6_APPROVER_ALLOWLIST: string | null;
  /** Owner-pinned digest (SHA-256 hex) of the approved canonical bytes. */
  GY_D6_INVENTORY_DIGEST: string | null;
  /** Repo carrying the owner's verified inventory commits (D6-OD-1). */
  GY_D6_INVENTORY_GITHUB_REPO: string | null;
  /** Inventory path in that repo (D6-OD-1 approved location default). */
  GY_D6_INVENTORY_PATH: string | null;
  /** Repo holding the owner decision record (default: salvor-bots). */
  GY_D6_INVENTORY_DECISION_RECORD_REPO: string | null;
  /** D6-OD-3 freshness budget in days (default 30). */
  GY_D6_INVENTORY_FRESHNESS_DAYS: string | null;
  /** D6-OD-3 stale policy: warn (default) | halt. */
  GY_D6_INVENTORY_STALE_POLICY: string | null;
  /** §7.3/§10.4 scope binding (mandatory fields + optional AMM pin). */
  GY_D6_INVENTORY_SCOPE_CLUSTER: string | null;
  GY_D6_INVENTORY_SCOPE_POOL_ADDRESS: string | null;
  GY_D6_INVENTORY_SCOPE_LP_MINT: string | null;
  GY_D6_INVENTORY_SCOPE_GRAVEVAULT_PROGRAM_ID: string | null;
  GY_D6_INVENTORY_SCOPE_EXPECTED_AMM_PROGRAM_ID: string | null;
  /** OPTIONAL GitHub token (rate-limit headroom; server-side only). */
  GY_D6_INVENTORY_GITHUB_TOKEN: string | null;
}

/** D6-OD-1 approved location constants — coordinates, never owner data. */
export const D6_INVENTORY_DEFAULT_REPO = "GraveYield/graveyield-console";
export const D6_INVENTORY_DEFAULT_PATH = "config/d6/salvor-inventory.v1.json";
export const D6_INVENTORY_DEFAULT_DECISION_RECORD_REPO = "GraveYield/salvor-bots";

/** D6-OD-3 approved defaults. */
export const D6_INVENTORY_DEFAULT_FRESHNESS_DAYS = 30;
export const D6_INVENTORY_DEFAULT_STALE_POLICY = "warn" as const;

/**
 * Is D6 suppression governance configured AT ALL? Only the two owner-supply
 * credentials count: the D6-OD-14 allowlist and the digest pin. Coordinates
 * have safe project defaults (D6-OD-1); scope envs are verified inputs. When
 * NOTHING is configured the route is in the §8.6 Case C posture: no
 * suppression scope exists and no verification calls are made.
 */
export function isSuppressionGovernanceConfigured(env: SuppressionLoadEnv): boolean {
  return (
    (env.GY_D6_APPROVER_ALLOWLIST !== null && env.GY_D6_APPROVER_ALLOWLIST.trim() !== "") ||
    (env.GY_D6_INVENTORY_DIGEST !== null && env.GY_D6_INVENTORY_DIGEST.trim() !== "")
  );
}

/**
 * Build the §7.2 verification config from the environment. Returns null when
 * governance is not configured (Case C). Throws nothing: incomplete configs
 * are surfaced by the verification procedure itself as specific D6-0
 * rejection codes (e.g. `allowlist-absent`).
 */
export function loadSuppressionVerificationConfig(env: SuppressionLoadEnv): D6InventoryVerificationConfig | null {
  if (!isSuppressionGovernanceConfigured(env)) return null;
  const allowlist = (env.GY_D6_APPROVER_ALLOWLIST ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s !== "");
  const staleRaw = (env.GY_D6_INVENTORY_STALE_POLICY ?? D6_INVENTORY_DEFAULT_STALE_POLICY).trim().toLowerCase();
  const freshnessRaw = Number.parseInt(env.GY_D6_INVENTORY_FRESHNESS_DAYS ?? "", 10);
  return {
    approverAllowlist: allowlist,
    inventoryDigest: env.GY_D6_INVENTORY_DIGEST?.trim().toLowerCase() || null,
    inventoryGithubRepo: env.GY_D6_INVENTORY_GITHUB_REPO?.trim() || D6_INVENTORY_DEFAULT_REPO,
    inventoryPath: env.GY_D6_INVENTORY_PATH?.trim() || D6_INVENTORY_DEFAULT_PATH,
    inventoryFreshnessDays:
      Number.isInteger(freshnessRaw) && freshnessRaw > 0 ? freshnessRaw : D6_INVENTORY_DEFAULT_FRESHNESS_DAYS,
    stalePolicy: staleRaw === "halt" ? "halt" : "warn",
    scope: {
      cluster: env.GY_D6_INVENTORY_SCOPE_CLUSTER?.trim() || "",
      poolAddress: env.GY_D6_INVENTORY_SCOPE_POOL_ADDRESS?.trim() || "",
      lpMint: env.GY_D6_INVENTORY_SCOPE_LP_MINT?.trim() || "",
      gravevaultProgramId: env.GY_D6_INVENTORY_SCOPE_GRAVEVAULT_PROGRAM_ID?.trim() || "",
      expectedAmmProgramId: env.GY_D6_INVENTORY_SCOPE_EXPECTED_AMM_PROGRAM_ID?.trim() || null,
    },
  };
}

// ---------------------------------------------------------------------------
// The per-load §7.2 verification + prior-version history (findings 1 + 2)
// ---------------------------------------------------------------------------

/** Inventory status vocabulary — mirrors §13.2 d6_monitor_runs.inventory_status. */
export type SuppressionInventoryStatus = "approved" | "rejected" | "missing" | "unverifiable";

export interface SuppressionInventoryLoadResult {
  status: SuppressionInventoryStatus;
  /** Honest reason when the status is not `approved`; null when approved. */
  reason: string | null;
  /** D6-0 rejection taxonomy code (null when approved / missing). */
  reasonCode: InventoryRejectionCode | null;
  /**
   * The verified approved-version records — the CURRENT version (when the
   * current verification approved it) plus every PRIOR approved version
   * recovered from the owner's verified repository history (§8.6 Cases
   * A/B). Empty when nothing is verifiable.
   */
  approvedVersions: ReadonlyArray<D6InventoryVersionRecord>;
  /** The current approved version, when the current load is approved. */
  currentVersion: D6InventoryVersionRecord | null;
  /** §8.6 Cases A/B union membership (canonical hex keys). Approved loads only. */
  members: ReadonlySet<string>;
  /** Current-version freshness flag (D6-OD-3 warn budget); null when n/a. */
  stale: boolean | null;
  /**
   * D6-5 (review round 2, defect 1): true ⇔ EVERY historical version's
   * approval evidence verified; false when a historical version was rejected
   * or the enumeration stopped; null when the history source itself was
   * unavailable (nothing verifiable). An incomplete history is NEVER
   * reported as verified.
   */
  historyComplete: boolean | null;
  /** The first failing historical version's evidence (null when complete). */
  historyFailure: {
    commitSha: string;
    kind: "rejected" | "unavailable";
    code: InventoryRejectionCode;
    message: string;
  } | null;
  /** The verification configuration summary actually used (disclosed). */
  configSummary: {
    repo: string;
    path: string;
    decisionRecordRepo: string;
    freshnessDays: number;
    stalePolicy: "warn" | "halt";
    allowlistSize: number;
  } | null;
  /** Server clock (unix ms) at load time — the route's "checked at". */
  checkedAtUnixMs: number;
}

/**
 * Load the suppression inventory with the FULL §7.2 approval verification on
 * every load (the finding-1 remediation): a matching digest alone is never
 * approval. One load per route request (the route is force-dynamic and
 * re-evaluates every upstream fact per request; §7.2 item 3 — "executed by
 * the loader at every load").
 *
 * Statuses:
 *   - `approved`      — the CURRENT version passed the full §7.2 procedure;
 *                       membership = union(current, all prior approved
 *                       versions recovered from the verified history).
 *   - `rejected`      — the current verification failed with a specific D6-0
 *                       reason code (allowlist-absent, commit-unsigned,
 *                       approver-not-allowlisted, digest-mismatch,
 *                       inventory-absent, …). Membership from the verified
 *                       HISTORY still applies (Cases A/B + D6-OD-10).
 *   - `unverifiable`  — the verification SOURCE itself was unavailable
 *                       (network/API); completeness of history cannot be
 *                       established, so nothing is verified this load. The
 *                       route falls back to its last-known-good cache.
 *   - `missing`       — no governance configured (no allowlist, no digest
 *                       pin): NO suppression scope exists (§8.6 Case C).
 *
 * This function never throws and never invents wallet membership.
 */
export async function loadSuppressionInventory(
  env: SuppressionLoadEnv,
  io: {
    nowMs: number;
    fetchImpl?: typeof fetch;
  },
): Promise<SuppressionInventoryLoadResult> {
  const config = loadSuppressionVerificationConfig(env);
  if (config === null) {
    return {
      status: "missing",
      reason:
        "D6 inventory governance is not configured (no GY_D6_APPROVER_ALLOWLIST and no GY_D6_INVENTORY_DIGEST): no approved Salvor inventory is verifiable, so no wallet is treated as inventory-controlled (§8.6 Case C — suppression scope does not exist)",
      reasonCode: null,
      approvedVersions: [],
      currentVersion: null,
      members: new Set(),
      stale: null,
      historyComplete: null,
      historyFailure: null,
      configSummary: null,
      checkedAtUnixMs: io.nowMs,
    };
  }
  const repo = config.inventoryGithubRepo as string;
  const decisionRecordRepo = env.GY_D6_INVENTORY_DECISION_RECORD_REPO?.trim() || D6_INVENTORY_DEFAULT_DECISION_RECORD_REPO;
  const summary = {
    repo,
    path: config.inventoryPath,
    decisionRecordRepo,
    freshnessDays: config.inventoryFreshnessDays,
    stalePolicy: config.stalePolicy,
    allowlistSize: config.approverAllowlist.length,
  };

  const source = createGitHubOwnerCommitSource({
    repo,
    decisionRecordRepo,
    decisionRecordPaths: ["docs/specs/D6_Owner_Decision_Record.md"],
    token: env.GY_D6_INVENTORY_GITHUB_TOKEN?.trim() || undefined,
    fetchImpl: io.fetchImpl,
  });

  // 0. Defense in depth — mirror D6-0 verifyInventoryApproval step 0 EXACTLY
  //    so config gaps surface with the D6-0 taxonomy codes before any
  //    network call (the allowlist must be non-empty — D6-OD-14 — and the
  //    digest pin must exist; engineering never invents either).
  if (config.approverAllowlist.length === 0) {
    return {
      status: "rejected",
      reason:
        "allowlist-absent: owner approver allowlist (D6-OD-14) is absent or empty — fail closed; the owner must supply the allowlist before inventory verification can run",
      reasonCode: "allowlist-absent",
      approvedVersions: [],
      currentVersion: null,
      members: new Set(),
      stale: null,
      historyComplete: null,
      historyFailure: null,
      configSummary: summary,
      checkedAtUnixMs: io.nowMs,
    };
  }
  if (config.inventoryDigest === null) {
    return {
      status: "rejected",
      reason:
        "allowlist-absent: owner-supplied verification inputs are missing (pinned digest) — fail closed; these cannot be invented by engineering",
      reasonCode: "allowlist-absent",
      approvedVersions: [],
      currentVersion: null,
      members: new Set(),
      stale: null,
      historyComplete: null,
      historyFailure: null,
      configSummary: summary,
      checkedAtUnixMs: io.nowMs,
    };
  }

  // 1. The approved-version HISTORY (durable, auditable — §8.6 Cases A/B).
  //    A source failure here is `verification-unavailable`: the completeness
  //    of history cannot be established, so NOTHING is verified this load.
  let history: D6ApprovedVersionHistory | null = null;
  try {
    history = await verifyApprovedVersionHistory({ config, source, nowIso: () => new Date(io.nowMs).toISOString() });
  } catch (e) {
    return {
      status: "unverifiable",
      reason: `approved-version history could not be verified (${e instanceof Error ? e.message.slice(0, 200) : String(e)}) — inventory status is undeterminable; fail closed (§7.2, D6-OD-10)`,
      reasonCode: "verification-unavailable",
      approvedVersions: [],
      currentVersion: null,
      members: new Set(),
      stale: null,
      historyComplete: null,
      historyFailure: null,
      configSummary: summary,
      checkedAtUnixMs: io.nowMs,
    };
  }

  // 1b. D6-5 (review round 2, defect 1): a historical version whose approval
  //     evidence FAILED verification (scope mismatch, unsigned commit,
  //     non-allowlisted approver, outside-config-d6 paths, unresolved
  //     decision reference, schema rejection, missing blob) FAILS THE LOAD
  //     CLOSED — the version is never silently skipped and the history is
  //     never reported as verified. The verified PREFIX (newer versions)
  //     is still returned and used (defect 2), and the current-version
  //     verification is not claimed.
  if (history.failure !== null) {
    return {
      status: "rejected",
      reason: `history-incomplete: ${history.failure.message}`,
      reasonCode: "history-incomplete",
      approvedVersions: history.versions,
      currentVersion: null,
      members: new Set(history.membership),
      stale: null,
      historyComplete: false,
      historyFailure: {
        commitSha: history.failure.commitSha,
        kind: history.failure.kind,
        code: history.failure.code,
        message: history.failure.message,
      },
      configSummary: summary,
      checkedAtUnixMs: io.nowMs,
    };
  }

  // 2. The CURRENT version: full §7.2 verification against main's blob.
  //    D6-5 (review round 2, defect 3): source failures (network/API, read
  //    errors) are absorbed INSIDE the approval/loading boundary — they map
  //    to the unverifiable diagnostic state, never to an escaped exception.
  //    A genuinely MISSING blob on an otherwise healthy source is a D6-0
  //    `inventory-absent` rejection (the owner has not committed an
  //    inventory), distinct from an unavailable source. The verified
  //    historical membership stays usable either way (defect 2).
  const readInventoryFile = () => source.getBlobAt(config.inventoryPath, "main");
  let verification: Awaited<ReturnType<typeof verifyInventoryApproval>>;
  try {
    verification = await verifyInventoryApproval({
      config,
      readInventoryFile,
      source,
      nowIso: () => new Date(io.nowMs).toISOString(),
    });
  } catch (e) {
    return {
      status: "unverifiable",
      reason: `current-version approval evidence could not be retrieved (${e instanceof Error ? e.message.slice(0, 200) : String(e)}) — inventory status is undeterminable; fail closed (§7.2, D6-OD-10); verified historical membership remains in scope`,
      reasonCode: "verification-unavailable",
      approvedVersions: history.versions,
      currentVersion: null,
      members: new Set(history.membership),
      stale: null,
      historyComplete: history.complete,
      historyFailure: null,
      configSummary: summary,
      checkedAtUnixMs: io.nowMs,
    };
  }

  if (verification.status === "approved") {
    const members = new Set(history.membership);
    for (const w of verification.wallets) {
      members.add(Buffer.from(new PublicKey(w.wallet).toBytes()).toString("hex"));
    }
    return {
      status: "approved",
      reason: null,
      reasonCode: null,
      approvedVersions: [
        verification.record,
        ...history.versions.filter((v) => v.inventoryId !== verification.record.inventoryId),
      ],
      currentVersion: verification.record,
      members,
      stale: verification.stale,
      historyComplete: true,
      historyFailure: null,
      configSummary: summary,
      checkedAtUnixMs: io.nowMs,
    };
  }

  // Rejected / unverifiable current load: the durable verified HISTORY still
  // defines the fail-closed suppression scope (§8.6 Cases A/B; D6-OD-10).
  const status: SuppressionInventoryStatus =
    verification.reasonCode === "verification-unavailable" ? "unverifiable" : "rejected";
  return {
    status,
    reason: `${verification.reasonCode}: ${verification.message}`,
    reasonCode: verification.reasonCode,
    approvedVersions: history.versions,
    currentVersion: null,
    members: new Set(history.membership),
    stale: null,
    historyComplete: history.complete,
    historyFailure: null,
    configSummary: summary,
    checkedAtUnixMs: io.nowMs,
  };
}

// ---------------------------------------------------------------------------
// Per-request decision (pure; last-known-good is injected)
// ---------------------------------------------------------------------------

/**
 * The caller-held last-known-good verified membership. Produced ONLY from a
 * successful load (verified history); held per server instance as a
 * disclosed FALLBACK for transient verification-source unavailability. It is
 * never presented as durable history — the durable source is the owner's
 * verified repository history itself.
 */
export interface LastKnownGoodMembership {
  members: ReadonlySet<string>;
  checkedAtUnixMs: number;
  /** Where the set came from: a verified load or a prior in-process load. */
  source: "verified-history" | "process-cache";
}

export interface SuppressionDecision {
  /** True ⇔ the queried wallet's prepared claim must be stripped. */
  suppressed: boolean;
  /** Machine-readable reason code (§8.5 discipline); null when not suppressed. */
  reasonCode: SalvorSuppressionReasonCode;
  /** The exact note for the suppressed wallet; null when not suppressed. */
  note: string | null;
  /**
   * Which membership fact produced the decision: the verified approved
   * history (current + prior versions, Cases A/B), or the last-known-good
   * fallback (D6-OD-10).
   */
  basis: "approved-history" | "last-known-good" | null;
  /**
   * True when inventory approval is undeterminable AND no verified
   * known-good membership exists: EVERY wallet is ambiguous and the gated
   * stable-pointer source must withhold preparation (§14.1 item 4 — a
   * prepared instruction is never served for an ambiguous wallet). The
   * route applies this to stable-pointer wallet views only.
   */
  ambiguousWithhold: boolean;
}

/**
 * Canonical membership key for a queried wallet: the decoded 32 bytes as
 * hex — the same identity rule the inventory loader uses. Returns null for
 * a string that does not decode to exactly 32 bytes (the route never serves
 * a wallet view for such a wallet, so there is nothing to suppress).
 */
export function canonicalWalletKey(wallet: string): string | null {
  try {
    return Buffer.from(new PublicKey(wallet).toBytes()).toString("hex");
  } catch {
    return null;
  }
}

/**
 * Evaluate ONE queried wallet against the loaded verification state and the
 * caller-held last-known-good membership (§14.1 items 2–5, §8.6 Cases
 * A/B/C, D6-OD-10):
 *
 *   - current load `approved`      → suppress exactly the UNION members
 *                                     (current + every prior approved
 *                                     version — basis `approved-history`).
 *   - current load undeterminable  → wallets in any VERIFIED approved
 *                                     version recovered by THIS load (the
 *                                     durable repository-history evidence,
 *                                     current.members) are suppressed
 *                                     directly (basis `approved-history`);
 *                                     the disclosed last-known-good fallback
 *                                     cache covers the rest (basis
 *                                     `last-known-good`); wallets matched by
 *                                     NEITHER keep ordinary behavior ONLY
 *                                     when the verified history is COMPLETE
 *                                     (an incomplete history establishes no
 *                                     non-membership — review round 3:
 *                                     unmatched wallets under an incomplete
 *                                     history are withheld with reason
 *                                     `inventory-history-incomplete-unresolved`,
 *                                     §14.1 item 4); when NO verified
 *                                     membership of any kind exists,
 *                                     `ambiguousWithhold` is set (fail
 *                                     closed — §14.1 item 4).
 *   - current load `missing`       → no suppression scope exists (§8.6 Case
 *                                     C): nobody is suppressed on this
 *                                     basis, and no suppression is claimed.
 *
 * The wallet key is the canonical membership key (decoded 32 bytes). A null
 * or undecodable wallet is never suppressed (the route never serves a wallet
 * view for an invalid wallet anyway).
 */
export function evaluateSuppression(
  walletKey: string | null,
  current: SuppressionInventoryLoadResult,
  lastKnownGood: LastKnownGoodMembership | null,
): SuppressionDecision {
  if (walletKey === null) {
    return { suppressed: false, reasonCode: null, note: null, basis: null, ambiguousWithhold: false };
  }
  if (current.status === "approved") {
    if (current.members.has(walletKey)) {
      return {
        suppressed: true,
        reasonCode: "inventory-controlled",
        note: SALVOR_SUPPRESSION_NOTE,
        basis: "approved-history",
        ambiguousWithhold: false,
      };
    }
    return { suppressed: false, reasonCode: null, note: null, basis: null, ambiguousWithhold: false };
  }
  if (current.status === "missing") {
    // §8.6 Case C: no governance configured → no suppression scope.
    return { suppressed: false, reasonCode: null, note: null, basis: null, ambiguousWithhold: false };
  }
  // rejected | unverifiable ⇒ inventory approval of the CURRENT version is
  // undeterminable. D6-5 (review round 2, defect 2): the VERIFIED historical
  // membership returned by THIS load — durable evidence read from the
  // owner's verified repository history, NOT a process-local cache — is used
  // DIRECTLY: wallets in any verified approved version stay suppressed even
  // while the current version's approval is rejected or unavailable
  // (§8.6 Cases A/B; uncertainty must not expose governed wallets). The
  // disclosed last-known-good fallback cache still covers what this load
  // could not verify (D6-OD-10). Unmatched wallets keep ordinary behavior
  // (§14.1 item 5) — uncertainty must not unnecessarily suppress unrelated
  // wallets; ambiguous-withhold applies ONLY when no verified membership of
  // any kind exists (§14.1 item 4).
  const verifiedFromThisLoad = current.members.size > 0;
  const lkgUsable = lastKnownGood !== null && lastKnownGood.members.size > 0;
  if (verifiedFromThisLoad && current.members.has(walletKey)) {
    return {
      suppressed: true,
      reasonCode: "inventory-controlled",
      note: SALVOR_SUPPRESSION_NOTE,
      basis: "approved-history",
      ambiguousWithhold: false,
    };
  }
  if (lkgUsable && lastKnownGood!.members.has(walletKey)) {
    return {
      suppressed: true,
      reasonCode: "inventory-undeterminable-lkg-match",
      note: SALVOR_SUPPRESSION_UNDETERMINABLE_NOTE,
      basis: "last-known-good",
      ambiguousWithhold: false,
    };
  }
  if (current.historyComplete === false) {
    // Review round 3 (blocking finding): the verified history is INCOMPLETE —
    // versions older than the failing one were never examined, so an
    // unmatched wallet could still be a member of an older approved
    // inventory. Unmatched membership is UNRESOLVED: preparation is withheld
    // on the gated stable-pointer source (§14.1 item 4). §8.6 Case C's
    // "ordinary behavior" applies only to wallets established as never
    // included via a COMPLETE verified history — an incomplete history
    // establishes no non-membership, and verified prefix members and LKG
    // matches above stay suppressed.
    return {
      suppressed: false,
      reasonCode: "inventory-history-incomplete-unresolved",
      note: SALVOR_SUPPRESSION_UNRESOLVED_HISTORY_NOTE,
      basis: null,
      ambiguousWithhold: true,
    };
  }
  if (verifiedFromThisLoad || lkgUsable) {
    // D6-OD-10 scoping — known non-members ONLY: with a COMPLETE verified
    // history (or a complete last-known-good picture), every approved version
    // was verified, so an unmatched wallet is established as never included
    // in an approved inventory and keeps ordinary behavior (§14.1 item 5).
    return { suppressed: false, reasonCode: null, note: null, basis: null, ambiguousWithhold: false };
  }
  // No verified membership of any kind exists: EVERY wallet is ambiguous —
  // preparation is withheld on the gated source (§14.1 item 4).
  return {
    suppressed: false,
    reasonCode: "inventory-unverifiable-no-known-good",
    note: SALVOR_SUPPRESSION_AMBIGUOUS_NOTE,
    basis: null,
    ambiguousWithhold: true,
  };
}

// ---------------------------------------------------------------------------
// Route payload + view strip
// ---------------------------------------------------------------------------

/**
 * Apply a suppression decision to a computed wallet view (§14.1 item 2):
 * `preparedClaim` is stripped (null) and the view's note carries the exact
 * honest explanation. Composes with the gate strip (§14.1: "both apply").
 *
 * Two strip paths:
 *   - `decision.suppressed` — a verified inventory wallet (any prior or
 *     current approved version): stripped on EVERY source kind (the wallet
 *     is governed regardless of how the artifact arrived).
 *   - `decision.ambiguousWithhold` — undeterminable approval with no
 *     known-good: stripped ONLY when the view actually carries a prepared
 *     instruction (i.e. the gated stable-pointer source with the gate on —
 *     the only path that can, §14.5).
 *
 * The input view is never mutated. A stripped view keeps every other
 * field — grounding, entry, proof, claim-record evidence — so the wallet
 * remains fully displayed (only claim PREPARATION is disabled).
 */
export function applySalvorSuppressionToView(
  view: import("../claimsContract").WalletClaimView,
  decision: SuppressionDecision,
  gateStrippedNote: string | null,
): import("../claimsContract").WalletClaimView {
  const priorNote = view.amountNote;
  const strip = decision.suppressed || (decision.ambiguousWithhold && view.preparedClaim !== null);
  if (!strip) return view;
  const parts: string[] = [];
  if (decision.note !== null) parts.push(decision.note);
  if (priorNote !== null && priorNote !== gateStrippedNote) parts.push(priorNote);
  if (gateStrippedNote !== null) parts.push(gateStrippedNote);
  return {
    ...view,
    preparedClaim: null,
    amountNote: parts.join(" "),
  };
}

/**
 * The machine-readable suppression state carried by the claims-route payload
 * (top-level `salvorSuppression`). It always answers honestly: what was
 * verified, from where, whether the queried wallet was suppressed, and on
 * what basis.
 */
export interface SalvorSuppressionPayload {
  status: SuppressionInventoryStatus;
  reason: string | null;
  /** D6-0 rejection taxonomy code (null when approved / missing). */
  reasonCode: InventoryRejectionCode | null;
  /** Newest verified version (null when nothing is verifiable). */
  currentVersion: {
    inventoryId: string;
    version: number;
    commitSha: string;
    approverLogin: string;
    signatureVerified: boolean;
    approvalReference: string;
    verifiedAt: string;
  } | null;
  /** Count of verified approved versions (current + prior, Cases A/B). */
  approvedVersionCount: number;
  /** Verified union membership size (canonical 32-byte keys). */
  membershipWalletCount: number;
  /**
   * D6-5 (review round 2, defect 1): true ⇔ every historical version's
   * approval evidence verified; false when the history is INCOMPLETE (a
   * version's evidence failed verification — never silently skipped);
   * null when the history source was unavailable.
   */
  historyComplete: boolean | null;
  /** The first failing historical version's evidence (null when complete). */
  historyFailure: {
    commitSha: string;
    kind: "rejected" | "unavailable";
    code: string;
    message: string;
  } | null;
  /** Current-version freshness flag (D6-OD-3); null when n/a. */
  stale: boolean | null;
  configSummary: {
    repo: string;
    path: string;
    decisionRecordRepo: string;
    freshnessDays: number;
    stalePolicy: "warn" | "halt";
    allowlistSize: number;
  } | null;
  lastKnownGoodInventoryId: string | null;
  lastKnownGoodCheckedAtUnixMs: number | null;
  /** Where the fallback set came from — never presented as durable history. */
  lastKnownGoodSource: "verified-history" | "process-cache" | null;
  checkedAtUnixMs: number;
  /** Queried wallet only: whether suppression stripped its prepared claim. */
  suppressionApplied: boolean;
  /** Machine reason for the suppression (null when not applied). */
  suppressionReasonCode: SalvorSuppressionReasonCode;
  /** Which membership fact produced the decision (null when not applied). */
  suppressionBasis: SuppressionDecision["basis"];
}
