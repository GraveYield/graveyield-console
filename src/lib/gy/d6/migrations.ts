// D6-3 store — migrations (GY-D6-SPEC-002 v1.16-draft §13.2).
//
// The SQL below is the §13.2 data model applied verbatim (table names,
// columns, CHECK constraints, UNIQUE constraints, indexes, and the comments'
// normative intent). All FKs are ON DELETE RESTRICT so retention can never
// orphan evidence (§13.2 constraint review / §13.4). Migration application is
// safe to retry: each migration runs in ONE transaction together with its
// ledger row (d6_schema_migrations — an infrastructure bookkeeping table,
// NOT part of the evidence model), so a failed application leaves no partial
// schema and no unrecorded application. Migrations are append-only: a new
// spec revision adds a new numbered migration; applied ones are never edited.

export interface D6Migration {
  id: number;
  name: string;
  sql: string;
}

const MIGRATION_001_INITIAL_SCHEMA = `
-- ─── Monitor runs ────────────────────────────────────────────────────────
-- Purpose: one row per logical monitoring execution (scheduled or on-demand).
-- Lifecycle: inserted at run start (outcome = 'running'), updated at completion.
CREATE TABLE d6_monitor_runs (
  run_id           UUID PRIMARY KEY,
  run_kind         TEXT NOT NULL CHECK (run_kind IN ('scheduled','on_demand')),
  run_key          TEXT NOT NULL UNIQUE,        -- "{kind}:{minute_bucket}:{scope}" — kinds cannot collide (F4)
  trigger_context  JSONB,                       -- on-demand: wallet/request id; scheduled: scheduler instance
  started_at       TIMESTAMPTZ NOT NULL,
  finished_at      TIMESTAMPTZ,
  outcome          TEXT NOT NULL DEFAULT 'running',
                   -- running | completed | retry-exhausted | inventory-rejected | cluster-mismatch
                   -- | artifact-unavailable | d5-gate-unsatisfied | aborted
  software_version TEXT NOT NULL,
  cluster          TEXT,
  genesis_hash     TEXT,
  inventory_id     TEXT,                        -- nullable: run may abort before inventory load
  inventory_status TEXT,                        -- approved | rejected | stale | missing | unverifiable
  artifact_sha256  TEXT,                        -- nullable: artifact may be missing/invalid (F4)
  artifact_status  TEXT,                        -- verified | missing | stale | corrupt | mismatch | d5-gated | not-loaded
  d5_acceptance_ref TEXT,                       -- nullable; recorded when the gate was evaluated
  provider_freshness JSONB,                     -- §9.3: per-provider head probes, head_lag, freshness status (F15)
  freshness_assurance TEXT NOT NULL DEFAULT 'relative-only',
                              -- F22: documented freshness assurance level; no absolute anchor exists (§9.3)
  provider_independence_ref TEXT,               -- F22: owner-recorded provider-independence evidence reference (§10.7)
  clock_offset_estimate_ms BIGINT,              -- F24 (v1.4): median-of-window host NTP offset estimate; NULL when unavailable
  clock_offset_uncertainty_ms BIGINT,           -- F24 (v1.4): recorded uncertainty bound for the estimate; NULL when unavailable
  time_reference_status TEXT,                   -- F24 (v1.4): ok | degraded | unavailable | non-independent
  error_summary    TEXT
);

-- ─── Observations ────────────────────────────────────────────────────────
-- Purpose: ONE row per (wallet × provider × attempt) within a run. This is the
-- atomic evidence unit; every provider's evidence is its own row.
-- Lifecycle: append-only; never updated; retained per §13.4 tiers.
CREATE TABLE d6_observations (
  obs_id            BIGSERIAL PRIMARY KEY,
  run_id            UUID NOT NULL REFERENCES d6_monitor_runs(run_id) ON DELETE RESTRICT,
  wallet            TEXT NOT NULL,              -- base58
  provider_id       TEXT NOT NULL,              -- URL minus credentials
  provider_role     TEXT NOT NULL CHECK (provider_role IN ('primary','secondary')),
  attempt_no        INT  NOT NULL DEFAULT 1,
  purpose           TEXT NOT NULL CHECK (purpose IN ('scheduled','on_demand')),
  evidence_class    TEXT NOT NULL CHECK (evidence_class IN ('authoritative','provisional')),
       -- provisional = confirmed-commitment OR single-provider OR batch-unavailable OR any failed/stale read.
       -- The classification composer may only consume 'authoritative' rows for authoritative states (F2).
  commitment        TEXT NOT NULL,              -- finalized | confirmed
  rpc_method        TEXT NOT NULL,              -- get_multiple_accounts | get_account_info
  batch_shared_context BOOLEAN NOT NULL DEFAULT TRUE,
       -- FALSE ⇒ separate calls ⇒ automatically provisional (F3)
  reference_slot    BIGINT,                     -- pre-flight getSlot(finalized) — lag anchor only
  min_context_slot  BIGINT,
  context_slot      BIGINT,                     -- the shared batch context.slot; NULL when the call failed
  context_stale     BOOLEAN NOT NULL DEFAULT FALSE,
       -- F20: TRUE when context_slot is older than the latest accepted authoritative context_slot for
       -- this wallet at composition time; stale rows never feed authoritative composition (§13.3)
  lock_key_hash     BIGINT,
       -- F20: the 64-bit advisory-lock key this wallet serialized on (audit of the §13.3 mapping)
  response_status   TEXT NOT NULL CHECK (response_status IN
                     ('ok','timeout','error','stale','below_min_context','batch_unavailable')),
  error_code        TEXT,                       -- nullable: NULL when response_status = 'ok'
  error_detail      TEXT,
  -- Claim-evidence fields (NULL = unknown — never falsified):
  claim_record_pda       TEXT,
  claim_record_present   BOOLEAN,             -- NULL = unknown
  claim_record_owner_valid BOOLEAN,           -- account owner == configured GraveVault program id
  claim_record_discriminator_valid BOOLEAN,
  claim_record_data      JSONB,               -- decoded fields; anomalies flagged not nulled (F9)
  claimed_at_slot       BIGINT,               -- on-chain claim slot decoded from the record (F24; NULL if undecoded)
  claimed_at_ts         BIGINT,               -- on-chain claim Unix timestamp decoded from the record (F24)
  record_anomaly         BOOLEAN NOT NULL DEFAULT FALSE,
  record_anomaly_detail  TEXT,
  pool_registry_present  BOOLEAN,
  pool_registry_amm_program_id TEXT,          -- chain-read AMM identity (F10 authoritative source)
  -- Artifact-reconciliation fields (NULL = unknown/not applicable — F4):
  artifact_sha256   TEXT,
  artifact_status   TEXT,                      -- verified | missing | stale | corrupt | mismatch | d5-gated | not-evaluated
  leaf_present      BOOLEAN,
  proof_verified    BOOLEAN,
  -- Identity bindings recorded per provider:
  genesis_hash      TEXT,
  gravevault_program_id TEXT,                  -- configured value used for derivation/owner checks
  expected_amm_program_id TEXT,                -- optional cross-check pin used, if any
  identity_ok       BOOLEAN,                   -- overall §10.4 binding result
  inventory_id      TEXT,                      -- nullable: inventory may be rejected/missing
  inventory_status  TEXT,
  observed_at       TIMESTAMPTZ NOT NULL,
  UNIQUE (run_id, wallet, provider_id, attempt_no)   -- idempotent retries; concurrent workers no-op on violation
);
CREATE INDEX idx_obs_wallet_time ON d6_observations(wallet, observed_at DESC);
CREATE INDEX idx_obs_run         ON d6_observations(run_id);

-- ─── Classifications ─────────────────────────────────────────────────────
-- Purpose: the composed per-wallet result of a run — the two dimensions plus
-- the classification they yield (§8.2). One per wallet per run.
-- Lifecycle: append-only; inserted transactionally with its observations.
CREATE TABLE d6_classifications (
  cls_id             BIGSERIAL PRIMARY KEY,
  run_id             UUID NOT NULL REFERENCES d6_monitor_runs(run_id) ON DELETE RESTRICT,
  wallet             TEXT NOT NULL,
  classification     TEXT NOT NULL CHECK (classification IN
                      ('claimed','confirmed-unclaimed','wallet-without-leaf','unverified')),
  claim_evidence     TEXT NOT NULL CHECK (claim_evidence IN
                      ('record-present','record-absent','record-unavailable')),
  artifact_reconciliation TEXT NOT NULL CHECK (artifact_reconciliation IN
                      ('verified','unavailable','stale','corrupt','mismatch','d5-gated','not-applicable')),
  authoritative      BOOLEAN NOT NULL,         -- FALSE = provisional-only composition (no transitions allowed from it)
  reason_code        TEXT,                     -- §8.5; required when unverified
  reason_detail      TEXT,
  claim_obs_id       BIGINT REFERENCES d6_observations(obs_id) ON DELETE RESTRICT,   -- governing claim-evidence row
  recon_obs_id       BIGINT REFERENCES d6_observations(obs_id) ON DELETE RESTRICT,   -- governing reconciliation row (nullable)
  disagreement       BOOLEAN NOT NULL DEFAULT FALSE,  -- durable evidence of provider disagreement (F4)
  disagreement_detail JSONB,
  governing_context_slot BIGINT,              -- F20: highest valid provider context slot governing this composition
  composed_at        TIMESTAMPTZ NOT NULL,
  UNIQUE (run_id, wallet)                      -- one composition per wallet per run
);

-- ─── State transitions ───────────────────────────────────────────────────
-- Purpose: the auditable change history of authoritative classifications.
-- Lifecycle: append-only; inserted transactionally with the new classification;
-- retained ≥ 3 years with its pinned evidence (§13.4).
CREATE TABLE d6_state_transitions (
  transition_id      BIGSERIAL PRIMARY KEY,
  wallet             TEXT NOT NULL,
  pool_address       TEXT NOT NULL,
  cluster            TEXT NOT NULL,
  inventory_id       TEXT NOT NULL,
  prev_cls_id        BIGINT REFERENCES d6_classifications(cls_id) ON DELETE RESTRICT,  -- NULL = first observation
  new_cls_id         BIGINT NOT NULL REFERENCES d6_classifications(cls_id) ON DELETE RESTRICT,
  prev_classification TEXT,                    -- denormalized for archive readability; NULL = first
  new_classification TEXT NOT NULL,
  prev_reason_code   TEXT,
  new_reason_code    TEXT,
  claimed_record_slot BIGINT,                 -- when new_classification = 'claimed'
  occurred_at        TIMESTAMPTZ NOT NULL,
  detection_latency_seconds INT,               -- F11/F24/F26: composed_at − claimed_at_ts (end − start; on-chain seconds × 1000 → ms → s),
                                               -- §12.9 direction/units/outcome rules; budget-alarm input (the v1.2 slot-time proxy is discarded)
  recorded_from      TEXT NOT NULL CHECK (recorded_from IN ('scheduled','on_demand'))
);
-- Only authoritative classifications may source a transition:
-- enforced in the writer (composer refuses provisional → transition) and by test (D6-A-4.6).

-- ─── Alerts ──────────────────────────────────────────────────────────────
-- Purpose: operator-facing events with dedup, ack, and escalation.
-- Lifecycle: inserted on trigger; updated only for delivery/ack/escalation fields.
-- D6-3 creates this table (part of the §13.2 schema, §18.1 PR 4) but does NOT
-- implement the alert/delivery pipeline — that is D6-4 (§18.1 PR 5).
CREATE TABLE d6_alerts (
  alert_id       BIGSERIAL PRIMARY KEY,
  alert_key      TEXT NOT NULL UNIQUE,         -- dedup key per §12.5
  priority       TEXT NOT NULL CHECK (priority IN ('info','warning','high','critical')),
  kind           TEXT NOT NULL,                -- claimed-detection | provisional-signal | unverified-persistent |
                                                -- disagreement | monitoring-halted | heartbeat-missed | d5-gated | delivery-failure
  wallet         TEXT,
  run_id         UUID REFERENCES d6_monitor_runs(run_id) ON DELETE RESTRICT,
  cls_id         BIGINT REFERENCES d6_classifications(cls_id) ON DELETE RESTRICT,   -- nullable: some alerts have no classification
  message        TEXT NOT NULL,
  payload        JSONB,
  created_at     TIMESTAMPTZ NOT NULL,
  delivery_status TEXT NOT NULL DEFAULT 'pending',  -- pending | delivered | failed | retrying | escalated | replayed | undeliverable
                                                -- 'delivered'/'replayed' require channel acknowledgment (F12/F12-C); see delivery_state semantics (§12.8)
  delivery_channel TEXT NOT NULL DEFAULT 'store-path', -- store-path | out-of-band (F12: retrospective OOB rows)
  delivered_at   TIMESTAMPTZ,                 -- F24: channel-acknowledged delivery time; NULL until confirmed (never imputed)
  delivery_state TEXT,                        -- F12-C (v1.4) / F29 (v1.5): branching §12.8 machine — recoverable: created | persisted |
                                              -- delivery-attempted | failed | retrying | escalated; terminal: acknowledged | recovered-replayed (success),
                                              -- permanently-undeliverable (failure); acknowledgment and failure are alternative attempt outcomes (§12.8)
  delivery_attempts INT NOT NULL DEFAULT 0,   -- F12-C (v1.4): transport attempts made (in-run + spool retries)
  last_delivery_attempt_at TIMESTAMPTZ,       -- F12-C (v1.4): initiation time of the most recent attempt (never a delivery time)
  delivery_ack_kind TEXT,                     -- F12-C (v1.4): http-2xx | mail-accepted | NULL — machine acceptance kind (§12.8)
  spool_event_id  TEXT,                       -- F12-C (v1.4): spool event id when the event was (or must be) durably spooled;
                                              -- reconciled from the external spool after store recovery
  delivery_attempt_kind TEXT,                -- F29 (v1.7): attempt kind of the current/most recent delivery attempt —
                                             -- initial | retry | failover | replay (§12.8); determines the success target
                                             -- (initial/retry/failover → acknowledged; replay → recovered-replayed); the writer
                                             -- rejects attempt-kind mismatches; every transition also records the kind in
                                             -- event_state_history
  duplicate_delivery_count INT NOT NULL DEFAULT 0,
                                              -- F28 (v1.5; semantics corrected v1.6): count of **confirmed** duplicate deliveries —
                                              -- duplicates evidenced by destination-side proof that the same event id was processed
                                              -- more than once (§12.8 three-class model); runner-observed replay/duplicate attempts
                                              -- are recorded in the delivery trail (delivery_attempts, event_state_history) and
                                              -- potential duplicates (destination receipt unknown) are disclosed but NOT counted
                                              -- here; evidence recorded, never hidden; 0 without destination-side duplicate evidence
  event_state_history JSONB NOT NULL DEFAULT '[]',
                                              -- F29 (v1.5; attempt kind added v1.7): ordered §12.8 transition log [{from,to,at,actor,attempt_kind,note}] — every state change of the
                                              -- event-delivery machine; the writer rejects transitions outside the §12.8 permitted table
  acknowledged_by TEXT, acknowledged_at TIMESTAMPTZ, escalated BOOLEAN NOT NULL DEFAULT FALSE
);

-- ─── Inventory versions ──────────────────────────────────────────────────
-- Purpose: registry of approved inventory versions with verifiable approval
-- evidence (F7). The document bytes live in repo history; this table records
-- the verification result and binds digests to observations.
-- Lifecycle: insert-only at first load of each version.
CREATE TABLE d6_inventory_versions (
  inventory_id     TEXT PRIMARY KEY,            -- SHA-256 of canonical bytes
  version          INT  NOT NULL,
  commit_sha       TEXT NOT NULL,               -- the introducing commit on main
  approver_login   TEXT NOT NULL,               -- allowlisted owner account (F7)
  signature_verified BOOLEAN NOT NULL,          -- commit verification result
  approval_reference TEXT NOT NULL,             -- owner decision record id
  completeness_attested BOOLEAN NOT NULL,      -- §7.2 attestation present
  effective_date   DATE NOT NULL,
  wallet_count     INT  NOT NULL,
  superseded_by    TEXT,
  verified_at      TIMESTAMPTZ NOT NULL
);

-- ─── Retention audit log (F21, new in v1.3) ──────────────────────────────
-- Purpose: permanent audit of every retention action (archive, verify,
-- delete, failure). Never deleted; the durable answer to "what happened
-- to row X after deletion". No incoming FKs; pins nothing.
CREATE TABLE d6_retention_log (
  log_id        BIGSERIAL PRIMARY KEY,
  batch_id      UUID NOT NULL,
  action        TEXT NOT NULL CHECK (action IN ('archive','verify','delete','fail')),
  entity        TEXT NOT NULL,                 -- table affected by the action
  row_count     INT,
  archive_ref   TEXT,                          -- cold-storage location + manifest digest
  error_detail  TEXT,
  logged_at     TIMESTAMPTZ NOT NULL
);

-- ─── Infrastructure bookkeeping (NOT part of the §13.2 evidence model) ───
-- Migration ledger: created by applyMigrations() before any migration runs
-- (it is the ledger that records this migration's application) — not part of
-- the migration SQL itself.
`;

const MIGRATION_002_RETENTION_PUBLISH_INTENT = `
-- Retention crash-window recovery: add the 'publish_started' action to the
-- retention log. The executor records a publication INTENT for the batch
-- BEFORE the archive write is issued; if the process stops between the
-- destination accepting the write and the archive reference being persisted,
-- the next cycle sees an intent without a persisted reference and FAILS
-- CLOSED (explicit reconciliation required) instead of silently republishing
-- — the destination contract (write/readBack only) provides neither
-- idempotent publication nor lookup by batch identity.
ALTER TABLE d6_retention_log DROP CONSTRAINT d6_retention_log_action_check;
ALTER TABLE d6_retention_log ADD CONSTRAINT d6_retention_log_action_check
  CHECK (action IN ('archive','verify','delete','fail','publish_started'));
`;

export const D6_MIGRATIONS: readonly D6Migration[] = [
  {
    id: 1,
    name: "001-initial-schema (GY-D6-SPEC-002 v1.16-draft §13.2)",
    sql: MIGRATION_001_INITIAL_SCHEMA,
  },
  {
    id: 2,
    name: "002-retention-publish-intent (crash-window recovery: publication-intent marker)",
    sql: MIGRATION_002_RETENTION_PUBLISH_INTENT,
  },
  {
    id: 3,
    name: "003-run-artifact-pointer-tag (D6-5 §14.2: the stable-pointer tag the run's artifact reconciled against)",
    sql: `
-- D6-5 remediation (review finding 3): spec §14.2 requires the watchlist to
-- display artifact reconciliation "with the artifact digest, pointer tag, and
-- D5-gate status". The pointer tag was resolved by the reconciler but never
-- recorded, so the display could not satisfy the requirement without inventing
-- it. ADDITIVE, NULLABLE: no existing row or query changes meaning; D6-1..D6-4
-- behavior is preserved (the column is written only when the run's artifact
-- arrived through the stable-pointer topology; direct path/url artifacts keep
-- NULL — honest "not applicable", never guessed).
ALTER TABLE d6_monitor_runs ADD COLUMN IF NOT EXISTS artifact_pointer_tag TEXT;
`,
  },
];
