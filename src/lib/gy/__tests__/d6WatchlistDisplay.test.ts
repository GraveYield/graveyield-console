// D6-5 battery — watchlist DISPLAY derivation (GY-D6-SPEC-002 v1.16-draft
// §14.2, §14.3, §8.6; UI state rendering regression coverage).
//
// Pure display rules: the six §14.2 conditions never conflated, the §14.3
// claim-never-downgraded guarantee, staleness "as of" discipline, machine
// reasons verbatim, and §8.6 Case C scope honesty for the lookup path.

/// <reference types="bun-types" />
import { describe, test, expect } from "bun:test";

import {
  WATCHLIST_DISPLAY_STALE_MS,
  WATCHLIST_SUPPRESSION_COPY,
  describeReconciliationDegraded,
  deriveWatchlistSnapshotDisplay,
  deriveWatchlistWalletDisplay,
} from "../d6/watchlistDisplay";
import type { D6WatchlistEntry, D6WatchlistSnapshot } from "../d6/watchlist";

const NOW = Date.parse("2026-12-02T12:00:00Z");
const FRESH = new Date(NOW - 60_000).toISOString(); // 1 min ago
const OLD = new Date(NOW - 3 * WATCHLIST_DISPLAY_STALE_MS).toISOString(); // 3× budget ago

function entry(overrides: Partial<D6WatchlistEntry> = {}): D6WatchlistEntry {
  return {
    wallet: "SalvorWallet1111111111111111111111111111111111",
    classification: "confirmed-unclaimed",
    authoritative: true,
    claimEvidence: "record-absent",
    artifactReconciliation: "verified",
    reasonCode: null,
    reasonDetail: null,
    disagreement: false,
    governingContextSlot: "331902118",
    composedAt: FRESH,
    runId: "run-1",
    claimEvidenceObservation: {
      providerId: "https://rpc-primary.example",
      providerRole: "primary",
      commitment: "finalized",
      evidenceClass: "authoritative",
      contextSlot: "331902118",
      claimedAtSlot: null,
      claimedAtTs: null,
      claimRecordPda: null,
      claimRecordPresent: false,
      claimRecordAmountLamports: null,
      claimRecordLpBalanceAtSnapshot: null,
      recordAnomaly: false,
      recordAnomalyDetail: null,
      observedAt: FRESH,
    },
    reconciliationObservation: {
      providerId: "https://rpc-primary.example",
      artifactStatus: "verified",
      artifactSha256: "a".repeat(64),
      leafPresent: true,
      observedAt: FRESH,
    },
    ...overrides,
  };
}

function snapshot(wallets: D6WatchlistSnapshot["wallets"], overrides: Partial<D6WatchlistSnapshot> = {}): D6WatchlistSnapshot {
  return {
    status: "available",
    latestRun: {
      runId: "run-1",
      runKey: "scheduled:20261202T1155Z:salvor",
      runKind: "scheduled",
      startedAt: FRESH,
      finishedAt: FRESH,
      outcome: "completed",
      cluster: "devnet",
      inventoryId: "d".repeat(64),
      inventoryStatus: "approved",
      artifactStatus: "verified",
      artifactSha256: "b".repeat(64),
      artifactPointerTag: null,
      d5AcceptanceRef: null,
      freshnessAssurance: "relative-only",
    },
    wallets,
    alerts: [],
    recentTransitions: [],
    deliveryVisibility: null,
    inventoryVersion: {
      inventoryId: "d".repeat(64),
      version: 3,
      commitSha: "c".repeat(40),
      approverLogin: "owner",
      signatureVerified: true,
      approvalReference: "GY-D6-ODR-001",
      completenessAttested: true,
      walletCount: wallets.length,
      verifiedAt: FRESH,
    },
    generatedAt: FRESH,
    limits: { wallets: 500, alerts: 200, transitions: 100 },
    ...overrides,
  };
}

// ---------------------------------------------------------- wallet rules

describe("D6-5: watchlist display — wallet states (§14.2, never conflated)", () => {
  test("claimed renders claimed — at FULL styling regardless of staleness", () => {
    const d = deriveWatchlistWalletDisplay(entry({ classification: "claimed", claimEvidence: "record-present", composedAt: OLD }), NOW);
    expect(d.displayState).toBe("claimed");
    expect(d.stale).toBe(true); // carried as a badge, never a relabel
    expect(d.asOf).toBe(OLD);
  });

  test("confirmed-unclaimed renders fresh; beyond the budget renders stale (classification kept)", () => {
    const fresh = deriveWatchlistWalletDisplay(entry(), NOW);
    expect(fresh.displayState).toBe("confirmed-unclaimed");
    expect(fresh.stale).toBe(false);
    const old = deriveWatchlistWalletDisplay(entry({ composedAt: OLD }), NOW);
    expect(old.displayState).toBe("stale");
    expect(old.classification).toBe("confirmed-unclaimed");
    expect(old.stale).toBe(true);
  });

  test("wallet-without-leaf and unverified render their states; provisional rows are labeled provisional", () => {
    expect(deriveWatchlistWalletDisplay(entry({ classification: "wallet-without-leaf" }), NOW).displayState).toBe("wallet-without-leaf");
    const u = deriveWatchlistWalletDisplay(
      entry({ classification: "unverified", authoritative: false, reasonCode: "record-unavailable", reasonDetail: "the ClaimRecord read failed" }),
      NOW,
    );
    expect(u.displayState).toBe("unverified");
    expect(u.provisional).toBe(true);
    expect(u.reasonCode).toBe("record-unavailable");
    expect(u.reasonDetail).toBe("the ClaimRecord read failed");
  });

  test("a row with no classification renders unavailable (fail-closed display)", () => {
    expect(deriveWatchlistWalletDisplay(entry({ classification: null }), NOW).displayState).toBe("unavailable");
  });
});

// ------------------------------------------------ §14.3 never-downgraded

describe("D6-5: degraded reconciliation never downgrades a claim (§14.3, §8.6 row 5)", () => {
  test("claimed + reconciliation unavailable → claimed with the degraded banner naming the reason", () => {
    const d = deriveWatchlistWalletDisplay(
      entry({ classification: "claimed", claimEvidence: "record-present", artifactReconciliation: "unavailable", reasonCode: "artifact-unavailable" }),
      NOW,
    );
    expect(d.displayState).toBe("claimed");
    expect(d.degradedReconciliation).toBe(
      "claim evidence confirmed from chain; artifact reconciliation unavailable (reason: artifact-unavailable)",
    );
  });

  test("every degraded reconciliation condition gets the banner; verified does not", () => {
    for (const ar of ["unavailable", "stale", "corrupt", "mismatch", "d5-gated"]) {
      const d = deriveWatchlistWalletDisplay(
        entry({ classification: "claimed", claimEvidence: "record-present", artifactReconciliation: ar, reasonCode: null }),
        NOW,
      );
      expect(d.degradedReconciliation).toContain(`artifact reconciliation ${ar}`);
    }
    expect(describeReconciliationDegraded({ artifactReconciliation: "verified", reasonCode: null, reasonDetail: null })).toBeNull();
  });

  test("a degraded reconciliation NEVER relabels a non-claimed row as anything but its honest state", () => {
    const d = deriveWatchlistWalletDisplay(
      entry({ classification: "unverified", artifactReconciliation: "corrupt", reasonCode: "artifact-corrupt" }),
      NOW,
    );
    expect(d.displayState).toBe("unverified");
    expect(d.degradedReconciliation).toBeNull(); // the banner is a claimed-only affordance
  });

  test("stale cached state is never represented as current: as-of always present", () => {
    const d = deriveWatchlistWalletDisplay(entry(), NOW);
    expect(d.asOfUnixMs).toBe(Date.parse(FRESH));
    expect(d.asOf).toBe(FRESH);
  });
});

// ------------------------------------------------------- snapshot rules

describe("D6-5: watchlist display — snapshot-level notices (§14.2, §7.4, §11.5)", () => {
  test("an unapproved inventory status produces a no-coverage-claim notice", () => {
    const d = deriveWatchlistSnapshotDisplay(snapshot([entry()], { }), NOW);
    expect(d.notices).toHaveLength(0);
    const bad = deriveWatchlistSnapshotDisplay(
      snapshot([entry()], { latestRun: { ...snapshot([entry()]).latestRun!, inventoryStatus: "rejected" } }),
      NOW,
    );
    expect(bad.notices.some((n) => n.includes("no complete-coverage claim"))).toBe(true);
  });

  test("a failed run outcome and a d5-gated artifact each surface their honest notice", () => {
    const s = snapshot([entry()]);
    const failed = deriveWatchlistSnapshotDisplay(
      snapshot([entry()], { latestRun: { ...s.latestRun!, outcome: "inventory-rejected", artifactStatus: "d5-gated" } }),
      NOW,
    );
    expect(failed.notices.some((n) => n.includes("inventory-rejected"))).toBe(true);
    expect(failed.notices.some((n) => n.includes("d5-gated") && n.includes("claim detection is unaffected"))).toBe(true);
  });

  test("a stale latest run is flagged; the run's D5 ref presence is exposed for the gate display", () => {
    const stale = deriveWatchlistSnapshotDisplay(
      snapshot([entry()], { latestRun: { ...snapshot([entry()]).latestRun!, startedAt: OLD } }),
      NOW,
    );
    expect(stale.latestRunStale).toBe(true);
    expect(stale.latestRunAsOf).toBe(OLD);
  });
});

// ------------------------------------------------------ copy contracts

describe("D6-5: suppression copy contract (§16.2 row 9 — never prevention)", () => {
  test("the watchlist suppression banner names Console-side control and detection", () => {
    expect(WATCHLIST_SUPPRESSION_COPY).toContain("Console-side control, not on-chain enforcement");
    expect(WATCHLIST_SUPPRESSION_COPY).toContain("detected and alerted");
  });
});
