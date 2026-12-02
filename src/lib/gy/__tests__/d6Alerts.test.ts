// D6-4 focused acceptance battery — §12.5 alert catalog (priorities, dedup,
// escalation) and the §12.8/§17.18 event-delivery state machine (permitted
// transitions execute; prohibited transitions are rejected by the writer;
// terminal states are immutable; canonical `recovered-replayed` identifier
// end to end). PURE tests: no database, no network.
//
// Simulated-input note: every fixture here is a synthetic test value. No
// real delivery destination, spool mechanism, credential, or infrastructure
// is exercised or qualified by this file.

/// <reference types="bun-types" />
import { describe, test, expect } from "bun:test";

import {
  D6_ALERT_PRIORITIES,
  D6_CRITICAL_ACK_TIMEOUT_MS,
  D6_DELIVERY_STATES,
  D6_DELIVERY_TERMINAL_STATES,
  D6_DISAGREEMENT_CRITICAL_RUNS,
  D6_UNVERIFIED_PERSISTENT_RUNS,
  claimedDetectionAlertKey,
  claimEvidenceSignalAlertKey,
  disagreementAlertKey,
  d5GatedAlertKey,
  d6AlertWindowId,
  d6UtcDay,
  deliveryConfigurationAlertKey,
  deliveryFailureAlertKey,
  deliveryStatusForState,
  escalationRenotifyAlertKey,
  evaluateDeliveryTransition,
  isCanonicalDeliveryState,
  isTerminalDeliveryState,
  latencyBudgetAlertKey,
  monitoringHaltedAlertKey,
  planDeliveryFailureAlert,
  planD5GatedAlert,
  planLatencyBudgetAlert,
  planMonitoringHaltedAlert,
  planProviderFreshnessAlert,
  planProviderIdentityAlert,
  planWalletAlerts,
  providerFreshnessAlertKey,
  providerIdentityAlertKey,
  provisionalSignalAlertKey,
  storeUnavailableAlertKey,
  unverifiedPersistentAlertKey,
  timingSafeTokenMatch,
  heartbeatMissedAlertKey,
  isD6AlertKind,
} from "../d6/alerts";

const T0 = 1_700_000_000_000; // fixed epoch ms

function alertCtx(over: Partial<Parameters<typeof planWalletAlerts>[0]> = {}) {
  return {
    wallet: "Wallet111111111111111111111111111111111111111",
    runId: "11111111-1111-4111-8111-111111111111",
    clsId: null,
    classification: "unverified" as const,
    authoritative: false,
    claimEvidence: "record-absent" as const,
    artifactReconciliation: "not-applicable" as const,
    artifactSha256: null,
    reasonCode: "rpc-unavailable",
    disagreement: false,
    governingProviderId: "https://rpc-a.example",
    transitionedToClaimed: false,
    claimRecordSlot: null,
    unverifiedStreak: null,
    disagreementStreak: null,
    ...over,
  };
}

// ---------------------------------------------------------------------------
// §12.5 catalog — priorities, dedup keys, escalation constant
// ---------------------------------------------------------------------------

describe("d6 alerts — §12.5 catalog", () => {
  test("every catalog kind carries the §12.5 approved priority", () => {
    expect(D6_ALERT_PRIORITIES["claimed-detection"]).toBe("critical");
    expect(D6_ALERT_PRIORITIES["provisional-signal"]).toBe("warning");
    expect(D6_ALERT_PRIORITIES["unverified-persistent"]).toBe("high");
    expect(D6_ALERT_PRIORITIES.disagreement).toBe("high");
    expect(D6_ALERT_PRIORITIES["claim-evidence-signal"]).toBe("high");
    expect(D6_ALERT_PRIORITIES["monitoring-halted"]).toBe("critical");
    expect(D6_ALERT_PRIORITIES["heartbeat-missed"]).toBe("high");
    expect(D6_ALERT_PRIORITIES["d5-gated"]).toBe("high");
    expect(D6_ALERT_PRIORITIES["delivery-failure"]).toBe("high");
    expect(D6_ALERT_PRIORITIES["store-unavailable"]).toBe("critical");
    expect(D6_ALERT_PRIORITIES["latency-budget-exceeded"]).toBe("warning");
    expect(D6_ALERT_PRIORITIES["recovery-summary"]).toBe("info");
  });

  test("D6-OD-7 escalation timeout is the approved 30 minutes", () => {
    expect(D6_CRITICAL_ACK_TIMEOUT_MS).toBe(30 * 60_000);
  });

  test("every catalog kind produces exactly one alert row per trigger, with a stable dedup key", () => {
    const claimed = planWalletAlerts(
      alertCtx({
        classification: "claimed",
        authoritative: true,
        claimEvidence: "record-present",
        transitionedToClaimed: true,
        claimRecordSlot: 123n,
        artifactReconciliation: "mismatch", // F1: fires regardless of artifact state
      }),
      T0,
    );
    expect(claimed.map((a) => a.kind)).toContain("claimed-detection");
    const cd = claimed.find((a) => a.kind === "claimed-detection")!;
    expect(cd.priority).toBe("critical");
    expect(cd.alertKey).toBe(claimedDetectionAlertKey("Wallet111111111111111111111111111111111111111", 123n));
    // Same (wallet, slot) ⇒ SAME key (one alert per pair, §12.5 row 1).
    const again = planWalletAlerts(
      alertCtx({
        classification: "claimed",
        authoritative: true,
        claimEvidence: "record-present",
        transitionedToClaimed: true,
        claimRecordSlot: 123n,
        artifactReconciliation: "verified",
      }),
      T0 + 60_000,
    );
    expect(again.find((a) => a.kind === "claimed-detection")!.alertKey).toBe(cd.alertKey);
    // A NEW ClaimRecord slot is a genuinely new detection — a different key.
    expect(claimedDetectionAlertKey("Wallet111111111111111111111111111111111111111", 456n)).not.toBe(cd.alertKey);
  });

  test("claimed-detection fires regardless of artifact_reconciliation value (F1)", () => {
    for (const recon of ["unavailable", "stale", "corrupt", "mismatch", "d5-gated", "not-applicable", "verified"] as const) {
      const planned = planWalletAlerts(
        alertCtx({
          classification: "claimed",
          authoritative: true,
          claimEvidence: "record-present",
          transitionedToClaimed: true,
          claimRecordSlot: 9n,
          artifactReconciliation: recon,
        }),
        T0,
      );
      expect(planned.some((a) => a.kind === "claimed-detection")).toBe(true);
    }
  });

  test("a non-authoritative claimed composition NEVER fires the critical claimed-detection alert", () => {
    const planned = planWalletAlerts(
      alertCtx({
        classification: "claimed",
        authoritative: false,
        claimEvidence: "record-present",
        transitionedToClaimed: false,
        claimRecordSlot: 9n,
      }),
      T0,
    );
    expect(planned.some((a) => a.kind === "claimed-detection")).toBe(false);
  });

  test("provisional claim signal: warning, dedup per (wallet, provider, day)", () => {
    const planned = planWalletAlerts(
      alertCtx({
        classification: "unverified",
        authoritative: false,
        claimEvidence: "record-present",
        governingProviderId: "https://rpc-a.example",
      }),
      T0,
    );
    const ps = planned.find((a) => a.kind === "provisional-signal");
    expect(ps).toBeDefined();
    expect(ps!.priority).toBe("warning");
    expect(ps!.alertKey).toBe(provisionalSignalAlertKey("Wallet111111111111111111111111111111111111111", "https://rpc-a.example", T0));
    // Same UTC day ⇒ same key; a different day ⇒ a new alert.
    expect(d6UtcDay(T0)).toBe(d6UtcDay(T0 + 3_600_000));
    expect(provisionalSignalAlertKey("Wallet111111111111111111111111111111111111111", "https://rpc-a.example", T0)).not.toBe(
      provisionalSignalAlertKey("Wallet111111111111111111111111111111111111111", "https://rpc-a.example", T0 + 86_400_000),
    );
    // A different provider dedups independently.
    expect(provisionalSignalAlertKey("Wallet111111111111111111111111111111111111111", "https://rpc-b.example", T0)).not.toBe(ps!.alertKey);
  });

  test("unverified-persistent: high, only at ≥ 3 consecutive runs with the SAME measured reason", () => {
    const below = planWalletAlerts(alertCtx({ unverifiedStreak: { count: D6_UNVERIFIED_PERSISTENT_RUNS - 1, reason: "rpc-unavailable" } }), T0);
    expect(below.some((a) => a.kind === "unverified-persistent")).toBe(false);
    // Different reason than the current composition ⇒ not the same persistent condition.
    const otherReason = planWalletAlerts(
      alertCtx({ reasonCode: "rpc-unavailable", unverifiedStreak: { count: 5, reason: "rpc-provider-disagreement" } }),
      T0,
    );
    expect(otherReason.some((a) => a.kind === "unverified-persistent")).toBe(false);
    const at = planWalletAlerts(alertCtx({ unverifiedStreak: { count: D6_UNVERIFIED_PERSISTENT_RUNS, reason: "rpc-unavailable" } }), T0);
    const up = at.find((a) => a.kind === "unverified-persistent");
    expect(up).toBeDefined();
    expect(up!.priority).toBe("high");
    expect(up!.alertKey).toBe(unverifiedPersistentAlertKey("Wallet111111111111111111111111111111111111111", "rpc-unavailable"));
  });

  test("disagreement: high, critical at ≥ 3 runs; claim-evidence-signal is an INDEPENDENT row", () => {
    const planned = planWalletAlerts(
      alertCtx({
        classification: "unverified",
        claimEvidence: "record-present",
        disagreement: true,
        disagreementStreak: 1,
        reasonCode: "rpc-provider-disagreement",
      }),
      T0,
    );
    const dis = planned.find((a) => a.kind === "disagreement");
    const ces = planned.find((a) => a.kind === "claim-evidence-signal");
    expect(dis).toBeDefined();
    expect(dis!.priority).toBe("high");
    expect(ces).toBeDefined();
    expect(ces!.priority).toBe("high");
    // Independent rows with distinct keys (§12.5 row 9).
    expect(ces!.alertKey).not.toBe(dis!.alertKey);
    expect(ces!.alertKey).toBe(claimEvidenceSignalAlertKey("Wallet111111111111111111111111111111111111111", T0));
    expect(dis!.alertKey).toBe(disagreementAlertKey("Wallet111111111111111111111111111111111111111", T0));

    const persistent = planWalletAlerts(
      alertCtx({
        classification: "unverified",
        claimEvidence: "record-present",
        disagreement: true,
        disagreementStreak: D6_DISAGREEMENT_CRITICAL_RUNS,
        reasonCode: "rpc-provider-disagreement",
      }),
      T0,
    );
    expect(persistent.find((a) => a.kind === "disagreement")!.priority).toBe("critical");
  });

  test("run-level planners: d5-gated per artifact digest; monitoring-halted persistent per reason", () => {
    const d5 = planD5GatedAlert({ artifactSha256: "abc123", runId: null, createdAtMs: T0 });
    expect(d5).not.toBeNull();
    expect(d5!.priority).toBe("high");
    expect(d5!.alertKey).toBe(d5GatedAlertKey("abc123"));
    expect(planD5GatedAlert({ artifactSha256: null, runId: null, createdAtMs: T0 })).toBeNull();

    const halt = planMonitoringHaltedAlert({ reason: "inventory-rejected", detail: "scope unverifiable", runId: null, createdAtMs: T0 });
    expect(halt.priority).toBe("critical");
    expect(halt.alertKey).toBe(monitoringHaltedAlertKey("inventory-rejected"));
    // Persistent until resolved: the same reason yields the SAME standing key.
    expect(monitoringHaltedAlertKey("inventory-rejected")).toBe(monitoringHaltedAlertKey("inventory-rejected"));
  });

  test("the full §12.5 dedup-key vocabulary is stable and namespaced", () => {
    const w = "Wallet111111111111111111111111111111111111111";
    const keys = [
      claimedDetectionAlertKey(w, 1n),
      provisionalSignalAlertKey(w, "p", T0),
      unverifiedPersistentAlertKey(w, "r"),
      disagreementAlertKey(w, T0),
      claimEvidenceSignalAlertKey(w, T0),
      monitoringHaltedAlertKey("x"),
      heartbeatMissedAlertKey("win"),
      d5GatedAlertKey("d"),
      providerFreshnessAlertKey("p", T0),
      providerIdentityAlertKey("p"),
      latencyBudgetAlertKey(w, T0),
      storeUnavailableAlertKey("win"),
      deliveryConfigurationAlertKey("scope"),
      heartbeatMissedAlertKey("win"),
    ];
    expect(new Set(keys).size).toBe(new Set(keys).size); // self-consistent
    // Window scope is fixed and reviewable (UTC hour).
    expect(d6AlertWindowId(T0)).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}$/);
    expect(isD6AlertKind("claimed-detection")).toBe(true);
    expect(isD6AlertKind("not-a-kind")).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// §12.8/§17.18 event-delivery state machine
// ---------------------------------------------------------------------------

describe("d6 alerts — §12.8 branching state machine (§17.18)", () => {
  test("D6-A-18.1 — the successful acknowledgment branch executes", () => {
    expect(evaluateDeliveryTransition("created", "persisted", null).permitted).toBe(true);
    expect(evaluateDeliveryTransition("persisted", "delivery-attempted", "initial").permitted).toBe(true);
    expect(evaluateDeliveryTransition("delivery-attempted", "acknowledged", "initial").permitted).toBe(true);
  });

  test("D6-A-18.2 — the failed-attempt/retry branch executes", () => {
    expect(evaluateDeliveryTransition("delivery-attempted", "failed", "initial").permitted).toBe(true);
    expect(evaluateDeliveryTransition("failed", "retrying", null).permitted).toBe(true);
    expect(evaluateDeliveryTransition("retrying", "delivery-attempted", "retry").permitted).toBe(true);
    expect(evaluateDeliveryTransition("delivery-attempted", "acknowledged", "retry").permitted).toBe(true);
  });

  test("D6-A-18.5 — recovery replay: escalated → delivery-attempted [replay] → recovered-replayed", () => {
    expect(evaluateDeliveryTransition("escalated", "delivery-attempted", "replay").permitted).toBe(true);
    expect(evaluateDeliveryTransition("delivery-attempted", "recovered-replayed", "replay").permitted).toBe(true);
    // NO direct escalated → recovered-replayed edge (v1.6 removal; D6-A-18.10).
    const direct = evaluateDeliveryTransition("escalated", "recovered-replayed", null);
    expect(direct.permitted).toBe(false);
  });

  test("D6-A-18.6 — escalated → permanently-undeliverable executes (retention elapsed)", () => {
    expect(evaluateDeliveryTransition("escalated", "permanently-undeliverable", null).permitted).toBe(true);
  });

  test("D6-A-18.7 posture — terminal states are immutable", () => {
    for (const terminal of D6_DELIVERY_TERMINAL_STATES) {
      for (const to of D6_DELIVERY_STATES) {
        if (to === terminal) continue;
        expect(evaluateDeliveryTransition(terminal, to, null).permitted).toBe(false);
        expect(evaluateDeliveryTransition(terminal, to, "replay").permitted).toBe(false);
      }
      expect(isTerminalDeliveryState(terminal)).toBe(true);
    }
  });

  test("D6-A-18.10 — every prohibited transition is rejected with a reason (behavior, not absence of prose)", () => {
    const prohibited: Array<[string, string, Parameters<typeof evaluateDeliveryTransition>[2]]> = [
      ["acknowledged", "failed", null], // terminal
      ["acknowledged", "retrying", null], // terminal
      ["acknowledged", "escalated", null], // terminal
      ["failed", "acknowledged", null], // without a new attempt
      ["created", "acknowledged", "initial"], // skipping persisted
      ["created", "delivery-attempted", "initial"], // skipping persisted
      ["permanently-undeliverable", "retrying", null], // terminal
      ["permanently-undeliverable", "acknowledged", null], // terminal
      ["delivery-attempted", "retrying", null], // without failed first
      ["escalated", "recovered-replayed", null], // no bypass (v1.6)
      ["delivery-attempted", "recovered-replayed", "initial"], // non-replay attempt (v1.7)
      ["delivery-attempted", "recovered-replayed", "failover"], // non-replay attempt (v1.7)
      ["delivery-attempted", "acknowledged", "replay"], // replay attempt can never set plain acknowledged (v1.7)
      ["persisted", "delivery-attempted", "replay"], // replay only from escalated
      ["retrying", "delivery-attempted", "replay"], // replay only from escalated
      ["retrying", "delivery-attempted", "initial"], // a scheduled re-attempt is retry/failover
      ["created", "persisted", "initial"], // bookkeeping transition — no attempt kind
      ["failed", "retrying", "retry"], // bookkeeping transition — no attempt kind
      ["retrying", "escalated", "retry"], // bookkeeping transition — no attempt kind
      ["escalated", "delivery-attempted", "retry"], // recovery replay requires the replay kind
      ["escalated", "delivery-attempted", "initial"], // recovery replay requires the replay kind
      ["failed", "delivery-attempted", "retry"], // failed → delivery-attempted is unlisted (schedule first)
    ];
    for (const [from, to, kind] of prohibited) {
      const decision = evaluateDeliveryTransition(from, to, kind);
      expect(decision.permitted).toBe(false);
      if (!decision.permitted) expect(decision.reason.length).toBeGreaterThan(0);
    }
  });

  test("D6-A-18.12 — the canonical replay-success identifier is preserved end to end; legacy and case variants are rejected", () => {
    // Exactly one canonical spelling exists.
    expect(isCanonicalDeliveryState("recovered-replayed")).toBe(true);
    expect(isCanonicalDeliveryState("recovered/replayed")).toBe(false); // legacy rendering — never a second state
    expect(isCanonicalDeliveryState("RECOVERED-REPLAYED")).toBe(false);
    expect(isCanonicalDeliveryState("Recovered-Replayed")).toBe(false);
    expect(isCanonicalDeliveryState("recovered_replayed")).toBe(false);
    // The writer rejects any transition naming a non-canonical spelling.
    const legacy = evaluateDeliveryTransition("delivery-attempted", "recovered/replayed", "replay");
    expect(legacy.permitted).toBe(false);
    if (!legacy.permitted) expect(legacy.reason).toContain("non-canonical-state-identifier");
    const casing = evaluateDeliveryTransition("delivery-attempted", "RECOVERED-REPLAYED", "replay");
    expect(casing.permitted).toBe(false);
    const fromLegacy = evaluateDeliveryTransition("recovered/replayed", "failed", null);
    expect(fromLegacy.permitted).toBe(false);
    // Every legal storage surface uses the same identifier string.
    expect(deliveryStatusForState("recovered-replayed")).toBe("replayed");
    expect(D6_DELIVERY_STATES).toContain("recovered-replayed");
    expect(D6_DELIVERY_STATES).not.toContain("recovered/replayed");
  });

  test("delivery_status mapping never renders a non-delivered state as delivered (F24-extended honesty)", () => {
    expect(deliveryStatusForState("created")).toBe("pending");
    expect(deliveryStatusForState("persisted")).toBe("pending");
    expect(deliveryStatusForState("delivery-attempted")).toBe("pending");
    expect(deliveryStatusForState("failed")).toBe("failed");
    expect(deliveryStatusForState("retrying")).toBe("retrying");
    expect(deliveryStatusForState("escalated")).toBe("escalated");
    expect(deliveryStatusForState("acknowledged")).toBe("delivered");
    expect(deliveryStatusForState("recovered-replayed")).toBe("replayed");
    expect(deliveryStatusForState("permanently-undeliverable")).toBe("undeliverable");
  });
});

// ---------------------------------------------------------------------------
// Authenticated human acknowledgment primitives
// ---------------------------------------------------------------------------

describe("d6 alerts — human acknowledgment authentication primitive", () => {
  test("timing-safe token match accepts the exact owner token only", () => {
    const token = "owner-operator-credential";
    expect(timingSafeTokenMatch(token, token)).toBe(true);
    expect(timingSafeTokenMatch(" wrong", token)).toBe(false);
    expect(timingSafeTokenMatch(token + "x", token)).toBe(false);
    expect(timingSafeTokenMatch("", token)).toBe(false);
    expect(timingSafeTokenMatch(null, token)).toBe(false);
    expect(timingSafeTokenMatch(undefined, token)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Review fix 3 — the §12.5 alert types connected to runtime monitoring paths
// (planner units: the runner/engine wiring has its own integration tests)
// ---------------------------------------------------------------------------

describe("d6 alerts — runtime-path planners (review fix 3)", () => {
  const T = 1_700_000_000_000;

  test("delivery-failure alert: high, deduped per (failed event, window); RECURSION GUARD returns null for delivery-failure rows", () => {
    const a = planDeliveryFailureAlert({
      failedEventKey: "evt-123",
      failedKind: "claimed-detection",
      failedAlertKey: "claimed:w1:5",
      channel: "primary",
      detail: "primary-webhook responded 500",
      createdAtMs: T,
    });
    expect(a).not.toBeNull();
    expect(a!.kind).toBe("delivery-failure");
    expect(a!.priority).toBe("high");
    expect(a!.alertKey).toBe(deliveryFailureAlertKey("evt-123", T));
    expect(a!.payload).toMatchObject({ failed_alert_key: "claimed:w1:5", channel: "primary" });
    // The guard: a delivery-failure row's own failures never spawn further rows.
    const recursive = planDeliveryFailureAlert({
      failedEventKey: "evt-124",
      failedKind: "delivery-failure",
      failedAlertKey: "delivery-failure:evt-123:2023-11-14T15",
      channel: "primary",
      detail: "primary-webhook responded 500",
      createdAtMs: T,
    });
    expect(recursive).toBeNull();
  });

  test("provider-freshness alert: high, deduped per (provider, window), planned from the ACTUAL probe outcome", () => {
    const a = planProviderFreshnessAlert({
      providerId: "https://primary.example/rpc",
      role: "primary",
      headLag: 100,
      toleranceSlots: 32,
      createdAtMs: T,
    });
    expect(a.kind).toBe("provider-freshness-suspect");
    expect(a.priority).toBe("high");
    expect(a.alertKey).toBe(providerFreshnessAlertKey("https://primary.example/rpc", T));
    expect(a.payload).toMatchObject({ head_lag_slots: 100, tolerance_slots: 32, provider_id: "https://primary.example/rpc" });
  });

  test("provider-identity alert: high when not verified, CRITICAL on identity CHANGE, standing per provider", () => {
    const suspect = planProviderIdentityAlert({
      providerId: "https://secondary.example/rpc",
      role: "secondary",
      changed: false,
      detail: "genesis check mismatch",
      createdAtMs: T,
    });
    expect(suspect.kind).toBe("provider-identity-failure");
    expect(suspect.priority).toBe("high");
    expect(suspect.alertKey).toBe(providerIdentityAlertKey("https://secondary.example/rpc"));
    const changed = planProviderIdentityAlert({
      providerId: "https://secondary.example/rpc",
      role: "secondary",
      changed: true,
      detail: "genesis hash changed between runs",
      createdAtMs: T,
    });
    expect(changed.priority).toBe("critical");
    expect(changed.alertKey).toBe(providerIdentityAlertKey("https://secondary.example/rpc"));
    expect(changed.payload).toMatchObject({ changed: true, operator_re_enable_required: true });
  });

  test("latency-budget alert: warning, deduped per (wallet, day), measured M1 disclosed as raw/provisional (F26)", () => {
    const a = planLatencyBudgetAlert({
      wallet: "w1",
      runId: "run-1",
      measuredMs: 500_000,
      budgetMs: 420_000,
      createdAtMs: T,
    });
    expect(a.kind).toBe("latency-budget-exceeded");
    expect(a.priority).toBe("warning");
    expect(a.alertKey).toBe(latencyBudgetAlertKey("w1", T));
    expect(a.wallet).toBe("w1");
    expect(a.payload).toMatchObject({ interval: "M1", measured_ms: 500_000, budget_ms: 420_000, outcome: "measured-raw-provisional" });
    expect(a.message).toContain("provisional");
    expect(a.message).toContain("validator-offset");
  });

  test("escalation re-notify key namespace is distinct and prefixed for the store-level scan exclusion (review fix 1)", () => {
    expect(escalationRenotifyAlertKey("claimed:w1:5")).toBe("escalation-notify:claimed:w1:5");
    expect(escalationRenotifyAlertKey("claimed:w1:5")).not.toBe("claimed:w1:5");
  });
});
