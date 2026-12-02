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
} from "./coordination";
import {
  createD6HealthEmitter,
  probeStoreAvailability,
  type D6HealthEmitter,
  type D6HealthSinkConfig,
} from "./health";
import { D6_HEAD_LAG_TOLERANCE_SLOTS } from "./config";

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
}

export type D6TickStatus =
  | "executed"
  | "skipped-overlap"
  | "skipped-duplicate-run-key"
  | "refused-capacity-unresolved"
  | "refused-coordination"
  | "store-unavailable";

export interface D6TickResult {
  status: D6TickStatus;
  runId: string | null;
  runKey: string;
  outcome: D6RunOutcome | "not-started" | "skipped";
  walletResults: Array<{ wallet: string; classification: string; authoritative: boolean }>;
  detail: string;
  /** Per-attempt request counts (D6-A-16.1 instrumentation): shared probes +
   * genesis checks, and per-wallet batched reads. */
  requestCounts: { shared: number; perWallet: number };
  heartbeat: { accepted: boolean; detail: string };
  disclosures: string[];
  coordinationVisibility: "local-only" | "external" | "none";
}

/**
 * Execute ONE monitoring tick (§18.1 PR 4 `runner.ts`). Library code — the
 * hosting platform's scheduled invocation calls this; there is no always-on
 * process and no production deployment in this PR.
 */
export async function runD6Tick(deps: D6TickDeps): Promise<D6TickResult> {
  const clock = deps.clock ?? Date.now;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const uuid = deps.uuid ?? randomUUID;
  const instanceId = deps.instanceId ?? "local-runner";
  const { config } = deps;
  const purpose: "scheduled" | "on_demand" = deps.kind === "scheduled" ? "scheduled" : "on_demand";

  // §12.8 mechanism 4: heartbeat at tick execution REGARDLESS of what follows.
  const heartbeat = await deps.health.ping({ kind: deps.kind, scope: deps.scope, tick_ms: deps.tickMs });

  const runKey = d6RunKey(deps.kind, deps.tickMs, deps.scope);
  const base: D6TickResult = {
    status: "executed",
    runId: null,
    runKey,
    outcome: "not-started",
    walletResults: [],
    detail: "",
    requestCounts: { shared: 0, perWallet: 0 },
    heartbeat,
    disclosures: config.disclosures,
    coordinationVisibility: config.coordination.mode === "local-only" ? "local-only" : "external",
  };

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
    return {
      ...base,
      status: "skipped-overlap",
      outcome: "skipped",
      detail: `admission refused (${admission.reason}) — overlapping tick skipped, gap visible (§19.3)`,
      coordinationVisibility: admission.visibility,
    };
  }

  // ── Capacity basis (§19.1/OD-28; fail closed when unresolved) ───────────
  if (config.capacityMaxInventory === null) {
    await deps.coordination.releaseRun(admission.leaseId, admission.generation);
    return {
      ...base,
      status: "refused-capacity-unresolved",
      outcome: "not-started",
      detail: "capacity input N unrecorded (OD-28) — §19.1 envelope unassessable; scheduled enablement fails closed (D6-A-16.13)",
    };
  }

  // ── Store availability (§12.8 hierarchy row 1) ──────────────────────────
  const availability = await probeStoreAvailability(() => deps.store.ping(), 5_000, clock);
  if (!availability.available) {
    const event = {
      eventId: uuid(),
      kind: "store-unavailable" as const,
      priority: "critical" as const,
      message: `D6 store unavailable: ${availability.detail} — classification suspended (no state without persistence, §13.3); claim-evidence observation continues read-only; this event was emitted WITHOUT any database write (§12.8)`,
      payload: { runKey, detail: availability.detail },
      createdAtMs: clock(),
    };
    const delivery = await deps.health.emit(event);
    await deps.coordination.releaseRun(admission.leaseId, admission.generation);
    return {
      ...base,
      status: "store-unavailable",
      outcome: "not-started",
      detail: `store unavailable (OOB event ${event.eventId} delivery state: ${delivery.state}) — no DB write attempted (§12.8/D6-A-4.20)`,
    };
  }

  // ── Run registration (idempotent per run_key, D6-A-4.1) ─────────────────
  const reg = await deps.store.registerRun({
    runId: uuid(),
    runKind: deps.kind,
    runKey,
    triggerContext:
      deps.kind === "on_demand" ? { scope: deps.scope, instanceId } : { instanceId },
    startedAt: new Date(deps.tickMs),
    softwareVersion: config.softwareVersion,
    cluster: config.observation.cluster,
    genesisHash: config.observation.expectedGenesisHash,
  });
  if (reg.alreadyPresent) {
    await deps.coordination.releaseRun(admission.leaseId, admission.generation);
    return {
      ...base,
      runId: reg.runId,
      status: "skipped-duplicate-run-key",
      outcome: "skipped",
      detail: "run_key already registered — second worker no-ops on the unique constraint (D6-A-4.1)",
    };
  }

  // ── Inventory load (fail closed; never invented) ────────────────────────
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
    await deps.coordination.releaseRun(admission.leaseId, admission.generation);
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
    // attempt, SHARED across the run (4 per attempt).
    const shared = await issueSharedProbes(deps.providers, config.observation.expectedGenesisHash);
    sharedCount += shared.genesis.length + shared.freshness.length;
    lastFreshness = { freshness: shared.freshness, headLag: shared.headLag };

    for (const wallet of walletsPending) {
      const result = await observeWalletClaimEvidence({
        config: config.observation,
        wallet,
        providers: deps.providers,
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

  for (const wallet of wallets) {
    // Composition: from the governing (successful) attempt when one exists;
    // otherwise from the LAST attempt's rows (a failed read is honest
    // evidence — never upgraded by repetition, F2).
    const governing = governingByWallet.get(wallet) ?? null;
    const composedSource = governing ? governing.result : (lastResultByWallet.get(wallet) ?? null);
    let composed: D6ClassificationResult | null = null;
    if (composedSource !== null) {
      const reconciliation = deps.reconcileWallet ? await deps.reconcileWallet(wallet) : null;
      composed = composeClassification({
        run: composedSource,
        reconciliation,
        inventory: inventoryFact,
        clock,
      });
      COMPOSED_SOURCE.set(composed, composedSource);
    }

    // §13.3: ALL writes for this wallet in this run — every attempt's
    // observation rows, the classification, conditionally the transition —
    // form ONE transaction (advisory lock first; rollback on any error).
    const governingAttempt = governing ? governing.attempt : rowsByWallet.get(wallet)!.at(-1)!.attemptNo;
    const governingObsIndex = governingObsIndices(rowsByWallet.get(wallet)!, governingAttempt);
    const clsInsert =
      composed && composed.classification !== null
        ? classificationInsertFromResult(reg.runId, composed, governingObsIndex)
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
    const alerts: D6AlertInsert[] = []; // D6-3 creates no alert rows (pipeline = D6-4)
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
    });
  }

  const outcome: D6RunOutcome = anyExhausted ? "retry-exhausted" : "completed";
  await deps.store.completeRun(reg.runId, {
    ...outcomeBase,
    outcome,
    finishedAt: new Date(clock()),
    providerFreshness: lastFreshness,
    errorSummary: anyExhausted ? "retry ladder exhausted for at least one wallet (§12.2)" : null,
  });
  await deps.coordination.releaseRun(admission.leaseId, admission.generation);
  return {
    ...base,
    runId: reg.runId,
    outcome,
    walletResults,
    requestCounts: { shared: sharedCount, perWallet: perWalletCount },
    detail: `run executed (${wallets.length} wallet(s), outcome ${outcome})`,
    coordinationVisibility: admission.visibility,
  };
}

/**
 * Governing-row indices: within the governing attempt, the highest-context
 * authoritative row is the claim-evidence governor (§13.3 item 3: the more
 * recent ledger view governs). Indexes resolve to obs_ids inside the wallet
 * transaction (store-side mapping — no id can be known before insert).
 */
function governingObsIndices(
  attemptRows: D6ObservationInsert[],
  governingAttempt: number,
): { claim: number | null; recon: number | null } {
  let bestIdx: number | null = null;
  let bestSlot: bigint | null = null;
  attemptRows.forEach((row, i) => {
    if (row.attemptNo !== governingAttempt) return;
    if (row.evidenceClass !== "authoritative" || row.contextSlot === null) return;
    if (bestSlot === null || row.contextSlot > bestSlot) {
      bestSlot = row.contextSlot;
      bestIdx = i;
    }
  });
  return { claim: bestIdx, recon: null };
}

export { createLocalOnlyCoordination };
