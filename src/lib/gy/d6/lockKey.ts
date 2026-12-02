// D6-3 store — the advisory-lock key mapping (GY-D6-SPEC-002 v1.16-draft
// §13.3 item 1, F20). ONE shared library function used by every writer:
// there is no code path that may derive a different key for the same wallet
// (§13.3 requirement 7, tested D6-A-9.1).
//
// Mapping (F20 correction A — the only valid one):
//   input    : the canonical 32-byte DECODED pubkey in network-byte order —
//              never the base58 string, never a truncated/hex address;
//   digest   : SHA-256(decoded_32_bytes);
//   take     : the FIRST 8 BYTES of the digest;
//   interpret: big-endian two's-complement SIGNED 64-bit integer
//              (PostgreSQL bigint) passed to the one-argument form
//              pg_advisory_xact_lock(key bigint).
//
// Collision behavior (§13.3 requirement 6/8): two distinct wallets collide
// only if their SHA-256 digests agree on the first 64 bits; a collision can
// only cause an unrelated wallet to WAIT (extra serialization — the safe
// direction). It can never allow the same wallet to obtain two different
// locks (the mapping is deterministic).

import { createHash } from "node:crypto";

import { isBase58_32Bytes } from "./config";

const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const BASE58_DECODE = new Map<string, number>(
  BASE58_ALPHABET.split("").map((c, i) => [c, i] as const),
);

/**
 * Decode a base58 string to exactly `expectedBytes` bytes. Throws when the
 * string contains a character outside the base58 alphabet or does not decode
 * to exactly 32 bytes (leading zero bytes are represented as '1' characters —
 * a 32-byte value with leading zeros decodes to more characters; the decoded
 * byte length is what governs).
 */
export function decodeBase58To32Bytes(value: string): Uint8Array {
  const bytes: number[] = [0];
  for (const ch of value) {
    const val = BASE58_DECODE.get(ch);
    if (val === undefined) throw new Error(`invalid base58 character: ${JSON.stringify(ch)}`);
    let carry = val;
    for (let i = 0; i < bytes.length; i++) {
      carry += bytes[i] * 58;
      bytes[i] = carry & 0xff;
      carry >>= 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }
  // Leading '1' characters encode leading zero bytes.
  for (const ch of value) {
    if (ch !== "1") break;
    bytes.push(0);
  }
  const out = Uint8Array.from(bytes.reverse());
  if (out.length !== 32) {
    throw new Error(`base58 value does not decode to exactly 32 bytes (got ${out.length})`);
  }
  return out;
}

const TWO_POW_63 = 1n << 63n;
const TWO_POW_64 = 1n << 64n;

/**
 * The §13.3 F20 advisory-lock key for a wallet. Deterministic pure function
 * of the decoded 32 bytes; the same wallet yields the same key in every run,
 * in every process, on every host (D6-A-9.1).
 */
export function walletAdvisoryLockKey(wallet: string): bigint {
  if (!isBase58_32Bytes(wallet)) {
    throw new Error("walletAdvisoryLockKey: wallet is not a valid base58 32-byte pubkey");
  }
  const decoded = decodeBase58To32Bytes(wallet);
  // F20: the input is the decoded 32 bytes — never the base58 string.
  const hashResult = sha256(decoded);
  const first8 = hashResult.subarray(0, 8);
  let unsigned = 0n;
  for (const b of first8) unsigned = (unsigned << 8n) | BigInt(b);
  // Big-endian two's-complement signed int64.
  return unsigned >= TWO_POW_63 ? unsigned - TWO_POW_64 : unsigned;
}

function sha256(data: Uint8Array): Uint8Array {
  return new Uint8Array(createHash("sha256").update(data).digest());
}
