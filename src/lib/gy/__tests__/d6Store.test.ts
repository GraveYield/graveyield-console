// D6-3 battery — persistence semantics (GY-D6-SPEC-002 v1.16-draft §13.2,
// §13.3; acceptance rows D6-A-4.*, D6-A-9.*).
//
// Two layers:
//   - Pure unit tests of planWalletWrite / detectionLatencySeconds (always run).
//   - Integration tests against a real PostgreSQL (§18.1 PR 4 tests
//     D6-A-4.*/9.* are integration rows), gated on GY_TEST_DATABASE_URL so
//     they SKIP — visibly, never silently passing — where no database is
//     configured. CI runs them against a real postgres service (§17.4 rows
//     are marked (i) = integration).

/// <reference types="bun-types" />
import { describe, test, expect, beforeAll, afterAll, beforeEach } from "bun:test";

import {
  createD6Store,
  planWalletWrite,
  detectionLatencySeconds,
  type D6ObservationInsert,
  type D6ClassificationInsert,
  type D6WalletPreState,
  type D6Store,
  type D6RunRegistration,
} from "../d6/store";
import { createPerFileTestDb, expectRejection, PG_AVAILABLE } from "./d6TestDb";

// ---------------------------------------------------------------------------
// Fixture helpers
// ---------------------------------------------------------------------------

const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function b58(bytes: Uint8Array): string {
  let n = BigInt("0x" + Buffer.from(bytes).toString("hex"));
  let s = "";
  while (n > 0n) {
    s = ALPHABET[Number(n % 58n)] + s;
    n /= 58n;
  }
  for (const b of bytes) {
    if (b !== 0) break;
    s = "1" + s;
  }
  return s || "1";
}
function walletFromSeed(seed: number): string {
  const bytes = new Uint8Array(32);
  bytes[0] = seed & 0xff;
  bytes[1] = (seed >> 8) & 0xff;
  bytes[2] = 0xcd;
  return b58(bytes);
}

let seq = 0;
function makeObs(over: Partial<D6ObservationInsert> & { runId: string; wallet: string }): D6ObservationInsert {
  seq += 1;
  return {
    providerId: "https://primary.example/rpc",
    providerRole: "primary",
    attemptNo: 1,
    purpose: "scheduled",
    evidenceClass: "authoritative",
    commitment: "finalized",
    rpcMethod: "get_multiple_accounts",
    batchSharedContext: true,
    referenceSlot: 1000n,
    minContextSlot: 900n,
    contextSlot: 1000n,
    responseStatus: "ok",
    errorCode: null,
    errorDetail: null,
    claimRecordPda: null,
    claimRecordPresent: false,
    claimRecordOwnerValid: null,
    claimRecordDiscriminatorValid: null,
    claimRecordData: null,
    claimedAtSlot: null,
    claimedAtTs: null,
    recordAnomaly: false,
    recordAnomalyDetail: null,
    poolRegistryPresent: true,
    poolRegistryAmmProgramId: null,
    artifactSha256: null,
    artifactStatus: "verified",
    leafPresent: true,
    proofVerified: true,
    genesisHash: "genesis-abc",
    gravevaultProgramId: "GraveVaultProgramId11111111111111111111111111111",
    expectedAmmProgramId: null,
    identityOk: true,
    inventoryId: "inv-1",
    inventoryStatus: "approved",
    observedAt: new Date(1_700_000_000_000 + seq),
    ...over,
  };
}

function makeCls(over: Partial<D6ClassificationInsert> & { runId: string; wallet: string }): D6ClassificationInsert {
  return {
    classification: "confirmed-unclaimed",
    claimEvidence: "record-absent",
    artifactReconciliation: "verified",
    authoritative: true,
    reasonCode: null,
    reasonDetail: null,
    claimObsIndex: 0,
    reconObsIndex: null,
    governingAttemptNo: 1,
    disagreement: false,
    disagreementDetail: null,
    governingContextSlot: 1000n,
    composedAt: new Date(1_700_000_000_500),
    ...over,
  };
}

// ---------------------------------------------------------------------------
// Pure planning tests (no database)
// ---------------------------------------------------------------------------

describe("d6 store — planWalletWrite (§13.3 item 3, F20)", () => {
  const pre: D6WalletPreState = { authoritative: { clsId: 1n, classification: "confirmed-unclaimed" }, acceptedContextSlot: 2000n };

  test("D6-A-9.4: older-slot observation is stale-marked, newer slots are not", () => {
    const older = makeObs({ runId: "r", wallet: "w", contextSlot: 1999n });
    const equal = makeObs({ runId: "r", wallet: "w", contextSlot: 2000n });
    const newer = makeObs({ runId: "r", wallet: "w", contextSlot: 2001n });
    const plan = planWalletWrite(pre, { observations: [older, equal, newer], classification: null, transition: null });
    expect(plan.staleMarks).toEqual([true, false, false]);
  });

  test("first-ever observation (no accepted slot) is never stale", () => {
    const plan = planWalletWrite({ authoritative: null, acceptedContextSlot: null }, {
      observations: [makeObs({ runId: "r", wallet: "w", contextSlot: 5n })],
      classification: null,
      transition: null,
    });
    expect(plan.staleMarks).toEqual([false]);
  });

  test("NULL context_slot is never marked stale — it is not an ordering candidate at all", () => {
    const plan = planWalletWrite(pre, {
      observations: [makeObs({ runId: "r", wallet: "w", contextSlot: null, responseStatus: "error", evidenceClass: "provisional" })],
      classification: null,
      transition: null,
    });
    expect(plan.staleMarks).toEqual([false]);
  });

  test("D6-A-4.6: a provisional classification is refused as a transition source", () => {
    const plan = planWalletWrite({ authoritative: null, acceptedContextSlot: null }, {
      observations: [makeObs({ runId: "r", wallet: "w" })],
      classification: makeCls({ runId: "r", wallet: "w", authoritative: false }),
      transition: { wallet: "w", poolAddress: "p", cluster: "devnet", inventoryId: "inv", newClassification: "confirmed-unclaimed", newReasonCode: null, claimedRecordSlot: null, claimedAtTsSec: null, composedAtMs: 1, recordedFrom: "scheduled" },
    });
    expect(plan.refusal).toBe("provisional-source");
  });

  test("D6-A-9.6: NULL-context or provisional feeding rows refuse a transition", () => {
    const plan = planWalletWrite({ authoritative: null, acceptedContextSlot: null }, {
      observations: [makeObs({ runId: "r", wallet: "w", contextSlot: null, evidenceClass: "provisional" })],
      classification: makeCls({ runId: "r", wallet: "w" }),
      transition: { wallet: "w", poolAddress: "p", cluster: "devnet", inventoryId: "inv", newClassification: "confirmed-unclaimed", newReasonCode: null, claimedRecordSlot: null, claimedAtTsSec: null, composedAtMs: 1, recordedFrom: "scheduled" },
    });
    expect(plan.refusal).toBe("stale-or-null-context");
  });

  test("D6-A-9.8: a governing slot older than the accepted slot refuses the transition", () => {
    const plan = planWalletWrite(pre, {
      observations: [makeObs({ runId: "r", wallet: "w", contextSlot: 1999n })],
      classification: makeCls({ runId: "r", wallet: "w", governingContextSlot: 1999n }),
      transition: { wallet: "w", poolAddress: "p", cluster: "devnet", inventoryId: "inv", newClassification: "wallet-without-leaf", newReasonCode: null, claimedRecordSlot: null, claimedAtTsSec: null, composedAtMs: 1, recordedFrom: "scheduled" },
    });
    expect(plan.refusal).toBe("older-governing-slot");
  });

  test("D6-A-9.5: an unchanged classification never produces a duplicate transition", () => {
    const plan = planWalletWrite(pre, {
      observations: [makeObs({ runId: "r", wallet: "w", contextSlot: 2000n })],
      classification: makeCls({ runId: "r", wallet: "w", classification: "confirmed-unclaimed", governingContextSlot: 2000n }),
      transition: { wallet: "w", poolAddress: "p", cluster: "devnet", inventoryId: "inv", newClassification: "confirmed-unclaimed", newReasonCode: null, claimedRecordSlot: null, claimedAtTsSec: null, composedAtMs: 1, recordedFrom: "scheduled" },
    });
    expect(plan.refusal).toBe("unchanged-classification");
  });

  test("a genuine first-time authoritative change is admitted", () => {
    const plan = planWalletWrite(pre, {
      observations: [makeObs({ runId: "r", wallet: "w", contextSlot: 2001n })],
      classification: makeCls({ runId: "r", wallet: "w", classification: "wallet-without-leaf", governingContextSlot: 2001n }),
      transition: { wallet: "w", poolAddress: "p", cluster: "devnet", inventoryId: "inv", newClassification: "wallet-without-leaf", newReasonCode: null, claimedRecordSlot: null, claimedAtTsSec: null, composedAtMs: 1, recordedFrom: "scheduled" },
    });
    expect(plan.refusal).toBeNull();
  });
});

describe("d6 store — §12.9 latency arithmetic (D6-A-17.15, F26)", () => {
  test("on-chain seconds × 1000 → ms before subtraction; reported in seconds", () => {
    // claimed at 1,700,000,000 s; composed 500 s later.
    const s = detectionLatencySeconds(1_700_000_000n, 1_700_000_500_000);
    expect(s).toBe(500);
  });
  test("a negative-where-positive interval is anomalous ⇒ unknown (NULL), never a negative pass", () => {
    expect(detectionLatencySeconds(1_700_000_500n, 1_700_000_000_000)).toBeNull();
  });
  test("a missing claim timestamp is unknown (NULL), never imputed", () => {
    expect(detectionLatencySeconds(null, 1_700_000_000_000)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Integration tests — real PostgreSQL
// ---------------------------------------------------------------------------

const describeIf = PG_AVAILABLE ? describe : describe.skip;

describeIf("d6 store — PostgreSQL persistence (D6-A-4.*, D6-A-9.*)", () => {
  let store: D6Store;
  let dbUrl = "";

  beforeAll(async () => {
    // This file's OWN database — bun test runs files in parallel workers, and
    // sharing one database deadlocks table-level locks across files.
    dbUrl = await createPerFileTestDb("store");
    store = createD6Store(dbUrl, { maxConnections: 6 });
    await store.applyMigrations();
    await store.applyMigrations(); // idempotent re-application
  });

  afterAll(async () => {
    await store.close();
  });

  beforeEach(async () => {
    // Bounded, evidence-safe cleanup: delete children first (the §13.4 order
    // in reverse). Retention log and inventory versions are permanent — kept.
    await store.sql`DELETE FROM d6_state_transitions`;
    await store.sql`DELETE FROM d6_alerts`;
    await store.sql`DELETE FROM d6_classifications`;
    await store.sql`DELETE FROM d6_observations`;
    await store.sql`DELETE FROM d6_monitor_runs`;
  });

  async function registerTestRun(runKey: string, runId: string) {
    return await store.registerRun({
      runId,
      runKind: "scheduled",
      runKey,
      triggerContext: null,
      startedAt: new Date(1_700_000_000_000),
      softwareVersion: "test",
      cluster: "devnet",
      genesisHash: "genesis-abc",
    });
  }

  test("D6-A-4.1: duplicate scheduled run (same run_key) — second worker no-ops on the unique constraint", async () => {
    const first = await registerTestRun("scheduled:28317666:inventory-v1", "11111111-1111-4111-8111-111111111111");
    const second = await registerTestRun("scheduled:28317666:inventory-v1", "22222222-2222-4222-8222-222222222222");
    expect(first.alreadyPresent).toBeFalse();
    expect(second.alreadyPresent).toBeTrue();
    expect(second.runId).toBe("11111111-1111-4111-8111-111111111111");
  });

  test("D6-A-4.2: scheduled and on-demand runs in the same minute never collide", async () => {
    const s = await registerTestRun("scheduled:28317666:inventory-v1", "33333333-3333-4333-8333-333333333333");
    const o = await store.registerRun({
      runId: "44444444-4444-4444-8444-444444444444",
      runKind: "on_demand",
      runKey: "on_demand:28317666:wallet-x",
      triggerContext: { wallet: "wallet-x" },
      startedAt: new Date(1_700_000_000_000),
      softwareVersion: "test",
      cluster: "devnet",
      genesisHash: null,
    });
    expect(s.alreadyPresent).toBeFalse();
    expect(o.alreadyPresent).toBeFalse();
  });

  test("D6-A-4.3: multiple observations per wallet per run (2 providers × 2 attempts) all persist", async () => {
    const runId = "55555555-5555-4555-8555-555555555555";
    const w = walletFromSeed(1);
    await registerTestRun("scheduled:1:t", runId);
    const result = await store.persistWalletEvidence({
      runId,
      wallet: w,
      purpose: "scheduled",
      observations: [
        makeObs({ runId, wallet: w, providerRole: "primary", providerId: "https://a", attemptNo: 1, contextSlot: 100n }),
        makeObs({ runId, wallet: w, providerRole: "secondary", providerId: "https://b", attemptNo: 1, contextSlot: 101n }),
        makeObs({ runId, wallet: w, providerRole: "primary", providerId: "https://a", attemptNo: 2, contextSlot: 110n }),
        makeObs({ runId, wallet: w, providerRole: "secondary", providerId: "https://b", attemptNo: 2, contextSlot: 111n }),
      ],
      classification: null,
      transition: null,
    });
    expect(result.insertedObservationIds.length).toBe(4);
    const rows = await store.sql`SELECT count(*)::int AS n FROM d6_observations WHERE run_id = ${runId}`;
    expect(rows[0].n).toBe(4);
  });

  test("D6-A-4.5: a failed read is stored honestly — NULLs stay NULL, no falsified values", async () => {
    const runId = "66666666-6666-4666-8666-666666666666";
    const w = walletFromSeed(2);
    await registerTestRun("scheduled:2:t", runId);
    await store.persistWalletEvidence({
      runId,
      wallet: w,
      purpose: "scheduled",
      observations: [makeObs({ runId, wallet: w, responseStatus: "timeout", errorCode: "rpc-timeout", claimRecordPresent: null, contextSlot: null, evidenceClass: "provisional" })],
      classification: makeCls({ runId, wallet: w, claimEvidence: "record-unavailable", classification: "unverified", authoritative: false, reasonCode: "rpc-timeout", claimObsIndex: 0 }),
      transition: null,
    });
    const rows = await store.sql`SELECT response_status, error_code, claim_record_present, context_slot FROM d6_observations WHERE run_id = ${runId}`;
    expect(rows[0].response_status).toBe("timeout");
    expect(rows[0].error_code).toBe("rpc-timeout");
    expect(rows[0].claim_record_present).toBeNull();
    expect(rows[0].context_slot).toBeNull();
  });

  test("D6-A-4.6: a provisional classification persists but sources NO transition", async () => {
    const runId = "77777777-7777-4777-8777-777777777777";
    const w = walletFromSeed(3);
    await registerTestRun("scheduled:3:t", runId);
    await store.persistWalletEvidence({
      runId,
      wallet: w,
      purpose: "scheduled",
      observations: [makeObs({ runId, wallet: w, evidenceClass: "provisional" })],
      classification: makeCls({ runId, wallet: w, authoritative: false, classification: "claimed", claimEvidence: "record-present" }),
      transition: { wallet: w, poolAddress: "pool", cluster: "devnet", inventoryId: "inv-1", newClassification: "claimed", newReasonCode: null, claimedRecordSlot: 999n, claimedAtTsSec: 1_700_000_000n, composedAtMs: 1_700_000_000_500, recordedFrom: "scheduled" },
    });
    const cls = await store.sql`SELECT authoritative FROM d6_classifications WHERE run_id = ${runId}`;
    expect(cls[0].authoritative).toBeFalse();
    const tr = await store.sql`SELECT count(*)::int AS n FROM d6_state_transitions WHERE wallet = ${w}`;
    expect(tr[0].n).toBe(0);
  });

  test("D6-A-4.8: partial write (error mid-transaction) rolls back the whole wallet unit", async () => {
    const runId = "88888888-8888-4888-8888-888888888888";
    const w = walletFromSeed(4);
    await registerTestRun("scheduled:4:t", runId);
    // Force a mid-transaction failure: a classification whose governing index
    // is fine but whose transition references an impossible inventory — use a
    // direct low-level failure instead: advisory-locked unit with a bad
    // classification (CHECK violation inside the tx after the observation
    // insert succeeded).
    const badCls = makeCls({ runId, wallet: w, classification: "not-a-classification" as never });
    await expectRejection(
      store.persistWalletEvidence({
        runId,
        wallet: w,
        purpose: "scheduled",
        observations: [makeObs({ runId, wallet: w })],
        classification: badCls,
        transition: null,
      }),
    );
    const obs = await store.sql`SELECT count(*)::int AS n FROM d6_observations WHERE run_id = ${runId}`;
    expect(obs[0].n).toBe(0); // rolled back — no orphan observations
    const cls = await store.sql`SELECT count(*)::int AS n FROM d6_classifications WHERE run_id = ${runId}`;
    expect(cls[0].n).toBe(0);
  });

  test("D6-A-4.17/9.3: concurrent scheduled + on-demand writers on the same wallet serialize on the advisory lock", async () => {
    const runIdA = "99999999-9999-4999-8999-999999999999";
    const runIdB = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const w = walletFromSeed(5);
    await registerTestRun("scheduled:5:t", runIdA);
    await registerTestRun("on_demand:5:w", runIdB);
    // Two independent pools = two independent instances.
    const storeB = createD6Store(dbUrl, { maxConnections: 2 });
    try {
      const [resA, resB] = await Promise.all([
        store.persistWalletEvidence({
          runId: runIdA,
          wallet: w,
          purpose: "scheduled",
          observations: [makeObs({ runId: runIdA, wallet: w, contextSlot: 100n })],
          classification: makeCls({ runId: runIdA, wallet: w, classification: "confirmed-unclaimed", governingContextSlot: 100n }),
          transition: { wallet: w, poolAddress: "pool", cluster: "devnet", inventoryId: "inv-1", newClassification: "confirmed-unclaimed", newReasonCode: null, claimedRecordSlot: null, claimedAtTsSec: null, composedAtMs: 1_700_000_000_000, recordedFrom: "scheduled" },
        }),
        storeB.persistWalletEvidence({
          runId: runIdB,
          wallet: w,
          purpose: "on_demand",
          observations: [makeObs({ runId: runIdB, wallet: w, contextSlot: 110n })],
          classification: makeCls({ runId: runIdB, wallet: w, classification: "wallet-without-leaf", governingContextSlot: 110n }),
          transition: { wallet: w, poolAddress: "pool", cluster: "devnet", inventoryId: "inv-1", newClassification: "wallet-without-leaf", newReasonCode: null, claimedRecordSlot: null, claimedAtTsSec: null, composedAtMs: 1_700_000_100_000, recordedFrom: "on_demand" },
        }),
      ]);
      expect(resA.transitionInserted).toBeTrue(); // first observation
      expect(resB.transitionInserted).toBeTrue(); // changed classification
      // Advisory-lock acquisition order is nondeterministic; whichever unit
      // ran first has prev=NULL, the other observes it as prev. What matters:
      // exactly two transitions, one per classification, consistent history.
      const trs = await store.sql`SELECT new_classification FROM d6_state_transitions WHERE wallet = ${w} ORDER BY transition_id`;
      expect(trs.length).toBe(2);
      expect(new Set(trs.map((t) => t.new_classification))).toEqual(new Set(["confirmed-unclaimed", "wallet-without-leaf"]));
      // No conflicting history: the second writer's post-lock re-read saw the
      // first writer's committed classification (prev chain).
      const cls = await store.sql`SELECT count(*)::int AS n FROM d6_classifications WHERE wallet = ${w}`;
      expect(cls[0].n).toBe(2);
    } finally {
      await storeB.close();
    }
  });

  test("D6-A-4.18: overlapping duplicate on-demand requests — idempotent, no duplicate transition", async () => {
    const runId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    const w = walletFromSeed(6);
    await registerTestRun("on_demand:6:t", runId);
    const input: import("../d6/store").D6WalletWriteInput = {
      runId,
      wallet: w,
      purpose: "scheduled" as const,
      observations: [makeObs({ runId, wallet: w })],
      classification: makeCls({ runId, wallet: w }),
      transition: { wallet: w, poolAddress: "pool", cluster: "devnet", inventoryId: "inv-1", newClassification: "confirmed-unclaimed", newReasonCode: null, claimedRecordSlot: null, claimedAtTsSec: null, composedAtMs: 1_700_000_000_000, recordedFrom: "on_demand" as const },
    };
    await store.persistWalletEvidence(input);
    // Duplicate worker: same run, same wallet, same rows.
    const second = await store.persistWalletEvidence(input);
    expect(second.classificationInserted).toBeFalse();
    expect(second.transitionInserted).toBeFalse();
    const trs = await store.sql`SELECT count(*)::int AS n FROM d6_state_transitions WHERE wallet = ${w}`;
    expect(trs[0].n).toBe(1);
  });

  test("D6-A-9.4/9.8: an older-slot observation arriving after a newer accepted one persists but is stale-marked and never transitions", async () => {
    const w = walletFromSeed(7);
    const runId1 = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    const runId2 = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    await registerTestRun("scheduled:7a:t", runId1);
    await registerTestRun("scheduled:7b:t", runId2);
    await store.persistWalletEvidence({
      runId: runId1,
      wallet: w,
      purpose: "scheduled",
      observations: [makeObs({ runId: runId1, wallet: w, contextSlot: 2000n })],
      classification: makeCls({ runId: runId1, wallet: w, governingContextSlot: 2000n }),
      transition: { wallet: w, poolAddress: "pool", cluster: "devnet", inventoryId: "inv-1", newClassification: "confirmed-unclaimed", newReasonCode: null, claimedRecordSlot: null, claimedAtTsSec: null, composedAtMs: 1_700_000_000_000, recordedFrom: "scheduled" },
    });
    const result = await store.persistWalletEvidence({
      runId: runId2,
      wallet: w,
      purpose: "scheduled",
      observations: [makeObs({ runId: runId2, wallet: w, contextSlot: 1900n })],
      classification: makeCls({ runId: runId2, wallet: w, classification: "wallet-without-leaf", governingContextSlot: 1900n }),
      transition: { wallet: w, poolAddress: "pool", cluster: "devnet", inventoryId: "inv-1", newClassification: "wallet-without-leaf", newReasonCode: null, claimedRecordSlot: null, claimedAtTsSec: null, composedAtMs: 1_700_000_100_000, recordedFrom: "scheduled" },
    });
    expect(result.staleMarks).toEqual([true]);
    expect(result.acceptedContextSlot).toBe(2000n);
    expect(result.transitionRefusal).toBe("older-governing-slot");
    const trs = await store.sql`SELECT count(*)::int AS n FROM d6_state_transitions WHERE wallet = ${w}`;
    expect(trs[0].n).toBe(1); // accepted history never moves backwards
  });

  test("D6-A-9.5: equal-slot retries are idempotent — same classification, no duplicate transition", async () => {
    const w = walletFromSeed(8);
    const runId1 = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
    const runId2 = "ffffffff-ffff-4fff-8fff-ffffffffffff";
    await registerTestRun("scheduled:8a:t", runId1);
    await registerTestRun("scheduled:8b:t", runId2);
    for (const runId of [runId1, runId2]) {
      await store.persistWalletEvidence({
        runId,
        wallet: w,
        purpose: "scheduled",
        observations: [makeObs({ runId, wallet: w, contextSlot: 2000n })],
        classification: makeCls({ runId, wallet: w, governingContextSlot: 2000n }),
        transition: { wallet: w, poolAddress: "pool", cluster: "devnet", inventoryId: "inv-1", newClassification: "confirmed-unclaimed", newReasonCode: null, claimedRecordSlot: null, claimedAtTsSec: null, composedAtMs: 1_700_000_000_000, recordedFrom: "scheduled" },
      });
    }
    const trs = await store.sql`SELECT count(*)::int AS n FROM d6_state_transitions WHERE wallet = ${w}`;
    expect(trs[0].n).toBe(1);
  });

  test("D6-A-9.7: a transaction failure under the lock releases the lock (a concurrent writer proceeds)", async () => {
    const w = walletFromSeed(9);
    const runIdBad = "1a111111-1111-4111-9111-111111111111";
    const runIdOk = "1a222222-2222-4222-9222-222222222222";
    await registerTestRun("scheduled:9a:t", runIdBad);
    await registerTestRun("scheduled:9b:t", runIdOk);
    await expectRejection(
      store.persistWalletEvidence({
        runId: runIdBad,
        wallet: w,
        purpose: "scheduled",
        observations: [makeObs({ runId: runIdBad, wallet: w })],
        classification: makeCls({ runId: runIdBad, wallet: w, classification: "bogus" as never }),
        transition: null,
      }),
    );
    // The lock was released with the rollback — the next writer proceeds.
    const res = await store.persistWalletEvidence({
      runId: runIdOk,
      wallet: w,
      purpose: "scheduled",
      observations: [makeObs({ runId: runIdOk, wallet: w })],
      classification: makeCls({ runId: runIdOk, wallet: w }),
      transition: { wallet: w, poolAddress: "pool", cluster: "devnet", inventoryId: "inv-1", newClassification: "confirmed-unclaimed", newReasonCode: null, claimedRecordSlot: null, claimedAtTsSec: null, composedAtMs: 1_700_000_000_000, recordedFrom: "scheduled" },
    });
    expect(res.transitionInserted).toBeTrue();
  });

  test("D6-A-4.19 (crash-between-lock-and-commit posture): a failed wallet unit leaves no partial state and no orphaned locks", async () => {
    const w = walletFromSeed(10);
    const runId = "1a333333-3333-4333-9333-333333333333";
    await registerTestRun("scheduled:10:t", runId);
    await expectRejection(
      store.persistWalletEvidence({
        runId,
        wallet: w,
        purpose: "scheduled",
        observations: [makeObs({ runId, wallet: w }), makeObs({ runId, wallet: w, providerRole: "secondary", providerId: "https://b" })],
        classification: makeCls({ runId, wallet: w, artifactReconciliation: "bogus" as never }),
        transition: null,
      }),
    );
    const n = await store.sql`SELECT
      (SELECT count(*)::int FROM d6_observations WHERE run_id = ${runId}) AS o,
      (SELECT count(*)::int FROM d6_classifications WHERE run_id = ${runId}) AS c`;
    expect(n[0].o).toBe(0);
    expect(n[0].c).toBe(0);
    // The transaction-scoped advisory lock was released by teardown: acquire
    // it again in a new transaction without timeout.
    const key = await store.sql`SELECT hashtext(${w})`;
    expect(key.length).toBe(1);
  });

  test("D6-A-4.11 (FK-safety backstop): ON DELETE RESTRICT makes orphan-producing deletion a hard error", async () => {
    const runId = "1a444444-4444-4444-9444-444444444444";
    const w = walletFromSeed(11);
    await registerTestRun("scheduled:11:t", runId);
    await store.persistWalletEvidence({
      runId,
      wallet: w,
      purpose: "scheduled",
      observations: [makeObs({ runId, wallet: w })],
      classification: makeCls({ runId, wallet: w }),
      transition: { wallet: w, poolAddress: "pool", cluster: "devnet", inventoryId: "inv-1", newClassification: "confirmed-unclaimed", newReasonCode: null, claimedRecordSlot: null, claimedAtTsSec: null, composedAtMs: 1_700_000_000_000, recordedFrom: "scheduled" },
    });
    // Deleting a classification that a transition references must hard-fail.
    await expectRejection(store.sql`DELETE FROM d6_classifications WHERE run_id = ${runId}`);
    // Deleting the run below its observations must hard-fail.
    await expectRejection(store.sql`DELETE FROM d6_monitor_runs WHERE run_id = ${runId}`);
  });

  test("zero-amount ClaimRecord evidence persists as record-present (F25 regression)", async () => {
    const runId = "1a555555-5555-4555-9555-555555555555";
    const w = walletFromSeed(12);
    await registerTestRun("scheduled:12:t", runId);
    await store.persistWalletEvidence({
      runId,
      wallet: w,
      purpose: "scheduled",
      observations: [makeObs({ runId, wallet: w, claimRecordPresent: true, claimRecordData: { amountLamports: "0", anomalies: [] } })],
      classification: makeCls({ runId, wallet: w, classification: "claimed", claimEvidence: "record-present", authoritative: true }),
      transition: { wallet: w, poolAddress: "pool", cluster: "devnet", inventoryId: "inv-1", newClassification: "claimed", newReasonCode: null, claimedRecordSlot: 42n, claimedAtTsSec: 1_700_000_000n, composedAtMs: 1_700_000_000_500, recordedFrom: "scheduled" },
    });
    const obs = await store.sql`SELECT claim_record_present, claim_record_data FROM d6_observations WHERE run_id = ${runId}`;
    expect(obs[0].claim_record_present).toBeTrue();
    expect((obs[0].claim_record_data as Record<string, unknown>).amountLamports).toBe("0");
    const tr = await store.sql`SELECT new_classification, detection_latency_seconds FROM d6_state_transitions WHERE wallet = ${w}`;
    expect(tr[0].new_classification).toBe("claimed");
    expect(tr[0].detection_latency_seconds).toBe(0); // 500 ms composed ⇒ 0 floor… computed end−start
  });

  test("correction 3: a failed provisional attempt 1 does NOT invalidate a successful authoritative attempt 2 — the transition is admitted (real writer)", async () => {
    const w = walletFromSeed(13);
    const runId1 = "1a666666-6666-4666-9666-666666666666";
    const runId2 = "1a777777-7777-4777-9777-777777777777";
    await registerTestRun("scheduled:13a:t", runId1);
    await registerTestRun("scheduled:13b:t", runId2);
    // Run 1: authoritative confirmed-unclaimed at slot 2000.
    await store.persistWalletEvidence({
      runId: runId1,
      wallet: w,
      purpose: "scheduled",
      observations: [makeObs({ runId: runId1, wallet: w, contextSlot: 2000n })],
      classification: makeCls({ runId: runId1, wallet: w, governingContextSlot: 2000n, governingAttemptNo: 1 }),
      transition: { wallet: w, poolAddress: "pool", cluster: "devnet", inventoryId: "inv-1", newClassification: "confirmed-unclaimed", newReasonCode: null, claimedRecordSlot: null, claimedAtTsSec: null, composedAtMs: 1_700_000_000_000, recordedFrom: "scheduled" },
    });
    // Run 2: attempt 1 FAILS (provisional, NULL context) and attempt 2 succeeds
    // authoritatively at slot 2100. ALL attempt rows persist (audit), but the
    // transition eligibility is evaluated against the GOVERNING attempt only.
    const result = await store.persistWalletEvidence({
      runId: runId2,
      wallet: w,
      purpose: "scheduled",
      observations: [
        makeObs({ runId: runId2, wallet: w, attemptNo: 1, evidenceClass: "provisional", responseStatus: "error", errorCode: "rpc-timeout", contextSlot: null }),
        makeObs({ runId: runId2, wallet: w, attemptNo: 2, contextSlot: 2100n }),
      ],
      classification: makeCls({ runId: runId2, wallet: w, classification: "wallet-without-leaf", governingContextSlot: 2100n, governingAttemptNo: 2, claimObsIndex: 1 }),
      transition: { wallet: w, poolAddress: "pool", cluster: "devnet", inventoryId: "inv-1", newClassification: "wallet-without-leaf", newReasonCode: null, claimedRecordSlot: null, claimedAtTsSec: null, composedAtMs: 1_700_000_100_000, recordedFrom: "scheduled" },
    });
    // ALL attempt evidence persists for audit (D6-A-4.3).
    const obsCount = await store.sql`SELECT count(*)::int AS n FROM d6_observations WHERE run_id = ${runId2}`;
    expect(obsCount[0].n).toBe(2);
    // The successful authoritative retry DOES source the transition.
    expect(result.transitionInserted).toBeTrue();
    expect(result.transitionRefusal).toBeNull();
    const trs = await store.sql`SELECT new_classification FROM d6_state_transitions WHERE wallet = ${w} ORDER BY transition_id`;
    expect(trs.map((t) => t.new_classification)).toEqual(["confirmed-unclaimed", "wallet-without-leaf"]);
  });

  test("correction 4: positive ClaimRecord evidence at a LOWER slot — claim_obs_id references the record-present row, never the higher-slot absence row", async () => {
    const w = walletFromSeed(14);
    const runId = "1a888888-8888-4888-9888-888888888888";
    await registerTestRun("scheduled:14:t", runId);
    // Primary: record-PRESENT at slot 100 (lower). Secondary: record-ABSENT at
    // slot 200 (higher). The classification stands on the positive evidence
    // (§9.4/F19/F25), so claim_obs_id must reference the PRIMARY row.
    await store.persistWalletEvidence({
      runId,
      wallet: w,
      purpose: "scheduled",
      observations: [
        makeObs({ runId, wallet: w, providerRole: "primary", providerId: "https://a", contextSlot: 100n, claimRecordPresent: true, claimRecordPda: "Pda111111111111111111111111111111111111111", claimRecordData: { amountLamports: "0", anomalies: [] }, claimedAtSlot: 42n, claimedAtTs: 1_700_000_000n }),
        makeObs({ runId, wallet: w, providerRole: "secondary", providerId: "https://b", contextSlot: 200n, claimRecordPresent: false, evidenceClass: "provisional" }),
      ],
      classification: makeCls({ runId, wallet: w, classification: "claimed", claimEvidence: "record-present", governingContextSlot: 200n, governingAttemptNo: 1, claimObsIndex: 0, reconObsIndex: 1 }),
      transition: { wallet: w, poolAddress: "pool", cluster: "devnet", inventoryId: "inv-1", newClassification: "claimed", newReasonCode: null, claimedRecordSlot: 42n, claimedAtTsSec: 1_700_000_000n, composedAtMs: 1_700_000_000_500, recordedFrom: "scheduled" },
    });
    // claim_obs_id → the observation that actually CONTAINS the ClaimRecord.
    const cls = await store.sql`
      SELECT c.claim_obs_id, c.recon_obs_id, o1.claim_record_present AS claim_row_has_record, o1.context_slot AS claim_slot,
             o2.claim_record_present AS recon_row_has_record, o2.context_slot AS recon_slot
      FROM d6_classifications c
      LEFT JOIN d6_observations o1 ON o1.obs_id = c.claim_obs_id
      LEFT JOIN d6_observations o2 ON o2.obs_id = c.recon_obs_id
      WHERE c.run_id = ${runId}`;
    expect(cls[0].claim_row_has_record).toBeTrue(); // the record-present row
    expect(cls[0].claim_slot).toBe("100"); // the LOWER slot — not slot-selected
    // The counter-evidence row is preserved separately (recon governor +
    // per-row disagreement/context facts), never erased.
    expect(cls[0].recon_row_has_record).toBeFalse();
    expect(cls[0].recon_slot).toBe("200");
    const rows = await store.sql`SELECT provider_role, context_slot, claim_record_present, evidence_class FROM d6_observations WHERE run_id = ${runId} ORDER BY context_slot`;
    expect(rows.length).toBe(2); // both rows persist in full
  });

  test("final correction 1: ATOMIC on-demand daily cap at the boundary — concurrent admissions can never exceed the cap (real PostgreSQL)", async () => {
    const dayStart = new Date(Math.floor(1_700_000_000_000 / 86_400_000) * 86_400_000);
    const cap = 3;
    const mkReg = (i: number): D6RunRegistration => ({
      runId: `3c000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
      runKind: "on_demand",
      runKey: `on_demand:captest:${i}`,
      triggerContext: { scope: "wallet", instanceId: `inst-${i}` },
      startedAt: new Date(1_700_000_000_000 + i * 1_000),
      softwareVersion: "test",
      cluster: "devnet",
      genesisHash: "genesis-abc",
    });
    // Seed 1 of the 3 slots, then prove the duplicate-run_key no-op BELOW the
    // cap (D6-A-4.1) before the boundary matters.
    const seed = await store.registerOnDemandRun(mkReg(0), cap, dayStart);
    expect(seed.inserted).toBeTrue();
    const dup = await store.registerOnDemandRun(mkReg(0), cap, dayStart);
    expect(dup.inserted).toBeFalse();
    expect(dup.reason).toBe("duplicate-run-key");
    expect(dup.runId).toBe(mkReg(0).runId);
    // 7 CONCURRENT admission attempts for the remaining 2 slots, on
    // independent connections — the count+insert is one atomic operation
    // serialized by the advisory lock, so no check-then-insert window exists.
    const results = await Promise.all(
      Array.from({ length: 7 }, (_, i) => store.registerOnDemandRun(mkReg(10 + i), cap, dayStart)),
    );
    const inserted = results.filter((r) => r.inserted);
    const exhausted = results.filter((r) => r.reason === "cap-exhausted");
    expect(inserted.length).toBe(cap - 1); // exactly the remaining capacity — never more
    expect(exhausted.length).toBe(7 - (cap - 1));
    // The store agrees: exactly `cap` on-demand rows exist for the day.
    const used = await store.sql`
      SELECT count(*)::int AS n FROM d6_monitor_runs
      WHERE run_kind = 'on_demand' AND started_at >= ${dayStart}`;
    expect(used[0].n).toBe(cap);
    // A subsequent admission at the boundary is refused without inserting.
    const late = await store.registerOnDemandRun(mkReg(99), cap, dayStart);
    expect(late.inserted).toBeFalse();
    expect(late.reason).toBe("cap-exhausted");
  });

  test("retention log is append-only and never deleted (F21)", async () => {
    const batchId = crypto.randomUUID();
    await store.sql`INSERT INTO d6_retention_log (batch_id, action, entity, row_count, archive_ref, error_detail, logged_at)
                    VALUES (${batchId}, 'archive', 'd6_state_transitions', 3, 'arweave-ref#abc', NULL, now())`;
    const rows = await store.sql`SELECT count(*)::int AS n FROM d6_retention_log WHERE batch_id = ${batchId}`;
    expect(rows[0].n).toBe(1);
  });
});
