// D6-3 store — PostgreSQL persistence with §13.3 write semantics
// (GY-D6-SPEC-002 v1.16-draft §13.2/§13.3, F4/F5/F16/F20/F21).
//
// Write-unit contract (§13.3 item 1): ALL writes for one wallet in one run —
// observations, classification, conditionally a transition — form ONE
// transaction that begins with `pg_advisory_xact_lock(key)` (the §13.3 F20
// mapping from lockKey.ts) and ends with COMMIT; any error rolls back the
// whole wallet unit and the transaction-scoped lock is released by teardown
// (D6-A-4.8, D6-A-9.7). The runner continues with other wallets.
//
// Ordering (§13.3 item 3, F20 correction B): slots govern, not timestamps.
// An observation whose context_slot is older than the wallet's latest
// accepted authoritative context_slot is persisted but marked
// context_stale = true and can never source a transition. NULL-context and
// provisional rows are never authoritative candidates by construction
// (D6-A-9.6). The accepted authoritative history never moves backwards
// across runs (D6-A-9.8).
//
// Idempotency (§12.4/§13.3): duplicate scheduled runs no-op on the
// d6_monitor_runs.run_key UNIQUE constraint (D6-A-4.1); observation rows are
// idempotent per (run_id, wallet, provider_id, attempt_no) (D6-A-4.3); the
// classification UNIQUE (run_id, wallet) makes a duplicate worker's second
// composition a no-op (D6-A-4.18); equal-slot re-composition produces no
// duplicate transition (D6-A-9.5).
//
// D6-3 does NOT implement the alert/delivery pipeline (D6-4, §18.1 PR 5):
// the d6_alerts TABLE exists (part of the §13.2 schema), and the store
// exposes the alert-insert hook so D6-4 can join the wallet transaction, but
// no D6-3 code path creates alert rows.

import { createHash } from "node:crypto";
import postgres, { type Sql } from "postgres";

import { D6_MIGRATIONS } from "./migrations";
import { walletAdvisoryLockKey } from "./lockKey";

// ---------------------------------------------------------------------------
// Row-input types (store-level; the runner maps D6-2 library types onto these)
// ---------------------------------------------------------------------------

export type D6RunKind = "scheduled" | "on_demand";
export type D6RunOutcome =
  | "running"
  | "completed"
  | "retry-exhausted"
  | "inventory-rejected"
  | "cluster-mismatch"
  | "artifact-unavailable"
  | "d5-gate-unsatisfied"
  | "aborted";

export interface D6RunRegistration {
  runId: string;
  runKind: D6RunKind;
  runKey: string;
  triggerContext: Record<string, unknown> | null;
  startedAt: Date;
  softwareVersion: string;
  cluster: string | null;
  genesisHash: string | null;
}

/** Column subset of d6_monitor_runs updated at completion. */
export interface D6RunCompletion {
  outcome: D6RunOutcome;
  finishedAt: Date;
  inventoryId?: string | null;
  inventoryStatus?: string | null;
  artifactSha256?: string | null;
  artifactStatus?: string | null;
  /** D6-5 (§14.2): the stable-pointer tag the artifact reconciled through. */
  artifactPointerTag?: string | null;
  d5AcceptanceRef?: string | null;
  providerFreshness?: Record<string, unknown> | null;
  freshnessAssurance?: "relative-only";
  providerIndependenceRef?: string | null;
  clockOffsetEstimateMs?: bigint | null;
  clockOffsetUncertaintyMs?: bigint | null;
  timeReferenceStatus?: "ok" | "degraded" | "unavailable" | "non-independent" | null;
  genesisHash?: string | null;
  errorSummary?: string | null;
}

export interface D6ObservationInsert {
  runId: string;
  wallet: string;
  providerId: string;
  providerRole: "primary" | "secondary";
  attemptNo: number;
  purpose: "scheduled" | "on_demand";
  evidenceClass: "authoritative" | "provisional";
  commitment: "finalized" | "confirmed";
  rpcMethod: "get_multiple_accounts" | "get_account_info";
  batchSharedContext: boolean;
  referenceSlot: bigint | null;
  minContextSlot: bigint | null;
  contextSlot: bigint | null;
  responseStatus:
    | "ok"
    | "timeout"
    | "error"
    | "stale"
    | "below_min_context"
    | "batch_unavailable";
  errorCode: string | null;
  errorDetail: string | null;
  claimRecordPda: string | null;
  claimRecordPresent: boolean | null;
  claimRecordOwnerValid: boolean | null;
  claimRecordDiscriminatorValid: boolean | null;
  claimRecordData: Record<string, unknown> | null;
  claimedAtSlot: bigint | null;
  claimedAtTs: bigint | null;
  recordAnomaly: boolean;
  recordAnomalyDetail: string | null;
  poolRegistryPresent: boolean | null;
  poolRegistryAmmProgramId: string | null;
  artifactSha256: string | null;
  artifactStatus: string | null;
  leafPresent: boolean | null;
  proofVerified: boolean | null;
  genesisHash: string | null;
  gravevaultProgramId: string | null;
  expectedAmmProgramId: string | null;
  identityOk: boolean | null;
  inventoryId: string | null;
  inventoryStatus: string | null;
  observedAt: Date;
}

export interface D6ClassificationInsert {
  runId: string;
  wallet: string;
  classification: "claimed" | "confirmed-unclaimed" | "wallet-without-leaf" | "unverified";
  claimEvidence: "record-present" | "record-absent" | "record-unavailable";
  artifactReconciliation:
    | "verified"
    | "unavailable"
    | "stale"
    | "corrupt"
    | "mismatch"
    | "d5-gated"
    | "not-applicable";
  authoritative: boolean;
  reasonCode: string | null;
  reasonDetail: string | null;
  /**
   * Governing claim-evidence / reconciliation rows by INDEX into the input
   * observation array (§13.3 item 3: the highest accepted authoritative
   * context slot governs). Resolved to obs_ids inside the wallet transaction
   * — no id can be known before insert. NULL = not applicable.
   */
  claimObsIndex: number | null;
  reconObsIndex: number | null;
  /**
   * The attempt whose observations ACTUALLY support this classification
   * (finding 3): transition eligibility is evaluated against the governing
   * attempt's rows only — a failed/provisional EARLIER attempt is preserved
   * as honest audit evidence but never poisons a later authoritative retry.
   */
  governingAttemptNo: number | null;
  disagreement: boolean;
  disagreementDetail: Record<string, unknown> | null;
  governingContextSlot: bigint | null;
  composedAt: Date;
}

/**
 * A transition CANDIDATE supplied by the composer. The writer re-validates
 * every §13.3 precondition — supplying a candidate is never sufficient:
 * provisional source (D6-A-4.6), stale/NULL-context inputs (D6-A-9.6),
 * an older governing slot (D6-A-9.8), and an unchanged classification
 * (D6-A-9.5) are all refused inside the transaction.
 */
export interface D6TransitionCandidate {
  wallet: string;
  poolAddress: string;
  cluster: string;
  inventoryId: string;
  newClassification: "claimed" | "confirmed-unclaimed" | "wallet-without-leaf" | "unverified";
  newReasonCode: string | null;
  claimedRecordSlot: bigint | null;
  /** On-chain claim timestamp (SECONDS, validator clock) for latency math (§12.9). */
  claimedAtTsSec: bigint | null;
  /** Host ms at composition (composed_at); end of the latency interval. */
  composedAtMs: number;
  recordedFrom: "scheduled" | "on_demand";
}

export interface D6AlertInsert {
  alertKey: string;
  priority: "info" | "warning" | "high" | "critical";
  kind: string;
  wallet: string | null;
  runId: string | null;
  clsId: bigint | null;
  message: string;
  payload: Record<string, unknown> | null;
  createdAt: Date;
}

export interface D6WalletWriteInput {
  runId: string;
  wallet: string;
  purpose: "scheduled" | "on_demand";
  observations: D6ObservationInsert[];
  classification: D6ClassificationInsert | null;
  transition: D6TransitionCandidate | null;
  /** Optional alert rows joined into the same wallet transaction (D6-4 hook). */
  alerts?: D6AlertInsert[];
}

export interface D6WalletWriteResult {
  lockKey: bigint;
  /** Latest authoritative classification seen in the post-lock re-read. */
  prevState: { clsId: bigint; classification: string } | null;
  /** The wallet's latest accepted authoritative context slot (§13.3 item 2). */
  acceptedContextSlot: bigint | null;
  insertedObservationIds: bigint[];
  /** Per-input-row stale marking (§13.3 item 3). */
  staleMarks: boolean[];
  classificationInserted: boolean;
  transitionInserted: boolean;
  transitionRefusal: string | null;
}

/** Typed refusal reasons for transition eligibility (all D6-A-tested). */
export type D6TransitionRefusal =
  | "provisional-source" // D6-A-4.6
  | "stale-or-null-context" // D6-A-9.4/9.6
  | "older-governing-slot" // D6-A-9.8
  | "unchanged-classification" // D6-A-9.5
  | "no-classification";

export class D6StoreError extends Error {
  constructor(
    message: string,
    readonly kind: "connection" | "constraint" | "usage",
  ) {
    super(message);
  }
}

// ---------------------------------------------------------------------------
// Pure planning — the §13.3 rules as a deterministic function (unit-tested
// without a database; the transactional executor below applies exactly this
// plan).
// ---------------------------------------------------------------------------

export interface D6WalletPreState {
  /** Latest authoritative classification (latest by composed_at — display ordering only). */
  authoritative: { clsId: bigint; classification: string } | null;
  /** Max context_slot across the authoritative observations feeding that classification. */
  acceptedContextSlot: bigint | null;
}

/** Per-observation staleness marking + the writer's transition decision (§13.3 item 3). */
export function planWalletWrite(
  pre: D6WalletPreState,
  input: Pick<D6WalletWriteInput, "observations" | "classification" | "transition">,
): { staleMarks: boolean[]; refusal: D6TransitionRefusal | null } {
  const staleMarks = input.observations.map((o) => {
    if (pre.acceptedContextSlot === null || o.contextSlot === null) return false;
    // Strictly older ⇒ stale; equal slots are idempotent, newer governs.
    return o.contextSlot < pre.acceptedContextSlot;
  });

  const refusal = transitionRefusal(pre, input, staleMarks);
  return { staleMarks, refusal };
}

function transitionRefusal(
  pre: D6WalletPreState,
  input: Pick<D6WalletWriteInput, "observations" | "classification" | "transition">,
  staleMarks: boolean[],
): D6TransitionRefusal | null {
  if (!input.transition || !input.classification) return input.transition ? "no-classification" : null;
  const cls = input.classification;
  // D6-A-4.6: a provisional classification can never source a transition.
  if (!cls.authoritative) return "provisional-source";
  // D6-A-9.8: the accepted authoritative history never moves backwards (the
  // most specific ordering cause is reported first — a stale row and an
  // older governing slot usually co-occur).
  const governing = cls.governingContextSlot;
  if (pre.acceptedContextSlot !== null && governing !== null && governing < pre.acceptedContextSlot) {
    return "older-governing-slot";
  }
  // D6-A-9.6: NULL-context or provisional observations can never source an
  // authoritative transition; D6-A-9.4: stale rows never feed composition;
  // a composition with NO governing slot against an accepted slot likewise
  // cannot order itself.
  //
  // Finding 3: eligibility is evaluated against the observations that
  // ACTUALLY support the final classification — the governing attempt's
  // rows. A failed or provisional EARLIER attempt is preserved as honest
  // audit evidence but does NOT invalidate a later successful authoritative
  // retry (which re-satisfied every authoritative requirement, F2).
  const govRows =
    cls.governingAttemptNo === null
      ? []
      : input.observations.filter((o) => o.attemptNo === cls.governingAttemptNo);
  if (govRows.length === 0) return "stale-or-null-context";
  const feedingInvalid = govRows.some((o) => {
    const idx = input.observations.indexOf(o);
    return o.contextSlot === null || o.evidenceClass === "provisional" || staleMarks[idx];
  });
  if (feedingInvalid || (pre.acceptedContextSlot !== null && governing === null)) {
    return "stale-or-null-context";
  }
  // D6-A-9.5: same classification ⇒ no duplicate transition.
  if (pre.authoritative !== null && pre.authoritative.classification === cls.classification) {
    return "unchanged-classification";
  }
  return null;
}

// ---------------------------------------------------------------------------
// §12.9 latency arithmetic — ONE shared library function (D6-A-17.15): the
// on-chain SECONDS value is converted ×1,000 to ms before subtraction against
// host ms; the result is reported in SECONDS. Negative-where-positive results
// are anomalous and reported unknown (NULL), never absorbed into statistics.
// ---------------------------------------------------------------------------

export function detectionLatencySeconds(
  claimedAtTsSec: bigint | null,
  composedAtMs: number,
): number | null {
  if (claimedAtTsSec === null) return null;
  const diffMs = composedAtMs - Number(claimedAtTsSec) * 1000;
  if (diffMs < 0) return null; // anomalous direction ⇒ unknown, never a negative pass
  return Math.floor(diffMs / 1000);
}

// ---------------------------------------------------------------------------
// The store
// ---------------------------------------------------------------------------

export interface D6StoreOptions {
  maxConnections?: number;
  /** Statement timeout ms for health probes (store-unavailable detection). */
  pingTimeoutMs?: number;
}

export interface D6Store {
  /** Raw sql handle — used by tests and the retention executor only. */
  readonly sql: Sql;
  applyMigrations(): Promise<void>;
  registerRun(reg: D6RunRegistration): Promise<{ runId: string; alreadyPresent: boolean }>;
  completeRun(runId: string, completion: D6RunCompletion): Promise<void>;
  persistWalletEvidence(input: D6WalletWriteInput): Promise<D6WalletWriteResult>;
  /** Pre-state read outside a write transaction (tests / diagnostics). */
  walletPreState(wallet: string): Promise<D6WalletPreState>;
  /** §12.3 restart recovery: run-row gap analysis inputs. */
  incompleteRuns(olderThanMs: number, now: Date): Promise<Array<{ runId: string; runKey: string; startedAt: Date }>>;
  /**
   * ATOMIC on-demand admission (D6-OD-19/28; finding 1): the daily-cap check
   * and the run registration are ONE operation. Concurrent requests serialize
   * on a transaction-scoped advisory lock, so the cap can never be exceeded
   * by a check-then-insert race — no row is inserted when the cap is
   * exhausted, and the returned reason distinguishes cap exhaustion from a
   * duplicate run_key.
   */
  registerOnDemandRun(
    reg: D6RunRegistration,
    dailyCap: number,
    dayStart: Date,
  ): Promise<{ runId: string; inserted: boolean; reason: "cap-exhausted" | "duplicate-run-key" | null }>;
  lastCompletedScheduledRun(): Promise<{ finishedAt: Date; outcome: string } | null>;
  /** Store-unavailable detection probe (§12.8 hierarchy row 1). */
  ping(): Promise<void>;
  close(): Promise<void>;
}


/** postgresjs runtime serializes BigInt as int8, but its 3.4 type union
 * omits bigint — this helper is the single conversion point (text params are
 * inferred as bigint by the server in BIGINT contexts). */

/** JSONB parameter helper: postgresjs templates accept only fragments/
 * serializable params — sql.json() produces a typed JSON parameter (its
 * JSONValue union is narrower than Record<string, unknown>, hence the cast). */
function jsonParam(
  handle: { json: (v: never) => postgres.Parameter },
  v: Record<string, unknown> | null | undefined,
): postgres.Parameter | null {
  if (v === null || v === undefined) return null;
  return handle.json(v as never);
}

function bigintParam(v: bigint | string | number | null | undefined): string | null {
  if (v === null || v === undefined) return null;
  return String(v);
}

export function createD6Store(url: string, options: D6StoreOptions = {}): D6Store {
  const sql = postgres(url, {
    max: options.maxConnections ?? 4,
    idle_timeout: 10,
    max_lifetime: 60 * 30,
    prepare: false,
    onnotice: () => {},
  });

  const store: D6Store = {
    sql,

    async applyMigrations(): Promise<void> {
      await sql.begin(async (tx) => {
        await tx.unsafe(`CREATE TABLE IF NOT EXISTS d6_schema_migrations (
          migration_id  INT PRIMARY KEY,
          name          TEXT NOT NULL,
          applied_at    TIMESTAMPTZ NOT NULL DEFAULT now()
        )`);
        const applied = await tx.unsafe(
          `SELECT migration_id FROM d6_schema_migrations ORDER BY migration_id`,
        );
        const appliedIds = new Set(applied.map((r) => Number(r.migration_id)));
        for (const m of D6_MIGRATIONS) {
          if (appliedIds.has(m.id)) continue;
          // One transaction per migration: the schema statements and the
          // ledger row commit atomically (safe to retry after failure).
          await tx.unsafe(m.sql);
          await tx.unsafe(`INSERT INTO d6_schema_migrations (migration_id, name) VALUES ($1, $2)`, [
            m.id,
            m.name,
          ]);
        }
      });
    },

    async registerRun(reg) {
      const inserted = await sql`
        INSERT INTO d6_monitor_runs
          (run_id, run_kind, run_key, trigger_context, started_at, software_version, cluster, genesis_hash)
        VALUES (${reg.runId}, ${reg.runKind}, ${reg.runKey},
                ${jsonParam(sql, reg.triggerContext)},
                ${reg.startedAt}, ${reg.softwareVersion}, ${reg.cluster}, ${reg.genesisHash})
        ON CONFLICT (run_key) DO NOTHING
        RETURNING run_id`;
      if (inserted.length > 0) return { runId: inserted[0].run_id, alreadyPresent: false };
      const existing = await sql`
        SELECT run_id FROM d6_monitor_runs WHERE run_key = ${reg.runKey}`;
      if (existing.length === 0) {
        throw new D6StoreError("registerRun: unique conflict reported but no row found", "constraint");
      }
      return { runId: existing[0].run_id, alreadyPresent: true };
    },

    async completeRun(runId, completion) {
      await sql`
        UPDATE d6_monitor_runs SET
          finished_at = ${completion.finishedAt},
          outcome = ${completion.outcome},
          inventory_id = COALESCE(${completion.inventoryId ?? null}, inventory_id),
          inventory_status = COALESCE(${completion.inventoryStatus ?? null}, inventory_status),
          artifact_sha256 = COALESCE(${completion.artifactSha256 ?? null}, artifact_sha256),
          artifact_status = COALESCE(${completion.artifactStatus ?? null}, artifact_status),
          artifact_pointer_tag = COALESCE(${completion.artifactPointerTag ?? null}, artifact_pointer_tag),
          d5_acceptance_ref = COALESCE(${completion.d5AcceptanceRef ?? null}, d5_acceptance_ref),
          provider_freshness = COALESCE(${jsonParam(sql, completion.providerFreshness ?? null)}, provider_freshness),
          freshness_assurance = COALESCE(${completion.freshnessAssurance ?? null}, freshness_assurance),
          provider_independence_ref = COALESCE(${completion.providerIndependenceRef ?? null}, provider_independence_ref),
          clock_offset_estimate_ms = COALESCE(${bigintParam(completion.clockOffsetEstimateMs)}, clock_offset_estimate_ms),
          clock_offset_uncertainty_ms = COALESCE(${bigintParam(completion.clockOffsetUncertaintyMs)}, clock_offset_uncertainty_ms),
          time_reference_status = COALESCE(${completion.timeReferenceStatus ?? null}, time_reference_status),
          genesis_hash = COALESCE(${completion.genesisHash ?? null}, genesis_hash),
          error_summary = COALESCE(${completion.errorSummary ?? null}, error_summary)
        WHERE run_id = ${runId}`;
    },

    async persistWalletEvidence(input): Promise<D6WalletWriteResult> {
      const lockKey = walletAdvisoryLockKey(input.wallet);
      return await sql.begin(async (tx) => {
        // §13.3 item 1: FIRST statement of the transaction.
        await tx`SELECT pg_advisory_xact_lock(${bigintParam(lockKey)})`;

        // §13.3 item 2: post-lock re-read of both governing values.
        const prevRows = await tx`
          SELECT cls_id, classification FROM d6_classifications
          WHERE wallet = ${input.wallet} AND authoritative = TRUE
          ORDER BY composed_at DESC LIMIT 1`;
        const prev = prevRows[0]
          ? { clsId: BigInt(prevRows[0].cls_id), classification: prevRows[0].classification }
          : null;
        let acceptedContextSlot: bigint | null = null;
        if (prev) {
          const slotRows = await tx`
            SELECT max(o.context_slot) AS max_slot FROM d6_observations o
            JOIN d6_classifications c ON (c.claim_obs_id = o.obs_id OR c.recon_obs_id = o.obs_id)
            WHERE c.cls_id = ${bigintParam(prev.clsId)} AND o.evidence_class = 'authoritative'
              AND o.wallet = ${input.wallet} AND o.context_slot IS NOT NULL`;
          acceptedContextSlot = slotRows[0]?.max_slot !== undefined && slotRows[0].max_slot !== null
            ? BigInt(slotRows[0].max_slot)
            : null;
          // Fallback: the classification's own governing slot when no
          // governing observation rows carry a slot (defensive; keep honest).
          if (acceptedContextSlot === null) {
            const govRows = await tx`
              SELECT governing_context_slot FROM d6_classifications WHERE cls_id = ${bigintParam(prev.clsId)}`;
            const g = govRows[0]?.governing_context_slot;
            acceptedContextSlot = g !== null && g !== undefined ? BigInt(g) : null;
          }
        }

        const pre: D6WalletPreState = {
          authoritative: prev,
          acceptedContextSlot,
        };
        const plan = planWalletWrite(pre, input);

        // Insert observations (append-only; per-row unique constraint gives
        // retry/concurrent-worker idempotency, D6-A-4.3). obsIdByIndex keeps
        // the input-index → obs_id mapping for classification references;
        // a conflict (duplicate worker) leaves null — the classification is
        // then also a conflict and nothing references a dangling id.
        const obsIds: bigint[] = [];
        const obsIdByIndex: Array<bigint | null> = [];
        for (let i = 0; i < input.observations.length; i++) {
          const o = input.observations[i];
          const rows = await tx`
            INSERT INTO d6_observations (
              run_id, wallet, provider_id, provider_role, attempt_no, purpose,
              evidence_class, commitment, rpc_method, batch_shared_context,
              reference_slot, min_context_slot, context_slot, context_stale, lock_key_hash,
              response_status, error_code, error_detail,
              claim_record_pda, claim_record_present, claim_record_owner_valid,
              claim_record_discriminator_valid, claim_record_data,
              claimed_at_slot, claimed_at_ts, record_anomaly, record_anomaly_detail,
              pool_registry_present, pool_registry_amm_program_id,
              artifact_sha256, artifact_status, leaf_present, proof_verified,
              genesis_hash, gravevault_program_id, expected_amm_program_id,
              identity_ok, inventory_id, inventory_status, observed_at
            ) VALUES (
              ${o.runId}, ${o.wallet}, ${o.providerId}, ${o.providerRole}, ${o.attemptNo}, ${o.purpose},
              ${o.evidenceClass}, ${o.commitment}, ${o.rpcMethod}, ${o.batchSharedContext},
              ${bigintParam(o.referenceSlot)}, ${bigintParam(o.minContextSlot)}, ${bigintParam(o.contextSlot)}, ${plan.staleMarks[i]}, ${bigintParam(lockKey)},
              ${o.responseStatus}, ${o.errorCode}, ${o.errorDetail},
              ${o.claimRecordPda}, ${o.claimRecordPresent}, ${o.claimRecordOwnerValid},
              ${o.claimRecordDiscriminatorValid}, ${jsonParam(tx, o.claimRecordData)},
              ${bigintParam(o.claimedAtSlot)}, ${bigintParam(o.claimedAtTs)}, ${o.recordAnomaly}, ${o.recordAnomalyDetail},
              ${o.poolRegistryPresent}, ${o.poolRegistryAmmProgramId},
              ${o.artifactSha256}, ${o.artifactStatus}, ${o.leafPresent}, ${o.proofVerified},
              ${o.genesisHash}, ${o.gravevaultProgramId}, ${o.expectedAmmProgramId},
              ${o.identityOk}, ${o.inventoryId}, ${o.inventoryStatus}, ${o.observedAt}
            )
            ON CONFLICT (run_id, wallet, provider_id, attempt_no) DO NOTHING
            RETURNING obs_id`;
          const insertedId = rows.length > 0 ? BigInt(rows[0].obs_id) : null;
          obsIds.push(...(insertedId !== null ? [insertedId] : []));
          obsIdByIndex.push(insertedId);
        }

        // Classification: one per wallet per run; a duplicate worker's insert
        // no-ops on the UNIQUE constraint (D6-A-4.18).
        let classificationInserted = false;
        let newClsId: bigint | null = null;
        if (input.classification) {
          const c = input.classification;
          const claimObsId = c.claimObsIndex !== null ? (obsIdByIndex[c.claimObsIndex] ?? null) : null;
          const reconObsId = c.reconObsIndex !== null ? (obsIdByIndex[c.reconObsIndex] ?? null) : null;
          const rows = await tx`
            INSERT INTO d6_classifications (
              run_id, wallet, classification, claim_evidence, artifact_reconciliation,
              authoritative, reason_code, reason_detail, claim_obs_id, recon_obs_id,
              disagreement, disagreement_detail, governing_context_slot, composed_at
            ) VALUES (
              ${c.runId}, ${c.wallet}, ${c.classification}, ${c.claimEvidence}, ${c.artifactReconciliation},
              ${c.authoritative}, ${c.reasonCode}, ${c.reasonDetail}, ${bigintParam(claimObsId)}, ${bigintParam(reconObsId)},
              ${c.disagreement}, ${jsonParam(tx, c.disagreementDetail)},
              ${bigintParam(c.governingContextSlot)}, ${c.composedAt}
            )
            ON CONFLICT (run_id, wallet) DO NOTHING
            RETURNING cls_id`;
          if (rows.length > 0) {
            classificationInserted = true;
            newClsId = BigInt(rows[0].cls_id);
          } else {
            const existing = await tx`
              SELECT cls_id FROM d6_classifications WHERE run_id = ${c.runId} AND wallet = ${c.wallet}`;
            newClsId = existing[0] ? BigInt(existing[0].cls_id) : null;
          }
        }

        // Transition: only when the writer's §13.3 re-validation passes.
        let transitionInserted = false;
        let refusal = plan.refusal;
        if (input.transition && !refusal && newClsId !== null && classificationInserted) {
          const t = input.transition;
          const latency = detectionLatencySeconds(t.claimedAtTsSec, t.composedAtMs);
          const inserted = await tx`
            INSERT INTO d6_state_transitions (
              wallet, pool_address, cluster, inventory_id,
              prev_cls_id, new_cls_id, prev_classification, new_classification,
              prev_reason_code, new_reason_code, claimed_record_slot,
              occurred_at, detection_latency_seconds, recorded_from
            ) VALUES (
              ${t.wallet}, ${t.poolAddress}, ${t.cluster}, ${t.inventoryId},
              ${bigintParam(prev ? prev.clsId : null)}, ${bigintParam(newClsId)}, ${prev ? prev.classification : null}, ${t.newClassification},
              ${null}, ${t.newReasonCode}, ${bigintParam(t.claimedRecordSlot)},
              ${new Date(t.composedAtMs)}, ${latency === null ? null : latency}, ${t.recordedFrom}
            )
            RETURNING transition_id`;
          transitionInserted = inserted.length > 0;
        } else if (input.transition && refusal && !classificationInserted) {
          // Duplicate worker: classification already existed; the transition
          // decision belongs to the winner — not a refusal, just idempotency.
          refusal = null;
          transitionInserted = false;
        }

        // Optional alert rows joined into the same wallet transaction (D6-4
        // hook; no D6-3 code path produces them).
        if (input.alerts && input.alerts.length > 0) {
          for (const a of input.alerts) {
            await tx`
              INSERT INTO d6_alerts (
                alert_key, priority, kind, wallet, run_id, cls_id, message, payload, created_at
              ) VALUES (
                ${a.alertKey}, ${a.priority}, ${a.kind}, ${a.wallet}, ${a.runId}, ${bigintParam(a.clsId)},
                ${a.message}, ${jsonParam(tx, a.payload)}, ${a.createdAt}
              )
              ON CONFLICT (alert_key) DO NOTHING`;
          }
        }

        return {
          lockKey,
          prevState: prev,
          acceptedContextSlot,
          insertedObservationIds: obsIds,
          staleMarks: plan.staleMarks,
          classificationInserted,
          transitionInserted,
          transitionRefusal: refusal,
        };
      });
    },

    async walletPreState(wallet): Promise<D6WalletPreState> {
      const prevRows = await sql`
        SELECT cls_id, classification FROM d6_classifications
        WHERE wallet = ${wallet} AND authoritative = TRUE
        ORDER BY composed_at DESC LIMIT 1`;
      if (!prevRows[0]) return { authoritative: null, acceptedContextSlot: null };
      const clsId = BigInt(prevRows[0].cls_id);
      const slotRows = await sql`
        SELECT max(o.context_slot) AS max_slot FROM d6_observations o
        JOIN d6_classifications c ON (c.claim_obs_id = o.obs_id OR c.recon_obs_id = o.obs_id)
        WHERE c.cls_id = ${bigintParam(clsId)} AND o.evidence_class = 'authoritative'
          AND o.wallet = ${wallet} AND o.context_slot IS NOT NULL`;
      const accepted = slotRows[0]?.max_slot;
      return {
        authoritative: { clsId, classification: prevRows[0].classification },
        acceptedContextSlot: accepted !== null && accepted !== undefined ? BigInt(accepted) : null,
      };
    },

    async incompleteRuns(olderThanMs, now) {
      const rows = await sql`
        SELECT run_id, run_key, started_at FROM d6_monitor_runs
        WHERE outcome = 'running' AND started_at < ${new Date(now.getTime() - olderThanMs)}
        ORDER BY started_at`;
      return rows.map((r) => ({ runId: r.run_id, runKey: r.run_key, startedAt: r.started_at }));
    },

    async registerOnDemandRun(reg, dailyCap, dayStart) {
      return sql.begin(async (tx) => {
        // Serialize all on-demand admissions for the whole instance set: the
        // cap count and the insert see a stable state (finding 1 — no
        // check-then-insert race; concurrent requests cannot exceed the cap).
        await tx`SELECT pg_advisory_xact_lock(hashtext('d6-on-demand-cap'))`;
        const used = await tx`
          SELECT count(*)::int AS n FROM d6_monitor_runs
          WHERE run_kind = 'on_demand' AND started_at >= ${dayStart}`;
        if ((used[0]?.n ?? 0) >= dailyCap) {
          return { runId: reg.runId, inserted: false, reason: "cap-exhausted" as const };
        }
        const inserted = await tx`
          INSERT INTO d6_monitor_runs
            (run_id, run_kind, run_key, trigger_context, started_at, software_version, cluster, genesis_hash)
          VALUES (${reg.runId}, ${reg.runKind}, ${reg.runKey},
                  ${jsonParam(tx, reg.triggerContext)},
                  ${reg.startedAt}, ${reg.softwareVersion}, ${reg.cluster}, ${reg.genesisHash})
          ON CONFLICT (run_key) DO NOTHING
          RETURNING run_id`;
        if (inserted.length > 0) {
          return { runId: inserted[0].run_id, inserted: true, reason: null };
        }
        const existing = await tx`
          SELECT run_id FROM d6_monitor_runs WHERE run_key = ${reg.runKey}`;
        if (existing.length === 0) {
          throw new D6StoreError("registerOnDemandRun: unique conflict reported but no row found", "constraint");
        }
        return { runId: existing[0].run_id, inserted: false, reason: "duplicate-run-key" as const };
      });
    },

    async lastCompletedScheduledRun() {
      const rows = await sql`
        SELECT finished_at, outcome FROM d6_monitor_runs
        WHERE run_kind = 'scheduled' AND outcome <> 'running' AND finished_at IS NOT NULL
        ORDER BY finished_at DESC LIMIT 1`;
      return rows[0] ? { finishedAt: rows[0].finished_at, outcome: rows[0].outcome } : null;
    },

    async ping(): Promise<void> {
      await sql`SELECT 1`;
    },

    async close(): Promise<void> {
      await sql.end({ timeout: 5 });
    },
  };

  return store;
}

const pooledStores = new Map<string, D6Store>();
const MAX_POOLED_STORES = 8;

/**
 * Process-scoped pooled D6Store keyed by database URL so stateless/route
 * handlers reuse PostgreSQL connection pools instead of allocating and
 * closing a new pool on every HTTP request.
 */
export function getPooledD6Store(url: string, options: D6StoreOptions = {}): D6Store {
  const existing = pooledStores.get(url);
  if (existing) {
    // Refresh insertion order for simple LRU eviction.
    pooledStores.delete(url);
    pooledStores.set(url, existing);
    return existing;
  }
  if (pooledStores.size >= MAX_POOLED_STORES) {
    const oldestKey = pooledStores.keys().next().value;
    if (oldestKey !== undefined) {
      const oldest = pooledStores.get(oldestKey);
      pooledStores.delete(oldestKey);
      oldest?.close().catch(() => {});
    }
  }
  const created = createD6Store(url, { maxConnections: 4, ...options });
  pooledStores.set(url, created);
  return created;
}

/** SHA-256 hex of a buffer — archive/manifest digests (§13.4). */
export function sha256Hex(data: Uint8Array | string): string {
  return createHash("sha256").update(data).digest("hex");
}
