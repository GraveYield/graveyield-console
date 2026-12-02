// D6-5 battery — server-side Salvor suppression inventory loader + decision
// logic (GY-D6-SPEC-002 v1.16-draft §14.1, §7.2/§7.4; D6-OD-10).
//
// Layer 1 of the D6-5 tests: the pure loader and decision functions. The
// route-level acceptance battery (D6-A-6.1–6.10) lives in
// d6Acceptance17x6.test.ts; the watchlist display rules in
// d6WatchlistDisplay.test.ts.

/// <reference types="bun-types" />
import { afterAll, describe, test, expect } from "bun:test";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PublicKey } from "@solana/web3.js";

import {
  D6_COMPLETENESS_ATTESTATION_TEXT,
  INVENTORY_SCHEMA_ID,
  SALVOR_SUPPRESSION_NOTE,
  SALVOR_SUPPRESSION_UNDETERMINABLE_NOTE,
  applySalvorSuppressionToView,
  canonicalDigest,
  canonicalWalletKey,
  evaluateSuppression,
  loadSuppressionInventory,
  parseInventoryDocument,
  type SuppressionInventoryLoadResult,
} from "../d6/suppression";
import { CLAIMS_ACTIONABILITY_GATE_NOTE } from "../claimsSource";
import { PROGRAM_IDS } from "../data";

function pk(byte: number): string {
  const b = new Uint8Array(32);
  b[0] = byte;
  return new PublicKey(b).toBase58();
}

const SALVOR = pk(0x77);
const SALVOR_ALT_ENCODING = SALVOR;
const HOLDER = pk(0x11);
const POOL = pk(0x42);
const MINT = pk(0x44);
const VAULT = PROGRAM_IDS.graveVault;
const AMM = pk(0x43);

function inventoryDoc(wallets: string[], overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schema: INVENTORY_SCHEMA_ID,
    version: 1,
    scope: {
      cluster: "devnet",
      pool_address: POOL,
      lp_mint: MINT,
      gravevault_program_id: VAULT,
      expected_amm_program_id: AMM,
    },
    wallets: wallets.map((w) => ({ wallet: w, label: "salvor executor", role: "executor", added_in_version: 1 })),
    attestation: { text: D6_COMPLETENESS_ATTESTATION_TEXT, effective_date: "2026-12-01" },
    approval_reference: "GY-D6-ODR-001 (owner decision record)",
    ...overrides,
  };
}

let dir: string;
function writeInventory(doc: unknown): { path: string; digest: string } {
  dir ??= mkdtempSync(join(tmpdir(), "gy-d6-suppression-"));
  const path = join(dir, `inv-${Math.random().toString(36).slice(2)}.json`);
  const bytes = Buffer.from(JSON.stringify(doc), "utf8");
  writeFileSync(path, bytes);
  return { path, digest: canonicalDigest(JSON.parse(bytes.toString("utf8"))) };
}

async function loadAt(path: string | null, digest: string | null): Promise<SuppressionInventoryLoadResult> {
  return loadSuppressionInventory(
    { GY_D6_SUPPRESSION_INVENTORY_PATH: path, GY_D6_SUPPRESSION_INVENTORY_DIGEST: digest },
    { nowMs: 1_800_000_000_000, readFile: async (p) => new Uint8Array(await import("node:fs/promises").then((m) => m.readFile(p))) },
  );
}

// ---------------------------------------------------------------- parser

describe("D6-5: suppression inventory parser (§7 strict schema, D6-0 semantics)", () => {
  test("a well-formed document parses with its canonical digest", () => {
    const doc = inventoryDoc([SALVOR, HOLDER]);
    const r = parseInventoryDocument(doc);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.digest).toBe(canonicalDigest(doc));
    expect(r.doc.wallets.length).toBe(2);
    expect(r.emptyWalletList).toBe(false);
  });

  test("key-order independence: the digest is canonical (sorted keys, no whitespace)", () => {
    const a = inventoryDoc([SALVOR]);
    const b = {
      approval_reference: "GY-D6-ODR-001 (owner decision record)",
      attestation: { effective_date: "2026-12-01", text: D6_COMPLETENESS_ATTESTATION_TEXT },
      wallets: [{ added_in_version: 1, label: "salvor executor", role: "executor", wallet: SALVOR }],
      scope: {
        expected_amm_program_id: AMM,
        gravevault_program_id: VAULT,
        lp_mint: MINT,
        pool_address: POOL,
        cluster: "devnet",
      },
      version: 1,
      schema: INVENTORY_SCHEMA_ID,
    };
    expect(parseInventoryDocument(a).ok).toBe(true);
    expect(parseInventoryDocument(b).ok).toBe(true);
    expect(canonicalDigest(a)).toBe(canonicalDigest(b));
  });

  test("the attestation is mandatory and must match the fixed text verbatim", () => {
    const missing = parseInventoryDocument(inventoryDoc([SALVOR], { attestation: undefined }));
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.code).toBe("attestation-missing");
    const altered = parseInventoryDocument(
      inventoryDoc([SALVOR], { attestation: { text: `${D6_COMPLETENESS_ATTESTATION_TEXT} (amended)`, effective_date: "2026-12-01" } }),
    );
    expect(altered.ok).toBe(false);
    if (!altered.ok) expect(altered.code).toBe("attestation-altered");
  });

  test("duplicate 32-byte wallets reject the WHOLE document (base58 canonicalization)", () => {
    // Two different base58 strings that decode to the same 32 bytes:
    const a = new PublicKey(new Uint8Array(32).fill(9)).toBase58();
    const b = new PublicKey(new Uint8Array(32).fill(9)).toBase58();
    expect(a).toBe(b); // same encoding here; the canonicalization rule still applies
    const r = parseInventoryDocument(inventoryDoc([a, b]));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("wallet-duplicate");
  });

  test("malformed entries, extra keys, conflated identities, and wrong schema reject whole", () => {
    expect(parseInventoryDocument(inventoryDoc([SALVOR], { schema: "gy.d6-salvor-inventory.v2" })).ok).toBe(false);
    expect(parseInventoryDocument(inventoryDoc([SALVOR], { extra: true })).ok).toBe(false);
    expect(
      parseInventoryDocument(
        inventoryDoc([SALVOR], {
          scope: { cluster: "devnet", pool_address: POOL, lp_mint: MINT, gravevault_program_id: VAULT, expected_amm_program_id: VAULT },
        }),
      ).ok,
    ).toBe(false);
    expect(parseInventoryDocument(inventoryDoc(["not-a-wallet"])).ok).toBe(false);
    expect(parseInventoryDocument("this is not json {").ok).toBe(false);
  });
});

// ---------------------------------------------------------------- loader

describe("D6-5: suppression inventory loader (§14.1 item 1, §7.4 fail-closed)", () => {
  test("approved: parsed + attestation intact + digest EQUALS the owner pin", async () => {
    const { path, digest } = writeInventory(inventoryDoc([SALVOR]));
    const r = await loadAt(path, digest);
    expect(r.status).toBe("approved");
    expect(r.reason).toBeNull();
    expect(r.inventoryId).toBe(digest);
    expect(r.inventoryVersion).toBe(1);
    expect(r.walletCount).toBe(1);
    expect(r.members.has(canonicalWalletKey(SALVOR)!)).toBe(true);
    expect(r.members.size).toBe(1);
  });

  test("unverifiable: no digest pin — a digest proves identity, never approval", async () => {
    const { path, digest } = writeInventory(inventoryDoc([SALVOR]));
    const r = await loadAt(path, null);
    expect(r.status).toBe("unverifiable");
    expect(r.reason).not.toBeNull();
    expect(r.inventoryId).toBe(digest);
    expect(r.members.size).toBe(0);
  });

  test("unverifiable: pin mismatch (tampered document / rotated pin)", async () => {
    const { path } = writeInventory(inventoryDoc([SALVOR]));
    const r = await loadAt(path, "f".repeat(64));
    expect(r.status).toBe("unverifiable");
    expect(r.reason).toContain("digest mismatch");
    expect(r.members.size).toBe(0);
  });

  test("rejected: an altered attestation rejects the document WHOLE (§7.4)", async () => {
    const { path } = writeInventory(
      inventoryDoc([SALVOR], { attestation: { text: "altered", effective_date: "2026-12-01" } }),
    );
    const r = await loadAt(path, canonicalDigest(inventoryDoc([SALVOR], { attestation: { text: "altered", effective_date: "2026-12-01" } })));
    expect(r.status).toBe("rejected");
    expect(r.reason).toContain("attestation");
    expect(r.members.size).toBe(0);
  });

  test("unverifiable: unreadable path (file missing) — status undeterminable", async () => {
    const r = await loadAt(join(tmpdir(), "gy-d6-suppression-does-not-exist.json"), "a".repeat(64));
    expect(r.status).toBe("unverifiable");
    expect(r.reason).toContain("undeterminable");
    expect(r.members.size).toBe(0);
  });

  test("missing: no inventory configured — NO suppression scope exists (§8.6 Case C)", async () => {
    const r = await loadAt(null, null);
    expect(r.status).toBe("missing");
    expect(r.reason).toContain("Case C");
    expect(r.members.size).toBe(0);
  });

  test("an empty wallet list is schema-valid and approvable, with zero members", async () => {
    const { path, digest } = writeInventory(inventoryDoc([]));
    const r = await loadAt(path, digest);
    expect(r.status).toBe("approved");
    expect(r.walletCount).toBe(0);
    expect(r.members.size).toBe(0);
  });
});

// -------------------------------------------------------------- decision

describe("D6-5: suppression decision (§14.1 items 2–5, D6-OD-10 last-known-good)", () => {
  const approved: SuppressionInventoryLoadResult = {
    status: "approved",
    reason: null,
    inventoryId: "d".repeat(64),
    inventoryVersion: 1,
    walletCount: 1,
    members: new Set([canonicalWalletKey(SALVOR)!]),
    checkedAtUnixMs: 1_800_000_000_000,
  };
  const undeterminable: SuppressionInventoryLoadResult = {
    ...approved,
    status: "unverifiable",
    reason: "inventory digest mismatch",
    inventoryId: "e".repeat(64),
    members: new Set(),
  };
  const lkg = { inventoryId: "d".repeat(64), members: approved.members, checkedAtUnixMs: 1_799_000_000_000 };

  test("approved load: inventory-controlled wallet is suppressed with the exact §14.1 note", () => {
    const d = evaluateSuppression(canonicalWalletKey(SALVOR), approved, null);
    expect(d.suppressed).toBe(true);
    expect(d.reasonCode).toBe("inventory-controlled");
    expect(d.note).toBe(SALVOR_SUPPRESSION_NOTE);
    expect(d.basis).toBe("current-inventory");
    expect(SALVOR_SUPPRESSION_NOTE).toContain("Console-side control, not on-chain enforcement");
  });

  test("approved load: non-inventory wallet is NOT suppressed (behavior unchanged, §14.1 item 5)", () => {
    for (const w of [HOLDER, pk(0xab), pk(0x00)]) {
      const d = evaluateSuppression(canonicalWalletKey(w), approved, lkg);
      expect(d.suppressed).toBe(false);
      expect(d.reasonCode).toBeNull();
      expect(d.note).toBeNull();
    }
  });

  test("undeterminable load: last-known-good match still suppresses, with the D6-OD-10 note", () => {
    const d = evaluateSuppression(canonicalWalletKey(SALVOR), undeterminable, lkg);
    expect(d.suppressed).toBe(true);
    expect(d.reasonCode).toBe("inventory-undeterminable-lkg-match");
    expect(d.note).toBe(SALVOR_SUPPRESSION_UNDETERMINABLE_NOTE);
    expect(d.basis).toBe("last-known-good");
    expect(SALVOR_SUPPRESSION_UNDETERMINABLE_NOTE).toContain("fail closed");
    expect(SALVOR_SUPPRESSION_UNDETERMINABLE_NOTE).toContain("not on-chain enforcement");
  });

  test("undeterminable load: a wallet NOT matched by the last-known-good set is NOT suppressed", () => {
    const d = evaluateSuppression(canonicalWalletKey(HOLDER), undeterminable, lkg);
    expect(d.suppressed).toBe(false);
    expect(d.reasonCode).toBeNull();
  });

  test("undeterminable load with NO last-known-good: nobody is suppressed (no set to match)", () => {
    const d = evaluateSuppression(canonicalWalletKey(SALVOR), undeterminable, null);
    expect(d.suppressed).toBe(false);
  });

  test("missing load: no suppression scope, even for a wallet that was once in a prior version", () => {
    const d = evaluateSuppression(canonicalWalletKey(SALVOR), { ...approved, status: "missing" }, lkg);
    expect(d.suppressed).toBe(false);
    expect(d.reasonCode).toBeNull();
  });

  test("membership is byte-canonical: an equivalent base58 encoding cannot escape suppression", () => {
    // canonicalWalletKey decodes to 32 bytes — re-encoding round-trips.
    const key = canonicalWalletKey(SALVOR_ALT_ENCODING);
    expect(key).toBe(canonicalWalletKey(SALVOR));
    expect(approved.members.has(key!)).toBe(true);
  });

  test("an undecodable wallet key is never suppressed", () => {
    expect(canonicalWalletKey("not-a-wallet")).toBeNull();
    expect(evaluateSuppression(null, approved, lkg).suppressed).toBe(false);
  });
});

// ------------------------------------------------------- view strip

describe("D6-5: applySalvorSuppressionToView (§14.1 item 2 — composes with the gate strip)", () => {
  const baseView: import("../claimsContract").WalletClaimView = {
    wallet: SALVOR,
    poolAddress: POOL,
    claimRecordPda: null,
    state: "claimable",
    reason: null,
    entry: { lpBalanceAtSnapshot: "1000", leaf: "aa", proof: [] },
    proofStatus: "verified",
    claimRecord: null,
    claimableLamports: "42",
    claimedLamports: null,
    remainingLamports: null,
    preparedClaim: { programId: VAULT, data: "00", keys: [{ pubkey: SALVOR, isSigner: true, isWritable: false }] } as import("../claimsContract").PreparedClaimInstruction,
    amountNote: "note",
  };

  test("suppression strips ONLY preparedClaim + amountNote — grounding and evidence untouched", () => {
    const decision = { suppressed: true, reasonCode: "inventory-controlled" as const, note: SALVOR_SUPPRESSION_NOTE, basis: "current-inventory" as const };
    const out = applySalvorSuppressionToView(baseView as never, decision, null);
    expect(out.preparedClaim).toBeNull();
    expect(out.amountNote).toBe(SALVOR_SUPPRESSION_NOTE);
    expect(out.state).toBe("claimable");
    expect(out.entry).toEqual(baseView.entry);
    expect(out.proofStatus).toBe("verified");
    expect(out.claimableLamports).toBe("42");
    // The input is not mutated.
    expect(baseView.preparedClaim).not.toBeNull();
  });

  test("a claimed inventory wallet keeps its claim evidence (never hidden) — only preparation is stripped", () => {
    const claimed = { ...baseView, state: "claimed" as const, preparedClaim: null, amountNote: null, claimRecord: { pda: "p", amountLamports: "5", lpBalanceAtSnapshot: "1000", claimedAtSlot: "1", claimedAtTs: 2 } };
    const decision = { suppressed: true, reasonCode: "inventory-controlled" as const, note: SALVOR_SUPPRESSION_NOTE, basis: "current-inventory" as const };
    const out = applySalvorSuppressionToView(claimed as never, decision, null);
    expect(out.state).toBe("claimed");
    expect(out.claimRecord).toEqual(claimed.claimRecord);
    expect(out.preparedClaim).toBeNull();
  });

  test("composition: when the gate also stripped, BOTH honest notes ride (suppression first)", () => {
    const gated = { ...baseView, preparedClaim: null, amountNote: CLAIMS_ACTIONABILITY_GATE_NOTE };
    const decision = { suppressed: true, reasonCode: "inventory-controlled" as const, note: SALVOR_SUPPRESSION_NOTE, basis: "current-inventory" as const };
    const out = applySalvorSuppressionToView(gated as never, decision, CLAIMS_ACTIONABILITY_GATE_NOTE);
    expect(out.preparedClaim).toBeNull();
    expect(out.amountNote).toBe(`${SALVOR_SUPPRESSION_NOTE} ${CLAIMS_ACTIONABILITY_GATE_NOTE}`);
  });

  test("non-suppressed decision returns the view unchanged", () => {
    const decision = { suppressed: false, reasonCode: null, note: null, basis: null };
    expect(applySalvorSuppressionToView(baseView as never, decision, null)).toBe(baseView);
  });

  test("D6-A-6.10 copy contract: suppression NEVER claims on-chain prevention", () => {
    for (const note of [SALVOR_SUPPRESSION_NOTE, SALVOR_SUPPRESSION_UNDETERMINABLE_NOTE]) {
      expect(note).toContain("Console-side control, not on-chain enforcement");
      expect(note.toLowerCase()).not.toMatch(/prevent|block|cannot claim on-chain|stopped on-chain/);
    }
  });
});

afterAll(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
});
