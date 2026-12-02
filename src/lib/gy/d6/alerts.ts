// D6-4 — alerts, event delivery, acknowledgment, escalation, and audit
// visibility (GY-D6-SPEC-002 v1.16-draft §12.5, §12.8, §13.2 delivery
// columns, §17.15, §17.18; §18.1 PR 5 "alerts + audit visibility";
// owner decisions D6-OD-7/18/22/24/25/26/27/30 as recorded in
// GY-D6-ODR-001 v1.4).
//
// WHAT THIS MODULE OWNS (and what it deliberately reuses):
//   * The §12.5 alert catalog: event kinds, priorities, dedup keys, and the
//     escalation rule (a Critical alert unacknowledged for 30 minutes
//     re-notifies and marks escalated=true — D6-OD-7 approved default).
//   * The §12.8 branching event-delivery state machine with the §17.18
//     permitted/prohibited transition table, the §12.8 attempt-kind model
//     (initial/retry/failover/replay), and the canonical
//     `recovered-replayed` identifier (F29 v1.8).
//   * Store-side persistence of the d6_alerts delivery columns — executed
//     THROUGH the D6-3 store's PostgreSQL connection handle (`D6Store.sql`,
//     same pool, same §13.2 schema). This is NOT a parallel persistence
//     system: no new tables, no second connection, no second scheduler.
//   * The delivery engine: primary/secondary webhook channels (reusing the
//     D6-3 `D6HealthSinkConfig` variables and their independence evidence,
//     mirrored from §10.7 exactly as §12.8 mechanism 2 requires), the
//     durable event spool THROUGH the D6-3 `D6EventSpool` interface, the
//     retry ladder / 30-minute spool hold cadence, escalation, replay,
//     recovery summaries, and the three-class duplicate model (F28 v1.6).
//   * Authenticated human acknowledgment, distinct from machine delivery
//     acknowledgment (D6-A-15.14, D6-A-18.9).
//
// HONEST POSTURE (fail-closed; nothing invented):
//   * No actual delivery destinations are configured or qualified
//     (D6-OD-24 supply outstanding). With no primary channel the engine
//     attempts nothing, records the event `persisted` (the durable store
//     row IS the store-path persistence acknowledgment — §12.8 state table),
//     and discloses the limitation on every surface.
//   * No qualified durable external spool exists (D6-OD-25 outstanding).
//     The unqualified spool posture is inherited from D6-3
//     (`unqualifiedSpool`): nothing on local disk or process memory is ever
//     presented as a durable spool. Simulated spools exist ONLY in test
//     files; they exercise pipeline logic and NEVER qualify any mechanism.
//   * Delivery is at-least-once (D6-OD-30 safe default). Exactly-once is
//     never claimed anywhere in this module: duplicates are tracked in the
//     three evidence-distinct classes, and `duplicate_delivery_count` counts
//     ONLY destination-evidenced duplicates (default 0 without such
//     evidence).
//   * Machine acknowledgment (HTTP 2xx) is never human acknowledgment.
//     `acknowledged_by`/`acknowledged_at` are written exclusively by the
//     authenticated operator acknowledgment path.

import { timingSafeEqual, createHash } from "node:crypto";

import postgres, { type Sql } from "postgres";

import {
  qualifyProviderIndependence,
  type D6IndependenceQualification,
  type D6IndependenceResolver,
} from "./identity";
import type { D6HealthEvent, D6EventSpool, D6HealthSinkConfig } from "./health";
import type { D6AlertInsert } from "./store";

// ---------------------------------------------------------------------------
// §12.5 alert catalog — kinds, priorities, dedup scope
// ---------------------------------------------------------------------------

/**
 * The §12.5 operator-facing event kinds implemented by D6-4's generation
 * path, plus the audit rows the delivery pipeline itself produces. The
 * priority values are the approved §12.5 table (D6-OD-7 default accepted),
 * not configuration.
 */
export type D6AlertKind =
  | "claimed-detection" // critical — fires regardless of artifact_reconciliation (F1)
  | "provisional-signal" // warning — "awaiting authoritative confirmation"
  | "unverified-persistent" // high — ≥ 3 consecutive runs, same reason
  | "disagreement" // high (critical at ≥ 3 runs)
  | "claim-evidence-signal" // high — positive claim evidence under disagreement; independent row
  | "monitoring-halted" // critical — inventory rejected / identity mismatch; persistent until resolved
  | "heartbeat-missed" // high — per outage window
  | "d5-gated" // high — once per artifact digest
  | "delivery-failure" // high — persistent
  | "provider-freshness-suspect" // high — per (provider, window)
  | "provider-identity-failure" // high (critical on identity change) — per provider until operator re-enable
  | "latency-budget-exceeded" // warning — per (wallet, day)
  | "store-unavailable" // critical — out-of-band path, independent of the store
  | "configuration" // standing critical configuration alert (OD-24/25/27 posture)
  | "recovery-summary"; // retrospective §12.8 mechanism 5(b) delivery summary

export type D6AlertPriority = "info" | "warning" | "high" | "critical";

/**
 * §12.5 priority per kind. A kind not listed here cannot be planned — the
 * planner refuses unknown kinds rather than defaulting a priority.
 */
export const D6_ALERT_PRIORITIES: Readonly<Record<D6AlertKind, D6AlertPriority>> = {
  "claimed-detection": "critical",
  "provisional-signal": "warning",
  "unverified-persistent": "high",
  disagreement: "high", // planner upgrades to critical at ≥ 3 runs
  "claim-evidence-signal": "high",
  "monitoring-halted": "critical",
  "heartbeat-missed": "high",
  "d5-gated": "high",
  "delivery-failure": "high",
  "provider-freshness-suspect": "high",
  "provider-identity-failure": "high", // planner upgrades to critical on identity CHANGE
  "latency-budget-exceeded": "warning",
  "store-unavailable": "critical",
  configuration: "critical",
  "recovery-summary": "info",
};

/**
 * D6-OD-7 approved default: an unacknowledged CRITICAL alert is re-notified
 * and marked escalated=true after 30 minutes. Human acknowledgment only —
 * machine delivery acknowledgment never cancels escalation (D6-A-15.14).
 */
export const D6_CRITICAL_ACK_TIMEOUT_MS = 30 * 60_000;

/** Disagreement becomes critical at ≥ 3 runs (§12.5 row 4). */
export const D6_DISAGREEMENT_CRITICAL_RUNS = 3;
/** unverified-persistent fires at ≥ 3 consecutive runs with the same reason (§12.5 row 3). */
export const D6_UNVERIFIED_PERSISTENT_RUNS = 3;

// ---------------------------------------------------------------------------
// §12.5 dedup keys — one builder per dedup scope, all pure and tested
// ---------------------------------------------------------------------------

/** UTC calendar day of an epoch-ms instant ("per day" dedup scopes). */
export function d6UtcDay(epochMs: number): string {
  return new Date(epochMs).toISOString().slice(0, 10);
}

/**
 * "Per window" dedup scope: the UTC-hour bucket of the triggering instant.
 * §12.5 says "per window" without fixing the granularity; D6-4 fixes it to
 * the UTC hour — coarse enough to suppress burst duplicates, fine enough to
 * re-alert on a genuinely new occurrence in a later window. Recorded here so
 * the choice is reviewable, never hidden.
 */
export function d6AlertWindowId(epochMs: number): string {
  return new Date(epochMs).toISOString().slice(0, 13); // "YYYY-MM-DDTHH"
}

export function claimedDetectionAlertKey(wallet: string, claimRecordSlot: bigint | number | null): string {
  // One alert per (wallet, ClaimRecord slot); the slot is the record's own
  // identity on chain — a NEW ClaimRecord slot is a genuinely new detection.
  return `claimed:${wallet}:${claimRecordSlot === null ? "unknown-slot" : claimRecordSlot.toString()}`;
}

export function provisionalSignalAlertKey(wallet: string, providerId: string, epochMs: number): string {
  return `provisional:${wallet}:${providerId}:${d6UtcDay(epochMs)}`;
}

export function unverifiedPersistentAlertKey(wallet: string, reasonCode: string): string {
  return `unverified-persistent:${wallet}:${reasonCode}`;
}

export function disagreementAlertKey(wallet: string, epochMs: number): string {
  return `disagreement:${wallet}:${d6AlertWindowId(epochMs)}`;
}

export function claimEvidenceSignalAlertKey(wallet: string, epochMs: number): string {
  // Independent row from the disagreement alert (§12.5 row 9) — a distinct
  // key namespace, never shared with the disagreement key.
  return `claim-evidence-signal:${wallet}:${d6AlertWindowId(epochMs)}`;
}

export function monitoringHaltedAlertKey(reason: string): string {
  // Persistent until resolved: ONE standing row per halt reason.
  return `monitoring-halted:${reason}`;
}

export function heartbeatMissedAlertKey(outageWindowId: string): string {
  return `heartbeat-missed:${outageWindowId}`;
}

export function d5GatedAlertKey(artifactDigest: string): string {
  // Once per artifact digest (§12.5 row 7).
  return `d5-gated:${artifactDigest}`;
}

export function deliveryFailureAlertKey(eventKey: string, epochMs: number): string {
  return `delivery-failure:${eventKey}:${d6AlertWindowId(epochMs)}`;
}

export function providerFreshnessAlertKey(providerId: string, epochMs: number): string {
  return `provider-freshness:${providerId}:${d6AlertWindowId(epochMs)}`;
}

export function providerIdentityAlertKey(providerId: string): string {
  // Per provider, until operator re-enable: ONE standing row per provider.
  return `provider-identity:${providerId}`;
}

export function latencyBudgetAlertKey(wallet: string, epochMs: number): string {
  return `latency-budget:${wallet}:${d6UtcDay(epochMs)}`;
}

export function storeUnavailableAlertKey(outageWindowId: string): string {
  return `store-unavailable:${outageWindowId}`;
}

/** Standing critical configuration alert (OD-24/25/27 degraded posture). */
export function deliveryConfigurationAlertKey(scope: string): string {
  return `configuration:${scope}`;
}

/** Scope of the standing delivery-visibility configuration alert (D6-OD-27). */
export const D6_DELIVERY_VISIBILITY_ALERT_SCOPE = "delivery-visibility";

export function recoverySummaryAlertKey(windowId: string): string {
  return `recovery-summary:${windowId}`;
}

/**
 * Escalation re-notification (§12.5): the re-notify of a critical alert past
 * the D6-OD-7 timeout is a REAL operator-facing event that enters the SAME
 * persisted delivery pipeline as every other event — it is its own
 * `d6_alerts` row, keyed deterministically per original alert (dedup), so a
 * FAILED escalation notification remains recoverable (retry ladder, failover,
 * replay) with full audit history and never disappears after the original
 * alert is marked `escalated` (review fix 1).
 *
 * Renotify rows are EXCLUDED from future escalation scans (store-level
 * filter): the operator acknowledges the ORIGINAL alert; a renotify row is
 * the delivery artifact of the original alert's escalation regime — its
 * delivery recovery is the §12.8 delivery state machine's job, never a new
 * escalation chain (a chain of renotify-of-renotify rows would grow without
 * bound and has no §12.5 basis).
 */
export const D6_ESCALATION_RENOTIFY_PREFIX = "escalation-notify:";

export function escalationRenotifyAlertKey(originalAlertKey: string): string {
  return `${D6_ESCALATION_RENOTIFY_PREFIX}${originalAlertKey}`;
}

/**
 * §12.9 M1 healthy budget (claim → first authoritative observation, raw
 * end−start, cross-domain): 420 s. The measured value is an APPARENT/raw
 * difference under the unverified validator-offset assumption (§12.9 rule
 * 4 outcome ceiling `provisional`) — the alert discloses that, never
 * claims a verified elapsed time (F26).
 */
export const D6_M1_LATENCY_BUDGET_MS = 420_000;

// ---------------------------------------------------------------------------
// Alert planning (§12.5) — pure; the runner supplies measured inputs only
// ---------------------------------------------------------------------------

/** Inputs the runner measured for one wallet's composition in one run. */
export interface D6WalletAlertContext {
  wallet: string;
  runId: string | null;
  clsId: bigint | null;
  classification: "claimed" | "confirmed-unclaimed" | "wallet-without-leaf" | "unverified" | null;
  authoritative: boolean;
  claimEvidence: "record-present" | "record-absent" | "record-unavailable" | null;
  artifactReconciliation:
    | "verified"
    | "unavailable"
    | "stale"
    | "corrupt"
    | "mismatch"
    | "d5-gated"
    | "not-applicable"
    | null;
  artifactSha256: string | null;
  reasonCode: string | null;
  disagreement: boolean;
  /** Provider whose evidence governs the composition (provisional-signal dedup scope). */
  governingProviderId: string | null;
  /**
   * TRUE when the authoritative classification transitioned TO `claimed` in
   * this run (the claimed-detection trigger). The planner never infers a
   * claim from a non-transition — F1's alert fires on authoritative detection.
   */
  transitionedToClaimed: boolean;
  /** The detected ClaimRecord's own on-chain slot (dedup key component). */
  claimRecordSlot: bigint | null;
  /**
   * Store-measured streaks (consecutive authoritative runs). NULL when the
   * store could not measure them — the corresponding alerts are then NOT
   * planned (never planned on an unmeasured assumption).
   */
  unverifiedStreak: { count: number; reason: string | null } | null;
  disagreementStreak: number | null;
}

/**
 * Plan the §12.5 alert rows for one wallet's composition. Pure: returns the
 * candidates; the caller decides insertion (the runner joins them into the
 * wallet transaction — the D6-3 `D6WalletWriteInput.alerts` hook).
 *
 * §12.5 rules implemented:
 *   - claimed-detection: critical, on transition to `claimed`, regardless of
 *     artifact_reconciliation (F1); dedup per (wallet, ClaimRecord slot).
 *   - provisional-signal: warning, when positive claim evidence exists but
 *     the composition is provisional ("awaiting authoritative confirmation");
 *     dedup per (wallet, provider, day).
 *   - disagreement: high (critical at ≥ 3 runs); dedup per (wallet, window).
 *   - claim-evidence-signal: high, positive claim evidence under provider
 *     disagreement ("possible claim — pending resolution"); independent row
 *     from the disagreement alert; dedup per (wallet, window).
 *   - unverified-persistent: high at ≥ 3 consecutive runs with the same
 *     reason; dedup per (wallet, reason).
 */
export function planWalletAlerts(ctx: D6WalletAlertContext, createdAtMs: number): D6AlertInsert[] {
  const out: D6AlertInsert[] = [];
  const createdAt = new Date(createdAtMs);

  // 1. claimed-detection (F1: fires regardless of artifact_reconciliation).
  if (ctx.transitionedToClaimed && ctx.classification === "claimed") {
    out.push({
      alertKey: claimedDetectionAlertKey(ctx.wallet, ctx.claimRecordSlot),
      priority: D6_ALERT_PRIORITIES["claimed-detection"],
      kind: "claimed-detection",
      wallet: ctx.wallet,
      runId: ctx.runId,
      clsId: ctx.clsId,
      message:
        `inventory wallet ${ctx.wallet} CLAIMED: ClaimRecord present at finalized (slot ${ctx.claimRecordSlot === null ? "unknown" : ctx.claimRecordSlot.toString()}); artifact reconciliation ${ctx.artifactReconciliation ?? "unknown"} — the claim is never downgraded by artifact state (F1)`,
      payload: {
        wallet: ctx.wallet,
        claim_record_slot: ctx.claimRecordSlot === null ? null : ctx.claimRecordSlot.toString(),
        artifact_reconciliation: ctx.artifactReconciliation,
        classification: ctx.classification,
        authoritative: ctx.authoritative,
      },
      createdAt,
    });
  }

  // 2. provisional claim signal — positive evidence, not yet authoritative.
  if (
    ctx.claimEvidence === "record-present" &&
    ctx.classification !== null &&
    !ctx.authoritative &&
    !ctx.disagreement
  ) {
    out.push({
      alertKey: provisionalSignalAlertKey(ctx.wallet, ctx.governingProviderId ?? "unknown-provider", createdAtMs),
      priority: D6_ALERT_PRIORITIES["provisional-signal"],
      kind: "provisional-signal",
      wallet: ctx.wallet,
      runId: ctx.runId,
      clsId: ctx.clsId,
      message: `provisional claim signal for ${ctx.wallet} (awaiting authoritative confirmation; governing provider ${ctx.governingProviderId ?? "unknown"})`,
      payload: { wallet: ctx.wallet, claim_evidence: ctx.claimEvidence, classification: ctx.classification },
      createdAt,
    });
  }

  // 3. disagreement — high; critical at ≥ 3 runs (§12.5 row 4).
  if (ctx.disagreement) {
    const critical = ctx.disagreementStreak !== null && ctx.disagreementStreak >= D6_DISAGREEMENT_CRITICAL_RUNS;
    out.push({
      alertKey: disagreementAlertKey(ctx.wallet, createdAtMs),
      priority: critical ? "critical" : D6_ALERT_PRIORITIES.disagreement,
      kind: "disagreement",
      wallet: ctx.wallet,
      runId: ctx.runId,
      clsId: ctx.clsId,
      message: `provider disagreement for ${ctx.wallet}${critical ? ` — persistent across ${ctx.disagreementStreak} runs (critical)` : ""}`,
      payload: {
        wallet: ctx.wallet,
        disagreement_streak: ctx.disagreementStreak,
        critical_at_runs: D6_DISAGREEMENT_CRITICAL_RUNS,
      },
      createdAt,
    });

    // 4. claim-evidence signal under disagreement (§12.5 row 9): the
    // independent "possible claim — pending resolution" row. Distinct key
    // namespace from the disagreement row — never merged.
    if (ctx.claimEvidence === "record-present") {
      out.push({
        alertKey: claimEvidenceSignalAlertKey(ctx.wallet, createdAtMs),
        priority: D6_ALERT_PRIORITIES["claim-evidence-signal"],
        kind: "claim-evidence-signal",
        wallet: ctx.wallet,
        runId: ctx.runId,
        clsId: ctx.clsId,
        message: `possible claim for ${ctx.wallet} — pending resolution (positive claim evidence under provider disagreement)`,
        payload: { wallet: ctx.wallet, claim_evidence: ctx.claimEvidence },
        createdAt,
      });
    }
  }

  // 5. unverified-persistent (§12.5 row 3).
  if (
    ctx.classification === "unverified" &&
    ctx.unverifiedStreak !== null &&
    ctx.unverifiedStreak.count >= D6_UNVERIFIED_PERSISTENT_RUNS &&
    ctx.unverifiedStreak.reason !== null &&
    ctx.unverifiedStreak.reason === ctx.reasonCode
  ) {
    out.push({
      alertKey: unverifiedPersistentAlertKey(ctx.wallet, ctx.reasonCode as string),
      priority: D6_ALERT_PRIORITIES["unverified-persistent"],
      kind: "unverified-persistent",
      wallet: ctx.wallet,
      runId: ctx.runId,
      clsId: ctx.clsId,
      message: `wallet ${ctx.wallet} unverified for ${ctx.unverifiedStreak.count} consecutive runs with the same reason (${ctx.reasonCode})`,
      payload: { wallet: ctx.wallet, streak: ctx.unverifiedStreak.count, reason_code: ctx.reasonCode },
      createdAt,
    });
  }

  return out;
}

/** Run-level alert candidates (d5-gated coverage limitation, §12.5 row 7 / §12.7). */
export function planD5GatedAlert(input: {
  artifactSha256: string | null;
  runId: string | null;
  createdAtMs: number;
}): D6AlertInsert | null {
  if (input.artifactSha256 === null) return null;
  return {
    alertKey: d5GatedAlertKey(input.artifactSha256),
    priority: D6_ALERT_PRIORITIES["d5-gated"],
    kind: "d5-gated",
    wallet: null,
    runId: input.runId,
    clsId: null,
    message: `D5-gated coverage limitation: sink-bearing artifact ${input.artifactSha256} is not operationally accepted — coverage is limited and recorded as d5-gated (§12.7; one notice per artifact digest)`,
    payload: { artifact_sha256: input.artifactSha256, gate: "D5 operational acceptance pending (D6-OD-15)" },
    createdAt: new Date(input.createdAtMs),
  };
}

/** monitoring-halted alert (§12.5 row 5) — persistent until resolved. */
export function planMonitoringHaltedAlert(input: {
  reason: string;
  detail: string;
  runId: string | null;
  createdAtMs: number;
}): D6AlertInsert {
  return {
    alertKey: monitoringHaltedAlertKey(input.reason),
    priority: D6_ALERT_PRIORITIES["monitoring-halted"],
    kind: "monitoring-halted",
    wallet: null,
    runId: input.runId,
    clsId: null,
    message: `monitoring HALTED (${input.reason}): coverage lost — ${input.detail}`,
    payload: { reason: input.reason, detail: input.detail, persistent_until_resolved: true },
    createdAt: new Date(input.createdAtMs),
  };
}

/**
 * delivery-failure alert (§12.5 row "Alert delivery failure" — high,
 * fallback channel, persistent): raised BY the delivery engine itself when a
 * delivery attempt FAILS or a qualified-spool mirror is not acknowledged.
 * Dedup per (failed event, window) keeps one row per failing event per UTC
 * hour. RECURSION GUARD (review fix 5): the planner returns null when the
 * failed event is itself a delivery-failure alert — that row's own delivery
 * failures are visible in its delivery columns and `event_state_history`
 * (durable audit); they never spawn further failure rows, which would grow
 * without bound.
 */
export function planDeliveryFailureAlert(input: {
  failedEventKey: string;
  failedKind: string;
  failedAlertKey: string;
  channel: string;
  detail: string;
  createdAtMs: number;
}): D6AlertInsert | null {
  if (input.failedKind === "delivery-failure") return null;
  return {
    alertKey: deliveryFailureAlertKey(input.failedEventKey, input.createdAtMs),
    priority: D6_ALERT_PRIORITIES["delivery-failure"],
    kind: "delivery-failure",
    wallet: null,
    runId: null,
    clsId: null,
    message: `event delivery FAILED on the ${input.channel} path for ${input.failedAlertKey} (${input.failedKind}): ${input.detail} — the event remains recoverable through the retry ladder/failover/replay (§12.8); this row is itself pipeline-delivered`,
    payload: {
      failed_event_key: input.failedEventKey,
      failed_alert_key: input.failedAlertKey,
      failed_kind: input.failedKind,
      channel: input.channel,
      detail: input.detail,
    },
    createdAt: new Date(input.createdAtMs),
  };
}

/**
 * provider-freshness-suspect alert (§12.5 row F15 — high, per (provider,
 * window)): planned from the runner's ACTUAL per-attempt freshness probes —
 * never from an assumption (review fix 3).
 */
export function planProviderFreshnessAlert(input: {
  providerId: string;
  role: string;
  headLag: number | null;
  toleranceSlots: number;
  createdAtMs: number;
}): D6AlertInsert {
  return {
    alertKey: providerFreshnessAlertKey(input.providerId, input.createdAtMs),
    priority: D6_ALERT_PRIORITIES["provider-freshness-suspect"],
    kind: "provider-freshness-suspect",
    wallet: null,
    runId: null,
    clsId: null,
    message: `provider freshness SUSPECT for ${input.providerId} (${input.role}): head lag ${input.headLag ?? "unknown"} slots exceeds the ${input.toleranceSlots}-slot tolerance — evidence from this provider is freshness-suspect this run (§9.3, F15)`,
    payload: {
      provider_id: input.providerId,
      role: input.role,
      head_lag_slots: input.headLag,
      tolerance_slots: input.toleranceSlots,
    },
    createdAt: new Date(input.createdAtMs),
  };
}

/**
 * provider-identity-failure alert (§12.5 row F18 — high; CRITICAL on identity
 * change; per provider until operator re-enable): planned from the runner's
 * ACTUAL genesis/identity verification outcomes (review fix 3).
 */
export function planProviderIdentityAlert(input: {
  providerId: string;
  role: string;
  changed: boolean;
  detail: string;
  createdAtMs: number;
}): D6AlertInsert {
  return {
    alertKey: providerIdentityAlertKey(input.providerId),
    priority: input.changed ? "critical" : D6_ALERT_PRIORITIES["provider-identity-failure"],
    kind: "provider-identity-failure",
    wallet: null,
    runId: null,
    clsId: null,
    message: `provider identity ${input.changed ? "CHANGED (critical — operator re-enable required)" : "NOT VERIFIED"} for ${input.providerId} (${input.role}): ${input.detail} (§9.8, F18)`,
    payload: {
      provider_id: input.providerId,
      role: input.role,
      changed: input.changed,
      detail: input.detail,
      operator_re_enable_required: true,
    },
    createdAt: new Date(input.createdAtMs),
  };
}

/**
 * latency-budget-exceeded alert (§12.5 row F11 — warning, per (wallet, day)):
 * planned from the runner's MEASURED M1 interval (claim → first observation;
 * §12.9). The measurement is an APPARENT/raw difference under the unverified
 * validator-offset assumption — the payload records outcome
 * `measured-raw-provisional`, never a verified elapsed time (F26).
 */
export function planLatencyBudgetAlert(input: {
  wallet: string;
  runId: string | null;
  measuredMs: number;
  budgetMs: number;
  createdAtMs: number;
}): D6AlertInsert {
  return {
    alertKey: latencyBudgetAlertKey(input.wallet, input.createdAtMs),
    priority: D6_ALERT_PRIORITIES["latency-budget-exceeded"],
    kind: "latency-budget-exceeded",
    wallet: input.wallet,
    runId: input.runId,
    clsId: null,
    message: `latency budget EXCEEDED for ${input.wallet}: M1 (claim → first observation) measured ${Math.round(input.measuredMs / 1000)} s raw > ${Math.round(input.budgetMs / 1000)} s budget (§12.9 M1; apparent/raw difference under the unverified validator-offset assumption — outcome provisional, F26)`,
    payload: {
      wallet: input.wallet,
      interval: "M1",
      measured_ms: input.measuredMs,
      budget_ms: input.budgetMs,
      outcome: "measured-raw-provisional",
      validator_offset: "unverified assumption (§12.9)",
    },
    createdAt: new Date(input.createdAtMs),
  };
}

// ---------------------------------------------------------------------------
// §12.8 event-delivery state machine (F28/F29; §17.18)
// ---------------------------------------------------------------------------

export const D6_DELIVERY_STATES = [
  "created",
  "persisted",
  "delivery-attempted",
  "failed",
  "retrying",
  "escalated",
  "acknowledged",
  "recovered-replayed",
  "permanently-undeliverable",
] as const;

export type D6DeliveryState = (typeof D6_DELIVERY_STATES)[number];

/** Terminal states (§12.8): no transition ever leaves them (D6-A-18.9/18.10). */
export const D6_DELIVERY_TERMINAL_STATES: readonly D6DeliveryState[] = [
  "acknowledged",
  "recovered-replayed",
  "permanently-undeliverable",
];

export function isTerminalDeliveryState(state: D6DeliveryState): boolean {
  return (D6_DELIVERY_TERMINAL_STATES as readonly string[]).includes(state);
}

/**
 * Canonical machine-readable identifiers ONLY (F29 v1.8, D6-A-18.12): the
 * replay-success terminal state is `recovered-replayed` everywhere — store
 * `delivery_state`, spool record, event_state_history, payloads, reports.
 * The slash rendering `recovered/replayed` is a legacy DISPLAY rendering of
 * the same state, never a second identifier: this exact-string check rejects
 * it and every case variant, and the writer rejects any transition naming a
 * non-canonical spelling.
 */
export function isCanonicalDeliveryState(value: string): value is D6DeliveryState {
  return (D6_DELIVERY_STATES as readonly string[]).includes(value);
}

export type D6DeliveryAttemptKind = "initial" | "retry" | "failover" | "replay";

export const D6_DELIVERY_ATTEMPT_KINDS: readonly D6DeliveryAttemptKind[] = [
  "initial",
  "retry",
  "failover",
  "replay",
];

export function isCanonicalAttemptKind(value: string): value is D6DeliveryAttemptKind {
  return (D6_DELIVERY_ATTEMPT_KINDS as readonly string[]).includes(value);
}

export type D6DeliveryTransitionDecision =
  | { permitted: true }
  | { permitted: false; reason: string };

/**
 * The §12.8 permitted-transition table (§17.18), enforced by the writer.
 * Every transition not listed here is prohibited — rejected with a reason,
 * never silently accepted (D6-A-18.10). Attempt-kind mismatches (F29 v1.7)
 * are part of the table: a non-replay attempt can never set
 * `recovered-replayed`, and a replay attempt can never set plain
 * `acknowledged`.
 *
 * Conditions encoded:
 *   - created → persisted: acknowledged durable write (spool) OR the durable
 *     d6_alerts row on the store path — a non-attempt bookkeeping transition
 *     (attempt_kind null).
 *   - persisted → delivery-attempted: the delivery scheduler starts an
 *     attempt (initial/retry/failover — replay only from escalated).
 *   - delivery-attempted → acknowledged: destination acknowledgment on an
 *     initial/retry/failover attempt.
 *   - delivery-attempted → recovered-replayed: acknowledgment of a REPLAY
 *     attempt only (the legal v1.7 row).
 *   - delivery-attempted → failed: timeout, error, or acceptance-without-ack.
 *   - failed → retrying: retry scheduled per the spool retry ladder.
 *   - failed → persisted: event remains spooled between attempts.
 *   - retrying → delivery-attempted: next scheduled attempt starts (retry or
 *     failover).
 *   - retrying → escalated: retry budget exhausted.
 *   - escalated → delivery-attempted: recovery replay starts (attempt kind
 *     MUST be replay — mechanism 5).
 *   - escalated → permanently-undeliverable: retention window elapsed after
 *     retry exhaustion.
 */
export function evaluateDeliveryTransition(
  from: string,
  to: string,
  attemptKind: D6DeliveryAttemptKind | null,
): D6DeliveryTransitionDecision {
  // Canonical identifiers only (D6-A-18.12): any non-canonical spelling for
  // ANY state is rejected as unlisted before the table is consulted.
  if (!isCanonicalDeliveryState(from)) {
    return { permitted: false, reason: `non-canonical-state-identifier:${from}` };
  }
  if (!isCanonicalDeliveryState(to)) {
    return { permitted: false, reason: `non-canonical-state-identifier:${to}` };
  }
  if (attemptKind !== null && !isCanonicalAttemptKind(attemptKind)) {
    return { permitted: false, reason: `non-canonical-attempt-kind:${attemptKind}` };
  }
  if (isTerminalDeliveryState(from)) {
    return { permitted: false, reason: `terminal-state-immutable:${from}` };
  }

  const key = `${from}→${to}`;
  switch (key) {
    case "created→persisted":
      // Bookkeeping of acknowledged durability; not a transport attempt.
      return attemptKind === null ? { permitted: true } : { permitted: false, reason: "attempt-kind-required-null:created→persisted" };
    case "persisted→delivery-attempted":
      return attemptKind === "initial" || attemptKind === "retry" || attemptKind === "failover"
        ? { permitted: true }
        : { permitted: false, reason: "attempt-kind-mismatch:persisted→delivery-attempted" };
    case "delivery-attempted→acknowledged":
      return attemptKind === "initial" || attemptKind === "retry" || attemptKind === "failover"
        ? { permitted: true }
        : { permitted: false, reason: "attempt-kind-mismatch:replay-can-never-set-acknowledged" };
    case "delivery-attempted→recovered-replayed":
      return attemptKind === "replay"
        ? { permitted: true }
        : { permitted: false, reason: "attempt-kind-mismatch:non-replay-can-never-set-recovered-replayed" };
    case "delivery-attempted→failed":
      return { permitted: true };
    case "failed→retrying":
      return attemptKind === null ? { permitted: true } : { permitted: false, reason: "attempt-kind-required-null:failed→retrying" };
    case "failed→persisted":
      return attemptKind === null ? { permitted: true } : { permitted: false, reason: "attempt-kind-required-null:failed→persisted" };
    case "retrying→delivery-attempted":
      return attemptKind === "retry" || attemptKind === "failover"
        ? { permitted: true }
        : { permitted: false, reason: "attempt-kind-mismatch:retrying→delivery-attempted" };
    case "retrying→escalated":
      return attemptKind === null ? { permitted: true } : { permitted: false, reason: "attempt-kind-required-null:retrying→escalated" };
    case "escalated→delivery-attempted":
      return attemptKind === "replay"
        ? { permitted: true }
        : { permitted: false, reason: "attempt-kind-mismatch:escalated-requires-replay-attempt" };
    case "escalated→permanently-undeliverable":
      return attemptKind === null ? { permitted: true } : { permitted: false, reason: "attempt-kind-required-null:escalated→permanently-undeliverable" };
    default:
      return { permitted: false, reason: `unlisted-transition:${key}` };
  }
}

/** One §12.8 event_state_history entry (§13.2). */
export interface D6DeliveryStateHistoryEntry {
  from: D6DeliveryState;
  to: D6DeliveryState;
  at: string; // ISO timestamp
  actor: string;
  attempt_kind: D6DeliveryAttemptKind | null;
  note: string;
  /** Present ONLY on rejected-attempt audit entries (D6-A-18.10/18.12). */
  rejected?: boolean;
  rejection_reason?: string;
}

export function buildHistoryEntry(
  from: D6DeliveryState,
  to: D6DeliveryState,
  at: Date,
  actor: string,
  attemptKind: D6DeliveryAttemptKind | null,
  note: string,
): D6DeliveryStateHistoryEntry {
  return { from, to, at: at.toISOString(), actor, attempt_kind: attemptKind, note };
}

/**
 * delivery_status mapping (§13.2: the store-side summary column mapped onto
 * the §12.8 machine). created/persisted/delivery-attempted are `pending` —
 * none of them is delivery (F24-extended delivery-honesty rule).
 */
export function deliveryStatusForState(state: D6DeliveryState): string {
  switch (state) {
    case "created":
    case "persisted":
    case "delivery-attempted":
      return "pending";
    case "failed":
      return "failed";
    case "retrying":
      return "retrying";
    case "escalated":
      return "escalated";
    case "acknowledged":
      return "delivered";
    case "recovered-replayed":
      return "replayed";
    case "permanently-undeliverable":
      return "undeliverable";
  }
}

export function isD6AlertKind(value: string): value is D6AlertKind {
  return Object.prototype.hasOwnProperty.call(D6_ALERT_PRIORITIES, value);
}

// ---------------------------------------------------------------------------
// Alert store — d6_alerts persistence executed THROUGH the D6-3 store's
// PostgreSQL handle (D6Store.sql — same pool, same §13.2 schema, same
// migrations). No new tables, no second connection: the §13.2 d6_alerts
// columns (delivery_state, delivery_attempts, last_delivery_attempt_at,
// delivery_ack_kind, spool_event_id, delivery_attempt_kind,
// duplicate_delivery_count, event_state_history, acknowledged_by/at,
// escalated) are the store-side delivery record, reconciled from the spool
// after recovery (§12.8/§13.2).
// ---------------------------------------------------------------------------

export type D6DeliveryChannel = "store-path" | "primary" | "secondary" | "out-of-band";

export interface D6AlertRecord {
  alertId: bigint;
  alertKey: string;
  priority: D6AlertPriority;
  kind: string;
  wallet: string | null;
  runId: string | null;
  clsId: bigint | null;
  message: string;
  payload: Record<string, unknown> | null;
  createdAt: Date;
  deliveryStatus: string;
  deliveryChannel: D6DeliveryChannel;
  deliveredAt: Date | null;
  deliveryState: D6DeliveryState | null;
  deliveryAttempts: number;
  lastDeliveryAttemptAt: Date | null;
  deliveryAckKind: "http-2xx" | "mail-accepted" | null;
  spoolEventId: string | null;
  deliveryAttemptKind: D6DeliveryAttemptKind | null;
  duplicateDeliveryCount: number;
  eventStateHistory: D6DeliveryStateHistoryEntry[];
  acknowledgedBy: string | null;
  acknowledgedAt: Date | null;
  escalated: boolean;
}

export interface D6AlertTransitionRequest {
  to: D6DeliveryState;
  /** null for non-attempt bookkeeping transitions (§12.8 table). */
  attemptKind: D6DeliveryAttemptKind | null;
  actor: string;
  note: string;
  at: Date;
  /** Machine acknowledgment kind on success transitions (never human). */
  ackKind?: "http-2xx" | "mail-accepted" | null;
  /** Channel that performed/attempted the delivery (audit trail). */
  deliveryChannel?: D6DeliveryChannel | null;
}

export type D6AlertTransitionResult =
  | { applied: true; newState: D6DeliveryState }
  | { applied: false; rejection: string; currentState: D6DeliveryState | null };

export interface D6AlertStoreOptions {
  uuid?: () => string;
}

export interface D6AlertStore {
  /** Raw handle (the D6-3 store's sql) — exposed for tests and the reader. */
  readonly sql: Sql;
  /**
   * Insert an alert row. Idempotent per alert_key (§13.2 UNIQUE). The stable
   * event UUID is generated here and stored in spool_event_id immediately —
   * "spool event id when the event was (or must be) durably spooled" — so
   * every event carries its correlation id from birth (§12.8/F28). The row is
   * inserted at delivery_state 'created' (§12.8 state table: a store row that
   * is not yet a durable acknowledged unit); the pipeline's first processing
   * step moves it to 'persisted' — on the store path the committed row IS the
   * acknowledged durable write.
   */
  insertAlert(input: D6AlertInsert): Promise<{ alertId: bigint; inserted: boolean; eventId: string; deliveryState: D6DeliveryState }>;
  getAlertByKey(alertKey: string): Promise<D6AlertRecord | null>;
  getAlertById(alertId: bigint): Promise<D6AlertRecord | null>;
  /** All rows in recoverable non-terminal delivery states, FIFO by created_at (spool insertion order). */
  listUndeliveredAlerts(limit?: number): Promise<D6AlertRecord[]>;
  /**
   * Apply one §12.8 transition, race-safely: the machine is evaluated
   * against the row's CURRENT state, then the update is conditioned on that
   * state (`WHERE delivery_state = from`) so a concurrent writer cannot
   * double-apply. Rejected transitions mutate NOTHING except the
   * rejected-attempt audit entry (D6-A-18.10/18.12) — machine state unchanged.
   */
  applyDeliveryTransition(alertId: bigint, req: D6AlertTransitionRequest): Promise<D6AlertTransitionResult>;
  /**
   * Authenticated HUMAN acknowledgment (§12.5/§12.8): writes
   * acknowledged_by/acknowledged_at ONLY. Never touches delivery columns;
   * never back-filled; recorded once (the first operator act is kept —
   * later calls do not overwrite the audit record).
   */
  recordHumanAcknowledgment(alertKey: string, operator: string, at: Date): Promise<{ recorded: boolean; reason: "recorded" | "already-recorded" | "not-found" }>;
  /** §12.5 escalation scan input: critical alerts with NO human acknowledgment past the D6-OD-7 timeout. Escalation re-notification rows (D6_ESCALATION_RENOTIFY_PREFIX) are EXCLUDED — the renotify is the delivery artifact of the ORIGINAL alert's escalation regime; it never spawns an escalation chain of its own (review fix 1). */
  listCriticalUnacknowledged(now: Date, timeoutMs: number, limit?: number): Promise<D6AlertRecord[]>;
  /** Marks the §12.5 escalated flag (alert escalation — distinct from the delivery state). */
  markAlertEscalated(alertId: bigint, at: Date, renotifyEventId: string, rule?: string): Promise<void>;
  /**
   * D6-OD-27 lifecycle (review round 3): update a STANDING alert's message and
   * payload — the posture record — in place. Used ONLY by the standing
   * configuration alert's lifecycle: the delivery machine columns, the
   * escalated flag, and the human acknowledgment columns are NEVER touched
   * (those belong to the §12.8 machine and the §12.5 human path alone). The
   * caller records the posture transition INSIDE the payload (posture_history),
   * so the update itself is auditable without inventing a second history surface.
   */
  updateAlertPosture(alertKey: string, input: { message: string; payload: Record<string, unknown>; at: Date }): Promise<{ updated: boolean }>;
  /**
   * F28 v1.6: raises duplicate_delivery_count — the ONLY path to that
   * counter, callable only with DESTINATION-SIDE duplicate evidence. A
   * runner-observed replay attempt or an unknown receipt never calls this.
   */
  incrementDuplicateDeliveryCount(alertId: bigint): Promise<void>;
  /**
   * Consecutive-run streak measurement for §12.5 persistence alerts: the
   * number of trailing authoritative classifications of the wallet that are
   * `unverified` with the SAME reason code as the most recent one, and the
   * trailing disagreement streak. Measured, never assumed.
   */
  measureWalletStreaks(wallet: string): Promise<{ unverified: { count: number; reason: string | null }; disagreement: number }>;
  /**
   * Row counts per §12.8 delivery state (NULL delivery_state counted as
   * 'created') — the store-derived inputs of the §12.8 mechanism 5(b)
   * recovery summary (review fix 4). One GROUP BY — no second persistence
   * surface, no parallel bookkeeping.
   */
  countByDeliveryState(): Promise<Record<string, number>>;
  close(): Promise<void>;
}

function rowToAlertRecord(r: Record<string, unknown>): D6AlertRecord {
  return {
    alertId: BigInt(r.alert_id as string | number | bigint),
    alertKey: r.alert_key as string,
    priority: r.priority as D6AlertPriority,
    kind: r.kind as string,
    wallet: (r.wallet as string | null) ?? null,
    runId: (r.run_id as string | null) ?? null,
    clsId: r.cls_id !== null && r.cls_id !== undefined ? BigInt(r.cls_id as string | number | bigint) : null,
    message: r.message as string,
    payload: (r.payload as Record<string, unknown> | null) ?? null,
    createdAt: r.created_at as Date,
    deliveryStatus: r.delivery_status as string,
    deliveryChannel: (r.delivery_channel as D6DeliveryChannel) ?? "store-path",
    deliveredAt: (r.delivered_at as Date | null) ?? null,
    deliveryState: (r.delivery_state as D6DeliveryState | null) ?? null,
    deliveryAttempts: Number(r.delivery_attempts ?? 0),
    lastDeliveryAttemptAt: (r.last_delivery_attempt_at as Date | null) ?? null,
    deliveryAckKind: (r.delivery_ack_kind as "http-2xx" | "mail-accepted" | null) ?? null,
    spoolEventId: (r.spool_event_id as string | null) ?? null,
    deliveryAttemptKind: (r.delivery_attempt_kind as D6DeliveryAttemptKind | null) ?? null,
    duplicateDeliveryCount: Number(r.duplicate_delivery_count ?? 0),
    eventStateHistory: (r.event_state_history as D6DeliveryStateHistoryEntry[] | null) ?? [],
    acknowledgedBy: (r.acknowledged_by as string | null) ?? null,
    acknowledgedAt: (r.acknowledged_at as Date | null) ?? null,
    escalated: Boolean(r.escalated),
  };
}

export function createD6AlertStore(sql: Sql, options: D6AlertStoreOptions = {}): D6AlertStore {
  const uuid =
    options.uuid ??
    (() =>
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `evt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);

  function jsonParam(v: Record<string, unknown> | null | undefined): postgres.Parameter | null {
    if (v === null || v === undefined) return null;
    return sql.json(v as never);
  }

  const store: D6AlertStore = {
    sql,

    async insertAlert(input) {
      const eventId = uuid();
      // The machine starts at 'created' (§12.8 state table: the event exists
      // as a store row; nothing durable has been acknowledged yet).
      const rows = await sql`
        INSERT INTO d6_alerts (
          alert_key, priority, kind, wallet, run_id, cls_id, message, payload,
          created_at, delivery_status, delivery_channel, delivery_state, spool_event_id
        ) VALUES (
          ${input.alertKey}, ${input.priority}, ${input.kind}, ${input.wallet}, ${input.runId},
          ${input.clsId === null ? null : String(input.clsId)}, ${input.message}, ${jsonParam(input.payload)},
          ${input.createdAt}, 'pending', 'store-path', 'created', ${eventId}
        )
        ON CONFLICT (alert_key) DO NOTHING
        RETURNING alert_id`;
      if (rows.length > 0) {
        return { alertId: BigInt(rows[0].alert_id), inserted: true, eventId, deliveryState: "created" };
      }
      // Dedup hit (§12.5): the existing row stands — one alert per key.
      const existing = await sql`SELECT alert_id, spool_event_id, delivery_state FROM d6_alerts WHERE alert_key = ${input.alertKey}`;
      if (existing.length === 0) {
        throw new Error("insertAlert: unique conflict reported but no row found");
      }
      return {
        alertId: BigInt(existing[0].alert_id),
        inserted: false,
        eventId: (existing[0].spool_event_id as string | null) ?? eventId,
        deliveryState: (existing[0].delivery_state as D6DeliveryState | null) ?? "created",
      };
    },

    async getAlertByKey(alertKey) {
      const rows = await sql`SELECT * FROM d6_alerts WHERE alert_key = ${alertKey}`;
      return rows[0] ? rowToAlertRecord(rows[0] as unknown as Record<string, unknown>) : null;
    },

    async getAlertById(alertId) {
      const rows = await sql`SELECT * FROM d6_alerts WHERE alert_id = ${String(alertId)}`;
      return rows[0] ? rowToAlertRecord(rows[0] as unknown as Record<string, unknown>) : null;
    },

    async listUndeliveredAlerts(limit = 100) {
      // NULL delivery_state = 'created' (rows joined into the D6-3 wallet
      // transaction through the D6WalletWriteInput.alerts hook, which inserts
      // the §13.2 column defaults). Terminal states are excluded.
      const rows = await sql`
        SELECT * FROM d6_alerts
        WHERE (delivery_state IS NULL OR delivery_state NOT IN ('acknowledged', 'recovered-replayed', 'permanently-undeliverable'))
        ORDER BY created_at ASC, alert_id ASC
        LIMIT ${limit}`;
      return rows.map((r) => rowToAlertRecord(r as unknown as Record<string, unknown>));
    },

    async applyDeliveryTransition(alertId, req) {
      const current = await store.getAlertById(alertId);
      if (!current) return { applied: false, rejection: "not-found", currentState: null };
      const from = current.deliveryState ?? "created";
      const decision = evaluateDeliveryTransition(from, req.to, req.attemptKind);
      if (!decision.permitted) {
        // D6-A-18.10/18.12: record the rejected attempt as an audit entry;
        // machine state UNCHANGED.
        const history: D6DeliveryStateHistoryEntry[] = [
          ...current.eventStateHistory,
          {
            from,
            to: req.to as D6DeliveryState,
            at: req.at.toISOString(),
            actor: req.actor,
            attempt_kind: req.attemptKind,
            note: req.note,
            rejected: true,
            rejection_reason: decision.reason,
          },
        ];
        await sql`UPDATE d6_alerts SET event_state_history = ${jsonParam(history as unknown as Record<string, unknown>)}::jsonb WHERE alert_id = ${String(alertId)} AND (delivery_state = ${from} OR (delivery_state IS NULL AND ${from} = 'created'))`;
        return { applied: false, rejection: decision.reason, currentState: from };
      }

      const entering = req.to;
      const history = [
        ...current.eventStateHistory,
        buildHistoryEntry(from, entering, req.at, req.actor, req.attemptKind, req.note),
      ];
      const ackKind = entering === "acknowledged" || entering === "recovered-replayed" ? (req.ackKind ?? "http-2xx") : null;
      const deliveredAt = entering === "acknowledged" || entering === "recovered-replayed" ? req.at : null;
      // Race-safe: the update lands ONLY if the row is still in `from`.
      const updated = await sql`
        UPDATE d6_alerts SET
          delivery_state = ${entering},
          delivery_status = ${deliveryStatusForState(entering)},
          delivery_attempts = delivery_attempts + ${entering === "delivery-attempted" ? 1 : 0},
          last_delivery_attempt_at = ${entering === "delivery-attempted" ? req.at : current.lastDeliveryAttemptAt},
          delivery_ack_kind = COALESCE(${ackKind}, delivery_ack_kind),
          delivery_attempt_kind = COALESCE(${req.attemptKind}, delivery_attempt_kind),
          delivery_channel = COALESCE(${req.deliveryChannel ?? null}, delivery_channel),
          delivered_at = COALESCE(${deliveredAt}, delivered_at),
          event_state_history = ${jsonParam(history as unknown as Record<string, unknown>)}::jsonb
        WHERE alert_id = ${String(alertId)} AND (delivery_state = ${from} OR (delivery_state IS NULL AND ${from} = 'created'))
        RETURNING alert_id`;
      if (updated.length === 0) {
        // Concurrent writer moved the state between read and write.
        return { applied: false, rejection: "concurrent-state-change", currentState: from };
      }
      return { applied: true, newState: entering };
    },

    async recordHumanAcknowledgment(alertKey, operator, at) {
      // ONLY the human path writes these columns. First acknowledgment is
      // kept; the audit record is never overwritten or back-filled.
      const rows = await sql`
        UPDATE d6_alerts SET
          acknowledged_by = COALESCE(acknowledged_by, ${operator}),
          acknowledged_at = COALESCE(acknowledged_at, ${at})
        WHERE alert_key = ${alertKey}
        RETURNING acknowledged_by, acknowledged_at, acknowledged_at = ${at} AS was_this_call`;
      if (rows.length === 0) return { recorded: false, reason: "not-found" };
      const recordedBy = rows[0].acknowledged_by as string | null;
      const wasThisCall = Boolean(rows[0].was_this_call) && recordedBy === operator;
      return wasThisCall
        ? { recorded: true, reason: "recorded" }
        : { recorded: false, reason: "already-recorded" };
    },

    async listCriticalUnacknowledged(now, timeoutMs, limit = 50) {
      // §12.5: a CRITICAL alert unacknowledged (HUMAN ack — acknowledged_by
      // IS NULL) for the D6-OD-7 timeout is re-notified and escalated.
      // Machine delivery state is irrelevant here: a delivered-but-unread
      // critical alert still escalates (D6-A-15.14).
      const cutoff = new Date(now.getTime() - timeoutMs);
      const rows = await sql`
        SELECT * FROM d6_alerts
        WHERE priority = 'critical'
          AND escalated = FALSE
          AND acknowledged_by IS NULL
          AND created_at <= ${cutoff}
          AND alert_key NOT LIKE ${`${D6_ESCALATION_RENOTIFY_PREFIX}%`}
        ORDER BY created_at ASC
        LIMIT ${limit}`;
      return rows.map((r) => rowToAlertRecord(r as unknown as Record<string, unknown>));
    },

    async markAlertEscalated(alertId, at, renotifyEventId, rule) {
      await sql`
        UPDATE d6_alerts SET
          escalated = TRUE,
          payload = COALESCE(payload, '{}'::jsonb) || ${jsonParam({
            escalation: {
              escalated_at: at.toISOString(),
              renotify_event_id: renotifyEventId,
              rule: rule ?? "critical unacknowledged (human) beyond D6-OD-7 timeout (30 min) — re-notified and escalated",
            },
          } as unknown as Record<string, unknown>)}::jsonb
        WHERE alert_id = ${String(alertId)} AND escalated = FALSE`;
    },

    async updateAlertPosture(alertKey, input) {
      // Message + payload ONLY: the §12.8 delivery machine columns, the
      // escalated flag, and the human acknowledgment columns are untouched
      // (D6-A-18.9/18.10 preserved — a posture update is never a machine
      // transition and never an acknowledgment).
      const rows = await sql`
        UPDATE d6_alerts SET
          message = ${input.message},
          payload = ${jsonParam(input.payload)}::jsonb
        WHERE alert_key = ${alertKey}
        RETURNING alert_id`;
      return { updated: rows.length > 0 };
    },

    async incrementDuplicateDeliveryCount(alertId) {
      await sql`
        UPDATE d6_alerts SET duplicate_delivery_count = duplicate_delivery_count + 1
        WHERE alert_id = ${String(alertId)}`;
    },

    async measureWalletStreaks(wallet) {
      const rows = await sql`
        SELECT classification, reason_code, disagreement FROM d6_classifications
        WHERE wallet = ${wallet} AND authoritative = TRUE
        ORDER BY composed_at DESC
        LIMIT 50`;
      let unverifiedCount = 0;
      let unverifiedReason: string | null = null;
      for (const r of rows) {
        if (r.classification !== "unverified") break;
        const reason = (r.reason_code as string | null) ?? null;
        if (unverifiedCount === 0) {
          unverifiedReason = reason;
          unverifiedCount = 1;
        } else if (reason !== null && reason === unverifiedReason) {
          unverifiedCount += 1;
        } else {
          break;
        }
      }
      let disagreementCount = 0;
      for (const r of rows) {
        if (!r.disagreement) break;
        disagreementCount += 1;
      }
      return { unverified: { count: unverifiedCount, reason: unverifiedReason }, disagreement: disagreementCount };
    },

    async countByDeliveryState() {
      const rows = await sql`
        SELECT delivery_state, COUNT(*)::int AS n
        FROM d6_alerts
        GROUP BY delivery_state`;
      const counts: Record<string, number> = {};
      for (const r of rows) {
        // NULL delivery_state = 'created' (the §13.2 wallet-transaction join
        // inserts the column defaults; the machine treats NULL as created).
        const state = (r.delivery_state as string | null) ?? "created";
        counts[state] = (counts[state] ?? 0) + Number(r.n);
      }
      return counts;
    },

    async close() {
      // The pool is owned by the D6-3 store; the alert store does not close
      // it (the D6-3 store's close() remains the single owner).
    },
  };

  return store;
}

// ---------------------------------------------------------------------------
// Delivery-channel independence (§12.8 mechanism 2, mirroring §10.7)
// ---------------------------------------------------------------------------

export interface D6EventDeliveryQualification {
  deliveryVisibility: "full" | "degraded" | "store-path-only" | "unavailable";
  primaryConfigured: boolean;
  secondaryConfigured: boolean;
  /** FALSE ⇒ the secondary is NEVER used (fail closed), whatever its health. */
  secondaryQualified: boolean;
  qualification: D6IndependenceQualification | null;
  disclosures: string[];
}

/**
 * §12.8 mechanism 2 + D6-A-15.3: the secondary channel qualifies ONLY when
 * both channels are configured AND the owner-recorded independence evidence
 * resolves and names DISTINCT administrative control / organizations /
 * (knowable) infrastructure — the SAME §10.7 evidence discipline as RPC
 * providers, reused verbatim through `qualifyProviderIndependence`
 * (identical record type, identical fail-closed reasons). Same-organization
 * evidence is REJECTED: delivery degrades to primary-only with
 * delivery_visibility = 'degraded' and a standing critical configuration
 * alert (D6-OD-27 posture).
 */
export async function validateEventDeliveryIndependence(
  config: D6HealthSinkConfig,
  resolver: D6IndependenceResolver | null,
): Promise<D6EventDeliveryQualification> {
  const disclosures: string[] = [];
  const primaryConfigured = config.primaryWebhookUrl !== null;
  const secondaryConfigured = config.secondaryWebhookUrl !== null;

  if (!primaryConfigured) {
    disclosures.push(
      "no primary event-delivery channel configured (GY_D6_HEALTH_WEBHOOK_URL unset — D6-OD-24 owner supply outstanding): operator-facing events remain 'persisted' store-path rows with delivery_visibility 'unavailable'; nothing is claimed delivered (D6-A-15.2 posture)",
    );
    return {
      deliveryVisibility: "unavailable",
      primaryConfigured,
      secondaryConfigured,
      secondaryQualified: false,
      qualification: null,
      disclosures,
    };
  }
  if (!secondaryConfigured) {
    disclosures.push(
      "no secondary event-delivery channel configured: delivery visibility 'degraded' on every event — a primary-path outage has NO concurrent operator visibility (D6-OD-27 not accepted for single-path operation)",
    );
    return {
      deliveryVisibility: "degraded",
      primaryConfigured,
      secondaryConfigured: false,
      secondaryQualified: false,
      qualification: null,
      disclosures,
    };
  }

  // Both channels configured: the independence evidence MUST resolve.
  const ref = config.independenceRef;
  const qualification = await qualifyProviderIndependence(ref, resolver);
  if (!qualification.qualified) {
    disclosures.push(
      `event-delivery independence evidence NOT qualified (${qualification.reason}): the secondary channel is marked NON-QUALIFIED and is never used; delivery degrades primary-only with delivery_visibility 'degraded' and a standing critical configuration alert (D6-A-15.3; D6-OD-27)`,
    );
    return {
      deliveryVisibility: "degraded",
      primaryConfigured,
      secondaryConfigured,
      secondaryQualified: false,
      qualification,
      disclosures,
    };
  }
  return {
    deliveryVisibility: "full",
    primaryConfigured,
    secondaryConfigured,
    secondaryQualified: true,
    qualification,
    disclosures,
  };
}

// ---------------------------------------------------------------------------
// Delivery engine (§12.8 mechanisms 1–3 and 5)
// ---------------------------------------------------------------------------

export interface D6AlertDeliveryDeps {
  /** D6-3 channel configuration (same env variables — never a second set). */
  sink: D6HealthSinkConfig;
  /** Owner-recorded channel-independence evidence resolver (§10.7-shaped). */
  independenceResolver?: D6IndependenceResolver | null;
  /** D6-3 spool interface. Default: the unqualified posture (D6-OD-25). */
  spool?: D6EventSpool;
  store: D6AlertStore;
  fetchImpl?: typeof fetch;
  uuid?: () => string;
  /**
   * §12.8 hierarchy row 3: retry ≤ 3 within the run on the primary before
   * failover to the independent secondary.
   */
  maxInRunRetries?: number;
  /** §12.8 spool schedule: 12 additional spool attempts (D6-OD-26 default). */
  maxSpoolRetries?: number;
  /** §12.8 spool hold cadence: 30 minutes between spool retry slots. */
  spoolRetryHoldMs?: number;
  /**
   * In-run retry ladder base delays (§12.2: 1m→2m→4m→8m). The engine uses
   * the first maxInRunRetries entries for in-run retries.
   */
  inRunRetryDelaysMs?: number[];
  /**
   * D6-OD-26 retention after which an `escalated` event becomes
   * `permanently-undeliverable` (aligned with the §13.4 alert archival tier).
   * null (default) ⇒ the retention timer is NOT armed: escalation never
   * silently converts to terminal failure while the owner window is
   * unrecorded — the event stays escalated (recoverable) and the limitation
   * is disclosed.
   */
  escalatedRetentionMs?: number | null;
  /**
   * Destination-side duplicate-evidence probe (F28 three-class model). The
   * ONLY source allowed to raise duplicate_delivery_count. Default absent ⇒
   * the count stays 0 and replayed receipts are disclosed as POTENTIAL
   * duplicates (receipt unknown) — never as confirmed.
   */
  destinationDuplicateEvidence?: (eventId: string) => Promise<boolean | null> | boolean | null;
  /** Channel-independence resolver result override (tests / pre-computed). */
  qualification?: D6EventDeliveryQualification;
}

export interface D6AlertDeliveryOutcome {
  alertId: bigint;
  alertKey: string;
  eventId: string;
  state: D6DeliveryState;
  attemptKind: D6DeliveryAttemptKind | null;
  ackKind: "http-2xx" | "mail-accepted" | null;
  detail: string;
}

export const D6_ALERT_DELIVERY_DEFAULTS = {
  maxInRunRetries: 3, // §12.8 hierarchy row 3
  maxSpoolRetries: 12, // D6-OD-26 approved default
  spoolRetryHoldMs: 30 * 60_000, // §12.8 bounded hold cadence
  inRunRetryDelaysMs: [60_000, 120_000, 240_000, 480_000], // §12.2 ladder
} as const;

/**
 * Payload for a webhook delivery attempt — stable event UUID + ORIGINAL
 * creation timestamp (§12.8/F28), PLUS the engine's delivery-visibility
 * posture stamped on EVERY event (§12.8 mechanism 2: "delivery_visibility =
 * 'degraded' recorded on every event"; review fix 2).
 */
function deliveryPayload(
  record: D6AlertRecord,
  attemptKind: D6DeliveryAttemptKind,
  independenceRef: string | null,
  deliveryVisibility: string,
): Record<string, unknown> {
  return {
    event_id: record.spoolEventId,
    alert_key: record.alertKey,
    kind: record.kind,
    priority: record.priority,
    wallet: record.wallet,
    message: record.message,
    payload: record.payload,
    created_at: record.createdAt.toISOString(), // original timestamp — never rewritten
    attempt_kind: attemptKind,
    channel_independence_ref: independenceRef,
    delivery_visibility: deliveryVisibility,
    component: "d6-alert-delivery",
  };
}

export interface D6AlertDeliveryEngine {
  /** Startup qualification (§12.8 mechanism 2; D6-A-15.3) — computed once per engine instance. */
  qualification(): Promise<D6EventDeliveryQualification>;
  /**
   * Move 'created' store-path rows to 'persisted' (the committed row is the
   * store-path acknowledged write) and, when a QUALIFIED spool is present,
   * mirror them into it (mechanism 3). Then start the first delivery attempt
   * on rows that have one due. Returns per-alert outcomes.
   */
  processNewAlerts(now: Date): Promise<D6AlertDeliveryOutcome[]>;
  /**
   * Drive due scheduled work for every undelivered row: in-run retry
   * completions, cross-tick spool retries (30-min hold cadence), failovers,
   * post-escalation replays (mechanism 5, FIFO with original timestamps),
   * and the escalated→permanently-undeliverable retention conversion.
   */
  processPendingDeliveries(now: Date): Promise<D6AlertDeliveryOutcome[]>;
  /**
   * §12.5 escalation scan: critical alerts without HUMAN acknowledgment
   * beyond the D6-OD-7 timeout are marked escalated=true and RE-NOTIFIED —
   * the re-notification is its own PERSISTED alert row entering the SAME
   * pipeline (spool mirror, retries, failover, replay, full audit history),
   * so a failed escalation notification remains recoverable and never
   * disappears after the alert is marked escalated (review fix 1). Machine
   * acknowledgment never satisfies this scan (D6-A-15.14).
   */
  runEscalationScan(now: Date): Promise<Array<{ alertKey: string; renotifyEventId: string; notified: boolean; detail: string }>>;
  /**
   * D6-OD-27 / §12.8 mechanism 2 (review fix 2; lifecycle review round 3):
   * enforce the delivery configuration posture — whenever independent
   * secondary delivery is missing or unqualified, generate the required
   * STANDING CRITICAL configuration alert (deduped per scope) and keep the
   * persisted posture CURRENT:
   *   - the standing row is escalated FROM BIRTH and, once its delivery
   *     machine has quieted in a terminal state (machine 2xx — never a human
   *     ack, D6-A-15.14), RE-ESCALATED at EVERY delivery pass with a fresh
   *     persisted artifact until independent delivery is RESTORED or an
   *     EXPLICIT owner acceptance of single-path operation is recorded
   *     (D6-OD-27). A HUMAN acknowledgment of the standing row is NOT owner
   *     acceptance, is never inferred as such, and does NOT end the regime
   *     (review round 4);
   *   - when the visibility CHANGES (degraded → unavailable after the primary
   *     destination disappeared; a resolved condition recurring), the row is
   *     updated IN PLACE (message + payload, posture_history audit) so no
   *     reader — the watchlist data API in particular — presents stale
   *     configuration as current;
   *   - when the condition is corrected (degraded → full), the standing row
   *     is RESOLVED in its payload (retained as the posture record, no longer
   *     escalating).
   * Owner acceptance of single-path operation is NEVER inferred: the only
   * accepted terminus is an explicit owner record (payload
   * `od27_single_path_accepted: true`, which generation NEVER writes — a
   * pre-existing explicit record is preserved verbatim through posture
   * updates AND through the degraded → full resolution, review round 5).
   * Absent such a record the escalated posture persists, including past any
   * human acknowledgment (review round 4).
   */
  enforceDeliveryConfiguration(now: Date): Promise<{
    inserted: boolean;
    deliveryVisibility: "full" | "degraded" | "store-path-only" | "unavailable";
    alertKey: string | null;
    detail: string;
  }>;
  /**
   * §12.8 mechanism 5(b): retrospective delivery summary row (window, events
   * delayed, per-event outcomes, undeliverable count) written to d6_alerts
   * and itself delivered through the restored path. WIRED (review fix 4):
   * the engine calls this AUTOMATICALLY when a delivery path recovers —
   * a replay acknowledgment (mechanism 5a) triggers the store-derived
   * summary for the current UTC-hour window (deduped per window).
   */
  writeRecoverySummary(input: { windowId: string; summary: Record<string, unknown>; now: Date }): Promise<D6AlertDeliveryOutcome>;
  close(): Promise<void>;
}

export function createD6AlertDelivery(deps: D6AlertDeliveryDeps): D6AlertDeliveryEngine {
  const fetchImpl = deps.fetchImpl ?? fetch;
  // NOTE (review fix 1): escalation re-notification rows get their stable
  // event UUIDs from the STORE's insertAlert (single generator, one identity
  // per row) — the engine's legacy per-attempt id generator is retired
  // (deps.uuid kept in the deps shape for interface stability; unused).
  void deps.uuid;
  const spool = deps.spool ?? { qualified: false, async append() { return { persisted: false }; }, async replay() { return []; }, async remove() {}, async close() {} };
  const maxInRunRetries = deps.maxInRunRetries ?? D6_ALERT_DELIVERY_DEFAULTS.maxInRunRetries;
  const maxSpoolRetries = deps.maxSpoolRetries ?? D6_ALERT_DELIVERY_DEFAULTS.maxSpoolRetries;
  const spoolRetryHoldMs = deps.spoolRetryHoldMs ?? D6_ALERT_DELIVERY_DEFAULTS.spoolRetryHoldMs;
  const inRunRetryDelaysMs = deps.inRunRetryDelaysMs ?? D6_ALERT_DELIVERY_DEFAULTS.inRunRetryDelaysMs;
  const escalatedRetentionMs = deps.escalatedRetentionMs ?? null;

  // Startup qualification is computed ONCE per engine instance (loader
  // posture): same-organization or unresolvable evidence marks the secondary
  // non-qualified for the instance's lifetime; reconfiguration means a new
  // instance (§12.8 "the loader validates at startup").
  let qualificationPromise: Promise<D6EventDeliveryQualification> | null = null;
  function qualification(): Promise<D6EventDeliveryQualification> {
    if (deps.qualification) return Promise.resolve(deps.qualification);
    if (qualificationPromise === null) {
      qualificationPromise = validateEventDeliveryIndependence(deps.sink, deps.independenceResolver ?? null);
    }
    return qualificationPromise;
  }

  async function postJson(
    url: string,
    body: unknown,
    label: string,
  ): Promise<{ ok: boolean; status: number | null; detail: string }> {
    try {
      const res = await fetchImpl(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      });
      // §12.8 ack semantics: HTTP 2xx = the destination endpoint ACCEPTED the
      // request = machine acknowledgment ONLY. Never a human ack, never more.
      return {
        ok: res.status >= 200 && res.status < 300,
        status: res.status,
        detail: `${label} responded ${res.status}`,
      };
    } catch (e) {
      return { ok: false, status: null, detail: `${label} failed: ${e instanceof Error ? e.message : String(e)}` };
    }
  }

  function alertToHealthEvent(record: D6AlertRecord, deliveryVisibility: string): D6HealthEvent {
    // The spool interface transports D6-3 health events; the §12.5 alert
    // kinds are carried in the payload — the transport kind is the generic
    // configuration bucket, the alert kind stays authoritative in the payload.
    // delivery_visibility is stamped on EVERY spooled event (§12.8 mechanism
    // 2; review fix 2).
    return {
      eventId: record.spoolEventId ?? record.alertKey,
      kind: "configuration",
      priority: record.priority,
      message: record.message,
      payload: { alert_key: record.alertKey, alert_kind: record.kind, delivery_visibility: deliveryVisibility, ...(record.payload ?? {}) },
      createdAtMs: record.createdAt.getTime(), // original creation timestamp preserved
    };
  }

  /**
   * Review fix 5 — a delivery-pipeline failure is NEVER left without a
   * corresponding alert: a failed channel attempt (or an unacknowledged
   * spool mirror) raises the §12.5 delivery-failure alert row THROUGH the
   * same store (durable, deduped per failed event + window). The recursion
   * guard lives in the planner (delivery-failure rows never spawn further
   * failure rows). Insert failures PROPAGATE — a silent swallow here would
   * recreate exactly the finding this fixes; the tick-level health emit
   * (runner) is the store-independent backstop.
   */
  async function raiseDeliveryFailureAlert(
    record: D6AlertRecord,
    channel: string,
    detail: string,
    now: Date,
  ): Promise<void> {
    const insert = planDeliveryFailureAlert({
      failedEventKey: record.spoolEventId ?? record.alertKey,
      failedKind: record.kind,
      failedAlertKey: record.alertKey,
      channel,
      detail,
      createdAtMs: now.getTime(),
    });
    if (insert !== null) {
      await deps.store.insertAlert(insert);
    }
  }

  /** One transport attempt; applies the §12.8 transitions around it. */
  async function attemptOnChannel(
    record: D6AlertRecord,
    attemptKind: D6DeliveryAttemptKind,
    channel: "primary" | "secondary",
    now: Date,
    preState: D6DeliveryState,
  ): Promise<D6AlertDeliveryOutcome> {
    const enter = await deps.store.applyDeliveryTransition(record.alertId, {
      to: "delivery-attempted",
      attemptKind,
      actor: `delivery-engine:${channel}`,
      note: `${attemptKind} attempt on the ${channel} channel starts`,
      at: now,
      deliveryChannel: channel,
    });
    if (!enter.applied) {
      return {
        alertId: record.alertId,
        alertKey: record.alertKey,
        eventId: record.spoolEventId ?? record.alertKey,
        state: preState,
        attemptKind,
        ackKind: null,
        detail: `attempt not admitted: ${enter.rejection}`,
      };
    }
    if (channel === "primary" && !deps.sink.primaryWebhookUrl) {
      // No primary URL: nothing is initiated, nothing is delivered.
      const fail = await deps.store.applyDeliveryTransition(record.alertId, {
        to: "failed",
        attemptKind,
        actor: "delivery-engine:primary",
        note: "no primary channel configured — no attempt initiated, nothing delivered",
        at: now,
        deliveryChannel: channel,
      });
      return {
        alertId: record.alertId,
        alertKey: record.alertKey,
        eventId: record.spoolEventId ?? record.alertKey,
        state: fail.applied ? "failed" : (enter.newState as D6DeliveryState),
        attemptKind,
        ackKind: null,
        detail: "no primary channel configured (D6-OD-24 owner supply outstanding)",
      };
    }
    const url = channel === "primary" ? (deps.sink.primaryWebhookUrl as string) : (deps.sink.secondaryWebhookUrl as string);
    const q = await qualification();
    const res = await postJson(url, deliveryPayload(record, attemptKind, deps.sink.independenceRef, q.deliveryVisibility), `${channel}-webhook`);
    if (res.ok) {
      // Machine acknowledgment: terminal success. A REPLAY attempt that is
      // acknowledged lands in `recovered-replayed` (never plain
      // `acknowledged`) — the attempt kind determines the success target
      // (F29 v1.7).
      const ack = await deps.store.applyDeliveryTransition(record.alertId, {
        to: attemptKind === "replay" ? "recovered-replayed" : "acknowledged",
        attemptKind,
        actor: `delivery-engine:${channel}`,
        note: `${channel} channel acknowledged (${res.detail})`,
        at: now,
        ackKind: "http-2xx",
        deliveryChannel: channel,
      });
      if (ack.applied) {
        // Destination-side duplicate evidence, when a probe exists, is the
        // ONLY input allowed to raise duplicate_delivery_count (F28 v1.6).
        let duplicateEvidenceNote = "";
        if (deps.destinationDuplicateEvidence && attemptKind === "replay") {
          try {
            const dup = await deps.destinationDuplicateEvidence(record.spoolEventId ?? record.alertKey);
            if (dup === true) {
              await deps.store.incrementDuplicateDeliveryCount(record.alertId);
            } else if (dup === null || dup === false) {
              duplicateEvidenceNote = dup === null
                ? " (duplicate-evidence probe returned UNKNOWN — receipt disclosed as potential, F28)"
                : "";
            }
          } catch (e) {
            // Review fix 5: a probe failure is never interpreted as duplicate
            // proof, but it is also never silent — the outcome detail
            // discloses it (observable in the returned outcome).
            duplicateEvidenceNote = ` (duplicate-evidence probe FAILED: ${e instanceof Error ? e.message : String(e)} — receipt disclosed as potential, F28)`;
          }
        }
        return {
          alertId: record.alertId,
          alertKey: record.alertKey,
          eventId: record.spoolEventId ?? record.alertKey,
          state: ack.newState,
          attemptKind,
          ackKind: "http-2xx",
          detail: `${res.detail}${duplicateEvidenceNote}`,
        };
      }
      return {
        alertId: record.alertId,
        alertKey: record.alertKey,
        eventId: record.spoolEventId ?? record.alertKey,
        state: (await deps.store.getAlertById(record.alertId))?.deliveryState ?? "delivery-attempted",
        attemptKind,
        ackKind: null,
        detail: `ack transition not applied: ${(ack as { rejection?: string }).rejection ?? "unknown"}`,
      };
    }
    const fail = await deps.store.applyDeliveryTransition(record.alertId, {
      to: "failed",
      attemptKind,
      actor: `delivery-engine:${channel}`,
      note: `${channel} attempt failed — ${res.detail} (acceptance-without-ack is failure)`,
      at: now,
      deliveryChannel: channel,
    });
    if (fail.applied) {
      // §12.5 row "Alert delivery failure" (review fix 3 + fix 5): the failed
      // attempt raises the durable delivery-failure alert row — never a
      // silent empty result. Failures to INSERT propagate (never swallowed).
      await raiseDeliveryFailureAlert(record, channel, res.detail, now);
    }
    return {
      alertId: record.alertId,
      alertKey: record.alertKey,
      eventId: record.spoolEventId ?? record.alertKey,
      state: fail.applied ? "failed" : (enter.newState as D6DeliveryState),
      attemptKind,
      ackKind: null,
      detail: res.detail,
    };
  }

  /**
   * Persist + first-attempt new rows (extracted so the escalation scan can
   * drive freshly inserted re-notify rows through the SAME pipeline in the
   * same pass — review fix 1).
   */
  async function processNewAlertsFn(now: Date): Promise<D6AlertDeliveryOutcome[]> {
    const q = await qualification();
    const outcomes: D6AlertDeliveryOutcome[] = [];
    const created = (await deps.store.listUndeliveredAlerts()).filter((r) => r.deliveryState === "created");
    for (const record of created) {
      // created → persisted: the committed d6_alerts row IS the store-path
      // acknowledged durable write (§12.8 state table). A QUALIFIED spool
      // mirror is additive (mechanism 3); an unqualified spool is never
      // claimed (D6-OD-25 outstanding).
      if (spool.qualified) {
        try {
          const sp = await spool.append(alertToHealthEvent(record, q.deliveryVisibility));
          if (!sp.persisted) {
            // Acknowledged-write semantics: the spool write was NOT
            // acknowledged — the spool mirror is disclosed as absent, the
            // store-path row still persists honestly. Review fix 5: the
            // failure also raises the DURABLE delivery-failure alert row
            // (never an empty, unrecorded result).
            await raiseDeliveryFailureAlert(record, "spool", "qualified spool present but the append was NOT acknowledged — spool mirror absent", now);
            outcomes.push({
              alertId: record.alertId,
              alertKey: record.alertKey,
              eventId: record.spoolEventId ?? record.alertKey,
              state: "created",
              attemptKind: null,
              ackKind: null,
              detail: "qualified spool present but the append was NOT acknowledged — spool mirror absent (disclosed; durable delivery-failure alert raised), store-path row durable",
            });
          }
        } catch (e) {
          const detail = `spool append error: ${e instanceof Error ? e.message : String(e)} (disclosed; store-path row durable)`;
          await raiseDeliveryFailureAlert(record, "spool", detail, now);
          outcomes.push({
            alertId: record.alertId,
            alertKey: record.alertKey,
            eventId: record.spoolEventId ?? record.alertKey,
            state: "created",
            attemptKind: null,
            ackKind: null,
            detail: `${detail}; durable delivery-failure alert raised`,
          });
        }
      }
      const persisted = await deps.store.applyDeliveryTransition(record.alertId, {
        to: "persisted",
        attemptKind: null,
        actor: "delivery-engine:store-path",
        note: spool.qualified
          ? "durable store row acknowledged (store path) + qualified-spool mirror attempted"
          : "durable store row acknowledged (store path); durable external spool UNQUALIFIED (D6-OD-25 outstanding) — store-path persistence only",
        at: now,
      });
      if (!persisted.applied) {
        outcomes.push({
          alertId: record.alertId,
          alertKey: record.alertKey,
          eventId: record.spoolEventId ?? record.alertKey,
          state: "created",
          attemptKind: null,
          ackKind: null,
          detail: `persist transition not applied: ${persisted.rejection}`,
        });
        continue;
      }
      // First attempt only while a primary channel exists; otherwise the
      // event stays `persisted` awaiting configuration (nothing initiated,
      // nothing delivered — the honest degraded posture).
      if (q.primaryConfigured) {
        const res = await attemptOnChannel({ ...record, deliveryState: "persisted" }, "initial", "primary", now, "persisted");
        outcomes.push(res);
      } else {
        outcomes.push({
          alertId: record.alertId,
          alertKey: record.alertKey,
          eventId: record.spoolEventId ?? record.alertKey,
          state: "persisted",
          attemptKind: null,
          ackKind: null,
          detail: "persisted (store path); no delivery channel configured — nothing initiated, nothing delivered (disclosed)",
        });
      }
    }
    return outcomes;
  }

  /**
   * §12.8 mechanism 5(b) recovery summary (review fix 4): written
   * AUTOMATICALLY when the delivery path recovers — a replay acknowledgment
   * (mechanism 5a) in processPendingDeliveriesFn triggers this with
   * store-derived counts (countByDeliveryState — one GROUP BY, no parallel
   * bookkeeping). Deduped per UTC-hour window by the recovery-summary alert
   * key; the summary row itself enters the pipeline (mechanism 5d).
   */
  async function maybeWriteRecoverySummaryFn(now: Date, replayed: D6AlertDeliveryOutcome[]): Promise<void> {
    const windowId = d6AlertWindowId(now.getTime());
    let counts: Record<string, number> = {};
    let countsErrorDetail: string | null = null;
    try {
      counts = await deps.store.countByDeliveryState();
    } catch (e) {
      // The summary must never silently vanish because its counts failed:
      // it is still written, with the count-collection failure recorded IN
      // the summary (auditable limitation, not a silent drop).
      countsErrorDetail = e instanceof Error ? e.message : String(e);
    }
    const delayedStates = ["created", "persisted", "failed", "retrying", "escalated"];
    const summary: Record<string, unknown> = {
      window_id: windowId,
      generated_at: now.toISOString(),
      trigger: "delivery-path recovery — replay acknowledgment (§12.8 mechanism 5b)",
      replayed_events: replayed.map((r) => ({ alert_key: r.alertKey, event_id: r.eventId, state: r.state, detail: r.detail })),
      counts_by_delivery_state: counts,
      events_delayed: delayedStates.reduce((acc, s) => acc + (counts[s] ?? 0), 0),
      undeliverable_count: counts["permanently-undeliverable"] ?? 0,
      counts_collection_error: countsErrorDetail,
    };
    await writeRecoverySummaryFn({ windowId, summary, now });
  }

  async function writeRecoverySummaryFn(input: { windowId: string; summary: Record<string, unknown>; now: Date }): Promise<D6AlertDeliveryOutcome> {
    const alert = {
      alertKey: recoverySummaryAlertKey(input.windowId),
      priority: D6_ALERT_PRIORITIES["recovery-summary"],
      kind: "recovery-summary",
      wallet: null,
      runId: null,
      clsId: null,
      message: `retrospective delivery summary for recovery window ${input.windowId} (§12.8 mechanism 5b)`,
      payload: input.summary,
      createdAt: input.now,
    };
    const inserted = await deps.store.insertAlert(alert);
    const record = await deps.store.getAlertById(inserted.alertId);
    const outcomes: D6AlertDeliveryOutcome[] = [];
    if (record) {
      // The summary itself is an operator-facing event: it enters the same
      // pipeline (mechanism 5d "recovery notices through the restored path").
      await deps.store.applyDeliveryTransition(record.alertId, {
        to: "persisted",
        attemptKind: null,
        actor: "delivery-engine:recovery",
        note: "recovery summary persisted (store path)",
        at: input.now,
      });
      const q = await qualification();
      if (q.primaryConfigured) {
        outcomes.push(await attemptOnChannel({ ...record, deliveryState: "persisted" }, "initial", "primary", input.now, "persisted"));
      } else {
        outcomes.push({
          alertId: record.alertId,
          alertKey: record.alertKey,
          eventId: record.spoolEventId ?? record.alertKey,
          state: "persisted",
          attemptKind: null,
          ackKind: null,
          detail: "recovery summary persisted; no delivery path configured (disclosed)",
        });
      }
    }
    return outcomes[0] ?? {
      alertId: inserted.alertId,
      alertKey: inserted.eventId,
      eventId: inserted.eventId,
      state: "created",
      attemptKind: null,
      ackKind: null,
      detail: "recovery summary deduplicated (already present)",
    };
  }

  return {
    qualification(): Promise<D6EventDeliveryQualification> {
      return qualification();
    },

    processNewAlerts(now: Date): Promise<D6AlertDeliveryOutcome[]> {
      return processNewAlertsFn(now);
    },

    async processPendingDeliveries(now) {
      const q = await qualification();
      const outcomes: D6AlertDeliveryOutcome[] = [];
      // D6-OD-27 lifecycle (review round 3, defect 3): alerts persisted while
      // NO primary destination existed ("nothing initiated, nothing
      // delivered" — the honest posture at persist time) must NOT stay
      // stranded in 'persisted' forever: once a valid primary IS configured
      // (the owner supplies D6-OD-24 configuration — possibly only after a
      // restart, since the sink is fixed per engine instance), they become
      // ELIGIBLE for delivery and receive their initial attempt on the first
      // pass that sees a configured primary. deliveryAttempts === 0 keeps
      // rows that reached 'persisted' BETWEEN attempts (failed→persisted,
      // attempts > 0) on the retry ladder's own path — this recovery is for
      // rows that never got an attempt at all.
      if (q.primaryConfigured) {
        const stranded = (await deps.store.listUndeliveredAlerts()).filter(
          (r) => (r.deliveryState ?? "created") === "persisted" && r.deliveryAttempts === 0,
        );
        for (const record of stranded) {
          const res = await attemptOnChannel({ ...record, deliveryState: "persisted" }, "initial", "primary", now, "persisted");
          outcomes.push(res);
        }
      }
      // §12.8 mechanism 5(a) successes — each one triggers the mechanism 5(b)
      // retrospective summary (review fix 4: writeRecoverySummary is WIRED to
      // real recovery events, not orphaned).
      const replayed: D6AlertDeliveryOutcome[] = [];
      const pending = (await deps.store.listUndeliveredAlerts()).filter(
        (r) => r.deliveryState === "failed" || r.deliveryState === "retrying" || r.deliveryState === "escalated",
      );

      for (const record of pending) {
        if (record.deliveryState === "failed") {
          // failed → retrying: the retry is scheduled (failed → persisted is
          // the alternative "awaiting next schedule" posture; the engine
          // schedules explicitly).
          await deps.store.applyDeliveryTransition(record.alertId, {
            to: "retrying",
            attemptKind: null,
            actor: "delivery-engine:schedule",
            note: "retry scheduled per the spool retry schedule",
            at: now,
          });
          continue;
        }
        if (record.deliveryState === "retrying") {
          const attempts = record.deliveryAttempts;
          const inRunBudget = 1 + maxInRunRetries; // initial + in-run retries
          if (attempts < inRunBudget) {
            // In-run ladder retry on the primary (§12.2 delays).
            const delayIdx = Math.min(attempts - 1, inRunRetryDelaysMs.length - 1);
            const due = record.lastDeliveryAttemptAt === null
              ? true
              : now.getTime() - record.lastDeliveryAttemptAt.getTime() >= (inRunRetryDelaysMs[delayIdx] ?? spoolRetryHoldMs);
            if (!due) continue;
            // §12.8 hierarchy row 3: retry ≤ 3 within the run on the PRIMARY;
            // failover happens on exhaustion (the spool branch below), not
            // after every retry.
            const res = await attemptOnChannel(record, "retry", "primary", now, "retrying");
            outcomes.push(res);
          } else if (attempts < inRunBudget + maxSpoolRetries) {
            // Cross-tick spool retry: 30-minute hold cadence (§12.8). The
            // in-run ladder is exhausted here, so each due slot delivers on
            // the primary and — on failure — fails over to the evidenced-
            // independent secondary (hierarchy row 3's exhaustion behavior).
            const due = record.lastDeliveryAttemptAt === null
              ? true
              : now.getTime() - record.lastDeliveryAttemptAt.getTime() >= spoolRetryHoldMs;
            if (!due) continue;
            const res = await attemptOnChannel(record, "retry", "primary", now, "retrying");
            outcomes.push(res);
            if (res.state === "failed" && q.secondaryQualified) {
              await deps.store.applyDeliveryTransition(record.alertId, {
                to: "retrying",
                attemptKind: null,
                actor: "delivery-engine:schedule",
                note: "failover scheduled on the evidenced-independent secondary channel (in-run ladder exhausted)",
                at: now,
              });
              const fo = await attemptOnChannel(record, "failover", "secondary", now, "retrying");
              outcomes.push(fo);
            }
          } else {
            // Retry budget exhausted → escalated (recoverable: replay can
            // still succeed, §12.8).
            await deps.store.applyDeliveryTransition(record.alertId, {
              to: "escalated",
              attemptKind: null,
              actor: "delivery-engine:schedule",
              note: `retry budget exhausted (${maxSpoolRetries} spool retries after the in-run ladder, D6-OD-26) — escalated; surfaced through any remaining path; replay can still succeed`,
              at: now,
            });
            outcomes.push({
              alertId: record.alertId,
              alertKey: record.alertKey,
              eventId: record.spoolEventId ?? record.alertKey,
              state: "escalated",
              attemptKind: null,
              ackKind: null,
              detail: "retry budget exhausted — escalated (recoverable via replay)",
            });
          }
          continue;
        }
        if (record.deliveryState === "escalated") {
          // Retention conversion (D6-OD-26): only when the owner window is
          // recorded. Without it the event stays escalated (recoverable) and
          // the limitation is disclosed — never silently terminal.
          if (escalatedRetentionMs !== null) {
            const escalatedAt =
              [...record.eventStateHistory].reverse().find((h) => h.from === "retrying" && h.to === "escalated")?.at ?? null;
            if (
              escalatedAt !== null &&
              now.getTime() - new Date(escalatedAt).getTime() >= escalatedRetentionMs
            ) {
              await deps.store.applyDeliveryTransition(record.alertId, {
                to: "permanently-undeliverable",
                attemptKind: null,
                actor: "delivery-engine:retention",
                note: "escalated retention window elapsed without delivery — permanently-undeliverable (terminal failure, reported in recovery summaries, never silent)",
                at: now,
              });
              outcomes.push({
                alertId: record.alertId,
                alertKey: record.alertKey,
                eventId: record.spoolEventId ?? record.alertKey,
                state: "permanently-undeliverable",
                attemptKind: null,
                ackKind: null,
                detail: "escalated retention elapsed — permanently-undeliverable (audit retained)",
              });
              continue;
            }
          }
          // Mechanism 5: post-escalation recovery replay — FIFO order (the
          // pending list is ordered by created_at, alert_id) with ORIGINAL
          // creation timestamps; replay of an ACKNOWLEDGED event is skipped
          // (D6-A-18.7) — escalation implies not acknowledged.
          if (q.primaryConfigured) {
            const res = await attemptOnChannel(record, "replay", "primary", now, "escalated");
            outcomes.push(res);
            if (res.state === "recovered-replayed") replayed.push(res);
            if (res.state === "failed" && q.secondaryQualified) {
              await deps.store.applyDeliveryTransition(record.alertId, {
                to: "escalated",
                attemptKind: null,
                actor: "delivery-engine:schedule",
                note: "replay failed on primary — escalated retained; secondary replay scheduled",
                at: now,
              });
              const fo = await attemptOnChannel(record, "replay", "secondary", now, "escalated");
              outcomes.push(fo);
              if (fo.state === "recovered-replayed") replayed.push(fo);
            }
          }
        }
      }
      // §12.8 mechanism 5(b) (review fix 4): on ANY replay success — the
      // delivery path has demonstrably recovered — write the retrospective
      // recovery summary (deduped per UTC-hour window, store-derived counts).
      if (replayed.length > 0) {
        await maybeWriteRecoverySummaryFn(now, replayed);
      }
      return outcomes;
    },

    async runEscalationScan(now) {
      const results: Array<{ alertKey: string; renotifyEventId: string; notified: boolean; detail: string }> = [];
      const candidates = await deps.store.listCriticalUnacknowledged(now, D6_CRITICAL_ACK_TIMEOUT_MS);
      const renotifyKeys: string[] = [];
      for (const record of candidates) {
        // Review fix 1 — the re-notification is a REAL persisted event, not a
        // fire-and-forget POST: it is inserted as its own d6_alerts row FIRST
        // (deduped per original alert), then the original alert is marked
        // escalated. Insert-first ordering means a failure here loses
        // NOTHING — the next scan re-picks the un-escalated original and the
        // dedup key keeps the row single. The row then enters the SAME
        // pipeline as every event (spool mirror, persisted, retries,
        // failover, replay) with a full event_state_history audit trail, so
        // a FAILED escalation notification remains recoverable and never
        // disappears after the alert is marked escalated.
        const renotifyKey = escalationRenotifyAlertKey(record.alertKey);
        const renotify = await deps.store.insertAlert({
          alertKey: renotifyKey,
          priority: "critical",
          kind: record.kind,
          wallet: record.wallet,
          runId: record.runId,
          clsId: record.clsId,
          message: `ESCALATION (critical alert unacknowledged ${Math.round(D6_CRITICAL_ACK_TIMEOUT_MS / 60_000)} min): ${record.message}`,
          payload: {
            escalation_renotify_of: record.spoolEventId,
            original_alert_key: record.alertKey,
            escalation: {
              rule: "critical unacknowledged (human) beyond D6-OD-7 timeout (30 min) — re-notified through the persisted delivery pipeline",
              escalated_at: now.toISOString(),
            },
          },
          createdAt: now,
        });
        await deps.store.markAlertEscalated(record.alertId, now, renotify.eventId);
        renotifyKeys.push(renotifyKey);
        results.push({
          alertKey: record.alertKey,
          renotifyEventId: renotify.eventId,
          notified: false,
          detail: "escalation re-notification row inserted into the persisted delivery pipeline (deduped per original alert)",
        });
      }
      if (renotifyKeys.length > 0) {
        // Drive the new rows through created → persisted → first attempt NOW;
        // from here on they follow the standard retry ladder / failover /
        // replay path on later ticks (a failed escalation notification stays
        // recoverable — exactly the review requirement).
        await processNewAlertsFn(now);
        for (let i = 0; i < results.length; i++) {
          const row = await deps.store.getAlertByKey(renotifyKeys[i]);
          const state = row?.deliveryState ?? "created";
          const delivered = state === "acknowledged" || state === "recovered-replayed";
          results[i] = {
            ...results[i],
            notified: delivered,
            detail: `escalation re-notification persisted in the pipeline — delivery_state '${state}'${delivered ? " (machine acknowledgment)" : " (recoverable via retries/failover/replay)"}`,
          };
        }
      }
      return results;
    },

    writeRecoverySummary(input: { windowId: string; summary: Record<string, unknown>; now: Date }): Promise<D6AlertDeliveryOutcome> {
      return writeRecoverySummaryFn(input);
    },

    async enforceDeliveryConfiguration(now) {
      const q = await qualification();
      const alertKey = deliveryConfigurationAlertKey(D6_DELIVERY_VISIBILITY_ALERT_SCOPE);
      const existing = await deps.store.getAlertByKey(alertKey);
      const nowIso = now.toISOString();

      // ── Condition CORRECTED (degraded → full): resolve the standing row ──
      // (review round 3, defect 1). The standing row is the PERSISTED posture
      // record the watchlist exposes — when delivery visibility becomes
      // 'full' the stale degraded posture must never be presented as current.
      // The row is retained (audit) but marked resolved IN its payload; the
      // payload's delivery_visibility becomes 'full' so every reader sees the
      // CURRENT posture, never a stale one.
      if (q.deliveryVisibility === "full") {
        if (existing !== null && (existing.payload as Record<string, unknown> | null)?.resolved !== true) {
          const prev = (existing.payload ?? {}) as Record<string, unknown>;
          const history = Array.isArray(prev.posture_history) ? (prev.posture_history as Array<Record<string, unknown>>) : [];
          await deps.store.updateAlertPosture(alertKey, {
            message: `RESOLVED: standing D6-OD-27 configuration alert — independent secondary delivery is configured AND qualified; delivery_visibility 'full' as of ${nowIso} (was '${String(prev.delivery_visibility ?? "unknown")}'); the standing row is retained as the posture record and no longer escalates`,
            payload: {
              ...prev,
              delivery_visibility: "full",
              resolved: true,
              resolved_at: nowIso,
              resolution_detail: "independent secondary delivery configured AND qualified — standing configuration alert resolved (D6-OD-27 posture satisfied)",
              // An explicit owner acceptance record is PRESERVED through
              // recovery — resolution never resets it (review round 5: the
              // round-3 resolve branch hard-wrote false, erasing a recorded
              // acceptance so a later recurrence could not honor it). The
              // flag is only ever true via an explicit owner record; it is
              // never written true by generation and never inferred.
              od27_single_path_accepted: prev.od27_single_path_accepted === true,
              posture_history: [...history, { at: nowIso, event: "resolved", from_visibility: prev.delivery_visibility ?? null, to_visibility: "full" }],
            },
            at: now,
          });
          return {
            inserted: false,
            deliveryVisibility: q.deliveryVisibility,
            alertKey,
            detail: "standing configuration alert RESOLVED (degraded → full; D6-OD-27 posture satisfied) — persisted posture updated, watchlist shows the CURRENT visibility",
          };
        }
        return {
          inserted: false,
          deliveryVisibility: q.deliveryVisibility,
          alertKey: existing !== null ? alertKey : null,
          detail: existing !== null
            ? "posture 'full'; standing configuration alert already resolved (D6-OD-27 posture satisfied)"
            : "independent secondary delivery configured AND qualified — no standing configuration alert required (D6-OD-27 posture satisfied)",
        };
      }

      // ── Condition PERSISTS (independent secondary missing or unqualified) ──
      const message = `STANDING CRITICAL CONFIGURATION ALERT: independent secondary event delivery is ${q.secondaryConfigured ? "configured but NOT qualified" : "MISSING"} — delivery_visibility '${q.deliveryVisibility}'; a primary-path outage has NO concurrent operator visibility; this alert is escalated at EVERY delivery until corrected (§12.8 mechanism 2; D6-OD-27 — single-path acceptance NOT recorded)`;
      const basePayload: Record<string, unknown> = {
        delivery_visibility: q.deliveryVisibility,
        primary_configured: q.primaryConfigured,
        secondary_configured: q.secondaryConfigured,
        secondary_qualified: q.secondaryQualified,
        qualification_reason: q.qualification && !q.qualification.qualified ? q.qualification.reason : null,
        od27_single_path_accepted: false,
        disclosures: q.disclosures,
        resolved: false,
      };
      const standingRule = "standing D6-OD-27 configuration alert — escalated from birth and re-escalated at EVERY delivery until corrected or an EXPLICIT owner acceptance is recorded (§12.8 mechanism 2); machine acknowledgment never cancels the regime (D6-A-15.14) and a HUMAN acknowledgment is NOT owner acceptance — it never ends the regime (D6-OD-27, review round 4)";

      let standingRow = existing;
      let insertedNew = false;
      if (existing === null) {
        const ins = await deps.store.insertAlert({
          alertKey,
          priority: D6_ALERT_PRIORITIES.configuration,
          kind: "configuration",
          wallet: null,
          runId: null,
          clsId: null,
          message,
          payload: { ...basePayload, posture_history: [{ at: nowIso, event: "raised", to_visibility: q.deliveryVisibility }] },
          createdAt: now,
        });
        // Escalated FROM BIRTH (§12.8 mechanism 2): the standing configuration
        // alert is an escalation of the uncorrected configuration condition —
        // every delivery of it is an escalated delivery, not a plain notify.
        await deps.store.markAlertEscalated(ins.alertId, now, ins.eventId, standingRule);
        standingRow = await deps.store.getAlertByKey(alertKey);
        insertedNew = true;
      } else {
        // Posture currency (review round 3, defect 1): when the delivery
        // visibility CHANGED (e.g. degraded → unavailable after the primary
        // destination disappeared) — or the row was previously resolved and
        // the condition RECURRED — the standing row is updated IN PLACE so
        // the persisted posture (message + payload, watchlist source) is
        // always the CURRENT posture, never stale. The posture transition is
        // recorded in payload.posture_history (auditable; machine columns
        // untouched).
        const prev = (existing.payload ?? {}) as Record<string, unknown>;
        const postureChanged =
          prev.delivery_visibility !== q.deliveryVisibility ||
          prev.primary_configured !== q.primaryConfigured ||
          prev.secondary_configured !== q.secondaryConfigured ||
          prev.secondary_qualified !== q.secondaryQualified ||
          prev.resolved === true;
        if (postureChanged) {
          const history = Array.isArray(prev.posture_history) ? (prev.posture_history as Array<Record<string, unknown>>) : [];
          await deps.store.updateAlertPosture(alertKey, {
            message,
            payload: {
              ...basePayload,
              // An explicit owner acceptance record (od27_single_path_accepted
              // true) is NEVER written by generation — but a pre-existing
              // EXPLICIT record is preserved verbatim (never wiped by a
              // posture change, never inferred; review round 4).
              od27_single_path_accepted: prev.od27_single_path_accepted === true,
              posture_history: [
                ...history,
                {
                  at: nowIso,
                  event: prev.resolved === true ? "recurred" : "posture-changed",
                  from_visibility: prev.delivery_visibility ?? null,
                  to_visibility: q.deliveryVisibility,
                },
              ],
            },
            at: now,
          });
          standingRow = await deps.store.getAlertByKey(alertKey);
        }
        // Escalated-regime guarantee for rows that predate this fix (or whose
        // flag was never set): the standing row must be escalated while the
        // condition persists — REGARDLESS of any human acknowledgment (an
        // operator ack is not the owner's explicit D6-OD-27 acceptance of
        // single-path operation; review round 4).
        const od27AcceptedGuarantee =
          ((standingRow?.payload ?? null) as Record<string, unknown> | null)?.od27_single_path_accepted === true;
        if (standingRow !== null && !standingRow.escalated && !od27AcceptedGuarantee) {
          await deps.store.markAlertEscalated(standingRow.alertId, now, standingRow.spoolEventId ?? alertKey, standingRule);
        }
      }

      // ── Escalation REPEATS at every delivery (review round 3, defect 2) ──
      // §12.8 mechanism 2: "escalated at every delivery until corrected".
      // While the standing row's delivery machine has QUIETED (a terminal
      // state — typically a machine 2xx acknowledgment, which NEVER satisfies
      // the human-ack regime, D6-A-15.14) and the condition STILL persists
      // with D6-OD-27 acceptance unrecorded, EVERY delivery pass re-escalates
      // the standing alert with a FRESH persisted re-notification artifact
      // (unique per pass — it enters the SAME pipeline with full audit
      // history). Rows in active regimes (created/persisted/failed/retrying/
      // escalated) are already re-attempted by the machine on this pass — no
      // duplicate artifact. A HUMAN acknowledgment of the standing row does
      // NOT end the regime: an operator acknowledgment is not the owner's
      // explicit acceptance of single-path operation (D6-OD-27) and is never
      // inferred as such (review round 4) — the regime continues until
      // independent delivery is restored or an EXPLICIT owner record
      // (payload `od27_single_path_accepted: true`, never written by
      // generation) exists. The standing row itself remains as the posture
      // record throughout.
      let reescalated = false;
      const od27Accepted =
        ((standingRow?.payload ?? null) as Record<string, unknown> | null)?.od27_single_path_accepted === true;
      if (standingRow !== null && !od27Accepted && isTerminalDeliveryState(standingRow.deliveryState ?? "created")) {
        const renotifyKey = `${D6_ESCALATION_RENOTIFY_PREFIX}${alertKey}:${nowIso}`;
        await deps.store.insertAlert({
          alertKey: renotifyKey,
          priority: "critical",
          kind: "configuration",
          wallet: null,
          runId: null,
          clsId: null,
          message: `ESCALATION (repeated — standing D6-OD-27 configuration alert, delivery pass ${nowIso}): independent secondary event delivery is ${q.secondaryConfigured ? "configured but NOT qualified" : "MISSING"} — delivery_visibility '${q.deliveryVisibility}'; machine acknowledgment never cancels the escalation regime (D6-A-15.14) and a human acknowledgment is NOT owner acceptance; this repeats at EVERY delivery until the condition is corrected or an explicit owner acceptance is recorded`,
          payload: {
            escalation_renotify_of: standingRow.spoolEventId ?? alertKey,
            original_alert_key: alertKey,
            delivery_visibility: q.deliveryVisibility,
            od27_single_path_accepted: false,
            escalation: {
              rule: "standing configuration alert — escalated at EVERY delivery until corrected or an explicit owner acceptance is recorded (§12.8 mechanism 2; D6-OD-27 acceptance NOT recorded; human acknowledgment is not acceptance)",
              regime: "per-delivery",
              escalated_at: nowIso,
            },
          },
          createdAt: now,
        });
        reescalated = true;
      }

      return {
        inserted: insertedNew,
        deliveryVisibility: q.deliveryVisibility,
        alertKey,
        detail: reescalated
          ? `standing critical configuration alert RE-ESCALATED at this delivery pass (delivery_visibility '${q.deliveryVisibility}', D6-OD-27 acceptance NOT recorded) — persisted posture current`
          : standingRow !== null
            ? `standing critical configuration alert present (deduped per scope) — persisted posture current (delivery_visibility '${q.deliveryVisibility}')`
            : `standing critical configuration alert generated (delivery_visibility '${q.deliveryVisibility}', D6-OD-27)`,
      };
    },

    async close() {
      await spool.close().catch(() => {});
    },
  };
}

// ---------------------------------------------------------------------------
// Authenticated human acknowledgment (§12.5/§12.8; D6-A-15.14, D6-A-18.9)
// ---------------------------------------------------------------------------

/**
 * Timing-safe shared-secret comparison for the operator acknowledgment
 * endpoint. The comparison hashes both sides first so unequal lengths never
 * leak through timing. The EXPECTED token is owner-supplied configuration
 * (never invented, never defaulted); with no owner token the acknowledgment
 * path FAILS CLOSED (the endpoint reports itself disabled — an unauthenticated
 * human-acknowledgment surface must not exist).
 */
export function timingSafeTokenMatch(provided: string | null | undefined, expected: string): boolean {
  if (typeof provided !== "string" || provided.length === 0) return false;
  const a = createHash("sha256").update(provided).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

/** sha256 hex helper — audit/integrity digests (consistent with D6-3). */
export function alertAuditDigest(data: Uint8Array | string): string {
  return createHash("sha256").update(data).digest("hex");
}

// ---------------------------------------------------------------------------
// Runner-facing pipeline glue (§18.1 PR 5): the ONE object a tick consumes.
// Combines the alert store and the delivery engine; planning measures streaks
// from the store before planning (never assumed). An OPTIONAL runner
// dependency: absent ⇒ behavior identical to D6-3 (no alert rows).
// ---------------------------------------------------------------------------

export interface D6AlertPipeline {
  store: D6AlertStore;
  delivery: D6AlertDeliveryEngine;
  /** §12.5 wallet-level planning with STORE-MEASURED streaks. */
  planWalletAlertsForRun(
    ctx: Omit<D6WalletAlertContext, "unverifiedStreak" | "disagreementStreak">,
    createdAtMs: number,
  ): Promise<D6AlertInsert[]>;
  /** Insert one alert row (dedup-aware) with its stable event UUID. */
  insertAlert(input: D6AlertInsert): Promise<{ alertId: bigint; inserted: boolean; eventId: string }>;
  /**
   * One pipeline pass for the tick: persist + first-attempt new rows, drive
   * due retries/failovers/replays, run the §12.5 escalation scan. Reuses the
   * tick cadence — no second scheduler exists.
   */
  processTick(now: Date): Promise<{ deliveryOutcomes: number; escalations: number }>;
}

export function createD6AlertPipeline(deps: { store: D6AlertStore; delivery: D6AlertDeliveryEngine }): D6AlertPipeline {
  return {
    store: deps.store,
    delivery: deps.delivery,
    async planWalletAlertsForRun(ctx, createdAtMs) {
      const streaks = await deps.store.measureWalletStreaks(ctx.wallet);
      return planWalletAlerts(
        { ...ctx, unverifiedStreak: streaks.unverified, disagreementStreak: streaks.disagreement },
        createdAtMs,
      );
    },
    insertAlert(input) {
      return deps.store.insertAlert(input);
    },
    async processTick(now) {
      // D6-OD-27 standing configuration alert FIRST (review fix 2): the
      // delivery-visibility posture is enforced on every pass, and the
      // standing row itself is then driven by the same pass below.
      await deps.delivery.enforceDeliveryConfiguration(now);
      const created = await deps.delivery.processNewAlerts(now);
      const pending = await deps.delivery.processPendingDeliveries(now);
      const escalations = await deps.delivery.runEscalationScan(now);
      return { deliveryOutcomes: created.length + pending.length, escalations: escalations.length };
    },
  };
}

