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
// SCOPE: data API only. The Console UI projection itself is the D6-5
// component (src/components/gy/watchlist.tsx). D6-5 (§14.2) extends this
// snapshot with the two evidence dimensions SEPARATELY (governing claim
// observation + governing reconciliation observation), the run's artifact
// digest + D5-gate reference, and the approved inventory version record —
// all read-only SELECTs over the same §13.2 schema. Chain reads, signers,
// and mutation paths do not exist in this module.

import type { Sql } from "postgres";

/** §14.2 — the governing claim-evidence observation, exposed separately. */
export interface D6WatchlistClaimEvidence {
  providerId: string;
  providerRole: string;
  /** finalized | confirmed (§9.1) */
  commitment: string;
  /** authoritative | provisional (only authoritative rows source transitions) */
  evidenceClass: string;
  contextSlot: string | null;
  /**
   * The ClaimRecord's OWN fields (§14.1 item 3 — finding-3 remediation):
   * slot, timestamp, and amount decoded from the record. The governing
   * context slot is context, never a substitute for this evidence.
   */
  claimedAtSlot: string | null;
  claimedAtTs: string | null;
  claimRecordPda: string | null;
  claimRecordPresent: boolean | null;
  /** Decoded ClaimRecord amount in lamports (from claim_record_data). */
  claimRecordAmountLamports: string | null;
  /** Decoded ClaimRecord LP balance at snapshot (from claim_record_data). */
  claimRecordLpBalanceAtSnapshot: string | null;
  recordAnomaly: boolean;
  recordAnomalyDetail: string | null;
  observedAt: string;
}

/** §14.2 — the governing artifact-reconciliation observation, exposed separately. */
export interface D6WatchlistReconciliationEvidence {
  providerId: string | null;
  /** verified | missing | stale | corrupt | mismatch | d5-gated | not-evaluated */
  artifactStatus: string | null;
  artifactSha256: string | null;
  leafPresent: boolean | null;
  observedAt: string | null;
}

/** The approved inventory version record the latest run observed under (§13.2). */
export interface D6WatchlistInventoryVersion {
  inventoryId: string;
  version: number;
  commitSha: string;
  approverLogin: string;
  signatureVerified: boolean;
  approvalReference: string;
  completenessAttested: boolean;
  walletCount: number;
  verifiedAt: string;
}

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
  /** D6-5 (§14.2): the governing claim-evidence observation. */
  claimEvidenceObservation: D6WatchlistClaimEvidence | null;
  /** D6-5 (§14.2): the governing artifact-reconciliation observation. */
  reconciliationObservation: D6WatchlistReconciliationEvidence | null;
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
  /** D6-5 (§14.2): the SHA-256 of the artifact the run reconciled against. */
  artifactSha256: string | null;
  /** D6-5 (§14.2): the stable-pointer tag the artifact reconciled through. */
  artifactPointerTag: string | null;
  /** D6-5 (§14.2/§11.5): the owner-recorded D5 acceptance ref the run used. */
  d5AcceptanceRef: string | null;
  /** D6-5 (§9.7/F22): the run's recorded freshness assurance level. */
  freshnessAssurance: string | null;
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
  /**
   * D6-5 (§14.2): the approved inventory version record for the latest run's
   * inventory_id — version, approving commit, approver, verification result.
   * null when the run carried no verifiable approved inventory.
   */
  inventoryVersion: D6WatchlistInventoryVersion | null;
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
      // D6-5 (§14.2): the governing claim/reconciliation observations are
      // joined so the UI renders the two evidence dimensions separately
      // without a second query path.
      const clsRows = await sql`
        SELECT DISTINCT ON (c.wallet)
          c.wallet, c.classification, c.authoritative, c.claim_evidence, c.artifact_reconciliation,
          c.reason_code, c.reason_detail, c.disagreement, c.governing_context_slot, c.composed_at, c.run_id,
          oc.provider_id          AS claim_provider_id,
          oc.provider_role        AS claim_provider_role,
          oc.commitment           AS claim_commitment,
          oc.evidence_class       AS claim_evidence_class,
          oc.context_slot         AS claim_context_slot,
          oc.claimed_at_slot      AS claim_claimed_at_slot,
          oc.claimed_at_ts        AS claim_claimed_at_ts,
          oc.claim_record_pda     AS claim_record_pda,
          oc.claim_record_present AS claim_record_present,
          oc.claim_record_data    AS claim_record_data,
          oc.record_anomaly       AS claim_record_anomaly,
          oc.record_anomaly_detail AS claim_record_anomaly_detail,
          oc.observed_at          AS claim_observed_at,
          orv.provider_id         AS recon_provider_id,
          orv.artifact_status     AS recon_artifact_status,
          orv.artifact_sha256     AS recon_artifact_sha256,
          orv.leaf_present        AS recon_leaf_present,
          orv.observed_at         AS recon_observed_at
        FROM d6_classifications c
        LEFT JOIN d6_observations oc ON oc.obs_id = c.claim_obs_id
        LEFT JOIN d6_observations orv ON orv.obs_id = c.recon_obs_id
        ORDER BY c.wallet, c.authoritative DESC, c.composed_at DESC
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
        claimEvidenceObservation:
          r.claim_provider_id === null || r.claim_provider_id === undefined
            ? null
            : {
                providerId: r.claim_provider_id as string,
                providerRole: r.claim_provider_role as string,
                commitment: r.claim_commitment as string,
                evidenceClass: r.claim_evidence_class as string,
                contextSlot:
                  r.claim_context_slot !== null && r.claim_context_slot !== undefined
                    ? String(r.claim_context_slot)
                    : null,
                claimedAtSlot:
                  r.claim_claimed_at_slot !== null && r.claim_claimed_at_slot !== undefined
                    ? String(r.claim_claimed_at_slot)
                    : null,
                claimedAtTs:
                  r.claim_claimed_at_ts !== null && r.claim_claimed_at_ts !== undefined
                    ? String(r.claim_claimed_at_ts)
                    : null,
                claimRecordPda: (r.claim_record_pda as string | null) ?? null,
                claimRecordPresent:
                  r.claim_record_present === null || r.claim_record_present === undefined
                    ? null
                    : Boolean(r.claim_record_present),
                claimRecordAmountLamports:
                  r.claim_record_data !== null &&
                  typeof r.claim_record_data === "object" &&
                  (r.claim_record_data as Record<string, unknown>).amountLamports !== undefined
                    ? String((r.claim_record_data as Record<string, unknown>).amountLamports)
                    : null,
                claimRecordLpBalanceAtSnapshot:
                  r.claim_record_data !== null &&
                  typeof r.claim_record_data === "object" &&
                  (r.claim_record_data as Record<string, unknown>).lpBalanceAtSnapshot !== undefined
                    ? String((r.claim_record_data as Record<string, unknown>).lpBalanceAtSnapshot)
                    : null,
                recordAnomaly: Boolean(r.claim_record_anomaly),
                recordAnomalyDetail: (r.claim_record_anomaly_detail as string | null) ?? null,
                observedAt: new Date(r.claim_observed_at as Date).toISOString(),
              },
        reconciliationObservation:
          r.recon_observed_at === null || r.recon_observed_at === undefined
            ? null
            : {
                providerId: (r.recon_provider_id as string | null) ?? null,
                artifactStatus: (r.recon_artifact_status as string | null) ?? null,
                artifactSha256: (r.recon_artifact_sha256 as string | null) ?? null,
                leafPresent:
                  r.recon_leaf_present === null || r.recon_leaf_present === undefined
                    ? null
                    : Boolean(r.recon_leaf_present),
                observedAt: new Date(r.recon_observed_at as Date).toISOString(),
              },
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
               inventory_id, inventory_status, artifact_status, artifact_sha256,
               artifact_pointer_tag, d5_acceptance_ref, freshness_assurance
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
            artifactSha256: (runRows[0].artifact_sha256 as string | null) ?? null,
            artifactPointerTag: (runRows[0].artifact_pointer_tag as string | null) ?? null,
            d5AcceptanceRef: (runRows[0].d5_acceptance_ref as string | null) ?? null,
            freshnessAssurance: (runRows[0].freshness_assurance as string | null) ?? null,
          }
        : null;

      // D6-5 (§14.2): the approved inventory version record for the latest
      // run's inventory_id (§13.2 d6_inventory_versions — the verification
      // result recorded by the owner-commit loader at load time).
      let inventoryVersion: D6WatchlistInventoryVersion | null = null;
      if (latestRun?.inventoryId) {
        const invRows = await sql`
          SELECT inventory_id, version, commit_sha, approver_login, signature_verified,
                 approval_reference, completeness_attested, wallet_count, verified_at
          FROM d6_inventory_versions
          WHERE inventory_id = ${latestRun.inventoryId}
          ORDER BY verified_at DESC
          LIMIT 1`;
        if (invRows[0]) {
          inventoryVersion = {
            inventoryId: invRows[0].inventory_id as string,
            version: Number(invRows[0].version),
            commitSha: invRows[0].commit_sha as string,
            approverLogin: invRows[0].approver_login as string,
            signatureVerified: Boolean(invRows[0].signature_verified),
            approvalReference: invRows[0].approval_reference as string,
            completenessAttested: Boolean(invRows[0].completeness_attested),
            walletCount: Number(invRows[0].wallet_count),
            verifiedAt: new Date(invRows[0].verified_at as Date).toISOString(),
          };
        }
      }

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
        inventoryVersion,
        generatedAt: new Date().toISOString(),
        limits: { wallets: walletsLimit, alerts: alertsLimit, transitions: transitionsLimit },
      };
    },

    async close() {
      // The pool is owned by the D6-3 store; the reader never closes it.
    },
  };
}
