// D6-5 — server-side Salvor suppression inventory (GY-D6-SPEC-002 v1.16-draft
// §14.1, §7.4, §8.6 Case C; owner decision D6-OD-10).
//
// UI-only hiding is insufficient: the CLAIMS ROUTE enforces suppression
// server-side. This module is the route-side inventory loader + decision
// logic that answers one question per queried wallet: is THIS wallet a
// governed Salvor watchlist wallet, and must its prepared claim instruction
// be stripped?
//
// SCOPE AND APPROVAL BOUNDARY (§7.2/§7.4 — read carefully):
//   * Approval authority is the D6-0 owner-commit verification loader
//     (salvor-bots/monitor/src/d6/ownerCommit.ts — §7.2 §7.4 fail-closed
//     rules). THIS module does NOT re-implement owner-commit verification:
//     the route loads the approved inventory BY DIGEST (§14.1 item 1) — the
//     document must parse under the D6-0 strict schema, carry the verbatim
//     completeness attestation, and match the owner-pinned digest
//     (GY_D6_SUPPRESSION_INVENTORY_DIGEST) exactly. Any mismatch ⇒ the
//     inventory status is `unverifiable` (fail closed) — a digest proves
//     byte identity, never approval, so an unpinned load is never trusted.
//   * Document semantics (strict schema, attestation, whole-document
//     rejection on duplicates/malformation, canonical digest) are PORTED
//     from the D6-0 contract (`salvor-bots/monitor/src/d6/inventory.ts`) —
//     the two repositories share no package boundary, and the port is
//     byte-for-byte in semantics (same schema id, same attestation text,
//     same rejection codes).
//   * Fail closed (§14.1 item 4, D6-OD-10): when inventory status cannot be
//     determined (load error, digest mismatch, schema rejection), wallets
//     matched by the LAST KNOWN-GOOD approved digest are still suppressed,
//     with the reason surfaced; a prepared instruction is never served for
//     an ambiguous wallet.
//   * Scope boundary (§8.6 Case C): when NO inventory is configured, wallets
//     are simply outside D6's suppression scope — behavior is unchanged and
//     no suppression is claimed. Wallets never named in an approved
//     inventory are never suppressed as watchlist wallets, and no watchlist
//     membership is invented for them.
//
// READ-ONLY by construction: no RPC calls, no signers, no instruction
// builders, no transactions, no network. File reads are injected.

import { createHash } from "node:crypto";
import { PublicKey } from "@solana/web3.js";

import { isBase58_32Bytes } from "./config";

/** The contract name — the schema identity string carried by the document. */
export const INVENTORY_SCHEMA_ID = "gy.d6-salvor-inventory.v1";

/** Wallet roles (spec §7.3) — identical to the D6-0 contract. */
export const D6_WALLET_ROLES = ["executor", "subwallet", "other"] as const;
export type D6WalletRole = (typeof D6_WALLET_ROLES)[number];

/**
 * The fixed completeness attestation text (spec §7.2 item 4, per DR-003
 * §5.2) — byte-identical to the D6-0 contract. Any alteration rejects the
 * document whole.
 */
export const D6_COMPLETENESS_ATTESTATION_TEXT =
  "The project owner attests that the enumerated wallet set is the complete set of Salvor-controlled wallets and sub-wallets relevant to the named pool and cluster as of the effective date, per DR-003 §5.2.";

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
 * digest (D6-OD-10). Machine reason: `inventory-undeterminable-lkg-match`.
 */
export const SALVOR_SUPPRESSION_UNDETERMINABLE_NOTE =
  "inventory status could not be determined; claim preparation is suppressed for wallets matched by the last known-good inventory digest (fail closed, D6-OD-10). This is a Console-side control, not on-chain enforcement.";

/** Machine-readable suppression reason codes (§8.5 vocabulary discipline). */
export type SalvorSuppressionReasonCode =
  | "inventory-controlled"
  | "inventory-undeterminable-lkg-match"
  | null;

export interface D6InventoryScope {
  cluster: string;
  pool_address: string;
  lp_mint: string;
  gravevault_program_id: string;
  expected_amm_program_id: string;
}

export interface D6InventoryWalletEntry {
  wallet: string;
  label: string;
  role: D6WalletRole;
  added_in_version: number;
  notes?: string;
}

export interface D6InventoryAttestation {
  text: string;
  effective_date: string;
}

export interface D6InventoryDocument {
  schema: typeof INVENTORY_SCHEMA_ID;
  version: number;
  scope: D6InventoryScope;
  wallets: D6InventoryWalletEntry[];
  attestation: D6InventoryAttestation;
  approval_reference: string;
}

export type D6InventoryRejectionCode =
  | "not-json"
  | "schema-unsupported"
  | "schema-missing"
  | "extra-key"
  | "version-invalid"
  | "scope-invalid"
  | "scope-identity-conflated"
  | "wallet-invalid"
  | "wallet-duplicate"
  | "attestation-missing"
  | "attestation-altered"
  | "approval-reference-invalid";

export interface D6InventoryRejection {
  ok: false;
  /** §7.4: every document-level rejection rejects the document WHOLE. */
  wholeDocumentRejected: true;
  code: D6InventoryRejectionCode;
  message: string;
}

export interface D6InventoryParsed {
  ok: true;
  doc: D6InventoryDocument;
  /** SHA-256 over the canonical bytes — the inventory identity. */
  digest: string;
  /** True when the wallet list is empty (§7.4: valid, coverage zero). */
  emptyWalletList: boolean;
}

export type D6InventoryParseResult = D6InventoryParsed | D6InventoryRejection;

const TOP_LEVEL_KEYS = new Set([
  "schema",
  "version",
  "scope",
  "wallets",
  "attestation",
  "approval_reference",
]);
const SCOPE_KEYS = new Set([
  "cluster",
  "pool_address",
  "lp_mint",
  "gravevault_program_id",
  "expected_amm_program_id",
]);
const WALLET_KEYS = new Set(["wallet", "label", "role", "added_in_version", "notes"]);
const ATTESTATION_KEYS = new Set(["text", "effective_date"]);

function hasExactlyKeys(obj: Record<string, unknown>, allowed: Set<string>): boolean {
  for (const k of Object.keys(obj)) if (!allowed.has(k)) return false;
  return true;
}

function missingKeys(obj: Record<string, unknown>, required: Iterable<string>): string[] {
  return [...required].filter((k) => !(k in obj));
}

/** Deterministic canonical JSON: recursively sorted keys, no whitespace. */
export function canonicalJsonBytes(value: unknown): Buffer {
  const canonicalize = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(canonicalize);
    if (v !== null && typeof v === "object") {
      const out: Record<string, unknown> = {};
      for (const k of Object.keys(v as Record<string, unknown>).sort())
        out[k] = canonicalize((v as Record<string, unknown>)[k]);
      return out;
    }
    return v;
  };
  return Buffer.from(JSON.stringify(canonicalize(value)), "utf8");
}

/** SHA-256 over the canonical bytes — the inventory identity / digest. */
export function canonicalDigest(value: unknown): string {
  return createHash("sha256").update(canonicalJsonBytes(value)).digest("hex");
}

function reject(code: D6InventoryRejectionCode, message: string): D6InventoryRejection {
  return { ok: false, wholeDocumentRejected: true, code, message };
}

function validateAddress(value: unknown, what: string): string | null {
  if (typeof value !== "string" || !isBase58_32Bytes(value)) {
    return `${what}: must be a base58 string decoding to exactly 32 bytes`;
  }
  return null;
}

function validateIsoDate(value: unknown, what: string): string | null {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    Number.isNaN(Date.parse(`${value}T00:00:00Z`))
  ) {
    return `${what}: must be an ISO date (YYYY-MM-DD)`;
  }
  return null;
}

/**
 * Canonical membership key: the decoded 32 bytes as hex. Two base58 strings
 * that decode to the same bytes are the SAME wallet — membership is decided
 * on bytes, never on string equality (§7.3 duplicate rule, generalized).
 */
function membershipKey(wallet: string): string {
  return Buffer.from(new PublicKey(wallet).toBytes()).toString("hex");
}

/**
 * Parse and validate an inventory document (strict D6-0 schema). Accepts
 * raw bytes/JSON text. Returns either a fully validated document with its
 * canonical digest, or a whole-document rejection. This function NEVER
 * approves anything — approval binding is the owner-pinned digest comparison
 * plus, upstream of this module, the D6-0 owner-commit verification.
 */
export function parseInventoryDocument(raw: string | Buffer | unknown): D6InventoryParseResult {
  let json: unknown;
  if (typeof raw === "string" || Buffer.isBuffer(raw)) {
    try {
      json = JSON.parse(raw.toString("utf8"));
    } catch {
      return reject("not-json", "document is not valid JSON");
    }
  } else {
    json = raw;
  }
  if (json === null || typeof json !== "object" || Array.isArray(json)) {
    return reject("schema-missing", "document must be a JSON object");
  }
  const obj = json as Record<string, unknown>;
  if (!hasExactlyKeys(obj, TOP_LEVEL_KEYS)) {
    return reject("extra-key", `top-level keys must be exactly: ${[...TOP_LEVEL_KEYS].join(", ")}`);
  }
  const missing = missingKeys(obj, TOP_LEVEL_KEYS);
  if (missing.includes("attestation")) {
    return reject(
      "attestation-missing",
      "attestation is a mandatory schema field; an inventory lacking the attestation is rejected whole (§7.2 item 4)",
    );
  }
  if (missing.length > 0) {
    return reject("schema-missing", `missing top-level key(s): ${missing.join(", ")}`);
  }

  if (obj.schema !== INVENTORY_SCHEMA_ID) {
    return reject(
      "schema-unsupported",
      `unsupported schema: ${JSON.stringify(obj.schema)} (expected ${INVENTORY_SCHEMA_ID})`,
    );
  }

  const version = obj.version;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) {
    return reject("version-invalid", "version must be an integer >= 1");
  }

  const scope = obj.scope;
  if (scope === null || typeof scope !== "object" || Array.isArray(scope)) {
    return reject("scope-invalid", "scope must be an object");
  }
  const scopeObj = scope as Record<string, unknown>;
  if (!hasExactlyKeys(scopeObj, SCOPE_KEYS)) {
    return reject("scope-invalid", `scope keys must be exactly: ${[...SCOPE_KEYS].join(", ")}`);
  }
  const scopeErrors = [
    ...(typeof scopeObj.cluster === "string" && scopeObj.cluster !== ""
      ? []
      : ["scope.cluster: must be a non-empty string"]),
    validateAddress(scopeObj.pool_address, "scope.pool_address"),
    validateAddress(scopeObj.lp_mint, "scope.lp_mint"),
    validateAddress(scopeObj.gravevault_program_id, "scope.gravevault_program_id"),
    validateAddress(scopeObj.expected_amm_program_id, "scope.expected_amm_program_id"),
  ].filter((e): e is string => e !== null);
  if (scopeErrors.length > 0) {
    return reject("scope-invalid", scopeErrors.join("; "));
  }
  if (scopeObj.gravevault_program_id === scopeObj.expected_amm_program_id) {
    return reject(
      "scope-identity-conflated",
      "scope.gravevault_program_id and scope.expected_amm_program_id must be distinct identities (§7.3/§10): the loader rejects a document that conflates them",
    );
  }

  if (!Array.isArray(obj.wallets)) {
    return reject("wallet-invalid", "wallets must be an array");
  }
  const seen = new Set<string>();
  for (const w of obj.wallets) {
    if (w === null || typeof w !== "object" || Array.isArray(w)) {
      return reject("wallet-invalid", "each wallet entry must be an object");
    }
    const wObj = w as Record<string, unknown>;
    if (!hasExactlyKeys(wObj, WALLET_KEYS)) {
      return reject(
        "wallet-invalid",
        `wallet entry keys must be exactly: ${[...WALLET_KEYS].join(", ")} (no extras)`,
      );
    }
    const walletErrors = [
      validateAddress(wObj.wallet, "wallet"),
      typeof wObj.label === "string" && wObj.label !== ""
        ? null
        : "label: must be a non-empty string",
      typeof wObj.role === "string" && (D6_WALLET_ROLES as readonly string[]).includes(wObj.role)
        ? null
        : `role: must be one of ${D6_WALLET_ROLES.join(" | ")}`,
      typeof wObj.added_in_version === "number" &&
      Number.isInteger(wObj.added_in_version) &&
      wObj.added_in_version >= 1 &&
      wObj.added_in_version <= version
        ? null
        : `added_in_version: must be an integer between 1 and the document version (${version})`,
      wObj.notes === undefined || typeof wObj.notes === "string"
        ? null
        : "notes: must be a string when present",
    ].filter((e): e is string => e !== null);
    if (walletErrors.length > 0) {
      return reject("wallet-invalid", walletErrors.join("; "));
    }
    const key = membershipKey(wObj.wallet as string);
    if (seen.has(key)) {
      return reject(
        "wallet-duplicate",
        "two entries resolve to the same 32 bytes after base58 canonicalization — the whole document is rejected (never partial-load)",
      );
    }
    seen.add(key);
  }

  const att = obj.attestation;
  if (att === null || typeof att !== "object" || Array.isArray(att)) {
    return reject(
      "attestation-missing",
      "attestation is a mandatory schema field; an inventory lacking the attestation is rejected whole",
    );
  }
  const attObj = att as Record<string, unknown>;
  if (!hasExactlyKeys(attObj, ATTESTATION_KEYS)) {
    return reject(
      "attestation-missing",
      `attestation keys must be exactly: ${[...ATTESTATION_KEYS].join(", ")}`,
    );
  }
  const dateError = validateIsoDate(attObj.effective_date, "attestation.effective_date");
  if (dateError !== null) {
    return reject("attestation-missing", dateError);
  }
  if (attObj.text !== D6_COMPLETENESS_ATTESTATION_TEXT) {
    return reject(
      "attestation-altered",
      "attestation.text does not match the fixed completeness attestation — the document is rejected whole (§7.2 item 4, §7.4)",
    );
  }

  if (typeof obj.approval_reference !== "string" || obj.approval_reference.trim() === "") {
    return reject(
      "approval-reference-invalid",
      "approval_reference must be a non-empty string naming an owner decision record",
    );
  }

  const doc = json as unknown as D6InventoryDocument;
  return {
    ok: true,
    doc,
    digest: canonicalDigest(json),
    emptyWalletList: doc.wallets.length === 0,
  };
}

// ---------------------------------------------------------------------------
// The suppression load + decision
// ---------------------------------------------------------------------------

/** Inventory status vocabulary — mirrors §13.2 d6_monitor_runs.inventory_status. */
export type SuppressionInventoryStatus = "approved" | "rejected" | "missing" | "unverifiable";

export interface SuppressionInventoryLoadResult {
  status: SuppressionInventoryStatus;
  /** Honest reason when the status is not `approved`; null when approved. */
  reason: string | null;
  /** Canonical digest of the loaded document (approved or rejected-with-digest). */
  inventoryId: string | null;
  /** Document version when parsed; null when unparseable. */
  inventoryVersion: number | null;
  /** Wallet count when parsed; null when unparseable. */
  walletCount: number | null;
  /** Membership keys (hex of the 32 decoded bytes) — approved loads only. */
  members: ReadonlySet<string>;
  /** Server clock (unix ms) at load time — the route's "checked at". */
  checkedAtUnixMs: number;
}

export interface SuppressionLoadEnv {
  /** Absolute path to the owner-approved inventory document on disk. */
  GY_D6_SUPPRESSION_INVENTORY_PATH: string | null;
  /** Owner-pinned canonical digest (SHA-256 hex) of the approved document. */
  GY_D6_SUPPRESSION_INVENTORY_DIGEST: string | null;
}

/**
 * Load the suppression inventory with the §7.4 fail-closed rules. One load
 * per route request (the route is force-dynamic and re-evaluates every
 * upstream fact per request; a small local file read is consistent with
 * that discipline and with §7.2's "executed by the loader at every load").
 *
 * Statuses:
 *   - `approved`      — document parsed, attestation intact, digest EQUALS
 *                       the owner-pinned digest. Only then is `members`
 *                       populated.
 *   - `unverifiable`  — document parsed but the digest pin is missing or
 *                       does not match: a digest proves byte identity, never
 *                       approval — an unpinned or mismatched load is never
 *                       trusted (§7.4 "approval not verifiable").
 *   - `rejected`      — schema/attestation/duplicate rejection: the document
 *                       is invalid WHOLE (§7.4).
 *   - `missing`       — no inventory path configured: NO suppression scope
 *                       exists yet (§8.6 Case C — wallets outside any
 *                       approved inventory are outside D6's scope entirely;
 *                       this is the not-yet-governed posture, not a failure).
 *
 * This function never throws and never invents wallet membership.
 */
export async function loadSuppressionInventory(
  env: SuppressionLoadEnv,
  io: {
    nowMs: number;
    readFile: (path: string) => Promise<Uint8Array>;
  },
): Promise<SuppressionInventoryLoadResult> {
  const { GY_D6_SUPPRESSION_INVENTORY_PATH: path, GY_D6_SUPPRESSION_INVENTORY_DIGEST: pinned } = env;
  if (path === null || path.trim() === "") {
    return {
      status: "missing",
      reason:
        "GY_D6_SUPPRESSION_INVENTORY_PATH is not configured: no approved Salvor inventory is loaded, so no wallet is treated as inventory-controlled (§8.6 Case C — suppression scope does not exist)",
      inventoryId: null,
      inventoryVersion: null,
      walletCount: null,
      members: new Set(),
      checkedAtUnixMs: io.nowMs,
    };
  }

  let bytes: Uint8Array;
  try {
    bytes = await io.readFile(path);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return {
      status: "unverifiable",
      reason: `inventory document could not be read (${msg.slice(0, 160)}) — inventory status is undeterminable (fail closed, §14.1 item 4)`,
      inventoryId: null,
      inventoryVersion: null,
      walletCount: null,
      members: new Set(),
      checkedAtUnixMs: io.nowMs,
    };
  }

  const parsed = parseInventoryDocument(Buffer.from(bytes));
  if (!parsed.ok) {
    return {
      status: "rejected",
      reason: `inventory document rejected WHOLE (${parsed.code}): ${parsed.message.slice(0, 200)} (§7.4)`,
      inventoryId: null,
      inventoryVersion: null,
      walletCount: null,
      members: new Set(),
      checkedAtUnixMs: io.nowMs,
    };
  }

  const digest = parsed.digest;
  if (pinned === null || pinned.trim() === "") {
    return {
      status: "unverifiable",
      reason:
        "GY_D6_SUPPRESSION_INVENTORY_DIGEST is not pinned: a digest proves byte identity, never approval — an unpinned inventory load is never trusted (§7.2/§7.4, fail closed)",
      inventoryId: digest,
      inventoryVersion: parsed.doc.version,
      walletCount: parsed.doc.wallets.length,
      members: new Set(),
      checkedAtUnixMs: io.nowMs,
    };
  }
  if (pinned.trim().toLowerCase() !== digest) {
    return {
      status: "unverifiable",
      reason: `inventory digest mismatch: the document on disk (${digest.slice(0, 12)}…) does not match the owner-pinned digest (${pinned.trim().slice(0, 12)}…) — approval not verifiable (§7.4, fail closed)`,
      inventoryId: digest,
      inventoryVersion: parsed.doc.version,
      walletCount: parsed.doc.wallets.length,
      members: new Set(),
      checkedAtUnixMs: io.nowMs,
    };
  }

  return {
    status: "approved",
    reason: null,
    inventoryId: digest,
    inventoryVersion: parsed.doc.version,
    walletCount: parsed.doc.wallets.length,
    members: new Set(parsed.doc.wallets.map((w) => membershipKey(w.wallet))),
    checkedAtUnixMs: io.nowMs,
  };
}

/**
 * Canonical membership key for a queried wallet: the decoded 32 bytes as
 * hex — the same identity rule the inventory loader uses. Returns null for
 * a string that does not decode to exactly 32 bytes (the route never serves
 * a wallet view for such a wallet, so there is nothing to suppress).
 */
export function canonicalWalletKey(wallet: string): string | null {
  return isBase58_32Bytes(wallet) ? membershipKey(wallet) : null;
}

// ---------------------------------------------------------------------------
// Per-request decision (pure; last-known-good is injected)
// ---------------------------------------------------------------------------

export interface SuppressionDecision {
  /** True ⇔ the queried wallet's prepared claim must be stripped. */
  suppressed: boolean;
  /** Machine-readable reason code (§8.5 discipline); null when not suppressed. */
  reasonCode: SalvorSuppressionReasonCode;
  /** The exact §14.1 note for the suppressed wallet; null when not suppressed. */
  note: string | null;
  /**
   * Which membership fact produced the decision: the current approved load,
   * or the last known-good digest match (fail-closed fallback, D6-OD-10).
   */
  basis: "current-inventory" | "last-known-good" | null;
}

/**
 * Evaluate ONE queried wallet against the loaded inventory state and the
 * caller-held last known-good approved membership (§14.1 item 4, D6-OD-10):
 *
 *   - current load `approved`      → suppress exactly the member wallets
 *                                     (basis `current-inventory`).
 *   - current load undeterminable  → suppress wallets matched by the LAST
 *                                     KNOWN-GOOD approved digest (basis
 *                                     `last-known-good`), with the
 *                                     undeterminable note + reason; wallets
 *                                     NOT matched by the last known-good
 *                                     set are NOT suppressed (their
 *                                     non-inventory behavior is unchanged,
 *                                     §14.1 item 5 — D6-OD-10's approved
 *                                     default scopes the fail-closed
 *                                     suppression to last-known-good
 *                                     matches, never to everyone).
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
  lastKnownGood: { inventoryId: string; members: ReadonlySet<string>; checkedAtUnixMs: number } | null,
): SuppressionDecision {
  if (walletKey === null) {
    return { suppressed: false, reasonCode: null, note: null, basis: null };
  }
  if (current.status === "approved") {
    if (current.members.has(walletKey)) {
      return { suppressed: true, reasonCode: "inventory-controlled", note: SALVOR_SUPPRESSION_NOTE, basis: "current-inventory" };
    }
    return { suppressed: false, reasonCode: null, note: null, basis: null };
  }
  if (current.status === "missing") {
    // §8.6 Case C: no approved inventory exists → no suppression scope.
    return { suppressed: false, reasonCode: null, note: null, basis: null };
  }
  // rejected | unverifiable ⇒ inventory status undeterminable (fail closed).
  if (lastKnownGood !== null && lastKnownGood.members.has(walletKey)) {
    return {
      suppressed: true,
      reasonCode: "inventory-undeterminable-lkg-match",
      note: SALVOR_SUPPRESSION_UNDETERMINABLE_NOTE,
      basis: "last-known-good",
    };
  }
  return { suppressed: false, reasonCode: null, note: null, basis: null };
}

/**
 * Apply the suppression decision to a computed wallet view (§14.1 item 2):
 * `preparedClaim` is stripped (null) and the view's note carries the exact
 * §14.1 explanation. This composes with the existing source-kind strip
 * (§14.1: "both apply") — when the actionability gate ALSO stripped this
 * view (stable-pointer, gate off), both honest notes ride: the suppression
 * note first (it names the wallet-level policy), then the gate note.
 *
 * The input view is never mutated; a non-suppressed decision returns the
 * view unchanged. A suppressed view keeps every other field — grounding,
 * entry, proof, claim-record evidence — so the wallet remains fully
 * displayed (only claim PREPARATION is disabled).
 */
export function applySalvorSuppressionToView(
  view: import("../claimsContract").WalletClaimView,
  decision: SuppressionDecision,
  gateStrippedNote: string | null,
): import("../claimsContract").WalletClaimView {
  if (!decision.suppressed) return view;
  // `gateStrippedNote` is passed by the route ONLY when the actionability
  // gate actually stripped this view (its amountNote IS the gate note) —
  // both honest notes then ride, suppression first.
  const composedNote =
    gateStrippedNote !== null ? `${decision.note} ${gateStrippedNote}` : (decision.note as string);
  return {
    ...view,
    preparedClaim: null,
    amountNote: composedNote,
  };
}

/**
 * The machine-readable suppression state carried by the claims-route payload
 * (top-level `salvorSuppression`). It always answers honestly: what was
 * loaded, whether the queried wallet was suppressed, and on what basis.
 */
export interface SalvorSuppressionPayload {
  status: SuppressionInventoryStatus;
  reason: string | null;
  inventoryId: string | null;
  inventoryVersion: number | null;
  walletCount: number | null;
  lastKnownGoodInventoryId: string | null;
  lastKnownGoodCheckedAtUnixMs: number | null;
  checkedAtUnixMs: number;
  /** Queried wallet only: whether suppression stripped its prepared claim. */
  suppressionApplied: boolean;
  /** Machine reason for the suppression (null when not applied). */
  suppressionReasonCode: SalvorSuppressionReasonCode;
  /** Which membership fact produced the decision (null when not applied). */
  suppressionBasis: SuppressionDecision["basis"];
}
