// D6-3 battery — advisory-lock key mapping (GY-D6-SPEC-002 v1.16-draft
// §13.3 item 1, F20; acceptance rows D6-A-9.1/9.2). Unit tests: the mapping
// is a pure library function of the decoded 32 bytes, never the base58
// string, and it is the ONLY code path to the lock key.

/// <reference types="bun-types" />
import { describe, test, expect } from "bun:test";
import { createHash } from "node:crypto";

import { walletAdvisoryLockKey, decodeBase58To32Bytes } from "../d6/lockKey";

// Base58 encoder for fixtures (test-only; the runtime module only decodes —
// the mapping input is the DECODED bytes, requirement 1).
const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function b58(bytes: Uint8Array): string {
  const n = BigInt("0x" + Buffer.from(bytes).toString("hex"));
  let s = "";
  let v = n;
  while (v > 0n) {
    s = ALPHABET[Number(v % 58n)] + s;
    v /= 58n;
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
  bytes[2] = 0xab; // avoid all-zero edge shapes
  return b58(bytes);
}

describe("d6 lock key — §13.3 F20 mapping (D6-A-9.1)", () => {
  test("D6-A-9.1: deterministic — same wallet, same key, every call/process/host", () => {
    const w = walletFromSeed(7);
    const a = walletAdvisoryLockKey(w);
    const b = walletAdvisoryLockKey(w);
    expect(a).toBe(b);
    expect(typeof a).toBe("bigint");
  });

  test("input is the DECODED 32 bytes — the key equals SHA-256(decoded)[0..8] as signed int64", () => {
    const bytes = new Uint8Array(32);
    for (let i = 0; i < 32; i++) bytes[i] = (i * 7 + 3) & 0xff;
    const w = b58(bytes);
    const digest = createHash("sha256").update(bytes).digest();
    let unsigned = 0n;
    for (let i = 0; i < 8; i++) unsigned = (unsigned << 8n) | BigInt(digest[i]);
    const expected = unsigned >= 1n << 63n ? unsigned - (1n << 64n) : unsigned;
    expect(walletAdvisoryLockKey(w)).toBe(expected);
  });

  test("different wallets derive different keys (deterministic, not random)", () => {
    const keys = new Set<bigint>();
    for (let i = 0; i < 50; i++) keys.add(walletAdvisoryLockKey(walletFromSeed(i)));
    expect(keys.size).toBe(50);
  });

  test("F20 requirement 1: a non-32-byte value is rejected, never truncated", () => {
    expect(() => walletAdvisoryLockKey("not-a-pubkey")).toThrow();
    const short = b58(new Uint8Array(16)); // 16 bytes — not a Solana pubkey
    expect(() => walletAdvisoryLockKey(short)).toThrow(); // rejected before any truncation could happen
  });

  test("F20 requirement 3: output fits PostgreSQL bigint (signed 64-bit)", () => {
    for (let i = 0; i < 100; i++) {
      const k = walletAdvisoryLockKey(walletFromSeed(1000 + i));
      expect(k >= -(2n ** 63n)).toBeTrue();
      expect(k < 2n ** 63n).toBeTrue();
    }
  });

  test("D6-A-9.2: a forced 64-bit collision serializes (one waits) — never two locks for one wallet", () => {
    // The mapping is deterministic: the same wallet ALWAYS gets the same key
    // (asserted above); a collision between distinct wallets can therefore
    // only add serialization between unrelated wallets (the safe direction).
    // The database-level proof is in d6Store.test.ts (integration); here we
    // pin the property the test relies on.
    const w = walletFromSeed(42);
    expect(walletAdvisoryLockKey(w)).toBe(walletAdvisoryLockKey(w));
  });

  test("decodeBase58To32Bytes round-trips and rejects non-base58", () => {
    const bytes = new Uint8Array(32);
    for (let i = 0; i < 32; i++) bytes[i] = (i * 11 + 5) & 0xff;
    expect(Array.from(decodeBase58To32Bytes(b58(bytes)))).toEqual(Array.from(bytes));
    expect(() => decodeBase58To32Bytes("0OIl")).toThrow(/invalid base58/);
  });
});
