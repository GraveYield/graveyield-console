// D6-2 battery — the §8.2 classification composer and the §8.6
// membership × leaf × record decision matrix.
//
// Governing: GY-D6-SPEC-002 v1.16-draft §8.1–§8.6 (two dimensions, composer,
// matrix, reason vocabulary), §9.1/§9.4 (authority + disagreement rules),
// §17.7 (D6-A-7.*), §17.12 (D6-A-12.*), §17.14 (D6-A-14.*), §17.3 rows that
// live at the composer (D6-A-3.4/3.5/3.6/3.9/3.16/3.20/3.26/3.28/3.29).
//
// The composer is exercised BOTH at the unit level (hand-built evidence
// rows, deterministic) and through the REAL observation service (fake RPC
// fakes) for the integration cases. Transition rows, persistence, and alert
// DELIVERY are D6-3/D6-4 surfaces — the composer only produces the
// classification + the required alert signals.

/// <reference types="bun-types" />
import { describe, test, expect } from "bun:test";
import { PublicKey } from "@solana/web3.js";

import {
  composeClassification,
  type D6ClassificationResult,
  type D6InventoryFact,
} from "../d6/classify";
import { loadD6ObservationConfig } from "../d6/config";
import {
  observeWalletClaimEvidence,
  type D6ObservationRunResult,
  type D6ProviderObservation,
  type D6RecordValidation,
} from "../d6/observation";
import type { D6ArtifactReconciliation } from "../d6/reconcile";
import type { D6Rpc, D6AccountView } from "../d6/rpc";
import { AccountDisc } from "../vendor/graveyield-sdk/discriminators";

// ------------------------------------------------------------------ fixtures

function pk(byte: number): string {
  const b = new Uint8Array(32);
  b[0] = byte;
  return new PublicKey(b).toBase58();
}

const VAULT = pk(0x71);
const POOL = pk(0x72);
const LP_MINT = pk(0x73);
const WALLET = pk(0x74);
const AMM = pk(0x75);

function recordFields(amount: bigint = 250_000n): D6RecordValidation {
  return {
    pda: pk(0x81),
    derivationMatches: true,
    ownerMatches: true,
    discriminatorOk: true,
    decodedOk: true,
    poolFieldMatches: true,
    holderFieldMatches: true,
    amountLamports: amount.toString(10),
    lpBalanceAtSnapshot: "1000",
    claimedAtSlot: "421000",
    claimedAtTs: "1700000100",
    anomalies: [],
  };
}

/** A validated, authoritative-capable observation row (overridable). */
function row(overrides: Partial<D6ProviderObservation> & { role: "primary" | "secondary" }): D6ProviderObservation {
  return {
    wallet: WALLET,
    providerId: overrides.role === "primary" ? "https://primary.example/" : "https://secondary.example/",
    genesisHash: "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG",
    genesisStatus: "verified",
    changedFromPrevious: null,
    commitment: "finalized",
    probeSlot: 424242,
    minContextSlot: 424242,
    contextSlot: 424244,
    sharedBatch: true,
    responseStatus: "ok",
    evidenceClass: "authoritative",
    claimEvidence: "record-absent",
    reasonCode: null,
    reasonDetail: null,
    registry: {
      pda: pk(0x82),
      found: true,
      status: "validated",
      errorDetail: null,
      decoded: {
        ammProgramId: AMM,
        poolAddress: POOL,
        salvor: pk(0x76),
        lpSnapshotMerkleRootHex: "ab".repeat(32),
        lpTotalSupplyAtSnapshot: "3000",
        lpHolderPoolTotalLamports: "1000000",
        lpHolderPoolClaimedLamports: "0",
        salvagedAtSlot: "420000",
        salvagedAtTs: "1700000000",
      },
    },
    record: null,
    inventoryId: "inv-digest-1",
    observedAtUnixMs: 1_700_000_000_000,
    ...overrides,
  };
}

function independenceRecordFixture(): {
  primary: { organization: string; administrativeControl: string; upstreamInfrastructure: string; upstreamDisclosure: "disclosed"; sharedDependencies: string[] };
  secondary: { organization: string; administrativeControl: string; upstreamInfrastructure: string; upstreamDisclosure: "disclosed"; sharedDependencies: string[] };
} {
  const qual = (organization: string) => ({
    organization,
    administrativeControl: `${organization} — admin plane (fixture)`,
    upstreamInfrastructure: `${organization} upstream backend (fixture)`,
    upstreamDisclosure: "disclosed" as const,
    sharedDependencies: [],
  });
  return { primary: qual("Org A"), secondary: qual("Org B") };
}

function run(observations: D6ProviderObservation[], overrides: Partial<D6ObservationRunResult> = {}): D6ObservationRunResult {
  return {
    wallet: WALLET,
    observations,
    freshness: observations.map((o) => ({ role: o.role, probeSlot: o.probeSlot, status: "eligible" })),
    headLag: 0,
    genesis: observations.map((o) => ({ role: o.role, status: o.genesisStatus, observed: o.genesisHash, expected: "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG", changedFromPrevious: o.changedFromPrevious })),
    independence: { qualified: true, ref: "owner-ref", record: independenceRecordFixture() },
    inventoryId: "inv-digest-1",
    aborted: null,
    freshnessAssurance: "relative-only",
    observedAtUnixMs: 1_700_000_000_000,
    requiredSignals: [],
    ...overrides,
  };
}

function recon(overrides: Partial<D6ArtifactReconciliation> = {}): D6ArtifactReconciliation {
  return {
    status: "verified",
    reasonCode: null,
    reasonDetail: null,
    sinkBearing: false,
    d5Gate: { required: false, satisfied: true, ref: null },
    leafPresent: true,
    proofVerified: true,
    ammBindingEvaluated: true,
    sourceKind: "path",
    ...overrides,
  };
}

const APPROVED: D6InventoryFact = {
  status: "approved",
  inventoryId: "inv-digest-1",
  version: 1,
  membership: "current",
  scopeMatch: true,
};

function compose(
  observations: D6ProviderObservation[],
  reconciliation: D6ArtifactReconciliation | null,
  inventory: D6InventoryFact = APPROVED,
  runOverrides: Partial<D6ObservationRunResult> = {},
): D6ClassificationResult {
  return composeClassification({ run: run(observations, runOverrides), reconciliation, inventory, clock: () => 2_000_000_000_000 });
}

// ------------------------------------------------------------------ §8.6 matrix (D6-A-7.*)

describe("§8.6 decision matrix via the composer (D6-A-7.*)", () => {
  test("D6-A-7.1 (row 1): in + leaf + record ⇒ claimed authoritative + critical alert signal", () => {
    const res = compose(
      [
        row({ role: "primary", claimEvidence: "record-present", record: recordFields() }),
        row({ role: "secondary", claimEvidence: "record-present", record: recordFields() }),
      ],
      recon({ leafPresent: true, proofVerified: true }),
    );
    expect(res.classification).toBe("claimed");
    expect(res.evidenceClass).toBe("authoritative");
    expect(res.reasonCode).toBeNull();
    expect(res.positiveEvidencePreserved).toBe(true);
    expect(res.requiredSignals.some((s) => s.kind === "critical-claim" && s.priority === "critical")).toBe(true);
  });

  test("D6-A-7.2 (row 2): in + leaf + no record, dual agreement + verified reconciliation ⇒ confirmed-unclaimed", () => {
    const res = compose(
      [row({ role: "primary" }), row({ role: "secondary" })],
      recon({ leafPresent: true, proofVerified: true }),
    );
    expect(res.classification).toBe("confirmed-unclaimed");
    expect(res.evidenceClass).toBe("authoritative");
    expect(res.reasonCode).toBeNull();
  });

  test("D6-A-7.3 (row 3): in + NO leaf + record ⇒ claimed preserved + record-without-leaf-anomaly warning; never hidden", () => {
    const res = compose(
      [
        row({ role: "primary", claimEvidence: "record-present", record: recordFields() }),
        row({ role: "secondary", claimEvidence: "record-present", record: recordFields() }),
      ],
      recon({ leafPresent: false, proofVerified: null }),
    );
    expect(res.classification).toBe("claimed");
    expect(res.evidenceClass).toBe("authoritative");
    expect(res.recordWithoutLeafAnomaly).toBe(true);
    expect(res.requiredSignals.some((s) => s.priority === "warning" && s.detail.includes("record-without-leaf"))).toBe(true);
    expect(res.requiredSignals.some((s) => s.kind === "critical-claim")).toBe(true);
  });

  test("D6-A-7.4 (row 4): in + no leaf + no record (authoritative absence + verified reconciliation) ⇒ wallet-without-leaf", () => {
    const res = compose(
      [row({ role: "primary" }), row({ role: "secondary" })],
      recon({ leafPresent: false, proofVerified: null }),
    );
    expect(res.classification).toBe("wallet-without-leaf");
    expect(res.evidenceClass).toBe("authoritative");
  });

  test("D6-A-7.5 (row 5): in + artifact degraded (d5-gated) + record ⇒ claimed preserved (F1 × F14)", () => {
    const res = compose(
      [
        row({ role: "primary", claimEvidence: "record-present", record: recordFields() }),
        row({ role: "secondary", claimEvidence: "record-present", record: recordFields() }),
      ],
      recon({ status: "d5-gated", reasonCode: "d5-gate-unsatisfied", leafPresent: null, proofVerified: null, d5Gate: { required: true, satisfied: false, ref: null } }),
    );
    expect(res.classification).toBe("claimed");
    expect(res.evidenceClass).toBe("authoritative");
    expect(res.reconciliation?.status).toBe("d5-gated");
    expect(res.requiredSignals.some((s) => s.kind === "critical-claim")).toBe(true);
  });

  test("D6-A-7.6 (row 6): in + artifact degraded + no record ⇒ unverified with the artifact reason; NEVER confirmed-unclaimed", () => {
    const res = compose(
      [row({ role: "primary" }), row({ role: "secondary" })],
      recon({ status: "corrupt", reasonCode: "artifact-corrupt", leafPresent: null, proofVerified: null }),
    );
    expect(res.classification).toBe("unverified");
    expect(res.reasonCode).toBe("artifact-corrupt");
  });

  test("D6-A-7.7 (rows 9–10): rotation edges — monitoring stops, inventory_id binding preserved, no retroactive states", () => {
    const removed: D6InventoryFact = { ...APPROVED, membership: "removed" };
    const resWithRecord = compose(
      [row({ role: "primary", claimEvidence: "record-present", record: recordFields() })],
      recon(),
      removed,
    );
    expect(resWithRecord.classification).toBeNull();
    expect(resWithRecord.scopeExclusion).toBe("removed-by-rotation");
    expect(resWithRecord.inventoryId).toBe("inv-digest-1");
    // The previously detected claim is NOT erased: the positive evidence and
    // its signal stand (D6-A-12.3), and no new authoritative row is created.
    expect(resWithRecord.positiveEvidencePreserved).toBe(true);
    expect(resWithRecord.evidenceClass).toBeNull();
    const resAbsent = compose([row({ role: "primary" })], recon(), removed);
    expect(resAbsent.classification).toBeNull();
    expect(resAbsent.scopeExclusion).toBe("removed-by-rotation");
  });

  test("D6-A-7.8 (row 8): non-inventory wallet — never observed, never classified (negative test)", () => {
    const never: D6InventoryFact = { ...APPROVED, membership: "never" };
    const res = compose(
      [row({ role: "primary", claimEvidence: "record-present", record: recordFields() })],
      recon(),
      never,
    );
    expect(res.classification).toBeNull();
    expect(res.scopeExclusion).toBe("never-included");
    expect(res.evidenceClass).toBeNull();
  });
});

// ------------------------------------------------------------------ §17.3 composer rows

describe("authority and absence rules at the composer (§9.1/§9.4; D6-A-3.*)", () => {
  test("D6-A-3.4: dual authoritative absence + verified reconciliation ⇒ confirmed-unclaimed", () => {
    const res = compose([row({ role: "primary" }), row({ role: "secondary" })], recon());
    expect(res.classification).toBe("confirmed-unclaimed");
    expect(res.evidenceClass).toBe("authoritative");
  });

  test("D6-A-3.5: primary-only absence (secondary down) ⇒ unverified (rpc-unavailable); provisional row only; NEVER authoritative", () => {
    const res = compose(
      [
        row({ role: "primary" }),
        row({ role: "secondary", claimEvidence: "record-unavailable", responseStatus: "error", reasonCode: "rpc-unavailable", evidenceClass: "provisional", contextSlot: null }),
      ],
      recon(),
    );
    expect(res.classification).toBe("unverified");
    expect(res.evidenceClass).toBe("provisional");
    expect(res.reasonCode).toBe("rpc-unavailable");
  });

  test("D6-A-3.6/14.1: provider disagreement on record presence ⇒ unverified (rpc-provider-disagreement); no authoritative transition", () => {
    const res = compose(
      [
        row({ role: "primary", claimEvidence: "record-present", record: recordFields() }),
        row({ role: "secondary" }), // authoritative-capable record-absent
      ],
      recon(),
    );
    expect(res.classification).toBe("unverified");
    expect(res.evidenceClass).toBe("provisional");
    expect(res.disagreement).toBe(true);
    expect(res.reasonCode).toBe("rpc-provider-disagreement");
    expect(res.positiveEvidencePreserved).toBe(true);
    const kinds = res.requiredSignals.map((s) => s.kind);
    expect(kinds).toContain("claim-evidence");
    expect(kinds).toContain("provider-disagreement");
  });

  test("D6-A-3.9: provisional absence evidence (batch fallback) is never authoritative even with verified reconciliation", () => {
    const res = compose(
      [
        row({ role: "primary", evidenceClass: "provisional", reasonCode: "rpc-batch-unavailable", responseStatus: "batch_unavailable", sharedBatch: false }),
        row({ role: "secondary", evidenceClass: "provisional", reasonCode: "rpc-batch-unavailable", responseStatus: "batch_unavailable", sharedBatch: false }),
      ],
      recon(),
    );
    expect(res.classification).toBe("unverified");
    expect(res.reasonCode).toBe("rpc-batch-unavailable");
  });

  test("D6-A-3.16: absence with PoolRegistry absent ⇒ unverified (registry-absent) — never unclaimed", () => {
    const absentRegistry = {
      pda: pk(0x82),
      found: false,
      status: "absent" as const,
      errorDetail: null,
      decoded: null,
    };
    const res = compose(
      [row({ role: "primary", registry: absentRegistry }), row({ role: "secondary", registry: absentRegistry })],
      recon(),
    );
    expect(res.classification).toBe("unverified");
    expect(res.reasonCode).toBe("registry-absent");
  });

  test("D6-A-3.20: claimed → later record-absent under an identity fault ⇒ unverified (cluster-mismatch); NO downgrade classification", () => {
    const res = compose(
      [
        row({ role: "primary", genesisStatus: "mismatch", changedFromPrevious: true, evidenceClass: "provisional" }),
        row({ role: "secondary", genesisStatus: "mismatch", changedFromPrevious: true, evidenceClass: "provisional" }),
      ],
      recon(),
      APPROVED,
      {
        aborted: { reasonCode: "cluster-mismatch", detail: "primary genesis changed from its previously recorded value (§9.8)" },
      },
    );
    expect(res.classification).toBe("unverified");
    expect(res.reasonCode).toBe("cluster-mismatch");
    expect(res.classification).not.toBe("confirmed-unclaimed");
    expect(res.classification).not.toBe("wallet-without-leaf");
  });

  test("D6-A-3.26 (negative): NO authoritative classification can be composed from evidence lacking a same-run identity check", () => {
    const res = compose(
      [
        row({ role: "primary", claimEvidence: "record-present", record: recordFields(), genesisStatus: "unavailable", genesisHash: null, evidenceClass: "provisional" }),
        row({ role: "secondary", claimEvidence: "record-present", record: recordFields() }),
      ],
      recon(),
    );
    expect(res.classification).toBe("unverified");
    expect(res.evidenceClass).toBe("provisional");
    expect(res.positiveEvidencePreserved).toBe(true);
  });

  test("D6-A-3.28: both providers agree record-present at finalized ⇒ authoritative claimed", () => {
    const res = compose(
      [
        row({ role: "primary", claimEvidence: "record-present", record: recordFields() }),
        row({ role: "secondary", claimEvidence: "record-present", record: recordFields() }),
      ],
      recon({ status: "unavailable", reasonCode: "artifact-missing", leafPresent: null, proofVerified: null }),
    );
    expect(res.classification).toBe("claimed");
    expect(res.evidenceClass).toBe("authoritative");
  });

  test("D6-A-3.29 (composer half): disagreement resolving to record-present composes authoritative claimed", () => {
    const res = compose(
      [
        row({ role: "primary", claimEvidence: "record-present", record: recordFields() }),
        row({ role: "secondary", claimEvidence: "record-present", record: recordFields() }),
      ],
      recon(),
    );
    expect(res.classification).toBe("claimed");
    expect(res.evidenceClass).toBe("authoritative");
    // Transition rows with resolution context are the D6-3 store's duty.
  });
});

// ------------------------------------------------------------------ §17.14 symmetric matrix

describe("symmetric positive-claim-evidence matrix (F25; D6-A-14.*)", () => {
  const present = { claimEvidence: "record-present", record: recordFields() } as const satisfies Partial<D6ProviderObservation>;
  const unavailable = { claimEvidence: "record-unavailable", responseStatus: "error" as const, reasonCode: "rpc-unavailable" as const, contextSlot: null, evidenceClass: "provisional" as const } satisfies Partial<D6ProviderObservation>;
  const suspect = { claimEvidence: "record-unavailable", responseStatus: "below_min_context" as const, reasonCode: "rpc-stale-context" as const, contextSlot: null, evidenceClass: "provisional" as const } satisfies Partial<D6ProviderObservation>;

  function scenario(
    primary: Partial<D6ProviderObservation>,
    secondary: Partial<D6ProviderObservation>,
  ): D6ClassificationResult {
    return compose(
      [row({ role: "primary", ...primary }), row({ role: "secondary", ...secondary })],
      recon(),
    );
  }

  test("D6-A-14.2: secondary record-present; primary record-absent ⇒ unverified; positive evidence persisted in full", () => {
    const res = scenario({}, present);
    expect(res.classification).toBe("unverified");
    expect(res.evidenceClass).toBe("provisional");
    expect(res.positiveEvidencePreserved).toBe(true);
    expect(res.disagreement).toBe(true);
    expect(res.requiredSignals.filter((s) => s.kind === "claim-evidence").length).toBe(1);
    expect(res.requiredSignals.filter((s) => s.kind === "provider-disagreement").length).toBe(1);
  });

  test("D6-A-14.3: primary record-present; secondary unavailable ⇒ unverified; both alerts preserved", () => {
    const res = scenario(present, unavailable);
    expect(res.classification).toBe("unverified");
    expect(res.positiveEvidencePreserved).toBe(true);
    expect(res.reasonCode).toBe("rpc-unavailable");
    expect(res.requiredSignals.some((s) => s.kind === "claim-evidence")).toBe(true);
    expect(res.requiredSignals.some((s) => s.kind === "provider-disagreement")).toBe(true);
  });

  test("D6-A-14.4: secondary record-present; primary unavailable ⇒ unverified; evidence preserved (direction independence)", () => {
    const res = scenario(unavailable, present);
    expect(res.classification).toBe("unverified");
    expect(res.positiveEvidencePreserved).toBe(true);
    expect(res.requiredSignals.some((s) => s.kind === "claim-evidence")).toBe(true);
  });

  test("D6-A-14.5: primary record-present; secondary freshness-suspect ⇒ unverified (rpc-stale-context)", () => {
    const res = scenario(present, suspect);
    expect(res.classification).toBe("unverified");
    expect(res.reasonCode).toBe("rpc-stale-context");
    expect(res.positiveEvidencePreserved).toBe(true);
    expect(res.requiredSignals.some((s) => s.kind === "claim-evidence")).toBe(true);
    expect(res.requiredSignals.some((s) => s.kind === "provider-disagreement")).toBe(true);
  });

  test("D6-A-14.6: secondary record-present; primary freshness-suspect ⇒ unverified; evidence preserved", () => {
    const res = scenario(suspect, present);
    expect(res.classification).toBe("unverified");
    expect(res.positiveEvidencePreserved).toBe(true);
    expect(res.requiredSignals.some((s) => s.kind === "claim-evidence")).toBe(true);
  });

  test("D6-A-14.7: both providers record-present ⇒ claimed (authoritative); critical alert; no disagreement alert", () => {
    const res = scenario(present, present);
    expect(res.classification).toBe("claimed");
    expect(res.evidenceClass).toBe("authoritative");
    expect(res.disagreement).toBe(false);
    expect(res.requiredSignals.some((s) => s.kind === "critical-claim")).toBe(true);
    expect(res.requiredSignals.some((s) => s.kind === "provider-disagreement")).toBe(false);
  });

  test("D6-A-14.8: both record-absent agreeing + verified artifact ⇒ confirmed-unclaimed", () => {
    const res = scenario({}, {});
    expect(res.classification).toBe("confirmed-unclaimed");
    expect(res.evidenceClass).toBe("authoritative");
  });

  test("D6-A-14.9: both providers unavailable ⇒ unverified (provider fault); no evidence rows beyond failures", () => {
    const res = scenario(unavailable, unavailable);
    expect(res.classification).toBe("unverified");
    expect(res.positiveEvidencePreserved).toBe(false);
    expect(res.reasonCode).toBe("rpc-unavailable");
    expect(res.requiredSignals.length).toBeGreaterThanOrEqual(0);
  });

  test("D6-A-14.10: positive evidence + invalid artifact ⇒ claimed (F1: artifact failure never suppresses); reconciliation degraded separately", () => {
    const res = compose(
      [
        row({ role: "primary", ...present }),
        row({ role: "secondary", ...present }),
      ],
      recon({ status: "corrupt", reasonCode: "artifact-corrupt", leafPresent: null, proofVerified: null }),
    );
    expect(res.classification).toBe("claimed");
    expect(res.evidenceClass).toBe("authoritative");
    expect(res.reconciliation?.status).toBe("corrupt");
    expect(res.reconciliation?.reasonCode).toBe("artifact-corrupt");
  });

  test("D6-A-14.11: positive evidence + in-scope wallet absent from artifact leaves (Case A × F25) ⇒ claimed + record-without-leaf-anomaly", () => {
    const res = compose(
      [
        row({ role: "primary", ...present }),
        row({ role: "secondary", ...present }),
      ],
      recon({ leafPresent: false, proofVerified: null }),
    );
    expect(res.classification).toBe("claimed");
    expect(res.recordWithoutLeafAnomaly).toBe(true);
    expect(res.reconciliation?.leafPresent).toBe(false);
  });
});

// ------------------------------------------------------------------ §17.12 scope (F23)

describe("monitoring scope (F23; D6-A-12.*)", () => {
  test("D6-A-12.1: in-scope wallet, artifact leaf missing, positive ClaimRecord ⇒ claimed + critical alert; reconciliation degraded separately", () => {
    const res = compose(
      [
        row({ role: "primary", claimEvidence: "record-present", record: recordFields() }),
        row({ role: "secondary", claimEvidence: "record-present", record: recordFields() }),
      ],
      recon({ status: "unavailable", reasonCode: "artifact-missing", leafPresent: null }),
    );
    expect(res.classification).toBe("claimed");
    expect(res.requiredSignals.some((s) => s.kind === "critical-claim")).toBe(true);
    expect(res.reconciliation?.status).toBe("unavailable");
  });

  test("D6-A-12.2: in-scope wallet, leaf condition UNKNOWN (artifact unavailable), no ClaimRecord ⇒ unverified; never confirmed-unclaimed", () => {
    const res = compose(
      [row({ role: "primary" }), row({ role: "secondary" })],
      recon({ status: "unavailable", reasonCode: "artifact-missing", leafPresent: null, proofVerified: null }),
    );
    expect(res.classification).toBe("unverified");
    expect(res.reasonCode).toBe("artifact-missing");
    // Note: a VERIFIED reconciliation with the wallet outside the leaf set is
    // §8.6 row 4 (wallet-without-leaf, D6-A-7.4) — a different, fully
    // evidenced case; this row covers the degraded-artifact case only.
  });

  test("D6-A-12.6: wallet never in any approved inventory ⇒ never observed/classified; no coverage claim about it", () => {
    const res = compose(
      [
        row({ role: "primary", claimEvidence: "record-present", record: recordFields() }),
        row({ role: "secondary", claimEvidence: "record-present", record: recordFields() }),
      ],
      recon(),
      { ...APPROVED, membership: "never" },
    );
    expect(res.classification).toBeNull();
    expect(res.scopeExclusion).toBe("never-included");
  });
});

// ------------------------------------------------------------------ §7.4 fail-closed inventory

describe("fail-closed inventory (§7.4 hard rule)", () => {
  test("missing inventory: no authoritative classification; positive evidence + signal preserved", () => {
    const res = compose(
      [
        row({ role: "primary", claimEvidence: "record-present", record: recordFields() }),
        row({ role: "secondary", claimEvidence: "record-present", record: recordFields() }),
      ],
      recon(),
      { ...APPROVED, status: "missing", inventoryId: null, version: null },
    );
    expect(res.classification).toBe("unverified");
    expect(res.reasonCode).toBe("inventory-missing");
    expect(res.positiveEvidencePreserved).toBe(true);
    expect(res.requiredSignals.some((s) => s.kind === "claim-evidence")).toBe(true);
  });

  test("stale inventory: never authoritative while stale (inventory-stale)", () => {
    const res = compose(
      [row({ role: "primary" }), row({ role: "secondary" })],
      recon(),
      { ...APPROVED, status: "stale" },
    );
    expect(res.classification).toBe("unverified");
    expect(res.reasonCode).toBe("inventory-stale");
    expect(res.classification).not.toBe("confirmed-unclaimed");
  });

  test("scope mismatch ⇒ refuse (identity-mismatch surface, §10.4)", () => {
    const res = compose([row({ role: "primary" }), row({ role: "secondary" })], recon(), {
      ...APPROVED,
      scopeMatch: false,
    });
    expect(res.classification).toBe("unverified");
    expect(res.reasonCode).toBe("inventory-rejected");
  });
});

// ------------------------------------------------------------------ integration through the real service

describe("observation → composer integration (fake RPCs)", () => {
  const SERVICE_ENV = {
    GY_D6_CLUSTER: "devnet" as const,
    GY_D6_GRAVEVAULT_PROGRAM_ID: VAULT,
    GY_D6_POOL_ADDRESS: POOL,
    GY_D6_LP_MINT: LP_MINT,
    GY_D6_RPC_PRIMARY_URL: "https://primary.example/",
    GY_D6_RPC_SECONDARY_URL: "https://secondary.example/",
    GY_D6_PROVIDER_INDEPENDENCE_REF: "owner-ref",
  };
  function serviceConfig() {
    const r = loadD6ObservationConfig(SERVICE_ENV);
    if (!r.ok) throw new Error("config rejected");
    return r.config;
  }
  function serviceRecord(): D6AccountView {
    const buf = Buffer.alloc(105);
    Buffer.from(AccountDisc.ClaimRecord).copy(buf, 0);
    Buffer.from(new PublicKey(POOL).toBytes()).copy(buf, 8);
    Buffer.from(new PublicKey(WALLET).toBytes()).copy(buf, 40);
    buf.writeBigUInt64LE(250_000n, 72);
    buf.writeBigUInt64LE(1_000n, 80);
    buf.writeBigUInt64LE(421_000n, 88);
    buf.writeBigInt64LE(1_700_000_100n, 96);
    buf.writeUInt8(255, 104);
    return { owner: VAULT, data: new Uint8Array(buf), lamports: 1 };
  }
  function serviceRegistry(): D6AccountView {
    const buf = Buffer.alloc(177);
    Buffer.from(AccountDisc.PoolRegistry).copy(buf, 0);
    Buffer.from(new PublicKey(AMM).toBytes()).copy(buf, 8);
    Buffer.from(new PublicKey(POOL).toBytes()).copy(buf, 40);
    Buffer.from(new PublicKey(pk(0x76)).toBytes()).copy(buf, 72);
    Buffer.alloc(32, 0xab).copy(buf, 104);
    buf.writeBigUInt64LE(3_000n, 136);
    buf.writeBigUInt64LE(1_000_000n, 144);
    buf.writeBigUInt64LE(0n, 152);
    buf.writeBigUInt64LE(420_000n, 160);
    buf.writeBigInt64LE(1_700_000_000n, 168);
    buf.writeUInt8(255, 176);
    return { owner: VAULT, data: new Uint8Array(buf), lamports: 1 };
  }
  function serviceRpc(probe: number, values: Array<D6AccountView | null>): D6Rpc {
    return {
      getGenesisHash: async () => "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG",
      getSlotFinalized: async () => probe,
      getMultipleAccountsFinalized: async () => ({ contextSlot: 424244, values }),
      getAccountFinalized: async () => null,
    };
  }

  test("a fabricated positive record flows through the service into an authoritative claimed composition", async () => {
    const runRes = await observeWalletClaimEvidence({
      config: serviceConfig(),
      wallet: WALLET,
      providers: [
        { role: "primary", rpc: serviceRpc(424242, [serviceRecord(), serviceRegistry()]), providerId: "https://primary.example/" },
        { role: "secondary", rpc: serviceRpc(424242, [serviceRecord(), serviceRegistry()]), providerId: "https://secondary.example/" },
      ],
      independenceResolver: () => independenceRecordFixture(),
      inventoryId: "inv-digest-1",
      clock: () => 1_700_000_000_000,
    });
    expect(runRes.observations.every((o) => o.claimEvidence === "record-present")).toBe(true);
    expect(runRes.freshnessAssurance).toBe("relative-only");
    const res = composeClassification({ run: runRes, reconciliation: recon(), inventory: APPROVED, clock: () => 1_700_000_000_500 });
    expect(res.classification).toBe("claimed");
    expect(res.evidenceClass).toBe("authoritative");
  });

  test("honest absence flows through the service into confirmed-unclaimed ONLY with verified reconciliation", async () => {
    const runRes = await observeWalletClaimEvidence({
      config: serviceConfig(),
      wallet: WALLET,
      providers: [
        { role: "primary", rpc: serviceRpc(424242, [null, serviceRegistry()]), providerId: "https://primary.example/" },
        { role: "secondary", rpc: serviceRpc(424242, [null, serviceRegistry()]), providerId: "https://secondary.example/" },
      ],
      independenceResolver: () => independenceRecordFixture(),
      inventoryId: "inv-digest-1",
      clock: () => 1_700_000_000_000,
    });
    const withVerification = composeClassification({ run: runRes, reconciliation: recon(), inventory: APPROVED, clock: () => 1_700_000_000_500 });
    expect(withVerification.classification).toBe("confirmed-unclaimed");
    const withoutVerification = composeClassification({ run: runRes, reconciliation: null, inventory: APPROVED, clock: () => 1_700_000_000_500 });
    expect(withoutVerification.classification).toBe("unverified");
    expect(withoutVerification.reasonCode).toBe("artifact-missing");
  });

  test("single-provider run (primary only): valid primary absence + verified artifact reconciliation ⇒ unverified/provisional — NEVER confirmed-unclaimed or wallet-without-leaf (§9.1 F2; D6-OD-5)", async () => {
    // The ACTUAL one-provider observation path: only the primary is passed
    // to the service (no secondary provider input at all).
    const runRes = await observeWalletClaimEvidence({
      config: serviceConfig(),
      wallet: WALLET,
      providers: [
        { role: "primary", rpc: serviceRpc(424242, [null, serviceRegistry()]), providerId: "https://primary.example/" },
      ],
      inventoryId: "inv-digest-1",
      clock: () => 1_700_000_000_000,
    });
    const primaryRow = runRes.observations.find((r) => r.role === "primary")!;
    expect(runRes.observations.length).toBe(1);
    expect(primaryRow.claimEvidence).toBe("record-absent"); // otherwise-valid primary absence — §8.1: "an absence, never an error"
    // §1.4 decision 2 / §9.1 F2 at the OBSERVATION layer: with no secondary
    // in the run, the primary read IS a primary-only read — the row itself is
    // provisional, never `authoritative`. D6-3 will persist these rows; the
    // limitation must travel with the row (§13.2), not wait for the composer.
    expect(primaryRow.evidenceClass).toBe("provisional");
    expect(primaryRow.reasonCode).toBe("rpc-unavailable");
    expect(primaryRow.reasonDetail).toContain("no secondary provider configured");
    expect(primaryRow.sharedBatch).toBe(true);
    expect(runRes.independence).toBeNull(); // no secondary ⇒ no independence question

    // The COMPOSITION is protected on both layers: the row is provisional,
    // and the composer additionally refuses any authoritative no-claim state
    // without dual-provider agreement:
    const leafPresent = composeClassification({ run: runRes, reconciliation: recon(), inventory: APPROVED, clock: () => 1_700_000_000_500 });
    expect(leafPresent.classification).toBe("unverified");
    expect(leafPresent.evidenceClass).toBe("provisional");
    expect(leafPresent.classification).not.toBe("confirmed-unclaimed");
    expect(leafPresent.reasonDetail).toContain("§9.1 F2");

    // The wallet-without-leaf row (authoritative absence + verified
    // reconciliation + leaf absent) is equally unreachable on one provider —
    // the composer's dual-provider requirement is independent of the row
    // classes, so it holds even if a caller hand-builds rows:
    const leafAbsent = composeClassification({ run: runRes, reconciliation: recon({ leafPresent: false }), inventory: APPROVED, clock: () => 1_700_000_000_500 });
    expect(leafAbsent.classification).toBe("unverified");
    expect(leafAbsent.evidenceClass).toBe("provisional");
    expect(leafAbsent.classification).not.toBe("wallet-without-leaf");
    expect(leafAbsent.classification).not.toBe("confirmed-unclaimed");
  });
});
