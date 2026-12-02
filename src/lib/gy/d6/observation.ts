// D6-2 — the read-only claim-observation service
// (GY-D6-SPEC-002 v1.16-draft §8.1 dimension 1, §8.4, §9, §11.3).
//
// WHAT IT IS: per wallet, per run — the finalized batched ClaimRecord +
// PoolRegistry read across the configured providers, with §8.4 record
// validation, §9.3 freshness probes, §9.8 every-run genesis verification,
// and the §9.4 disagreement/preservation rules. The service produces
// EVIDENCE (per-provider observation rows + run meta); it never classifies
// (classify.ts composes §8.2) and never persists (D6-3 store).
//
// WHAT IT IS NOT: it makes no on-chain write (the injected D6Rpc surface
// exposes only the four read methods); it holds no signer; it never imports
// an instruction or transaction builder; artifact reconciliation is NOT part
// of the claim-evidence read (§11.3 Clarification B — the claim read is
// dispatched first and independently; reconcile.ts evaluates dimension 2
// separately and its failures can never suppress what is captured here).
//
// THE TRICHOTOMY (§8.1): every read ends in exactly one of
//   record-present    — ClaimRecord PDA exists at a validated finalized read
//                       (derivation, owner, discriminator, fields all pass)
//   record-absent     — the same validated read class shows the PDA does not
//                       exist (an absence — never an error, never stale)
//   record-unavailable— the read failed, timed out, was stale, identity-
//                       failed, or could not be validated (NO conclusion)
// A failed read is never interpreted as absent; an invalid account (wrong
// owner / bad discriminator / bad fields) is neither present nor absent.

import { decodeClaimRecord, decodePoolRegistry, type ClaimRecord, type PoolRegistry } from "../vendor/graveyield-sdk/accountDecoders";
import {
  D6_HEAD_LAG_TOLERANCE_SLOTS,
  type D6ObservationConfig,
} from "./config";
import {
  deriveObservationPdas,
  qualifyProviderIndependence,
  verifyProviderGenesis,
  type D6GenesisCheck,
  type D6IndependenceQualification,
  type D6IndependenceResolver,
  type D6ProviderRole,
} from "./identity";
import { D6RpcError, type D6AccountView, type D6Rpc } from "./rpc";

// ---------------------------------------------------------------------------
// Reason vocabulary — §8.5, closed (extensible only by spec amendment)
// ---------------------------------------------------------------------------

export const D6_REASON_CODES = [
  "artifact-missing",
  "artifact-stale",
  "artifact-corrupt",
  "artifact-mismatch",
  "d5-gate-unsatisfied",
  "registry-absent",
  "registry-error",
  "registry-mismatch",
  "claim-record-error",
  "no-leaf",
  "proof-failed",
  "rpc-timeout",
  "rpc-unavailable",
  "rpc-stale-context",
  "rpc-provider-disagreement",
  "rpc-batch-unavailable",
  "cluster-mismatch",
  "program-mismatch",
  "inventory-rejected",
  "inventory-stale",
  "inventory-missing",
  "decode-failure",
  "record-without-leaf-anomaly",
] as const;

export type D6ReasonCode = (typeof D6_REASON_CODES)[number];

// ---------------------------------------------------------------------------
// Evidence types
// ---------------------------------------------------------------------------

export type D6ClaimEvidenceValue = "record-present" | "record-absent" | "record-unavailable";
export type D6EvidenceClass = "authoritative" | "provisional";
export type D6ResponseStatus =
  | "ok"
  | "timeout"
  | "error"
  | "stale"
  | "below_min_context"
  | "batch_unavailable";
export type D6FreshnessStatus = "eligible" | "freshness-suspect" | "unavailable";

/**
 * Decoded PoolRegistry fields the observation carries for identity binding
 * (§10.2: the AMM program id is the registry DATA field — the authoritative
 * AMM source) and for §8.4 anomaly evaluation.
 */
export interface D6RegistryObservation {
  pda: string;
  found: boolean;
  /** GraveVault-owner + discriminator + layout + field validation (§8.4-equivalent). */
  status: "validated" | "absent" | "program-mismatch" | "decode-failure" | "field-mismatch";
  errorDetail: string | null;
  decoded: {
    ammProgramId: string;
    poolAddress: string;
    salvor: string;
    lpSnapshotMerkleRootHex: string;
    lpTotalSupplyAtSnapshot: string;
    lpHolderPoolTotalLamports: string;
    lpHolderPoolClaimedLamports: string;
    salvagedAtSlot: string;
    salvagedAtTs: string;
  } | null;
}

/** §8.4 record validation — every check recorded, none referencing the artifact. */
export interface D6RecordValidation {
  pda: string;
  derivationMatches: boolean;
  ownerMatches: boolean;
  discriminatorOk: boolean;
  decodedOk: boolean;
  poolFieldMatches: boolean | null;
  holderFieldMatches: boolean | null;
  /** `amount_lamports == 0` is EXPLICITLY VALID evidence (§8.4 — init-once record). */
  amountLamports: string | null;
  lpBalanceAtSnapshot: string | null;
  claimedAtSlot: string | null;
  claimedAtTs: string | null;
  /**
   * §8.4 anomalies: implausible-but-decodable fields (amount > registry
   * total; claimed_at_slot < registry.salvaged_at_slot). Recorded as flags —
   * they NEVER erase `record-present` or downgrade a claimed classification.
   */
  anomalies: string[];
}

/**
 * ONE row per (wallet × provider × attempt): the atomic evidence unit
 * (§13.2 `d6_observations` shape, library-level). Provider identity, genesis
 * hash, probe/min/context slots, batch-availability, and the evidence class
 * ride on every row so no classification can ever lack a same-run identity
 * trail (D6-A-3.26).
 */
export interface D6ProviderObservation {
  wallet: string;
  role: D6ProviderRole;
  /** URL minus credentials (§9.4) — recorded per row. */
  providerId: string;
  /** The genesis hash observed in THIS run (§9.8 — per-row identity stamp). */
  genesisHash: string | null;
  genesisStatus: D6GenesisCheck["status"];
  changedFromPrevious: boolean | null;
  commitment: "finalized";
  probeSlot: number | null;
  minContextSlot: number | null;
  /** The shared batch context slot — the observation's slot (§9.2). */
  contextSlot: number | null;
  /** FALSE = the fallback path (separate calls; never one atomic snapshot). */
  sharedBatch: boolean;
  responseStatus: D6ResponseStatus;
  evidenceClass: D6EvidenceClass;
  claimEvidence: D6ClaimEvidenceValue;
  reasonCode: D6ReasonCode | null;
  reasonDetail: string | null;
  registry: D6RegistryObservation | null;
  /** Non-null only when claimEvidence is `record-present`. */
  record: D6RecordValidation | null;
  /** The inventory version the observation was made under (§8.6 rotation). */
  inventoryId: string | null;
  observedAtUnixMs: number;
}

export interface D6ProviderFreshness {
  role: D6ProviderRole;
  probeSlot: number | null;
  status: D6FreshnessStatus;
}

/**
 * Required alert signals preserved on the observation result. D6-2 does NOT
 * deliver alerts (D6-4); it preserves the signals with their dedup hints so
 * the alert pipeline can never lose the claim signal inside a provider-fault
 * event (§9.4 items 2–3: independent rows, independent dedup keys).
 */
export interface D6AlertSignal {
  kind:
    | "claim-evidence"
    | "provider-disagreement"
    | "provider-identity-failure"
    | "provider-freshness"
    | "configuration"
    | "critical-claim";
  priority: "critical" | "high" | "warning" | "info";
  /** Hint for the alert pipeline's dedup key (wallet/provider/window). */
  dedupHint: string;
  detail: string;
}

export interface D6ObservationRunResult {
  wallet: string;
  /** Per-provider rows, in requested provider order. */
  observations: D6ProviderObservation[];
  freshness: D6ProviderFreshness[];
  /** |probe_primary − probe_secondary| (§9.3 Measurement 1); null when unmeasurable. */
  headLag: number | null;
  genesis: D6GenesisCheck[];
  independence: D6IndependenceQualification | null;
  inventoryId: string | null;
  /** §9.8: primary genesis failure aborts the run — zero accepted observations. */
  aborted: { reasonCode: D6ReasonCode; detail: string } | null;
  /** `relative-only` — no absolute freshness anchor exists (§9.3, D6-OD-23). */
  freshnessAssurance: "relative-only";
  observedAtUnixMs: number;
  requiredSignals: D6AlertSignal[];
}

export interface D6ProviderInput {
  role: D6ProviderRole;
  rpc: D6Rpc;
  /** URL minus credentials — recorded on every row (§9.4). */
  providerId: string;
}

export interface D6ObservationDeps {
  config: D6ObservationConfig;
  wallet: string;
  providers: D6ProviderInput[];
  /** Previously recorded genesis hash per provider (§9.8 change detection). */
  previousGenesisHashes?: Partial<Record<D6ProviderRole, string>>;
  /** §10.7 qualification resolver — null ⇒ unqualified (fail closed). */
  independenceResolver?: D6IndependenceResolver | null;
  /** The inventory version this run observes under (injected; never invented). */
  inventoryId?: string | null;
  clock: () => number;
  /**
   * D6-3 §19.1 injection — shared per-attempt probes issued ONCE per
   * run-attempt by the runner (§19.1 call pattern: 4 shared requests per
   * attempt, not per wallet). When provided, the observation CONSUMES these
   * instead of re-issuing; when absent (all D6-2 tests and single-wallet
   * callers), behavior is exactly as before and probes/genesis checks are
   * issued per call. The freshness/identity VALIDATION logic is identical on
   * both paths.
   */
  precomputedGenesis?: D6GenesisCheck[];
  precomputedFreshness?: D6ProviderFreshness[];
  headLag?: number | null;
}

/** Provider identity = URL minus credentials (§9.4). */
export function redactProviderId(url: URL): string {
  const clean = new URL(url.toString());
  clean.username = "";
  clean.password = "";
  clean.search = "";
  clean.hash = "";
  return clean.toString().replace(/\/$/, "");
}

function baseObservation(
  deps: D6ObservationDeps,
  provider: D6ProviderInput,
  now: number,
): D6ProviderObservation {
  return {
    wallet: deps.wallet,
    role: provider.role,
    providerId: provider.providerId,
    genesisHash: null,
    genesisStatus: "unavailable",
    changedFromPrevious: null,
    commitment: "finalized",
    probeSlot: null,
    minContextSlot: null,
    contextSlot: null,
    sharedBatch: true,
    responseStatus: "error",
    evidenceClass: "provisional",
    claimEvidence: "record-unavailable",
    reasonCode: "rpc-unavailable",
    reasonDetail: null,
    registry: null,
    record: null,
    inventoryId: deps.inventoryId ?? null,
    observedAtUnixMs: now,
  };
}

function rpcErrorToStatus(e: unknown): { responseStatus: D6ResponseStatus; reasonCode: D6ReasonCode; detail: string } {
  if (e instanceof D6RpcError) {
    if (e.kind === "timeout") {
      return { responseStatus: "timeout", reasonCode: "rpc-timeout", detail: e.message };
    }
    if (e.kind === "stale") {
      // §9.3 Measurement 2: a response served below the provider's own probe.
      return { responseStatus: "below_min_context", reasonCode: "rpc-stale-context", detail: e.message };
    }
    return { responseStatus: "error", reasonCode: "rpc-unavailable", detail: e.message };
  }
  const msg = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
  return { responseStatus: "error", reasonCode: "rpc-unavailable", detail: msg.slice(0, 300) };
}

// ---------------------------------------------------------------------------
// Account validation (§8.4 — GraveVault owner, discriminator, layout, fields)
// ---------------------------------------------------------------------------

type RegistryValidation =
  | { kind: "validated"; registry: PoolRegistry }
  | { kind: "absent" }
  | { kind: "program-mismatch"; owner: string }
  | { kind: "decode-failure"; detail: string }
  | { kind: "field-mismatch"; detail: string };

function validateRegistryAccount(
  account: D6AccountView,
  expectedPda: string,
  config: D6ObservationConfig,
): RegistryValidation {
  if (account.owner !== config.gravevaultProgramId) {
    // §8.4 step 2 / D6-A-5.3: wrong owner ⇒ program-mismatch; NEVER decoded.
    return { kind: "program-mismatch", owner: account.owner };
  }
  let registry: PoolRegistry;
  try {
    registry = decodePoolRegistry(account.data);
  } catch (e) {
    return { kind: "decode-failure", detail: e instanceof Error ? e.message : String(e) };
  }
  if (registry.poolAddress.toBase58() !== config.poolAddress) {
    return {
      kind: "field-mismatch",
      detail: `PoolRegistry.pool_address ${registry.poolAddress.toBase58()} ≠ configured pool ${config.poolAddress}`,
    };
  }
  return { kind: "validated", registry };
}

type RecordValidationResult =
  | { kind: "absent" }
  | { kind: "program-mismatch"; owner: string }
  | { kind: "decode-failure"; detail: string }
  | { kind: "field-mismatch"; detail: string }
  | { kind: "validated"; record: ClaimRecord; anomalies: string[] };

function validateRecordAccount(
  account: D6AccountView,
  expectedPda: string,
  wallet: string,
  config: D6ObservationConfig,
  registry: RegistryValidation,
): RecordValidationResult {
  if (account.owner !== config.gravevaultProgramId) {
    return { kind: "program-mismatch", owner: account.owner };
  }
  let record: ClaimRecord;
  try {
    record = decodeClaimRecord(account.data);
  } catch (e) {
    return { kind: "decode-failure", detail: e instanceof Error ? e.message : String(e) };
  }
  if (record.poolAddress.toBase58() !== config.poolAddress) {
    return {
      kind: "field-mismatch",
      detail: `ClaimRecord.pool_address ${record.poolAddress.toBase58()} ≠ configured pool ${config.poolAddress}`,
    };
  }
  if (record.lpHolder.toBase58() !== wallet) {
    return {
      kind: "field-mismatch",
      detail: `ClaimRecord.lp_holder ${record.lpHolder.toBase58()} ≠ observed wallet ${wallet}`,
    };
  }
  // §8.4 anomalies — recorded as flags, never evidence erasers. They require
  // a validated registry for context; without one they are simply skipped.
  const anomalies: string[] = [];
  if (registry.kind === "validated") {
    if (record.amountLamports > registry.registry.lpHolderPoolTotalLamports) {
      anomalies.push("amount_lamports > registry.lp_holder_pool_total_lamports");
    }
    if (record.claimedAtSlot < registry.registry.salvagedAtSlot) {
      anomalies.push("claimed_at_slot < registry.salvaged_at_slot");
    }
  }
  // `amount_lamports == 0` is explicitly VALID (§8.4) — no anomaly, no filter.
  return { kind: "validated", record, anomalies };
}

// ---------------------------------------------------------------------------
// The service
// ---------------------------------------------------------------------------

/**
 * Observe one wallet's ClaimRecord/PoolRegistry state across the configured
 * providers, per §9. Every provider row carries its full identity and
 * context metadata; the caller (runner, or the classification composer's
 * caller) decides composition. No artifact is consulted (§11.3).
 */
export async function observeWalletClaimEvidence(deps: D6ObservationDeps): Promise<D6ObservationRunResult> {
  const now = deps.clock();
  const signals: D6AlertSignal[] = [];
  const { config } = deps;

  // ── §10.7 provider independence (before any authoritative use of the secondary)
  const secondaryConfigured = deps.providers.some((p) => p.role === "secondary");
  const independence = secondaryConfigured
    ? await qualifyProviderIndependence(config.providerIndependenceRef, deps.independenceResolver ?? null)
    : null;
  if (independence !== null && !independence.qualified) {
    signals.push({
      kind: "configuration",
      priority: "high",
      dedupHint: "provider-independence",
      detail: independence.detail,
    });
  }

  // ── §9.8 every-run genesis verification (both providers, no cache)
  // D6-3 §19.1: when the runner supplies the shared per-attempt genesis
  // checks, consume them; otherwise issue them here (unchanged behavior).
  const genesisChecks: D6GenesisCheck[] = deps.precomputedGenesis
    ? deps.precomputedGenesis
    : await Promise.all(
        deps.providers.map((provider) =>
          verifyProviderGenesis(
            provider.rpc,
            config.expectedGenesisHash,
            provider.role,
            deps.previousGenesisHashes?.[provider.role] ?? null,
          ),
        ),
      );
  const genesisByRole = new Map(genesisChecks.map((g) => [g.role, g]));

  // Primary genesis failure aborts the run (§9.8/§10.5): zero accepted
  // observations. Identity-failure rows are still recorded honestly.
  const primaryGenesis = genesisByRole.get("primary");
  const primaryIdentityDead =
    primaryGenesis === undefined ||
    primaryGenesis.status === "mismatch" ||
    primaryGenesis.status === "unavailable" ||
    primaryGenesis.changedFromPrevious === true;
  if (primaryIdentityDead) {
    for (const g of genesisChecks) {
      signals.push({
        kind: "provider-identity-failure",
        priority: g.role === "primary" ? "critical" : "high",
        dedupHint: `genesis:${g.role}`,
        detail:
          g.role === "primary"
            ? `primary genesis check failed (status=${g.status}, observed=${g.observed ?? "n/a"}): run aborted, zero observations accepted (§9.8/§10.5)`
            : `secondary genesis check failed (status=${g.status})`,
      });
    }
    const observations = deps.providers.map((provider) => {
      const row = baseObservation(deps, provider, now);
      const g = genesisByRole.get(provider.role);
      row.genesisHash = g?.observed ?? null;
      row.genesisStatus = g?.status ?? "unavailable";
      row.changedFromPrevious = g?.changedFromPrevious ?? null;
      row.responseStatus = "error";
      row.evidenceClass = "provisional";
      row.claimEvidence = "record-unavailable";
      row.reasonCode = "cluster-mismatch";
      row.reasonDetail = "provider identity not verified this run — no observation accepted (§9.8)";
      return row;
    });
    return {
      wallet: deps.wallet,
      observations,
      freshness: deps.providers.map((p) => ({ role: p.role, probeSlot: null, status: "unavailable" })),
      headLag: null,
      genesis: genesisChecks,
      independence,
      inventoryId: deps.inventoryId ?? null,
      aborted: {
        reasonCode: "cluster-mismatch",
        detail: "primary provider identity not verified (genesis mismatch/unavailable/changed) — run aborted (§9.8, §10.5)",
      },
      freshnessAssurance: "relative-only",
      observedAtUnixMs: now,
      requiredSignals: signals,
    };
  }
  if (genesisChecks.some((g) => g.role === "secondary" && (g.status !== "verified" || g.changedFromPrevious === true))) {
    signals.push({
      kind: "provider-identity-failure",
      priority: genesisChecks.some((g) => g.role === "secondary" && g.changedFromPrevious === true) ? "critical" : "high",
      dedupHint: "genesis:secondary",
      detail: "secondary provider identity not verified this run — its evidence is provisional and cannot participate in authoritative agreement (§9.8)",
    });
  }

  // ── §9.3 Measurement 1 — finalized-head probes (back-to-back)
  // D6-3 §19.1: when the runner supplies the shared per-attempt probes, the
  // slot values and headLag are consumed as given; otherwise they are issued
  // here (unchanged behavior).
  const probes = new Map<D6ProviderRole, number | null>();
  if (deps.precomputedFreshness) {
    for (const f of deps.precomputedFreshness) probes.set(f.role, f.probeSlot);
  } else {
    for (const provider of deps.providers) {
      try {
        probes.set(provider.role, await provider.rpc.getSlotFinalized());
      } catch {
        probes.set(provider.role, null);
      }
    }
  }
  const primaryProbe = probes.get("primary") ?? null;
  const secondaryProbe = probes.get("secondary") ?? null;
  let headLag: number | null =
    deps.precomputedFreshness ? (deps.headLag ?? null) : null;
  if (!deps.precomputedFreshness && primaryProbe !== null && secondaryProbe !== null) {
    headLag = Math.abs(primaryProbe - secondaryProbe);
  }
  const freshness: D6ProviderFreshness[] = [];
  for (const provider of deps.providers) {
    const probe = probes.get(provider.role) ?? null;
    let status: D6FreshnessStatus;
    if (probe === null) {
      status = "unavailable";
    } else if (deps.providers.length === 2 && headLag !== null && headLag > D6_HEAD_LAG_TOLERANCE_SLOTS) {
      // §9.3: the provider with the LOWER head is freshness-suspect this run.
      const isLowerHead =
        (provider.role === "primary" && primaryProbe !== null && secondaryProbe !== null && primaryProbe < secondaryProbe) ||
        (provider.role === "secondary" && primaryProbe !== null && secondaryProbe !== null && secondaryProbe < primaryProbe);
      status = isLowerHead ? "freshness-suspect" : "eligible";
    } else {
      status = "eligible";
    }
    freshness.push({ role: provider.role, probeSlot: probe, status });
    if (status === "freshness-suspect") {
      signals.push({
        kind: "provider-freshness",
        priority: "high",
        dedupHint: `freshness:${provider.role}`,
        detail: `provider ${provider.role} finalized head is ${headLag} slots behind its peer (tolerance ${D6_HEAD_LAG_TOLERANCE_SLOTS}) — provisional this run (§9.3)`,
      });
    }
  }
  const anyProbeUnavailable = freshness.some((f) => f.status === "unavailable");
  if (anyProbeUnavailable) {
    signals.push({
      kind: "provider-freshness",
      priority: "warning",
      dedupHint: "probe:unavailable",
      detail: "finalized-head probe failed for at least one provider — ALL evidence this run is provisional (§9.3 consequences)",
    });
  }

  // ── Run-level dual-provider readiness (§1.4 decision 2 / §9.1 F2 / §10.7).
  // A row may carry `evidence_class = 'authoritative'` ONLY when this run
  // actually has a verified, independence-qualified secondary provider.
  // Without one, the primary read IS a primary-only read — provisional
  // forever by §1.4 — and §10.7 says an independence-unqualified run
  // "proceeds primary-only with all evidence provisional". This limitation
  // is stamped on the observation row itself (§13.2 `evidence_class`), NOT
  // deferred to the composer: D6-3 will persist these rows, and a persisted
  // `authoritative` single-provider absence would leave misleading evidence
  // in the monitoring history even though the current composer refuses it.
  // Note §8.1: `claim_evidence` stays `record-absent` for a successful
  // single-provider absence read — the trichotomy records the chain fact
  // ("an absence, never an error, never a stale response"); the authority
  // limitation lives in `evidence_class`. Relabeling it `record-unavailable`
  // ("no conclusion of any kind") would erase real positive evidence (§9.4)
  // and conflate a successful read with a failed one.
  const secondaryProvider = deps.providers.find((p) => p.role === "secondary");
  const secondaryGenesis = secondaryProvider === undefined ? undefined : genesisByRole.get("secondary");
  const secondaryReady =
    secondaryProvider !== undefined &&
    secondaryGenesis !== undefined &&
    secondaryGenesis.status === "verified" &&
    secondaryGenesis.changedFromPrevious !== true &&
    independence !== null &&
    independence.qualified;

  // ── Batch reads (§9.2: both PDAs in ONE getMultipleAccounts at finalized)
  const pdas = deriveObservationPdas(config.gravevaultProgramId, config.poolAddress, deps.wallet);
  const batchKeys = [pdas.claimRecordPda, pdas.poolRegistryPda];

  const observations: D6ProviderObservation[] = [];
  for (const provider of deps.providers) {
    const row = baseObservation(deps, provider, deps.clock());
    const g = genesisByRole.get(provider.role);
    row.genesisHash = g?.observed ?? null;
    row.genesisStatus = g?.status ?? "unavailable";
    row.changedFromPrevious = g?.changedFromPrevious ?? null;
    const probe = probes.get(provider.role) ?? null;
    row.probeSlot = probe;
    row.minContextSlot = probe;

    const identityOk = g !== undefined && g.status === "verified" && g.changedFromPrevious !== true;
    const freshnessStatus = freshness.find((f) => f.role === provider.role)?.status ?? "unavailable";
    const independenceBlocksSecondary = provider.role === "secondary" && independence !== null && !independence.qualified;

    if (probe === null) {
      row.responseStatus = "error";
      row.claimEvidence = "record-unavailable";
      row.reasonCode = "rpc-unavailable";
      row.reasonDetail = "finalized-head probe failed — no minContextSlot anchor for this provider this run (§9.3)";
      observations.push(row);
      continue;
    }

    let batch: { contextSlot: number; values: Array<D6AccountView | null> } | null = null;
    let readError: { responseStatus: D6ResponseStatus; reasonCode: D6ReasonCode; detail: string } | null = null;
    try {
      batch = await provider.rpc.getMultipleAccountsFinalized(batchKeys, probe);
      // §9.2: the client re-checks context.slot ≥ min_context_slot on EVERY
      // response regardless of provider-side enforcement (Measurement 2).
      if (batch.contextSlot < probe) {
        readError = {
          responseStatus: "below_min_context",
          reasonCode: "rpc-stale-context",
          detail: `provider served the batch at slot ${batch.contextSlot} below its own probe ${probe} — rejected (§9.3 Measurement 2)`,
        };
        batch = null;
      } else if (batch.values.length !== batchKeys.length) {
        // Provider did not serve both PDAs in one batch ⇒ §9.2 fallback.
        batch = null;
        readError = { responseStatus: "batch_unavailable", reasonCode: "rpc-batch-unavailable", detail: "provider did not return the full batch — falling back to separate reads (downgraded)" };
      }
    } catch (e) {
      readError = rpcErrorToStatus(e);
    }

    if (batch === null) {
      if (readError !== null && readError.responseStatus === "batch_unavailable") {
        // §9.2 fallback — separate calls, never one atomic snapshot,
        // ALWAYS non-authoritative (provisional + rpc-batch-unavailable).
        const [recordRes, registryRes] = await Promise.allSettled([
          provider.rpc.getAccountFinalized(batchKeys[0], probe),
          provider.rpc.getAccountFinalized(batchKeys[1], probe),
        ]);
        row.sharedBatch = false;
        row.evidenceClass = "provisional";
        if (recordRes.status === "rejected" || registryRes.status === "rejected") {
          const err: unknown =
            recordRes.status === "rejected"
              ? recordRes.reason
              : registryRes.status === "rejected"
                ? registryRes.reason
                : new Error("fallback read rejected without a reason");
          const mapped = rpcErrorToStatus(err);
          row.responseStatus = mapped.responseStatus;
          row.claimEvidence = "record-unavailable";
          row.reasonCode = mapped.reasonCode;
          row.reasonDetail = `fallback read failed: ${mapped.detail}`;
          observations.push(row);
          continue;
        }
        const rec = recordRes.value;
        const reg = registryRes.value;
        if (rec === null || reg === null) {
          // Response-level failure (no servable response object at all) —
          // NOT an account absence, which is legal evidence below.
          row.responseStatus = "error";
          row.claimEvidence = "record-unavailable";
          row.reasonCode = "rpc-batch-unavailable";
          row.reasonDetail = "fallback read returned no servable response";
          observations.push(row);
          continue;
        }
        if (rec.contextSlot < probe || reg.contextSlot < probe) {
          row.responseStatus = "below_min_context";
          row.claimEvidence = "record-unavailable";
          row.reasonCode = "rpc-stale-context";
          row.reasonDetail = "fallback response served below the provider's own probe — rejected (§9.3)";
          observations.push(row);
          continue;
        }
        row.contextSlot = Math.max(rec.contextSlot, reg.contextSlot);
        const registryValidation =
          reg.account === null
            ? ({ kind: "absent" } as RegistryValidation)
            : validateRegistryAccount(reg.account, pdas.poolRegistryPda, config);
        const recordValidationResult =
          rec.account === null
            ? ({ kind: "absent" } as RecordValidationResult)
            : validateRecordAccount(rec.account, pdas.claimRecordPda, deps.wallet, config, registryValidation);
        applyValidations(row, registryValidation, recordValidationResult, deps.wallet, pdas);
        // Fallback evidence stays provisional even when the decode succeeded.
        row.evidenceClass = "provisional";
        // The fallback's reason stays `rpc-batch-unavailable` (the
        // non-authoritative marker) even over a legal absence; the
        // registry-absent context is re-stamped into the detail.
        row.responseStatus = "batch_unavailable";
        row.reasonCode = "rpc-batch-unavailable";
        row.reasonDetail =
          reg.account === null
            ? "ClaimRecord absent AND PoolRegistry absent (fallback reads) — provisional, never authoritative (D6-A-3.16)"
            : row.claimEvidence === "record-absent"
              ? "ClaimRecord absent under fallback reads — provisional, never authoritative (§9.2)"
              : `fallback reads carried ${row.claimEvidence} — provisional, never authoritative (§9.2)`;
        observations.push(row);
        continue;
      }
      row.responseStatus = readError?.responseStatus ?? "error";
      row.claimEvidence = "record-unavailable";
      row.reasonCode = readError?.reasonCode ?? "rpc-unavailable";
      row.reasonDetail = readError?.detail ?? "read failed";
      observations.push(row);
      continue;
    }

    // ── Shared batch succeeded — record serving context, validate accounts.
    row.contextSlot = batch.contextSlot;
    row.sharedBatch = true;
    const [recordAccount, registryAccount] = batch.values;
    const registryValidation =
      registryAccount === null
        ? ({ kind: "absent" } as RegistryValidation)
        : validateRegistryAccount(registryAccount, pdas.poolRegistryPda, config);
    const recordValidationResult =
      recordAccount === null
        ? ({ kind: "absent" } as RecordValidationResult)
        : validateRecordAccount(recordAccount, pdas.claimRecordPda, deps.wallet, config, registryValidation);
    applyValidations(row, registryValidation, recordValidationResult, deps.wallet, pdas);

    // ── Evidence class for THIS row (§1.4/§9.1/§9.3/§9.4/§9.8/§10.7):
    // authoritative only when the run has a verified, independence-qualified
    // secondary (dual-provider readiness — primary-only evidence is
    // provisional forever, §1.4 decision 2 / §9.1 F2), AND this row's own
    // identity is verified same-run, freshness eligible, shared batch.
    // §9.3 (run-wide downgrade): if EITHER provider's finalized-head probe
    // was unavailable, no cross-check was possible this run and ALL evidence
    // in the run is provisional — including a fully-qualified row from the
    // provider whose own probe succeeded.
    const authoritativeEligible =
      secondaryReady &&
      identityOk &&
      freshnessStatus === "eligible" &&
      !anyProbeUnavailable &&
      row.sharedBatch &&
      row.responseStatus === "ok" &&
      !independenceBlocksSecondary;
    row.evidenceClass = authoritativeEligible ? "authoritative" : "provisional";
    if (!authoritativeEligible && row.reasonCode === null) {
      // Never left null while provisional — name the honest cause.
      if (!identityOk) {
        row.reasonCode = "cluster-mismatch";
        row.reasonDetail = "provider identity not verified this run — evidence provisional, excluded from authoritative agreement (§9.8)";
      } else if (!secondaryReady) {
        // Single-provider-effective run: name WHICH dual-provider
        // requirement is missing (§13.2: the reason travels with the row).
        // Fault specificity order: no secondary configured → secondary
        // identity failure → independence unqualified.
        const secondaryIdentityFailed =
          secondaryGenesis === undefined ||
          secondaryGenesis.status !== "verified" ||
          secondaryGenesis.changedFromPrevious === true;
        row.reasonCode =
          secondaryProvider === undefined || !secondaryIdentityFailed
            ? "rpc-unavailable"
            : "cluster-mismatch";
        row.reasonDetail =
          secondaryProvider === undefined
            ? "no secondary provider configured — primary-only evidence is provisional forever and can never source an authoritative row (§1.4 decision 2, §9.1 F2; D6-A-3.5)"
            : secondaryIdentityFailed
              ? "secondary provider identity not verified this run — no dual-provider agreement possible; primary-only evidence is provisional forever (§1.4 decision 2, §9.1 F2; D6-A-3.23)"
              : "provider independence not qualified — the run proceeds primary-only with ALL evidence provisional (§10.7; D6-A-11.4)";
      } else if (freshnessStatus !== "eligible") {
        row.reasonCode = "rpc-stale-context";
        row.reasonDetail = `provider ${freshnessStatus} this run — provisional (§9.3)`;
      } else if (anyProbeUnavailable) {
        row.reasonCode = "rpc-unavailable";
        row.reasonDetail = "a finalized-head probe failed for at least one provider this run — no cross-check possible, ALL evidence in this run is provisional (§9.3)";
      } else if (independenceBlocksSecondary) {
        row.reasonCode = "rpc-unavailable";
        row.reasonDetail = "provider independence not qualified — secondary is provisional-only (§10.7)";
      } else {
        row.reasonCode = "rpc-unavailable";
        row.reasonDetail = "provider evidence provisional this run";
      }
    }
    observations.push(row);
  }

  return {
    wallet: deps.wallet,
    observations,
    freshness,
    headLag,
    genesis: genesisChecks,
    independence,
    inventoryId: deps.inventoryId ?? null,
    aborted: null,
    freshnessAssurance: "relative-only",
    observedAtUnixMs: now,
    requiredSignals: signals,
  };
}

function applyValidations(
  row: D6ProviderObservation,
  registryValidation: RegistryValidation,
  recordValidationResult: RecordValidationResult,
  wallet: string,
  pdas: { claimRecordPda: string; poolRegistryPda: string },
): void {
  // Registry sub-observation (identity + anomaly context).
  const registry: D6RegistryObservation = {
    pda: pdas.poolRegistryPda,
    found: registryValidation.kind !== "absent",
    status:
      registryValidation.kind === "validated"
        ? "validated"
        : registryValidation.kind === "absent"
          ? "absent"
          : registryValidation.kind,
    errorDetail:
      registryValidation.kind === "program-mismatch"
        ? `account owner ${registryValidation.owner} ≠ configured GraveVault program id — never decoded (D6-A-5.3)`
        : registryValidation.kind === "decode-failure"
          ? registryValidation.detail
          : registryValidation.kind === "field-mismatch"
            ? registryValidation.detail
            : null,
    decoded:
      registryValidation.kind === "validated"
        ? {
            ammProgramId: registryValidation.registry.ammProgramId.toBase58(),
            poolAddress: registryValidation.registry.poolAddress.toBase58(),
            salvor: registryValidation.registry.salvor.toBase58(),
            lpSnapshotMerkleRootHex: Buffer.from(registryValidation.registry.lpSnapshotMerkleRoot).toString("hex"),
            lpTotalSupplyAtSnapshot: registryValidation.registry.lpTotalSupplyAtSnapshot.toString(10),
            lpHolderPoolTotalLamports: registryValidation.registry.lpHolderPoolTotalLamports.toString(10),
            lpHolderPoolClaimedLamports: registryValidation.registry.lpHolderPoolClaimedLamports.toString(10),
            salvagedAtSlot: registryValidation.registry.salvagedAtSlot.toString(10),
            salvagedAtTs: registryValidation.registry.salvagedAtTs.toString(10),
          }
        : null,
  };
  row.registry = registry;

  // ClaimRecord trichotomy (§8.1) — failures are never absences.
  switch (recordValidationResult.kind) {
    case "absent":
      row.responseStatus = "ok";
      row.claimEvidence = "record-absent";
      row.reasonCode = null;
      row.reasonDetail = null;
      break;
    case "program-mismatch":
      row.responseStatus = "ok";
      row.claimEvidence = "record-unavailable";
      row.reasonCode = "program-mismatch";
      row.reasonDetail = `ClaimRecord PDA holds an account owned by ${recordValidationResult.owner} ≠ configured GraveVault program id — never decoded (D6-A-5.3); neither present nor absent`;
      break;
    case "decode-failure":
      row.responseStatus = "ok";
      row.claimEvidence = "record-unavailable";
      row.reasonCode = "decode-failure";
      row.reasonDetail = recordValidationResult.detail;
      break;
    case "field-mismatch":
      row.responseStatus = "ok";
      row.claimEvidence = "record-unavailable";
      row.reasonCode = "claim-record-error";
      row.reasonDetail = recordValidationResult.detail;
      break;
    case "validated": {
      const record = recordValidationResult.record;
      row.responseStatus = "ok";
      row.claimEvidence = "record-present";
      row.reasonCode = null;
      row.reasonDetail = null;
      row.record = {
        pda: pdas.claimRecordPda,
        derivationMatches: true,
        ownerMatches: true,
        discriminatorOk: true,
        decodedOk: true,
        poolFieldMatches: true, // validated ⇒ pool_address equals the configured pool (§8.4)
        holderFieldMatches: record.lpHolder.toBase58() === wallet,
        amountLamports: record.amountLamports.toString(10),
        lpBalanceAtSnapshot: record.lpBalanceAtSnapshot.toString(10),
        claimedAtSlot: record.claimedAtSlot.toString(10),
        claimedAtTs: record.claimedAtTs.toString(10),
        anomalies: recordValidationResult.anomalies,
      };
      break;
    }
  }
  // Registry absence next to record absence is legal evidence but never
  // authoritative-unclaimed context — the composer maps it to
  // `registry-absent` (D6-A-3.16). Nothing suppressed here.
  if (registryValidation.kind === "absent" && row.claimEvidence === "record-absent") {
    row.reasonCode = "registry-absent";
    row.reasonDetail = "ClaimRecord absent AND PoolRegistry absent — absence recorded; never a confirmed-unclaimed context by itself (D6-A-3.16)";
  }
}
