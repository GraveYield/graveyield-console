# Graph Report - graveyield-console  (2026-12-25)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 2390 nodes · 5256 edges · 126 communities (93 shown, 33 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 276 edges (avg confidence: 0.92)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `937407de`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- fleetContract.ts
- alerts.ts
- runner.ts
- d6Runner.test.ts
- Graveyard
- claims.tsx
- page.tsx
- BorshWriter
- stablePointerResolver.ts
- claimsD4.test.ts
- with
- use-toast.ts
- d6Observation.test.ts
- graveyard.tsx
- claimsD6Gate.test.ts
- overrides
- claimsContract.ts
- d6Acceptance17x6.test.ts
- ci.yml
- identity.ts
- widgets.tsx
- protocol.tsx
- coordination.ts
- claimsStablePointerResolver.ts
- d6Suppression.test.ts
- dependencies
- snapshotTransport.test.ts
- d6Reconcile.test.ts
- createD6AlertDelivery
- d6-a-6-10-drill.yml
- retention.ts
- pdas.ts
- d6-a-6-10-local-fork-drill.ts
- inventory.ts
- claimsOnchain.ts
- accountDecoders.ts
- package.json
- Console snapshot contract — schemaVersion 2 (D-01 M1-sourcing extension)
- claimsTransport.ts
- claimsSource.ts
- rpc.ts
- ownerCommit.ts
- stablePointerResolver.test.ts
- generate-fixture.ts
- observation.ts
- graphify.yml
- config.ts
- txPrepare.test.ts
- snapshotTransport.ts
- snapshotContract.ts
- compilerOptions
- components.json
- depsWith
- watchlist.ts
- machine.ts
- suppression.ts
- claimsTransport.test.ts
- updates
- raydiumV4Constants.ts
- d6AlertsPg.test.ts
- SnapshotMerkleTree
- devDependencies
- D6-4 — Alerts, Delivery, Escalation, and Audit Visibility (§18.1 PR 5)
- .processBatch
- PoolRegistry
- [Unreleased]
- estimator.ts
- BorshReader
- Console lifecycle integration — technical design (DRAFT for owner review)
- D6AlertDeliveryEngine
- D6Rpc
- createGitHubOwnerCommitSource
- health.ts
- claims/route.ts
- D6EventSpool
- next.config.ts
- d6Retention.test.ts
- d6AlertDelivery.test.ts
- Vendored canonical SDK — `@graveyield/sdk`
- GraveYield Console — Phase 2 Implementation Report
- d6ReadOnlyBoundary.test.ts
- FakeRpc
- defaultRetentionQueries
- eslint.config.mjs
- scripts
- errors.ts
- resolveSnapshotViaStablePointer
- 7. Failure handling (all fail-closed, all explicit)
- tailwindcss
- cmdk@^1.1.1
- embla-carousel-react@^8.6.0
- @radix-ui/react-aspect-ratio@^1.1.7
- memoryArchive
- D6-1 — route wiring correction and actionability gate (2026-12-01)
- postgres
- D6 Monitoring — Observation Service (D6-2)
- protocolLive.ts
- @radix-ui/react-label@^2.1.7
- @radix-ui/react-popover@^1.1.14
- @radix-ui/react-slider
- canonicalDigest
- D6 Monitoring — Persistence, Scheduling, Health, Retention (D6-3)
- sdkVendored.test.ts
- @radix-ui/react-toggle@^1.1.9
- Snapshot stable-pointer resolution — Console-side production contract
- @radix-ui/react-tooltip@^1.2.7
- recharts@^2.15.4
- Fleet ingestion — the Salvor Fleet view's data contract (P4.3)
- @solana/wallet-adapter-react
- ArchiveDestination
- @radix-ui/react-alert-dialog@^1.1.14
- unqualifiedArchiveDestination
- postcss.config.mjs
- @radix-ui/react-dropdown-menu@^2.1.15
- next-themes
- sonner@^2.0.6
- @radix-ui/react-checkbox@^1.3.2
- Committed snapshot fixture — provenance
- vaul@^1.1.2
- @radix-ui/react-separator@^1.1.7
- @radix-ui/react-select@^2.2.5
- @radix-ui/react-avatar@^1.1.10
- @radix-ui/react-scroll-area@^1.2.9
- @radix-ui/react-slot
- @solana/wallet-adapter-base
- .runPass

## God Nodes (most connected - your core abstractions)
1. `cn()` - 68 edges
2. `PoolSheet()` - 36 edges
3. `runD6TickOnce()` - 34 edges
4. `overrides` - 34 edges
5. `@solana/web3.js` - 34 edges
6. `Protocol()` - 26 edges
7. `Claims()` - 25 edges
8. `ToneBadge()` - 25 edges
9. `SnapshotError` - 23 edges
10. `Overview()` - 22 edges

## Surprising Connections (you probably didn't know these)
- `C. Deferred findings and owner-gated items (NOT implemented, by instruction)` --references--> `SalvageReceipt`  [INFERRED]
  GraveYield-Console-Implementation-Report.md → src/lib/gy/vendor/graveyield-sdk/accountDecoders.ts
- `2. Read-only guarantees (§16.1)` --references--> `D6Rpc`  [INFERRED]
  docs/d6-monitoring.md → src/lib/gy/d6/rpc.ts
- `Producer/consumer lockstep (cross-repo mechanism)` --references--> `SnapshotError`  [INFERRED]
  docs/snapshot-contract.md → src/lib/gy/snapshotContract.ts
- `WSOL sourcing semantics (the v2 addition, D-01 / GY-M1-ODR-001 §3)` --references--> `SnapshotError`  [INFERRED]
  docs/snapshot-contract.md → src/lib/gy/snapshotContract.ts
- `Client-side double gate` --references--> `hydrateFleetPayload()`  [INFERRED]
  docs/fleet-ingestion.md → src/lib/gy/fleetTransport.ts

## Import Cycles
- None detected.

## Communities (126 total, 33 thin omitted)

### Community 0 - "fleetContract.ts"
Cohesion: 0.07
Nodes (60): Fleet-state ingestion — 2026-10-31 (P4.3), dynamic, GET(), runtime, FLEET_ALERT_SEVERITIES, FLEET_CLOCK_SKEW_TOLERANCE_MS, FLEET_DEFAULT_MAX_AGE_MS, FLEET_EVENT_TYPES (+52 more)

### Community 1 - "alerts.ts"
Cohesion: 0.07
Nodes (47): claimedDetectionAlertKey(), claimEvidenceSignalAlertKey(), d5GatedAlertKey(), D6_ALERT_DELIVERY_DEFAULTS, D6_ALERT_PRIORITIES, D6_DELIVERY_ATTEMPT_KINDS, D6_DELIVERY_STATES, D6_DELIVERY_TERMINAL_STATES (+39 more)

### Community 2 - "runner.ts"
Cohesion: 0.05
Nodes (39): D6AlertPipeline, planLatencyBudgetAlert(), planProviderFreshnessAlert(), D6CoordinationConfig, loadD6CoordinationConfig(), D6HealthEmitter, D6HealthSinkConfig, probeStoreAvailability() (+31 more)

### Community 3 - "d6Runner.test.ts"
Cohesion: 0.09
Nodes (21): D6InventoryFact, D6InventoryProvider, governingObsIndices(), scaledProviderWindowBudget(), D6RunCompletion, D6RunRegistration, D6WalletWriteInput, b58() (+13 more)

### Community 4 - "Graveyard"
Cohesion: 0.12
Nodes (23): Hygiene + honesty — 2026-10-30 (P4.1 Step 0: audit remediation, owner-approved), B.3 — A3 (audit finding 5.10) [LOW] — criteriaOf hardening, B.4 — A4 (audit finding 5.9) [LOW] — vault instruction reference, B.5 — A5 (audit finding 5.13) [LOW] — score presentation, B.6 — A6 (audit finding 5.7) [LOW] — global footer, B.8 — B2 (audit finding 5.5) [MEDIUM] — genesis-hash cluster verification, B.9 Modification summary, B. Implemented corrections (+15 more)

### Community 5 - "claims.tsx"
Cohesion: 0.15
Nodes (38): Claims(), ClaimsBanner(), epochLabel(), FactRow(), rootsMatch(), STATE_META, AlertRow(), EventRow() (+30 more)

### Community 6 - "page.tsx"
Cohesion: 0.13
Nodes (21): 3. Read strategy: per selected pool, on sheet open (recommended), B.1 — A1 (audit finding 5.1) [HIGH] — pool token orientation, GraveYieldConsole(), NAV, NavList(), Shell(), hydrateClaimsPayload(), CLUSTER (+13 more)

### Community 8 - "stablePointerResolver.ts"
Cohesion: 0.09
Nodes (44): dynamic, GET(), runtime, SnapshotSourceEnv, buildStablePointer(), CHECKSUM_ASSET_NAME, COMPLETENESS_STAGES, parseAssetDigest() (+36 more)

### Community 9 - "claimsD4.test.ts"
Cohesion: 0.20
Nodes (18): parseAndVerifyDistributionFromText(), AMM, artifactText(), BALANCES, chain(), claimableView(), envelope(), hex() (+10 more)

### Community 10 - "with"
Cohesion: 0.05
Nodes (40): concurrency, cancel-in-progress, group, defaults, if, runs-on, steps, run (+32 more)

### Community 11 - "use-toast.ts"
Cohesion: 0.08
Nodes (37): geistMono, geistSans, metadata, RootLayout(), viewport, SolanaProviders(), WalletConnectGuard, WalletConnectGuardContext (+29 more)

### Community 12 - "d6Observation.test.ts"
Cohesion: 0.11
Nodes (22): D6AccountView, acct(), AMM, baseEnv(), defaultScript(), encodePoolRegistry(), encodePoolRegistryBase(), fakeFetch() (+14 more)

### Community 13 - "graveyard.tsx"
Cohesion: 0.10
Nodes (35): @radix-ui/react-dialog, react, FILTERS, LifecycleStepper(), PoolSheet(), Row(), SheetSectionTitle(), SortKey (+27 more)

### Community 14 - "claimsD6Gate.test.ts"
Cohesion: 0.08
Nodes (37): RegistryFacts, AMM, artifactText(), assertIntermediateDeploymentState(), BALANCES, buildChain(), callRoute(), ChainAccountsOptions (+29 more)

### Community 15 - "overrides"
Cohesion: 0.05
Nodes (38): brace-expansion, overrides, ajv, @babel/core, baseline-browser-mapping, brace-expansion, browserslist, cross-spawn (+30 more)

### Community 16 - "claimsContract.ts"
Cohesion: 0.12
Nodes (33): CLAIMS_SINK_LEDGER_SCHEMA_VERSION, ClaimsError, DISTRIBUTION_FORMAT_VERSION, expectedClaimAmountLamports(), hex32(), isObj(), parseDistributionArtifact(), parseDistributionFromTextExact() (+25 more)

### Community 17 - "d6Acceptance17x6.test.ts"
Cohesion: 0.08
Nodes (30): AMM, artifactText(), BALANCES, buildChain(), ChainOptions, claimRecordAccount(), ENV_KEYS, FetchCall (+22 more)

### Community 18 - "ci.yml"
Cohesion: 0.06
Nodes (35): concurrency, cancel-in-progress, group, env, BUN_VERSION, GY_TEST_DATABASE_URL, POSTGRES_DB, POSTGRES_PASSWORD (+27 more)

### Community 19 - "identity.ts"
Cohesion: 0.13
Nodes (15): D4. Delivery pipeline (mechanisms 1–3 and 5) — at-least-once, validateEventDeliveryIndependence(), bindIdentityToScope(), D6GenesisStatus, D6InventoryScope, D6ProviderQualification, D6ScopeBindingResult, D6UpstreamDisclosure (+7 more)

### Community 20 - "widgets.tsx"
Cohesion: 0.13
Nodes (30): lucide-react, IconProps, InvariantCoreIcon(), LifecycleArcIcon(), MerkleProofIcon(), ProtocolPulseIcon(), SalvageExtractIcon(), SalvorRadarIcon() (+22 more)

### Community 21 - "protocol.tsx"
Cohesion: 0.12
Nodes (23): ALL_ERRORS, IndexerHealthSummary, PDAS, Protocol(), SCANNER_ERRORS, SCANNER_IX, VAULT_ERRORS, VAULT_IX (+15 more)

### Community 22 - "coordination.ts"
Cohesion: 0.08
Nodes (15): createLocalOnlyCoordination(), nextId(), D6AdmissionDecision, D6AdmissionRequest, D6CoordinationEnv, D6CoordinationLoadResult, D6CoordinationMode, D6CoordinationUnavailableError (+7 more)

### Community 23 - "claimsStablePointerResolver.ts"
Cohesion: 0.11
Nodes (30): CLAIMS_ARTIFACT_ASSET_NAME, CLAIMS_CHECKSUM_ASSET_NAME, CLAIMS_MANIFEST_ASSET_NAME, CLAIMS_MANIFEST_SCHEMA, CLAIMS_POINTER_KEYS, CLAIMS_POINTER_SCHEMA, CLAIMS_STABLE_REF_DEFAULT, CLAIMS_VERSIONED_TAG_PATTERN (+22 more)

### Community 24 - "d6Suppression.test.ts"
Cohesion: 0.11
Nodes (20): loadSuppressionInventory(), SALVOR_SUPPRESSION_AMBIGUOUS_NOTE, SALVOR_SUPPRESSION_NOTE, SALVOR_SUPPRESSION_UNDETERMINABLE_NOTE, SALVOR_SUPPRESSION_UNRESOLVED_HISTORY_NOTE, SuppressionDecision, AMM, buildHistory() (+12 more)

### Community 25 - "dependencies"
Cohesion: 0.07
Nodes (29): dependencies, class-variance-authority@^0.7.1, input-otp@^1.4.2, lucide-react@^0.525.0, postcss@^8.5.31, @radix-ui/react-accordion@^1.2.11, @radix-ui/react-collapsible@^1.1.11, @radix-ui/react-dialog@^1.1.14 (+21 more)

### Community 26 - "snapshotTransport.test.ts"
Cohesion: 0.14
Nodes (20): Validation / rejection behaviour in the console, snapshotFreshness(), bytesToPayload(), unavailable(), DEFAULT_FETCH_TIMEOUT_MS, DEFAULT_MAX_ARTIFACT_BYTES, errText(), redactUrlForDisplay() (+12 more)

### Community 27 - "d6Reconcile.test.ts"
Cohesion: 0.09
Nodes (29): DistributionEntry, entryForWallet(), ClaimsSourceDeps, ClaimsSourceEnv, ClaimsResolverEnv, D6ArtifactReconciliationStatus, D6D5AcceptanceResolver, d6ReconciliationFromTransport() (+21 more)

### Community 28 - "createD6AlertDelivery"
Cohesion: 0.14
Nodes (13): createD6AlertDelivery(), alertToHealthEvent(), attemptOnChannel(), maybeWriteRecoverySummaryFn(), postJson(), processNewAlertsFn(), qualification(), raiseDeliveryFailureAlert() (+5 more)

### Community 29 - "d6-a-6-10-drill.yml"
Cohesion: 0.05
Nodes (39): concurrency, cancel-in-progress, group, env, name, runs-on, services, steps (+31 more)

### Community 30 - "retention.ts"
Cohesion: 0.17
Nodes (11): ArchiveManifest, ArchiveManifestLine, D6_RETENTION_ORDER, D6RetentionConfig, D6RetentionResult, REDACTION_RULES, REDACTIONS, RetentionCandidateSet (+3 more)

### Community 31 - "pdas.ts"
Cohesion: 0.08
Nodes (26): CLAIM_RECORD_SEED, ELIGIBILITY_ANCHOR_SEED, ELIGIBILITY_CERT_SEED, LAUNCH_PRICE_SEED, launchPricePda(), LP_HOLDER_POOL_SEED, PENDING_CONFIG_UPDATE_SEED, POOL_REGISTRY_SEED (+18 more)

### Community 32 - "d6-a-6-10-local-fork-drill.ts"
Cohesion: 0.06
Nodes (41): AckBody, dynamic, POST(), runtime, dynamic, GET(), runtime, createD6AlertStore() (+33 more)

### Community 33 - "inventory.ts"
Cohesion: 0.11
Nodes (22): ATTESTATION_KEYS, D6_WALLET_ROLES, D6InventoryAttestation, D6InventoryDocument, D6InventoryParsed, D6InventoryRejection, D6InventoryRejectionCode, D6InventoryScope (+14 more)

### Community 34 - "claimsOnchain.ts"
Cohesion: 0.29
Nodes (10): WalletClaimRecord, ClaimsOnchainRead, fetchClaimsEpoch(), hex(), readClaimsOnchain(), toStr(), tsMs(), ClaimsOnchain (+2 more)

### Community 35 - "accountDecoders.ts"
Cohesion: 0.15
Nodes (30): 1. Account set and fact ownership, 2. Canonical SDK usage (no console-side derivation), 7.3 Malformed, incorrectly owned, or misidentified accounts, D. Lifecycle technical design (design only — NOT implemented), assertDiscriminator(), decodeClaimRecord(), decodeEligibilityAnchor(), decodeEligibilityCert() (+22 more)

### Community 36 - "package.json"
Cohesion: 0.08
Nodes (23): clsx@^2.1.1, @radix-ui/react-context-menu@^2.2.15, @radix-ui/react-hover-card@^1.1.14, @radix-ui/react-navigation-menu@^1.2.13, @radix-ui/react-progress@^1.1.7, @radix-ui/react-radio-group@^1.3.7, @radix-ui/react-toast@^1.2.14, @radix-ui/react-toggle-group@^1.1.10 (+15 more)

### Community 37 - "Console snapshot contract — schemaVersion 2 (D-01 M1-sourcing extension)"
Cohesion: 0.22
Nodes (8): Console snapshot contract — schemaVersion 2 (D-01 M1-sourcing extension), Counts consistency (drift is a rejection), Producer/consumer lockstep (cross-repo mechanism), Regenerating a v1 artifact (operator path), Rollout / deployment order (no v2 into a v1-only console), The artifact (schemaVersion 2), Version policy — strict v2-only (explicit decision), WSOL sourcing semantics (the v2 addition, D-01 / GY-M1-ODR-001 §3)

### Community 38 - "claimsTransport.ts"
Cohesion: 0.19
Nodes (22): Privacy, DistributionPublic, WalletClaimState, ArtifactState, CLAIMS_REASON_CODES, ClaimsTransport, ClaimsTransportPayload, hydrateClaimsPayloadInner() (+14 more)

### Community 39 - "claimsSource.ts"
Cohesion: 0.11
Nodes (25): D6-1 — claims route wiring correction behind the actionability gate — 2026-12-01 (GY-D6-SPEC-002 v1.15 §14.5, GY-D6-ODR-001 v1.3), @solana/web3.js, DistributionArtifact, publicDistribution(), CLAIMS_ACTIONABILITY_GATE_NOTE, ClaimsActionabilityGate, claimsBytesToPayload(), unavailable() (+17 more)

### Community 40 - "rpc.ts"
Cohesion: 0.19
Nodes (13): D6Cluster, assertSlot(), D6BatchResponse, D6RpcError, D6RpcFailureKind, D6SingleResponse, decodeAccountJson(), httpRpcAdapter() (+5 more)

### Community 41 - "ownerCommit.ts"
Cohesion: 0.09
Nodes (16): D6-5 remediation — review findings 1–4 (PR #23 review; §7.2, §8.6, §14.1–14.3, §17.6) — 2026-12-02 (feat/d6-5-suppression-watchlist), D6InventoryParseResult, D6ApprovedVersionHistory, D6ApprovingReview, D6CommitInfo, D6CommitVerification, D6DecisionRecordResolution, D6HistoryVersionFailure (+8 more)

### Community 42 - "stablePointerResolver.test.ts"
Cohesion: 0.12
Nodes (18): DEFAULT_MAX_JSON_BYTES, artifactBytes(), assetUrl(), bytesResponse(), checksumBytesFor(), deps(), dispatchDeps(), env() (+10 more)

### Community 43 - "generate-fixture.ts"
Cohesion: 0.14
Nodes (9): a, b, digest, enrichments, indexerCheckout, NOW_MS, outPath, snap (+1 more)

### Community 44 - "observation.ts"
Cohesion: 0.06
Nodes (49): D6-3 — PostgreSQL persistence, scheduling/coordination, health monitoring, retention/archival — 2026-12-02 (GY-D6-SPEC-002 v1.16-draft §12/§13/§19, §18.1 "PR 4"; GY-D6-ODR-001 v1.4), authoritativeCapable(), composeClassification(), D6_CLASSIFICATION_VALUES, D6Classification, D6ClassificationResult, D6ScopeExclusion, D6ObservationConfig (+41 more)

### Community 45 - "graphify.yml"
Cohesion: 0.09
Nodes (21): permissions, runs-on, steps, concurrency, cancel-in-progress, group, jobs, build-graph (+13 more)

### Community 46 - "config.ts"
Cohesion: 0.14
Nodes (22): classify(), D6_CLUSTERS, D6_GENESIS_HASH_TABLE, D6_HEAD_LAG_TOLERANCE_SLOTS, D6ConfigError, D6ConfigErrorKind, D6ConfigLoadResult, fail() (+14 more)

### Community 47 - "txPrepare.test.ts"
Cohesion: 0.12
Nodes (25): Protocol operations & transaction UX — 2026-10-31 (P4.5), TxStatusRow(), WalletClaimCard(), PreparedClaimInstruction, WalletClaimViewPayload, base64Of(), FEE_PAYER, HOLDER (+17 more)

### Community 48 - "snapshotTransport.ts"
Cohesion: 0.10
Nodes (30): Eligibility visualization honesty — 2026-10-31 (P4.2: audit D5/D6), Defense in depth, Explicitly out of scope (Step 1), Operator runbook, Refresh semantics, Snapshot artifact transport (P4.1 Step 1), Sources, The four artifact states (+22 more)

### Community 49 - "snapshotContract.ts"
Cohesion: 0.10
Nodes (40): Snapshot contract v2 adoption — 2026-11-21 (D-01 M1-sourcing extension, strict v2-only), WSOL_MINT, Contract-sharing mechanism (producer ↔ consumer), RAW_SNAPSHOT, SNAPSHOT, bool(), CANONICAL_WSOL_MINT, criterionState() (+32 more)

### Community 50 - "compilerOptions"
Cohesion: 0.10
Nodes (19): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+11 more)

### Community 51 - "components.json"
Cohesion: 0.11
Nodes (17): aliases, components, hooks, lib, ui, utils, iconLibrary, rsc (+9 more)

### Community 53 - "watchlist.ts"
Cohesion: 0.09
Nodes (24): D6WatchlistAlert, D6WatchlistClaimEvidence, D6WatchlistDeliveryVisibility, D6WatchlistEntry, D6WatchlistInventoryVersion, D6WatchlistReader, D6WatchlistReaderOptions, D6WatchlistReconciliationEvidence (+16 more)

### Community 54 - "machine.ts"
Cohesion: 0.10
Nodes (25): ALL_EVENTS, Edge, PATHS, run(), commit(), failureNote(), initialTxState(), isTerminalTxState() (+17 more)

### Community 55 - "suppression.ts"
Cohesion: 0.10
Nodes (27): D6_COMPLETENESS_ATTESTATION_TEXT, INVENTORY_SCHEMA_ID, D6InventoryVersionRecord, InventoryRejectionCode, D6_INVENTORY_DEFAULT_DECISION_RECORD_REPO, D6_INVENTORY_DEFAULT_FRESHNESS_DAYS, D6_INVENTORY_DEFAULT_PATH, D6_INVENTORY_DEFAULT_REPO (+19 more)

### Community 56 - "claimsTransport.test.ts"
Cohesion: 0.15
Nodes (17): D4 — claims artifact verification, stable pointer, and on-chain binding (2026-11-27), Environment, Production source enforcement (D4 review), Required verification before a claim is actionable, Stale/cached data is informational-only, DEFAULT_CLAIMS_MAX_AGE_MS, asCachedClaimsDisplay(), claimsStaleReason() (+9 more)

### Community 57 - "updates"
Cohesion: 0.12
Nodes (15): npm-security, applies-to, patterns, day, interval, time, timezone, updates (+7 more)

### Community 58 - "raydiumV4Constants.ts"
Cohesion: 0.18
Nodes (9): ASSOCIATED_TOKEN_PROGRAM_ID, COMPUTE_BUDGET_PROGRAM_ID, JUPITER_V6_PROGRAM_ID, RAYDIUM_V4_AMM_AUTHORITY, RAYDIUM_V4_PROGRAM_ID, SPL_TOKEN_PROGRAM_ID, SYSTEM_PROGRAM_ID, UNCX_RAYDIUM_V4_LOCKER_PROGRAM_ID (+1 more)

### Community 59 - "d6AlertsPg.test.ts"
Cohesion: 0.14
Nodes (4): deliveryConfigurationAlertKey(), absenceRpc(), b58(), wallet()

### Community 60 - "SnapshotMerkleTree"
Cohesion: 0.21
Nodes (7): entryProofVerifies(), compareBytes(), computeLeaf(), hashPair(), HolderEntry, SnapshotMerkleTree, verifyMerkleProof()

### Community 61 - "devDependencies"
Cohesion: 0.13
Nodes (15): devDependencies, bun-types@^1.3.4, eslint@^9, @tailwindcss/postcss@^4, tw-animate-css@^1.3.5, @types/react@^19, @types/react-dom@^19, typescript@^5 (+7 more)

### Community 62 - "D6-4 — Alerts, Delivery, Escalation, and Audit Visibility (§18.1 PR 5)"
Cohesion: 0.29
Nodes (7): D1. What D6-4 adds (§18.1 PR 5 scope), D2. §12.5 alert generation, priorities, dedup, D3. §12.8 event-delivery state machine (§17.18), D5. Machine vs. human acknowledgment, D6-4 — Alerts, Delivery, Escalation, and Audit Visibility (§18.1 PR 5), D6. Missing owner inputs and unqualified capabilities (fail closed, named), D7. Tests

### Community 63 - ".processBatch"
Cohesion: 0.36
Nodes (8): 10. Retention archive-recovery corrections (third review round, PR #21, 2026-12-02), buildArchiveBatch(), createD6RetentionExecutor(), batchAlreadyArchivedAndVerified(), hasUnresolvedPublishIntent(), logAction(), persistedArchiveRef(), redactArchiveRow()

### Community 64 - "PoolRegistry"
Cohesion: 0.10
Nodes (24): LP Claims integration — 2026-10-31 (P4.4), Canonical SDK vendoring, Claims flow (operator), Data planes, Env configuration, LP Claims integration (P4.4) — runbook and contract, State vocabulary (normative), What the console still refuses to do (+16 more)

### Community 65 - "[Unreleased]"
Cohesion: 0.10
Nodes (20): Build + reliability — 2026-10-25 (Phase 1: type gate enforced, first CI, template cleanup), Changelog, D6-2 — read-only claim-observation service, identity binding, and claim-state classification — 2026-12-02 (GY-D6-SPEC-002 v1.16-draft §8/§9/§10/§11, §18.1 "PR 3"; GY-D6-ODR-001 v1.4), D6-3 corrections round — PR #21 review findings — 2026-12-02 (same branch, same PR; reviewed head `4a727c8` preserved), D6-3 final correction round 2 — PR #21 review findings 3 — 2026-12-02 (same branch, same PR; prior heads untouched), D6-3 final corrections round — PR #21 review findings 2 — 2026-12-02 (same branch, same PR; head `19bbdf2` untouched), D6-3 retention archive-recovery corrections — third review round — 2026-12-02 (same branch, same PR; prior heads untouched), D6-4 — alerts, delivery, escalation, and audit visibility — 2026-12-02 (feat/d6-4-alerts-delivery-escalation; §18.1 PR 5) (+12 more)

### Community 66 - "estimator.ts"
Cohesion: 0.17
Nodes (13): B.2 — A2 (audit finding 5.11) [LOW] — estimator input orientation, EconomicEstimate, estimateSalvageEconomics(), EstimatorConfigInputs, EstimatorCostInputs, EstimatorPoolInputs, reject(), CONFIG (+5 more)

### Community 68 - "Console lifecycle integration — technical design (DRAFT for owner review)"
Cohesion: 0.18
Nodes (18): 10. What this design deliberately does NOT do, 11. Test plan (defined now, executed at implementation time), 12. Implementation surface estimate (for the O4 decision), 4. RPC commitment, endpoint, and transport, 5.1 Explicit account-read model (no nullable reads), 5.2 Lifecycle states, 5.3 Deterministic classification (first match wins), 5.4 Epoch progress (separate from the lifecycle state) (+10 more)

### Community 70 - "D6Rpc"
Cohesion: 0.11
Nodes (6): D6CoordinationPoint, verifyProviderGenesis(), D6Rpc, admissionControlledRpc(), issue(), issueSharedProbes()

### Community 71 - "createGitHubOwnerCommitSource"
Cohesion: 0.28
Nodes (6): createGitHubOwnerCommitSource(), getCommitDetail(), getJsonAllPages(), getJsonWithRes(), nextPageUrl(), VerificationUnavailableError

### Community 72 - "health.ts"
Cohesion: 0.06
Nodes (19): createD6HealthEmitter(), payloadFor(), postJson(), D6CoordinationHealth, D6DatabaseHealth, D6HealthDeliveryAttemptResult, D6HealthDeliveryState, D6HealthDeps (+11 more)

### Community 73 - "claims/route.ts"
Cohesion: 0.18
Nodes (15): Security review & hardening — 2026-10-31 (full regression + security pass), dynamic, GET(), runtime, canonicalQueryWallet(), preparedInstruction(), WalletClaimInput, walletClaimView() (+7 more)

### Community 74 - "D6EventSpool"
Cohesion: 0.29
Nodes (3): D6AlertDeliveryDeps, D6EventSpool, D6IndependenceResolver

### Community 75 - "next.config.ts"
Cohesion: 0.18
Nodes (9): CSP, nextConfig, root, securityHeaders, next@^16.4.6, next, HeaderRow, HeaderTable (+1 more)

### Community 76 - "d6Retention.test.ts"
Cohesion: 0.18
Nodes (4): ArchiveBatch, ArchiveWriteResult, D6_RETENTION_DEFAULTS, D6RetentionEntity

### Community 77 - "d6AlertDelivery.test.ts"
Cohesion: 0.17
Nodes (8): D6_CRITICAL_ACK_TIMEOUT_MS, D6AlertRecord, D6AlertTransitionRequest, D6DeliveryState, D6DeliveryStateHistoryEntry, D6IndependenceRecord, insertOne(), nowAt()

### Community 78 - "Vendored canonical SDK — `@graveyield/sdk`"
Cohesion: 0.29
Nodes (6): Canonical source, Compatibility note, Import-shim files (`borsh.js`, `discriminators.js`, `pdas.js`, `raydiumV4Constants.js`, `web3compat.js`), Runtime boundary, Transcribed file (golden-vector pinned, not byte-identical), Vendored canonical SDK — `@graveyield/sdk`

### Community 79 - "GraveYield Console — Phase 2 Implementation Report"
Cohesion: 0.25
Nodes (7): A. Baseline verification, C. Deferred findings and owner-gated items (NOT implemented, by instruction), E. Test and build results (exact commands, actual results), G. Remaining risks, GraveYield Console — Phase 2 Implementation Report, H. Final assessment, Scope of this PR (documentation-only — read before §B–§F)

### Community 80 - "d6ReadOnlyBoundary.test.ts"
Cohesion: 0.33
Nodes (3): D6_DIR, FORBIDDEN_IDENTIFIERS, FORBIDDEN_IMPORT_PATTERNS

### Community 83 - "eslint.config.mjs"
Cohesion: 0.25
Nodes (5): __dirname, eslintConfig, __filename, eslint-config-next@^16.1.1, eslint-config-next

### Community 84 - "scripts"
Cohesion: 0.29
Nodes (7): scripts, build, dev, lint, start, test, typecheck

### Community 85 - "errors.ts"
Cohesion: 0.31
Nodes (7): assertNotGraveYieldError(), DecodedGraveYieldError, decodeGraveYieldError(), decodeGraveYieldErrorCode(), ERROR_TABLE, ErrorMeta, extractCustomErrorCode()

### Community 86 - "resolveSnapshotViaStablePointer"
Cohesion: 0.42
Nodes (9): cancelQuietly(), errText(), isAbort(), isTransportPayload(), resolveSnapshotViaStablePointer(), fetchApiJson(), fetchAssetBytes(), readBodyUnderCap() (+1 more)

### Community 87 - "7. Failure handling (all fail-closed, all explicit)"
Cohesion: 0.40
Nodes (5): 7.1 Account absence, 7.2 RPC failures and partial reads, 7.4 Stale reads must not overwrite newer results, 7.5 Cluster time and certificate expiry (no local-time substitution), 7. Failure handling (all fail-closed, all explicit)

### Community 88 - "tailwindcss"
Cohesion: 0.33
Nodes (5): tailwindcss-animate@^1.0.7, tailwindcss@^4, tailwindcss, tailwindcss-animate, config

### Community 93 - "D6-1 — route wiring correction and actionability gate (2026-12-01)"
Cohesion: 0.33
Nodes (6): D6-1 — route wiring correction and actionability gate (2026-12-01), D6-F01 — the stable-pointer source was unreachable through the route, Not delivered by D6-1 (tracked, not forgotten), Release conditions, The actionability gate — `GY_CLAIMS_ACTIONABILITY_GATE`, Verification

### Community 95 - "D6 Monitoring — Observation Service (D6-2)"
Cohesion: 0.15
Nodes (12): 1. What D6-2 is, 2. Read-only guarantees (§16.1), 3. Missing owner inputs (fail closed), 4. Documented deviations (reported, not silent), 5. What D6-2 does NOT do, Console suppression + watchlist UI (D6-5, §18.1 PR 6), D6 Monitoring — Observation Service (D6-2), E1. What D6-5 adds (scope) (+4 more)

### Community 96 - "protocolLive.ts"
Cohesion: 0.12
Nodes (30): P2.3 — LP-claim fixes, telemetry RPC override, MWA first-click UX, NS-3 parity & vendored SDK refresh — 2026-12-25 (`fix/p2-3-console-hardening`), B.7 — B1 (audit finding 5.4) [MEDIUM] — unified RPC configuration, PROGRAM_IDS, asNonNegativeInt(), b64ToBytes(), base58Encode(), decodeScannerConfigLive(), decodeVaultConfigLive() (+22 more)

### Community 100 - "canonicalDigest"
Cohesion: 0.13
Nodes (14): 1. Preserved Governance Invariants, 2. Step-by-Step Owner Staging Procedure, D6 Owner Activation Input Staging Runbook (Track 2 / B2), Step A — Emit Non-Authoritative Staging Templates Locally, Step B — Populate Owner-Supplied Values & Compute Canonical SHA-256 Digest, Step C — Validate Complete Staged Pair (Fail-Closed), Step D — Owner-Verified Commit of `config/d6/salvor-inventory.v1.json`, canonicalDigest() (+6 more)

### Community 101 - "D6 Monitoring — Persistence, Scheduling, Health, Retention (D6-3)"
Cohesion: 0.18
Nodes (10): 1. What D6-3 adds (§18.1 PR 4 scope), 2. Concurrency guarantees and their honest limits, 3. Health monitoring (D6-4 boundary respected), 4. Retention and archival, 5. Missing owner inputs (fail closed, named — never invented), 6. Tests, 7. Corrections round (PR #21 review findings, 2026-12-02), 8. Final corrections round (PR #21 review findings 2, 2026-12-02) (+2 more)

### Community 102 - "sdkVendored.test.ts"
Cohesion: 0.11
Nodes (17): installChainAccounts(), installChainAccounts(), BYTE_PINS, VENDOR, writer(), buildClaimLpProceedsIx(), metaReadOnly(), metaSigner() (+9 more)

### Community 104 - "Snapshot stable-pointer resolution — Console-side production contract"
Cohesion: 0.22
Nodes (8): 1. Why a two-step resolver, 2. The resolution chain (fail-closed at every step), 3. Failure taxonomy (the envelope names WHERE it failed), 4. Configuration (server-side only), 5. Honesty and security properties, 6. Terminology — two distinct protections, never conflated, 7. Testing, Snapshot stable-pointer resolution — Console-side production contract

### Community 107 - "Fleet ingestion — the Salvor Fleet view's data contract (P4.3)"
Cohesion: 0.25
Nodes (8): Client-side double gate, Console configuration, Explicit out of scope, Fleet ingestion — the Salvor Fleet view's data contract (P4.3), Operator runbook, The state machine, What the fleet actually writes, What the view does and does not show

### Community 117 - "Committed snapshot fixture — provenance"
Cohesion: 0.33
Nodes (5): Committed snapshot fixture — provenance, Current fixture digest, Pinned producer version, Regeneration procedure, What is real, what is synthetic

### Community 132 - ".runPass"
Cohesion: 0.33
Nodes (3): D6RetentionExecutorDeps, deterministicBatchId(), planRetentionCycle()

## Knowledge Gaps
- **33 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@solana/web3.js` connect `claimsSource.ts` to `claimsD4.test.ts`, `use-toast.ts`, `d6Observation.test.ts`, `claimsD6Gate.test.ts`, `claimsContract.ts`, `d6Acceptance17x6.test.ts`, `identity.ts`, `d6Suppression.test.ts`, `dependencies`, `d6Reconcile.test.ts`, `pdas.ts`, `d6-a-6-10-local-fork-drill.ts`, `inventory.ts`, `claimsOnchain.ts`, `accountDecoders.ts`, `package.json`, `ownerCommit.ts`, `observation.ts`, `config.ts`, `txPrepare.test.ts`, `machine.ts`, `suppression.ts`, `claimsTransport.test.ts`, `raydiumV4Constants.ts`, `SnapshotMerkleTree`, `protocolLive.ts`, `sdkVendored.test.ts`?**
  _High betweenness centrality (0.141) - this node is a cross-community bridge._
- **Are the 13 inferred relationships involving `runD6TickOnce()` (e.g. with `.admitRun()` and `.releaseRun()`) actually correct?**
  _`runD6TickOnce()` has 13 INFERRED edges - model-reasoned connections that need verification._
- **Should `fleetContract.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06956521739130435 - nodes in this community are weakly interconnected._
- **Why does `react` connect `graveyard.tsx` to `claims.tsx`, `page.tsx`, `use-toast.ts`, `widgets.tsx`, `protocol.tsx`, `dependencies`, `package.json`?**
  _High betweenness centrality (0.038) - this node is a cross-community bridge._
- **Should `alerts.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07329462989840348 - nodes in this community are weakly interconnected._
- **Why does `dependencies` connect `dependencies` to `package.json`, `next.config.ts`, `tailwindcss`, `cmdk@^1.1.1`, `embla-carousel-react@^8.6.0`, `@radix-ui/react-aspect-ratio@^1.1.7`, `postgres`, `@radix-ui/react-label@^2.1.7`, `@radix-ui/react-popover@^1.1.14`, `@radix-ui/react-slider`, `@radix-ui/react-toggle@^1.1.9`, `@radix-ui/react-tooltip@^1.2.7`, `recharts@^2.15.4`, `@solana/wallet-adapter-react`, `@radix-ui/react-alert-dialog@^1.1.14`, `@radix-ui/react-dropdown-menu@^2.1.15`, `next-themes`, `sonner@^2.0.6`, `@radix-ui/react-checkbox@^1.3.2`, `vaul@^1.1.2`, `@radix-ui/react-separator@^1.1.7`, `@radix-ui/react-select@^2.2.5`, `@radix-ui/react-avatar@^1.1.10`, `@radix-ui/react-scroll-area@^1.2.9`, `@radix-ui/react-slot`, `@solana/wallet-adapter-base`?**
  _High betweenness centrality (0.037) - this node is a cross-community bridge._
- **Should `runner.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05300207039337474 - nodes in this community are weakly interconnected._