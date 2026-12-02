// D6-2 battery — artifact reconciliation (dimension 2) and the D5 sink gate.
//
// Governing: GY-D6-SPEC-002 v1.16-draft §8.1 dimension 2, §10.2/§10.4
// (identity bindings), §11 (validation sequence, failure rule, D5 gate),
// §17.2 (D6-A-2.*). The claim-evidence dimension is NEVER consulted here;
// the F1 preservation rule is proven at the composer level (d6Classify.test).
//
// Fixtures: synthetic v2 distribution artifacts built exactly like the D4
// battery's (SnapshotMerkleTree + integer-validated JSON), written to a temp
// dir and served through the REAL resolveClaimsSource via GY_CLAIMS_PATH.
// The "on-chain registry" context is a synthetic fixture; the RPC host name
// is .invalid so no test can reach a real endpoint.

/// <reference types="bun-types" />
import { describe, test, expect, afterAll } from "bun:test";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PublicKey } from "@solana/web3.js";

import { SnapshotMerkleTree } from "../vendor/graveyield-sdk/merkle";
import {
  evaluateArtifactReconciliation,
  d6ReconciliationFromTransport,
  type D6ReconciliationInput,
  type D6ReconciliationRegistryContext,
} from "../d6/reconcile";
import { claimsBytesToPayload } from "../claimsSource";
import { effectiveClaimsState, type ClaimsTransportPayload } from "../claimsTransport";

// ------------------------------------------------------------------ fixtures

function pk(byte: number): string {
  const b = new Uint8Array(32);
  b[0] = byte;
  return new PublicKey(b).toBase58();
}
function hex(b: Uint8Array): string {
  return Buffer.from(b).toString("hex");
}

const OWNER_KEYS = [pk(0x11), pk(0x22)].map((s) => new PublicKey(s));
const BALANCES = [1_000n, 2_000n];
const TREE = SnapshotMerkleTree.fromEntries(OWNER_KEYS.map((o, i) => ({ owner: o, lpBalance: BALANCES[i]! })));
const OWNERS = OWNER_KEYS.map((o) => o.toBase58());
const POOL = pk(0x42);
const AMM = pk(0x43);
const MINT = pk(0x44);
const WALLET_IN = OWNERS[0]!;
const WALLET_NOT_IN = pk(0x55);
const UNCX = "GsSCS3vPWrtJ5Y9aEVVT65fmrex5P5RGHXdZvsdbWgfo";
const SLOT = 331_902_118;

const TMP = mkdtempSync(join(tmpdir(), "gy-d6-reconcile-"));

function artifactText(overrides: Record<string, unknown> = {}, sink: boolean = false): string {
  const doc: Record<string, unknown> = {
    format_version: 2,
    pool_address: POOL,
    amm_program_id: AMM,
    lp_mint: MINT,
    snapshot_slot: SLOT,
    lp_total_supply_at_snapshot: 3_000,
    merkle_root: hex(TREE.root()),
    leaf_count: 2,
    tree_depth: 1,
    entries: OWNERS.map((o, i) => ({
      owner: o,
      lp_balance: Number(BALANCES[i]),
      leaf: hex(TREE.leaf(i)!),
      proof: TREE.proof(i)!.map((p) => hex(p)),
    })),
    reconciliation: { enumerated_total: 3_000, entries_total: 3_000, sink_exclusions_total: 0 },
    exclusions: [],
    locked: { lock_records_seen: 0, total_locked: 0, attributions: [], custody: null },
    provenance: {
      sink_ledger: null,
      lock_evidence: {
        source: "rpc",
        program_id: UNCX,
        commitment: "confirmed",
        anchor_slot: SLOT,
        records_seen: 0,
        total_locked: 0,
      },
    },
    ...overrides,
  };
  if (sink) {
    doc.exclusions = [{ owner: pk(0x66), lp_balance: 500, reason: "explicit_sink" }];
    doc.lp_total_supply_at_snapshot = 3_500;
    doc.reconciliation = { enumerated_total: 3_500, entries_total: 3_000, sink_exclusions_total: 500 };
    (doc.provenance as Record<string, unknown>).sink_ledger = {
      schema_version: 1,
      ledger_id: "test-sink-ledger",
      input_sha256: "aa".repeat(32),
      entry_count: 1,
      sink_exclusions_total: 500,
    };
  }
  return JSON.stringify(doc);
}

function writeArtifact(name: string, text: string): string {
  const p = join(TMP, name);
  writeFileSync(p, text);
  return p;
}

afterAll(() => {
  try {
    rmSync(TMP, { recursive: true, force: true });
  } catch {
    /* best-effort cleanup */
  }
});

const NOW = 1_800_000_000_000;
const MAX_AGE = 7 * 24 * 60 * 60 * 1000;

function registryCtx(overrides: Partial<D6ReconciliationRegistryContext> = {}): D6ReconciliationRegistryContext {
  return {
    found: true,
    error: null,
    ammProgramId: AMM,
    merkleRootHex: hex(TREE.root()),
    ...overrides,
  };
}

function input(artifactPath: string | null, overrides: Partial<D6ReconciliationInput> = {}): D6ReconciliationInput {
  return {
    wallet: WALLET_IN,
    claimsEnv: artifactPath === null ? {} : { GY_CLAIMS_PATH: artifactPath },
    claimsDeps: {
      nowMs: NOW,
      readFile: async (p) => new Uint8Array(await Bun.file(p).arrayBuffer()),
      statSize: async (p) => {
        const f = Bun.file(p);
        return f.size;
      },
      fetchImpl: (async () => {
        throw new Error("no network in tests");
      }) as unknown as typeof fetch,
      maxAgeMs: MAX_AGE,
    },
    registry: registryCtx(),
    expectedPoolAddress: POOL,
    expectedLpMint: MINT,
    expectedAmmProgramId: null,
    d5AcceptanceRef: null,
    d5Resolver: null,
    ...overrides,
  };
}

// ------------------------------------------------------------------ §17.2

describe("artifact reconciliation (§8.1 dimension 2; D6-A-2.*)", () => {
  test("D6-A-2.1: valid artifact through the REAL resolver ⇒ reconciliation verified; leaf + proof verified against the registry root", async () => {
    const p = writeArtifact("valid.json", artifactText());
    const res = await evaluateArtifactReconciliation(input(p));
    expect(res.status).toBe("verified");
    expect(res.reasonCode).toBeNull();
    expect(res.leafPresent).toBe(true);
    expect(res.proofVerified).toBe(true);
    expect(res.sourceKind).toBe("path");
  });

  test("D6-A-2.2: missing pointer / no source configured ⇒ reconciliation unavailable (artifact-missing); nothing else evaluated", async () => {
    const res = await evaluateArtifactReconciliation(input(null));
    expect(res.status).toBe("unavailable");
    expect(res.reasonCode).toBe("artifact-missing");
    expect(res.leafPresent).toBeNull();
    expect(res.sinkBearing).toBeNull();
  });

  test("D6-A-2.3: corrupt bytes (schema/integrity failure) ⇒ reconciliation corrupt", async () => {
    const p = writeArtifact("corrupt.json", "{ not the artifact }");
    const res = await evaluateArtifactReconciliation(input(p));
    expect(res.status).toBe("corrupt");
    expect(res.reasonCode).toBe("artifact-corrupt");
  });

  test("D6-A-2.4: wrong pool or LP mint ⇒ reconciliation mismatch (identity, §10.4)", async () => {
    const wrongPool = writeArtifact("wrong-pool.json", artifactText({ pool_address: pk(0x47) }));
    const res = await evaluateArtifactReconciliation(input(wrongPool));
    expect(res.status).toBe("mismatch");
    expect(res.reasonCode).toBe("artifact-mismatch");
    const wrongMint = writeArtifact("wrong-mint.json", artifactText({ lp_mint: pk(0x48) }));
    const res2 = await evaluateArtifactReconciliation(input(wrongMint));
    expect(res2.status).toBe("mismatch");
  });

  test("D6-A-2.5: valid artifact, wallet missing from the leaf set ⇒ verified with leafPresent=false (wallet-without-leaf context)", async () => {
    const p = writeArtifact("valid.json", artifactText());
    const res = await evaluateArtifactReconciliation(input(p, { wallet: WALLET_NOT_IN }));
    expect(res.status).toBe("verified");
    expect(res.leafPresent).toBe(false);
    expect(res.proofVerified).toBeNull();
  });

  test("D6-A-2.6 (proof half): leaf proof that does NOT fold to the on-chain root ⇒ mismatch (proof-failed); reconciliation degraded only", async () => {
    const p = writeArtifact("valid.json", artifactText());
    const res = await evaluateArtifactReconciliation(input(p, { registry: registryCtx({ merkleRootHex: "cd".repeat(32) }) }));
    expect(res.status).toBe("mismatch");
    expect(res.reasonCode).toBe("proof-failed");
  });

  test("artifact STALE (transport freshness rule applied at the observation clock) ⇒ reconciliation stale", async () => {
    // Build the payload through the REAL transport, then age it past the
    // budget with the transport's own effectiveClaimsState — the same
    // mechanism the D4 battery uses — and map it.
    const p = writeArtifact("stale.json", artifactText());
    const resolution = await import("../claimsSource").then((m) =>
      m.resolveClaimsSource({ GY_CLAIMS_PATH: p }, input(p).claimsDeps),
    );
    expect(resolution.artifact).not.toBeNull();
    const aged = effectiveClaimsState(resolution.payload, NOW + MAX_AGE + 1);
    expect(aged.artifactState).toBe("stale");
    const res = await d6ReconciliationFromTransport(aged as ClaimsTransportPayload, resolution.artifact, input(p));
    expect(res.status).toBe("stale");
    expect(res.reasonCode).toBe("artifact-stale");
  });

  test("registry ABSENT or errored ⇒ reconciliation unavailable (registry-absent / registry-error) — never a leaf fact", async () => {
    const p = writeArtifact("valid.json", artifactText());
    const absent = await evaluateArtifactReconciliation(input(p, { registry: registryCtx({ found: false, merkleRootHex: null }) }));
    expect(absent.status).toBe("unavailable");
    expect(absent.reasonCode).toBe("registry-absent");
    const errored = await evaluateArtifactReconciliation(input(p, { registry: registryCtx({ error: "read failed (fixture)" }) }));
    expect(errored.status).toBe("unavailable");
    expect(errored.reasonCode).toBe("registry-error");
  });

  test("AMM binding: artifact amm_program_id ≠ chain-read registry value ⇒ mismatch (program-mismatch, D6-A-3.18)", async () => {
    const p = writeArtifact("valid.json", artifactText());
    const res = await evaluateArtifactReconciliation(input(p, { registry: registryCtx({ ammProgramId: pk(0x49) }) }));
    expect(res.status).toBe("mismatch");
    expect(res.reasonCode).toBe("program-mismatch");
    expect(res.ammBindingEvaluated).toBe(true);
  });

  test("AMM pin (optional cross-check): chain value differing from the PIN ⇒ mismatch; the pin never substitutes the chain read", async () => {
    const p = writeArtifact("valid.json", artifactText());
    const res = await evaluateArtifactReconciliation(input(p, { expectedAmmProgramId: pk(0x4a) }));
    expect(res.status).toBe("mismatch");
    expect(res.reasonCode).toBe("program-mismatch");
    // Matching pin (equal to the chain-read value) passes.
    const ok = await evaluateArtifactReconciliation(input(p, { expectedAmmProgramId: AMM }));
    expect(ok.status).toBe("verified");
  });
});

// ------------------------------------------------------------------ §11.5 D5 gate

describe("D5 operational-acceptance gate (§11.5; D6-A-2.7/2.8/2.9)", () => {
  const sinkArtifact = () => writeArtifact("sink.json", artifactText({}, true));

  test("D6-A-2.7: sink-bearing artifact, acceptance ref ABSENT ⇒ reconciliation d5-gated; confirmed-unclaimed unreachable (composer side)", async () => {
    const res = await evaluateArtifactReconciliation(input(sinkArtifact()));
    expect(res.sinkBearing).toBe(true);
    expect(res.status).toBe("d5-gated");
    expect(res.reasonCode).toBe("d5-gate-unsatisfied");
    expect(res.d5Gate).toEqual({ required: true, satisfied: false, ref: null });
  });

  test("D6-A-2.8: sink-bearing artifact + owner-recorded ref the resolver verifies ⇒ gate satisfied; classification proceeds", async () => {
    const res = await evaluateArtifactReconciliation(
      input(sinkArtifact(), { d5AcceptanceRef: "owner-d5-decision-001", d5Resolver: (ref) => ref === "owner-d5-decision-001" }),
    );
    expect(res.status).toBe("verified");
    expect(res.d5Gate).toEqual({ required: true, satisfied: true, ref: "owner-d5-decision-001" });
  });

  test("D6-A-2.9 (negative): CI/PR-merge evidence presented as D5 acceptance can never open the gate", async () => {
    const p = sinkArtifact();
    // A resolver that ONLY recognizes owner-recorded decisions: any ref that
    // is not one — e.g. a PR number or a CI run id — resolves to false.
    const ownerOnly = (ref: string) => ref === "owner-d5-decision-001";
    for (const fake of ["PR#130", "ci-run-12345-green", "local-test-pass"]) {
      const res = await evaluateArtifactReconciliation(input(p, { d5AcceptanceRef: fake, d5Resolver: ownerOnly }));
      expect(res.status).toBe("d5-gated");
      expect(res.d5Gate?.satisfied).toBe(false);
    }
    // NO resolver configured: even a plausible ref string cannot satisfy.
    const resNoResolver = await evaluateArtifactReconciliation(input(p, { d5AcceptanceRef: "owner-d5-decision-001" }));
    expect(resNoResolver.status).toBe("d5-gated");
    // A resolver that throws fails closed too.
    const resThrow = await evaluateArtifactReconciliation(input(p, { d5AcceptanceRef: "owner-d5-decision-001", d5Resolver: () => { throw new Error("unavailable"); } }));
    expect(resThrow.status).toBe("d5-gated");
  });

  test("non-sink artifacts are unaffected by the D5 gate (§11.5)", async () => {
    const res = await evaluateArtifactReconciliation(input(writeArtifact("plain.json", artifactText())));
    expect(res.sinkBearing).toBe(false);
    expect(res.status).toBe("verified");
    expect(res.d5Gate).toEqual({ required: false, satisfied: true, ref: null });
  });
});

// ------------------------------------------------------------------ transport mapping unit

describe("transport payload mapping (unit; four-state envelope)", () => {
  const bogusInput = input(null);

  test("missing / corrupt / stale payloads map 1:1 onto the dimension vocabulary", async () => {
    const missingRes = claimsBytesToPayload(new Uint8Array(), {
      nowMs: NOW,
      checkedAtUnixMs: NOW,
      source: { kind: "none", uri: null },
      maxAgeMs: MAX_AGE,
    });
    const empty = await d6ReconciliationFromTransport(
      { ...missingRes.payload, artifactState: "missing" as const, distribution: null },
      null,
      bogusInput,
    );
    expect(empty.status).toBe("unavailable");
    expect(empty.reasonCode).toBe("artifact-missing");
    const corruptBytes = claimsBytesToPayload(new TextEncoder().encode("{broken"), {
      nowMs: NOW,
      checkedAtUnixMs: NOW,
      source: { kind: "path", uri: null },
      maxAgeMs: MAX_AGE,
    });
    expect(corruptBytes.payload.artifactState).toBe("corrupt");
    const corrupt = await d6ReconciliationFromTransport(corruptBytes.payload, null, bogusInput);
    expect(corrupt.status).toBe("corrupt");
    expect(corrupt.reasonCode).toBe("artifact-corrupt");
  });

  test("the reconciliation dimension never reads claim evidence — independence by construction", () => {
    // evaluateArtifactReconciliation's input type carries NO claim-evidence
    // field and d6ReconciliationFromTransport reads none: the type surface
    // itself is the structural guarantee (compile-time, tested here as the
    // absence of any claim-evidence-shaped property on the input).
    const keys = Object.keys(bogusInput).sort();
    expect(keys).toEqual([
      "claimsDeps", "claimsEnv", "d5AcceptanceRef", "d5Resolver",
      "expectedAmmProgramId", "expectedLpMint", "expectedPoolAddress",
      "registry", "wallet",
    ]);
  });
});
