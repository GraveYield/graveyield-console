// D6-2 — the classification composer: composition of the two independent
// evidence dimensions (GY-D6-SPEC-002 v1.16-draft §8.2, §8.3, §8.6, §9.1,
// §9.4) plus the §8.5 reason vocabulary.
//
// THE DECISIVE RULE (F1): `claimed` is reachable from claim evidence alone.
// Artifact failure, absence, staleness, mismatch, or D5 gating degrade
// reconciliation (blocking confirmed-unclaimed and wallet-without-leaf) —
// they never suppress `claimed`, its transition, or its critical alert.
//
// THE ANTI-INFERENCE RULE (absolute): absence of a ClaimRecord alone is
// NEVER confirmed-unclaimed; it requires the full §8.2 row evidence
// (authoritative dual-provider record-absent + verified reconciliation +
// approved inventory + valid identity). `record-unavailable` is never any
// positive state.
//
// AUTHORITY GATE (F2, D6-A-3.26): authoritative rows accept authoritative
// inputs only — every contributing provider row must carry same-run genesis
// verification, freshness eligibility, a shared finalized batch, and (for
// the secondary) qualified provider independence. Primary-only, provisional,
// stale, or incomplete evidence can never source an authoritative row.
//
// MEMBERSHIP IS A THIRD FACT (F14, F23): the composer only classifies
// wallets inside the monitored scope (§8.6 row 8 / Case C — a wallet never
// included in any approved inventory is never observed and never classified).
// The inventory snapshot is INJECTED; D6-2 never invents or extends it.

import {
  type D6AlertSignal,
  type D6ClaimEvidenceValue,
  type D6EvidenceClass,
  type D6ObservationRunResult,
  type D6ProviderObservation,
  type D6ReasonCode,
} from "./observation";
import type { D6ArtifactReconciliation } from "./reconcile";

export type D6Classification =
  | "claimed"
  | "confirmed-unclaimed"
  | "wallet-without-leaf"
  | "unverified";

/**
 * Membership fact injected by the caller (the D6-0 inventory contract's
 * approved-loader output shape, or its fail-closed absence). D6-2 performs
 * NO inventory verification of its own — it consumes the verifiable loader
 * contract's result.
 */
export interface D6InventoryFact {
  /** approved = the verifiable §7.2 loader approved this version. */
  status: "approved" | "rejected" | "missing" | "stale";
  /** Canonical digest / inventory_id the classification is bound to (§8.6). */
  inventoryId: string | null;
  version: number | null;
  /**
   * The wallet's membership in the monitored scope (F23):
   *   current — named by the current approved version (rows 1–7, 11)
   *   removed — named by a PRIOR version, removed by rotation (rows 9–10)
   *   never   — never named by any approved version (row 8 / Case C)
   *   unknown — membership undeterminable this run (fail closed)
   */
  membership: "current" | "removed" | "never" | "unknown";
  /** Does the scope bind to the configured identity (§10.4)? */
  scopeMatch: boolean;
}

/** §8.6 row 8 / Case B: why the composer refused to classify. */
export type D6ScopeExclusion =
  | "never-included" // row 8 / Case C: no approved version ever named this wallet
  | "removed-by-rotation" // rows 9–10 / Case B: monitoring stopped under the new version
  | "inventory-unavailable"; // approved membership undeterminable this run

export interface D6ClassificationResult {
  /** null ⇒ no classification exists (scope-excluded wallet). */
  classification: D6Classification | null;
  evidenceClass: D6EvidenceClass | null;
  reasonCode: D6ReasonCode | null;
  reasonDetail: string | null;
  /** Durable disagreement evidence (§9.4, F4). */
  disagreement: boolean;
  disagreementDetail: string | null;
  /** §8.4 anomaly flags — never erasers of positive evidence. */
  recordAnomaly: boolean;
  recordAnomalyDetail: string | null;
  /** §8.6 row 3: record present while the leaf is absent from the artifact. */
  recordWithoutLeafAnomaly: boolean;
  governingContextSlot: number | null;
  inventoryId: string | null;
  /** The reconciliation dimension verbatim — display/alert consumers need
   * the artifact status next to the classification (§14.2) without the
   * composer ever letting it influence `claimed` (F1). */
  reconciliation: D6ArtifactReconciliation | null;
  /** Positive evidence preserved in full (F19/F25) — true when any validated
   * finalized record-present row exists, regardless of classification. */
  positiveEvidencePreserved: boolean;
  scopeExclusion: D6ScopeExclusion | null;
  /** Alert signals the spec requires from this composition (delivery is D6-4). */
  requiredSignals: D6AlertSignal[];
  observedAtUnixMs: number;
}

const UNVERIFIED_DEFAULT: D6ReasonCode = "rpc-unavailable";

/**
 * A provider row is authoritative-capable when it can contribute to an
 * authoritative §8.2 row: finalized shared batch that validated, same-run
 * genesis verified and unchanged, freshness eligible, and (secondary)
 * independence qualified — all recorded on the row itself (D6-A-3.26).
 */
function authoritativeCapable(row: D6ProviderObservation, independenceQualified: boolean): boolean {
  const identityOk = row.genesisStatus === "verified" && row.changedFromPrevious !== true;
  const freshnessOk = row.probeSlot !== null; // composer receives run meta below; row-level check:
  return (
    row.responseStatus === "ok" &&
    row.commitment === "finalized" &&
    row.sharedBatch &&
    row.evidenceClass === "authoritative" &&
    identityOk &&
    freshnessOk &&
    (row.role === "primary" || independenceQualified)
  );
}

/**
 * Compose §8.2 for one wallet from the observation run's per-provider rows,
 * the artifact-reconciliation dimension, and the injected inventory fact.
 * Pure and deterministic over its inputs (§8.2: "the classification composer
 * accepts authoritative inputs only for authoritative rows").
 */
export function composeClassification(input: {
  run: D6ObservationRunResult;
  reconciliation: D6ArtifactReconciliation | null;
  inventory: D6InventoryFact;
  clock: () => number;
}): D6ClassificationResult {
  const { run, reconciliation, inventory } = input;
  const now = input.clock();
  const signals: D6AlertSignal[] = [];
  const result: D6ClassificationResult = {
    classification: null,
    evidenceClass: null,
    reasonCode: null,
    reasonDetail: null,
    disagreement: false,
    disagreementDetail: null,
    recordAnomaly: false,
    recordAnomalyDetail: null,
    recordWithoutLeafAnomaly: false,
    governingContextSlot: run.observations.reduce<number | null>(
      (max, row) => (row.contextSlot !== null && (max === null || row.contextSlot > max) ? row.contextSlot : max),
      null,
    ),
    inventoryId: inventory.inventoryId,
    reconciliation,
    positiveEvidencePreserved: false,
    scopeExclusion: null,
    requiredSignals: signals,
    observedAtUnixMs: now,
  };

  const independenceQualified = run.independence === null ? true : run.independence.qualified;
  const capableRows = run.observations.filter((row) => authoritativeCapable(row, independenceQualified));
  const presentRows = run.observations.filter((row) => row.claimEvidence === "record-present" && row.record !== null);
  const validatedPresentRows = presentRows.filter(
    (row) =>
      row.commitment === "finalized" &&
      row.genesisStatus === "verified" &&
      row.changedFromPrevious !== true,
  );
  // F19/F25: validated positive evidence is NEVER discarded — retention and
  // alerting do not depend on which provider holds it or on the other
  // provider's state.
  result.positiveEvidencePreserved = validatedPresentRows.length > 0;
  if (result.positiveEvidencePreserved) {
    const anomalyRows = validatedPresentRows.filter((r) => r.record !== null && r.record.anomalies.length > 0);
    if (anomalyRows.length > 0) {
      result.recordAnomaly = true;
      result.recordAnomalyDetail = anomalyRows
        .flatMap((r) => (r.record !== null ? r.record.anomalies : []))
        .join("; ");
    }
  }

  // ── Membership is a third, separate fact (F14/F23) ────────────────────────
  // Row 8 / Case C: never included in any approved version ⇒ no read was
  // scheduled, no classification exists. Rows 9–10 / Case B: removed by
  // rotation ⇒ monitoring stops; history (D6-3) stays immutable.
  // Fail-closed inventory (§7.4): a monitored wallet whose inventory cannot
  // be verified gets an honest `unverified` — never an authoritative state.
  const scopeBoundary =
    inventory.status === "approved" &&
    inventory.scopeMatch &&
    (inventory.membership === "never" || inventory.membership === "removed");
  const membershipBlocked =
    inventory.status !== "approved" ||
    inventory.membership !== "current" ||
    !inventory.scopeMatch;
  if (membershipBlocked) {
    if (scopeBoundary) {
      result.scopeExclusion =
        inventory.membership === "removed" ? "removed-by-rotation" : "never-included";
      // A scope boundary is not an anomaly — no machine reason is owed.
      result.reasonCode = null;
      result.reasonDetail =
        inventory.membership === "removed"
          ? "wallet removed by rotation — monitoring stops under the current version; history stays immutable, no retroactive states (§8.6 rows 9–10, Case B)"
          : "wallet never included in any approved inventory version — outside D6 observation scope, no classification exists (§8.6 row 8, Case C)";
      if (result.positiveEvidencePreserved) {
        signals.push({
          kind: "claim-evidence",
          priority: "high",
          dedupHint: `claim-evidence:${run.wallet}`,
          detail: "validated finalized ClaimRecord evidence observed for a wallet outside the current monitoring scope — evidence preserved, no new classification (§8.6 Cases A/B boundary)",
        });
      }
      return result;
    }
    // Fail-closed: monitored scope, unverifiable inventory ⇒ honest unverified.
    result.classification = "unverified";
    result.evidenceClass = "provisional";
    result.scopeExclusion = "inventory-unavailable";
    // Fail-closed inventory still preserves the positive-evidence signal
    // (§7.4 hard rule: no authoritative classification without it).
    if (result.positiveEvidencePreserved) {
      signals.push({
        kind: "claim-evidence",
        priority: "high",
        dedupHint: `claim-evidence:${run.wallet}`,
        detail: "validated finalized ClaimRecord evidence observed while inventory is not verifiably approved — evidence preserved, authoritative classification withheld (§7.4)",
      });
    }
    result.reasonCode =
      inventory.status === "approved"
        ? inventory.scopeMatch && (inventory.membership === "removed" || inventory.membership === "never")
          ? null // a scope boundary, not an anomaly — no machine reason owed
          : "inventory-rejected"
        : inventory.status === "stale"
          ? "inventory-stale"
          : inventory.status === "missing"
            ? "inventory-missing"
            : UNVERIFIED_DEFAULT;
    result.reasonDetail =
      inventory.status === "approved"
        ? inventory.scopeMatch
          ? inventory.membership === "removed"
            ? "wallet removed by rotation — monitoring stops under the current version; history stays immutable, no retroactive states (§8.6 rows 9–10, Case B)"
            : inventory.membership === "never"
              ? "wallet never included in any approved inventory version — outside D6 observation scope, no classification exists (§8.6 row 8, Case C)"
              : "wallet membership undeterminable this run — fail closed (§7.4)"
          : "inventory verification failed (scope mismatch or approval unverifiable) — no observation accepted as authoritative (§7.4)"
        : inventory.status === "stale"
          ? "inventory approval outside the freshness budget — states never authoritative while stale (§7.4)"
          : inventory.status === "missing"
            ? "no verifiably approved inventory available — monitoring scope undeterminable (§7.4)"
            : "inventory rejected — no observation accepted as authoritative (§7.4)";
    return result;
  }

  // ── Positive evidence (any validated finalized record-present row) ────────
  const primaryRows = run.observations.filter((r) => r.role === "primary");
  const secondaryRows = run.observations.filter((r) => r.role === "secondary");
  const primaryPresent = validatedPresentRows.find((r) => r.role === "primary");
  const secondaryPresent = validatedPresentRows.find((r) => r.role === "secondary");

  if (validatedPresentRows.length > 0) {
    const secondaryCapable = capableRows.some((r) => r.role === "secondary");
    const primaryCapable = capableRows.some((r) => r.role === "primary");

    // §9.4 — authoritative `claimed` requires validated record-present on the
    // PRIMARY, freshness-eligible, AND no unresolved secondary disagreement.
    if (primaryPresent !== undefined && primaryCapable) {
      const secondaryAbsentRow = secondaryRows.find((r) => r.claimEvidence === "record-absent");
      if (secondaryRows.length === 0) {
        // Primary-only deployment (no secondary configured): §9.1 F2 —
        // single-provider evidence is provisional; never authoritative.
        result.classification = "unverified";
        result.evidenceClass = "provisional";
        result.reasonCode = "rpc-unavailable";
        result.reasonDetail = "validated positive evidence on the primary only; no secondary configured — single-provider evidence is provisional and can never be authoritative (§9.1 F2)";
        signals.push({
          kind: "claim-evidence",
          priority: "high",
          dedupHint: `claim-evidence:${run.wallet}`,
          detail: "possible claim detected — pending authoritative confirmation (provisional; §9.4 item 2)",
        });
        return result;
      }
      const secondaryDisagrees = secondaryAbsentRow !== undefined && secondaryCapable;
      const secondaryFaulty =
        !secondaryDisagrees &&
        secondaryRows.some(
          (r) =>
            r.claimEvidence === "record-unavailable" ||
            r.evidenceClass !== "authoritative",
        );
      if (secondaryDisagrees) {
        // §9.4: positive evidence preserved; classification unverified
        // (rpc-provider-disagreement); NO authoritative transition yet.
        result.classification = "unverified";
        result.evidenceClass = "provisional";
        result.disagreement = true;
        result.disagreementDetail = `primary validated record-present (provider ${primaryPresent !== undefined ? primaryPresent.providerId : "?"}, slot ${primaryPresent?.contextSlot ?? "n/a"}); secondary validated record-absent (provider ${secondaryAbsentRow !== undefined ? secondaryAbsentRow.providerId : "?"}, slot ${secondaryAbsentRow?.contextSlot ?? "n/a"})`;
        result.reasonCode = "rpc-provider-disagreement";
        result.reasonDetail = "provider disagreement on record presence — authoritative classification withheld until resolution; positive evidence and both alerts preserved (§9.4)";
        signals.push({
          kind: "claim-evidence",
          priority: "high",
          dedupHint: `claim-evidence:${run.wallet}`,
          detail: "possible claim detected — pending resolution (§9.4 item 2; independent dedup key)",
        });
        signals.push({
          kind: "provider-disagreement",
          priority: "high",
          dedupHint: `disagreement:${run.wallet}`,
          detail: result.disagreementDetail,
        });
        return result;
      }
      if (secondaryFaulty) {
        // Secondary unavailable/freshness-suspect/identity-faulty: positive
        // evidence preserved; primary alone is provisional ⇒ unverified.
        result.classification = "unverified";
        result.evidenceClass = "provisional";
        result.reasonCode =
          secondaryRows.find((r) => r.claimEvidence === "record-unavailable")?.reasonCode ?? "rpc-unavailable";
        result.reasonDetail = `validated positive evidence preserved on the primary; the secondary could not contribute authoritative evidence this run (${result.reasonCode}) — single-qualified-provider evidence is provisional (§9.3/§9.4)`;
        signals.push({
          kind: "claim-evidence",
          priority: "high",
          dedupHint: `claim-evidence:${run.wallet}`,
          detail: "possible claim detected — pending resolution (§9.4 item 2; independent dedup key)",
        });
        signals.push({
          kind: "provider-disagreement",
          priority: "high",
          dedupHint: `provider-fault:secondary`,
          detail: "secondary provider fault this run (unavailable / freshness-suspect / identity) — no authoritative dual-provider outcome possible",
        });
        return result;
      }
      // Both qualified providers agree record-present (or the secondary
      // agrees implicitly by being authoritative-capable with record-present
      // validated) ⇒ authoritative `claimed` (D6-A-3.28 / D6-A-14.7).
      result.classification = "claimed";
      result.evidenceClass = "authoritative";
      result.reasonCode = null;
      result.reasonDetail = null;
      // F1: reconciliation value is irrelevant to `claimed` — but a missing
      // leaf under positive evidence is the §8.6 row-3 anomaly and gets its
      // own warning (never a downgrade).
      if (reconciliation !== null && reconciliation.leafPresent === false) {
        result.recordWithoutLeafAnomaly = true;
        signals.push({
          kind: "claim-evidence",
          priority: "warning",
          dedupHint: `record-without-leaf:${run.wallet}`,
          detail: "record-without-leaf anomaly: validated ClaimRecord while the artifact has no leaf for this wallet — possible stale artifact or pre-rotation claim (§8.6 row 3)",
        });
      }
      signals.push({
        kind: "critical-claim",
        priority: "critical",
        dedupHint: `critical-claim:${run.wallet}`,
        detail: "authoritative claimed classification from validated finalized ClaimRecord evidence (§8.2 row 1)",
      });
      return result;
    }

    // Positive evidence exists but the primary row is not authoritative-
    // capable (provisional read, identity, freshness, batch fallback, etc.)
    // or the positive evidence lives ONLY on the secondary (D6-A-14.2/14.4).
    const secondaryOnly = primaryPresent === undefined && secondaryPresent !== undefined;
    const secondaryAbsentRow = secondaryRows.find((r) => r.claimEvidence === "record-absent");
    result.classification = "unverified";
    result.evidenceClass = "provisional";
    if (secondaryOnly && primaryRows.some((r) => r.claimEvidence === "record-absent")) {
      result.disagreement = true;
      result.reasonCode = "rpc-provider-disagreement";
      result.disagreementDetail = `secondary validated record-present; primary validated record-absent — symmetric disagreement case (D6-A-14.2): positive evidence preserved in full, classification unverified`;
      signals.push({
        kind: "claim-evidence",
        priority: "high",
        dedupHint: `claim-evidence:${run.wallet}`,
        detail: "possible claim detected — pending resolution (§9.4 item 2; independent dedup key)",
      });
      signals.push({
        kind: "provider-disagreement",
        priority: "high",
        dedupHint: `disagreement:${run.wallet}`,
        detail: result.disagreementDetail,
      });
    } else {
      const offending = run.observations.find(
        (r) => r.claimEvidence === "record-present" && r.evidenceClass !== "authoritative",
      );
      result.reasonCode = offending?.reasonCode ?? "rpc-unavailable";
      result.reasonDetail = `validated positive evidence preserved (${offending?.role ?? "provider"} row is provisional: ${offending?.reasonDetail ?? "provisional read conditions"}) — provisional evidence can never satisfy an authoritative row (§9.1 F2)`;
      signals.push({
        kind: "claim-evidence",
        priority: "high",
        dedupHint: `claim-evidence:${run.wallet}`,
        detail: "possible claim detected — pending authoritative confirmation (provisional; §9.4 item 2)",
      });
      // A(d) — the provider-fault/disagreement alert is independent of the
      // claim-evidence alert (D6-A-14.5/14.6: freshness/identity fault side).
      signals.push({
        kind: "provider-disagreement",
        priority: "high",
        dedupHint: `provider-fault:${offending?.role ?? "provider"}`,
        detail: `provider fault this run (${offending?.role ?? "provider"}: ${offending?.reasonDetail ?? "provisional read conditions"}) — no authoritative dual-provider outcome possible`,
      });
    }
    return result;
  }

  // ── No positive evidence. Absence / unavailability path. ─────────────────
  const absentRows = run.observations.filter((r) => r.claimEvidence === "record-absent");
  const unavailableRows = run.observations.filter((r) => r.claimEvidence === "record-unavailable");
  const capableAbsent = absentRows.filter((r) => capableRows.includes(r));

  // §9.4: authoritative confirmed-unclaimed requires BOTH providers (when
  // two are configured) to return agreeing record-absent at finalized in the
  // same run, each validated on its own shared-batch context, freshness
  // eligible, identity verified (§9.1, §9.8, §10.7).
  //
  // §9.1 F2 / D6-OD-5 (decisive): the secondary requirement is NEVER
  // satisfied by a secondary observation being missing. Whether no secondary
  // is configured or the secondary contributed no record-absent row this
  // run, primary-only absence stays provisional forever — a missing
  // secondary can never produce `confirmed-unclaimed` or
  // `wallet-without-leaf`.
  const secondaryConfigured = secondaryRows.length > 0;
  const dualAuthoritativeAbsence =
    capableAbsent.some((r) => r.role === "primary") &&
    capableAbsent.some((r) => r.role === "secondary");

  if (absentRows.length > 0 && dualAuthoritativeAbsence) {
    // Registry-absent context: absence recorded but never unclaimed
    // (D6-A-3.16) — the composer degrades to unverified (registry-absent).
    const registryAbsent = absentRows.some(
      (r) => r.registry !== null && !r.registry.found && r.registry.status === "absent",
    );
    const registryFailed = absentRows.some((r) => r.registry !== null && r.registry.status !== "validated" && r.registry.status !== "absent");
    if (registryAbsent) {
      result.classification = "unverified";
      result.evidenceClass = "provisional";
      result.reasonCode = "registry-absent";
      result.reasonDetail = "ClaimRecord absent but PoolRegistry absent too — no settled distribution context; never a confirmed-unclaimed classification (D6-A-3.16)";
      return result;
    }
    if (registryFailed) {
      result.classification = "unverified";
      result.evidenceClass = "provisional";
      const offending = absentRows.find((r) => r.registry !== null && r.registry.status !== "validated" && r.registry.status !== "absent");
      result.reasonCode = offending?.registry?.status === "program-mismatch" ? "program-mismatch" : "registry-error";
      result.reasonDetail = offending?.registry?.errorDetail ?? "PoolRegistry could not be validated this run";
      return result;
    }

    // §8.2 authoritative absence rows require reconciliation `verified`.
    const reconciliationStatus = reconciliation === null ? "not-evaluated" : reconciliation.status;
    if (reconciliationStatus === "verified") {
      if (reconciliation !== null && reconciliation.leafPresent === false) {
        // §8.2 wallet-without-leaf: authoritative absence + verified
        // reconciliation + wallet not in the leaf set + approved inventory.
        result.classification = "wallet-without-leaf";
        result.evidenceClass = "authoritative";
        result.reasonCode = null;
        result.reasonDetail = null;
        return result;
      }
      // leafPresent true (or null — treated fail-closed below).
      if (reconciliation !== null && reconciliation.leafPresent === true) {
        result.classification = "confirmed-unclaimed";
        result.evidenceClass = "authoritative";
        result.reasonCode = null;
        result.reasonDetail = null;
        return result;
      }
      result.classification = "unverified";
      result.evidenceClass = "provisional";
      result.reasonCode = "no-leaf";
      result.reasonDetail = "authoritative record-absent with verified reconciliation but unknown leaf membership — fail closed (§8.5)";
      return result;
    }
    // §8.6 row 6: absence + degraded artifact ⇒ unverified (anti-inference).
    result.classification = "unverified";
    result.evidenceClass = "provisional";
    result.reasonCode = reconciliation?.reasonCode ?? "artifact-missing";
    result.reasonDetail =
      reconciliation?.reasonDetail ??
      "no reconciliation dimension was evaluated this run — absence can never be confirmed without verified reconciliation (§8.2)";
    return result;
  }

  // ── Explicit opposite-value disagreement on absence reads (D6-A-3.6): both
  // providers answered but not both authoritative-absent (one provisional).
  if (absentRows.length > 0) {
    const someCapable = capableAbsent.length > 0;
    result.classification = "unverified";
    result.evidenceClass = "provisional";
    result.reasonCode =
      run.aborted?.reasonCode ??
      (someCapable
        ? capableAbsent.length === 1 && secondaryConfigured
          ? // one authoritative-capable absence + the other provider unusable
            (unavailableRows[0]?.reasonCode ?? "rpc-unavailable")
          : UNVERIFIED_DEFAULT
        : (unavailableRows[0]?.reasonCode ?? absentRows[0]?.reasonCode ?? UNVERIFIED_DEFAULT));
    result.reasonDetail =
      !secondaryConfigured
        ? "record-absent evidence exists on the primary only and no secondary provider observation exists this run — single-provider absence is provisional and can never satisfy an authoritative no-claim row (§9.1 F2; D6-OD-5)"
        : unavailableRows.length > 0
          ? `absence evidence exists but is not authoritative: ${unavailableRows.length} provider row(s) unavailable/provisional this run (${unavailableRows.map((r) => r.reasonCode ?? "provisional").join(", ")}) — no authoritative dual-provider agreement (§9.1 F2)`
          : "absence evidence is provisional this run (freshness/identity/batch/qualification) — can never source an authoritative row (§9.1 F2)";
    return result;
  }

  // ── Everything else: record-unavailable / failed identity / aborted run.
  result.classification = "unverified";
  result.evidenceClass = "provisional";
  const propagated =
    run.aborted?.reasonCode ??
    unavailableRows.find((r) => r.reasonCode !== null)?.reasonCode ??
    UNVERIFIED_DEFAULT;
  result.reasonCode = propagated;
  result.reasonDetail =
    run.aborted?.detail ??
    unavailableRows.find((r) => r.reasonDetail !== null)?.reasonDetail ??
    "claim evidence unavailable this run — no conclusion of any kind (§8.1 record-unavailable)";
  return result;
}

/** The closed §8.5 vocabulary, exported for the alert/watchlist consumers. */
export const D6_CLASSIFICATION_VALUES: readonly D6Classification[] = [
  "claimed",
  "confirmed-unclaimed",
  "wallet-without-leaf",
  "unverified",
] as const;

export type { D6ClaimEvidenceValue };
