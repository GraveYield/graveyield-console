// Track 2 / B1 — D6-A-6.10 live local-fork drill harness
// (GY-D6-SPEC-002 §17.6 row D6-A-6.10, §18.1 D6-5).
//
// Proves end-to-end against a REAL local `solana-test-validator` fork and a
// REAL PostgreSQL database that:
//   1. Console suppression copy explicitly states Console-side control, NEVER
//      on-chain prevention (SALVOR_SUPPRESSION_NOTE).
//   2. When a suppressed Salvor watchlist wallet holds a direct on-chain
//      ClaimRecord at finalized commitment despite Console suppression, the
//      read-only D6 observation service (httpRpcAdapter -> observeWalletClaimEvidence)
//      detects and decodes the ClaimRecord from the live local-fork validator.
//   3. Two-dimension classification (composeClassification) classifies the
//      wallet as `claimed` authoritatively even when artifact reconciliation
//      is `unavailable` (F1: claim evidence is never downgraded by artifact state).
//   4. PostgreSQL persistence (createD6Store -> persistWalletEvidence) commits
//      observations, classification, state transition (null -> claimed), and
//      the `claimed-detection` CRITICAL alert atomically, and the read-only
//      watchlist reader (createD6WatchlistReader) reads them back intact.
//
// BOUNDARIES:
//   - Zero Mainnet RPC calls; runs strictly against local `solana-test-validator`.
//   - Zero production secrets; zero mutation of `src/lib/gy/d6/`.
//   - `GY_CLAIMS_ACTIONABILITY_GATE` remains OFF; this drill never activates
//     production monitoring or substitutes for owner-supplied production inputs.

import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PublicKey } from "@solana/web3.js";

import {
  SALVOR_SUPPRESSION_NOTE,
  canonicalDigest,
  D6_COMPLETENESS_ATTESTATION_TEXT,
  INVENTORY_SCHEMA_ID,
} from "../src/lib/gy/d6/inventory";
import { deriveObservationPdas, type D6IndependenceRecord } from "../src/lib/gy/d6/identity";
import { httpRpcAdapter } from "../src/lib/gy/d6/rpc";
import { observeWalletClaimEvidence } from "../src/lib/gy/d6/observation";
import { composeClassification } from "../src/lib/gy/d6/classify";
import {
  createD6Store,
  type D6ObservationInsert,
  type D6ClassificationInsert,
} from "../src/lib/gy/d6/store";
import { planWalletAlerts, createD6AlertStore } from "../src/lib/gy/d6/alerts";
import { createD6WatchlistReader } from "../src/lib/gy/d6/watchlist";
import { AccountDisc } from "../src/lib/gy/vendor/graveyield-sdk/discriminators";
import {
  decodeClaimRecord,
  decodePoolRegistry,
} from "../src/lib/gy/vendor/graveyield-sdk/accountDecoders";
import type { D6ObservationConfig } from "../src/lib/gy/d6/config";

interface DrillManifest {
  drillId: "D6-A-6.10";
  gravevaultProgramId: string;
  expectedAmmProgramId: string;
  poolAddress: string;
  lpMint: string;
  suppressedSalvorWallet: string;
  poolRegistryPda: string;
  claimRecordPda: string;
  claimedAmountLamports: string;
  claimedLpBalance: string;
  claimedAtSlot: string;
  claimedAtTsSec: string;
  inventoryDigest: string;
}

function deterministicPubkey(label: string): PublicKey {
  const digest = createHash("sha256").update(`gy-d6-a-6-10-drill:${label}`).digest();
  return new PublicKey(digest);
}

function writeU64LE(buf: Buffer, offset: number, value: bigint): number {
  buf.writeBigUInt64LE(value, offset);
  return offset + 8;
}

function writeI64LE(buf: Buffer, offset: number, value: bigint): number {
  buf.writeBigInt64LE(value, offset);
  return offset + 8;
}

function encodePoolRegistry(params: {
  ammProgramId: PublicKey;
  poolAddress: PublicKey;
  salvor: PublicKey;
  merkleRoot: Uint8Array;
  lpTotalSupply: bigint;
  lpHolderPoolTotal: bigint;
  lpHolderPoolClaimed: bigint;
  salvagedAtSlot: bigint;
  salvagedAtTs: bigint;
  bump: number;
}): Buffer {
  // 8 (disc) + 32*4 (pubkeys + root) + 8*5 (u64/i64 fields) + 1 (bump) = 177 bytes
  const buf = Buffer.alloc(177);
  let o = 0;
  Buffer.from(AccountDisc.PoolRegistry).copy(buf, o);
  o += 8;
  params.ammProgramId.toBuffer().copy(buf, o);
  o += 32;
  params.poolAddress.toBuffer().copy(buf, o);
  o += 32;
  params.salvor.toBuffer().copy(buf, o);
  o += 32;
  Buffer.from(params.merkleRoot).copy(buf, o);
  o += 32;
  o = writeU64LE(buf, o, params.lpTotalSupply);
  o = writeU64LE(buf, o, params.lpHolderPoolTotal);
  o = writeU64LE(buf, o, params.lpHolderPoolClaimed);
  o = writeU64LE(buf, o, params.salvagedAtSlot);
  o = writeI64LE(buf, o, params.salvagedAtTs);
  buf.writeUInt8(params.bump, o);
  return buf;
}

function encodeClaimRecord(params: {
  poolAddress: PublicKey;
  lpHolder: PublicKey;
  amountLamports: bigint;
  lpBalanceAtSnapshot: bigint;
  claimedAtSlot: bigint;
  claimedAtTs: bigint;
  bump: number;
}): Buffer {
  // 8 (disc) + 32*2 (pool + holder) + 8*4 (u64/i64 fields) + 1 (bump) = 105 bytes
  const buf = Buffer.alloc(105);
  let o = 0;
  Buffer.from(AccountDisc.ClaimRecord).copy(buf, o);
  o += 8;
  params.poolAddress.toBuffer().copy(buf, o);
  o += 32;
  params.lpHolder.toBuffer().copy(buf, o);
  o += 32;
  o = writeU64LE(buf, o, params.amountLamports);
  o = writeU64LE(buf, o, params.lpBalanceAtSnapshot);
  o = writeU64LE(buf, o, params.claimedAtSlot);
  o = writeI64LE(buf, o, params.claimedAtTs);
  buf.writeUInt8(params.bump, o);
  return buf;
}

function validatorAccountJson(pubkey: string, owner: string, data: Buffer) {
  return {
    pubkey,
    account: {
      lamports: 10_000_000,
      data: [data.toString("base64"), "base64"],
      owner,
      executable: false,
      rentEpoch: 0,
      space: data.length,
    },
  };
}

function prepareAccounts(outDir: string): void {
  mkdirSync(outDir, { recursive: true });

  const gravevaultProgramId = deterministicPubkey("gravevault-program");
  const expectedAmmProgramId = deterministicPubkey("amm-program");
  const poolAddress = deterministicPubkey("pool");
  const lpMint = deterministicPubkey("lp-mint");
  const suppressedSalvorWallet = deterministicPubkey("suppressed-salvor-wallet");
  const merkleRoot = createHash("sha256").update("gy-d6-a-6-10-merkle-root").digest();

  const { claimRecordPda, poolRegistryPda } = deriveObservationPdas(
    gravevaultProgramId.toBase58(),
    poolAddress.toBase58(),
    suppressedSalvorWallet.toBase58(),
  );

  const claimedAmountLamports = 250_000_000n;
  const claimedLpBalance = 1_000_000n;
  const claimedAtSlot = 1n;
  const claimedAtTsSec = BigInt(Math.floor(Date.now() / 1000) - 10);

  const poolRegistryBytes = encodePoolRegistry({
    ammProgramId: expectedAmmProgramId,
    poolAddress,
    salvor: suppressedSalvorWallet,
    merkleRoot,
    lpTotalSupply: 10_000_000n,
    lpHolderPoolTotal: 1_000_000_000n,
    lpHolderPoolClaimed: claimedAmountLamports,
    salvagedAtSlot: 1n,
    salvagedAtTs: claimedAtTsSec - 60n,
    bump: 254,
  });
  // Self-check round-trip with the real SDK decoder before writing.
  const decodedReg = decodePoolRegistry(poolRegistryBytes);
  if (decodedReg.poolAddress.toBase58() !== poolAddress.toBase58()) {
    throw new Error("PoolRegistry round-trip verification failed");
  }

  const claimRecordBytes = encodeClaimRecord({
    poolAddress,
    lpHolder: suppressedSalvorWallet,
    amountLamports: claimedAmountLamports,
    lpBalanceAtSnapshot: claimedLpBalance,
    claimedAtSlot,
    claimedAtTs: claimedAtTsSec,
    bump: 253,
  });
  const decodedClaim = decodeClaimRecord(claimRecordBytes);
  if (
    decodedClaim.lpHolder.toBase58() !== suppressedSalvorWallet.toBase58() ||
    decodedClaim.amountLamports !== claimedAmountLamports
  ) {
    throw new Error("ClaimRecord round-trip verification failed");
  }

  const syntheticInventoryDoc = {
    schema: INVENTORY_SCHEMA_ID,
    version: 1,
    scope: {
      cluster: "devnet",
      pool_address: poolAddress.toBase58(),
      lp_mint: lpMint.toBase58(),
      gravevault_program_id: gravevaultProgramId.toBase58(),
      expected_amm_program_id: expectedAmmProgramId.toBase58(),
    },
    wallets: [
      {
        wallet: suppressedSalvorWallet.toBase58(),
        label: "drill-suppressed-salvor-1",
        role: "executor",
        added_in_version: 1,
      },
    ],
    attestation: {
      text: D6_COMPLETENESS_ATTESTATION_TEXT,
      effective_date: new Date().toISOString().slice(0, 10),
    },
    approval_reference: "DRILL-ONLY-D6-A-6.10",
  };
  const inventoryDigest = canonicalDigest(syntheticInventoryDoc);

  writeFileSync(
    join(outDir, "pool-registry.json"),
    JSON.stringify(
      validatorAccountJson(poolRegistryPda, gravevaultProgramId.toBase58(), poolRegistryBytes),
      null,
      2,
    ),
  );
  writeFileSync(
    join(outDir, "claim-record.json"),
    JSON.stringify(
      validatorAccountJson(claimRecordPda, gravevaultProgramId.toBase58(), claimRecordBytes),
      null,
      2,
    ),
  );

  const manifest: DrillManifest = {
    drillId: "D6-A-6.10",
    gravevaultProgramId: gravevaultProgramId.toBase58(),
    expectedAmmProgramId: expectedAmmProgramId.toBase58(),
    poolAddress: poolAddress.toBase58(),
    lpMint: lpMint.toBase58(),
    suppressedSalvorWallet: suppressedSalvorWallet.toBase58(),
    poolRegistryPda,
    claimRecordPda,
    claimedAmountLamports: claimedAmountLamports.toString(),
    claimedLpBalance: claimedLpBalance.toString(),
    claimedAtSlot: claimedAtSlot.toString(),
    claimedAtTsSec: claimedAtTsSec.toString(),
    inventoryDigest,
  };
  writeFileSync(join(outDir, "drill-manifest.json"), JSON.stringify(manifest, null, 2));
  console.log(
    JSON.stringify({
      stage: "prepare-accounts",
      poolRegistryPda,
      claimRecordPda,
      suppressedSalvorWallet: manifest.suppressedSalvorWallet,
      inventoryDigest,
    }),
  );
}

async function runDrill(manifestPath: string, reportPath: string): Promise<void> {
  const rpcUrlStr = process.env.DRILL_RPC_URL ?? "http://127.0.0.1:8899";
  const dbUrl = process.env.DRILL_DATABASE_URL ?? process.env.GY_TEST_DATABASE_URL;
  if (!dbUrl) {
    throw new Error("DRILL_DATABASE_URL (or GY_TEST_DATABASE_URL) is required for D6-A-6.10 drill");
  }

  // 1. Copy-contract assertion: suppression never claims on-chain prevention.
  if (!SALVOR_SUPPRESSION_NOTE.includes("Console-side control, not on-chain enforcement")) {
    throw new Error("SALVOR_SUPPRESSION_NOTE violates D6-A-6.10 copy contract");
  }

  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as DrillManifest;
  const rpcUrl = new URL(rpcUrlStr);
  const primaryRpc = httpRpcAdapter({ url: rpcUrl });
  const secondaryRpc = httpRpcAdapter({ url: rpcUrl });

  // 2. Query live local-fork validator identity + finalized slot.
  const liveGenesisHash = await primaryRpc.getGenesisHash();
  const liveFinalizedSlot = await primaryRpc.getSlotFinalized();
  if (liveFinalizedSlot < 0) {
    throw new Error(`Unexpected finalized slot from local-fork validator: ${liveFinalizedSlot}`);
  }

  const config: D6ObservationConfig = {
    cluster: "devnet",
    expectedGenesisHash: liveGenesisHash,
    gravevaultProgramId: manifest.gravevaultProgramId,
    expectedAmmProgramId: manifest.expectedAmmProgramId,
    poolAddress: manifest.poolAddress,
    lpMint: manifest.lpMint,
    rpcPrimaryUrl: rpcUrl,
    rpcSecondaryUrl: rpcUrl,
    providerIndependenceRef: "DRILL-ONLY-LOCAL-FORK-INDEPENDENCE",
    d5AcceptanceRef: "GY-D5-ACCEPTANCE-2026-12-16-49812064947",
  };

  // Explicit drill-only synthetic independence fixture so dual-provider
  // authoritative classification can be exercised end-to-end against a single
  // local-fork CI runner without modifying src/lib/gy/d6/ fail-closed checks.
  const drillIndependence: D6IndependenceRecord = {
    primary: {
      organization: "drill-local-fork-primary",
      administrativeControl: "drill-primary-admin",
      upstreamInfrastructure: "drill-primary-local-fork-node",
      upstreamDisclosure: "disclosed",
      sharedDependencies: [],
    },
    secondary: {
      organization: "drill-local-fork-secondary",
      administrativeControl: "drill-secondary-admin",
      upstreamInfrastructure: "drill-secondary-local-fork-node",
      upstreamDisclosure: "disclosed",
      sharedDependencies: [],
    },
  };

  const nowMs = Date.now();
  const clock = () => nowMs;

  // 3. Live read-only observation against the running local-fork validator.
  const obsRun = await observeWalletClaimEvidence({
    config,
    wallet: manifest.suppressedSalvorWallet,
    providers: [
      { role: "primary", rpc: primaryRpc, providerId: "local-fork-primary" },
      { role: "secondary", rpc: secondaryRpc, providerId: "local-fork-secondary" },
    ],
    independenceResolver: async () => drillIndependence,
    inventoryId: manifest.inventoryDigest,
    clock,
  });

  if (obsRun.aborted !== null) {
    throw new Error(`Observation aborted unexpectedly: ${obsRun.aborted.reasonCode} (${obsRun.aborted.detail})`);
  }
  const presentRows = obsRun.observations.filter(
    (r) =>
      r.responseStatus === "ok" &&
      r.claimEvidence === "record-present" &&
      r.record !== null &&
      r.record.ownerMatches &&
      r.record.discriminatorOk &&
      r.record.decodedOk &&
      r.record.poolFieldMatches === true &&
      r.record.holderFieldMatches === true,
  );
  if (presentRows.length !== 2) {
    throw new Error(
      `Expected 2 validated record-present observations from local fork, got ${presentRows.length}`,
    );
  }

  // 4. Two-dimension classification (F1: artifact reconciliation intentionally
  //    unavailable -> direct on-chain claim MUST still classify `claimed`).
  const cls = composeClassification({
    run: obsRun,
    reconciliation: null,
    inventory: {
      status: "approved",
      inventoryId: manifest.inventoryDigest,
      version: 1,
      membership: "current",
      scopeMatch: true,
    },
    clock,
  });

  if (cls.classification !== "claimed" || cls.evidenceClass !== "authoritative") {
    throw new Error(
      `Expected authoritative 'claimed' classification, got classification=${cls.classification} evidenceClass=${cls.evidenceClass}`,
    );
  }

  // 5. Real PostgreSQL persistence + atomic claimed-detection CRITICAL alert.
  const store = createD6Store(dbUrl);
  try {
    await store.applyMigrations();

    const runId = randomUUID();
    const runKey = `on_demand:${new Date(nowMs).toISOString().slice(0, 16)}:drill-d6-a-6-10:${runId.slice(0, 8)}`;
    await store.registerRun({
      runId,
      runKind: "on_demand",
      runKey,
      triggerContext: { drill: "D6-A-6.10", cluster: "local-fork" },
      startedAt: new Date(nowMs),
      softwareVersion: "d6-a-6-10-drill",
      cluster: "devnet",
      genesisHash: liveGenesisHash,
    });

    const obsInserts: D6ObservationInsert[] = obsRun.observations.map((row) => {
      const rec = row.record;
      const validRec =
        rec !== null &&
        rec.ownerMatches &&
        rec.discriminatorOk &&
        rec.decodedOk &&
        rec.poolFieldMatches === true &&
        rec.holderFieldMatches === true;
      return {
        runId,
        wallet: row.wallet,
        providerId: row.providerId,
        providerRole: row.role,
        attemptNo: 1,
        purpose: "on_demand",
        evidenceClass: row.evidenceClass,
        commitment: row.commitment,
        rpcMethod: row.sharedBatch ? "get_multiple_accounts" : "get_account_info",
        batchSharedContext: row.sharedBatch,
        referenceSlot: row.probeSlot !== null ? BigInt(row.probeSlot) : null,
        minContextSlot: row.minContextSlot !== null ? BigInt(row.minContextSlot) : null,
        contextSlot: row.contextSlot !== null ? BigInt(row.contextSlot) : null,
        responseStatus: row.responseStatus,
        errorCode: row.reasonCode,
        errorDetail: row.reasonDetail,
        claimRecordPda: manifest.claimRecordPda,
        claimRecordPresent: row.claimEvidence === "record-present",
        claimRecordOwnerValid: rec ? rec.ownerMatches : null,
        claimRecordDiscriminatorValid: rec ? rec.discriminatorOk : null,
        claimRecordData: validRec
          ? {
              pool_address: manifest.poolAddress,
              lp_holder: manifest.suppressedSalvorWallet,
              amount_lamports: rec.amountLamports,
              lp_balance_at_snapshot: rec.lpBalanceAtSnapshot,
              claimed_at_slot: rec.claimedAtSlot,
              claimed_at_ts: rec.claimedAtTs,
            }
          : null,
        claimedAtSlot: rec?.claimedAtSlot ? BigInt(rec.claimedAtSlot) : null,
        claimedAtTs: rec?.claimedAtTs ? BigInt(rec.claimedAtTs) : null,
        recordAnomaly: (rec?.anomalies.length ?? 0) > 0,
        recordAnomalyDetail: rec && rec.anomalies.length > 0 ? rec.anomalies.join("; ") : null,
        poolRegistryPresent: row.registry ? row.registry.found : null,
        poolRegistryAmmProgramId: row.registry?.decoded?.ammProgramId ?? null,
        artifactSha256: null,
        artifactStatus: "unavailable",
        leafPresent: null,
        proofVerified: null,
        genesisHash: row.genesisHash,
        gravevaultProgramId: manifest.gravevaultProgramId,
        expectedAmmProgramId: manifest.expectedAmmProgramId,
        identityOk: row.genesisStatus === "verified",
        inventoryId: manifest.inventoryDigest,
        inventoryStatus: "approved",
        observedAt: new Date(row.observedAtUnixMs),
      };
    });

    const claimRecordSlot = BigInt(manifest.claimedAtSlot);
    const plannedAlerts = planWalletAlerts(
      {
        wallet: manifest.suppressedSalvorWallet,
        runId,
        clsId: null,
        classification: "claimed",
        authoritative: true,
        claimEvidence: "record-present",
        artifactReconciliation: "unavailable",
        artifactSha256: null,
        reasonCode: cls.reasonCode,
        disagreement: cls.disagreement,
        governingProviderId: "local-fork-primary",
        transitionedToClaimed: true,
        claimRecordSlot,
        unverifiedStreak: null,
        disagreementStreak: null,
      },
      nowMs,
    );

    const clsInsert: D6ClassificationInsert = {
      runId,
      wallet: manifest.suppressedSalvorWallet,
      classification: "claimed",
      claimEvidence: "record-present",
      artifactReconciliation: "unavailable",
      authoritative: true,
      reasonCode: cls.reasonCode,
      reasonDetail: cls.reasonDetail,
      claimObsIndex: 0,
      reconObsIndex: null,
      governingAttemptNo: 1,
      disagreement: cls.disagreement,
      disagreementDetail: null,
      governingContextSlot:
        cls.governingContextSlot !== null ? BigInt(cls.governingContextSlot) : null,
      composedAt: new Date(nowMs),
    };

    const writeRes = await store.persistWalletEvidence({
      runId,
      wallet: manifest.suppressedSalvorWallet,
      purpose: "on_demand",
      observations: obsInserts,
      classification: clsInsert,
      transition: {
        wallet: manifest.suppressedSalvorWallet,
        poolAddress: manifest.poolAddress,
        cluster: "devnet",
        inventoryId: manifest.inventoryDigest,
        newClassification: "claimed",
        newReasonCode: cls.reasonCode,
        claimedRecordSlot: claimRecordSlot,
        claimedAtTsSec: BigInt(manifest.claimedAtTsSec),
        composedAtMs: nowMs,
        recordedFrom: "on_demand",
      },
      alerts: plannedAlerts,
    });

    if (!writeRes.classificationInserted || !writeRes.transitionInserted) {
      throw new Error(
        `Expected classification and transition to persist (classificationInserted=${writeRes.classificationInserted}, transitionInserted=${writeRes.transitionInserted}, refusal=${writeRes.transitionRefusal})`,
      );
    }

    await store.completeRun(runId, {
      outcome: "completed",
      finishedAt: new Date(),
      inventoryId: manifest.inventoryDigest,
      inventoryStatus: "approved",
      artifactStatus: "unavailable",
      d5AcceptanceRef: "GY-D5-ACCEPTANCE-2026-12-16-49812064947",
      freshnessAssurance: "relative-only",
      providerIndependenceRef: "DRILL-ONLY-LOCAL-FORK-INDEPENDENCE",
      genesisHash: liveGenesisHash,
    });

    // Ensure alert store is queryable too.
    const alertStore = createD6AlertStore(store.sql);
    const reader = createD6WatchlistReader(store.sql);
    const snap = await reader.snapshot();

    const walletRow = snap.wallets.find((w) => w.wallet === manifest.suppressedSalvorWallet);
    const criticalAlert = snap.alerts.find(
      (a) =>
        a.wallet === manifest.suppressedSalvorWallet &&
        a.kind === "claimed-detection" &&
        a.priority === "critical",
    );

    if (!walletRow || walletRow.classification !== "claimed" || !walletRow.authoritative) {
      throw new Error("Watchlist readback did not return authoritative 'claimed' row");
    }
    if (!criticalAlert) {
      throw new Error("Watchlist readback did not return critical 'claimed-detection' alert");
    }
    if (criticalAlert.acknowledgedBy !== null) {
      throw new Error("Machine persistence must never populate human acknowledgedBy");
    }
    // Verify direct alertStore lookup against live PostgreSQL schema.
    const persistedAlert = await alertStore.getAlertByKey(criticalAlert.alertKey);
    if (!persistedAlert || persistedAlert.priority !== "critical") {
      throw new Error("Expected persisted critical alert via alertStore.getAlertByKey");
    }

    const report = {
      drill_id: "D6-A-6.10",
      verdict: "PASS",
      executed_at_utc: new Date().toISOString(),
      validator_genesis_hash: liveGenesisHash,
      validator_finalized_slot: liveFinalizedSlot,
      suppressed_salvor_wallet: manifest.suppressedSalvorWallet,
      pool_registry_pda: manifest.poolRegistryPda,
      claim_record_pda: manifest.claimRecordPda,
      claimed_amount_lamports: manifest.claimedAmountLamports,
      suppression_note_verified: true,
      suppression_note: SALVOR_SUPPRESSION_NOTE,
      observation_provider_count: presentRows.length,
      classification: walletRow.classification,
      classification_authoritative: walletRow.authoritative,
      artifact_reconciliation: walletRow.artifactReconciliation,
      transition_recorded: writeRes.transitionInserted,
      alert_kind: criticalAlert.kind,
      alert_priority: criticalAlert.priority,
      alert_key: criticalAlert.alertKey,
      human_acknowledged_by: criticalAlert.acknowledgedBy,
      d5_acceptance_ref_bound: "GY-D5-ACCEPTANCE-2026-12-16-49812064947",
      actionability_gate_state: "OFF",
      caveats: [
        "Executed against a live local solana-test-validator fork and PostgreSQL 17 service container with synthetic drill pubkeys.",
        "Zero Mainnet RPC calls; GY_CLAIMS_ACTIONABILITY_GATE remains OFF; does not substitute for owner-supplied production inputs.",
      ],
    };

    writeFileSync(reportPath, JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await store.close();
  }
}

async function main(): Promise<void> {
  const [mode, arg1, arg2] = process.argv.slice(2);
  if (mode === "--prepare-accounts" && arg1) {
    prepareAccounts(arg1);
    return;
  }
  if (mode === "--run-drill" && arg1 && arg2) {
    await runDrill(arg1, arg2);
    return;
  }
  console.error(
    "Usage:\n" +
      "  bun run tools/d6-a-6-10-local-fork-drill.ts --prepare-accounts <dir>\n" +
      "  bun run tools/d6-a-6-10-local-fork-drill.ts --run-drill <manifest.json> <report.json>",
  );
  process.exit(2);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
