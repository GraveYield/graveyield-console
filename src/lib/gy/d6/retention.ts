// D6-3 retention — the complete archive → verify → delete lifecycle
// (GY-D6-SPEC-002 v1.16-draft §13.4, F5/F17/F21; storage architecture per
// D6-OD-8/9 and GY-D6-ODR-001 v1.4 §3).
//
// Terminology (§13.4, kept strictly distinct):
//   Archiving      — exporting the record WITH its evidence context to cold
//                    storage (the owner-approved Arweave immutable evidence
//                    archive). The database row still exists.
//   Verifying      — re-reading the archived bytes and matching every digest.
//                    Deletion is permitted ONLY after verification.
//   Deleting       — removing the PostgreSQL row, only after archive
//                    verification, in dependency order, in bounded batches.
//   Audit trail    — every deleted batch is permanently recorded (archive +
//                    d6_retention_log); no deletion while any surviving row
//                    still references the target.
//
// OWNER-ATTACHED SAFEGUARDS (ODR §3.3 — binding): (1) no secret/credential/
// private key/RPC credential/confidential value may enter the public archive
// — screened BEFORE every publication (immutability leaves no correction
// path); (2) only archive-eligible evidence classes may be published, with
// redaction appropriate to each class applied before publication; (3) the
// archive is never used for transactions, live queries, locking, or
// coordination; (4) a digest proves bytes, not truth — evidentiary accuracy
// is a distinct property and reports must not conflate them.
//
// FAIL-CLOSED POSTURE: the approved archival TIER is Arweave, but the
// concrete uploader service, credentials, and gateway configuration are owner
// supply (engineering never invents credentials). Until they exist the
// ArchiveDestination is unqualified: every archival attempt FAILS, every
// affected batch stays pinned, a retention-archival-failure health event
// fires, and the job retries next cycle — deletion is never reached without a
// verified archive (D6-A-10.2). This is the specified behavior when archival
// fails, not a shortcut.
//
// Deletion order (§13.4, strictly dependency-aware): (1) transitions, (2)
// alerts, (3) classifications, (4) observations, (5) monitor runs —
// references always removed before the referenced. ON DELETE RESTRICT makes
// any missed reference a hard error that aborts the batch (fail-safe, never
// silent corruption). Interrupted jobs resume from the last d6_retention_log
// batch entry: no double-deletion (log-checked), no double-archive conflict
// (D6-A-10.5).

import { createHash } from "node:crypto";
import postgres, { type Sql } from "postgres";

// ---------------------------------------------------------------------------
// Archive destination — pluggable; the Arweave tier plugs in here once the
// owner supplies the uploader service and credentials (D6-OD-8/9).
// ---------------------------------------------------------------------------

export interface ArchiveBatch {
  batchId: string;
  entity: string;
  /** NDJSON bytes: one line per record, per-line SHA-256 recorded in the manifest. */
  bytes: Uint8Array;
  manifest: ArchiveManifest;
}

export interface ArchiveManifestLine {
  lineNumber: number;
  sha256: string;
  /** Entity + row id, so the archive answers "what happened to row X". */
  ref: string;
}

export interface ArchiveManifest {
  batchId: string;
  entity: string;
  createdAtMs: number;
  lineCount: number;
  lines: ArchiveManifestLine[];
  batchSha256: string;
  /** Whole-file digest recorded in d6_retention_log.archive_ref. */
  contentDigest: string;
}

export interface ArchiveWriteResult {
  /** Owner-approved cold-storage location (Arweave transaction id / gateway ref). */
  archiveRef: string;
  contentDigest: string;
}

/**
 * The archive destination contract. `qualified=false` is the honest posture
 * while the owner has not supplied the Arweave uploader configuration: every
 * write FAILS, rows stay pinned, and the failure is alerted and logged (never
 * a local-disk stand-in — local disk is not a qualified archive and §13.4's
 * destination is the approved Arweave tier only).
 */
export interface ArchiveDestination {
  readonly qualified: boolean;
  /** Publish exact bytes; the destination MUST return the reference under
   * which the exact bytes are retrievable for read-back verification. */
  write(batch: ArchiveBatch): Promise<ArchiveWriteResult>;
  /** Read back the exact bytes at the given ref for verification. */
  readBack(archiveRef: string): Promise<Uint8Array>;
}

/** Unqualified destination: always fails closed, never a local-disk stand-in. */
export function unqualifiedArchiveDestination(reason: string): ArchiveDestination {
  return {
    qualified: false,
    async write() {
      throw new Error(`archive destination unqualified: ${reason} — batch stays pinned, retry next cycle (D6-A-10.2 posture)`);
    },
    async readBack() {
      throw new Error(`archive destination unqualified: ${reason}`);
    },
  };
}

// ---------------------------------------------------------------------------
// Redaction screening BEFORE publication (owner-attached safeguard 1+2)
// ---------------------------------------------------------------------------

/**
 * Confidential-material patterns. URL-embedded credentials and token-shaped
 * values are FLAGGED wherever they appear (they should already have been
 * removed by the class-specific redaction below — a flag after redaction
 * means the redaction failed and the batch is refused, fail closed).
 * Hex-key material is flagged ONLY in fields that are NOT digest-shaped:
 * legitimate SHA-256 digests (artifact_sha256, content digests, manifest
 * hashes) are exactly 64 hex characters and are legitimate archive content.
 */
const SECRET_PATTERNS: Array<[string, RegExp]> = [
  ["postgresql credentials in URL", /postgres(?:ql)?:\/\/[^\/\s:]+:[^@\/\s]+@/i],
  ["URL-embedded credentials", /[a-z][a-z0-9+.-]*:\/\/[^\/\s:]+:[^@\/\s]+@/i],
  ["credentials in URL query string", /[?&](token|access_token|key|secret|api_key|apikey|password)=/i],
  ["bearer/token-shaped values", /\b(sk_|ghp_|github_pat_|Bearer\s)[A-Za-z0-9_\-]{8,}/],
  ["cloud access-key shaped values", /\bAKIA[0-9A-Z]{16}\b/],
];

/**
 * Finding 5: digest exemptions are restricted to GENUINE digest fields — the
 * key must BE a digest-identity column (its name ends in an algorithm or a
 * digest synonym). A field is NOT exempt merely because its name CONTAINS
 * "ref", "archive" or "manifest": `archive_ref` holds opaque references, not
 * digests, and a 64-hex value there is still private-key material.
 */
const DIGEST_KEY_PATTERN = /(^|_)(sha256|sha512|sha384|sha1|md5|digest|checksum)$/i;

/**
 * Finding 5: explicit, entity-specific redaction rules (ODR §3.3). Each
 * archived entity declares exactly which of ITS free-text columns are
 * scrubbed before publication — the columns that can carry operator or
 * environment detail. Structured evidence columns (digests, PDAs, slots,
 * classifications) are never touched, and a sensitive value outside these
 * designated fields is caught by the fail-closed screening backstop, never
 * silently removed.
 */
const REDACTION_RULES: Record<D6RetentionEntity, ReadonlySet<string>> = {
  d6_monitor_runs: new Set(["error_summary"]),
  d6_observations: new Set(["error_code", "error_detail", "record_anomaly_detail"]),
  d6_classifications: new Set(["reason_detail"]),
  d6_state_transitions: new Set([]), // reason codes and identifiers only — no free-text field
  d6_alerts: new Set(["message"]),
};

const REDACTIONS: Array<[RegExp, string]> = [
  [/postgres(?:ql)?:\/\/[^\/\s:]+:[^@\/\s]+@[^\/\s\"]*/gi, "[redacted:credentials]"],
  [/[a-z][a-z0-9+.-]*:\/\/[^\/\s:]+:[^@\/\s]+@[^\/\s\"]*/gi, "[redacted:credentials]"],
  [/[?&](token|access_token|key|secret|api_key|apikey|password)=[^&\s\"]+/gi, "[$1=[redacted]]"],
  [/\b(sk_|ghp_|github_pat_)[A-Za-z0-9_\-]{8,}/g, "[redacted:token]"],
  [/\bAKIA[0-9A-Z]{16}\b/g, "[redacted:cloud-key]"],
];

/**
 * §13.4 / ODR §3.3 class-specific redaction, applied BEFORE serialization:
 * within the designated free-text fields of each row, credential-bearing
 * values are replaced with explicit redaction markers. Digest fields are
 * NEVER touched (they are legitimate evidence identity). Redaction is
 * field-scoped by evidence class — the screening below remains the
 * fail-closed backstop for anything outside the redacted classes.
 */
export function redactArchiveRow(row: Record<string, unknown>, entity: D6RetentionEntity): Record<string, unknown> {
  const fields = REDACTION_RULES[entity] ?? new Set<string>();
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    if (typeof value === "string" && fields.has(key)) {
      let v = value;
      for (const [re, marker] of REDACTIONS) v = v.replace(re, marker);
      out[key] = v;
    } else {
      out[key] = value;
    }
  }
  return out;
}

/**
 * Screen serialized archive lines BEFORE publication (fail-closed backstop
 * behind the class-specific redaction). Each line is parsed and walked so a
 * value's FIELD NAME protects it: a 64-hex string in a digest-shaped field
 * (sha256, content digest, manifest hash) is legitimate evidence identity;
 * the same string in any other field is private-key material and refuses the
 * batch. Credential URLs and token-shaped values are flagged wherever they
 * appear. Nothing is silently removed here — a flagged batch is refused
 * whole and its rows stay pinned.
 */
export function screenForSecrets(batch: ArchiveBatch): { ok: boolean; findings: string[] } {
  const text = new TextDecoder().decode(batch.bytes);
  const findings: string[] = [];
  const lines = text.split("\n").filter((l) => l.trim() !== "");
  for (const line of lines) {
    let row: unknown;
    try {
      row = JSON.parse(line);
    } catch {
      findings.push("unparseable archive line (refusing rather than publishing unverifiable bytes)");
      continue;
    }
    walk(row, null, findings);
  }
  return { ok: findings.length === 0, findings };
}

function walk(node: unknown, key: string | null, findings: string[]): void {
  if (Array.isArray(node)) {
    for (const v of node) walk(v, key, findings);
    return;
  }
  if (node !== null && typeof node === "object") {
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) walk(v, k, findings);
    return;
  }
  if (typeof node !== "string") return;
  const value = node;
  for (const [name, re] of SECRET_PATTERNS) {
    if (re.test(value)) findings.push(`${name}${key ? ` (field ${key})` : ""}`);
  }
  // Hex private-key material — EXCEPT in digest-shaped fields (finding 8:
  // legitimate SHA-256 digests are exactly 64 hex characters).
  if (key !== null && !DIGEST_KEY_PATTERN.test(key) && /\b[0-9a-f]{64,}\b/i.test(value)) {
    findings.push(`hex private-key material (field ${key})`);
  }
}

// ---------------------------------------------------------------------------
// Retention configuration (D6-OD-9 approved tiers — never modified here)
// ---------------------------------------------------------------------------

export interface D6RetentionConfig {
  /** Tier 1 (transitions, alerts): ≥ 3 years, then archive+delete. */
  tier1Ms: number;
  /** Unpinned (classifications, observations, runs past Tier-1 pinning): 180 d. */
  unpinnedMs: number;
  /** Max rows per deletion batch (bounded batches, §13.4). */
  batchSize: number;
  /** Archive destination (owner-supplied Arweave uploader, or unqualified). */
  archive: ArchiveDestination;
}

export const D6_RETENTION_DEFAULTS = {
  tier1Ms: 3 * 365 * 24 * 60 * 60 * 1000,
  unpinnedMs: 180 * 24 * 60 * 60 * 1000,
  batchSize: 500,
};

// ---------------------------------------------------------------------------
// Pure planning — the dependency-aware batch plan (unit-tested without a DB;
// the executor below applies exactly this plan).
// ---------------------------------------------------------------------------

export type D6RetentionEntity =
  | "d6_state_transitions"
  | "d6_alerts"
  | "d6_classifications"
  | "d6_observations"
  | "d6_monitor_runs";

/** §13.4 deletion order — references removed before the referenced. */
export const D6_RETENTION_ORDER: readonly D6RetentionEntity[] = [
  "d6_state_transitions",
  "d6_alerts",
  "d6_classifications",
  "d6_observations",
  "d6_monitor_runs",
];

/** Archive-eligible entities per the §13.4 lifecycle table (inventory
 * versions and the retention log are permanent in-DB and never archived). */
export function isArchiveEligible(entity: string): boolean {
  return entity !== "d6_inventory_versions" && entity !== "d6_retention_log";
}

export interface RetentionCandidateSet {
  /** Expired Tier-1 rows (eligible for archive+delete in THIS cycle). */
  expired: Record<D6RetentionEntity, string[]>;
  /**
   * Rows still REFERENCED by surviving rows (pinned — never deleted this
   * cycle even past their nominal period; D6-A-10.4). Pinned rows are
   * reported, not deleted; the job completes.
   */
  pinned: Record<D6RetentionEntity, string[]>;
}

/**
 * Plan one retention cycle. The plan is PURE: given expired ids and pinning
 * facts, it returns the ordered batch list honoring §13.4: transitions and
 * alerts first; classifications only when referenced by NO surviving
 * transition/alert; observations only when referenced by NO surviving
 * classification; runs only when NO observation/classification/alert
 * references them. Deletion of a batch whose archive fails is SKIPPED (rows
 * stay pinned) — the plan encodes the conditions, the executor enforces them.
 */
export function planRetentionCycle(
  candidates: RetentionCandidateSet,
  batchSize: number,
): Array<{ entity: D6RetentionEntity; batchIds: string[][] }> {
  const plan: Array<{ entity: D6RetentionEntity; batchIds: string[][] }> = [];
  const chunk = (ids: string[]): string[][] => {
    const out: string[][] = [];
    for (let i = 0; i < ids.length; i += batchSize) out.push(ids.slice(i, i + batchSize));
    return out;
  };
  const surviving = new Set<string>();
  for (const entity of D6_RETENTION_ORDER) {
    // Rows that are pinned can NEVER be in this cycle's deletion set —
    // neither by rows of the SAME entity (e.g. a classification referenced by
    // a surviving transition/alert) nor by rows of earlier entities.
    const pinnedSelf = new Set(candidates.pinned[entity]);
    const deletable = candidates.expired[entity].filter((id) => !surviving.has(id) && !pinnedSelf.has(id));
    plan.push({ entity, batchIds: chunk(deletable) });
    // After this entity's deletion, its rows no longer pin descendants —
    // modeled by NOT adding deletable rows to `surviving`; pinned rows keep
    // pinning (they survive this cycle).
    for (const id of candidates.pinned[entity]) surviving.add(id);
  }
  return plan;
}

// ---------------------------------------------------------------------------
// NDJSON export — pre-joined rows, per-line SHA-256, manifest (§13.4)
// ---------------------------------------------------------------------------

export function buildArchiveBatch(
  entity: D6RetentionEntity,
  rows: Array<Record<string, unknown>>,
  batchId: string,
  createdAtMs: number,
): ArchiveBatch {
  const lines: string[] = rows.map((r) => JSON.stringify(r));
  const body = lines.length > 0 ? lines.join("\n") + "\n" : "";
  const bytes = new TextEncoder().encode(body);
  const manifestLines: ArchiveManifestLine[] = lines.map((line, i) => ({
    lineNumber: i + 1,
    sha256: createHash("sha256").update(line).digest("hex"),
    ref: `${entity}:${String(rows[i].transition_id ?? rows[i].alert_id ?? rows[i].cls_id ?? rows[i].obs_id ?? rows[i].run_id ?? i)}`,
  }));
  const manifest: ArchiveManifest = {
    batchId,
    entity,
    createdAtMs,
    lineCount: lines.length,
    lines: manifestLines,
    batchSha256: createHash("sha256").update(body).digest("hex"),
    contentDigest: createHash("sha256").update(bytes).digest("hex"),
  };
  return { batchId, entity, bytes, manifest };
}

// ---------------------------------------------------------------------------
// Default expired/pinned queries (the §13.4 per-entity conditions)
// ---------------------------------------------------------------------------

export function defaultRetentionQueries(sql: Sql) {
  return {
    async selectExpired(entity: D6RetentionEntity, cutoff: Date, limit: number): Promise<Array<Record<string, unknown>>> {
      const timeCol =
        entity === "d6_state_transitions"
          ? "occurred_at"
          : entity === "d6_alerts"
            ? "created_at"
            : entity === "d6_classifications"
              ? "composed_at"
              : entity === "d6_observations"
                ? "observed_at"
                : "started_at";
      const idCol =
        entity === "d6_state_transitions"
          ? "transition_id"
          : entity === "d6_alerts"
            ? "alert_id"
            : entity === "d6_classifications"
              ? "cls_id"
              : entity === "d6_observations"
                ? "obs_id"
                : "run_id";
      const rows = await sql.unsafe(
        `SELECT ${idCol}::text AS id FROM ${entity} WHERE ${timeCol} < $1 ORDER BY ${timeCol} LIMIT $2`,
        [cutoff, limit],
      );
      return rows.map((r) => ({ [idCol]: r.id }));
    },
    async selectPinned(entity: D6RetentionEntity): Promise<string[]> {
      if (entity === "d6_state_transitions" || entity === "d6_alerts") return []; // deletable tier — nothing pins them
      if (entity === "d6_classifications") {
        const rows = await sql`
          SELECT DISTINCT cls_id::text AS id FROM d6_classifications c
          WHERE EXISTS (SELECT 1 FROM d6_state_transitions t WHERE t.prev_cls_id = c.cls_id OR t.new_cls_id = c.cls_id)
             OR EXISTS (SELECT 1 FROM d6_alerts a WHERE a.cls_id = c.cls_id)`;
        return rows.map((r) => r.id);
      }
      if (entity === "d6_observations") {
        const rows = await sql`
          SELECT DISTINCT o.obs_id::text AS id FROM d6_observations o
          WHERE EXISTS (SELECT 1 FROM d6_classifications c WHERE c.claim_obs_id = o.obs_id OR c.recon_obs_id = o.obs_id)`;
        return rows.map((r) => r.id);
      }
      const rows = await sql`
        SELECT DISTINCT r.run_id::text AS id FROM d6_monitor_runs r
        WHERE EXISTS (SELECT 1 FROM d6_observations o WHERE o.run_id = r.run_id)
           OR EXISTS (SELECT 1 FROM d6_classifications c WHERE c.run_id = r.run_id)
           OR EXISTS (SELECT 1 FROM d6_alerts a WHERE a.run_id = r.run_id)`;
      return rows.map((r) => r.id);
    },
  };
}

/**
 * Finding 7 — stable batch identity: a deterministic UUID derived from the
 * entity and its sorted row ids (SHA-256 → UUID layout). The same set of
 * rows maps to the same batch identity in every cycle, in every process, so
 * the `d6_retention_log` resume check (archive+verify recorded ⇒ skip
 * re-publish, proceed to delete) actually matches after an interruption.
 */
export function deterministicBatchId(entity: D6RetentionEntity, ids: string[]): string {
  const digest = createHash("sha256").update(`${entity}:${[...ids].sort().join(",")}`).digest("hex");
  const h = digest.slice(0, 32);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

// ---------------------------------------------------------------------------
// The retention executor
// ---------------------------------------------------------------------------

export interface D6RetentionResult {
  batchId: string;
  entity: D6RetentionEntity;
  archived: number;
  verified: number;
  deleted: number;
  skipped: number;
  pinnedReported: number;
  failure: string | null;
}

export interface D6RetentionExecutorDeps {
  sql: Sql;
  config: D6RetentionConfig;
  /** Expired-id queries are supplied by the caller so tests can backdate rows
   * without touching the approved thresholds. */
  selectExpired(entity: D6RetentionEntity, cutoff: Date, limit: number): Promise<Array<Record<string, unknown>>>;
  /** Referenced-id queries per entity (the pinning facts, D6-A-10.4). */
  selectPinned(entity: D6RetentionEntity): Promise<string[]>;
  /** Health event sink for retention-archival-failure (never the DB when the
   * failure IS the DB — retention failures are surfaced through the caller). */
  onHealthEvent?: (event: { kind: string; priority: string; message: string; payload: Record<string, unknown> }) => void;
  /**
   * Finding 4 (REQUIRED): the health surface for retention state — wired to
   * the ACTUAL cycle outcome on every invocation: a clean cycle reports
   * 'completed', any batch failure reports 'degraded', and a cycle-level
   * failure (query/DB exception) reports 'failed' BEFORE the error
   * propagates. Making it a required dependency ensures every runtime
   * invocation supplies it — retention outcomes cannot silently bypass the
   * health surface.
   */
  onRetentionState: (state: "degraded" | "failed" | "completed") => void;
  clock?: () => number;
}

export function createD6RetentionExecutor(deps: D6RetentionExecutorDeps) {
  const clock = deps.clock ?? Date.now;
  const { sql, config } = deps;

  async function logAction(
    batchId: string,
    action: "archive" | "verify" | "delete" | "fail" | "publish_started",
    entity: string,
    rowCount: number | null,
    archiveRef: string | null,
    errorDetail: string | null,
  ): Promise<void> {
    await sql`
      INSERT INTO d6_retention_log (batch_id, action, entity, row_count, archive_ref, error_detail, logged_at)
      VALUES (${batchId}, ${action}, ${entity}, ${rowCount}, ${archiveRef}, ${errorDetail}, ${new Date(clock())})`;
  }

  /** Resume support (D6-A-10.5): batches whose archive+verify already
   * succeeded are identified by their archive row in the log. */
  async function batchAlreadyArchivedAndVerified(batchId: string): Promise<boolean> {
    const rows = await sql`
      SELECT count(*)::text AS n FROM d6_retention_log
      WHERE batch_id = ${batchId} AND action = 'verify'`;
    return rows[0] !== undefined && Number(rows[0].n) > 0;
  }

  /**
   * Final round (third review), finding 2: TRUE when a publication intent is
   * recorded for this batch but no accepted archive reference ever was — the
   * crash window between the destination accepting the write and the
   * reference being persisted (or a crash before the write was issued). The
   * destination contract (write/readBack ONLY — verified: no listing, no
   * lookup by batch identity, no idempotency guarantee) gives NO way to
   * discover an archive accepted in the lost attempt, so the publication
   * outcome is UNKNOWN and the only safe action is to fail closed.
   */
  async function hasUnresolvedPublishIntent(batchId: string): Promise<boolean> {
    const rows = await sql`
      SELECT count(*)::text AS n FROM d6_retention_log
      WHERE batch_id = ${batchId} AND action = 'publish_started'`;
    return rows[0] !== undefined && Number(rows[0].n) > 0;
  }

  /**
   * Final round finding 3: the archive reference persisted IMMEDIATELY after
   * a successful publication ("ref#content-digest"), if this batch was
   * published in an earlier attempt whose verification never got recorded.
   * The next cycle must retrieve and verify THAT exact archive — never
   * publish the batch again.
   */
  async function persistedArchiveRef(batchId: string): Promise<string | null> {
    const rows = await sql`
      SELECT archive_ref FROM d6_retention_log
      WHERE batch_id = ${batchId} AND action = 'archive' AND archive_ref IS NOT NULL
      ORDER BY log_id DESC LIMIT 1`;
    return rows[0] ? String(rows[0].archive_ref) : null;
  }

  return {
    /** Run ONE full retention cycle. Safe to retry; resumable; monotonic.
     * Within the cycle the §13.4 sequence re-evaluates until stable: rows
     * unpinned by an earlier batch of the SAME cycle (e.g. classifications
     * whose transitions were just archived-and-deleted) follow in the
     * cascade (classifications → observations → runs) instead of waiting
     * for the next cycle. Bounded passes; each pass is a full plan. */
    async runCycle(): Promise<D6RetentionResult[]> {
      const all: D6RetentionResult[] = [];
      try {
        for (let pass = 0; pass < 6; pass++) {
          const results = await this.runPass();
          all.push(...results);
          if (!results.some((r) => r.deleted > 0)) break;
        }
      } catch (e) {
        // Finding 4: a cycle-level failure (e.g. a query/DB exception from
        // selectExpired/selectPinned) updates health to 'failed' BEFORE the
        // error propagates to the caller — the snapshot must never keep a
        // stale state through a failing cycle.
        deps.onRetentionState("failed");
        throw e;
      }
      // The snapshot reflects the ACTUAL cycle outcome.
      deps.onRetentionState(all.some((r) => r.failure !== null) ? "degraded" : "completed");
      return all;
    },

    async runPass(): Promise<D6RetentionResult[]> {
      const now = new Date(clock());
      const results: D6RetentionResult[] = [];
      const tier1Cutoff = new Date(now.getTime() - config.tier1Ms);
      const unpinnedCutoff = new Date(now.getTime() - config.unpinnedMs);

      const candidates: RetentionCandidateSet = {
        expired: {
          d6_state_transitions: (await deps.selectExpired("d6_state_transitions", tier1Cutoff, config.batchSize)).map((r) => String(r.transition_id)),
          d6_alerts: (await deps.selectExpired("d6_alerts", tier1Cutoff, config.batchSize)).map((r) => String(r.alert_id)),
          d6_classifications: (await deps.selectExpired("d6_classifications", unpinnedCutoff, config.batchSize)).map((r) => String(r.cls_id)),
          d6_observations: (await deps.selectExpired("d6_observations", unpinnedCutoff, config.batchSize)).map((r) => String(r.obs_id)),
          d6_monitor_runs: (await deps.selectExpired("d6_monitor_runs", unpinnedCutoff, config.batchSize)).map((r) => String(r.run_id)),
        },
        pinned: {
          d6_state_transitions: [],
          d6_alerts: [],
          d6_classifications: await deps.selectPinned("d6_classifications"),
          d6_observations: await deps.selectPinned("d6_observations"),
          d6_monitor_runs: await deps.selectPinned("d6_monitor_runs"),
        },
      };

      const plan = planRetentionCycle(candidates, config.batchSize);
      for (const { entity, batchIds } of plan) {
        for (const ids of batchIds) {
          if (ids.length === 0) continue;
          // Finding 7: the batch identity is STABLE — a deterministic
          // function of the entity and its row ids, not a fresh UUID per
          // attempt. An interrupted archive/verify/delete cycle therefore
          // RESUMES under the same identity on the next cycle (the resume
          // check matches) instead of republishing the same evidence as a
          // new batch.
          const batchId = deterministicBatchId(entity, ids);
          results.push(await this.processBatch(batchId, entity, ids));
        }
      }
      return results;
    },

    /** Archive → verify → delete ONE batch (§13.4; D6-A-10.1–10.6). */
    async processBatch(batchId: string, entity: D6RetentionEntity, ids: string[]): Promise<D6RetentionResult> {
      const result: D6RetentionResult = {
        batchId,
        entity,
        archived: 0,
        verified: 0,
        deleted: 0,
        skipped: 0,
        pinnedReported: 0,
        failure: null,
      };
      try {
        // Re-check pinning immediately before delete (the §13.4 invariant is
        // enforced by ON DELETE RESTRICT as the hard backstop).
        const pinnedNow = await deps.selectPinned(entity);
        const deletable = ids.filter((id) => !pinnedNow.includes(id));
        result.skipped += ids.length - deletable.length;
        result.pinnedReported = pinnedNow.length;
        if (deletable.length === 0) return result;

        // Resume check: an earlier attempt of this batch already archived AND
        // verified (same batchId) ⇒ skip re-archive, go to delete (no
        // double-archive conflict, D6-A-10.5).
        const alreadyVerified = await batchAlreadyArchivedAndVerified(batchId);
        let archiveRef: string | null = null;

        // Final round finding 3: published-but-unverified recovery — the
        // reference is already persisted from the successful publication, so
        // this cycle RETRIEVES AND VERIFIES that exact archive; the batch is
        // NEVER published again.
        const recoveredRef = alreadyVerified ? null : await persistedArchiveRef(batchId);
        if (recoveredRef) {
          // Final round (third review), finding 1: verify the recovered
          // archive against the EXPECTED batch — not merely against the
          // digest embedded in the persisted reference. The reference digest
          // only proves "these are the bytes that were accepted"; it does
          // NOT prove the archive contains THIS batch's expected content
          // (a substituted or wrong batch whose bytes hash to the recorded
          // digest would pass a reference-only check). Reconstruct the
          // expected batch from the current rows under the same stable batch
          // identity and require exact byte + digest agreement.
          const hashIdx = recoveredRef.lastIndexOf("#");
          const ref = hashIdx >= 0 ? recoveredRef.slice(0, hashIdx) : recoveredRef;
          const recordedDigest = hashIdx >= 0 ? recoveredRef.slice(hashIdx + 1) : null;
          const rawRows = await this.exportRows(entity, deletable);
          if (rawRows.length !== deletable.length) {
            throw new Error(`export row count mismatch for ${entity}: expected ${deletable.length}, got ${rawRows.length}`);
          }
          const expectedRows = rawRows.map((row) => redactArchiveRow(row, entity));
          const expected = buildArchiveBatch(entity, expectedRows, batchId, clock());
          let readBack: Uint8Array;
          try {
            readBack = await config.archive.readBack(ref);
          } catch (e) {
            const detail = e instanceof Error ? e.message : String(e);
            await logAction(batchId, "fail", entity, deletable.length, recoveredRef, `verify: recovered archive retrieval failed: ${detail}`);
            throw new Error(`archive verification failed for the recovered publication: the persisted reference could not be retrieved (${detail}) — deletion skipped, rows stay pinned`);
          }
          const recomputed = createHash("sha256").update(readBack).digest("hex");
          // Exact expected NDJSON bytes prove entity, batch identity, and the
          // record set in one check (the bytes are the redacted rows under
          // this batchId; the batch id is a pure function of entity+ids, so
          // reaching this path already implies the same record set).
          // contentDigest covers the whole file; the manifest line digests
          // are derived from the same bytes and therefore agree when the
          // bytes agree.
          const exactExpected =
            recordedDigest !== null &&
            recomputed === recordedDigest &&
            recomputed === expected.manifest.contentDigest &&
            new TextDecoder().decode(readBack) === new TextDecoder().decode(expected.bytes);
          if (!exactExpected) {
            await logAction(batchId, "fail", entity, deletable.length, recoveredRef, "verify: recovered archive does not match the expected batch");
            throw new Error("archive verification failed for the recovered publication: retrieved bytes do not match the expected batch (entity / batch identity / record set) — deletion skipped, rows stay pinned");
          }
          result.verified = deletable.length;
          archiveRef = recoveredRef;
          await logAction(batchId, "verify", entity, deletable.length, archiveRef, null);
        } else if (!alreadyVerified) {
          // Final round (third review), finding 2: an unresolved publication
          // intent (recorded before the write was issued, no persisted
          // reference) means the publication outcome is UNKNOWN — the write
          // may or may not have been accepted before the process stopped.
          // With no discovery/idempotency capability at the destination,
          // republishing could double-archive. FAIL CLOSED: require explicit
          // reconciliation; rows stay pinned; nothing is verified or deleted.
          if (await hasUnresolvedPublishIntent(batchId)) {
            result.failure =
              "publication outcome unknown: a publication intent is recorded for this batch but no accepted archive reference was persisted (process stopped between intent and reference persistence); the archive destination provides no lookup by batch identity, so exactly-once cannot be established — explicit reconciliation required, rows stay pinned";
            return result;
          }
          if (!config.archive.qualified) {
            throw new Error("archive destination unqualified (owner Arweave configuration outstanding, D6-OD-8/9) — rows stay pinned");
          }
          const rawRows = await this.exportRows(entity, deletable);
          if (rawRows.length !== deletable.length) {
            throw new Error(`export row count mismatch for ${entity}: expected ${deletable.length}, got ${rawRows.length}`);
          }
          // §13.4/ODR §3.3: class-specific redaction BEFORE serialization —
          // designated free-text fields are scrubbed of credential material;
          // digest fields are never touched. The screening below remains the
          // fail-closed backstop.
          const rows = rawRows.map((row) => redactArchiveRow(row, entity));
          const batch = buildArchiveBatch(entity, rows, batchId, clock());
          // Owner-attached safeguard: screen BEFORE publication.
          const screen = screenForSecrets(batch);
          if (!screen.ok) {
            throw new Error(`archive batch failed secret screening: ${screen.findings.join("; ")} — nothing published, rows stay pinned`);
          }
          // Publish exact bytes (§13.4/ODR §3.2: read-back verification against
          // recorded digests BEFORE any row deletion).
          let written: ArchiveWriteResult;
          try {
            // Crash-window marker: committed BEFORE the write is issued. If
            // the process stops anywhere between here and the reference
            // persistence below, the next cycle classifies the batch as
            // publication-ambiguous and fails closed (no silent republish).
            await logAction(batchId, "publish_started", entity, rows.length, null, null);
            written = await config.archive.write(batch);
          } catch (e) {
            const detail = e instanceof Error ? e.message : String(e);
            // A thrown write is also ambiguous (the request may have been
            // accepted with the response lost): the intent row above stays
            // unresolved on purpose — reconciliation, not a silent retry.
            await logAction(batchId, "fail", entity, rows.length, null, `archive: ${detail}`).catch(() => {});
            throw new Error(`archival failed: ${detail}`);
          }
          result.archived = rows.length;
          archiveRef = `${written.archiveRef}#${written.contentDigest}`;
          // Final round finding 3: persist the archive reference IMMEDIATELY
          // after successful publication (a separate, already-committed
          // statement — before verification). If execution stops before the
          // verification row is written, the next cycle resumes from THIS
          // reference and verifies the exact published bytes.
          await logAction(batchId, "archive", entity, rows.length, archiveRef, null);

          // VERIFY: re-read the archived bytes and match every digest.
          const readBack = await config.archive.readBack(written.archiveRef);
          const recomputed = createHash("sha256").update(readBack).digest("hex");
          const exactBytes = recomputed === batch.manifest.contentDigest &&
            new TextDecoder().decode(readBack) === new TextDecoder().decode(batch.bytes);
          if (!exactBytes) {
            await logAction(batchId, "fail", entity, rows.length, archiveRef, "verify: read-back digest mismatch");
            throw new Error("archive verification failed (read-back digest mismatch) — deletion skipped, rows stay pinned");
          }
          result.verified = rows.length;
          await logAction(batchId, "verify", entity, rows.length, archiveRef, null);
        } else {
          archiveRef = null; // recovered from a previous cycle's verified log
        }

        // DELETE + AUDIT — ONE transaction (finding 7): the deletion record
        // commits atomically with the deletion, so there is no window in
        // which rows are gone but the audit log does not say so. ON DELETE
        // RESTRICT aborts the batch on any missed reference (fail-safe,
        // D6-A-10.3/4.11); a failure in the audit insert rolls the deletion
        // back too.
        await sql.begin(async (tx) => {
          const placeholders = deletable.map((_, i) => `$${i + 1}`).join(",");
          const idParams = [...deletable];
          if (entity === "d6_state_transitions") {
            await tx.unsafe(`DELETE FROM d6_state_transitions WHERE transition_id IN (${placeholders})`, idParams);
          } else if (entity === "d6_alerts") {
            await tx.unsafe(`DELETE FROM d6_alerts WHERE alert_id IN (${placeholders})`, idParams);
          } else if (entity === "d6_classifications") {
            await tx.unsafe(`DELETE FROM d6_classifications WHERE cls_id IN (${placeholders})`, idParams);
          } else if (entity === "d6_observations") {
            await tx.unsafe(`DELETE FROM d6_observations WHERE obs_id IN (${placeholders})`, idParams);
          } else {
            await tx.unsafe(`DELETE FROM d6_monitor_runs WHERE run_id::text IN (${placeholders})`, idParams);
          }
          await tx.unsafe(
            `INSERT INTO d6_retention_log (batch_id, action, entity, row_count, archive_ref, error_detail, logged_at)
             VALUES ($1::uuid, 'delete', $2, $3, $4, NULL, $5)`,
            [batchId, entity, deletable.length, archiveRef, new Date(clock())],
          );
        });
        result.deleted = deletable.length;
        return result;
      } catch (e) {
        const detail = e instanceof Error ? e.message : String(e);
        result.failure = detail;
        // Permanent audit of the failure (F21); rows stay pinned; the health
        // event goes through the caller's sink — never written INTO the store
        // as a d6_alerts row by D6-3 (delivery pipeline is D6-4).
        await logAction(batchId, "fail", entity, null, null, detail).catch(() => {});
        deps.onHealthEvent?.({
          kind: "retention-archival-failure",
          priority: "high",
          message: `retention batch ${batchId} for ${entity} failed: ${detail}`,
          payload: { batchId, entity, detail },
        });
        return result;
      }
    },

    /** Pre-joined export rows (§13.4: every line carries its evidence context). */
    async exportRows(entity: D6RetentionEntity, ids: string[]): Promise<Array<Record<string, unknown>>> {
      const placeholders = ids.map((_, i) => `$${i + 1}`).join(",");
      const idParams = [...ids];
      if (entity === "d6_state_transitions") {
        return await sql.unsafe(
          `SELECT t.*, p.classification AS prev_classification_full, n.claim_evidence AS new_claim_evidence,
                  n.authoritative AS new_authoritative, n.governing_context_slot AS new_governing_slot,
                  r_genesis.genesis_hash AS new_genesis_hash
           FROM d6_state_transitions t
           LEFT JOIN d6_classifications p ON p.cls_id = t.prev_cls_id
           LEFT JOIN d6_classifications n ON n.cls_id = t.new_cls_id
           LEFT JOIN d6_observations r_genesis ON r_genesis.obs_id = n.claim_obs_id
           WHERE t.transition_id IN (${placeholders}) ORDER BY t.transition_id`,
          idParams,
        );
      }
      if (entity === "d6_alerts") {
        return await sql.unsafe(
          `SELECT a.*, r.started_at AS run_started_at, r.outcome AS run_outcome, r.run_key AS run_key
           FROM d6_alerts a
           LEFT JOIN d6_monitor_runs r ON r.run_id = a.run_id
           WHERE a.alert_id IN (${placeholders}) ORDER BY a.alert_id`,
          idParams,
        );
      }
      if (entity === "d6_classifications") {
        return await sql.unsafe(
          `SELECT c.*, r.run_key, r.started_at AS run_started_at, r.outcome AS run_outcome,
                  obs_claim.provider_id AS claim_provider_id, obs_claim.context_slot AS claim_context_slot,
                  obs_recon.artifact_status AS recon_artifact_status
           FROM d6_classifications c
           LEFT JOIN d6_monitor_runs r ON r.run_id = c.run_id
           LEFT JOIN d6_observations obs_claim ON obs_claim.obs_id = c.claim_obs_id
           LEFT JOIN d6_observations obs_recon ON obs_recon.obs_id = c.recon_obs_id
           WHERE c.cls_id IN (${placeholders}) ORDER BY c.cls_id`,
          idParams,
        );
      }
      if (entity === "d6_observations") {
        return await sql.unsafe(
          `SELECT o.*, r.run_key, r.started_at AS run_started_at
           FROM d6_observations o
           LEFT JOIN d6_monitor_runs r ON r.run_id = o.run_id
           WHERE o.obs_id IN (${placeholders}) ORDER BY o.obs_id`,
          idParams,
        );
      }
      return await sql.unsafe(
        `SELECT r.*,
                (SELECT json_agg(f) FROM (
                   SELECT provider_id, response_status, context_slot, evidence_class, genesis_hash
                   FROM d6_observations o WHERE o.run_id = r.run_id
                 ) f) AS observation_summary,
                (SELECT json_agg(c) FROM (
                   SELECT wallet, classification, claim_evidence, artifact_reconciliation, authoritative
                   FROM d6_classifications c WHERE c.run_id = r.run_id
                 ) c) AS classification_summary
         FROM d6_monitor_runs r
         WHERE r.run_id::text IN (${placeholders}) ORDER BY r.run_id`,
        idParams,
      );
    },
  };
}
