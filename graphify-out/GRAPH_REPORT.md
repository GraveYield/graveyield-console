# Graph Report - graveyield-console  (2026-12-25)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 2399 nodes · 5280 edges · 133 communities (104 shown, 29 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 276 edges (avg confidence: 0.92)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `57b72070`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- fleetContract.ts
- alerts.ts
- runD6TickOnce
- d6Runner.test.ts
- runner.ts
- fleetSource.ts
- page.tsx
- store.ts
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
- Graveyard
- widgets.tsx
- watchlist.tsx
- protocolOps.test.ts
- claimsStablePointerResolver.ts
- suppression.ts
- dependencies
- snapshotTransport.test.ts
- d6Reconcile.test.ts
- createD6AlertDelivery
- d6-a-6-10-drill.yml
- d6Retention.test.ts
- pdas.ts
- createD6Store
- inventory.ts
- claimsInstructions.ts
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
- rehearsalArtifacts.test.ts
- watchlist.ts
- machine.ts
- d6-stage-owner-inputs.ts
- claimsTransport.test.ts
- updates
- @solana/web3.js
- ref_bun_test
- SnapshotMerkleTree
- devDependencies
- D6-4 — Alerts, Delivery, Escalation, and Audit Visibility (§18.1 PR 5)
- .processBatch
- PoolRegistry
- [Unreleased]
- d6Classify.test.ts
- BorshReader
- Console lifecycle integration — technical design (DRAFT for owner review)
- D6AlertDeliveryEngine
- D6Rpc
- createGitHubOwnerCommitSource
- createD6HealthEmitter
- claims/route.ts
- fleetTransport.ts
- next.config.ts
- snapshot.ts
- d6AlertDelivery.test.ts
- protocol.tsx
- health.ts
- d6-a-6-10-local-fork-drill.ts
- estimator.ts
- fleetTransport.test.ts
- eslint.config.mjs
- scripts
- claims.tsx
- createLocalOnlyCoordination
- D6AlertInsert
- tailwindcss
- Snapshot artifact transport (P4.1 Step 1)
- D6OwnerCommitSource
- @radix-ui/react-aspect-ratio@^1.1.7
- BorshWriter
- D6-1 — route wiring correction and actionability gate (2026-12-01)
- clsx
- input-otp@^1.4.2
- protocolLive.ts
- postcss@^8.5.31
- @radix-ui/react-collapsible@^1.1.11
- @radix-ui/react-context-menu@^2.2.15
- 2. Step-by-Step Owner Staging Procedure
- D6 Monitoring — Persistence, Scheduling, Health, Retention (D6-3)
- sdkVendored.test.ts
- @radix-ui/react-menubar@^1.1.15
- Snapshot stable-pointer resolution — Console-side production contract
- @radix-ui/react-tabs
- @radix-ui/react-toast
- d6/reconcile.ts
- @radix-ui/react-toggle-group@^1.1.10
- resolveSnapshotViaStablePointer
- @radix-ui/react-alert-dialog@^1.1.14
- B. Implemented corrections
- postcss.config.mjs
- @radix-ui/react-dropdown-menu@^2.1.15
- next-themes
- react-dom
- @radix-ui/react-checkbox@^1.3.2
- Committed snapshot fixture — provenance
- react-hook-form@^7.60.0
- ref_node_crypto
- @radix-ui/react-separator@^1.1.7
- @radix-ui/react-select@^2.2.5
- snapshotV2Compat.test.ts
- @radix-ui/react-avatar@^1.1.10
- @radix-ui/react-scroll-area@^1.2.9
- @radix-ui/react-slot
- stablePointer.test.ts
- snapshot/route.ts
- protocolLive.test.ts
- buildHistory
- buildInventoryChain
- @solana/wallet-adapter-base
- absenceRpc

## God Nodes (most connected - your core abstractions)
1. `cn()` - 71 edges
2. `PoolSheet()` - 36 edges
3. `runD6TickOnce()` - 34 edges
4. `overrides` - 34 edges
5. `@solana/web3.js` - 34 edges
6. `Protocol()` - 26 edges
7. `Claims()` - 25 edges
8. `ToneBadge()` - 25 edges
9. `SnapshotError` - 23 edges
10. `react` - 23 edges

## Surprising Connections (you probably didn't know these)
- `3. Read strategy: per selected pool, on sheet open (recommended)` --references--> `Pool`  [INFERRED]
  docs/lifecycle-integration-design.md → src/lib/gy/types.ts
- `Producer/consumer lockstep (cross-repo mechanism)` --references--> `SnapshotError`  [INFERRED]
  docs/snapshot-contract.md → src/lib/gy/snapshotContract.ts
- `WSOL sourcing semantics (the v2 addition, D-01 / GY-M1-ODR-001 §3)` --references--> `SnapshotError`  [INFERRED]
  docs/snapshot-contract.md → src/lib/gy/snapshotContract.ts
- `Required verification before a claim is actionable` --references--> `walletClaimView()`  [INFERRED]
  docs/claims-integration.md → src/lib/gy/claimsContract.ts
- `B.5 — A5 (audit finding 5.13) [LOW] — score presentation` --references--> `formatCollapseCell()`  [INFERRED]
  GraveYield-Console-Implementation-Report.md → src/lib/gy/format.ts

## Import Cycles
- None detected.

## Communities (133 total, 29 thin omitted)

### Community 0 - "fleetContract.ts"
Cohesion: 0.15
Nodes (21): FLEET_ALERT_SEVERITIES, FLEET_EVENT_TYPES, FLEET_EXECUTION_STATES, FLEET_FAILURE_CLASSES, FLEET_IDENTITY, FleetAlert, FleetAlertSeverity, FleetBotIdentity (+13 more)

### Community 1 - "alerts.ts"
Cohesion: 0.07
Nodes (50): claimedDetectionAlertKey(), claimEvidenceSignalAlertKey(), d5GatedAlertKey(), D6_ALERT_DELIVERY_DEFAULTS, D6_ALERT_PRIORITIES, D6_DELIVERY_ATTEMPT_KINDS, D6_DELIVERY_STATES, D6_DELIVERY_TERMINAL_STATES (+42 more)

### Community 2 - "runD6TickOnce"
Cohesion: 0.09
Nodes (13): D6-3 — PostgreSQL persistence, scheduling/coordination, health monitoring, retention/archival — 2026-12-02 (GY-D6-SPEC-002 v1.16-draft §12/§13/§19, §18.1 "PR 4"; GY-D6-ODR-001 v1.4), D6HealthEmitter, probeStoreAvailability(), coordinationHealthFromVisibility(), issueSharedProbes(), observationRowsFromProviderResult(), observeReadOnly(), planWalletAlertRowsSafe() (+5 more)

### Community 3 - "d6Runner.test.ts"
Cohesion: 0.10
Nodes (17): D6InventoryFact, D6InventoryProvider, governingObsIndices(), scaledProviderWindowBudget(), b58(), coordinationStub(), deps(), GRAVEVAULT (+9 more)

### Community 4 - "runner.ts"
Cohesion: 0.07
Nodes (35): D6ObservationConfig, D6AdmissionDecision, D6AdmissionRequest, D6CoordinationConfig, D6CoordinationEnv, D6CoordinationLoadResult, D6CoordinationMode, D6CoordinationUnavailableError (+27 more)

### Community 5 - "fleetSource.ts"
Cohesion: 0.14
Nodes (17): dynamic, GET(), runtime, FLEET_CLOCK_SKEW_TOLERANCE_MS, FLEET_DEFAULT_MAX_AGE_MS, FleetFreshness, DEFAULT_MAX_TRAIL_BYTES, errText() (+9 more)

### Community 6 - "page.tsx"
Cohesion: 0.09
Nodes (26): GraveYieldConsole(), NAV, NavList(), Shell(), ViewId, CHARTER_INVARIANTS, CLUSTER, CONFIG (+18 more)

### Community 7 - "store.ts"
Cohesion: 0.09
Nodes (20): D6_MIGRATIONS, D6Migration, D6ClassificationInsert, D6ObservationInsert, D6RunCompletion, D6RunRegistration, D6StoreError, D6StoreOptions (+12 more)

### Community 8 - "stablePointerResolver.ts"
Cohesion: 0.15
Nodes (20): COMPLETENESS_STAGES, parseAssetDigest(), parsePublicationProvenance(), parseStablePointer(), PUBLICATION_PROVENANCE_KEYS, PublicationProvenance, REQUIRED_ASSET_NAMES, STABLE_POINTER_ASSET_KEYS (+12 more)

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
Cohesion: 0.07
Nodes (34): D4. Delivery pipeline (mechanisms 1–3 and 5) — at-least-once, bindIdentityToScope(), D6GenesisStatus, D6IndependenceRecord, D6InventoryScope, D6ProviderQualification, D6ScopeBindingResult, D6UpstreamDisclosure (+26 more)

### Community 13 - "graveyard.tsx"
Cohesion: 0.12
Nodes (31): @radix-ui/react-dialog, react, FILTERS, LifecycleStepper(), PoolSheet(), Row(), SheetSectionTitle(), SortKey (+23 more)

### Community 14 - "claimsD6Gate.test.ts"
Cohesion: 0.08
Nodes (38): RegistryFacts, AMM, artifactText(), assertIntermediateDeploymentState(), BALANCES, buildChain(), callRoute(), ChainAccountsOptions (+30 more)

### Community 15 - "overrides"
Cohesion: 0.05
Nodes (38): brace-expansion, overrides, ajv, @babel/core, baseline-browser-mapping, brace-expansion, browserslist, cross-spawn (+30 more)

### Community 16 - "claimsContract.ts"
Cohesion: 0.11
Nodes (37): Security review & hardening — 2026-10-31 (full regression + security pass), CLAIMS_SINK_LEDGER_SCHEMA_VERSION, ClaimsError, DISTRIBUTION_FORMAT_VERSION, DistributionEntry, expectedClaimAmountLamports(), hex32(), isObj() (+29 more)

### Community 17 - "d6Acceptance17x6.test.ts"
Cohesion: 0.07
Nodes (32): AMM, artifactText(), BALANCES, buildChain(), callRoute(), ChainOptions, claimRecordAccount(), ENV_KEYS (+24 more)

### Community 18 - "ci.yml"
Cohesion: 0.06
Nodes (35): concurrency, cancel-in-progress, group, env, BUN_VERSION, GY_TEST_DATABASE_URL, POSTGRES_DB, POSTGRES_PASSWORD (+27 more)

### Community 19 - "Graveyard"
Cohesion: 0.21
Nodes (14): Hygiene + honesty — 2026-10-30 (P4.1 Step 0: audit remediation, owner-approved), B.3 — A3 (audit finding 5.10) [LOW] — criteriaOf hardening, F. Preservation verification, CriteriaRow(), Graveyard(), CriteriaChips(), criteriaOf(), fmtDays() (+6 more)

### Community 20 - "widgets.tsx"
Cohesion: 0.10
Nodes (30): lucide-react, @solana/wallet-adapter-react, IconProps, InvariantCoreIcon(), LifecycleArcIcon(), MerkleProofIcon(), ProtocolPulseIcon(), SalvageExtractIcon() (+22 more)

### Community 21 - "watchlist.tsx"
Cohesion: 0.15
Nodes (27): SplitLedgerIcon(), VaultChamberIcon(), KIND_STYLE, Overview(), FactRow(), isUnavailable(), PRIORITY_TONE, shortAddr() (+19 more)

### Community 22 - "protocolOps.test.ts"
Cohesion: 0.19
Nodes (11): Protocol operations & transaction UX — 2026-10-31 (P4.5), ScannerConfigLive, VaultConfigLive, isRegisteredPubkey(), OracleParity, oracleParity(), reg(), specCheck() (+3 more)

### Community 23 - "claimsStablePointerResolver.ts"
Cohesion: 0.11
Nodes (29): CLAIMS_ARTIFACT_ASSET_NAME, CLAIMS_CHECKSUM_ASSET_NAME, CLAIMS_MANIFEST_ASSET_NAME, CLAIMS_MANIFEST_SCHEMA, CLAIMS_POINTER_KEYS, CLAIMS_POINTER_SCHEMA, CLAIMS_STABLE_REF_DEFAULT, CLAIMS_VERSIONED_TAG_PATTERN (+21 more)

### Community 24 - "suppression.ts"
Cohesion: 0.12
Nodes (24): D6_COMPLETENESS_ATTESTATION_TEXT, INVENTORY_SCHEMA_ID, D6InventoryVersionRecord, InventoryRejectionCode, isSuppressionGovernanceConfigured(), LastKnownGoodMembership, loadSuppressionVerificationConfig(), SALVOR_SUPPRESSION_AMBIGUOUS_NOTE (+16 more)

### Community 25 - "dependencies"
Cohesion: 0.07
Nodes (28): dependencies, class-variance-authority@^0.7.1, embla-carousel-react@^8.6.0, lucide-react@^0.525.0, @radix-ui/react-accordion@^1.2.11, @radix-ui/react-dialog@^1.1.14, @radix-ui/react-hover-card@^1.1.14, @radix-ui/react-navigation-menu@^1.2.13 (+20 more)

### Community 26 - "snapshotTransport.test.ts"
Cohesion: 0.13
Nodes (19): Validation / rejection behaviour in the console, SNAPSHOT_CLOCK_SKEW_TOLERANCE_MS, bytesToPayload(), unavailable(), DEFAULT_FETCH_TIMEOUT_MS, DEFAULT_MAX_ARTIFACT_BYTES, errText(), redactUrlForDisplay() (+11 more)

### Community 27 - "d6Reconcile.test.ts"
Cohesion: 0.14
Nodes (15): D6ReconciliationRegistryContext, AMM, artifactText(), BALANCES, hex(), input(), MINT, OWNER_KEYS (+7 more)

### Community 28 - "createD6AlertDelivery"
Cohesion: 0.14
Nodes (12): createD6AlertDelivery(), alertToHealthEvent(), attemptOnChannel(), maybeWriteRecoverySummaryFn(), postJson(), processNewAlertsFn(), qualification(), raiseDeliveryFailureAlert() (+4 more)

### Community 29 - "d6-a-6-10-drill.yml"
Cohesion: 0.05
Nodes (39): concurrency, cancel-in-progress, group, env, name, runs-on, services, steps (+31 more)

### Community 30 - "d6Retention.test.ts"
Cohesion: 0.07
Nodes (23): 10. Retention archive-recovery corrections (third review round, PR #21, 2026-12-02), ArchiveBatch, ArchiveDestination, ArchiveManifest, ArchiveManifestLine, ArchiveWriteResult, buildArchiveBatch(), D6_RETENTION_DEFAULTS (+15 more)

### Community 31 - "pdas.ts"
Cohesion: 0.10
Nodes (34): fetchClaimsEpoch(), hex(), readClaimsOnchain(), toStr(), tsMs(), fetchPoolRegistry(), fetchSalvageReceipt(), CLAIM_RECORD_SEED (+26 more)

### Community 32 - "createD6Store"
Cohesion: 0.15
Nodes (12): AckBody, dynamic, POST(), runtime, dynamic, GET(), runtime, createD6AlertStore() (+4 more)

### Community 33 - "inventory.ts"
Cohesion: 0.11
Nodes (22): ATTESTATION_KEYS, D6_WALLET_ROLES, D6InventoryAttestation, D6InventoryDocument, D6InventoryParsed, D6InventoryRejection, D6InventoryRejectionCode, D6InventoryScope (+14 more)

### Community 34 - "claimsInstructions.ts"
Cohesion: 0.13
Nodes (14): LP Claims integration — 2026-10-31 (P4.4), Canonical SDK vendoring, writer(), buildClaimLpProceedsIx(), metaReadOnly(), metaSigner(), metaWritable(), pkBytes() (+6 more)

### Community 35 - "accountDecoders.ts"
Cohesion: 0.16
Nodes (28): 1. Account set and fact ownership, 2. Canonical SDK usage (no console-side derivation), 7.3 Malformed, incorrectly owned, or misidentified accounts, D. Lifecycle technical design (design only — NOT implemented), assertDiscriminator(), decodeClaimRecord(), decodeEligibilityAnchor(), decodeEligibilityCert() (+20 more)

### Community 36 - "package.json"
Cohesion: 0.08
Nodes (23): cmdk@^1.1.1, @radix-ui/react-label@^2.1.7, @radix-ui/react-popover@^1.1.14, @radix-ui/react-radio-group@^1.3.7, @radix-ui/react-slider@^1.3.5, @radix-ui/react-toggle@^1.1.9, react-day-picker@^9.8.0, react-resizable-panels@^3.0.3 (+15 more)

### Community 37 - "Console snapshot contract — schemaVersion 2 (D-01 M1-sourcing extension)"
Cohesion: 0.22
Nodes (8): Console snapshot contract — schemaVersion 2 (D-01 M1-sourcing extension), Counts consistency (drift is a rejection), Producer/consumer lockstep (cross-repo mechanism), Regenerating a v1 artifact (operator path), Rollout / deployment order (no v2 into a v1-only console), The artifact (schemaVersion 2), Version policy — strict v2-only (explicit decision), WSOL sourcing semantics (the v2 addition, D-01 / GY-M1-ODR-001 §3)

### Community 38 - "claimsTransport.ts"
Cohesion: 0.15
Nodes (27): Privacy, DistributionPublic, WalletClaimRecord, WalletClaimState, ClaimsOnchainRead, ArtifactState, CLAIMS_REASON_CODES, ClaimsOnchain (+19 more)

### Community 39 - "claimsSource.ts"
Cohesion: 0.11
Nodes (26): D6-1 — claims route wiring correction behind the actionability gate — 2026-12-01 (GY-D6-SPEC-002 v1.15 §14.5, GY-D6-ODR-001 v1.3), DistributionArtifact, publicDistribution(), ClaimsActionabilityGate, claimsBytesToPayload(), unavailable(), ClaimsResolution, ClaimsSourceDeps (+18 more)

### Community 40 - "rpc.ts"
Cohesion: 0.13
Nodes (14): D6Cluster, assertSlot(), D6BatchResponse, D6RpcError, D6RpcFailureKind, D6SingleResponse, decodeAccountJson(), httpRpcAdapter() (+6 more)

### Community 41 - "ownerCommit.ts"
Cohesion: 0.09
Nodes (20): D6-5 remediation — review findings 1–4 (PR #23 review; §7.2, §8.6, §14.1–14.3, §17.6) — 2026-12-02 (feat/d6-5-suppression-watchlist), Console suppression + watchlist UI (D6-5, §18.1 PR 6), E1. What D6-5 adds (scope), E2. Honest limitations (reported, not silent), E3. Activation runbook (unchanged boundaries), E4. D6-5 tests, D6InventoryParseResult, D6ApprovedVersionHistory (+12 more)

### Community 42 - "stablePointerResolver.test.ts"
Cohesion: 0.11
Nodes (19): SnapshotResolverStage, DEFAULT_MAX_JSON_BYTES, artifactBytes(), assetUrl(), bytesResponse(), checksumBytesFor(), deps(), dispatchDeps() (+11 more)

### Community 43 - "generate-fixture.ts"
Cohesion: 0.10
Nodes (12): a, b, digest, enrichments, indexerCheckout, NOW_MS, outPath, snap (+4 more)

### Community 44 - "observation.ts"
Cohesion: 0.11
Nodes (30): D6AlertDeliveryDeps, D6_CLASSIFICATION_VALUES, D6Classification, D6ClassificationResult, D6ScopeExclusion, D6GenesisCheck, D6IndependenceResolver, D6ProviderRole (+22 more)

### Community 45 - "graphify.yml"
Cohesion: 0.09
Nodes (21): permissions, runs-on, steps, concurrency, cancel-in-progress, group, jobs, build-graph (+13 more)

### Community 46 - "config.ts"
Cohesion: 0.20
Nodes (16): classify(), D6_CLUSTERS, D6_GENESIS_HASH_TABLE, D6_HEAD_LAG_TOLERANCE_SLOTS, D6ConfigError, D6ConfigErrorKind, D6ConfigLoadResult, fail() (+8 more)

### Community 47 - "txPrepare.test.ts"
Cohesion: 0.14
Nodes (21): PreparedClaimInstruction, base64Of(), FEE_PAYER, HOLDER, makePreparedValid(), PDA, VAULT_PROGRAM, blockhashExpired() (+13 more)

### Community 48 - "snapshotTransport.ts"
Cohesion: 0.18
Nodes (19): Eligibility visualization honesty — 2026-10-31 (P4.2: audit D5/D6), ConsoleSnapshot, asCachedDisplay(), effectiveTransportState(), hydrateTransportPayload(), isObj(), optFinite(), optStr() (+11 more)

### Community 49 - "snapshotContract.ts"
Cohesion: 0.22
Nodes (18): Snapshot contract v2 adoption — 2026-11-21 (D-01 M1-sourcing extension, strict v2-only), Contract-sharing mechanism (producer ↔ consumer), bool(), criterionState(), exactKeys(), int(), isObj(), noUnknownKeys() (+10 more)

### Community 50 - "compilerOptions"
Cohesion: 0.10
Nodes (19): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+11 more)

### Community 51 - "components.json"
Cohesion: 0.11
Nodes (17): aliases, components, hooks, lib, ui, utils, iconLibrary, rsc (+9 more)

### Community 52 - "rehearsalArtifacts.test.ts"
Cohesion: 0.13
Nodes (12): CHECKSUM_ASSET_NAME, PROVENANCE_ASSET_NAME, SNAPSHOT_ASSET_NAME, StablePointerResolverDeps, assetUrl(), depsWith(), makeFetch(), pointer (+4 more)

### Community 53 - "watchlist.ts"
Cohesion: 0.09
Nodes (24): D6WatchlistAlert, D6WatchlistClaimEvidence, D6WatchlistDeliveryVisibility, D6WatchlistEntry, D6WatchlistInventoryVersion, D6WatchlistReader, D6WatchlistReaderOptions, D6WatchlistReconciliationEvidence (+16 more)

### Community 54 - "machine.ts"
Cohesion: 0.10
Nodes (25): ALL_EVENTS, Edge, PATHS, run(), commit(), failureNote(), initialTxState(), isTerminalTxState() (+17 more)

### Community 55 - "d6-stage-owner-inputs.ts"
Cohesion: 0.12
Nodes (17): D6_INVENTORY_DEFAULT_DECISION_RECORD_REPO, D6_INVENTORY_DEFAULT_FRESHNESS_DAYS, D6_INVENTORY_DEFAULT_PATH, D6_INVENTORY_DEFAULT_REPO, D6_INVENTORY_DEFAULT_STALE_POLICY, SuppressionLoadEnv, AMM, GRAVEVAULT (+9 more)

### Community 56 - "claimsTransport.test.ts"
Cohesion: 0.15
Nodes (17): D4 — claims artifact verification, stable pointer, and on-chain binding (2026-11-27), Environment, Production source enforcement (D4 review), Required verification before a claim is actionable, Stale/cached data is informational-only, DEFAULT_CLAIMS_MAX_AGE_MS, asCachedClaimsDisplay(), claimsStaleReason() (+9 more)

### Community 57 - "updates"
Cohesion: 0.12
Nodes (15): npm-security, applies-to, patterns, day, interval, time, timezone, updates (+7 more)

### Community 58 - "@solana/web3.js"
Cohesion: 0.11
Nodes (13): @solana/web3.js, ASSOCIATED_TOKEN_PROGRAM_ID, COMPUTE_BUDGET_PROGRAM_ID, JUPITER_V6_PROGRAM_ID, RAYDIUM_V4_AMM_AUTHORITY, RAYDIUM_V4_PROGRAM_ID, SPL_TOKEN_PROGRAM_ID, SYSTEM_PROGRAM_ID (+5 more)

### Community 59 - "ref_bun_test"
Cohesion: 0.18
Nodes (6): postgres@3.4.7, postgres, b58(), wallet(), createPerFileTestDb(), PG_AVAILABLE

### Community 60 - "SnapshotMerkleTree"
Cohesion: 0.21
Nodes (7): entryProofVerifies(), compareBytes(), computeLeaf(), hashPair(), HolderEntry, SnapshotMerkleTree, verifyMerkleProof()

### Community 61 - "devDependencies"
Cohesion: 0.13
Nodes (15): devDependencies, bun-types@^1.3.4, eslint@^9, @tailwindcss/postcss@^4, tw-animate-css@^1.3.5, @types/react@^19, @types/react-dom@^19, typescript@^5 (+7 more)

### Community 62 - "D6-4 — Alerts, Delivery, Escalation, and Audit Visibility (§18.1 PR 5)"
Cohesion: 0.22
Nodes (8): D1. What D6-4 adds (§18.1 PR 5 scope), D2. §12.5 alert generation, priorities, dedup, D3. §12.8 event-delivery state machine (§17.18), D5. Machine vs. human acknowledgment, D6-4 — Alerts, Delivery, Escalation, and Audit Visibility (§18.1 PR 5), D6. Missing owner inputs and unqualified capabilities (fail closed, named), D7. Tests, Track 2 / B1 Addendum — DEF-5 Consolidation & D6-A-6.10 Live Local-Fork Drill Harness (2026-12-17)

### Community 63 - ".processBatch"
Cohesion: 0.24
Nodes (8): 9. Final correction round 2 (PR #21 review findings 3, 2026-12-02), createD6RetentionExecutor(), batchAlreadyArchivedAndVerified(), hasUnresolvedPublishIntent(), logAction(), persistedArchiveRef(), D6RetentionExecutorDeps, deterministicBatchId()

### Community 64 - "PoolRegistry"
Cohesion: 0.21
Nodes (15): Claims flow (operator), Data planes, Env configuration, LP Claims integration (P4.4) — runbook and contract, State vocabulary (normative), What the console still refuses to do, Deliberately out of scope (unchanged by P4.5), The honesty rules (each test-pinned) (+7 more)

### Community 65 - "[Unreleased]"
Cohesion: 0.10
Nodes (20): Build + reliability — 2026-10-25 (Phase 1: type gate enforced, first CI, template cleanup), Changelog, D6-2 — read-only claim-observation service, identity binding, and claim-state classification — 2026-12-02 (GY-D6-SPEC-002 v1.16-draft §8/§9/§10/§11, §18.1 "PR 3"; GY-D6-ODR-001 v1.4), D6-3 corrections round — PR #21 review findings — 2026-12-02 (same branch, same PR; reviewed head `4a727c8` preserved), D6-3 final correction round 2 — PR #21 review findings 3 — 2026-12-02 (same branch, same PR; prior heads untouched), D6-3 final corrections round — PR #21 review findings 2 — 2026-12-02 (same branch, same PR; head `19bbdf2` untouched), D6-3 retention archive-recovery corrections — third review round — 2026-12-02 (same branch, same PR; prior heads untouched), D6-4 — alerts, delivery, escalation, and audit visibility — 2026-12-02 (feat/d6-4-alerts-delivery-escalation; §18.1 PR 5) (+12 more)

### Community 66 - "d6Classify.test.ts"
Cohesion: 0.10
Nodes (19): authoritativeCapable(), composeClassification(), D6RecordValidation, AMM, APPROVED, compose(), independenceRecordFixture(), LP_MINT (+11 more)

### Community 68 - "Console lifecycle integration — technical design (DRAFT for owner review)"
Cohesion: 0.09
Nodes (31): 10. What this design deliberately does NOT do, 11. Test plan (defined now, executed at implementation time), 12. Implementation surface estimate (for the O4 decision), 3. Read strategy: per selected pool, on sheet open (recommended), 4. RPC commitment, endpoint, and transport, 5.1 Explicit account-read model (no nullable reads), 5.2 Lifecycle states, 5.3 Deterministic classification (first match wins) (+23 more)

### Community 70 - "D6Rpc"
Cohesion: 0.09
Nodes (12): 1. What D6-2 is, 2. Read-only guarantees (§16.1), 3. Missing owner inputs (fail closed), 4. Documented deviations (reported, not silent), 5. What D6-2 does NOT do, 7. Corrections round (PR #21 review findings, 2026-12-02), D6 Monitoring — Observation Service (D6-2), D6CoordinationPoint (+4 more)

### Community 71 - "createGitHubOwnerCommitSource"
Cohesion: 0.28
Nodes (6): createGitHubOwnerCommitSource(), getCommitDetail(), getJsonAllPages(), getJsonWithRes(), nextPageUrl(), VerificationUnavailableError

### Community 72 - "createD6HealthEmitter"
Cohesion: 0.13
Nodes (4): createD6HealthEmitter(), payloadFor(), postJson(), unqualifiedSpool()

### Community 73 - "claims/route.ts"
Cohesion: 0.18
Nodes (14): dynamic, GET(), runtime, canonicalQueryWallet(), WalletClaimInput, DEFAULT_CLAIMS_RPC_HOST, CLAIMS_ACTIONABILITY_GATE_NOTE, enforceActionableClaimsSourcePolicy() (+6 more)

### Community 74 - "fleetTransport.ts"
Cohesion: 0.26
Nodes (15): Fleet-state ingestion — 2026-10-31 (P4.3), fleetFreshness(), newestTrailTsMs(), asCachedFleetDisplay(), effectiveFleetState(), FLEET_REASON_CODES, fleetStaleReason(), FleetTransport (+7 more)

### Community 75 - "next.config.ts"
Cohesion: 0.17
Nodes (9): CSP, nextConfig, root, securityHeaders, next@^16.4.6, next, HeaderRow, HeaderTable (+1 more)

### Community 76 - "snapshot.ts"
Cohesion: 0.21
Nodes (14): RAW_SNAPSHOT, SNAPSHOT, PendingCriterion, poolFromSnapshot(), SnapshotCriteria, snapshotDataState(), snapshotFreshness(), SnapshotLastSwap (+6 more)

### Community 77 - "d6AlertDelivery.test.ts"
Cohesion: 0.17
Nodes (8): D6_CRITICAL_ACK_TIMEOUT_MS, D6AlertRecord, D6AlertTransitionRequest, D6DeliveryState, D6DeliveryStateHistoryEntry, validateEventDeliveryIndependence(), insertOne(), nowAt()

### Community 78 - "protocol.tsx"
Cohesion: 0.21
Nodes (13): ALL_ERRORS, IndexerHealthSummary, PDAS, Protocol(), SCANNER_ERRORS, SCANNER_IX, VAULT_ERRORS, VAULT_IX (+5 more)

### Community 79 - "health.ts"
Cohesion: 0.09
Nodes (16): D6CoordinationHealth, D6DatabaseHealth, D6EventSpool, D6HealthDeliveryAttemptResult, D6HealthDeliveryState, D6HealthDeps, D6HealthEvent, D6HealthEventKind (+8 more)

### Community 80 - "d6-a-6-10-local-fork-drill.ts"
Cohesion: 0.24
Nodes (14): deriveObservationPdas(), canonicalDigest(), canonicalJsonBytes(), canonicalize(), SALVOR_SUPPRESSION_NOTE, deterministicPubkey(), DrillManifest, encodeClaimRecord() (+6 more)

### Community 81 - "estimator.ts"
Cohesion: 0.20
Nodes (12): estimateSalvageEconomics(), EstimatorConfigInputs, EstimatorCostInputs, EstimatorPoolInputs, reject(), WSOL_MINT, CONFIG, COSTS_BASE_FEE (+4 more)

### Community 82 - "fleetTransport.test.ts"
Cohesion: 0.22
Nodes (9): FleetEventType, FleetState, fleetState(), FleetTransportPayload, alertJson(), eventJson(), freshPayload(), memFs() (+1 more)

### Community 83 - "eslint.config.mjs"
Cohesion: 0.29
Nodes (5): __dirname, eslintConfig, __filename, eslint-config-next@^16.1.1, eslint-config-next

### Community 84 - "scripts"
Cohesion: 0.29
Nodes (7): scripts, build, dev, lint, start, test, typecheck

### Community 85 - "claims.tsx"
Cohesion: 0.20
Nodes (27): Claims(), ClaimsBanner(), epochLabel(), FactRow(), rootsMatch(), STATE_META, TxStatusRow(), WalletClaimCard() (+19 more)

### Community 87 - "D6AlertInsert"
Cohesion: 0.22
Nodes (6): D6AlertPipeline, planLatencyBudgetAlert(), claimEvidenceFromRows(), planSharedProbeAlertsSafe(), planWalletAlertRows(), D6AlertInsert

### Community 88 - "tailwindcss"
Cohesion: 0.33
Nodes (5): tailwindcss-animate@^1.0.7, tailwindcss@^4, tailwindcss, tailwindcss-animate, config

### Community 89 - "Snapshot artifact transport (P4.1 Step 1)"
Cohesion: 0.07
Nodes (24): Client-side double gate, Console configuration, Explicit out of scope, Fleet ingestion — the Salvor Fleet view's data contract (P4.3), Operator runbook, The state machine, What the fleet actually writes, What the view does and does not show (+16 more)

### Community 93 - "D6-1 — route wiring correction and actionability gate (2026-12-01)"
Cohesion: 0.33
Nodes (6): D6-1 — route wiring correction and actionability gate (2026-12-01), D6-F01 — the stable-pointer source was unreachable through the route, Not delivered by D6-1 (tracked, not forgotten), Release conditions, The actionability gate — `GY_CLAIMS_ACTIONABILITY_GATE`, Verification

### Community 96 - "protocolLive.ts"
Cohesion: 0.16
Nodes (22): P2.3 — LP-claim fixes, telemetry RPC override, MWA first-click UX, NS-3 parity & vendored SDK refresh — 2026-12-25 (`fix/p2-3-console-hardening`), B.7 — B1 (audit finding 5.4) [MEDIUM] — unified RPC configuration, asNonNegativeInt(), b64ToBytes(), base58Encode(), decodeScannerConfigLive(), decodeVaultConfigLive(), EpochInfoValue (+14 more)

### Community 100 - "2. Step-by-Step Owner Staging Procedure"
Cohesion: 0.25
Nodes (7): 1. Preserved Governance Invariants, 2. Step-by-Step Owner Staging Procedure, D6 Owner Activation Input Staging Runbook (Track 2 / B2), Step A — Emit Non-Authoritative Staging Templates Locally, Step B — Populate Owner-Supplied Values & Compute Canonical SHA-256 Digest, Step C — Validate Complete Staged Pair (Fail-Closed), Step D — Owner-Verified Commit of `config/d6/salvor-inventory.v1.json`

### Community 101 - "D6 Monitoring — Persistence, Scheduling, Health, Retention (D6-3)"
Cohesion: 0.25
Nodes (8): 1. What D6-3 adds (§18.1 PR 4 scope), 2. Concurrency guarantees and their honest limits, 3. Health monitoring (D6-4 boundary respected), 4. Retention and archival, 5. Missing owner inputs (fail closed, named — never invented), 6. Tests, 8. Final corrections round (PR #21 review findings 2, 2026-12-02), D6 Monitoring — Persistence, Scheduling, Health, Retention (D6-3)

### Community 102 - "sdkVendored.test.ts"
Cohesion: 0.12
Nodes (14): BYTE_PINS, VENDOR, AccountDisc, ScannerIx, VaultIx, assertNotGraveYieldError(), DecodedGraveYieldError, decodeGraveYieldError() (+6 more)

### Community 104 - "Snapshot stable-pointer resolution — Console-side production contract"
Cohesion: 0.22
Nodes (8): 1. Why a two-step resolver, 2. The resolution chain (fail-closed at every step), 3. Failure taxonomy (the envelope names WHERE it failed), 4. Configuration (server-side only), 5. Honesty and security properties, 6. Terminology — two distinct protections, never conflated, 7. Testing, Snapshot stable-pointer resolution — Console-side production contract

### Community 107 - "d6/reconcile.ts"
Cohesion: 0.33
Nodes (9): entryForWallet(), D6ArtifactReconciliationStatus, D6D5AcceptanceResolver, d6ReconciliationFromTransport(), evaluateArtifactReconciliation(), evaluateD5Gate(), evaluateValidArtifact(), isSinkBearing() (+1 more)

### Community 109 - "resolveSnapshotViaStablePointer"
Cohesion: 0.42
Nodes (9): cancelQuietly(), errText(), isAbort(), isTransportPayload(), resolveSnapshotViaStablePointer(), fetchApiJson(), fetchAssetBytes(), readBodyUnderCap() (+1 more)

### Community 111 - "B. Implemented corrections"
Cohesion: 0.22
Nodes (9): B.1 — A1 (audit finding 5.1) [HIGH] — pool token orientation, B.2 — A2 (audit finding 5.11) [LOW] — estimator input orientation, B.4 — A4 (audit finding 5.9) [LOW] — vault instruction reference, B.5 — A5 (audit finding 5.13) [LOW] — score presentation, B.6 — A6 (audit finding 5.7) [LOW] — global footer, B.8 — B2 (audit finding 5.5) [MEDIUM] — genesis-hash cluster verification, B.9 Modification summary, B. Implemented corrections (+1 more)

### Community 117 - "Committed snapshot fixture — provenance"
Cohesion: 0.33
Nodes (5): Committed snapshot fixture — provenance, Current fixture digest, Pinned producer version, Regeneration procedure, What is real, what is synthetic

### Community 119 - "ref_node_crypto"
Cohesion: 0.39
Nodes (6): BASE58_DECODE, decodeBase58To32Bytes(), sha256(), walletAdvisoryLockKey(), b58(), walletFromSeed()

### Community 122 - "snapshotV2Compat.test.ts"
Cohesion: 0.25
Nodes (7): CANONICAL_WSOL_MINT, FIXTURE_BYTES, FIXTURE_JSON, FIXTURE_PATH, FIXTURE_SHA256, PROVENANCE_PATH, REPO_ROOT

### Community 126 - "stablePointer.test.ts"
Cohesion: 0.54
Nodes (7): buildStablePointer(), sha256Hex(), verifyStablePointerMatchesArtifacts(), artifactBytes(), checksumBytesFor(), provenanceBytesFor(), validTriple()

### Community 127 - "snapshot/route.ts"
Cohesion: 0.33
Nodes (6): dynamic, GET(), runtime, SnapshotSourceEnv, resolveSnapshotArtifact(), StablePointerResolverEnv

### Community 128 - "protocolLive.test.ts"
Cohesion: 0.47
Nodes (5): DEFAULT_DEVNET_RPC_HOST, PROTOCOL_CONFIG_DISCRIMINATOR, buildScannerConfig(), buildVaultConfig(), putPubkey()

### Community 129 - "buildHistory"
Cohesion: 0.47
Nodes (6): buildHistory(), b64(), filesFor(), handler(), inventoryDoc(), pk()

### Community 130 - "buildInventoryChain"
Cohesion: 0.50
Nodes (4): buildInventoryChain(), b64(), serveInventory(), pk()

## Knowledge Gaps
- **29 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@solana/web3.js` connect `@solana/web3.js` to `page.tsx`, `claimsD4.test.ts`, `use-toast.ts`, `d6Observation.test.ts`, `claimsD6Gate.test.ts`, `claimsContract.ts`, `d6Acceptance17x6.test.ts`, `suppression.ts`, `dependencies`, `d6Reconcile.test.ts`, `pdas.ts`, `inventory.ts`, `claimsInstructions.ts`, `accountDecoders.ts`, `package.json`, `claimsSource.ts`, `ownerCommit.ts`, `config.ts`, `txPrepare.test.ts`, `machine.ts`, `d6-stage-owner-inputs.ts`, `claimsTransport.test.ts`, `SnapshotMerkleTree`, `d6Classify.test.ts`, `d6-a-6-10-local-fork-drill.ts`, `sdkVendored.test.ts`, `protocolLive.test.ts`?**
  _High betweenness centrality (0.140) - this node is a cross-community bridge._
- **Are the 13 inferred relationships involving `runD6TickOnce()` (e.g. with `.admitRun()` and `.releaseRun()`) actually correct?**
  _`runD6TickOnce()` has 13 INFERRED edges - model-reasoned connections that need verification._
- **Should `alerts.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06948051948051948 - nodes in this community are weakly interconnected._
- **Why does `dependencies` connect `dependencies` to `package.json`, `ref_bun_test`, `next.config.ts`, `tailwindcss`, `@radix-ui/react-aspect-ratio@^1.1.7`, `clsx`, `input-otp@^1.4.2`, `postcss@^8.5.31`, `@radix-ui/react-collapsible@^1.1.11`, `@radix-ui/react-context-menu@^2.2.15`, `@radix-ui/react-menubar@^1.1.15`, `@radix-ui/react-tabs`, `@radix-ui/react-toast`, `@radix-ui/react-toggle-group@^1.1.10`, `@radix-ui/react-alert-dialog@^1.1.14`, `@radix-ui/react-dropdown-menu@^2.1.15`, `next-themes`, `react-dom`, `@radix-ui/react-checkbox@^1.3.2`, `react-hook-form@^7.60.0`, `@radix-ui/react-separator@^1.1.7`, `@radix-ui/react-select@^2.2.5`, `@radix-ui/react-avatar@^1.1.10`, `@radix-ui/react-scroll-area@^1.2.9`, `@radix-ui/react-slot`, `@solana/wallet-adapter-base`?**
  _High betweenness centrality (0.045) - this node is a cross-community bridge._
- **Should `runD6TickOnce` be split into smaller, more focused modules?**
  _Cohesion score 0.08901515151515152 - nodes in this community are weakly interconnected._
- **Why does `react` connect `graveyard.tsx` to `page.tsx`, `use-toast.ts`, `widgets.tsx`, `watchlist.tsx`, `dependencies`, `package.json`, `protocol.tsx`, `claims.tsx`?**
  _High betweenness centrality (0.035) - this node is a cross-community bridge._
- **Should `d6Runner.test.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09686609686609686 - nodes in this community are weakly interconnected._