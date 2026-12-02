# D6 Monitoring — Observation Service (D6-2)

**Status:** implemented on `feat/d6-2-observation-service` (PR 3 of the approved D6 sequence per GY-D6-SPEC-002 v1.16-draft §18.1). Read-only library code only. **Not operational:** no scheduler, no store, no alerts, no route wiring, no deployment, and no production observation has been performed.

**Governing sources:** GY-D6-SPEC-002 v1.16-draft — §8 (claim-state model), §9 (RPC finality and consistency), §10 (identity controls), §11 (artifact validation + D5 gate), §16.1 (read-only guarantees), §18.1 (PR breakdown); GY-D6-ODR-001 v1.4 (owner decisions D6-OD-1…37).

## 1. What D6-2 is

The trustworthy observation and classification layer that later D6 stages (persistence D6-3, alerts D6-4, Console suppression D6-5) will consume:

| Module | §18.1 role | Contents |
| --- | --- | --- |
| `src/lib/gy/d6/config.ts` | env contract | Console-side port of the D6-0 `GY_D6_*` validation semantics (same variable names, same fail-closed rules, same `owner-outstanding` classification) plus the two variables D6-0 deferred (`GY_D6_PROVIDER_INDEPENDENCE_REF` §10.7, `GY_D6_D5_ACCEPTANCE_REF` §11.5) and the retired-generation GraveVault check (§10.1) that could only live in the Console (the `RETIRED_PROGRAM_IDS` table). |
| `src/lib/gy/d6/rpc.ts` | read surface | `D6Rpc` — exactly four read methods (`getGenesisHash`, `getSlot@finalized`, `getMultipleAccounts@finalized+minContextSlot`, `getAccountInfo@finalized`). `httpRpcAdapter` speaks raw JSON-RPC over an injected fetch so the batch `context.slot` is recorded per response, never synthesized. |
| `src/lib/gy/d6/identity.ts` | §10 controls | every-run genesis verification with change-from-previous detection (§9.8), GraveVault-vs-AMM identity separation (§10.1/§10.2), PDA derivation under the GraveVault root, provider-independence qualification (§10.7), scope binding (§10.4). |
| `src/lib/gy/d6/observation.ts` | §9 service | finalized batched observation per wallet across configured providers; §8.4 record validation; §8.1 trichotomy (`record-present` / `record-absent` / `record-unavailable`); run-level dual-provider readiness — a row is `authoritative` only when a verified, independence-qualified secondary participates in the run (§1.4/§9.1 F2), so single-provider evidence is provisional at the observation row itself; §9.3 freshness probes (`head_lag` ≤ 32 slots, D6-OD-5) with run-wide probe-failure downgrade; §9.4 disagreement handling with full positive-evidence preservation; §9.2 batch contract with client-side `minContextSlot` re-check and the non-authoritative fallback path. |
| `src/lib/gy/d6/reconcile.ts` | §8.1 dimension 2 | maps the EXISTING claims resolver/transport/integrity machinery (unchanged, unforked) onto `verified / unavailable / stale / corrupt / mismatch / d5-gated / not-evaluated`; pool/LP-mint binding, AMM artifact↔chain binding, leaf/proof verification against the chain-read sealed root, and the D5 sink gate (§11.5, fail closed). |
| `src/lib/gy/d6/classify.ts` | §8.2 composer | two-dimension composition with the exact authority rules: `claimed` from claim evidence alone (F1); `confirmed-unclaimed` / `wallet-without-leaf` only from authoritative dual-provider absence + verified reconciliation + approved inventory; everything else `unverified` with a §8.5 reason code; the §8.6 membership × leaf × record matrix including rotation and never-included scope boundaries (F23). |

Tests: `src/lib/gy/__tests__/d6Observation.test.ts`, `d6Classify.test.ts`, `d6Reconcile.test.ts`, `d6ReadOnlyBoundary.test.ts` — acceptance-test identifiers (D6-A-3.*, D6-A-5.*, D6-A-7.*, D6-A-11.* partials, D6-A-12.* partials, D6-A-14.*) are used verbatim where the D6-2 surface owns the behavior.

## 2. Read-only guarantees (§16.1)

- No signer or keypair; no transaction or instruction construction; no claim preparation, signing, or submission anywhere in `src/lib/gy/d6/`.
- The only chain methods reachable from the observation service are the four read methods on `D6Rpc`; the adapter's runtime surface is asserted to contain exactly those four (`d6ReadOnlyBoundary.test.ts`).
- A source scan enforces that no d6 module imports `claimsInstructions`, the `tx/*` stack, or the SDK instructions module, and contains no forbidden identifiers (`Keypair`, `signTransaction`, `sendTransaction`, `requestAirdrop`, …). This is the §18.1 D6-2 "read-only lint guard", enforced by test.
- `GY_CLAIMS_ACTIONABILITY_GATE` is untouched and remains off; nothing in D6-2 touches the claims route, entitlements, allocations, or any on-chain state.

## 3. Missing owner inputs (fail closed)

D6-2 strictly validates and fails closed; it never manufactures values. The following owner-supplied inputs do not exist yet, and each absence has a defined degraded behavior:

| Missing owner input | Spec source | Blocked functionality / behavior while absent |
| --- | --- | --- |
| Approved inventory (owner-verified commit; content intentionally not shipped by D6-0) | §7, D6-OD-1 | No verifiably approved monitoring scope ⇒ the composer refuses every authoritative classification (`inventory-missing`); the D6-0 owner-commit loader is consumed, not re-implemented, when wired by D6-3. |
| `GY_D6_PROVIDER_INDEPENDENCE_REF` qualification evidence per provider | §10.7, D6-OD-21 | The secondary may never contribute authoritative evidence; the run proceeds primary-only with all evidence provisional (at the observation rows themselves) + configuration alert (D6-A-11.4). |
| `GY_D6_D5_ACCEPTANCE_REF` (D5 operational acceptance) | §11.5, D6-OD-15 | Sink-bearing artifacts reconcile as `d5-gated`; `confirmed-unclaimed` unreachable for them. Merged PRs, green CI, fixtures, or local tests never satisfy the gate (D6-A-2.9). |
| Actual RPC provider endpoints (primary REQUIRED; secondary optional) | §10.3 | Without a configured primary, observation runs fail closed at config load. No public devnet default exists for the monitor. |
| Cluster/pool/program configuration (`GY_D6_CLUSTER`, `GY_D6_GRAVEVAULT_PROGRAM_ID`, pool, LP mint) | §10.3 | All required; unset/invalid ⇒ fail closed at load (D6-A-5.1/5.2). No production observation has been performed against any cluster. |

Synthetic fixtures (program ids, pools, wallets, artifacts, account bytes) exist ONLY inside the test files; nothing synthetic ships in runtime code paths, and no empty-fixture or hardcoded development default masks a missing production value.

## 4. Documented deviations (reported, not silent)

1. **Console-side port of the D6-0 config contract** (`d6/config.ts`): spec §15.1 places all D6 changes in the Console, but merged D6-0 (salvor-bots PR #12) landed in `salvor-bots/monitor/src/d6/`, and the two repositories share no package boundary. The D6-0 documentation itself records that the contract "moves with the monitor" when it lands in its governing repository. D6-2 ports the validation semantics for the D6-2-relevant variables verbatim and adds the deferred variables; inventory verification is NOT duplicated — membership enters as an injected input, and the D6-0 owner-commit loader remains the single approval authority.
2. **`reconcile.ts` as an explicit module**: spec Appendix A lists `identity.ts` / `observation.ts` / `classify.ts` for D6-2. The artifact-reconciliation dimension is split into its own module so the §11.3 independence (claim evidence first and independent of artifact steps 1–8) is visible in the file structure, not just in code comments. All artifact machinery is reused, not forked.
3. **Proof-failure mapping**: a leaf whose proof does not fold to the on-chain sealed root is reported as dimension value `mismatch` with reason `proof-failed` (§8.5 code; D6-A-2.6 row's classification effect). The §8.1 value table has no dedicated "proof-failed" dimension value; this mapping is the closest in-vocabulary choice and is recorded here for review.
4. **Single-provider deployments** (secondary unset): per D6-OD-5's secondary-provider requirement, ALL evidence is provisional — at the observation row itself (§13.2 `evidence_class`), not only at the composer. A row is `authoritative` only when the run has a verified, independence-qualified secondary provider (§1.4 decision 2 / §9.1 F2); a run whose secondary is absent, identity-unverified (D6-A-3.23), or independence-unqualified (§10.7/D6-A-11.4) marks every row `provisional` with a reason naming the missing dual-provider requirement. `claim_evidence` stays `record-absent` for a successful single-provider absence read — §8.1 defines the value by the read class ("an absence, never an error, never a stale response"); relabeling it `record-unavailable` ("no conclusion of any kind") would erase real positive evidence (§9.4) and conflate a successful read with a failed one. Even validated positive ClaimRecord evidence composes to `unverified` with the evidence preserved and the claim-evidence signal set. A deployment with one provider can never produce an authoritative classification of any kind.

## 5. What D6-2 does NOT do

PostgreSQL persistence/migrations/retention (D6-3), scheduled polling/monitoring activation (D6-3), alerts/delivery/spool (D6-4), Console watchlist UI/suppression/end-to-end acceptance (D6-5), claims instruction generation or transaction construction, any claim/entitlement/allocation behavior, the 40/40/20 accounting, Arweave publication, Salvor Bot deployment, any production deployment or runtime activation. D6-2 is not complete, operationally accepted, or production-ready by virtue of this PR or green CI.

---

# D6 Monitoring — Persistence, Scheduling, Health, Retention (D6-3)

**Status:** implemented on `feat/d6-3-persistence-scheduler` (PR 4 of the approved D6 sequence per GY-D6-SPEC-002 v1.16-draft §18.1). Library code + migrations. **Not operational:** no deployment, no production database, no scheduler configuration, no recorded coordination mechanism, no qualified spool, no Arweave uploader — every owner-outstanding input fails closed and is disclosed (§20.1 outstanding-supply list).

**Governing sources:** GY-D6-SPEC-002 v1.16-draft — §12 (scheduler/ops), §13 (storage, data model, write semantics, retention lifecycle), §19.1–19.3 (envelope, admission control), §18.1 (PR breakdown), §17 acceptance rows D6-A-4.\*, 9.\*, 10.\*, 16.\*; GY-D6-ODR-001 v1.4 (owner decisions D6-OD-1…37, storage architecture §3).

## 1. What D6-3 adds (§18.1 PR 4 scope)

| Module | Contents |
| --- | --- |
| `d6/store.ts` | §13.2 schema application (via `d6/migrations.ts`), run registration with `run_key` idempotency, and the §13.3 wallet-unit writer: ONE transaction per wallet — `pg_advisory_xact_lock` first statement, post-lock re-read of the latest authoritative classification and accepted context slot, stale-context marking, classification insert, writer-revalidated transition, rollback on any error. |
| `d6/migrations.ts` | The §13.2 tables verbatim (`d6_monitor_runs`, `d6_observations`, `d6_classifications`, `d6_state_transitions`, `d6_alerts`, `d6_inventory_versions`, `d6_retention_log`, indexes) with all FKs `ON DELETE RESTRICT`, plus an infrastructure migration ledger (`d6_schema_migrations`) applied transactionally with each migration (safe to retry; append-only). |
| `d6/lockKey.ts` | The §13.3/F20 advisory-lock mapping — ONE shared library function: SHA-256 of the decoded 32 bytes, first 8 bytes as big-endian signed int64 (D6-A-9.1/9.2). |
| `d6/runner.ts` | Run keys (`{kind}:{UTC minute bucket}:{scope}`, §12.4), the tick executor (admission → registration → inventory → run-level retry ladder → per-wallet persistence → completion), §19.3 configuration loading with fail-closed postures, §12.8 heartbeat at every completed tick, §12.8 store-unavailable detection with OOB reporting (no outage marker is ever written into the unavailable store). |
| `d6/coordination.ts` | §19.3 admission semantics over a pluggable coordination point: global + per-kind caps, two-dimension accounting (in-flight slot released only on positive client-side termination evidence; request-window debit never refunded before window expiry), lease lifecycle, generation fencing, fail-closed outage behavior. `local-only` reference implementation is DEVELOPMENT ONLY (OD-33: never production-eligible, disclosed everywhere). |
| `d6/health.ts` | Health states per component, OOB event delivery (mechanisms 1–3) with §12.8 honesty rules (2xx = machine acknowledgment, never human), dead-man's-switch liveness (mechanism 4, carries no events), the explicitly UNQUALIFIED spool posture (OD-25 outstanding: events remain `created`; local disk is never presented as durable), and `probeStoreAvailability` (bounded connect/execute budget). |
| `d6/retention.ts` | §13.4 archive → verify → delete lifecycle: dependency-aware child-first order, pinning (referenced rows survive even past their nominal period), NDJSON batches with per-line SHA-256 + manifest, secret screening BEFORE publication (ODR §3.3 binding safeguards), read-back digest verification before deletion, per-batch transactions, resumable from `d6_retention_log` (no double-archive, no double-deletion), within-cycle cascade, permanent audit log. |

## 2. Concurrency guarantees and their honest limits

- **Per-wallet serialization** is guaranteed by the transaction-scoped advisory lock (§13.3): concurrent scheduled + on-demand writers on the same wallet serialize; a crashed/rolled-back writer releases the lock at teardown (D6-A-4.17/4.19/9.3/9.7, integration-tested).
- **Run-key idempotency** is guaranteed by the `d6_monitor_runs.run_key` UNIQUE constraint: duplicate scheduled runs no-op (D6-A-4.1); scheduled and on-demand keys cannot collide (D6-A-4.2).
- **The retry ladder (§12.2) is per run**: attempt 1 observes every wallet; failed wallets are re-attempted 1m→2m→4m→8m (max 5 attempts, D6-OD-28); shared probes re-issue on every attempt ONCE per attempt (§19.1: the call pattern stays `A × (4 + 2·N)` — tested by instrumentation, D6-A-16.1/16.2).
- **Exactly-once execution is NOT claimed anywhere.** At-least-once delivery is the disclosed contract (§12.8/F28); the delivery state machine, acknowledgment tracking, and escalation are D6-4.
- **Cross-instance provider-wide enforcement is NOT implementable without the owner-approved coordination mechanism (OD-33)** — the approved default is fail-closed: multi-instance production refuses to start, `local-only` is development-only and disclosed. This limitation is reported, not weakened.
- **The hosting platform is unspecified** — the runner is a library invoked once per tick; no always-on process is shipped, and no deployment/configuration is included in this PR.

## 3. Health monitoring (D6-4 boundary respected)

Health STATES (scheduler, database, RPC providers, incomplete runs, coordination, retention/archive) and their out-of-band reporting are D6-3. The d6_alerts delivery pipeline (per-event state machine, acknowledgment, escalation, replay, human acknowledgment) is D6-4. Database failures are reported ONLY out of band: an unavailable database can never record its own outage (§12.8; the store-unavailable event is emitted without any DB write — integration-tested). Health telemetry never touches claim evidence.

## 4. Retention and archival

Retention tiers are the owner-approved constants (D6-OD-9: Tier 1 ≥ 3 y; unpinned 180 d) — not configuration. The archival destination is the owner-approved Arweave tier (D6-OD-8/9, ODR §3); the concrete uploader/credentials are owner supply, so the shipped posture is fail-closed: every batch stays pinned, a `retention-archival-failure` event fires, and deletion is unreachable without a verified archive (D6-A-10.2 posture — the specified archival-failure behavior, not a shortcut). Verify-before-delete is enforced by read-back digest matching; `d6_retention_log` is permanent; inventory versions are never deleted.

## 5. Missing owner inputs (fail closed, named — never invented)

Capacity input N (OD-28), provider quota/window evidence (OD-31), coordination mechanism + evidence (OD-33), OOB endpoints (OD-18/24), spool qualification (OD-25), approved inventory content (OD-1, consumed via injected provider), D5 acceptance reference (OD-15 — **D5 operational acceptance remains pending**; nothing in this PR constitutes or infers acceptance). `GY_CLAIMS_ACTIONABILITY_GATE` is untouched and remains off; the claims route, allocations, and all on-chain behavior are unchanged.

## 6. Tests

`d6LockKey.test.ts`, `d6Store.test.ts` (pure planning + PostgreSQL integration, D6-A-4.\*/9.\* rows), `d6Runner.test.ts` (instrumentation §19.1, lifecycle postures, fail-closed configuration), `d6HealthCoordination.test.ts` (delivery honesty, store-unavailable OOB, §19.3 admission, OD-33 postures), `d6Retention.test.ts` (plan/pinning/manifests/screening + lifecycle integration D6-A-10.\*). Integration tests run against real PostgreSQL (CI service; locally they SKIP visibly when `GY_TEST_DATABASE_URL` is unset — never silently pass). D6-0/1/2 regressions run in the same battery (641 tests with PostgreSQL, 620 + visible skips without).
