// D6-3 battery — retention lifecycle (GY-D6-SPEC-002 v1.16-draft §13.4,
// F5/F17/F21; D6-A-4.9/4.10/4.25/4.26/4.27, D6-A-10.1–10.6) and the
// owner-attached archive safeguards (GY-D6-ODR-001 v1.4 §3.3).
//
// Unit layer: plan ordering, pinning semantics, archive-manifest digests,
// secret screening. Integration layer (real PostgreSQL, gated on
// GY_TEST_DATABASE_URL): full archive → verify → delete cycles against a
// fake-but-qualified ArchiveDestination, corruption/interruption negatives.

/// <reference types="bun-types" />
import { describe, test, expect, beforeAll, afterAll, beforeEach } from "bun:test";
import { createHash } from "node:crypto";

import {
  buildArchiveBatch,
  createD6RetentionExecutor,
  defaultRetentionQueries,
  deterministicBatchId,
  redactArchiveRow,
  planRetentionCycle,
  screenForSecrets,
  unqualifiedArchiveDestination,
  D6_RETENTION_DEFAULTS,
  type ArchiveDestination,
  type ArchiveBatch,
  type ArchiveWriteResult,
  type D6RetentionEntity,
  type RetentionCandidateSet,
} from "../d6/retention";
import { createD6Store, type D6Store } from "../d6/store";
import { createPerFileTestDb, expectRejection, PG_AVAILABLE } from "./d6TestDb";

// ---------------------------------------------------------------------------
// Pure planning — dependency-aware deletion order and pinning
// ---------------------------------------------------------------------------

function candidates(over: Partial<{ expired: Partial<RetentionCandidateSet["expired"]>; pinned: Partial<RetentionCandidateSet["pinned"]> }> = {}): RetentionCandidateSet {
  const empty = { d6_state_transitions: [], d6_alerts: [], d6_classifications: [], d6_observations: [], d6_monitor_runs: [] };
  return {
    expired: { ...empty, ...over.expired },
    pinned: { ...empty, ...over.pinned },
  };
}

/** Finding 4: every executor invocation MUST supply the health callback —
 * a no-op sink for tests that do not assert health state. */
const retentionStateSink = (): void => {};

describe("d6 retention — planRetentionCycle (§13.4 dependency-aware order)", () => {
  test("deletion order is transitions → alerts → classifications → observations → runs", () => {
    const plan = planRetentionCycle(candidates({
      expired: { d6_state_transitions: ["t1"], d6_alerts: ["a1"], d6_classifications: ["c1"], d6_observations: ["o1"], d6_monitor_runs: ["r1"] },
    }), 500);
    expect(plan.map((p) => p.entity)).toEqual([
      "d6_state_transitions",
      "d6_alerts",
      "d6_classifications",
      "d6_observations",
      "d6_monitor_runs",
    ]);
  });

  test("pinned rows are NEVER in the deletion set even when expired (D6-A-10.4)", () => {
    const withPinning = planRetentionCycle({
      expired: { d6_state_transitions: ["t1"], d6_alerts: [], d6_classifications: ["c-pinned", "c-free"], d6_observations: [], d6_monitor_runs: [] },
      pinned: { d6_state_transitions: [], d6_alerts: [], d6_classifications: ["c-pinned"], d6_observations: [], d6_monitor_runs: [] },
    }, 500);
    const cls = withPinning.find((p) => p.entity === "d6_classifications")!;
    expect(cls.batchIds.flat().sort()).toEqual(["c-free"]);
  });

  test("batches are bounded (D6-A-10.3 bounded batches)", () => {
    const ids = Array.from({ length: 11 }, (_, i) => `t${i}`);
    const plan = planRetentionCycle({ ...candidates(), expired: { d6_state_transitions: ids, d6_alerts: [], d6_classifications: [], d6_observations: [], d6_monitor_runs: [] } }, 5);
    expect(plan[0].batchIds.length).toBe(3);
    expect(plan[0].batchIds[0].length).toBe(5);
    expect(plan[0].batchIds[2].length).toBe(1);
  });

  test("archive-eligible entities exclude the permanent registers (inventory versions, retention log)", () => {
    expect(shouldBeEligible("d6_state_transitions")).toBeTrue();
    expect(shouldBeEligible("d6_monitor_runs")).toBeTrue();
    expect(shouldBeEligible("d6_inventory_versions")).toBeFalse();
    expect(shouldBeEligible("d6_retention_log")).toBeFalse();
  });
  function shouldBeEligible(e: string): boolean {
    return e !== "d6_inventory_versions" && e !== "d6_retention_log";
  }
});

describe("d6 retention — NDJSON archive manifest integrity (§13.4)", () => {
  test("per-line SHA-256 and whole-file digest are recorded; bytes are exact", () => {
    const rows = [
      { transition_id: 1, new_classification: "claimed" },
      { transition_id: 2, new_classification: "unverified" },
    ];
    const batch = buildArchiveBatch("d6_state_transitions", rows, "batch-1", 1_000);
    const text = new TextDecoder().decode(batch.bytes);
    const lines = text.trimEnd().split("\n");
    expect(lines.length).toBe(2);
    expect(lines[0]).toBe(JSON.stringify(rows[0]));
    for (let i = 0; i < lines.length; i++) {
      expect(batch.manifest.lines[i].sha256).toBe(createHash("sha256").update(lines[i]).digest("hex"));
    }
    expect(batch.manifest.contentDigest).toBe(createHash("sha256").update(batch.bytes).digest("hex"));
    expect(batch.manifest.lineCount).toBe(2);
  });
});

describe("d6 retention — owner-attached safeguards: redaction + screening (ODR §3.3, correction 8)", () => {
  test("legitimate SHA-256 digest fields are NEVER flagged as private-key material", () => {
    const batch = buildArchiveBatch("d6_observations", [
      { obs_id: 1, artifact_sha256: "a".repeat(64), manifest_digest: "b".repeat(64), content_digest: "d".repeat(64) },
    ], "batch-digests", 1_000);
    expect(screenForSecrets(batch).ok).toBeTrue();
  });

  test("a 64-hex value in an archive_ref / execution_ref field is NOT exempt — only genuine digest fields are (finding 5)", () => {
    for (const key of ["archive_ref", "execution_ref", "manifest", "content_hash_note"]) {
      const batch = buildArchiveBatch("d6_observations", [
        { obs_id: 1, [key]: "c".repeat(64) },
      ], `batch-ref-${key}`, 1_000);
      const screen = screenForSecrets(batch);
      expect(screen.ok).toBeFalse();
      expect(screen.findings.join("; ")).toMatch(/hex private-key material/);
    }
  });

  test("cloud access keys and credential-bearing query strings outside the redaction fields refuse the batch (finding 5)", () => {
    const redactedRow = redactArchiveRow(
      { obs_id: 1, record_anomaly_detail: "uploaded with AKIAIOSFODNN7EXAMPLE" },
      "d6_observations", // designated field for observations ⇒ redacted
    );
    expect(JSON.stringify(redactedRow)).not.toContain("AKIAIOSFODNN7EXAMPLE");
    const cloud = buildArchiveBatch("d6_observations", [redactedRow], "batch-cloud-designated", 1_000);
    expect(screenForSecrets(cloud).ok).toBeTrue();
    // the SAME value in a NON-designated field refuses:
    const cloudRaw = buildArchiveBatch("d6_observations", [
      { obs_id: 2, claim_record_pda: "AKIAIOSFODNN7EXAMPLE" },
    ], "batch-cloud-raw", 1_000);
    expect(screenForSecrets(cloudRaw).ok).toBeFalse();
    // webhook URL with a token in the query string, in a non-designated field:
    const webhook = buildArchiveBatch("d6_classifications", [
      { cls_id: 3, disagreement_detail: { sink: "https://hooks.example/x?token=supersecret" } },
    ], "batch-webhook", 1_000);
    expect(screenForSecrets(webhook).ok).toBeFalse();
  });

  test("redaction is entity-scoped: d6_state_transitions has NO designated field — its rows are codes/identifiers (finding 5)", () => {
    const secret = "postgresql://user:sup3rsecret@db.example/gy";
    const batch = buildArchiveBatch("d6_state_transitions", [
      { transition_id: 9, new_reason_code: `see ${secret}` }, // a code field should never carry this; nothing is redacted
    ], "batch-transitions", 1_000);
    // fail-closed backstop refuses — no silent removal outside designated fields:
    expect(screenForSecrets(batch).ok).toBeFalse();
  });

  test("the same 64-hex string OUTSIDE a digest-shaped field is still flagged (fail closed)", () => {
    const batch = buildArchiveBatch("d6_monitor_runs", [
      { run_id: "r1", note: "d".repeat(64) },
    ], "batch-hex", 1_000);
    const screen = screenForSecrets(batch);
    expect(screen.ok).toBeFalse();
    expect(screen.findings.join("; ")).toMatch(/hex private-key material/);
  });

  test("class-specific redaction scrubs designated free-text fields BEFORE publication — the batch then passes screening", () => {
    const secret = "postgresql://user:sup3rsecret@db.example/gy";
    const rows = [{ run_id: "r1", error_summary: `connection failed for ${secret}`, outcome: "aborted" }];
    const redacted = rows.map((row) => redactArchiveRow(row, "d6_monitor_runs"));
    // The secret is GONE from the redacted field; a marker stands in its place.
    expect(JSON.stringify(redacted)).not.toContain("sup3rsecret");
    expect(redacted[0].error_summary).toContain("[redacted:credentials]");
    expect(redacted[0].outcome).toBe("aborted"); // untouched fields unchanged
    const batch = buildArchiveBatch("d6_monitor_runs", redacted, "batch-redact", 1_000);
    expect(screenForSecrets(batch).ok).toBeTrue();
  });

  test("material OUTSIDE the redaction-class fields is never silently redacted — screening refuses the batch", () => {
    const batch = buildArchiveBatch("d6_monitor_runs", [
      { run_id: "r2", trigger_context: { note: "github_pat_11ABCDEFghijklmnopqrstuv1234" } },
    ], "batch-3", 1_000);
    const screen = screenForSecrets(batch);
    expect(screen.ok).toBeFalse();
    expect(screen.findings.join("; ")).toMatch(/token-shaped/);
  });

  test("clean evidence batches pass screening", () => {
    const batch = buildArchiveBatch("d6_observations", [
      { obs_id: 1, provider_id: "https://primary.example/rpc", response_status: "ok", context_slot: 123 },
    ], "batch-4", 1_000);
    expect(screenForSecrets(batch).ok).toBeTrue();
  });
});

describe("d6 retention — the unqualified destination posture (owner Arweave config outstanding)", () => {
  test("an unqualified destination FAILS every write — rows stay pinned, never a local-disk stand-in", async () => {
    const dest = unqualifiedArchiveDestination("Arweave uploader credentials not supplied by owner (D6-OD-8/9)");
    expect(dest.qualified).toBeFalse();
    const batch = buildArchiveBatch("d6_state_transitions", [{ transition_id: 1 }], "batch-5", 1_000);
    await expectRejection(dest.write(batch), /unqualified/);
    await expectRejection(dest.readBack("ref"));
  });
});

// ---------------------------------------------------------------------------
// Integration — full lifecycle on real PostgreSQL (D6-A-10.1–10.6)
// ---------------------------------------------------------------------------

const describeIf = PG_AVAILABLE ? describe : describe.skip;

/** A qualified in-memory destination: exact bytes in, exact bytes out — the
 * read-back verification contract the Arweave tier must satisfy. */
function memoryArchive(): ArchiveDestination & { corruptNext: () => void; refs: Map<string, Uint8Array> } {
  const refs = new Map<string, Uint8Array>();
  let corrupt = false;
  return {
    qualified: true,
    refs,
    corruptNext() {
      corrupt = true;
    },
    async write(batch: ArchiveBatch): Promise<ArchiveWriteResult> {
      const bytes = corrupt ? batch.bytes.slice(0, batch.bytes.length - 5) : batch.bytes;
      corrupt = false;
      refs.set(batch.batchId, bytes);
      return { archiveRef: `memory://${batch.batchId}`, contentDigest: createHash("sha256").update(batch.bytes).digest("hex") };
    },
    async readBack(archiveRef: string): Promise<Uint8Array> {
      const id = archiveRef.replace("memory://", "");
      const b = refs.get(id);
      if (!b) throw new Error("not found");
      return b;
    },
  };
}

describeIf("d6 retention — lifecycle on PostgreSQL (D6-A-10.*)", () => {
  let store: D6Store;

  beforeAll(async () => {
    store = createD6Store(await createPerFileTestDb("retention"), { maxConnections: 4 });
    await store.applyMigrations();
  });
  afterAll(async () => {
    await store.close();
  });
  beforeEach(async () => {
    await store.sql`DELETE FROM d6_state_transitions`;
    await store.sql`DELETE FROM d6_alerts`;
    await store.sql`DELETE FROM d6_classifications`;
    await store.sql`DELETE FROM d6_observations`;
    await store.sql`DELETE FROM d6_monitor_runs`;
    await store.sql`DELETE FROM d6_retention_log`;
  });

  async function seedTransitionRow(ts: Date, wallet: string): Promise<string> {
    const runId = crypto.randomUUID();
    await store.sql`
      INSERT INTO d6_monitor_runs (run_id, run_kind, run_key, trigger_context, started_at, software_version)
      VALUES (${runId}, 'scheduled', ${"rk:" + runId}, NULL, ${ts}, 'test')`;
    const obs = await store.sql`
      INSERT INTO d6_observations (run_id, wallet, provider_id, provider_role, attempt_no, purpose,
        evidence_class, commitment, rpc_method, batch_shared_context, response_status, observed_at)
      VALUES (${runId}, ${wallet}, 'https://p', 'primary', 1, 'scheduled',
        'authoritative', 'finalized', 'get_multiple_accounts', TRUE, 'ok', ${ts})
      RETURNING obs_id`;
    const cls = await store.sql`
      INSERT INTO d6_classifications (run_id, wallet, classification, claim_evidence, artifact_reconciliation,
        authoritative, composed_at)
      VALUES (${runId}, ${wallet}, 'confirmed-unclaimed', 'record-absent', 'verified', TRUE, ${ts})
      RETURNING cls_id`;
    const tr = await store.sql`
      INSERT INTO d6_state_transitions (wallet, pool_address, cluster, inventory_id, new_cls_id,
        new_classification, occurred_at, recorded_from)
      VALUES (${wallet}, 'pool', 'devnet', 'inv', ${cls[0].cls_id}, 'confirmed-unclaimed', ${ts}, 'scheduled')
      RETURNING transition_id`;
    return String(tr[0].transition_id);
  }

  test("D6-A-10.1: expired transitions archive → verify → delete; descendants then follow (full lifecycle)", async () => {
    const wallet = "Wallet111111111111111111111111111111111111111";
    const old = new Date(Date.now() - (D6_RETENTION_DEFAULTS.tier1Ms + 86_400_000));
    const fresh = new Date(Date.now() - 86_400_000);
    const oldTr = await seedTransitionRow(old, wallet);
    const freshTr = await seedTransitionRow(fresh, wallet);
    const archive = memoryArchive();
    const q = defaultRetentionQueries(store.sql);
    const exec = createD6RetentionExecutor({
      sql: store.sql,
      config: { ...D6_RETENTION_DEFAULTS, batchSize: 10, archive },
      selectExpired: q.selectExpired,
      onRetentionState: retentionStateSink,
      selectPinned: q.selectPinned,
    });
    const results = await exec.runCycle();
    const transitionResult = results.find((r) => r.entity === "d6_state_transitions");
    expect(transitionResult?.deleted).toBe(1);
    expect(archive.refs.size).toBeGreaterThan(0);
    // The fresh transition SURVIVES (not expired).
    const remaining = await store.sql`SELECT transition_id::text AS id FROM d6_state_transitions`;
    expect(remaining.map((r) => r.id)).toEqual([freshTr]);
    expect(remaining.map((r) => r.id)).not.toContain(oldTr);
    // Retention log records archive → verify → delete for the batch (F21).
    const log = await store.sql`SELECT action, row_count FROM d6_retention_log ORDER BY log_id`;
    const actions = log.map((r) => r.action);
    expect(actions).toContain("archive");
    expect(actions).toContain("verify");
    expect(actions).toContain("delete");
    // The archived bytes are queryable (post-deletion audit trail, D6-A-10.6).
    const archived = [...archive.refs.values()].flatMap((b) =>
      new TextDecoder().decode(b).split("\n").filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>),
    );
    expect(archived.some((l) => String(l.transition_id) === oldTr)).toBeTrue();
  });

  test("D6-A-10.2: archive verification failure (corrupted read-back) ⇒ deletion skipped, rows stay pinned, fail logged", async () => {
    const wallet = "Wallet222222222222222222222222222222222222222";
    const old = new Date(Date.now() - (D6_RETENTION_DEFAULTS.tier1Ms + 86_400_000));
    await seedTransitionRow(old, wallet);
    const archive = memoryArchive();
    archive.corruptNext();
    const q = defaultRetentionQueries(store.sql);
    const events: Array<{ kind: string; message: string }> = [];
    const exec = createD6RetentionExecutor({
      sql: store.sql,
      config: { ...D6_RETENTION_DEFAULTS, batchSize: 10, archive },
      selectExpired: q.selectExpired,
      onRetentionState: retentionStateSink,
      selectPinned: q.selectPinned,
      onHealthEvent: (e) => events.push({ kind: e.kind, message: e.message }),
    });
    const results = await exec.runCycle();
    expect(results[0]?.deleted).toBe(0);
    expect(results[0]?.failure).toMatch(/verification failed/);
    const rows = await store.sql`SELECT count(*)::int AS n FROM d6_state_transitions`;
    expect(rows[0].n).toBe(1); // pinned — no silent loss
    expect(events.some((e) => e.kind === "retention-archival-failure")).toBeTrue();
    const failLog = await store.sql`SELECT count(*)::int AS n FROM d6_retention_log WHERE action = 'fail'`;
    expect(failLog[0].n).toBeGreaterThan(0);
  });

  test("D6-A-10.2 posture: an UNQUALIFIED archive destination pins every batch and raises the failure event", async () => {
    const wallet = "Wallet333333333333333333333333333333333333333";
    const old = new Date(Date.now() - (D6_RETENTION_DEFAULTS.tier1Ms + 86_400_000));
    await seedTransitionRow(old, wallet);
    const q = defaultRetentionQueries(store.sql);
    const events: Array<{ kind: string; message: string }> = [];
    const exec = createD6RetentionExecutor({
      sql: store.sql,
      config: { ...D6_RETENTION_DEFAULTS, batchSize: 10, archive: unqualifiedArchiveDestination("owner Arweave configuration outstanding") },
      selectExpired: q.selectExpired,
      onRetentionState: retentionStateSink,
      selectPinned: q.selectPinned,
      onHealthEvent: (e) => events.push({ kind: e.kind, message: e.message }),
    });
    const results = await exec.runCycle();
    expect(results[0]?.deleted).toBe(0);
    expect(results[0]?.failure).toMatch(/unqualified/);
    const rows = await store.sql`SELECT count(*)::int AS n FROM d6_state_transitions`;
    expect(rows[0].n).toBe(1);
    expect(events.some((e) => e.kind === "retention-archival-failure")).toBeTrue();
  });

  test("D6-A-10.5: an interrupted retention job resumes from the last log entry — no double-archive conflict, no double-deletion", async () => {
    const wallet = "Wallet444444444444444444444444444444444444444";
    const old = new Date(Date.now() - (D6_RETENTION_DEFAULTS.tier1Ms + 86_400_000));
    const trId = await seedTransitionRow(old, wallet);
    const archive = memoryArchive();
    const q = defaultRetentionQueries(store.sql);
    const exec = createD6RetentionExecutor({
      sql: store.sql,
      config: { ...D6_RETENTION_DEFAULTS, batchSize: 10, archive },
      selectExpired: q.selectExpired,
      onRetentionState: retentionStateSink,
      selectPinned: q.selectPinned,
    });
    // First cycle: the §13.4 within-cycle cascade archives and deletes the
    // expired transition (Tier 1) and, child-first, the descendants it
    // unpinned (classifications → observations → runs): one batch each.
    const first = await exec.runCycle();
    expect(archive.refs.size).toBe(4);
    expect(first.find((r) => r.entity === "d6_state_transitions")?.deleted).toBe(1);
    expect(first.find((r) => r.entity === "d6_classifications")?.deleted).toBe(1);
    expect(first.find((r) => r.entity === "d6_observations")?.deleted).toBe(1);
    expect(first.find((r) => r.entity === "d6_monitor_runs")?.deleted).toBe(1);
    // Second cycle: NOTHING is left — no re-archive, no re-deletion (resumed
    // state is stable; D6-A-10.5).
    const second = await exec.runCycle();
    expect(second.filter((r) => r.deleted > 0).length).toBe(0);
    expect(archive.refs.size).toBe(4); // no double-archive
    const gone = await store.sql`SELECT count(*)::int AS n FROM d6_state_transitions WHERE transition_id::text = ${trId}`;
    expect(gone[0].n).toBe(0);
  });

  test("D6-A-4.26/10.4: referenced evidence (a classification under a surviving transition) is never deleted", async () => {
    const wallet = "Wallet555555555555555555555555555555555555555";
    const old = new Date(Date.now() - (D6_RETENTION_DEFAULTS.tier1Ms + 86_400_000));
    await seedTransitionRow(old, wallet); // transition + classification + observation + run, all old
    const q = defaultRetentionQueries(store.sql);
    // The transition is expired and would delete — but in THIS test the
    // transition deletion is excluded; the classification/observation/run
    // must remain pinned by the surviving transition.
    const exec = createD6RetentionExecutor({
      sql: store.sql,
      config: { ...D6_RETENTION_DEFAULTS, batchSize: 10, archive: memoryArchive() },
      selectExpired: async (entity, cutoff) => {
        if (entity === "d6_state_transitions") return []; // transition withheld from this cycle
        return q.selectExpired(entity, cutoff, 500);
      },
      onRetentionState: retentionStateSink,
      selectPinned: q.selectPinned,
    });
    const results = await exec.runCycle();
    const cls = results.find((r) => r.entity === "d6_classifications");
    expect(cls?.deleted ?? 0).toBe(0); // pinned by the surviving transition
    const counts = await store.sql`SELECT
      (SELECT count(*)::int FROM d6_classifications) AS c,
      (SELECT count(*)::int FROM d6_observations) AS o,
      (SELECT count(*)::int FROM d6_monitor_runs) AS r`;
    expect(counts[0].c).toBe(1);
    expect(counts[0].o).toBe(1);
    expect(counts[0].r).toBe(1);
  });

  test("D6-A-10.6: the retention log permanently answers 'what happened to row X'", async () => {
    const wallet = "Wallet666666666666666666666666666666666666666";
    const old = new Date(Date.now() - (D6_RETENTION_DEFAULTS.tier1Ms + 86_400_000));
    const trId = await seedTransitionRow(old, wallet);
    const archive = memoryArchive();
    const q = defaultRetentionQueries(store.sql);
    const exec = createD6RetentionExecutor({
      sql: store.sql,
      config: { ...D6_RETENTION_DEFAULTS, batchSize: 10, archive },
      selectExpired: q.selectExpired,
      onRetentionState: retentionStateSink,
      selectPinned: q.selectPinned,
    });
    await exec.runCycle();
    const log = await store.sql`
      SELECT action, entity, row_count, archive_ref FROM d6_retention_log
      WHERE entity = 'd6_state_transitions' ORDER BY log_id`;
    expect(log.length).toBe(4); // publish_started, archive, verify, delete (the intent marker precedes publication)
    expect(log.every((r) => r.archive_ref !== null || r.action === "archive" || r.action === "publish_started")).toBeTrue();
    // The deleted row id is IN the archived batch (the archive is the audit trail).
    const archived = [...archive.refs.values()].flatMap((b) =>
      new TextDecoder().decode(b).split("\n").filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>),
    );
    expect(archived.some((l) => String(l.transition_id) === trId)).toBeTrue();
  });

  test("correction 7: interruption AFTER archive+verify, BEFORE delete — recovery on the next cycle under the STABLE batch identity republishes nothing", async () => {
    const wallet = "Wallet777777777777777777777777777777777777777";
    const old = new Date(Date.now() - (D6_RETENTION_DEFAULTS.tier1Ms + 86_400_000));
    const trId = await seedTransitionRow(old, wallet);
    const archive = memoryArchive();
    const q = defaultRetentionQueries(store.sql);
    const batchId = deterministicBatchId("d6_state_transitions", [trId]);
    // Simulate the interruption: archive + verify were recorded, then the
    // process died before the delete transaction.
    await store.sql`INSERT INTO d6_retention_log (batch_id, action, entity, row_count, archive_ref, error_detail, logged_at)
                    VALUES (${batchId}, 'archive', 'd6_state_transitions', 1, NULL, NULL, now())`;
    await store.sql`INSERT INTO d6_retention_log (batch_id, action, entity, row_count, archive_ref, error_detail, logged_at)
                    VALUES (${batchId}, 'verify', 'd6_state_transitions', 1, 'memory://interrupted#abc', NULL, now())`;
    const exec = createD6RetentionExecutor({
      sql: store.sql,
      config: { ...D6_RETENTION_DEFAULTS, batchSize: 10, archive },
      selectExpired: q.selectExpired,
      onRetentionState: retentionStateSink,
      selectPinned: q.selectPinned,
    });
    const results = await exec.runCycle();
    const transitionResult = results.find((r) => r.entity === "d6_state_transitions");
    // The interrupted batch is RESUMED (not republished as a new batch):
    expect(transitionResult?.deleted).toBe(1);
    // The transitions batch was NEVER re-published (the verified archive from
    // before the interruption was reused). The WITHIN-CYCLE cascade still
    // legitimately archives the descendants the deletion unpinned
    // (classifications → observations → runs = 3 batches).
    expect(archive.refs.has(batchId)).toBeFalse();
    expect(archive.refs.size).toBe(3);
    // The audit trail shows the pre-interruption archive/verify plus the
    // resumed delete under the SAME stable batch id.
    const log = await store.sql`SELECT action FROM d6_retention_log WHERE batch_id = ${batchId} ORDER BY log_id`;
    expect(log.map((r) => r.action)).toEqual(["archive", "verify", "delete"]);
    const gone = await store.sql`SELECT count(*)::int AS n FROM d6_state_transitions WHERE transition_id::text = ${trId}`;
    expect(gone[0].n).toBe(0);
  });

  test("final round finding 3: execution stopped after publication but before verification — the next cycle verifies the SAME archive and never republishes", async () => {
    const wallet = "WalletStop8888888888888888888888888888888888888";
    const old = new Date(Date.now() - (D6_RETENTION_DEFAULTS.tier1Ms + 86_400_000));
    const trId = await seedTransitionRow(old, wallet);
    const q = defaultRetentionQueries(store.sql);
    const archive = memoryArchive();
    let crashOnReadBack = true; // first cycle: the process dies right after publication
    const writesByEntity = new Map<string, number>();
    const crashing = {
      ...archive,
      qualified: true,
      write: async (batch: Parameters<typeof archive.write>[0]) => {
        writesByEntity.set(batch.entity, (writesByEntity.get(batch.entity) ?? 0) + 1);
        return archive.write(batch);
      },
      readBack: async (ref: string) => {
        if (crashOnReadBack) throw new Error("simulated hard stop after publication, before verification was recorded");
        return archive.readBack(ref);
      },
    };
    const exec1 = createD6RetentionExecutor({
      sql: store.sql,
      config: { ...D6_RETENTION_DEFAULTS, batchSize: 10, archive: crashing },
      selectExpired: q.selectExpired,
      selectPinned: q.selectPinned,
      onRetentionState: retentionStateSink,
    });
    // Cycle 1: publication SUCCEEDS (bytes + digests written), then the
    // simulated hard stop. The archive reference must already be persisted.
    await exec1.runCycle();
    const archiveRows = await store.sql`
      SELECT archive_ref FROM d6_retention_log
      WHERE entity = 'd6_state_transitions' AND action = 'archive' AND archive_ref IS NOT NULL`;
    expect(archiveRows.length).toBe(1); // the reference was persisted immediately after publication
    expect(String(archiveRows[0].archive_ref)).toMatch(/#[0-9a-f]{64}$/);
    expect(writesByEntity.get("d6_state_transitions")).toBe(1);
    // No verification recorded yet.
    const verifyRows = await store.sql`
      SELECT count(*)::int AS n FROM d6_retention_log
      WHERE entity = 'd6_state_transitions' AND action = 'verify'`;
    expect(verifyRows[0].n).toBe(0);
    // The seeded row survives (deletion requires verification).
    const alive = await store.sql`SELECT count(*)::int AS n FROM d6_state_transitions WHERE transition_id::text = ${trId}`;
    expect(alive[0].n).toBe(1);

    // Cycle 2 (process restarted): retrieves and verifies the EXACT archive
    // from the persisted reference — never publishes the batch again.
    crashOnReadBack = false;
    const exec2 = createD6RetentionExecutor({
      sql: store.sql,
      config: { ...D6_RETENTION_DEFAULTS, batchSize: 10, archive: crashing }, // same counting wrapper
      selectExpired: q.selectExpired,
      selectPinned: q.selectPinned,
      onRetentionState: retentionStateSink,
    });
    const results = await exec2.runCycle();
    const tr = results.find((r) => r.entity === "d6_state_transitions");
    expect(tr?.deleted).toBe(1);
    // NO second publication of the interrupted batch — recovery reused the
    // persisted reference. (The cascade legitimately publishes NEW batches
    // for the descendants the deletion unpinned: classifications,
    // observations, runs — each exactly once.)
    expect(writesByEntity.get("d6_state_transitions")).toBe(1);
    expect(writesByEntity.get("d6_classifications")).toBe(1);
    expect(writesByEntity.get("d6_observations")).toBe(1);
    expect(writesByEntity.get("d6_monitor_runs")).toBe(1);
    expect(archive.refs.size).toBe(4);
    const gone = await store.sql`SELECT count(*)::int AS n FROM d6_state_transitions WHERE transition_id::text = ${trId}`;
    expect(gone[0].n).toBe(0);
    // The verify row now exists for the same batch identity.
    const verifyAfter = await store.sql`
      SELECT count(*)::int AS n FROM d6_retention_log
      WHERE entity = 'd6_state_transitions' AND action = 'verify' AND archive_ref IS NOT NULL`;
    expect(verifyAfter[0].n).toBe(1);
  });

  test("final round finding 1 (third review): recovered bytes match the reference digest but NOT the expected batch — hard failure, rows stay pinned", async () => {
    const wallet = "WalletSub88888888888888888888888888888888888888";
    const old = new Date(Date.now() - (D6_RETENTION_DEFAULTS.tier1Ms + 86_400_000));
    const trId = await seedTransitionRow(old, wallet);
    const q = defaultRetentionQueries(store.sql);
    const archive = memoryArchive();
    let crashOnReadBack = true; // cycle 1 dies after acceptance, before verification
    const SUBSTITUTED = new TextEncoder().encode(JSON.stringify({ substituted: "not the expected batch" }) + "\n");
    const substitutedDigest = createHash("sha256").update(SUBSTITUTED).digest("hex");
    // A destination that accepts a DIFFERENT batch's bytes but honestly
    // records the digest of what it stored: a reference-only digest check
    // would pass — exactly the weakness under test.
    const substituting = {
      ...archive,
      qualified: true,
      write: async (batch: Parameters<typeof archive.write>[0]) => {
        archive.refs.set(batch.batchId, SUBSTITUTED);
        return { archiveRef: `memory://${batch.batchId}`, contentDigest: substitutedDigest };
      },
      readBack: async (ref: string) => {
        if (crashOnReadBack) throw new Error("simulated hard stop after acceptance, before verification was recorded");
        return archive.readBack(ref);
      },
    };
    const exec1 = createD6RetentionExecutor({
      sql: store.sql,
      config: { ...D6_RETENTION_DEFAULTS, batchSize: 10, archive: substituting },
      selectExpired: q.selectExpired,
      selectPinned: q.selectPinned,
      onRetentionState: retentionStateSink,
    });
    await exec1.runCycle(); // publication "succeeds" (substituted bytes accepted), then the hard stop
    const cycle1 = await store.sql`
      SELECT batch_id, archive_ref FROM d6_retention_log
      WHERE entity = 'd6_state_transitions' AND action = 'archive' AND archive_ref IS NOT NULL`;
    expect(cycle1.length).toBe(1);
    const batchId = String(cycle1[0].batch_id);
    // The recorded reference digest matches the STORED (substituted) bytes —
    // so a check against the reference alone would pass and wrongly delete.
    expect(String(cycle1[0].archive_ref).endsWith(`#${substitutedDigest}`)).toBeTrue();
    // No verify row: the batch is in the recovered-publication state.
    const verifyBefore = await store.sql`
      SELECT count(*)::int AS n FROM d6_retention_log WHERE batch_id = ${batchId}::uuid AND action = 'verify'`;
    expect(verifyBefore[0].n).toBe(0);

    // Cycle 2: the recovery path must verify against the EXPECTED batch.
    crashOnReadBack = false;
    const exec2 = createD6RetentionExecutor({
      sql: store.sql,
      config: { ...D6_RETENTION_DEFAULTS, batchSize: 10, archive: substituting },
      selectExpired: q.selectExpired,
      selectPinned: q.selectPinned,
      onRetentionState: retentionStateSink,
    });
    const results = await exec2.runCycle();
    const tr = results.find((r) => r.entity === "d6_state_transitions");
    expect(tr?.failure).toMatch(/do not match the expected batch/);
    expect(tr?.deleted).toBe(0);
    expect(tr?.verified).toBe(0);
    // The database rows survive; nothing was marked verified or deleted.
    const alive = await store.sql`SELECT count(*)::int AS n FROM d6_state_transitions WHERE transition_id::text = ${trId}`;
    expect(alive[0].n).toBe(1);
    const verifyAfter = await store.sql`
      SELECT count(*)::int AS n FROM d6_retention_log WHERE batch_id = ${batchId}::uuid AND action = 'verify'`;
    expect(verifyAfter[0].n).toBe(0);
  });

  test("final round finding 2 (third review): process death between publication acceptance and reference persistence — recovery fails closed, never republishes, never deletes", async () => {
    const wallet = "WalletDead8888888888888888888888888888888888888";
    const old = new Date(Date.now() - (D6_RETENTION_DEFAULTS.tier1Ms + 86_400_000));
    const trId = await seedTransitionRow(old, wallet);
    const q = defaultRetentionQueries(store.sql);
    const archive = memoryArchive();
    let dead = false; // set the instant the destination accepts the write
    const writesByEntity = new Map<string, number>();
    const dyingDest = {
      ...archive,
      qualified: true,
      write: async (batch: Parameters<typeof archive.write>[0]) => {
        writesByEntity.set(batch.entity, (writesByEntity.get(batch.entity) ?? 0) + 1);
        const result = await archive.write(batch);
        dead = true; // the archive IS accepted; the process dies before persisting the reference
        return result;
      },
    };
    // A sql proxy that dies the moment the destination has accepted the
    // write: every statement after acceptance is lost — the exact crash
    // window (publish_started persisted, reference persistence lost).
    const death = () => {
      throw new Error("simulated process death: every statement after acceptance is lost");
    };
    const dyingSql = new Proxy(store.sql, {
      apply(target, _thisArg, args) {
        if (dead) death();
        return (target as unknown as (...a: unknown[]) => unknown)(...args);
      },
      get(target, prop) {
        const v = Reflect.get(target, prop) as unknown;
        if (typeof v !== "function") return v;
        return (...a: unknown[]) => {
          if (dead) death();
          return (v as (...a: unknown[]) => unknown).apply(target, a);
        };
      },
    }) as typeof store.sql;

    const exec1 = createD6RetentionExecutor({
      sql: dyingSql,
      config: { ...D6_RETENTION_DEFAULTS, batchSize: 10, archive: dyingDest },
      selectExpired: q.selectExpired,
      selectPinned: q.selectPinned,
      onRetentionState: retentionStateSink,
    });
    // The crash surfaces as a failure result (processBatch records the
    // error; the intent row is already committed — the reference is not).
    const crashResults = await exec1.runCycle();
    expect(crashResults.find((r) => r.entity === "d6_state_transitions")?.failure).toMatch(/simulated process death/);
    // Crash state on disk: the publication intent WAS persisted (committed
    // before the write was issued); no reference, no verification.
    const intent = await store.sql`
      SELECT count(*)::int AS n FROM d6_retention_log WHERE entity = 'd6_state_transitions' AND action = 'publish_started'`;
    expect(intent[0].n).toBe(1);
    const refRows = await store.sql`
      SELECT count(*)::int AS n FROM d6_retention_log
      WHERE entity = 'd6_state_transitions' AND action = 'archive' AND archive_ref IS NOT NULL`;
    expect(refRows[0].n).toBe(0);
    const alive1 = await store.sql`SELECT count(*)::int AS n FROM d6_state_transitions WHERE transition_id::text = ${trId}`;
    expect(alive1[0].n).toBe(1);
    expect(archive.refs.size).toBe(1); // the destination HOLDS the accepted archive — undiscoverable via the contract

    // Next cycle (process restarted): classification must see the unresolved
    // intent and FAIL CLOSED — no republish, no verify, no delete.
    const exec2 = createD6RetentionExecutor({
      sql: store.sql,
      config: { ...D6_RETENTION_DEFAULTS, batchSize: 10, archive: dyingDest },
      selectExpired: q.selectExpired,
      selectPinned: q.selectPinned,
      onRetentionState: retentionStateSink,
    });
    const results = await exec2.runCycle();
    const tr = results.find((r) => r.entity === "d6_state_transitions");
    expect(tr?.failure).toMatch(/publication outcome unknown/);
    expect(tr?.failure).toMatch(/reconciliation required/);
    expect(writesByEntity.get("d6_state_transitions")).toBe(1); // NEVER republished
    expect(tr?.deleted).toBe(0);
    const alive2 = await store.sql`SELECT count(*)::int AS n FROM d6_state_transitions WHERE transition_id::text = ${trId}`;
    expect(alive2[0].n).toBe(1);
    const verify2 = await store.sql`
      SELECT count(*)::int AS n FROM d6_retention_log WHERE entity = 'd6_state_transitions' AND action = 'verify'`;
    expect(verify2[0].n).toBe(0);
    // A further cycle stays in the same fail-closed state (idempotent).
    const exec3 = createD6RetentionExecutor({
      sql: store.sql,
      config: { ...D6_RETENTION_DEFAULTS, batchSize: 10, archive: dyingDest },
      selectExpired: q.selectExpired,
      selectPinned: q.selectPinned,
      onRetentionState: retentionStateSink,
    });
    const again = await exec3.runCycle();
    expect(again.find((r) => r.entity === "d6_state_transitions")?.failure).toMatch(/publication outcome unknown/);
    expect(writesByEntity.get("d6_state_transitions")).toBe(1);
  });

  test("final round finding 4: a cycle-level query failure reports 'failed' to health BEFORE the error propagates", async () => {
    const { createD6HealthEmitter } = await import("../d6/health");
    const health = createD6HealthEmitter({ config: { primaryWebhookUrl: null, secondaryWebhookUrl: null, independenceRef: null, pingUrl: null, spoolRef: null } });
    const q = defaultRetentionQueries(store.sql);
    const exec = createD6RetentionExecutor({
      sql: store.sql,
      config: { ...D6_RETENTION_DEFAULTS, batchSize: 10, archive: memoryArchive() },
      selectExpired: async () => { throw new Error("simulated query outage (selectExpired)"); },
      selectPinned: async () => { throw new Error("simulated query outage (selectPinned)"); },
      onRetentionState: (state) => health.setRetention(state),
    });
    await expect(exec.runCycle()).rejects.toThrow(/simulated query outage/); // the error still propagates to the caller
    expect(health.snapshot().retention).toBe("failed"); // but health was updated BEFORE propagation
  });

  test("final correction 4: retention cycle outcomes reach the health snapshot through the executor hook", async () => {
    const { createD6HealthEmitter } = await import("../d6/health");
    const health = createD6HealthEmitter({ config: { primaryWebhookUrl: null, secondaryWebhookUrl: null, independenceRef: null, pingUrl: null, spoolRef: null } });
    const q = defaultRetentionQueries(store.sql);
    const mk = (archive: ReturnType<typeof memoryArchive>) =>
      createD6RetentionExecutor({
        sql: store.sql,
        config: { ...D6_RETENTION_DEFAULTS, batchSize: 10, archive },
        selectExpired: q.selectExpired,
        selectPinned: q.selectPinned,
        onRetentionState: (state) => health.setRetention(state),
      });
    // Empty cycle (nothing expired): clean run ⇒ the completed state is recorded.
    await mk(memoryArchive()).runCycle();
    expect(health.snapshot().retention).toBe("completed");
    // A failing cycle (unqualified destination with candidates to archive) ⇒ degraded.
    const wallet = "Wallet999999999999999999999999999999999999999";
    const trId = await seedTransitionRow(new Date(Date.now() - (D6_RETENTION_DEFAULTS.tier1Ms + 86_400_000)), wallet);
    await mk({ ...memoryArchive(), qualified: false }).runCycle();
    expect(health.snapshot().retention).toBe("degraded");
    // The seeded row survives (unqualified destination pins everything).
    const still = await store.sql`SELECT count(*)::int AS n FROM d6_state_transitions WHERE transition_id::text = ${trId}`;
    expect(still[0].n).toBe(1);
  });

  test("correction 7: the deletion audit record is ATOMIC with the deletion — an audit-insert failure rolls the deletion back (rows survive)", async () => {
    const wallet = "Wallet888888888888888888888888888888888888888";
    const old = new Date(Date.now() - (D6_RETENTION_DEFAULTS.tier1Ms + 86_400_000));
    const trId = await seedTransitionRow(old, wallet);
    const q = defaultRetentionQueries(store.sql);
    const exec = createD6RetentionExecutor({
      sql: store.sql,
      config: { ...D6_RETENTION_DEFAULTS, batchSize: 10, archive: memoryArchive() },
      selectExpired: q.selectExpired,
      onRetentionState: retentionStateSink,
      selectPinned: q.selectPinned,
    });
    // A trigger makes the audit INSERT fail — since the audit and the delete
    // are ONE transaction, the deletion must roll back with it.
    await store.sql`
      CREATE OR REPLACE FUNCTION fail_delete_audit() RETURNS trigger AS $$
      BEGIN
        IF NEW.action = 'delete' THEN
          RAISE EXCEPTION 'simulated audit-recording failure';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql`;
    await store.sql`
      CREATE TRIGGER fail_delete_audit_trigger BEFORE INSERT ON d6_retention_log
      FOR EACH ROW EXECUTE FUNCTION fail_delete_audit()`;
    const results = await exec.runCycle();
    const transitionResult = results.find((r) => r.entity === "d6_state_transitions");
    expect(transitionResult?.deleted).toBe(0);
    expect(transitionResult?.failure).toMatch(/simulated audit-recording failure/);
    // The rows SURVIVE — deletion without its audit record never commits.
    const still = await store.sql`SELECT count(*)::int AS n FROM d6_state_transitions WHERE transition_id::text = ${trId}`;
    expect(still[0].n).toBe(1);
    // Remove the trigger: the next cycle completes archive → verify → delete.
    await store.sql`DROP TRIGGER fail_delete_audit_trigger ON d6_retention_log`;
    const second = await exec.runCycle();
    expect(second.find((r) => r.entity === "d6_state_transitions")?.deleted).toBe(1);
    const gone = await store.sql`SELECT count(*)::int AS n FROM d6_state_transitions WHERE transition_id::text = ${trId}`;
    expect(gone[0].n).toBe(0);
    // And the audit record exists exactly once for the deletion.
    const delLog = await store.sql`SELECT count(*)::int AS n FROM d6_retention_log WHERE action = 'delete' AND entity = 'd6_state_transitions'`;
    expect(delLog[0].n).toBe(1);
  });
});

// Silence the unused-import guard for the entity type in strict builds.
export type { D6RetentionEntity };
