// D6-2 — identity controls: cluster genesis, program identity, provider
// independence, PDA derivation, and scope binding
// (GY-D6-SPEC-002 v1.16-draft §9.8, §10, §7.3).
//
// Identity rules this module enforces (F10, F18, F22):
//   * GraveVault program id  = the derivation root of ALL D6-relevant PDAs
//     AND the `owner` field of every account D6 reads (§10.1).
//   * AMM program id         = a DATA FIELD inside PoolRegistry, mirrored in
//     the artifact; NEVER a derivation root, NEVER an owner check (§10.2).
//     The optional configured pin (`GY_D6_EXPECTED_AMM_PROGRAM_ID`) is a
//     cross-check against the CHAIN-READ registry value only.
//   * Genesis hash           = verified on BOTH providers on EVERY run
//     (§9.8 — no cache, no TTL); primary mismatch aborts the run, secondary
//     mismatch excludes the secondary from authoritative use this run.
//   * Provider independence  = evidenced by an owner-recorded qualification
//     reference (§10.7, D6-OD-21) carrying, per provider: the administrative-
//     control identity, the disclosed upstream/backing infrastructure
//     identity, the disclosed shared dependencies, and an explicit disclosure
//     when upstream infrastructure is unknown. Engineering NEVER invents
//     provider organizations, endpoints, or independence claims: where the
//     evidence is absent, incomplete, or unresolvable the dual-provider
//     policy degrades to primary-only-provisional — it never quietly
//     qualifies.
//
// READ-ONLY by construction: no signer, no keypair, no write method.

import { PublicKey } from "@solana/web3.js";

import { RETIRED_PROGRAM_IDS } from "../data";
import { claimRecordPda, poolRegistryPda } from "../vendor/graveyield-sdk/pdas";
import type { D6Rpc } from "./rpc";

// ---------------------------------------------------------------------------
// Genesis (§9.8 / §10.5 — every run, both providers, fail closed)
// ---------------------------------------------------------------------------

export type D6ProviderRole = "primary" | "secondary";

export type D6GenesisStatus =
  | "verified"
  | "mismatch"
  | "unavailable"; // check itself failed (§9.8 "check unavailable")

export interface D6GenesisCheck {
  role: D6ProviderRole;
  status: D6GenesisStatus;
  /** The hash the provider actually answered with (null when unavailable). */
  observed: string | null;
  /** The checked-in table entry for the configured cluster. */
  expected: string;
  /**
   * §9.8: a provider whose genesis hash DIFFERS from its own previously
   * recorded value is a hijack/misconfiguration signal — excluded from
   * authoritative use until deliberate operator re-enable. Null when no
   * prior value exists (first run) or the check was unavailable.
   */
  changedFromPrevious: boolean | null;
}

/**
 * Verify one provider's cluster identity via `getGenesisHash`. Never cached:
 * every run, every provider (F18). Failures yield `unavailable`, never a
 * pass.
 */
export async function verifyProviderGenesis(
  rpc: D6Rpc,
  expectedGenesisHash: string,
  role: D6ProviderRole,
  previousGenesisHash: string | null = null,
): Promise<D6GenesisCheck> {
  let observed: string | null = null;
  try {
    observed = await rpc.getGenesisHash();
  } catch {
    observed = null;
  }
  if (observed === null) {
    return { role, status: "unavailable", observed: null, expected: expectedGenesisHash, changedFromPrevious: null };
  }
  const changedFromPrevious =
    previousGenesisHash === null ? null : previousGenesisHash !== observed;
  return {
    role,
    status: observed === expectedGenesisHash ? "verified" : "mismatch",
    observed,
    expected: expectedGenesisHash,
    changedFromPrevious,
  };
}

// ---------------------------------------------------------------------------
// Program identity (§10.1 / §10.2 — two distinct identities, distinct sources)
// ---------------------------------------------------------------------------

/**
 * Retired devnet GraveVault generations (§10.1: the configured GraveVault id
 * "must not be a member of RETIRED_PROGRAM_IDS"). Source: console `data.ts`,
 * the same table `programIds.test.ts` pins.
 */
export function isRetiredGraveVaultProgramId(programId: string): boolean {
  const retired: string[] = [RETIRED_PROGRAM_IDS.ns1.graveVault, RETIRED_PROGRAM_IDS.ns2.graveVault];
  return retired.includes(programId);
}

/**
 * PDA derivation under the GraveVault program id — the derivation ROOT of
 * both observation targets (§10.1, source-verified in the vendored SDK's
 * `pdas.ts`). The AMM program id is intentionally absent from this
 * signature: it can never contribute seeds (§10.2).
 */
export function deriveObservationPdas(
  gravevaultProgramId: string,
  poolAddress: string,
  wallet: string,
): { claimRecordPda: string; poolRegistryPda: string } {
  const vault = new PublicKey(gravevaultProgramId);
  const pool = new PublicKey(poolAddress);
  const holder = new PublicKey(wallet);
  return {
    claimRecordPda: claimRecordPda(vault, pool, holder).toBase58(),
    poolRegistryPda: poolRegistryPda(vault, pool).toBase58(),
  };
}

// ---------------------------------------------------------------------------
// Provider independence qualification (§10.7 — evidenced, not assumed)
// ---------------------------------------------------------------------------

/**
 * §10.7 item 4: the record must state EXPLICITLY whether the provider
 * disclosed its upstream infrastructure — silence is not a disclosure state.
 */
export type D6UpstreamDisclosure = "disclosed" | "undisclosed";

/**
 * ONE provider's owner-recorded qualification evidence (§10.7 item 1,
 * D6-OD-21). Every field is OWNER-RECORDED: engineering never invents
 * organizations, administrative-control identities, or upstream
 * infrastructure names. All fields are REQUIRED as disclosures — where the
 * owner cannot disclose (upstream unknown), the record says so explicitly
 * rather than omitting the field.
 */
export interface D6ProviderQualification {
  /**
   * (a) the operating organization — REQUIRED; must be DISTINCT across the
   * two providers (§10.7 item 1, D6-A-11.3: two URLs or two API keys of the
   * same operator do not qualify).
   */
  organization: string;
  /**
   * (a) the owner-recorded administrative-control identity (the account /
   * admin plane that controls the endpoint) — REQUIRED; D6-OD-21 requires
   * DISTINCT administrative control across the two providers.
   */
  administrativeControl: string;
  /**
   * (b) the upstream/backing infrastructure identity the provider discloses
   * (RPC backend, hosting operator, fronting infrastructure) — REQUIRED when
   * disclosed; null ONLY together with `upstreamDisclosure: "undisclosed"`.
   */
  upstreamInfrastructure: string | null;
  /**
   * (b / §10.7 item 4) explicit disclosure state for the upstream
   * infrastructure: where a provider does not disclose it, the record states
   * that fact and independence is asserted at the administrative-control
   * level only (residual risk owned per D6-OD-21/23 — never assumed away).
   */
  upstreamDisclosure: D6UpstreamDisclosure;
  /**
   * (c) disclosed shared dependencies (same cloud region, same fronting
   * load-balancer, same archival backend…). Empty list = none disclosed.
   */
  sharedDependencies: string[];
}

/**
 * The owner-recorded qualification record a resolvable
 * `GY_D6_PROVIDER_INDEPENDENCE_REF` must yield (§10.7, D6-OD-21): per-
 * provider administrative-control identity, disclosed upstream/backing
 * infrastructure identity, disclosed shared dependencies, and explicit
 * disclosure when upstream infrastructure is unknown. Distinct operating
 * organizations are REQUIRED (§10.7 item 1: two URLs or two API keys of the
 * same operator/back-end do not qualify). Where a provider does not disclose
 * its upstream infrastructure, the record states that fact and independence
 * is asserted at the administrative-control level only — the honesty
 * constraint belongs to the owner record, not to this code.
 */
export interface D6IndependenceRecord {
  primary: D6ProviderQualification;
  secondary: D6ProviderQualification;
}

/**
 * Injectable resolver for the owner-maintained qualification evidence.
 * D6-2 ships NO default resolver: without an owner-supplied mechanism the
 * result is `unqualified` — fail closed (D6-A-11.4). The production wiring
 * (a later D6 step with the owner's evidence location) provides the real
 * resolver; tests inject synthetic records ONLY as test fixtures.
 */
export type D6IndependenceResolver = (
  ref: string,
) => Promise<D6IndependenceRecord | null> | D6IndependenceRecord | null;

export type D6IndependenceQualification =
  | { qualified: true; ref: string; record: D6IndependenceRecord }
  | {
      qualified: false;
      ref: string | null;
      reason:
        | "ref-absent" // GY_D6_PROVIDER_INDEPENDENCE_REF unset (D6-A-11.4)
        | "ref-unresolvable" // ref set but the owner record cannot be resolved
        | "record-incomplete" // required fields missing/empty or inconsistent disclosure — fail closed (§10.7)
        | "same-organization" // D6-A-11.3: records name the same organization
        | "same-administrative-control" // D6-OD-21: distinct administrative control required
        | "shared-infrastructure"; // §10.7 item 1(b)/(c): knowable shared upstream or disclosed shared dependency
      detail: string;
    };

function normIdentity(s: string): string {
  return s.trim().toLowerCase();
}

/**
 * Completeness/shape validation of ONE provider's owner-recorded evidence.
 * Any problem ⇒ the record is incomplete ⇒ fail closed (§10.7).
 */
function qualificationProblems(p: D6ProviderQualification, role: D6ProviderRole): string[] {
  const problems: string[] = [];
  if (typeof p?.organization !== "string" || p.organization.trim() === "") {
    problems.push(`${role}: operating organization is missing/empty`);
  }
  if (typeof p?.administrativeControl !== "string" || p.administrativeControl.trim() === "") {
    problems.push(`${role}: administrative-control identity is missing/empty (D6-OD-21)`);
  }
  if (p?.upstreamDisclosure !== "disclosed" && p?.upstreamDisclosure !== "undisclosed") {
    problems.push(`${role}: upstreamDisclosure must be explicitly "disclosed" or "undisclosed" (§10.7 item 4)`);
  } else if (p.upstreamDisclosure === "disclosed" && (typeof p.upstreamInfrastructure !== "string" || p.upstreamInfrastructure.trim() === "")) {
    problems.push(`${role}: upstream infrastructure marked disclosed but the identity is missing/empty`);
  } else if (p.upstreamDisclosure === "undisclosed" && p.upstreamInfrastructure !== null) {
    problems.push(`${role}: upstream infrastructure marked undisclosed but a non-null identity is present`);
  }
  if (!Array.isArray(p?.sharedDependencies) || p.sharedDependencies.some((d) => typeof d !== "string" || d.trim() === "")) {
    problems.push(`${role}: sharedDependencies must be a list of non-empty disclosure strings (empty list = none disclosed)`);
  }
  return problems;
}

/**
 * Evaluate the §10.7 qualification. Missing or unresolvable evidence ⇒
 * fail closed: the secondary may not be used authoritatively; the run
 * proceeds primary-only with all evidence provisional and a high-priority
 * configuration alert (surfaced by the observation result as a required
 * signal — the alert pipeline itself is D6-4).
 */
export async function qualifyProviderIndependence(
  ref: string | null,
  resolver: D6IndependenceResolver | null,
): Promise<D6IndependenceQualification> {
  if (ref === null || ref === "") {
    return {
      qualified: false,
      ref,
      reason: "ref-absent",
      detail:
        "GY_D6_PROVIDER_INDEPENDENCE_REF is unset: dual-provider policy degrades to primary-only-provisional (§10.7; D6-A-11.4). The secondary may not contribute authoritative evidence.",
    };
  }
  if (resolver === null) {
    return {
      qualified: false,
      ref,
      reason: "ref-unresolvable",
      detail:
        "No provider-independence evidence resolver is configured: the owner-recorded qualification cannot be verified (fail closed, §10.7).",
    };
  }
  let record: D6IndependenceRecord | null = null;
  try {
    record = await resolver(ref);
  } catch {
    record = null;
  }
  if (record === null) {
    return {
      qualified: false,
      ref,
      reason: "ref-unresolvable",
      detail: `GY_D6_PROVIDER_INDEPENDENCE_REF "${ref}" could not be resolved to the owner-recorded qualification (fail closed, §10.7).`,
    };
  }
  // ── Completeness first (fail closed): any missing/ill-formed owner
  // evidence means the qualification CANNOT be verified — it is never
  // partially qualified (§10.7, D6-OD-21).
  const incomplete = [
    ...qualificationProblems(record.primary, "primary"),
    ...qualificationProblems(record.secondary, "secondary"),
  ];
  if (incomplete.length > 0) {
    return {
      qualified: false,
      ref,
      reason: "record-incomplete",
      detail: `provider-independence record is incomplete or ill-formed — fail closed (§10.7, D6-OD-21): ${incomplete.join("; ")}.`,
    };
  }
  if (normIdentity(record.primary.organization) === normIdentity(record.secondary.organization)) {
    return {
      qualified: false,
      ref,
      reason: "same-organization",
      detail:
        "Provider-independence records name the SAME organization: two endpoints of one operator do not qualify (D6-A-11.3); dual-provider policy degrades to primary-only-provisional.",
    };
  }
  // D6-OD-21: DISTINCT administrative control is required — the operating
  // organizations differing is necessary but not sufficient.
  if (
    normIdentity(record.primary.administrativeControl) ===
    normIdentity(record.secondary.administrativeControl)
  ) {
    return {
      qualified: false,
      ref,
      reason: "same-administrative-control",
      detail:
        "Provider-independence records name the SAME administrative-control identity: D6-OD-21 requires distinct administrative control; dual-provider policy degrades to primary-only-provisional.",
    };
  }
  // §10.7 item 1(b): distinct upstream/backing infrastructure is required
  // WHERE KNOWABLE — if both providers disclose an upstream identity and the
  // identities match, the two endpoints share one backend (zero fault
  // diversity) and do not qualify.
  if (
    record.primary.upstreamDisclosure === "disclosed" &&
    record.secondary.upstreamDisclosure === "disclosed" &&
    normIdentity(record.primary.upstreamInfrastructure ?? "") ===
      normIdentity(record.secondary.upstreamInfrastructure ?? "")
  ) {
    return {
      qualified: false,
      ref,
      reason: "shared-infrastructure",
      detail:
        "Both providers disclose the SAME upstream/backing infrastructure identity — no fault diversity (§10.7 item 1b); dual-provider policy degrades to primary-only-provisional.",
    };
  }
  // §10.7 item 1(c): a dependency disclosed by BOTH providers (same cloud
  // region, same fronting load-balancer, same archival backend…) is knowable
  // shared infrastructure — recorded, and disqualifying in the fail-closed
  // direction (it is never silently presented as eliminated).
  const shared = record.primary.sharedDependencies.filter((d) =>
    record.secondary.sharedDependencies.some((s) => normIdentity(s) === normIdentity(d)),
  );
  if (shared.length > 0) {
    return {
      qualified: false,
      ref,
      reason: "shared-infrastructure",
      detail: `Both providers disclose the same shared dependency(ies): ${shared.join(", ")} — knowable shared infrastructure (§10.7 item 1c); dual-provider policy degrades to primary-only-provisional.`,
    };
  }
  return { qualified: true, ref, record };
}

// ---------------------------------------------------------------------------
// Scope binding (§10.4 — reconciled before any classification)
// ---------------------------------------------------------------------------

/**
 * The inventory-scope fields D6-2 binds identity against (§7.3). The values
 * are injected from the approved-inventory input; D6-2 never invents or
 * extends them.
 */
export interface D6InventoryScope {
  cluster: string;
  pool_address: string;
  lp_mint: string;
  gravevault_program_id: string;
  expected_amm_program_id: string;
}

export type D6ScopeBindingResult =
  | { ok: true }
  | { ok: false; field: keyof D6InventoryScope | "gravevault-vs-amm"; detail: string };

/**
 §10.4: inventory scope `gravevault_program_id` = configured
 * `GY_D6_GRAVEVAULT_PROGRAM_ID` (and eventually = on-chain owner of every
 * read account — enforced per account in observation.ts). Artifact/registry
 * AMM bindings are enforced in reconcile.ts against the CHAIN-READ value.
 * Any ambiguity or mismatch here ⇒ the run refuses (fail closed).
 */
export function bindIdentityToScope(
  config: {
    cluster: string;
    gravevaultProgramId: string;
    expectedAmmProgramId: string | null;
    poolAddress: string;
    lpMint: string;
  },
  scope: D6InventoryScope | null,
): D6ScopeBindingResult {
  if (scope === null) {
    return { ok: false, field: "cluster", detail: "no inventory scope available (inventory missing or rejected) — identity binding cannot be established (fail closed)" };
  }
  const checks: Array<[keyof D6InventoryScope, string, string, string]> = [
    ["cluster", scope.cluster, config.cluster, "cluster"],
    ["pool_address", scope.pool_address, config.poolAddress, "pool address"],
    ["lp_mint", scope.lp_mint, config.lpMint, "LP mint"],
    ["gravevault_program_id", scope.gravevault_program_id, config.gravevaultProgramId, "GraveVault program id"],
  ];
  for (const [field, scopeValue, configValue, label] of checks) {
    if (scopeValue !== configValue) {
      return {
        ok: false,
        field,
        detail: `inventory scope ${label} (${scopeValue}) ≠ configured ${label} (${configValue}) — refuse to run (§7.4/§10.4)`,
      };
    }
  }
  // The optional AMM pin is a CROSS-CHECK only: when the inventory pins one,
  // the configured pin (if set) must agree; the authoritative AMM comparison
  // is artifact ↔ chain-read registry field (reconcile.ts).
  if (scope.expected_amm_program_id !== "" && config.expectedAmmProgramId !== null) {
    if (scope.expected_amm_program_id !== config.expectedAmmProgramId) {
      return {
        ok: false,
        field: "expected_amm_program_id",
        detail: `inventory AMM pin (${scope.expected_amm_program_id}) ≠ configured AMM pin (${config.expectedAmmProgramId}) — refuse to run (§10.4)`,
      };
    }
  }
  return { ok: true };
}
