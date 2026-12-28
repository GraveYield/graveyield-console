// D6-2 — configuration contract for the read-only claim-observation service
// (GY-D6-SPEC-002 v1.16-draft §10.3, §9.3, §10.7, §11.5, §18.1 "PR 3").
//
// PLACEMENT NOTE (documented adaptation, not a silent redefinition): spec
// §15.1 places ALL D6 changes in `graveyield-console`, and the merged D6-0
// contract (`salvor-bots/monitor/src/d6/config.ts`, PR #12) records that the
// configuration contract "moves with the monitor" when it lands in its
// governing repository. The two repositories share no package boundary, so
// this module ports the D6-0 validation semantics for the variables D6-2
// consumes — identical variable names, identical fail-closed rules, identical
// `owner-outstanding` error classification — and adds the two variables D6-0
// explicitly deferred to later steps (`GY_D6_PROVIDER_INDEPENDENCE_REF`,
// §10.7; `GY_D6_D5_ACCEPTANCE_REF`, §11.5). The inventory variables
// (allowlist, digest pin, GitHub repo, freshness, stale policy) are NOT
// duplicated here: D6-2 consumes inventory membership as an injected input
// (see classify.ts) and never re-implements the D6-0 owner-commit loader.
//
// Fail-closed discipline (unchanged from D6-0): any missing/invalid required
// variable is a hard error; owner-supplied values are never invented. There
// is NO devnet public RPC default for the monitor (§10.3): an unset primary
// endpoint fails closed.
//
// READ-ONLY by construction: this module performs no I/O, no RPC calls, and
// derives no PDAs. It validates environment strings and returns them typed.

import { PublicKey } from "@solana/web3.js";

import { RETIRED_PROGRAM_IDS } from "../data";

/** Clusters the D6 monitor may target (spec §10.3; extended with Solana Testnet for P4.5.7 / DR-018). */
export const D6_CLUSTERS = ["devnet", "testnet", "mainnet-beta"] as const;
export type D6Cluster = (typeof D6_CLUSTERS)[number];

/**
 * Checked-in genesis-hash table (spec §10.3: `GY_D6_CLUSTER` "must match a
 * checked-in genesis-hash table entry"). Verified against live public cluster
 * endpoints (`devnet` & `mainnet-beta` on 2026-12-02; `testnet` on 2026-12-27 per DR-018):
 *   - https://api.devnet.solana.com       getGenesisHash → devnet value
 *   - https://api.testnet.solana.com      getGenesisHash → testnet value
 *   - https://api.mainnet-beta.solana.com getGenesisHash → mainnet value
 * A genesis hash is cluster-constant; if Solana ever publishes a different
 * value for either cluster, correcting this table is a reviewed spec-level
 * change, never a runtime default.
 */
export const D6_GENESIS_HASH_TABLE: Readonly<Record<D6Cluster, string>> = {
  devnet: "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG",
  testnet: "4uhcVJyU9pJkvQyS88uRDiswHXSCkY3zQawwpjk2NsNY",
  "mainnet-beta": "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d",
} as const;

/** Approved cross-provider finalized-head lag tolerance (D6-OD-5: 32 slots). */
export const D6_HEAD_LAG_TOLERANCE_SLOTS = 32;

/**
 * Base58 string decoding to exactly 32 bytes — the validation the D6-0
 * contract applies to every program id / pool / mint (`isBase58_32Bytes`).
 * `new PublicKey(str)` rejects wrong lengths and non-base58 characters, so
 * it is the same check without a second base58 implementation.
 */
export function isBase58_32Bytes(value: string): boolean {
  try {
    new PublicKey(value);
    return true;
  } catch {
    return false;
  }
}

/**
 * Retired devnet GraveVault generations (§10.1): the configured GraveVault id
 * "must not be a member of RETIRED_PROGRAM_IDS". The D6-0 contract could not
 * check this inside salvor-bots (the table lives in the console's `data.ts`,
 * pinned by programIds.test.ts); the console-side port closes that gap.
 */
export function isRetiredGraveVaultProgramId(programId: string): boolean {
  const retired: string[] = [RETIRED_PROGRAM_IDS.ns1.graveVault, RETIRED_PROGRAM_IDS.ns2.graveVault];
  return retired.includes(programId);
}

export type D6ConfigErrorKind =
  | "required-missing"
  | "invalid"
  | "owner-outstanding-missing"
  | "owner-outstanding-invalid";

export interface D6ConfigError {
  variable: string;
  kind: D6ConfigErrorKind;
  message: string;
}

export interface D6ObservationConfig {
  cluster: D6Cluster;
  /** The genesis hash the configured cluster must answer with (§9.8, §10.5). */
  expectedGenesisHash: string;
  /** GraveVault program id (§10.1) — PDA derivation root and account-owner identity. */
  gravevaultProgramId: string;
  /** Optional AMM cross-check pin (§10.2) — NEVER a derivation root or owner check. */
  expectedAmmProgramId: string | null;
  poolAddress: string;
  lpMint: string;
  rpcPrimaryUrl: URL;
  rpcSecondaryUrl: URL | null;
  /**
   * Owner-recorded provider-independence evidence reference (§10.7, D6-OD-21).
   * Owner-supplied; absent/unresolvable ⇒ the secondary may never be used
   * authoritatively (the run proceeds primary-only, all evidence provisional,
   * configuration alert). Never invented by engineering.
   */
  providerIndependenceRef: string | null;
  /**
   * Owner-recorded D5 operational-acceptance decision reference (§11.5,
   * D6-OD-15). Absent/unresolvable ⇒ sink-bearing artifacts reconcile as
   * `d5-gated` (fail closed). PR merges, green CI, fixtures, or local test
   * runs NEVER satisfy this gate — only a resolvable owner-recorded decision.
   */
  d5AcceptanceRef: string | null;
}

export type D6ConfigLoadResult =
  | { ok: true; config: D6ObservationConfig }
  | { ok: false, errors: readonly D6ConfigError[] };

function fail(variable: string, kind: D6ConfigErrorKind, message: string): D6ConfigError {
  return { variable, kind, message };
}

/** Variables whose VALUE can only come from the owner (never invented). */
const OWNER_OUTSTANDING_VARIABLES = new Set([
  "GY_D6_PROVIDER_INDEPENDENCE_REF",
  "GY_D6_D5_ACCEPTANCE_REF",
]);

function classify(variable: string, present: boolean, invalid: boolean): D6ConfigErrorKind {
  const outstanding = OWNER_OUTSTANDING_VARIABLES.has(variable);
  if (!present) return outstanding ? "owner-outstanding-missing" : "required-missing";
  return invalid ? (outstanding ? "owner-outstanding-invalid" : "invalid") : "invalid";
}

function parseBase58_32(
  env: Record<string, string | undefined>,
  variable: string,
  errors: D6ConfigError[],
): string | null {
  const raw = env[variable];
  if (raw === undefined || raw === "") {
    errors.push(
      fail(
        variable,
        classify(variable, false, false),
        "required: set it to the owner-approved value (no default exists)",
      ),
    );
    return null;
  }
  if (!isBase58_32Bytes(raw)) {
    errors.push(
      fail(variable, "invalid", "must be a base58 string that decodes to exactly 32 bytes"),
    );
    return null;
  }
  return raw;
}

function parseHttpsUrl(
  env: Record<string, string | undefined>,
  variable: string,
  required: boolean,
  errors: D6ConfigError[],
): URL | null {
  const raw = env[variable];
  if (raw === undefined || raw === "") {
    if (required) {
      errors.push(
        fail(
          variable,
          "required-missing",
          "required: an absolute HTTPS RPC endpoint (no devnet public default exists for the monitor)",
        ),
      );
    }
    return null;
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    errors.push(fail(variable, "invalid", "must be an absolute URL"));
    return null;
  }
  if (url.protocol !== "https:") {
    errors.push(fail(variable, "invalid", "must use HTTPS (plaintext HTTP endpoints are rejected)"));
    return null;
  }
  if (url.username !== "" || url.password !== "") {
    errors.push(
      fail(variable, "invalid", "must not embed credentials (user:pass@ URLs are rejected)"),
    );
    return null;
  }
  return url;
}

/**
 * Reference-typed variables (§10.7 / §11.5): the value is an owner-recorded
 * decision-reference string. Whitespace-padded or empty values fail closed;
 * unlike the D6-0 owner variables these MAY be legitimately absent (the D5
 * gate is pending and provider independence may not yet be evidenced) — the
 * consequence is the specified degradation, never a default value.
 */
function parseRef(
  env: Record<string, string | undefined>,
  variable: string,
  errors: D6ConfigError[],
): string | null {
  const raw = env[variable];
  if (raw === undefined || raw === "") return null;
  const trimmed = raw.trim();
  if (trimmed === "" || /\s/.test(trimmed)) {
    errors.push(
      fail(variable, "owner-outstanding-invalid", "must be a single reference token (no whitespace)"),
    );
    return null;
  }
  return trimmed;
}

/**
 * Validate and load the D6-2 observation configuration from an
 * environment-like record. Returns every error found; never throws for
 * configuration problems; never substitutes defaults for missing values.
 */
export function loadD6ObservationConfig(
  env: Record<string, string | undefined>,
): D6ConfigLoadResult {
  const errors: D6ConfigError[] = [];

  // GY_D6_CLUSTER (§10.3): must match a checked-in genesis-hash table entry.
  const clusterRaw = env.GY_D6_CLUSTER;
  let cluster: D6Cluster | null = null;
  if (clusterRaw === undefined || clusterRaw === "") {
    errors.push(
      fail(
        "GY_D6_CLUSTER",
        "required-missing",
        "required: expected cluster (devnet | testnet | mainnet-beta); unset ⇒ fail closed",
      ),
    );
  } else if (!(D6_CLUSTERS as readonly string[]).includes(clusterRaw)) {
    errors.push(fail("GY_D6_CLUSTER", "invalid", `must be one of: ${D6_CLUSTERS.join(" | ")}`));
  } else {
    cluster = clusterRaw as D6Cluster;
  }

  // Both program-id variables (§10.1/§10.2): DISTINCT identities with
  // DISTINCT sources — conflation is rejected here exactly as in D6-0.
  const gravevaultProgramId = parseBase58_32(env, "GY_D6_GRAVEVAULT_PROGRAM_ID", errors);
  if (gravevaultProgramId !== null && isRetiredGraveVaultProgramId(gravevaultProgramId)) {
    errors.push(
      fail(
        "GY_D6_GRAVEVAULT_PROGRAM_ID",
        "invalid",
        "is a RETIRED GraveVault program generation (RETIRED_PROGRAM_IDS, §10.1) — fail closed",
      ),
    );
  }
  const ammRaw = env.GY_D6_EXPECTED_AMM_PROGRAM_ID;
  let expectedAmmProgramId: string | null = null;
  if (ammRaw !== undefined && ammRaw !== "") {
    if (!isBase58_32Bytes(ammRaw)) {
      errors.push(
        fail(
          "GY_D6_EXPECTED_AMM_PROGRAM_ID",
          "invalid",
          "must be a base58 string that decodes to exactly 32 bytes",
        ),
      );
    } else {
      expectedAmmProgramId = ammRaw;
    }
  }
  if (gravevaultProgramId !== null && expectedAmmProgramId !== null && gravevaultProgramId === expectedAmmProgramId) {
    errors.push(
      fail(
        "GY_D6_EXPECTED_AMM_PROGRAM_ID",
        "invalid",
        "must be distinct from GY_D6_GRAVEVAULT_PROGRAM_ID: GraveVault (derivation root) and AMM (registry data field) are distinct identities (§10.1/§10.2)",
      ),
    );
  }

  const poolAddress = parseBase58_32(env, "GY_D6_POOL_ADDRESS", errors);
  const lpMint = parseBase58_32(env, "GY_D6_LP_MINT", errors);

  const rpcPrimaryUrl = parseHttpsUrl(env, "GY_D6_RPC_PRIMARY_URL", true, errors);
  const rpcSecondaryUrl = parseHttpsUrl(env, "GY_D6_RPC_SECONDARY_URL", false, errors);

  const providerIndependenceRef = parseRef(env, "GY_D6_PROVIDER_INDEPENDENCE_REF", errors);
  const d5AcceptanceRef = parseRef(env, "GY_D6_D5_ACCEPTANCE_REF", errors);

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    config: {
      cluster: cluster as D6Cluster,
      expectedGenesisHash: D6_GENESIS_HASH_TABLE[cluster as D6Cluster],
      gravevaultProgramId: gravevaultProgramId as string,
      expectedAmmProgramId,
      poolAddress: poolAddress as string,
      lpMint: lpMint as string,
      rpcPrimaryUrl: rpcPrimaryUrl as URL,
      rpcSecondaryUrl,
      providerIndependenceRef,
      d5AcceptanceRef,
    },
  };
}
