// D6-3 test helper — per-file PostgreSQL database.
//
// bun test runs test files in PARALLEL workers; two files sharing one
// database deadlock on table-level locks (retention DELETEs vs persistence
// cleanups). Each PG-integration file therefore gets its OWN database,
// derived from GY_TEST_DATABASE_URL. No database ⇒ empty string (tests skip
// visibly, never silently pass).

import { expect } from "bun:test";
import postgres from "postgres";

export const PG_AVAILABLE = (process.env.GY_TEST_DATABASE_URL ?? "") !== "";

export async function createPerFileTestDb(label: string): Promise<string> {
  const base = process.env.GY_TEST_DATABASE_URL!;
  const dbName = `gy_d6_${label}`;
  const admin = postgres(base.replace(/\/[^/?]*(\?|$)/, "/postgres$1"), { max: 1, prepare: false });
  try {
    const exists = await admin`SELECT 1 FROM pg_database WHERE datname = ${dbName}`;
    if (exists.length === 0) {
      await admin.unsafe(`CREATE DATABASE ${dbName}`);
    }
  } finally {
    await admin.end({ timeout: 2 });
  }
  return base.replace(/\/[^/?]*(\?|$)/, `/${dbName}$1`);
}

/**
 * bun's expect(...).rejects HANGS on postgresjs PendingQuery thenables —
 * rejections are asserted with this helper instead (fail message preserved
 * for pattern matching).
 */
export async function expectRejection(p: Promise<unknown>, pattern?: RegExp): Promise<Error> {
  try {
    await p;
  } catch (e) {
    const err = e instanceof Error ? e : new Error(String(e));
    if (pattern) expect(err.message).toMatch(pattern);
    return err;
  }
  throw new Error("expected the promise to reject, but it resolved");
}
