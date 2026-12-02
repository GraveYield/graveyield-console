// D6-4 — read-only watchlist data API (GY-D6-SPEC-002 v1.16-draft §18.1
// PR 5 "watchlist data API"; §14 Console behavior; §15.1).
//
// READ-ONLY by construction: this module executes SELECT queries against the
// D6-3 store's PostgreSQL handle (D6Store.sql — same pool, same §13.2
// schema) and never INSERTs, UPDATEs, or DELETEs anything. It exposes:
//   * the latest monitoring result per wallet (authoritative classification
//     preferred; a provisional composition is labeled provisional — the
//     honest "awaiting authoritative confirmation" posture, §12.5), and
//   * the alert history (§13.2 d6_alerts incl. the delivery/ack/escalation
//     audit columns).
//
// SCOPE: data API only. The Console UI projection and inventory suppression
// are D6-5 (§18.1 PR 6) and are deliberately NOT built here. Chain reads,
// signers, and mutation paths do not exist in this module.

import type { Sql } from "postgres";

export interface D6WatchlistEntry {
  wallet: string;
  classification: string | null;
  authoritative: boolean;
  claimEvidence: string | null;
  artifactReconciliation: string | null;
  reasonCode: string | null;
  reasonDetail: string | null;
  disagreement: boolean;
  governingContextSlot: string | null;
  composedAt: string;
  runId: string;
}

export interface D6WatchlistAlert {
  alertId: string;
  alertKey: string;
  priority: string;
  kind: string;
  wallet: string | null;
  message: string;
  createdAt: string;
  deliveryStatus: string;
  deliveryState: string | null;
  deliveryAttempts: number;
  deliveryAckKind: string | null;
  deliveredAt: string | null;
  // Machine acknowledgment ONLY — surfaced explicitly so no consumer can
  // confuse it with human acknowledgment (§12.8; D6-A-15.14).
  acknowledgedBy: string | null;
  acknowledgedAt: string | null;
  escalated: boolean;
  duplicateDeliveryCount: number;
}

export interface D6WatchlistTransition {
  wallet: string;
  prevClassification: string | null;
  newClassification: string;
  occurredAt: string;
  detectionLatencySeconds: number | null;
}

export interface D6WatchlistRunSummary {
  runId: string;
  runKey: string;
  runKind: string;
  startedAt: string;
  finishedAt: string | null;
  outcome: string;
  cluster: string | null;
  inventoryId: string | null;
  inventoryStatus: string | null;
  artifactStatus: string | null;
}

export interface D6WatchlistDeliveryVisibility {
  /** The persisted delivery-visibility posture ('degraded' / 'unavailable' / 'full'). */
  status: string;
  /** The standing configuration alert row carrying the posture (§13.2 d6_alerts). */
  alertId: string;
  /** When the posture was recorded. */
  since: string;
  primaryConfigured: boolean;
  secondaryConfigured: boolean;
  secondaryQualified: boolean;
  /** D6-OD-27 single-path acceptance — always false while unrecorded. */
  od27SinglePathAccepted: boolean;
  /**
   * D6-OD-27 lifecycle (review round 3): whether the standing condition has
   * been RESOLVED (degraded → full). The status field always reflects the
   * CURRENT posture (the standing row is updated in place when the posture
   * changes — stale configuration is never presented as current).
   */
  resolved: boolean;
  /** When the standing condition was resolved, if it was. */
  resolvedAt: string | null;
}

export interface D6WatchlistSnapshot {
  status: "available" | "empty";
  latestRun: D6WatchlistRunSummary | null;
  wallets: D6WatchlistEntry[];
  alerts: D6WatchlistAlert[];
  recentTransitions: D6WatchlistTransition[];
  /**
   * D6-4 (review fix 2): the persisted delivery-visibility status, read from
   * the standing critical configuration alert row (D6-OD-27) — exposed so
   * consumers see the delivery posture, not just per-alert states. null when
   * no standing posture row exists (full visibility or none recorded yet).
   */
  deliveryVisibility: D6WatchlistDeliveryVisibility | null;
  generatedAt: string;
  limits: { wallets: number; alerts: number; transitions: number };
}

export interface D6WatchlistReaderOptions {
  walletsLimit?: number;
  alertsLimit?: number;
  transitionsLimit?: number;
}

export interface D6WatchlistReader {
  snapshot(): Promise<D6WatchlistSnapshot>;
  close(): Promise<void>;
}

export function createD6WatchlistReader(sql: Sql, options: D6WatchlistReaderOptions = {}): D6WatchlistReader {
  const walletsLimit = options.walletsLimit ?? 500;
  const alertsLimit = options.alertsLimit ?? 200;
  const transitionsLimit = options.transitionsLimit ?? 100;

  return {
    async snapshot(): Promise<D6WatchlistSnapshot> {
      // Latest classification per wallet — the AUTHORITATIVE row preferred;
      // when a wallet has no authoritative composition yet, its latest
      // provisional row is served labeled provisional (never presented as
      // authoritative — §12.5's "awaiting authoritative confirmation").
      const clsRows = await sql`
        SELECT DISTINCT ON (wallet)
          wallet, classification, authoritative, claim_evidence, artifact_reconciliation,
          reason_code, reason_detail, disagreement, governing_context_slot, composed_at, run_id
        FROM d6_classifications
        ORDER BY wallet, authoritative DESC, composed_at DESC
        LIMIT ${walletsLimit}`;
      const wallets: D6WatchlistEntry[] = clsRows.map((r) => ({
        wallet: r.wallet as string,
        classification: (r.classification as string) ?? null,
        authoritative: Boolean(r.authoritative),
        claimEvidence: (r.claim_evidence as string | null) ?? null,
        artifactReconciliation: (r.artifact_reconciliation as string | null) ?? null,
        reasonCode: (r.reason_code as string | null) ?? null,
        reasonDetail: (r.reason_detail as string | null) ?? null,
        disagreement: Boolean(r.disagreement),
        governingContextSlot:
          r.governing_context_slot !== null && r.governing_context_slot !== undefined
            ? String(r.governing_context_slot)
            : null,
        composedAt: new Date(r.composed_at as Date).toISOString(),
        runId: r.run_id as string,
      }));

      const alertRows = await sql`
        SELECT alert_id, alert_key, priority, kind, wallet, message, created_at,
               delivery_status, delivery_state, delivery_attempts, delivery_ack_kind,
               delivered_at, acknowledged_by, acknowledged_at, escalated, duplicate_delivery_count
        FROM d6_alerts
        ORDER BY created_at DESC, alert_id DESC
        LIMIT ${alertsLimit}`;
      const alerts: D6WatchlistAlert[] = alertRows.map((r) => ({
        alertId: String(r.alert_id),
        alertKey: r.alert_key as string,
        priority: r.priority as string,
        kind: r.kind as string,
        wallet: (r.wallet as string | null) ?? null,
        message: r.message as string,
        createdAt: new Date(r.created_at as Date).toISOString(),
        deliveryStatus: r.delivery_status as string,
        deliveryState: (r.delivery_state as string | null) ?? null,
        deliveryAttempts: Number(r.delivery_attempts ?? 0),
        deliveryAckKind: (r.delivery_ack_kind as string | null) ?? null,
        deliveredAt: r.delivered_at ? new Date(r.delivered_at as Date).toISOString() : null,
        acknowledgedBy: (r.acknowledged_by as string | null) ?? null,
        acknowledgedAt: r.acknowledged_at ? new Date(r.acknowledged_at as Date).toISOString() : null,
        escalated: Boolean(r.escalated),
        duplicateDeliveryCount: Number(r.duplicate_delivery_count ?? 0),
      }));

      const transitionRows = await sql`
        SELECT wallet, prev_classification, new_classification, occurred_at, detection_latency_seconds
        FROM d6_state_transitions
        ORDER BY occurred_at DESC
        LIMIT ${transitionsLimit}`;
      const recentTransitions: D6WatchlistTransition[] = transitionRows.map((r) => ({
        wallet: r.wallet as string,
        prevClassification: (r.prev_classification as string | null) ?? null,
        newClassification: r.new_classification as string,
        occurredAt: new Date(r.occurred_at as Date).toISOString(),
        detectionLatencySeconds:
          r.detection_latency_seconds !== null && r.detection_latency_seconds !== undefined
            ? Number(r.detection_latency_seconds)
            : null,
      }));

      const runRows = await sql`
        SELECT run_id, run_key, run_kind, started_at, finished_at, outcome, cluster,
               inventory_id, inventory_status, artifact_status
        FROM d6_monitor_runs
        ORDER BY started_at DESC
        LIMIT 1`;
      const latestRun: D6WatchlistRunSummary | null = runRows[0]
        ? {
            runId: runRows[0].run_id as string,
            runKey: runRows[0].run_key as string,
            runKind: runRows[0].run_kind as string,
            startedAt: new Date(runRows[0].started_at as Date).toISOString(),
            finishedAt: runRows[0].finished_at ? new Date(runRows[0].finished_at as Date).toISOString() : null,
            outcome: runRows[0].outcome as string,
            cluster: (runRows[0].cluster as string | null) ?? null,
            inventoryId: (runRows[0].inventory_id as string | null) ?? null,
            inventoryStatus: (runRows[0].inventory_status as string | null) ?? null,
            artifactStatus: (runRows[0].artifact_status as string | null) ?? null,
          }
        : null;

      // D6-4 (review fix 2; lifecycle review round 3): the persisted
      // delivery-visibility posture from the standing critical configuration
      // alert (D6-OD-27). READ-ONLY — the row is written and KEPT CURRENT by
      // the delivery engine's posture enforcement (updated in place on every
      // posture change, resolved on degraded → full), so this snapshot never
      // presents stale configuration as current.
      const visibilityRows = await sql`
        SELECT alert_id, payload, created_at
        FROM d6_alerts
        WHERE alert_key = ${"configuration:delivery-visibility"}
        ORDER BY created_at DESC
        LIMIT 1`;
      let deliveryVisibility: D6WatchlistDeliveryVisibility | null = null;
      if (visibilityRows[0]) {
        const p = (visibilityRows[0].payload ?? {}) as Record<string, unknown>;
        deliveryVisibility = {
          status: (p.delivery_visibility as string | undefined) ?? "unknown",
          alertId: String(visibilityRows[0].alert_id),
          since: new Date(visibilityRows[0].created_at as Date).toISOString(),
          primaryConfigured: Boolean(p.primary_configured),
          secondaryConfigured: Boolean(p.secondary_configured),
          secondaryQualified: Boolean(p.secondary_qualified),
          od27SinglePathAccepted: Boolean(p.od27_single_path_accepted),
          resolved: p.resolved === true,
          resolvedAt: (p.resolved_at as string | undefined) ?? null,
        };
      }

      return {
        status: wallets.length === 0 && alerts.length === 0 && latestRun === null ? "empty" : "available",
        latestRun,
        wallets,
        alerts,
        recentTransitions,
        deliveryVisibility,
        generatedAt: new Date().toISOString(),
        limits: { wallets: walletsLimit, alerts: alertsLimit, transitions: transitionsLimit },
      };
    },

    async close() {
      // The pool is owned by the D6-3 store; the reader never closes it.
    },
  };
}
