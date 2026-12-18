/// <reference types="bun-types" />
import { describe, test, expect } from "bun:test";
import { createHash } from "node:crypto";
import { PublicKey } from "@solana/web3.js";

import {
  D6_COMPLETENESS_ATTESTATION_TEXT,
  INVENTORY_SCHEMA_ID,
  canonicalDigest,
} from "../d6/inventory";
import { RETIRED_PROGRAM_IDS } from "../data";
import {
  CANONICAL_D5_ACCEPTANCE_REF,
  parseDotEnv,
  validateStagedOwnerInputs,
} from "../../../../tools/d6-stage-owner-inputs";

function pk(seed: string): string {
  return new PublicKey(createHash("sha256").update(`b2-staging-test:${seed}`).digest()).toBase58();
}

const GRAVEVAULT = pk("gravevault");
const AMM = pk("amm");
const POOL = pk("pool");
const LP_MINT = pk("lp-mint");
const SALVOR_1 = pk("salvor-1");

function buildValidInventory() {
  return {
    schema: INVENTORY_SCHEMA_ID,
    version: 1,
    scope: {
      cluster: "devnet",
      pool_address: POOL,
      lp_mint: LP_MINT,
      gravevault_program_id: GRAVEVAULT,
      expected_amm_program_id: AMM,
    },
    wallets: [
      {
        wallet: SALVOR_1,
        label: "salvor-executor-1",
        role: "executor",
        added_in_version: 1,
      },
    ],
    attestation: {
      text: D6_COMPLETENESS_ATTESTATION_TEXT,
      effective_date: "2026-12-17",
    },
    approval_reference: "GY-D6-ODR-001",
  };
}

function buildValidEnv(digest: string): Record<string, string> {
  return {
    GY_CLAIMS_ACTIONABILITY_GATE: "off",
    GY_D6_D5_ACCEPTANCE_REF: CANONICAL_D5_ACCEPTANCE_REF,
    GY_D6_CLUSTER: "devnet",
    GY_D6_GRAVEVAULT_PROGRAM_ID: GRAVEVAULT,
    GY_D6_EXPECTED_AMM_PROGRAM_ID: AMM,
    GY_D6_POOL_ADDRESS: POOL,
    GY_D6_LP_MINT: LP_MINT,
    GY_D6_RPC_PRIMARY_URL: "https://rpc.example.invalid",
    GY_D6_APPROVER_ALLOWLIST: "sethoshi18",
    GY_D6_INVENTORY_DIGEST: digest,
    GY_D6_INVENTORY_GITHUB_REPO: "GraveYield/graveyield-console",
    GY_D6_INVENTORY_PATH: "config/d6/salvor-inventory.v1.json",
    GY_D6_INVENTORY_DECISION_RECORD_REPO: "GraveYield/salvor-bots",
    GY_D6_INVENTORY_SCOPE_CLUSTER: "devnet",
    GY_D6_INVENTORY_SCOPE_POOL_ADDRESS: POOL,
    GY_D6_INVENTORY_SCOPE_LP_MINT: LP_MINT,
    GY_D6_INVENTORY_SCOPE_GRAVEVAULT_PROGRAM_ID: GRAVEVAULT,
    GY_D6_INVENTORY_SCOPE_EXPECTED_AMM_PROGRAM_ID: AMM,
  };
}

describe("Track 2 / B2 — owner activation input staging validator", () => {
  test("accepts valid inventory + GY_D6_* bound to canonical D5 ref with gate OFF", () => {
    const doc = buildValidInventory();
    const digest = canonicalDigest(doc);
    const res = validateStagedOwnerInputs(JSON.stringify(doc), buildValidEnv(digest));
    expect(res.ok).toBe(true);
    expect(res.errors).toEqual([]);
    expect(res.canonicalDigest).toBe(digest);
    expect(res.walletCount).toBe(1);
    expect(res.emptyWalletList).toBe(false);
    // OD-2 remains UNVERIFIED -> warning emitted when provider independence ref is unset
    expect(res.warnings.some((w) => w.includes("GY_D6_PROVIDER_INDEPENDENCE_REF"))).toBe(true);
  });

  test("rejects GY_CLAIMS_ACTIONABILITY_GATE=on during B2 staging", () => {
    const doc = buildValidInventory();
    const digest = canonicalDigest(doc);
    const env = { ...buildValidEnv(digest), GY_CLAIMS_ACTIONABILITY_GATE: "on" };
    const res = validateStagedOwnerInputs(JSON.stringify(doc), env);
    expect(res.ok).toBe(false);
    expect(res.errors.some((e) => e.includes("GY_CLAIMS_ACTIONABILITY_GATE"))).toBe(true);
  });

  test("rejects missing or wrong GY_D6_D5_ACCEPTANCE_REF", () => {
    const doc = buildValidInventory();
    const digest = canonicalDigest(doc);
    const env = { ...buildValidEnv(digest), GY_D6_D5_ACCEPTANCE_REF: "GY-D5-WRONG" };
    const res = validateStagedOwnerInputs(JSON.stringify(doc), env);
    expect(res.ok).toBe(false);
    expect(res.errors.some((e) => e.includes("GY_D6_D5_ACCEPTANCE_REF"))).toBe(true);
  });

  test("rejects digest mismatch between inventory and GY_D6_INVENTORY_DIGEST", () => {
    const doc = buildValidInventory();
    const res = validateStagedOwnerInputs(JSON.stringify(doc), buildValidEnv("0".repeat(64)));
    expect(res.ok).toBe(false);
    expect(res.errors.some((e) => e.includes("GY_D6_INVENTORY_DIGEST mismatch"))).toBe(true);
  });

  test("rejects retired GraveVault program IDs", () => {
    const doc = buildValidInventory();
    doc.scope.gravevault_program_id = RETIRED_PROGRAM_IDS.ns2.graveVault;
    const digest = canonicalDigest(doc);
    const env = {
      ...buildValidEnv(digest),
      GY_D6_GRAVEVAULT_PROGRAM_ID: RETIRED_PROGRAM_IDS.ns2.graveVault,
      GY_D6_INVENTORY_SCOPE_GRAVEVAULT_PROGRAM_ID: RETIRED_PROGRAM_IDS.ns2.graveVault,
    };
    const res = validateStagedOwnerInputs(JSON.stringify(doc), env);
    expect(res.ok).toBe(false);
    expect(res.errors.some((e) => e.includes("RETIRED"))).toBe(true);
  });

  test("rejects uppercase GY_CLAIMS_ACTIONABILITY_GATE=OFF (matches claimsGate strict lowercase contract)", () => {
    const doc = buildValidInventory();
    const digest = canonicalDigest(doc);
    const env = { ...buildValidEnv(digest), GY_CLAIMS_ACTIONABILITY_GATE: "OFF" };
    const res = validateStagedOwnerInputs(JSON.stringify(doc), env);
    expect(res.ok).toBe(false);
    expect(res.errors.some((e) => e.includes("GY_CLAIMS_ACTIONABILITY_GATE"))).toBe(true);
  });

  test("rejects empty GY_D6_APPROVER_ALLOWLIST even when digest is set", () => {
    const doc = buildValidInventory();
    const digest = canonicalDigest(doc);
    const env = { ...buildValidEnv(digest), GY_D6_APPROVER_ALLOWLIST: "" };
    const res = validateStagedOwnerInputs(JSON.stringify(doc), env);
    expect(res.ok).toBe(false);
    expect(res.errors.some((e) => e.includes("GY_D6_APPROVER_ALLOWLIST"))).toBe(true);
  });

  test("rejects missing or mismatched GY_D6_INVENTORY_SCOPE_* values", () => {
    const doc = buildValidInventory();
    const digest = canonicalDigest(doc);

    const missingPool = { ...buildValidEnv(digest), GY_D6_INVENTORY_SCOPE_POOL_ADDRESS: "" };
    const resMissing = validateStagedOwnerInputs(JSON.stringify(doc), missingPool);
    expect(resMissing.ok).toBe(false);
    expect(resMissing.errors.some((e) => e.includes("GY_D6_INVENTORY_SCOPE_POOL_ADDRESS"))).toBe(true);

    const mismatchedPool = { ...buildValidEnv(digest), GY_D6_INVENTORY_SCOPE_POOL_ADDRESS: pk("other-pool") };
    const resMismatch = validateStagedOwnerInputs(JSON.stringify(doc), mismatchedPool);
    expect(resMismatch.ok).toBe(false);
    expect(resMismatch.errors.some((e) => e.includes("GY_D6_INVENTORY_SCOPE_POOL_ADDRESS"))).toBe(true);
  });

  test("parseDotEnv strips comments, blank lines, export prefix, and matching quotes", () => {
    const parsed = parseDotEnv(
      [
        "# comment",
        "",
        'GY_CLAIMS_ACTIONABILITY_GATE="off"',
        `export GY_D6_D5_ACCEPTANCE_REF='${CANONICAL_D5_ACCEPTANCE_REF}'`,
        "GY_D6_CLUSTER=devnet",
      ].join("\n"),
    );
    expect(parsed.GY_CLAIMS_ACTIONABILITY_GATE).toBe("off");
    expect(parsed.GY_D6_D5_ACCEPTANCE_REF).toBe(CANONICAL_D5_ACCEPTANCE_REF);
    expect(parsed.GY_D6_CLUSTER).toBe("devnet");
  });
});
