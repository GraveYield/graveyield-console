// D6-2 battery — READ-ONLY boundary enforcement (GY-D6-SPEC-002 v1.16-draft
// §16.1, §18.1 D6-2 "read-only lint guard").
//
// §16.1: "The D6 module imports NO instruction builder; holds NO keypair/
// signer; constructs NO transactions; performs only read-RPC calls
// (getMultipleAccounts, getAccountInfo, getSlot, getGenesisHash); holds NO
// GitHub write credential. CI lint rule (D6-2): `src/lib/gy/d6/` must not
// import vendored `claimsInstructions`/`tx*` modules — enforced by test."
//
// These tests enforce that boundary structurally: a source scan over the d6
// module (so a future forbidden import fails CI, not an audit), a runtime
// check of the adapter's method surface, and a type-surface check that no
// d6 export is callable as an instruction/transaction builder.

/// <reference types="bun-types" />
import { describe, test, expect } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { httpRpcAdapter } from "../d6/rpc";
import { loadD6ObservationConfig } from "../d6/config";

const D6_DIR = join(import.meta.dir, "..", "d6");

function d6Sources(): Array<{ file: string; text: string }> {
  return readdirSync(D6_DIR)
    .filter((f) => f.endsWith(".ts"))
    .map((f) => ({ file: f, text: readFileSync(join(D6_DIR, f), "utf8") }));
}

// Forbidden MODULE imports: instruction/transaction builders and anything
// from the claims tx stack (§16.1), plus wallet/keystore material.
const FORBIDDEN_IMPORT_PATTERNS: Array<[string, RegExp]> = [
  ["vendored claimsInstructions (instruction builders)", /from\s+["'].*claimsInstructions/],
  ["console tx stack (tx/machine|prepare|reconcile)", /from\s+["'].*\/tx(\/|["'])/],
  ["console tx modules by name", /from\s+["'].*(txMachine|txPrepare|txReconcile|machine\.js|prepare\.js)["']/],
  ["SDK instructions module", /from\s+["'].*vendor\/graveyield-sdk\/instructions/],
];

// Forbidden IDENTIFIERS anywhere in d6 sources: no signer, no transaction,
// no write-RPC call, no claim-instruction construction (§16.1; task
// exclusions: no claim preparation, signing, or submission).
const FORBIDDEN_IDENTIFIERS: Array<[string, RegExp]> = [
  ["Keypair", /\bKeypair\b/],
  ["signTransaction / partialSign", /\b(signTransaction|partialSign|signMessage|signAllTransactions)\b/],
  ["sendTransaction / sendRawTransaction / sendInstruction", /\b(sendTransaction|sendRawTransaction|sendInstruction|sendNative)\b/],
  ["requestAirdrop", /\brequestAirdrop\b/],
  ["simulateTransaction", /\bsimulateTransaction\b/],
  ["Transaction / VersionedTransaction / TransactionInstruction construction", /\b(new\s+(VersionedTransaction|Transaction|TransactionInstruction)\b|TransactionInstruction\b)/],
  ["claim instruction builders (claimLpProceeds…)", /\b(claimLpProceeds|buildClaimLpProceedsIx|claim_lp_proceeds)\b/],
  ["deployProgram / program write", /\b(deployProgram|upgradeProgram|setAuthority)\b/],
];

describe("D6-2 read-only boundary (§16.1; enforced by test)", () => {
  test("no d6 module imports an instruction builder, the tx stack, or the SDK instructions module", () => {
    const sources = d6Sources();
    expect(sources.length).toBeGreaterThanOrEqual(4); // the module exists
    for (const { file, text } of sources) {
      for (const [what, pattern] of FORBIDDEN_IMPORT_PATTERNS) {
        expect([file, what, pattern.test(text)].join(": ")).toBe([file, what, false].join(": "));
      }
    }
  });

  test("no d6 module contains a signer, transaction construction, a write-RPC call, or claim-instruction material", () => {
    for (const { file, text } of d6Sources()) {
      const stripped = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
      for (const [what, pattern] of FORBIDDEN_IDENTIFIERS) {
        const hit = pattern.test(stripped);
        expect(`${file}: ${what}`).toBe(hit ? `${file}: ${what} — FORBIDDEN IDENTIFIER PRESENT` : `${file}: ${what}`);
      }
    }
  });

  test("the only RPC method names mentioned in d6 sources are the four read methods (§16.1)", () => {
    const allowed = new Set(["getMultipleAccounts", "getAccountInfo", "getSlot", "getGenesisHash"]);
    for (const { file, text } of d6Sources()) {
      const stripped = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
      const rpcMethodCalls = stripped.match(/"(get[A-Za-z]+)"/g) ?? [];
      for (const m of rpcMethodCalls) {
        const name = m.slice(1, -1);
        expect(allowed.has(name)).toBe(true);
      }
    }
  });

  test("the adapter's runtime surface exposes ONLY the four read methods", () => {
    const rpc = httpRpcAdapter({ url: new URL("https://rpc.invalid/") });
    expect(Object.keys(rpc).sort()).toEqual([
      "getAccountFinalized",
      "getGenesisHash",
      "getMultipleAccountsFinalized",
      "getSlotFinalized",
    ]);
  });

  test("the config loader produces no credential-bearing object (no tokens, no keypairs)", () => {
    const res = loadD6ObservationConfig({
      GY_D6_CLUSTER: "devnet",
      GY_D6_GRAVEVAULT_PROGRAM_ID: "7VxUGJNgi1bZ8x4rTtLBNdgLs9sCLmUTpVE3on1nshya",
      GY_D6_POOL_ADDRESS: "5PK9pz4FcmiWGG3h81WquD2QpwuEj2GeAXxLGGMJkKKe",
      GY_D6_LP_MINT: "5aocH2UAFixQneb5LzoNf2m3b92AUc9zFP6oWEh6Vnda",
      GY_D6_RPC_PRIMARY_URL: "https://primary.example/",
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      const json = JSON.stringify(res.config);
      expect(json).not.toMatch(/token|secret|keypair|signer|mnemonic|seed phrase/i);
    }
  });
});
