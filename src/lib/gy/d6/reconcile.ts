// D6-2 — artifact reconciliation: dimension 2 of the two-dimension evidence
// model (GY-D6-SPEC-002 v1.16-draft §8.1 dimension 2, §10.2–§10.4, §11).
//
// INDEPENDENCE RULE (F1, §11.2/§11.3): this module evaluates the SEALED
// distribution side only. Every failure here degrades `artifact_reconciliation`
// — it can NEVER suppress, mute, or downgrade positive ClaimRecord evidence,
// which observation.ts captures independently and first.
//
// REUSE RULE (§6.2): the existing claims stack is the foundation and must
// not be forked. The transport, stable-pointer resolution, schema gate,
// integrity gate, leaf lookup, and Merkle verification are the EXISTING
// modules (`claimsSource`, `claimsStablePointerResolver`, `claimsContract`,
// vendored SDK `merkle`) — invoked verbatim. This module maps their
// four-state envelope onto the §8.1 dimension-2 vocabulary and applies the
// D6 identity rules (pool/LP-mint binding §10.4, AMM chain-read binding
// §10.2, D5 sink gate §11.5).
//
// READ-ONLY: no artifact regeneration, mutation, or write of any kind.

import {
  entryForWallet,
  entryProofVerifies,
  type DistributionArtifact,
  type DistributionEntry,
} from "../claimsContract";
import { resolveClaimsSource, type ClaimsSourceDeps, type ClaimsSourceEnv } from "../claimsSource";
import { effectiveClaimsState, type ClaimsTransportPayload } from "../claimsTransport";
import type { D6ReasonCode } from "./observation";

// §8.1 dimension 2 values (+ not-evaluated: the caller did not request
// reconciliation at all; the value rides on the observation model as NULL
// knowledge, never as a fact).
export type D6ArtifactReconciliationStatus =
  | "verified"
  | "unavailable"
  | "stale"
  | "corrupt"
  | "mismatch"
  | "d5-gated"
  | "not-evaluated";

export interface D6ArtifactReconciliation {
  status: D6ArtifactReconciliationStatus;
  /** §8.5 machine-readable reason (null when verified / not-evaluated). */
  reasonCode: D6ReasonCode | null;
  reasonDetail: string | null;
  /** Sink-bearing artifact (exclusions / governed sink ledger present). */
  sinkBearing: boolean | null;
  /** §11.5 gate state; null when the artifact was not usable. */
  d5Gate: { required: boolean; satisfied: boolean; ref: string | null } | null;
  /** Leaf membership in the validated artifact (null when unknown). */
  leafPresent: boolean | null;
  /** Proof folded to the ON-CHAIN registry root via the canonical SDK (null when n/a). */
  proofVerified: boolean | null;
  /** AMM binding actually evaluated against the chain-read registry value. */
  ammBindingEvaluated: boolean;
  sourceKind: string | null;
  /**
   * D6-4 (§12.5/§12.7; review fix 3): the sha256 digest of the EXACT artifact
   * bytes when the transport recorded one — the §12.5 d5-gated notice's
   * per-artifact-digest dedup identity. null when the source recorded no
   * digest (disclosed on the alert, never guessed).
   */
  artifactSha256?: string | null;
  /**
   * D6-5 remediation (review finding 3, §14.2): the stable-pointer VERSIONED
   * TAG the artifact resolved through — the pointer identity the §14.2
   * display requires next to the digest and the D5-gate status. Null when
   * the source is not the stable-pointer topology (direct path/url sources
   * have no pointer tag — honest "not applicable", never guessed).
   */
  artifactPointerTag?: string | null;
}

/**
 * The on-chain registry context reconciliation needs (from the D6-2
 * observation service — the two dimensions meet only here, never inside the
 * claim-evidence read). `found=false` ⇒ registry-absent; `error != null`
 * ⇒ registry-error; the AMM binding source is `ammProgramId`.
 */
export interface D6ReconciliationRegistryContext {
  found: boolean;
  error: string | null;
  ammProgramId: string | null;
  /** Hex-encoded lpSnapshotMerkleRoot — the on-chain anchor for proof checks. */
  merkleRootHex: string | null;
}

/**
 * §11.5 D5 gate resolver. The ONLY thing that can satisfy the gate is a
 * resolver the OWNER maintains, resolving `GY_D6_D5_ACCEPTANCE_REF` to an
 * owner-recorded operational-acceptance decision. D6-2 ships NO resolver:
 * the default (null) ALWAYS fails closed. Merged PRs, green CI, fixtures,
 * or a successful local test run can never satisfy this gate — they are
 * not owner-recorded operational determinations, and no code path treats
 * them as such (D6-A-2.9).
 */
export type D6D5AcceptanceResolver = (ref: string) => Promise<boolean> | boolean;

export interface D6ReconciliationInput {
  wallet: string;
  /** Claims-source env forwarded VERBATIM to the existing resolver (F01 wiring reused). */
  claimsEnv: ClaimsSourceEnv;
  /** Transport deps (fetch/readFile/statSize/now) — injected, testable. */
  claimsDeps: ClaimsSourceDeps;
  registry: D6ReconciliationRegistryContext | null;
  expectedPoolAddress: string;
  expectedLpMint: string;
  /** Optional cross-check pin (§10.2) — compared against the CHAIN-READ value only. */
  expectedAmmProgramId: string | null;
  d5AcceptanceRef: string | null;
  d5Resolver?: D6D5AcceptanceResolver | null;
}

/**
 * Post-resolution mapping: the EXISTING transport's four-state payload onto
 * the §8.1 dimension-2 vocabulary, plus the D6 identity/D5 gates. Exported
 * so tests can exercise the stale/corrupt/missing mappings with payloads
 * built through the transport's own machinery (effectiveClaimsState), the
 * exact pattern the D4 tests use — no separate staleness logic lives here.
 */
export async function d6ReconciliationFromTransport(
  payload: ClaimsTransportPayload,
  artifact: DistributionArtifact | null,
  input: D6ReconciliationInput,
  // D6-4 (review fix 3): the transport-recorded artifact sha256 (server-side
  // resolution data — ClaimsResolution.artifactSha256; the route envelope is
  // a frozen contract and does not carry it). Defaults to null: existing
  // callers without a digest stay valid and the reconciliation discloses
  // the absence instead of guessing an identity.
  artifactSha256: string | null = null,
): Promise<D6ArtifactReconciliation> {
  const base = {
    sinkBearing: null as boolean | null,
    d5Gate: null as D6ArtifactReconciliation["d5Gate"],
    leafPresent: null as boolean | null,
    proofVerified: null as boolean | null,
    ammBindingEvaluated: false,
    sourceKind: payload.source.kind,
    // D6-4 (review fix 3): the transport-recorded artifact digest rides on
    // EVERY reconciliation outcome (the §12.7 per-artifact-digest notice
    // dedups on it; null is disclosed, never guessed).
    artifactSha256,
  };

  if (payload.artifactState === "missing") {
    return {
      ...base,
      status: "unavailable",
      reasonCode: "artifact-missing",
      reasonDetail: payload.reason ?? "distribution artifact not retrievable",
    };
  }
  if (payload.artifactState === "corrupt") {
    return {
      ...base,
      status: "corrupt",
      reasonCode: "artifact-corrupt",
      reasonDetail: payload.reason ?? "distribution artifact rejected by the fail-closed contract",
    };
  }
  if (payload.artifactState === "stale" || artifact === null) {
    return {
      ...base,
      status: "stale",
      reasonCode: "artifact-stale",
      reasonDetail: payload.reason ?? "distribution artifact outside the freshness budget",
    };
  }
  return evaluateValidArtifact(artifact, input, base);
}

async function evaluateValidArtifact(
  artifact: DistributionArtifact,
  input: D6ReconciliationInput,
  base: {
    sinkBearing: boolean | null;
    d5Gate: D6ArtifactReconciliation["d5Gate"];
    leafPresent: boolean | null;
    proofVerified: boolean | null;
    ammBindingEvaluated: boolean;
    sourceKind: string | null;
  },
): Promise<D6ArtifactReconciliation> {
  // §11.1 step 5a — pool / LP-mint binding vs configured/inventory values.
  if (artifact.poolAddress !== input.expectedPoolAddress || artifact.lpMint !== input.expectedLpMint) {
    return {
      ...base,
      status: "mismatch",
      reasonCode: "artifact-mismatch",
      reasonDetail: `artifact pool/lp_mint (${artifact.poolAddress} / ${artifact.lpMint}) ≠ configured/inventory values (${input.expectedPoolAddress} / ${input.expectedLpMint}) (§10.4)`,
    };
  }

  // Registry context gates proof verification and the AMM binding.
  const registry = input.registry;
  if (registry === null || registry.error !== null) {
    return {
      ...base,
      status: "unavailable",
      reasonCode: "registry-error",
      reasonDetail: registry?.error ?? "no PoolRegistry context from the observation this run",
      sinkBearing: isSinkBearing(artifact),
    };
  }
  if (!registry.found) {
    return {
      ...base,
      status: "unavailable",
      reasonCode: "registry-absent",
      reasonDetail: "PoolRegistry absent on-chain — reconciliation cannot verify leaf/proof (D6-A-3.16)",
      sinkBearing: isSinkBearing(artifact),
    };
  }

  // §11.1 step 5b / §10.2 — AMM identity: artifact amm_program_id must equal
  // the CHAIN-READ registry field; the configured pin (when set) cross-checks
  // the chain value. The chain, not configuration, is the authority.
  base.ammBindingEvaluated = true;
  if (registry.ammProgramId === null) {
    return {
      ...base,
      status: "unavailable",
      reasonCode: "registry-error",
      reasonDetail: "registry context lacks the AMM field — binding not evaluable",
      sinkBearing: isSinkBearing(artifact),
    };
  }
  if (artifact.ammProgramId !== registry.ammProgramId) {
    return {
      ...base,
      status: "mismatch",
      reasonCode: "program-mismatch",
      reasonDetail: `artifact amm_program_id ${artifact.ammProgramId} ≠ chain-read PoolRegistry.ammProgramId ${registry.ammProgramId} (§10.2, D6-A-3.18)`,
      sinkBearing: isSinkBearing(artifact),
    };
  }
  if (input.expectedAmmProgramId !== null && registry.ammProgramId !== input.expectedAmmProgramId) {
    return {
      ...base,
      status: "mismatch",
      reasonCode: "program-mismatch",
      reasonDetail: `chain-read AMM ${registry.ammProgramId} ≠ configured cross-check pin ${input.expectedAmmProgramId} (§10.2)`,
      sinkBearing: isSinkBearing(artifact),
    };
  }

  // §11.1 step 5c — the D5 sink gate (§11.5), fail closed while pending.
  const sinkBearing = isSinkBearing(artifact);
  base.sinkBearing = sinkBearing;
  if (sinkBearing) {
    const satisfied = await evaluateD5Gate(input);
    base.d5Gate = { required: true, satisfied, ref: input.d5AcceptanceRef };
    if (!satisfied) {
      return {
        ...base,
        status: "d5-gated",
        reasonCode: "d5-gate-unsatisfied",
        reasonDetail: input.d5AcceptanceRef === null
          ? "sink-bearing artifact and GY_D6_D5_ACCEPTANCE_REF is unset — D5 operational acceptance pending (§11.5, fail closed)"
          : `sink-bearing artifact and the owner-recorded D5 acceptance reference "${input.d5AcceptanceRef}" could not be verified (§11.5, fail closed)`,
      };
    }
  } else {
    base.d5Gate = { required: false, satisfied: true, ref: input.d5AcceptanceRef };
  }

  // §11.1 steps 7–8 — leaf identification + Merkle verification against the
  // ON-CHAIN sealed root (registry field), via the existing SDK machinery.
  const entry: DistributionEntry | null = entryForWallet(artifact, input.wallet);
  base.leafPresent = entry !== null;
  if (entry === null) {
    // §8.2 wallet-without-leaf row: reconciliation is `verified` with the
    // wallet not in the leaf set — an authoritative fact about membership,
    // not a failure.
    return { ...base, status: "verified", reasonCode: null, reasonDetail: "wallet has no leaf in the validated artifact (wallet-without-leaf context)" };
  }
  const rootHex = registry.merkleRootHex;
  if (rootHex === null) {
    return {
      ...base,
      status: "unavailable",
      reasonCode: "registry-error",
      reasonDetail: "registry context lacks the sealed root — proof not verifiable this run",
    };
  }
  const proofVerified = entryProofVerifies(entry, rootHex);
  base.proofVerified = proofVerified;
  if (!proofVerified) {
    // D6-A-2.6: an invalid proof is a chain-vs-artifact mismatch
    // (§8.5 `proof-failed`); it degrades reconciliation only.
    return {
      ...base,
      status: "mismatch",
      reasonCode: "proof-failed",
      reasonDetail: "leaf proof does not fold to the on-chain sealed root (SDK re-derivation)",
    };
  }
  return { ...base, status: "verified", reasonCode: null, reasonDetail: null };
}

/** §11.5: sink-bearing = exclusions / governed sink ledger present. */
function isSinkBearing(artifact: DistributionArtifact): boolean {
  return artifact.exclusions.length > 0 || artifact.provenance.sinkLedger !== null;
}

/**
 * §11.5 gate evaluation. The ONLY path to `satisfied` runs through the
 * OWNER-maintained resolver over GY_D6_D5_ACCEPTANCE_REF. No ref, no
 * resolver, or a resolver that cannot resolve the reference ⇒ unsatisfied —
 * merged PRs, green CI, fixtures, or local test runs can NEVER satisfy it
 * because nothing in this code base is an owner-recorded decision (D6-A-2.9).
 */
async function evaluateD5Gate(input: D6ReconciliationInput): Promise<boolean> {
  if (input.d5AcceptanceRef === null) return false;
  if (input.d5Resolver === null || input.d5Resolver === undefined) return false;
  try {
    return (await input.d5Resolver(input.d5AcceptanceRef)) === true;
  } catch {
    return false;
  }
}

/**
 * Evaluate dimension 2 for one wallet, end to end. The claim-evidence
 * dimension is never read here — the modules stay independent by
 * construction. Resolution runs through the EXISTING resolver; the payload
 * is then freshness re-evaluated with the transport's own
 * `effectiveClaimsState` at the observation clock before mapping.
 */
export async function evaluateArtifactReconciliation(
  input: D6ReconciliationInput,
): Promise<D6ArtifactReconciliation> {
  let resolution: Awaited<ReturnType<typeof resolveClaimsSource>>;
  try {
    resolution = await resolveClaimsSource(input.claimsEnv, input.claimsDeps);
  } catch (e) {
    return {
      status: "unavailable",
      reasonCode: "artifact-missing",
      reasonDetail: `claims source resolution threw (fail closed): ${e instanceof Error ? e.message : String(e)}`.slice(0, 300),
      sinkBearing: null,
      d5Gate: null,
      leafPresent: null,
      proofVerified: null,
      ammBindingEvaluated: false,
      sourceKind: null,
      artifactSha256: null,
    };
  }
  // Same-shot freshness re-evaluation with the transport's own rule (clock
  // only moves forward — this can downgrade, never upgrade).
  const payload = effectiveClaimsState(resolution.payload, input.claimsDeps.nowMs);
  const reconciliation = await d6ReconciliationFromTransport(
    payload,
    resolution.artifact,
    input,
    resolution.artifactSha256 ?? null,
  );
  // D6-5 (§14.2): the stable-pointer tag rides on the SOURCE URI the resolver
  // served ("repo@versionedTag") — carried through verbatim, never guessed.
  return { ...reconciliation, artifactPointerTag: pointerTagFromSource(payload.source) };
}

/** D6-5 (§14.2): the versioned tag of a stable-pointer source URI, else null. */
export function pointerTagFromSource(source: { kind: string; uri: string | null }): string | null {
  if (source.kind !== "stable-pointer" || source.uri === null) return null;
  const at = source.uri.lastIndexOf("@");
  return at === -1 ? null : source.uri.slice(at + 1);
}
