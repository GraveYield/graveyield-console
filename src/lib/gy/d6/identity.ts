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
//     reference (§10.7, D6-OD-21). Engineering NEVER invents provider
//     organizations, endpoints, or independence claims: where the evidence
//     is absent or unresolvable the dual-provider policy degrades to
//     primary-only-provisional — it never quietly qualifies.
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
 * The owner-recorded qualification record a resolvable
 * `GY_D6_PROVIDER_INDEPENDENCE_REF` must yield. Distinct operating
 * organizations are REQUIRED (§10.7 item 1: two URLs or two API keys of the
 * same operator/back-end do not qualify). Where a provider does not disclose
 * its upstream infrastructure, the record states that fact and independence
 * is asserted at the administrative-control level only — the honesty
 * constraint belongs to the owner record, not to this code.
 */
export interface D6IndependenceRecord {
  primaryOrganization: string;
  secondaryOrganization: string;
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
        | "same-organization"; // D6-A-11.3: records name the same organization
      detail: string;
    };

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
  if (record.primaryOrganization === record.secondaryOrganization) {
    return {
      qualified: false,
      ref,
      reason: "same-organization",
      detail:
        "Provider-independence records name the SAME organization: two endpoints of one operator do not qualify (D6-A-11.3); dual-provider policy degrades to primary-only-provisional.",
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
