// D6-3 runner — run identity, cadence, retry ladder, admission, persistence
// wiring, health, and the §12.8 liveness ping (GY-D6-SPEC-002 v1.16-draft
// §12, §13.3, §19.3; owner decisions D6-OD-2/19/28/31/33).
//
// WHAT THIS MODULE IS: the library that a hosted scheduled invocation (or an
// operator-triggered on-demand path) calls to execute ONE monitoring tick.
// It is NOT an always-on process (§19.2: "One hosted scheduled invocation per
// tick; no always-on process") and it is NOT production-activated: with the
// owner-supplied inputs outstanding (OD-18/24/25/31/33; inventory content;
// capacity N), every posture here is fail-closed and disclosed.
//
// HONESTY RULES WIRED IN:
//   - Run identity without collisions (§12.4/F4): run_key =
//     "{run_kind}:{UTC minute bucket}:{scope}"; kinds cannot collide; a
//     second worker on the same key no-ops on the UNIQUE constraint
//     (D6-A-4.1/4.2).
//   - Overlap handling (§19.3): a new scheduled tick whose predecessor is
//     still executing is SKIPPED (per-kind cap) and surfaces as a visible
//     gap — never queued unboundedly. The global cap (2) binds across kinds.
//   - Retry ladder (§12.2): 1m→2m→4m→8m, max 5 attempts (D6-OD-28); each
//     attempt is its own observation row (§13.2); retries are serialized per
//     wallet; an exhausted run records outcome retry-exhausted; a retry
//     attempt can upgrade evidence class ONLY by re-satisfying the full
//     authoritative requirements (F2) — repetition never upgrades evidence.
//   - No backfill (§12.3): missed ticks produce visible gaps; recovery
//     resumes at the next tick.
//   - Store unavailability (§12.8 hierarchy row 1): the outage marker is
//     NEVER written into the unavailable store; the store-unavailable event
//     goes out of band (mechanism 1) — claim-evidence observation continues
//     read-only (§12.1 degraded-mode table): unbounded for classification,
//     visible immediately.
//   - Coordination (§19.3/OD-33): fail-closed posture; local-only mode is
//     development-only and disclosed on every run.
//   - Heartbeat (§12.8 mechanism 4): pings the external liveness monitor at
//     EVERY completed tick regardless of store state — liveness only, never
//     event delivery.

import { randomUUID } from "node:crypto";

import {
  loadD6ObservationConfig,
  type D6ObservationConfig,
  type D6ConfigLoadResult,
} from "./config";
import {
  createD6Store,
  type D6AlertInsert,
  type D6ClassificationInsert,
  type D6ObservationInsert,
  type D6RunKind,
  type D6RunOutcome,
  type D6Store,
  type D6TransitionCandidate,
} from "./store";
import {
  composeClassification,
  type D6ClassificationResult,
  type D6InventoryFact,
} from "./classify";
import {
  observeWalletClaimEvidence,
  type D6ObservationRunResult,
  type D6ProviderInput,
  type D6ProviderFreshness,
} from "./observation";
import {
  verifyProviderGenesis,
  type D6GenesisCheck,
} from "./identity";
import type { D6ArtifactReconciliation } from "./reconcile";
import {
  loadD6CoordinationConfig,
  createLocalOnlyCoordination,
  type D6CoordinationConfig,
  type D6CoordinationPoint,
  type RequestLimits,
} from "./coordination";
import { D6RpcError, type D6Rpc } from "./rpc";
import {
  createD6HealthEmitter,
  probeStoreAvailability,
  type D6CoordinationHealth,
  type D6HealthEmitter,
  type D6HealthSinkConfig,
} from "./health";
import { D6_HEAD_LAG_TOLERANCE_SLOTS } from "./config";
import type { D6AlertPipeline } from "./alerts";
import {
  D6_M1_LATENCY_BUDGET_MS,
  planD5GatedAlert,
  planLatencyBudgetAlert,
  planMonitoringHaltedAlert,
  planProviderFreshnessAlert,
  planProviderIdentityAlert,
} from "./alerts";

// ---------------------------------------------------------------------------
// Configuration (fail-closed; the approved defaults are hard-coded per the
// §20 register — an owner decision change means a new spec revision, not a
// config knob invented here).
// ---------------------------------------------------------------------------

export interface D6RunnerEnv extends Record<string, string | undefined> {
  GY_D6_DATABASE_URL?: string;
  GY_D6_ON_DEMAND_DAILY_CAP?: string;
  GY_D6_CAPACITY_MAX_INVENTORY?: string;
  GY_D6_HEALTH_WEBHOOK_URL?: string;
  GY_D6_HEALTH_SECONDARY_URL?: string;
  GY_D6_EVENT_DELIVERY_INDEPENDENCE_REF?: string;
  GY_D6_HEALTH_PING_URL?: string;
  GY_D6_HEALTH_SPOOL_REF?: string;
  GY_D6_COORDINATION_MODE?: string;
  GY_D6_COORDINATION_REF?: string;
  GY_D6_PROVIDER_QUOTA_PER_SECOND?: string;
  GY_D6_PROVIDER_SAFETY_FACTOR?: string;
  GY_D6_PROVIDER_WINDOW_MS?: string;
}

export interface D6RunnerConfig {
  observation: D6ObservationConfig;
  databaseUrl: string;
  /** §12.1 cadence (D6-OD-2 approved default: 5 min). */
  cadenceMs: number;
  /** §12.2 ladder: max 5 attempts (D6-OD-28). */
  maxAttempts: number;
  /** On-demand cap (D6-OD-19/28 approved default: 60/day). */
  onDemandDailyCap: number;
  /** §19.3 caps (D6-OD-28/31 approved defaults: 2/1/2/4). */
  maxConcurrentRuns: number;
  maxConcurrentScheduledRuns: number;
  maxConcurrentOnDemandRuns: number;
  maxWalletConcurrency: number;
  /** §19.3 instantaneous per-provider in-flight bound (D6-OD-28/31). */
  maxConcurrentProviderRequests: number;
  /** §19.1 capacity-planning input N (OD-28 — owner supply OUTSTANDING). */
  capacityMaxInventory: number | null;
  coordination: D6CoordinationConfig;
  health: D6HealthSinkConfig;
  softwareVersion: string;
  /** Disclosure lines that every run result carries (honest limitations). */
  disclosures: string[];
}

export type D6RunnerConfigLoadResult =
  | { ok: true; config: D6RunnerConfig }
  | { ok: false; errors: string[] };

/** Approved §20 defaults — visible constants, not silent magic. */
export const D6_RUNNER_APPROVED_DEFAULTS = {
  cadenceMs: 300_000, // D6-OD-2: 5 min
  maxAttempts: 5, // D6-OD-28
  onDemandDailyCap: 60, // D6-OD-19/28
  maxConcurrentRuns: 2, // D6-OD-28/31
  maxConcurrentScheduledRuns: 1,
  maxConcurrentOnDemandRuns: 2,
  maxWalletConcurrency: 4,
  /** §19.3 instantaneous per-provider in-flight bound (D6-OD-28/31 approved default: 12). */
  maxConcurrentProviderRequests: 12,
} as const;

export function loadD6RunnerConfig(
  env: D6RunnerEnv,
  observationLoadResult: D6ConfigLoadResult,
  softwareVersion: string,
): D6RunnerConfigLoadResult {
  const errors: string[] = [];
  const disclosures: string[] = [];

  if (!observationLoadResult.ok) {
    return {
      ok: false,
      errors: ["observation config failed closed:", ...observationLoadResult.errors.map((e) => `${e.variable ?? "config"}: ${e.message}`)],
    };
  }

  const databaseUrl = env.GY_D6_DATABASE_URL?.trim() ?? "";
  if (!databaseUrl) {
    errors.push(
      "GY_D6_DATABASE_URL is required — durable shared state lives ONLY in PostgreSQL (§13.1; local files/process memory/per-instance storage are rejected, D6-OD-8)",
    );
  }

  const intOr = (raw: string | undefined, fallback: number, name: string): number => {
    if (raw === undefined || raw.trim() === "") return fallback;
    const n = Number(raw);
    if (!Number.isInteger(n) || n <= 0) {
      errors.push(`${name} must be a positive integer, got ${JSON.stringify(raw)}`);
      return fallback;
    }
    return n;
  };

  const onDemandDailyCap = intOr(env.GY_D6_ON_DEMAND_DAILY_CAP, D6_RUNNER_APPROVED_DEFAULTS.onDemandDailyCap, "GY_D6_ON_DEMAND_DAILY_CAP");

  // §19.1 capacity basis (OD-28): the owner-supplied maximum inventory size N
  // is OUTSTANDING. Without it the envelope cannot be computed and
  // configuration validation fails closed (D6-A-16.13) — scheduled
  // monitoring does not start on an under-capacity (or unassessable)
  // assumption. The disclosure states exactly what is missing.
  const capacityRaw = env.GY_D6_CAPACITY_MAX_INVENTORY?.trim();
  let capacityMaxInventory: number | null = null;
  if (capacityRaw === undefined || capacityRaw === "") {
    disclosures.push(
      "capacity input N (GY_D6_CAPACITY_MAX_INVENTORY, OD-28) not recorded: the §19.1 combined bounded operating demand cannot be computed; scheduled enablement validation FAILS CLOSED (D6-A-16.13) until the owner records N and provider capacity evidence (OD-19/31)",
    );
  } else {
    const n = Number(capacityRaw);
    if (!Number.isInteger(n) || n <= 0) errors.push(`GY_D6_CAPACITY_MAX_INVENTORY must be a positive integer, got ${JSON.stringify(capacityRaw)}`);
    else capacityMaxInventory = n;
  }

  const coordLoad = loadD6CoordinationConfig(env, {
    maxConcurrentRuns: D6_RUNNER_APPROVED_DEFAULTS.maxConcurrentRuns,
    maxConcurrentScheduledRuns: D6_RUNNER_APPROVED_DEFAULTS.maxConcurrentScheduledRuns,
    maxConcurrentOnDemandRuns: D6_RUNNER_APPROVED_DEFAULTS.maxConcurrentOnDemandRuns,
    maxWalletConcurrency: D6_RUNNER_APPROVED_DEFAULTS.maxWalletConcurrency,
  });
  if (!coordLoad.ok) errors.push(...coordLoad.errors);
  const coordination = coordLoad.ok ? coordLoad.config : (null as unknown as D6CoordinationConfig);
  if (coordLoad.ok) disclosures.push(...coordLoad.disclosures);

  const health: D6HealthSinkConfig = {
    primaryWebhookUrl: env.GY_D6_HEALTH_WEBHOOK_URL?.trim() || null,
    secondaryWebhookUrl: env.GY_D6_HEALTH_SECONDARY_URL?.trim() || null,
    independenceRef: env.GY_D6_EVENT_DELIVERY_INDEPENDENCE_REF?.trim() || null,
    pingUrl: env.GY_D6_HEALTH_PING_URL?.trim() || null,
    spoolRef: env.GY_D6_HEALTH_SPOOL_REF?.trim() || null,
  };
  disclosures.push(...createD6HealthEmitter({ config: health }).snapshot().disclosures);

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    config: {
      observation: observationLoadResult.config,
      databaseUrl,
      cadenceMs: D6_RUNNER_APPROVED_DEFAULTS.cadenceMs,
      maxAttempts: D6_RUNNER_APPROVED_DEFAULTS.maxAttempts,
      onDemandDailyCap,
      maxConcurrentRuns: D6_RUNNER_APPROVED_DEFAULTS.maxConcurrentRuns,
      maxConcurrentScheduledRuns: D6_RUNNER_APPROVED_DEFAULTS.maxConcurrentScheduledRuns,
      maxConcurrentOnDemandRuns: D6_RUNNER_APPROVED_DEFAULTS.maxConcurrentOnDemandRuns,
      maxWalletConcurrency: D6_RUNNER_APPROVED_DEFAULTS.maxWalletConcurrency,
      maxConcurrentProviderRequests: D6_RUNNER_APPROVED_DEFAULTS.maxConcurrentProviderRequests,
      capacityMaxInventory,
      coordination,
      health,
      softwareVersion,
      disclosures,
    },
  };
}

// ---------------------------------------------------------------------------
// Run identity (§12.4/F4)
// ---------------------------------------------------------------------------

/** "{run_kind}:{UTC minute bucket}:{scope}" — kinds cannot collide (F4). */
export function d6RunKey(kind: D6RunKind, tickMs: number, scope: string): string {
  const minuteBucket = Math.floor(tickMs / 60_000);
  return `${kind}:${minuteBucket}:${scope}`;
}

/** The §12.2 ladder: 1m → 2m → 4m → 8m (D6-OD-28; after attempt 5 → exhausted). */
export function retryDelayMs(attemptJustFailed: number): number | null {
  const ladder = [60_000, 120_000, 240_000, 480_000];
  if (attemptJustFailed < 1 || attemptJustFailed >= D6_RUNNER_APPROVED_DEFAULTS.maxAttempts) return null;
  return ladder[attemptJustFailed - 1];
}

// ---------------------------------------------------------------------------
// Store-level row mapping (D6-2 library types → §13.2 rows)
// ---------------------------------------------------------------------------

export function observationRowsFromProviderResult(
  runId: string,
  purpose: "scheduled" | "on_demand",
  result: D6ObservationRunResult,
  attemptNo: number,
  artifactSha256: string | null,
  artifactStatus: string | null,
  gravevaultProgramId: string,
  expectedAmmProgramId: string | null,
  inventoryStatus: string | null,
): D6ObservationInsert[] {
  return result.observations.map((o) => {
    const rec = o.record;
    return {
      runId,
      wallet: o.wallet,
      providerId: o.providerId,
      providerRole: o.role,
      attemptNo,
      purpose,
      evidenceClass: o.evidenceClass,
      commitment: o.commitment,
      rpcMethod: "get_multiple_accounts" as const,
      batchSharedContext: o.sharedBatch,
      referenceSlot: o.probeSlot === null ? null : BigInt(o.probeSlot),
      minContextSlot: o.minContextSlot === null ? null : BigInt(o.minContextSlot),
      contextSlot: o.contextSlot === null ? null : BigInt(o.contextSlot),
      responseStatus: o.responseStatus,
      errorCode: o.reasonCode,
      errorDetail: o.reasonDetail,
      claimRecordPda: rec?.pda ?? null,
      claimRecordPresent: o.claimEvidence === "record-present" ? true : o.claimEvidence === "record-absent" ? false : null,
      claimRecordOwnerValid: rec ? rec.ownerMatches : null,
      claimRecordDiscriminatorValid: rec ? rec.discriminatorOk : null,
      claimRecordData: rec
        ? {
            derivationMatches: rec.derivationMatches,
            poolFieldMatches: rec.poolFieldMatches,
            holderFieldMatches: rec.holderFieldMatches,
            amountLamports: rec.amountLamports,
            lpBalanceAtSnapshot: rec.lpBalanceAtSnapshot,
            anomalies: rec.anomalies,
          }
        : null,
      claimedAtSlot: rec?.claimedAtSlot ? BigInt(rec.claimedAtSlot) : null,
      claimedAtTs: rec?.claimedAtTs ? BigInt(rec.claimedAtTs) : null,
      recordAnomaly: rec ? rec.anomalies.length > 0 : false,
      recordAnomalyDetail: rec && rec.anomalies.length > 0 ? rec.anomalies.join("; ") : null,
      poolRegistryPresent: o.registry ? o.registry.found : null,
      poolRegistryAmmProgramId: o.registry?.decoded?.ammProgramId ?? null,
      artifactSha256,
      artifactStatus,
      leafPresent: null,
      proofVerified: null,
      genesisHash: o.genesisHash,
      gravevaultProgramId,
      expectedAmmProgramId,
      identityOk: o.genesisStatus === "verified" && o.changedFromPrevious !== true,
      inventoryId: o.inventoryId,
      inventoryStatus,
      observedAt: new Date(o.observedAtUnixMs),
    };
  });
}

/**
 * The composer's claim-evidence dimension, reconstructed from the run rows:
 * any record-present row governs the value (positive evidence is never
 * erased, §9.4/F19/F25); a successful absence read is record-absent (D6-2
 * documentation §4.4 — an absence, never an error); otherwise unavailable.
 */
/**
 * §13.2 `d6_classifications.artifact_reconciliation` enum mapping: the D6-2
 * reconciliation status `not-evaluated` maps to the store's `not-applicable`
 * (nothing was evaluated ⇒ no reconciliation applies); every other status is
 * in-vocabulary verbatim.
 */
function mapReconciliationStatus(
  status: import("./reconcile").D6ArtifactReconciliationStatus | undefined,
): "verified" | "unavailable" | "stale" | "corrupt" | "mismatch" | "d5-gated" | "not-applicable" {
  if (status === undefined || status === "not-evaluated") return "not-applicable";
  return status;
}

function claimEvidenceFromRows(result: D6ObservationRunResult): "record-present" | "record-absent" | "record-unavailable" {
  const values = result.observations.map((o) => o.claimEvidence);
  if (values.includes("record-present")) return "record-present";
  if (values.includes("record-absent")) return "record-absent";
  return "record-unavailable";
}

function classificationInsertFromResult(
  runId: string,
  composed: D6ClassificationResult,
  governingObsIndex: { claim: number | null; recon: number | null },
  governingAttemptNo: number,
): D6ClassificationInsert {
  return {
    runId,
    wallet: composedWallet(composed),
    classification: composed.classification ?? "unverified",
    claimEvidence: claimEvidenceFromRows(composedSource(composed)),
    artifactReconciliation: mapReconciliationStatus(composed.reconciliation?.status),
    authoritative: composed.evidenceClass === "authoritative",
    reasonCode: composed.reasonCode,
    reasonDetail: composed.reasonDetail,
    claimObsIndex: governingObsIndex.claim,
    reconObsIndex: governingObsIndex.recon,
    governingAttemptNo,
    disagreement: composed.disagreement,
    disagreementDetail: composed.disagreementDetail ? { detail: composed.disagreementDetail } : null,
    governingContextSlot: composed.governingContextSlot === null ? null : BigInt(composed.governingContextSlot),
    composedAt: new Date(composed.observedAtUnixMs),
  };
}

// Composition carries the source run for evidence reconstruction; the runner
// keeps them together in the wallet pipeline below.
const COMPOSED_SOURCE = new WeakMap<D6ClassificationResult, D6ObservationRunResult>();
function composedSource(composed: D6ClassificationResult): D6ObservationRunResult {
  const src = COMPOSED_SOURCE.get(composed);
  if (!src) throw new Error("classification composition missing its source run (internal wiring error)");
  return src;
}
function composedWallet(composed: D6ClassificationResult): string {
  return composedSource(composed).wallet;
}

function transitionCandidateFromComposition(
  purpose: "scheduled" | "on_demand",
  result: D6ObservationRunResult,
  composed: D6ClassificationResult,
  poolAddress: string,
  cluster: string,
): D6TransitionCandidate | null {
  if (composed.classification === null) return null;
  const record = result.observations.find((o) => o.record !== null)?.record ?? null;
  return {
    wallet: result.wallet,
    poolAddress,
    cluster,
    inventoryId: composed.inventoryId ?? "unknown",
    newClassification: composed.classification,
    newReasonCode: composed.reasonCode,
    claimedRecordSlot: record?.claimedAtSlot ? BigInt(record.claimedAtSlot) : null,
    claimedAtTsSec: record?.claimedAtTs ? BigInt(record.claimedAtTs) : null,
    composedAtMs: composed.observedAtUnixMs,
    recordedFrom: purpose,
  };
}

// ---------------------------------------------------------------------------
// Shared per-attempt probes (§9.3/§9.8/§19.1: 4 shared requests per attempt,
// issued ONCE per run-attempt — the runner injects them into the per-wallet
// observation so per-wallet invocation does not multiply them; §19.1's call
// pattern stays exactly `4 + 2·N` per attempt).
// ---------------------------------------------------------------------------

export async function issueSharedProbes(
  providers: D6ProviderInput[],
  expectedGenesisHash: string,
): Promise<{ genesis: D6GenesisCheck[]; freshness: D6ProviderFreshness[]; headLag: number | null }> {
  const genesis: D6GenesisCheck[] = [];
  for (const p of providers) {
    genesis.push(await verifyProviderGenesis(p.rpc, expectedGenesisHash, p.role, null));
  }
  const slots = new Map<string, number | null>();
  for (const p of providers) {
    try {
      slots.set(p.role, await p.rpc.getSlotFinalized());
    } catch {
      slots.set(p.role, null);
    }
  }
  const primary = slots.get("primary") ?? null;
  const secondary = slots.get("secondary") ?? null;
  const headLag = primary !== null && secondary !== null ? Math.abs(primary - secondary) : null;
  const freshness: D6ProviderFreshness[] = [];
  for (const p of providers) {
    const probe = slots.get(p.role) ?? null;
    let status: D6ProviderFreshness["status"] = probe === null ? "unavailable" : "eligible";
    if (probe !== null && providers.length === 2 && headLag !== null && headLag > D6_HEAD_LAG_TOLERANCE_SLOTS) {
      const isLowerHead =
        p.role === "primary"
          ? primary !== null && secondary !== null && primary < secondary
          : primary !== null && secondary !== null && secondary < primary;
      status = isLowerHead ? "freshness-suspect" : "eligible";
    }
    freshness.push({ role: p.role, probeSlot: probe, status });
  }
  return { genesis, freshness, headLag };
}

// ---------------------------------------------------------------------------
// The tick
// ---------------------------------------------------------------------------

export interface D6InventoryProvider {
  /** Returns the §7-approved inventory fact for the run (or fail-closed
   * absence). The D6-0 owner-commit loader is the single approval authority;
   * the runner NEVER invents membership. */
  load(): Promise<D6InventoryFact>;
  /** The monitored wallet list (scheduled scope = exactly these, D6-OD-20). */
  wallets(): string[];
  /** Pool/scope binding for transitions (§10.3/§10.4). */
  poolAddress: string | null;
}

export interface D6TickDeps {
  config: D6RunnerConfig;
  kind: D6RunKind;
  /** Epoch ms of the tick (scheduled: the tick time; on-demand: request time). */
  tickMs: number;
  /** Scheduled: ignored (scope is the inventory); on-demand: the wallet. */
  scope: string;
  providers: D6ProviderInput[];
  inventoryProvider: D6InventoryProvider | null;
  /** Reconciliation dimension for each wallet (§11; the D6-2 machinery). */
  reconcileWallet?: (wallet: string) => Promise<D6ArtifactReconciliation | null>;
  store: D6Store;
  health: D6HealthEmitter;
  coordination: D6CoordinationPoint;
  clock?: () => number;
  sleep?: (ms: number) => Promise<void>;
  uuid?: () => string;
  instanceId?: string;
  /** Hook for tests: called with each wallet's observation result. */
  onWalletObserved?: (result: D6ObservationRunResult) => void;
  /**
   * D6-4 (§18.1 PR 5): the alert pipeline — §12.5 alert generation, §12.8
   * delivery/ack/escalation. OPTIONAL: when absent, tick behavior is
   * EXACTLY D6-3's (no alert rows are created — the alerts hook stays
   * empty). The pipeline reuses this tick's store, health sink config, and
   * cadence; it never builds a second scheduler, persistence, or health
   * system.
   */
  alertPipeline?: D6AlertPipeline;
}

export type D6TickStatus =
  | "executed"
  | "skipped-overlap"
  | "skipped-duplicate-run-key"
  | "refused-capacity-unresolved"
  | "refused-coordination"
  | "refused-on-demand-cap"
  | "store-unavailable"
  | "failed";

export interface D6TickResult {
  status: D6TickStatus;
  runId: string | null;
  runKey: string;
  outcome: D6RunOutcome | "not-started" | "skipped";
  walletResults: Array<{
    wallet: string;
    classification: string;
    authoritative: boolean;
    /** Whether the wallet unit was PERSISTED (false on read-only observation
     * during a store outage, or when the wallet transaction failed — finding 5). */
    persisted: boolean;
    error: string | null;
  }>;
  detail: string;
  /** Per-attempt request counts (D6-A-16.1 instrumentation): shared probes +
   * genesis checks, and per-wallet batched reads. */
  requestCounts: { shared: number; perWallet: number };
  heartbeat: { accepted: boolean; detail: string };
  disclosures: string[];
  coordinationVisibility: "local-only" | "external" | "none";
}

/**
 * D6-4 (§18.1 PR 5): plan the §12.5 wallet-level alert rows for one wallet's
 * composition. Planning is BEST-EFFORT relative to the monitoring tick — a
 * pipeline failure never breaks observation/persistence (it is REPORTED
 * through the store-independent health emitter by the safe wrapper below,
 * review fix 5 — never silently swallowed into a fake empty success) —
 * while a MEASURED alert condition is never silently dropped: the alerts
 * hook joins the rows into the SAME wallet transaction (D6-3's D6-4 hook).
 *
 * Review fix 3 — the §12.5 alert types are planned here from MEASURED
 * runtime inputs, not from unused planners:
 *   - d5-gated (§12.5 row 7 / §12.7): the composition's actual reconciliation
 *     status `d5-gated`, with the artifact digest plumbed from the claims
 *     transport (one notice per artifact digest; an unrecorded digest is
 *     disclosed, and the notice is never silently skipped).
 *   - latency-budget-exceeded (§12.5 row F11): the MEASURED §12.9 M1 raw
 *     interval (claim → first observation) computed from the wallet's own
 *     observation rows (claimed_at_ts seconds × 1000 → ms before
 *     subtraction, F26) against the 420 s M1 healthy budget, disclosed as
 *     an apparent/raw difference under the unverified validator-offset
 *     assumption (outcome provisional).
 */
async function planWalletAlertRows(
  pipeline: D6AlertPipeline,
  input: {
    wallet: string;
    runId: string;
    composed: D6ClassificationResult | null;
    composedSource: D6ObservationRunResult | null;
    rows: D6ObservationInsert[];
    createdAtMs: number;
  },
): Promise<D6AlertInsert[]> {
  if (!input.composed || input.composed.classification === null) return [];
  // The detected ClaimRecord's own on-chain slot (the §12.5 claimed-detection
  // dedup scope is per (wallet, ClaimRecord slot)).
  const claimRecordSlot = input.rows
    .filter((o) => o.claimRecordPresent === true && o.claimedAtSlot !== null)
    .map((o) => o.claimedAtSlot as bigint)
    .reduce<bigint | null>((acc, s) => (acc === null || s > acc ? s : acc), null);
  const governingProviderId =
    input.composedSource?.observations.find((o) => o.evidenceClass === "authoritative")?.providerId ??
    input.composedSource?.observations[0]?.providerId ??
    null;
  const planned = await pipeline.planWalletAlertsForRun(
    {
      wallet: input.wallet,
      runId: input.runId,
      clsId: null, // the classification row is created in the SAME transaction; the id is not known pre-insert
      classification: input.composed.classification,
      authoritative: input.composed.evidenceClass === "authoritative",
      claimEvidence:
        input.composedSource !== null
          ? claimEvidenceFromRows(input.composedSource)
          : null,
      artifactReconciliation:
        input.composed.reconciliation === null
          ? null
          : input.composed.reconciliation.status === "not-evaluated"
            ? ("not-applicable" as const) // the §13.2 alert vocabulary's honest mapping of "not evaluated"
            : input.composed.reconciliation.status,
      artifactSha256: input.composed.reconciliation?.artifactSha256 ?? null,
      reasonCode: input.composed.reasonCode ?? null,
      disagreement: input.composed.disagreement,
      governingProviderId,
      transitionedToClaimed:
        input.composed.classification === "claimed" && input.composed.evidenceClass === "authoritative",
      claimRecordSlot,
    },
    input.createdAtMs,
  );

  // §12.5 row 7 / §12.7 (review fix 3): the D5-gated coverage limitation is
  // planned from the ACTUAL reconciliation outcome of this run.
  const reconciliation = input.composed.reconciliation;
  if (reconciliation !== null && reconciliation.status === "d5-gated") {
    const d5 = planD5GatedAlert({
      artifactSha256: reconciliation.artifactSha256 ?? null,
      runId: input.runId,
      createdAtMs: input.createdAtMs,
    });
    if (d5 !== null) planned.push(d5);
  }

  // §12.5 row F11 (review fix 3): latency-budget-exceeded, measured from THIS
  // wallet's observation rows. M1 = first observation of the claim record −
  // claimed_at_ts (on-chain SECONDS converted × 1000 before subtraction —
  // F26's one shared discipline). Negative results are anomalous (§12.9 rule
  // 1) and are EXCLUDED, never absorbed.
  const claimRows = input.rows.filter((o) => o.claimRecordPresent === true && o.claimedAtTs !== null);
  if (claimRows.length > 0) {
    const first = claimRows.reduce((a, b) => (a.observedAt.getTime() <= b.observedAt.getTime() ? a : b));
    const measuredMs = first.observedAt.getTime() - Number(first.claimedAtTs) * 1_000;
    if (measuredMs > D6_M1_LATENCY_BUDGET_MS) {
      planned.push(
        planLatencyBudgetAlert({
          wallet: input.wallet,
          runId: input.runId,
          measuredMs,
          budgetMs: D6_M1_LATENCY_BUDGET_MS,
          createdAtMs: input.createdAtMs,
        }),
      );
    }
  }

  return planned;
}

/**
 * Review fix 5 — the SAFE planning wrapper: a planning failure is REPORTED
 * through the D6-3 health emitter (the store-independent OOB path, §12.8)
 * and the tick continues with an empty plan (wallet isolation, §13.3) — but
 * never silently: a measured alert condition that could not be persisted is
 * always accompanied by an emitted high-priority failure event.
 */
async function planWalletAlertRowsSafe(
  deps: D6TickDeps,
  uuid: () => string,
  clock: () => number,
  runId: string,
  input: {
    wallet: string;
    runId: string;
    composed: D6ClassificationResult | null;
    composedSource: D6ObservationRunResult | null;
    rows: D6ObservationInsert[];
    createdAtMs: number;
  },
): Promise<D6AlertInsert[]> {
  if (!deps.alertPipeline) return [];
  try {
    return await planWalletAlertRows(deps.alertPipeline, input);
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    try {
      await deps.health.emit({
        eventId: uuid(),
        kind: "alert-pipeline-failure",
        priority: "high",
        message: `§12.5 alert planning FAILED for wallet ${input.wallet} in run ${runId}: ${detail} — measured alert conditions are NOT persisted for this run (failure reported, never silent); observation/persistence continue (wallet isolation, §13.3)`,
        payload: { runId, wallet: input.wallet, error: detail },
        createdAtMs: clock(),
      });
    } catch {
      // The health emitter is itself failing — no further independent
      // channel exists to report through; the wallet's persisted=false/error
      // result above remains the durable record of the tick.
    }
    return [];
  }
}

/**
 * Review fix 3 — §12.5 provider freshness and identity alerts planned from
 * the runner's ACTUAL per-attempt shared probes (never from unused
 * planners). Freshness-suspect probes raise the per-(provider, window)
 * freshness alert; a genesis check that is NOT verified raises the
 * per-provider identity alert (critical when the identity CHANGED). Insert
 * failures are reported through the health emitter, never swallowed
 * (review fix 5).
 */
async function planSharedProbeAlertsSafe(
  deps: D6TickDeps,
  uuid: () => string,
  clock: () => number,
  runId: string,
  shared: { genesis: D6GenesisCheck[]; freshness: D6ProviderFreshness[]; headLag: number | null },
): Promise<void> {
  const pipeline = deps.alertPipeline;
  if (!pipeline) return;
  const providerIdFor = (role: string): string =>
    deps.providers.find((p) => p.role === role)?.providerId ?? role;
  try {
    for (const f of shared.freshness) {
      if (f.status !== "freshness-suspect") continue;
      await pipeline.insertAlert(
        planProviderFreshnessAlert({
          providerId: providerIdFor(f.role),
          role: f.role,
          headLag: shared.headLag,
          toleranceSlots: D6_HEAD_LAG_TOLERANCE_SLOTS,
          createdAtMs: clock(),
        }),
      );
    }
    for (const g of shared.genesis) {
      if (g.status === "verified") continue;
      await pipeline.insertAlert(
        planProviderIdentityAlert({
          providerId: providerIdFor(g.role),
          role: g.role,
          changed: g.changedFromPrevious === true,
          detail: `genesis check ${g.status} (observed ${g.observed === null ? "null" : "non-null"} vs expected) — identity not verified this run`,
          createdAtMs: clock(),
        }),
      );
    }
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    try {
      await deps.health.emit({
        eventId: uuid(),
        kind: "alert-pipeline-failure",
        priority: "high",
        message: `§12.5 provider freshness/identity alert generation FAILED in run ${runId}: ${detail} — measured conditions are NOT persisted (failure reported, never silent)`,
        payload: { runId, error: detail },
        createdAtMs: clock(),
      });
    } catch {
      // The health emitter is itself failing — nothing further to report to.
    }
  }
}

/**
 * Execute ONE monitoring tick (§18.1 PR 4 `runner.ts`). Library code — the
 * hosting platform's scheduled invocation calls this; there is no always-on
 * process and no production deployment in this PR.
 */
export async function runD6Tick(deps: D6TickDeps): Promise<D6TickResult> {
  // §12.8 mechanism 4 (final correction round, finding 1): the dead-man's
  // switch is a RUNNER-LIVENESS signal — liveness, not successful monitoring
  // and not event delivery. It is sent after EVERY tick that reaches a
  // terminal outcome, INCLUDING degraded outcomes (retry-exhausted, wallet-
  // persistence failures, refusals) and a completed read-only pass during a
  // store outage. It is NOT sent when the runner hangs or terminates before
  // completing the tick: a hung or dead runner stops pinging, which is
  // exactly what the external liveness monitor exists to detect. Because the
  // ping happens only after the tick body RETURNS (any terminal path), a
  // hang or crash cannot produce one.
  const result = await runD6TickOnce(deps);
  const heartbeat = await deps.health.ping({
    kind: deps.kind,
    scope: deps.scope,
    tick_ms: deps.tickMs,
    run_id: result.runId,
    outcome: result.outcome,
  });
  return { ...result, heartbeat };
}

async function runD6TickOnce(deps: D6TickDeps): Promise<D6TickResult> {
  const clock = deps.clock ?? Date.now;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const uuid = deps.uuid ?? randomUUID;
  const instanceId = deps.instanceId ?? "local-runner";
  const { config } = deps;
  const purpose: "scheduled" | "on_demand" = deps.kind === "scheduled" ? "scheduled" : "on_demand";

  // Interim value inside the tick body; the exported wrapper REPLACES it
  // with the real §12.8 ping on every terminal outcome (see runD6Tick).
  const heartbeatNotSent: D6TickResult["heartbeat"] = {
    accepted: false,
    detail: "not sent — tick did not reach a terminal outcome (hang or termination before completion)",
  };

  const runKey = d6RunKey(deps.kind, deps.tickMs, deps.scope);
  const base: D6TickResult = {
    status: "executed",
    runId: null,
    runKey,
    outcome: "not-started",
    walletResults: [],
    detail: "",
    requestCounts: { shared: 0, perWallet: 0 },
    heartbeat: heartbeatNotSent,
    disclosures: config.disclosures,
    coordinationVisibility: config.coordination.mode === "local-only" ? "local-only" : "external",
  };

  // ── Provider request coordination (§19.3/F27-B): EVERY RPC request —
  // genesis checks, freshness probes, and per-wallet batched reads — is
  // issued through the admission-controlled RPC wrapper, which enforces the
  // per-provider in-flight cap and the window budget BEFORE any byte is
  // issued and releases the in-flight slot on completion or failure with
  // positive termination evidence (finding 1).
  const requestLimits: RequestLimits = {
    maxInFlight: config.maxConcurrentProviderRequests,
    // Final correction round, finding 2: the recorded quota is PER SECOND
    // (per 1000 ms); the usable runtime budget must be SCALED to the
    // configured window duration, not reused verbatim — an unscaled budget
    // would over-allow on shorter windows and under-allow on longer ones.
    windowBudget: config.coordination.providerWindowBudget
      ? scaledProviderWindowBudget(config.coordination.providerWindowBudget)
      : null,
    windowMs: config.coordination.providerWindowBudget?.windowMs ?? 1_000,
  };
  const providers = deps.providers.map((p) => ({
    ...p,
    rpc: admissionControlledRpc(p.rpc, p.providerId, {
      coordination: deps.coordination,
      instanceId,
      limits: requestLimits,
      clock,
      sleep,
    }),
  }));

  // ── Coordination admission (§19.3; fail-closed posture, OD-33) ──────────
  let admission: Awaited<ReturnType<D6CoordinationPoint["admitRun"]>>;
  try {
    admission = await deps.coordination.admitRun(
      { kind: deps.kind, minuteBucket: Math.floor(deps.tickMs / 60_000), instanceId },
      config.coordination,
    );
  } catch (e) {
    // Coordination-store outage: provider requests fail closed — no new RPC
    // issuance by any runner instance (§19.3/§12.1). Never a local fallback.
    deps.health.setCoordination("unavailable"); // finding 4: actual outcome, never a default
    await deps.health.emit({
      eventId: uuid(),
      kind: "coordination-unavailable",
      priority: "high",
      message: `coordination point unavailable: ${e instanceof Error ? e.message : String(e)} — provider requests fail closed, tick refused`,
      payload: { runKey },
      createdAtMs: clock(),
    });
    return { ...base, status: "refused-coordination", outcome: "not-started", detail: "coordination unavailable — fail closed (§19.3)" };
  }
  if (!admission.admitted) {
    deps.health.setCoordination(coordinationHealthFromVisibility(admission.visibility)); // finding 4: actual outcome
    return {
      ...base,
      status: "skipped-overlap",
      outcome: "skipped",
      detail: `admission refused (${admission.reason}) — overlapping tick skipped, gap visible (§19.3)`,
      coordinationVisibility: admission.visibility,
    };
  }

  deps.health.setCoordination(coordinationHealthFromVisibility(admission.visibility)); // finding 4: wired from the ACTUAL admission outcome

  // Finding 5 — guaranteed run-lease cleanup: EVERY path after admission
  // releases the lease exactly once, via finally (an exception during any
  // stage of the tick cannot leak the lease).
  try {
    // ── Capacity basis (§19.1/OD-28; fail closed when unresolved) ─────────
    if (config.capacityMaxInventory === null) {
      return {
        ...base,
        status: "refused-capacity-unresolved",
        outcome: "not-started",
        detail: "capacity input N unrecorded (OD-28) — §19.1 envelope unassessable; scheduled enablement fails closed (D6-A-16.13)",
      };
    }

    // ── Store availability (§12.8 hierarchy row 1) ────────────────────────
    const availability = await probeStoreAvailability(() => deps.store.ping(), 5_000, clock);
    if (!availability.available) {
      deps.health.setDatabase("unavailable");
      // On-demand without a store: the daily cap (D6-OD-19/28) is verified
      // from the store — unverifiable here ⇒ fail closed (never degrade).
      if (deps.kind === "on_demand") {
        return {
          ...base,
          status: "store-unavailable",
          outcome: "not-started",
          detail: "store unavailable AND the on-demand daily cap is unverifiable without it — on-demand refuses (fail closed, D6-OD-19)",
        };
      }
      // Finding 2 (§12.1 degraded-mode table): the store-unavailable event
      // goes out of band WITHOUT any database write, and the claim-evidence
      // observation CONTINUES READ-ONLY — classification is suspended (no
      // state without persistence, §13.3), observation is not.
      const event = {
        eventId: uuid(),
        kind: "store-unavailable" as const,
        priority: "critical" as const,
        message: `D6 store unavailable: ${availability.detail} — classification suspended (no state without persistence, §13.3); claim-evidence observation continues READ-ONLY; this event was emitted WITHOUT any database write (§12.8)`,
        payload: { runKey, detail: availability.detail },
        createdAtMs: clock(),
      };
      const delivery = await deps.health.emit(event);
      const readOnly = await observeReadOnly(deps, providers, clock);
      return {
        ...base,
        status: "store-unavailable",
        outcome: "not-started",
        walletResults: readOnly.walletResults,
        requestCounts: { shared: readOnly.sharedCount, perWallet: readOnly.perWalletCount },
        detail: `store unavailable (OOB event ${event.eventId} delivery state: ${delivery.state}) — read-only claim-evidence observation continued for ${readOnly.walletResults.length} wallet(s); NO database write attempted (§12.8/D6-A-4.20)`,
      };
    }
    deps.health.setDatabase("healthy");

    // ── Run registration (idempotent per run_key, D6-A-4.1) ────────────────
    // On-demand: the daily-cap check (D6-OD-19/28) and the registration are
    // ONE atomic admission operation (finding 1) — concurrent requests cannot
    // exceed the approved cap, because there is no check-then-insert window.
    let reg: { runId: string; alreadyPresent: boolean };
    if (deps.kind === "on_demand") {
      const dayStart = new Date(Math.floor(deps.tickMs / 86_400_000) * 86_400_000);
      const admission = await deps.store.registerOnDemandRun(
        {
          runId: uuid(),
          runKind: deps.kind,
          runKey,
          triggerContext: { scope: deps.scope, instanceId },
          startedAt: new Date(deps.tickMs),
          softwareVersion: config.softwareVersion,
          cluster: config.observation.cluster,
          genesisHash: config.observation.expectedGenesisHash,
        },
        config.onDemandDailyCap,
        dayStart,
      );
      if (admission.reason === "cap-exhausted") {
        return {
          ...base,
          status: "refused-on-demand-cap",
          outcome: "not-started",
          detail: `on-demand daily cap reached atomically (≥ ${config.onDemandDailyCap} today, D6-OD-19/28) — request refused, never silently degraded`,
        };
      }
      reg = { runId: admission.runId, alreadyPresent: !admission.inserted };
    } else {
      reg = await deps.store.registerRun({
        runId: uuid(),
        runKind: deps.kind,
        runKey,
        triggerContext: { instanceId },
        startedAt: new Date(deps.tickMs),
        softwareVersion: config.softwareVersion,
        cluster: config.observation.cluster,
        genesisHash: config.observation.expectedGenesisHash,
      });
    }
    if (reg.alreadyPresent) {
      return {
        ...base,
        runId: reg.runId,
        status: "skipped-duplicate-run-key",
        outcome: "skipped",
        detail: "run_key already registered — second worker no-ops on the unique constraint (D6-A-4.1)",
      };
    }

    try {
      // ── Inventory load (fail closed; never invented) ──────────────────────
      let inventoryFact: D6InventoryFact;
      try {
        inventoryFact = deps.inventoryProvider
          ? await deps.inventoryProvider.load()
          : { status: "missing", inventoryId: null, version: null, membership: "unknown", scopeMatch: false };
      } catch {
        inventoryFact = { status: "missing", inventoryId: null, version: null, membership: "unknown", scopeMatch: false };
      }

      const outcomeBase = {
        inventoryId: inventoryFact.inventoryId,
        inventoryStatus: inventoryFact.status,
        d5AcceptanceRef: config.observation.d5AcceptanceRef ?? null,
        providerIndependenceRef: config.observation.providerIndependenceRef ?? null,
        freshnessAssurance: "relative-only" as const,
      };

      if (inventoryFact.status !== "approved") {
        // Coverage rule (§12.5): monitoring does not silently continue at reduced
        // coverage — it halts and records the outcome.
        await deps.store.completeRun(reg.runId, {
          ...outcomeBase,
          outcome: "inventory-rejected",
          finishedAt: new Date(clock()),
          errorSummary: `inventory ${inventoryFact.status} — monitoring scope unverifiable this run (fail closed, §7.4)`,
        });
        // D6-4 (§12.5 row 5): monitoring-halted is a CRITICAL alert — coverage
        // lost, persistent until resolved. Best-effort pipeline pass; the run
        // outcome stays the authoritative record even when the pipeline fails.
        if (deps.alertPipeline) {
          try {
            await deps.alertPipeline.insertAlert(
              planMonitoringHaltedAlert({
                reason: `inventory-${inventoryFact.status}`,
                detail: `inventory ${inventoryFact.status} — monitoring scope unverifiable this run (fail closed, §7.4)`,
                runId: reg.runId,
                createdAtMs: clock(),
              }),
            );
            await deps.alertPipeline.processTick(new Date(clock()));
          } catch (e) {
            // Review fix 5 — a pipeline failure is NEVER silent: the halted
            // outcome is already recorded on the run row, but the missing
            // CRITICAL alert is reported through the store-independent
            // health emitter (§12.8 OOB path).
            const detail = e instanceof Error ? e.message : String(e);
            try {
              await deps.health.emit({
                eventId: uuid(),
                kind: "alert-pipeline-failure",
                priority: "critical",
                message: `monitoring-halted CRITICAL alert generation FAILED in run ${reg.runId}: ${detail} — the halt is recorded on the run row, but its §12.5 alert row could not be persisted (failure reported, never silent)`,
                payload: { runId: reg.runId, reason: `inventory-${inventoryFact.status}`, error: detail },
                createdAtMs: clock(),
              });
            } catch {
              // The health emitter is itself failing — nothing further to
              // report through; the run row remains the durable record.
            }
          }
        }
        return {
          ...base,
          runId: reg.runId,
          outcome: "inventory-rejected",
          detail: `inventory ${inventoryFact.status} — run halted, never silently reduced coverage (§12.5)`,
        };
      }

      // Scheduled monitoring observes exactly the inventory scope (D6-OD-20);
      // on-demand observes exactly the triggering wallet.
      const wallets: string[] = deps.kind === "scheduled" ? (deps.inventoryProvider?.wallets() ?? []) : [deps.scope];

      // ── Observation → composition → ONE persistence transaction per wallet ──
      // §12.2's ladder is PER RUN: attempt 1 observes every wallet; the wallets
      // whose reads failed are re-attempted (serialized, in canonical order) on
      // the ladder schedule. §19.1: shared probes are re-issued on EVERY attempt
      // — once per attempt, NOT per wallet — so the call pattern stays exactly
      // `A × (4 + 2·N_remaining)`.
      const walletResults: D6TickResult["walletResults"] = [];
      let anyExhausted = false;
      let sharedCount = 0;
      let perWalletCount = 0;
      let lastFreshness: Record<string, unknown> | null = null;

      // Per-wallet accumulated state across attempts (§13.2: multiple
      // observations per wallet per run; the wallet unit persists ONCE, in one
      // transaction, after the ladder resolves).
      const rowsByWallet = new Map<string, D6ObservationInsert[]>();
      const governingByWallet = new Map<string, { result: D6ObservationRunResult; attempt: number }>();
      const lastResultByWallet = new Map<string, D6ObservationRunResult>();
      const walletsPending = new Set(wallets);
      let attempt = 0;

      while (walletsPending.size > 0 && attempt < config.maxAttempts) {
        attempt += 1;
        // §9.3/§9.8/§12.2: freshness probes and genesis checks re-issued on every
        // attempt, SHARED across the run (4 per attempt) — through the
        // coordinated RPC surface.
        const shared = await issueSharedProbes(providers, config.observation.expectedGenesisHash);
        sharedCount += shared.genesis.length + shared.freshness.length;
        lastFreshness = { freshness: shared.freshness, headLag: shared.headLag };
        // D6-4 (§12.5 rows F15/F18; review fix 3): freshness/identity alerts
        // planned from the ACTUAL probe outcomes of THIS attempt.
        await planSharedProbeAlertsSafe(deps, uuid, clock, reg.runId, shared);

        for (const wallet of walletsPending) {
          const result = await observeWalletClaimEvidence({
            config: config.observation,
            wallet,
            providers,
            previousGenesisHashes: {},
            inventoryId: inventoryFact.inventoryId,
            clock,
            precomputedGenesis: shared.genesis,
            precomputedFreshness: shared.freshness,
            headLag: shared.headLag,
          });
          perWalletCount += deps.providers.length;
          deps.onWalletObserved?.(result);
          lastResultByWallet.set(wallet, result);

          if (!rowsByWallet.has(wallet)) rowsByWallet.set(wallet, []);
          rowsByWallet.get(wallet)!.push(
            ...observationRowsFromProviderResult(
              reg.runId,
              purpose,
              result,
              attempt,
              null,
              null,
              config.observation.gravevaultProgramId,
              config.observation.expectedAmmProgramId ?? null,
              inventoryFact.status,
            ),
          );

          const succeeded = result.observations.every((o) => o.responseStatus === "ok");
          if (succeeded) {
            governingByWallet.set(wallet, { result, attempt });
            walletsPending.delete(wallet);
          }
        }

        if (walletsPending.size === 0) break;
        const delay = retryDelayMs(attempt);
        if (delay === null) {
          // D6-A-4.14: ladder exhausted — affected wallets stay unverified; the
          // failed attempts are still recorded (their rows are honest evidence).
          anyExhausted = true;
          break;
        }
        await sleep(delay);
      }

      // RPC provider health from the ACTUAL last-attempt outcomes (finding 6).
      updateProviderHealthFromResults(deps.health, lastResultByWallet.values());

      // Finding 5 — wallet-failure isolation: a failed wallet transaction
      // records the affected wallet and continues the unrelated wallets
      // (§13.3: "a failure in one wallet's transaction is isolated and does
      // not affect the processing of other wallets — the runner continues
      // with the remaining wallets"). The run is completed honestly as
      // incomplete for the affected wallets.
      const failedWallets: Array<{ wallet: string; error: string }> = [];
      // D6-5 (§14.2): the run-level artifact identity — digest, pointer tag,
      // and status — captured from THIS run's governing reconciliations so
      // the watchlist display can show the digest/pointer-tag/D5-gate triple
      // alongside the per-wallet evidence (§14.2; review finding 3). First
      // non-null reconciliation wins (the artifact is run-scoped); nulls
      // stay null — never guessed.
      let runArtifactSha256: string | null = null;
      let runArtifactStatus: string | null = null;
      let runArtifactPointerTag: string | null = null;

      for (const wallet of wallets) {
        // Composition: from the governing (successful) attempt when one exists;
        // otherwise from the LAST attempt's rows (a failed read is honest
        // evidence — never upgraded by repetition, F2).
        const governing = governingByWallet.get(wallet) ?? null;
        const composedSource = governing ? governing.result : (lastResultByWallet.get(wallet) ?? null);
        let composed: D6ClassificationResult | null = null;
        if (composedSource !== null) {
          const reconciliation = deps.reconcileWallet ? await deps.reconcileWallet(wallet) : null;
          if (
            reconciliation !== null &&
            runArtifactStatus === null
          ) {
            runArtifactSha256 = reconciliation.artifactSha256 ?? null;
            runArtifactStatus = reconciliation.status === "not-evaluated" ? "not-loaded" : reconciliation.status;
            runArtifactPointerTag = reconciliation.artifactPointerTag ?? null;
          }
          composed = composeClassification({
            run: composedSource,
            reconciliation,
            inventory: inventoryFact,
            clock,
          });
          COMPOSED_SOURCE.set(composed, composedSource);
        }

        const governingAttempt = governing
          ? governing.attempt
          : (rowsByWallet.get(wallet)!.at(-1)?.attemptNo ?? attempt);
        // Finding 4: when the classification is based on POSITIVE ClaimRecord
        // evidence, claim_obs_id references an observation that CONTAINS the
        // ClaimRecord — never an absence row merely because it has a higher
        // context slot. Disagreement/context-slot evidence stays on the
        // classification row (disagreement fields) and the recon governor.
        const positiveEvidence = composed ? claimEvidenceFromRows(composedSource!) === "record-present" : false;
        const governingObsIndex = governingObsIndices(rowsByWallet.get(wallet)!, governingAttempt, positiveEvidence);

        try {
          // §13.3: ALL writes for this wallet in this run — every attempt's
          // observation rows, the classification, conditionally the transition —
          // form ONE transaction (advisory lock first; rollback on any error).
          const clsInsert =
            composed && composed.classification !== null
              ? classificationInsertFromResult(reg.runId, composed, governingObsIndex, governingAttempt)
              : null;
          const transition =
            composed && composed.classification !== null && composedSource !== null
              ? transitionCandidateFromComposition(
                  purpose,
                  composedSource,
                  composed,
                  deps.inventoryProvider?.poolAddress ?? "unknown",
                  config.observation.cluster,
                )
              : null;
          // D6-4 (§18.1 PR 5): §12.5 alert rows joined into the SAME wallet
          // transaction when the alert pipeline is configured; when absent,
          // this stays empty exactly as D6-3 shipped it. Review fix 5: a
          // planning failure is reported through the health emitter (never a
          // silent empty success) while the wallet continues (isolation).
          const alerts: D6AlertInsert[] = await planWalletAlertRowsSafe(deps, uuid, clock, reg.runId, {
            wallet,
            runId: reg.runId,
            composed,
            composedSource,
            rows: rowsByWallet.get(wallet)!,
            createdAtMs: clock(),
          });
          await deps.store.persistWalletEvidence({
            runId: reg.runId,
            wallet,
            purpose,
            observations: rowsByWallet.get(wallet)!,
            classification: clsInsert,
            transition,
            alerts,
          });
          walletResults.push({
            wallet,
            classification: composed?.classification ?? "unverified",
            authoritative: composed?.evidenceClass === "authoritative",
            persisted: true,
            error: null,
          });
        } catch (e) {
          const error = e instanceof Error ? e.message : String(e);
          failedWallets.push({ wallet, error });
          walletResults.push({
            wallet,
            classification: composed?.classification ?? "unverified",
            authoritative: composed?.evidenceClass === "authoritative",
            persisted: false,
            error,
          });
          await deps.health.emit({
            eventId: uuid(),
            kind: "incomplete-runs",
            priority: "high",
            message: `wallet ${wallet} in run ${reg.runId} failed persistence — wallet recorded INCOMPLETE, unrelated wallets continue (§13.3 isolation)`,
            payload: { runId: reg.runId, wallet, error },
            createdAtMs: clock(),
          });
        }
      }

      // Run outcome records incompleteness honestly: exhausted ladder ⇒
      // retry-exhausted; failed wallet units ⇒ aborted with the affected
      // wallets named in error_summary.
      const outcome: D6RunOutcome = anyExhausted
        ? "retry-exhausted"
        : failedWallets.length > 0
          ? "aborted"
          : "completed";
      const errorSummary =
        [
          anyExhausted ? "retry ladder exhausted for at least one wallet (§12.2)" : null,
          failedWallets.length > 0
            ? `run incomplete: wallet(s) ${failedWallets.map((w) => w.wallet).join(", ")} failed persistence and were recorded as incomplete (§13.3 isolation)`
            : null,
        ]
          .filter(Boolean)
          .join("; ") || null;
      await deps.store.completeRun(reg.runId, {
        ...outcomeBase,
        outcome,
        finishedAt: new Date(clock()),
        artifactSha256: runArtifactSha256,
        artifactStatus: runArtifactStatus,
        artifactPointerTag: runArtifactPointerTag,
        providerFreshness: lastFreshness,
        errorSummary,
      });

      // D6-4 (§18.1 PR 5): one pipeline pass per tick — persist + first
      // attempts for new alert rows, due retries/failovers/replays, and the
      // §12.5 escalation scan. Reuses THIS tick's cadence; there is no second
      // scheduler. A pipeline failure is disclosed, never breaks the run
      // result (wallet isolation, §13.3).
      if (deps.alertPipeline) {
        try {
          await deps.alertPipeline.processTick(new Date(clock()));
        } catch (e) {
          // Review fix 5 — a pipeline failure is NEVER silently swallowed:
          // the monitoring data of this tick may now exist WITHOUT its alert
          // rows, and exactly that gap is reported through the
          // store-independent health emitter (§12.8 OOB path — it does not
          // depend on the store that just failed). Alert rows are durable
          // store rows; the next tick's pass resumes from them.
          const detail = e instanceof Error ? e.message : String(e);
          try {
            await deps.health.emit({
              eventId: uuid(),
              kind: "alert-pipeline-failure",
              priority: "high",
              message: `alert pipeline pass FAILED in run ${reg.runId}: ${detail} — monitoring data of this tick may exist without corresponding alert rows; the next tick resumes from the durable rows (failure reported, never silent)`,
              payload: { runId: reg.runId, error: detail },
              createdAtMs: clock(),
            });
          } catch {
            // The health emitter is itself failing — no further independent
            // channel exists; the run outcome above remains the durable record.
          }
        }
      }

      // Health snapshot from ACTUAL component state (finding 6): scheduler
      // healthy only after a SUCCESSFUL tick; incomplete runs read from the
      // store and reported accurately.
      const incomplete = await deps.store.incompleteRuns(30 * 60_000, new Date(clock()));
      deps.health.setIncompleteRuns(incomplete.length, incomplete.map((r) => r.runKey));
      if (incomplete.length > 0) {
        await deps.health.emit({
          eventId: uuid(),
          kind: "incomplete-runs",
          priority: "warning",
          message: `${incomplete.length} monitoring run(s) stuck incomplete past the completion budget: ${incomplete.map((r) => r.runKey).join(", ")}`,
          payload: { runKeys: incomplete.map((r) => r.runKey) },
          createdAtMs: clock(),
        });
      }
      if (outcome === "completed") {
        deps.health.setScheduler("healthy");
      } else {
        deps.health.setScheduler("degraded");
      }

      return {
        ...base,
        runId: reg.runId,
        outcome,
        walletResults,
        requestCounts: { shared: sharedCount, perWallet: perWalletCount },
        detail: `run executed (${wallets.length} wallet(s), outcome ${outcome}${failedWallets.length > 0 ? `, ${failedWallets.length} wallet unit(s) incomplete` : ""})`,
        coordinationVisibility: admission.visibility,
      };
    } catch (e) {
      // Finding 5 — exceptions during the run lifecycle: record the run as
      // aborted (best effort — the store may itself be the failure), emit the
      // failure out of band, and leave the lease cleanup to the finally.
      const detail = e instanceof Error ? e.message : String(e);
      deps.health.setScheduler("degraded");
      try {
        await deps.store.completeRun(reg.runId, {
          outcome: "aborted",
          finishedAt: new Date(clock()),
          errorSummary: `run aborted by an unexpected failure: ${detail}`,
        });
      } catch {
        // The store may itself be unavailable — the OOB path below reports it.
      }
      await deps.health.emit({
        eventId: uuid(),
        kind: "run-failed",
        priority: "critical",
        message: `run ${reg.runId} aborted by an unexpected failure: ${detail}`,
        payload: { runId: reg.runId, runKey, error: detail },
        createdAtMs: clock(),
      });
      return { ...base, runId: reg.runId, status: "failed", outcome: "aborted", detail: `run aborted: ${detail}` };
    }
  } finally {
    await deps.coordination.releaseRun(admission.leaseId, admission.generation);
  }
}

/**
 * Finding 4: the health surface's coordination vocabulary differs from the
 * admission visibility vocabulary — map explicitly (external + qualified
 * point ⇒ "qualified"; visibility none ⇒ not provable ⇒ "unqualified").
 */
/**
 * Final correction round, finding 2: the recorded provider quota is PER
 * SECOND (per 1000 ms). The usable runtime window budget must therefore be
 * SCALED proportionally to the configured window duration and divided by the
 * approved safety factor — never reused verbatim (an unscaled budget would
 * over-allow on shorter windows and under-allow on longer ones). Floor ⇒
 * conservative (fail closed); a scale so small it floors to 0 disables RPC
 * issuance entirely, which is the safe direction.
 */
export function scaledProviderWindowBudget(
  budget: NonNullable<D6CoordinationConfig["providerWindowBudget"]>,
): number {
  return Math.max(0, Math.floor((budget.quotaPerSecond * budget.windowMs / 1000) / budget.safetyFactor));
}

function coordinationHealthFromVisibility(
  visibility: "local-only" | "external" | "none",
): D6CoordinationHealth {
  if (visibility === "external") return "qualified";
  if (visibility === "local-only") return "local-only";
  return "unqualified";
}

/**
 * §19.3/F27-B — the admission-controlled RPC surface (finding 1): EVERY
 * provider request reserves an in-flight slot and a window debit BEFORE the
 * request is issued, and releases the in-flight slot on completion or failure
 * with positive client-side termination evidence. When the in-flight cap or
 * the window budget is exhausted, the request WAITS (bounded — the §19.3
 * backpressure order: concurrency reduction → wait) and then REFUSES the
 * attempt as an RPC failure (the retry ladder re-issues it) — no request is
 * ever admitted beyond the recorded limits (D6-A-16.22).
 */
export function admissionControlledRpc(
  inner: D6Rpc,
  providerId: string,
  opts: {
    coordination: D6CoordinationPoint;
    instanceId: string;
    limits: RequestLimits;
    clock: () => number;
    sleep: (ms: number) => Promise<void>;
    /** Bounded total wait for admission before refusing (§19.3 backpressure). */
    maxWaitMs?: number;
  },
): D6Rpc {
  const issue = async <T>(op: string, call: () => Promise<T>): Promise<T> => {
    const deadline = opts.clock() + (opts.maxWaitMs ?? 5_000);
    // The wait is bounded BOTH by the clock deadline and by a round count:
    // a host clock that never advances (or a no-op test clock) must still
    // terminate in the refuse path — §19.3 backpressure waits, then refuses.
    const maxRounds = 200;
    let rounds = 0;
    for (;;) {
      const res = await opts.coordination.reserveRequest(providerId, opts.instanceId, opts.limits);
      if (res.reserved) {
        try {
          const out = await call();
          await opts.coordination.releaseInFlight(res.reservation, { kind: "completed", detail: `${op} completed` });
          return out;
        } catch (e) {
          // Positive client-side termination evidence: the failure was
          // locally confirmed by the holder — the slot releases correctly on
          // failure too (finding 1); the window debit stays consumed.
          await opts.coordination.releaseInFlight(res.reservation, {
            kind: "failed",
            detail: `${op} failed: ${e instanceof Error ? e.message : String(e)}`,
          });
          throw e;
        }
      }
      rounds += 1;
      if (opts.clock() >= deadline || rounds >= maxRounds) {
        throw new D6RpcError(
          "unavailable",
          `${op} admission refused: ${res.reason === "in-flight-cap" ? "per-provider in-flight cap reached" : "provider window budget exhausted (§19.3/F27-A)"}`,
        );
      }
      await opts.sleep(res.reason === "in-flight-cap" ? 50 : 100);
    }
  };
  return {
    getGenesisHash: () => issue("getGenesisHash", () => inner.getGenesisHash()),
    getSlotFinalized: () => issue("getSlot", () => inner.getSlotFinalized()),
    getMultipleAccountsFinalized: (keys, minContextSlot) =>
      issue("getMultipleAccounts", () => inner.getMultipleAccountsFinalized(keys, minContextSlot)),
    getAccountFinalized: (key, minContextSlot) =>
      issue("getAccountInfo", () => inner.getAccountFinalized(key, minContextSlot)),
  };
}

/**
 * Finding 2 — the §12.1 degraded-mode read-only path: when the store is
 * unavailable, the claim-evidence observation continues WITHOUT any database
 * write. One observation pass (no ladder — degraded mode bounds request
 * spend), composition computed in-memory for the operator surface, nothing
 * persisted.
 */
async function observeReadOnly(
  deps: D6TickDeps,
  providers: D6ProviderInput[],
  clock: () => number,
): Promise<{
  walletResults: D6TickResult["walletResults"];
  sharedCount: number;
  perWalletCount: number;
}> {
  const { config } = deps;
  let inventoryFact: D6InventoryFact;
  try {
    inventoryFact = deps.inventoryProvider
      ? await deps.inventoryProvider.load()
      : { status: "missing", inventoryId: null, version: null, membership: "unknown", scopeMatch: false };
  } catch {
    inventoryFact = { status: "missing", inventoryId: null, version: null, membership: "unknown", scopeMatch: false };
  }
  if (inventoryFact.status !== "approved") {
    // Scope unverifiable AND store down: nothing is observed (fail closed),
    // the OOB event above already reports the outage.
    return { walletResults: [], sharedCount: 0, perWalletCount: 0 };
  }
  const wallets: string[] = deps.kind === "scheduled" ? (deps.inventoryProvider?.wallets() ?? []) : [deps.scope];
  const walletResults: D6TickResult["walletResults"] = [];
  let sharedCount = 0;
  let perWalletCount = 0;
  const shared = await issueSharedProbes(providers, config.observation.expectedGenesisHash);
  sharedCount += shared.genesis.length + shared.freshness.length;
  const readOnlyResults: D6ObservationRunResult[] = [];
  for (const wallet of wallets) {
    const result = await observeWalletClaimEvidence({
      config: config.observation,
      wallet,
      providers,
      previousGenesisHashes: {},
      inventoryId: inventoryFact.inventoryId,
      clock,
      precomputedGenesis: shared.genesis,
      precomputedFreshness: shared.freshness,
      headLag: shared.headLag,
    });
    perWalletCount += providers.length;
    readOnlyResults.push(result);
    deps.onWalletObserved?.(result);
    let composed: D6ClassificationResult | null = null;
    try {
      const reconciliation = deps.reconcileWallet ? await deps.reconcileWallet(wallet) : null;
      composed = composeClassification({ run: result, reconciliation, inventory: inventoryFact, clock });
      COMPOSED_SOURCE.set(composed, result);
    } catch {
      composed = null;
    }
    walletResults.push({
      wallet,
      classification: composed?.classification ?? "unverified",
      authoritative: composed?.evidenceClass === "authoritative",
      persisted: false, // READ-ONLY: nothing persisted during a store outage
      error: null,
    });
  }
  // Finding 4: provider health reflects the ACTUAL read-only outcomes — the
  // degraded path must not leave provider state stale/default.
  updateProviderHealthFromResults(deps.health, readOnlyResults);
  return { walletResults, sharedCount, perWalletCount };
}

/**
 * Finding 4/6: RPC provider health from the ACTUAL observation outcomes —
 * used in BOTH the persisted path and the degraded read-only path (a store
 * outage must not freeze provider health at stale values).
 */
function updateProviderHealthFromResults(
  health: D6HealthEmitter,
  results: Iterable<D6ObservationRunResult>,
): void {
  const byProvider = new Map<string, { ok: number; failed: number }>();
  for (const result of results) {
    for (const o of result.observations) {
      const acc = byProvider.get(o.providerId) ?? { ok: 0, failed: 0 };
      if (o.responseStatus === "ok") acc.ok += 1;
      else acc.failed += 1;
      byProvider.set(o.providerId, acc);
    }
  }
  for (const [providerId, acc] of byProvider) {
    if (acc.ok > 0 && acc.failed === 0) health.setRpcProvider(providerId, "healthy");
    else if (acc.ok > 0) health.setRpcProvider(providerId, "degraded");
    else health.setRpcProvider(providerId, "unavailable");
  }
}

/**
 * Governing-row indices (finding 4): when the classification is based on
 * POSITIVE ClaimRecord evidence, the claim governor is — among the governing
 * attempt's authoritative rows — the highest-context-slot row that actually
 * CONTAINS the ClaimRecord (claim_record_present = true). An absence row is
 * NEVER selected as the claim governor merely because its context slot is
 * higher; §9.4's positive-evidence preservation means the record-present row
 * is the evidence the classification stands on. The reconciliation governor
 * tracks the highest-slot authoritative row (carrying the registry/artifact
 * evidence), so provider disagreement and context-slot facts remain
 * separately queryable: the absence row is still persisted in full, the
 * classification carries `disagreement` + `governing_context_slot`, and the
 * recon_obs_id references the counter-evidence row. Indexes resolve to
 * obs_ids inside the wallet transaction (no id exists before insert).
 */
export function governingObsIndices(
  attemptRows: D6ObservationInsert[],
  governingAttempt: number,
  positiveEvidence: boolean,
): { claim: number | null; recon: number | null } {
  let bestClaim: number | null = null;
  let bestClaimSlot: bigint | null = null;
  let bestRecon: number | null = null;
  let bestReconSlot: bigint | null = null;
  attemptRows.forEach((row, i) => {
    if (row.attemptNo !== governingAttempt) return;
    // Recon governor: highest-slot authoritative row (registry/artifact evidence).
    if (row.evidenceClass === "authoritative" && row.contextSlot !== null) {
      if (bestReconSlot === null || row.contextSlot > bestReconSlot) {
        bestReconSlot = row.contextSlot;
        bestRecon = i;
      }
    }
    // Claim governor (finding 3): with POSITIVE ClaimRecord evidence, the
    // claim_obs_id references an observation that actually CONTAINS the
    // ClaimRecord — the highest-slot record-present row of the governing
    // attempt — EVEN IF that observation is provisional (the reference is
    // about which observation the classification stands on, not about its
    // strength class). If NO positive observation was persisted, the
    // reference stays NULL: an absence observation is NEVER substituted for
    // positive evidence, regardless of its context slot.
    if (!positiveEvidence || row.claimRecordPresent !== true) return;
    const slot = row.contextSlot ?? BigInt(-1);
    if (bestClaimSlot === null || slot > bestClaimSlot) {
      bestClaimSlot = slot;
      bestClaim = i;
    }
  });
  return { claim: bestClaim, recon: bestRecon };
}

export { createLocalOnlyCoordination };
