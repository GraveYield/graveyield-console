// D6-5 — Salvor inventory v1 contract, PORTED from the D6-0 implementation
// (`salvor-bots/monitor/src/d6/inventory.ts`; spec §7, §18.1 D6-0; owner
// decisions D6-OD-1/OD-3).
//
// PLACEMENT NOTE (documented adaptation, not a silent redefinition): the two
// repositories share no package boundary, so this module ports the D6-0
// inventory document contract for the Console-side suppression loader —
// identical schema id, identical strict validation, identical attestation
// text, identical rejection codes, identical canonical-digest identity. It
// carries NO approval authority of its own: approval is verified exclusively
// by the owner-commit verification loader (`ownerCommit.ts`, §7.2) — a
// digest proves byte identity, never approval (§7.2/§7.5).
//
// Hard boundaries preserved here (spec §7.4, §7.5):
//   * An inventory lacking the completeness attestation is rejected WHOLE.
//   * Duplicate (same 32 bytes) / malformed / ambiguous entries reject the
//     WHOLE document — never a partial load.
//   * An empty wallet list is schema-valid (coverage zero, standing
//     warning) but is NOT "approved".
//   * Engineering never invents wallet addresses, sub-wallets, or scope
//     values; a suspected omission goes back to the owner as a new version.
//   * Unsupported schema versions are rejected (no silent upgrade path).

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

