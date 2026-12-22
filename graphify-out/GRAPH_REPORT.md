# Graph Report - graveyield-console  (2026-12-22)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 2352 nodes · 5115 edges · 134 communities (100 shown, 34 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 265 edges (avg confidence: 0.92)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `09fa2863`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- fleetContract.ts
- alerts.ts
- runD6TickOnce
- d6Runner.test.ts
- Graveyard
- watchlist.tsx
- widgets.tsx
- snapshotContract.ts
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
- observation.ts
- @solana/web3.js
- protocol.tsx
- d6HealthCoordination.test.ts
- claimsStablePointerResolver.ts
- d6Suppression.test.ts
- dependencies
- snapshotTransport.test.ts
- d6Reconcile.test.ts
- createD6AlertDelivery
- d6-a-6-10-drill.yml
- retention.ts
- pdas.ts
- store.ts
- inventory.ts
- runner.ts
- accountDecoders.ts
- package.json
- Console snapshot contract — schemaVersion 2 (D-01 M1-sourcing extension)
- claimsTransport.ts
- claimsSource.ts
- D6RpcError
- ownerCommit.ts
- stablePointerResolver.test.ts
- generate-fixture.ts
- d6Classify.test.ts
- graphify.yml
- config.ts
- protocolOps.test.ts
- snapshotTransport.ts
- machine.ts
- compilerOptions
- components.json
- depsWith
- watchlist.ts
- claims.tsx
- suppression.ts
- claimsTransport.test.ts
- updates
- createLocalOnlyCoordination
- d6AlertsPg.test.ts
- SnapshotMerkleTree
- devDependencies
- d6-a-6-10-local-fork-drill.ts
- .processBatch
- PoolRegistry
- [Unreleased]
- estimator.ts
- BorshReader
- Console lifecycle integration — technical design (DRAFT for owner review)
- D6AlertDeliveryEngine
- D6Rpc
- createGitHubOwnerCommitSource
- createD6HealthEmitter
- ref_bun_test
- fleet.tsx
- next.config.ts
- d6Retention.test.ts
- d6AlertDelivery.test.ts
- identity.ts
- GraveYield Console — Phase 2 Implementation Report
- Snapshot artifact transport (P4.1 Step 1)
- FakeRpc
- defaultRetentionQueries
- eslint.config.mjs
- scripts
- errors.ts
- next-themes
- health.ts
- tailwindcss
- @radix-ui/react-checkbox@^1.3.2
- @radix-ui/react-select@^2.2.5
- @radix-ui/react-aspect-ratio@^1.1.7
- memoryArchive
- @radix-ui/react-slot
- recharts@^2.15.4
- D6-4 — Alerts, Delivery, Escalation, and Audit Visibility (§18.1 PR 5)
- @solana/wallet-adapter-react
- embla-carousel-react@^8.6.0
- B. Implemented corrections
- .runPass
- 2. Step-by-Step Owner Staging Procedure
- D6 Monitoring — Persistence, Scheduling, Health, Retention (D6-3)
- claimsOnchain.ts
- rpc.ts
- Snapshot stable-pointer resolution — Console-side production contract
- protocolLive.ts
- cmdk@^1.1.1
- GraveYield — Salvage Console
- postgres
- ArchiveDestination
- @radix-ui/react-alert-dialog@^1.1.14
- unqualifiedArchiveDestination
- postcss.config.mjs
- @radix-ui/react-dropdown-menu@^2.1.15
- protocolLive.test.ts
- sdkVendored.test.ts
- ref_node_crypto
- Committed snapshot fixture — provenance
- ack/route.ts
- @radix-ui/react-label@^2.1.7
- @radix-ui/react-separator@^1.1.7
- @radix-ui/react-toggle@^1.1.9
- createD6Store
- @radix-ui/react-avatar@^1.1.10
- @radix-ui/react-scroll-area@^1.2.9
- @radix-ui/react-popover@^1.1.14
- D6EventSpool
- vaul@^1.1.2
- @radix-ui/react-slider
- @radix-ui/react-tooltip@^1.2.7
- Vendored canonical SDK — `@graveyield/sdk`
- @solana/wallet-adapter-base
- D6OwnerCommitSource
- sonner@^2.0.6

## God Nodes (most connected - your core abstractions)
1. `cn()` - 67 edges
2. `PoolSheet()` - 34 edges
3. `runD6TickOnce()` - 34 edges
4. `overrides` - 34 edges
5. `@solana/web3.js` - 33 edges
6. `ToneBadge()` - 25 edges
7. `SnapshotError` - 23 edges
8. `Protocol()` - 22 edges
9. `Claims()` - 21 edges
10. `parseSnapshot()` - 21 edges

## Surprising Connections (you probably didn't know these)
- `C. Deferred findings and owner-gated items (NOT implemented, by instruction)` --references--> `SalvageReceipt`  [INFERRED]
  GraveYield-Console-Implementation-Report.md → src/lib/gy/vendor/graveyield-sdk/accountDecoders.ts
- `Producer/consumer lockstep (cross-repo mechanism)` --references--> `SnapshotError`  [INFERRED]
  docs/snapshot-contract.md → src/lib/gy/snapshotContract.ts
- `WSOL sourcing semantics (the v2 addition, D-01 / GY-M1-ODR-001 §3)` --references--> `SnapshotError`  [INFERRED]
  docs/snapshot-contract.md → src/lib/gy/snapshotContract.ts
- `Client-side double gate` --references--> `hydrateFleetPayload()`  [INFERRED]
  docs/fleet-ingestion.md → src/lib/gy/fleetTransport.ts
- `Required verification before a claim is actionable` --references--> `walletClaimView()`  [INFERRED]
  docs/claims-integration.md → src/lib/gy/claimsContract.ts

## Import Cycles
- None detected.

## Communities (134 total, 34 thin omitted)

### Community 0 - "fleetContract.ts"
Cohesion: 0.07
Nodes (61): Fleet-state ingestion — 2026-10-31 (P4.3), dynamic, GET(), runtime, FLEET_ALERT_SEVERITIES, FLEET_CLOCK_SKEW_TOLERANCE_MS, FLEET_DEFAULT_MAX_AGE_MS, FLEET_EVENT_TYPES (+53 more)

### Community 1 - "alerts.ts"
Cohesion: 0.08
Nodes (45): claimedDetectionAlertKey(), claimEvidenceSignalAlertKey(), d5GatedAlertKey(), D6_ALERT_DELIVERY_DEFAULTS, D6_ALERT_PRIORITIES, D6_DELIVERY_ATTEMPT_KINDS, D6_DELIVERY_STATES, D6_DELIVERY_TERMINAL_STATES (+37 more)

### Community 2 - "runD6TickOnce"
Cohesion: 0.09
Nodes (12): D6HealthEmitter, probeStoreAvailability(), verifyProviderGenesis(), coordinationHealthFromVisibility(), issueSharedProbes(), observationRowsFromProviderResult(), observeReadOnly(), runD6Tick() (+4 more)

### Community 3 - "d6Runner.test.ts"
Cohesion: 0.11
Nodes (19): governingObsIndices(), scaledProviderWindowBudget(), D6RunCompletion, D6RunRegistration, D6WalletWriteInput, b58(), coordinationStub(), deps() (+11 more)

### Community 4 - "Graveyard"
Cohesion: 0.19
Nodes (12): Hygiene + honesty — 2026-10-30 (P4.1 Step 0: audit remediation, owner-approved), CriteriaRow(), Graveyard(), StateBadge(), CriteriaChips(), criteriaOf(), fmtDays(), fmtNum() (+4 more)

### Community 5 - "watchlist.tsx"
Cohesion: 0.16
Nodes (25): KIND_STYLE, Overview(), FactRow(), isUnavailable(), PRIORITY_TONE, shortAddr(), shortDigest(), STATE_META (+17 more)

### Community 6 - "widgets.tsx"
Cohesion: 0.16
Nodes (16): lucide-react, BrandMark(), INSTALL_SUGGESTIONS, NavList(), Shell(), shortAddr(), ThemeToggle(), TopBar() (+8 more)

### Community 7 - "snapshotContract.ts"
Cohesion: 0.09
Nodes (45): Snapshot contract v2 adoption — 2026-11-21 (D-01 M1-sourcing extension, strict v2-only), F. Preservation verification, WSOL_MINT, Contract-sharing mechanism (producer ↔ consumer), RAW_SNAPSHOT, SNAPSHOT, bool(), CANONICAL_WSOL_MINT (+37 more)

### Community 8 - "stablePointerResolver.ts"
Cohesion: 0.08
Nodes (47): SnapshotSourceEnv, CHECKSUM_ASSET_NAME, COMPLETENESS_STAGES, parseAssetDigest(), parsePublicationProvenance(), parseStablePointer(), PROVENANCE_ASSET_NAME, PUBLICATION_PROVENANCE_KEYS (+39 more)

### Community 9 - "claimsD4.test.ts"
Cohesion: 0.19
Nodes (18): CLAIMS_ACTIONABILITY_GATE_NOTE, AMM, artifactText(), BALANCES, chain(), claimableView(), envelope(), hex() (+10 more)

### Community 10 - "with"
Cohesion: 0.05
Nodes (40): concurrency, cancel-in-progress, group, defaults, if, runs-on, steps, run (+32 more)

### Community 11 - "use-toast.ts"
Cohesion: 0.08
Nodes (34): geistMono, geistSans, metadata, RootLayout(), viewport, SolanaProviders(), Toast, ToastAction (+26 more)

### Community 12 - "d6Observation.test.ts"
Cohesion: 0.12
Nodes (20): acct(), AMM, baseEnv(), defaultScript(), encodePoolRegistry(), encodePoolRegistryBase(), fakeFetch(), INDEPENDENCE_OK() (+12 more)

### Community 13 - "graveyard.tsx"
Cohesion: 0.12
Nodes (30): @radix-ui/react-dialog, react, FILTERS, LifecycleStepper(), PoolSheet(), Row(), SheetSectionTitle(), SortKey (+22 more)

### Community 14 - "claimsD6Gate.test.ts"
Cohesion: 0.06
Nodes (51): Security review & hardening — 2026-10-31 (full regression + security pass), dynamic, GET(), runtime, canonicalQueryWallet(), RegistryFacts, WalletClaimInput, walletClaimView() (+43 more)

### Community 15 - "overrides"
Cohesion: 0.05
Nodes (38): brace-expansion, overrides, ajv, @babel/core, baseline-browser-mapping, brace-expansion, browserslist, cross-spawn (+30 more)

### Community 16 - "claimsContract.ts"
Cohesion: 0.12
Nodes (34): CLAIMS_SINK_LEDGER_SCHEMA_VERSION, ClaimsError, DISTRIBUTION_FORMAT_VERSION, expectedClaimAmountLamports(), hex32(), isObj(), parseAndVerifyDistributionFromText(), parseDistributionArtifact() (+26 more)

### Community 17 - "d6Acceptance17x6.test.ts"
Cohesion: 0.07
Nodes (34): AMM, artifactText(), BALANCES, buildChain(), buildInventoryChain(), b64(), serveInventory(), ChainOptions (+26 more)

### Community 18 - "ci.yml"
Cohesion: 0.06
Nodes (35): concurrency, cancel-in-progress, group, env, BUN_VERSION, GY_TEST_DATABASE_URL, POSTGRES_DB, POSTGRES_PASSWORD (+27 more)

### Community 19 - "observation.ts"
Cohesion: 0.10
Nodes (34): D6-3 — PostgreSQL persistence, scheduling/coordination, health monitoring, retention/archival — 2026-12-02 (GY-D6-SPEC-002 v1.16-draft §12/§13/§19, §18.1 "PR 4"; GY-D6-ODR-001 v1.4), D6EventDeliveryQualification, D6_CLASSIFICATION_VALUES, D6Classification, D6ClassificationResult, D6ScopeExclusion, D6ObservationConfig, D6GenesisCheck (+26 more)

### Community 20 - "@solana/web3.js"
Cohesion: 0.11
Nodes (23): @solana/web3.js, ClaimsSourceKind, hexRepeat(), SHAPE_NOT_A_KEY, validRawArtifact(), base64Of(), FEE_PAYER, HOLDER (+15 more)

### Community 21 - "protocol.tsx"
Cohesion: 0.08
Nodes (34): 3. Read strategy: per selected pool, on sheet open (recommended), B.1 — A1 (audit finding 5.1) [HIGH] — pool token orientation, ALL_ERRORS, IndexerHealthSummary, PDAS, Protocol(), SCANNER_ERRORS, SCANNER_IX (+26 more)

### Community 22 - "d6HealthCoordination.test.ts"
Cohesion: 0.09
Nodes (19): D6AdmissionDecision, D6AdmissionRequest, D6CoordinationEnv, D6CoordinationLoadResult, D6CoordinationMode, D6CoordinationUnavailableError, InFlightReservation, loadD6CoordinationConfig() (+11 more)

### Community 23 - "claimsStablePointerResolver.ts"
Cohesion: 0.11
Nodes (29): CLAIMS_ARTIFACT_ASSET_NAME, CLAIMS_CHECKSUM_ASSET_NAME, CLAIMS_MANIFEST_ASSET_NAME, CLAIMS_MANIFEST_SCHEMA, CLAIMS_POINTER_KEYS, CLAIMS_POINTER_SCHEMA, CLAIMS_STABLE_REF_DEFAULT, CLAIMS_VERSIONED_TAG_PATTERN (+21 more)

### Community 24 - "d6Suppression.test.ts"
Cohesion: 0.12
Nodes (19): SALVOR_SUPPRESSION_AMBIGUOUS_NOTE, SALVOR_SUPPRESSION_NOTE, SALVOR_SUPPRESSION_UNDETERMINABLE_NOTE, SALVOR_SUPPRESSION_UNRESOLVED_HISTORY_NOTE, SuppressionDecision, AMM, buildHistory(), b64() (+11 more)

### Community 25 - "dependencies"
Cohesion: 0.07
Nodes (29): dependencies, class-variance-authority@^0.7.1, input-otp@^1.4.2, lucide-react@^0.525.0, postcss@^8.5.31, @radix-ui/react-accordion@^1.2.11, @radix-ui/react-collapsible@^1.1.11, @radix-ui/react-dialog@^1.1.14 (+21 more)

### Community 26 - "snapshotTransport.test.ts"
Cohesion: 0.11
Nodes (22): Validation / rejection behaviour in the console, dynamic, GET(), runtime, bytesToPayload(), unavailable(), DEFAULT_FETCH_TIMEOUT_MS, DEFAULT_MAX_ARTIFACT_BYTES (+14 more)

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
Cohesion: 0.09
Nodes (23): CLAIM_RECORD_SEED, ELIGIBILITY_ANCHOR_SEED, ELIGIBILITY_CERT_SEED, LAUNCH_PRICE_SEED, launchPricePda(), LP_HOLDER_POOL_SEED, POOL_REGISTRY_SEED, PROTOCOL_TREASURY_SEED (+15 more)

### Community 32 - "store.ts"
Cohesion: 0.15
Nodes (9): D6_MIGRATIONS, D6Migration, D6StoreError, D6StoreOptions, D6TransitionCandidate, D6TransitionRefusal, D6WalletWriteResult, planWalletWrite() (+1 more)

### Community 33 - "inventory.ts"
Cohesion: 0.10
Nodes (25): ATTESTATION_KEYS, canonicalJsonBytes(), canonicalize(), D6_WALLET_ROLES, D6InventoryAttestation, D6InventoryDocument, D6InventoryParsed, D6InventoryRejection (+17 more)

### Community 34 - "runner.ts"
Cohesion: 0.10
Nodes (23): D6AlertPipeline, planLatencyBudgetAlert(), planProviderFreshnessAlert(), D6InventoryFact, D6CoordinationConfig, D6HealthSinkConfig, claimEvidenceFromRows(), classificationInsertFromResult() (+15 more)

### Community 35 - "accountDecoders.ts"
Cohesion: 0.16
Nodes (28): 1. Account set and fact ownership, 2. Canonical SDK usage (no console-side derivation), 7.3 Malformed, incorrectly owned, or misidentified accounts, D. Lifecycle technical design (design only — NOT implemented), assertDiscriminator(), decodeClaimRecord(), decodeEligibilityAnchor(), decodeEligibilityCert() (+20 more)

### Community 36 - "package.json"
Cohesion: 0.08
Nodes (23): clsx@^2.1.1, @radix-ui/react-context-menu@^2.2.15, @radix-ui/react-hover-card@^1.1.14, @radix-ui/react-navigation-menu@^1.2.13, @radix-ui/react-progress@^1.1.7, @radix-ui/react-radio-group@^1.3.7, @radix-ui/react-toast@^1.2.14, @radix-ui/react-toggle-group@^1.1.10 (+15 more)

### Community 37 - "Console snapshot contract — schemaVersion 2 (D-01 M1-sourcing extension)"
Cohesion: 0.22
Nodes (8): Console snapshot contract — schemaVersion 2 (D-01 M1-sourcing extension), Counts consistency (drift is a rejection), Producer/consumer lockstep (cross-repo mechanism), Regenerating a v1 artifact (operator path), Rollout / deployment order (no v2 into a v1-only console), The artifact (schemaVersion 2), Version policy — strict v2-only (explicit decision), WSOL sourcing semantics (the v2 addition, D-01 / GY-M1-ODR-001 §3)

### Community 38 - "claimsTransport.ts"
Cohesion: 0.15
Nodes (27): DistributionPublic, PreparedClaimInstruction, WalletClaimRecord, WalletClaimState, ClaimsOnchainRead, ArtifactState, CLAIMS_REASON_CODES, ClaimsOnchain (+19 more)

### Community 39 - "claimsSource.ts"
Cohesion: 0.11
Nodes (25): D6-1 — route wiring correction and actionability gate (2026-12-01), D6-F01 — the stable-pointer source was unreachable through the route, Not delivered by D6-1 (tracked, not forgotten), Release conditions, The actionability gate — `GY_CLAIMS_ACTIONABILITY_GATE`, Verification, DistributionArtifact, publicDistribution() (+17 more)

### Community 40 - "D6RpcError"
Cohesion: 0.36
Nodes (6): D6-2 — read-only claim-observation service, identity binding, and claim-state classification — 2026-12-02 (GY-D6-SPEC-002 v1.16-draft §8/§9/§10/§11, §18.1 "PR 3"; GY-D6-ODR-001 v1.4), assertSlot(), D6RpcError, decodeAccountJson(), httpRpcAdapter(), jsonRpcPost()

### Community 41 - "ownerCommit.ts"
Cohesion: 0.09
Nodes (20): D6-5 remediation — review findings 1–4 (PR #23 review; §7.2, §8.6, §14.1–14.3, §17.6) — 2026-12-02 (feat/d6-5-suppression-watchlist), D6InventoryParseResult, D6ApprovedVersionHistory, D6ApprovingReview, D6CommitInfo, D6CommitVerification, D6DecisionRecordResolution, D6HistoryVersionFailure (+12 more)

### Community 42 - "stablePointerResolver.test.ts"
Cohesion: 0.12
Nodes (20): buildStablePointer(), sha256Hex(), DEFAULT_MAX_JSON_BYTES, artifactBytes(), assetUrl(), bytesResponse(), checksumBytesFor(), deps() (+12 more)

### Community 43 - "generate-fixture.ts"
Cohesion: 0.10
Nodes (12): a, b, digest, enrichments, indexerCheckout, NOW_MS, outPath, snap (+4 more)

### Community 44 - "d6Classify.test.ts"
Cohesion: 0.10
Nodes (19): authoritativeCapable(), composeClassification(), D6RecordValidation, AMM, APPROVED, compose(), independenceRecordFixture(), LP_MINT (+11 more)

### Community 45 - "graphify.yml"
Cohesion: 0.09
Nodes (21): permissions, runs-on, steps, concurrency, cancel-in-progress, group, jobs, build-graph (+13 more)

### Community 46 - "config.ts"
Cohesion: 0.15
Nodes (18): classify(), D6_CLUSTERS, D6_GENESIS_HASH_TABLE, D6_HEAD_LAG_TOLERANCE_SLOTS, D6ConfigError, D6ConfigErrorKind, D6ConfigLoadResult, fail() (+10 more)

### Community 47 - "protocolOps.test.ts"
Cohesion: 0.20
Nodes (10): Protocol operations & transaction UX — 2026-10-31 (P4.5), VaultConfigLive, isRegisteredPubkey(), OracleParity, oracleParity(), reg(), specCheck(), specCheckTone() (+2 more)

### Community 48 - "snapshotTransport.ts"
Cohesion: 0.18
Nodes (19): Eligibility visualization honesty — 2026-10-31 (P4.2: audit D5/D6), asCachedDisplay(), effectiveTransportState(), hydrateTransportPayload(), isObj(), optFinite(), optStr(), resolveDisplayPayload() (+11 more)

### Community 49 - "machine.ts"
Cohesion: 0.18
Nodes (18): ALL_EVENTS, Edge, PATHS, run(), commit(), failureNote(), initialTxState(), isTerminalTxState() (+10 more)

### Community 50 - "compilerOptions"
Cohesion: 0.10
Nodes (19): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+11 more)

### Community 51 - "components.json"
Cohesion: 0.11
Nodes (17): aliases, components, hooks, lib, ui, utils, iconLibrary, rsc (+9 more)

### Community 53 - "watchlist.ts"
Cohesion: 0.09
Nodes (24): D6WatchlistAlert, D6WatchlistClaimEvidence, D6WatchlistDeliveryVisibility, D6WatchlistEntry, D6WatchlistInventoryVersion, D6WatchlistReader, D6WatchlistReaderOptions, D6WatchlistReconciliationEvidence (+16 more)

### Community 54 - "claims.tsx"
Cohesion: 0.14
Nodes (21): Claims(), ClaimsBanner(), epochLabel(), FactRow(), rootsMatch(), STATE_META, TxStatusRow(), WalletClaimCard() (+13 more)

### Community 55 - "suppression.ts"
Cohesion: 0.12
Nodes (23): D6_COMPLETENESS_ATTESTATION_TEXT, INVENTORY_SCHEMA_ID, D6_INVENTORY_DEFAULT_DECISION_RECORD_REPO, D6_INVENTORY_DEFAULT_FRESHNESS_DAYS, D6_INVENTORY_DEFAULT_PATH, D6_INVENTORY_DEFAULT_REPO, D6_INVENTORY_DEFAULT_STALE_POLICY, isSuppressionGovernanceConfigured() (+15 more)

### Community 56 - "claimsTransport.test.ts"
Cohesion: 0.15
Nodes (17): D4 — claims artifact verification, stable pointer, and on-chain binding (2026-11-27), Environment, Production source enforcement (D4 review), Required verification before a claim is actionable, Stale/cached data is informational-only, DEFAULT_CLAIMS_MAX_AGE_MS, asCachedClaimsDisplay(), claimsStaleReason() (+9 more)

### Community 57 - "updates"
Cohesion: 0.12
Nodes (15): npm-security, applies-to, patterns, day, interval, time, timezone, updates (+7 more)

### Community 59 - "d6AlertsPg.test.ts"
Cohesion: 0.14
Nodes (4): deliveryConfigurationAlertKey(), absenceRpc(), b58(), wallet()

### Community 60 - "SnapshotMerkleTree"
Cohesion: 0.21
Nodes (7): entryProofVerifies(), compareBytes(), computeLeaf(), hashPair(), HolderEntry, SnapshotMerkleTree, verifyMerkleProof()

### Community 61 - "devDependencies"
Cohesion: 0.13
Nodes (15): devDependencies, bun-types@^1.3.4, eslint@^9, @tailwindcss/postcss@^4, tw-animate-css@^1.3.5, @types/react@^19, @types/react-dom@^19, typescript@^5 (+7 more)

### Community 62 - "d6-a-6-10-local-fork-drill.ts"
Cohesion: 0.29
Nodes (11): canonicalDigest(), deterministicPubkey(), DrillManifest, encodeClaimRecord(), encodePoolRegistry(), main(), prepareAccounts(), runDrill() (+3 more)

### Community 63 - ".processBatch"
Cohesion: 0.36
Nodes (8): 10. Retention archive-recovery corrections (third review round, PR #21, 2026-12-02), buildArchiveBatch(), createD6RetentionExecutor(), batchAlreadyArchivedAndVerified(), hasUnresolvedPublishIntent(), logAction(), persistedArchiveRef(), redactArchiveRow()

### Community 64 - "PoolRegistry"
Cohesion: 0.17
Nodes (21): LP Claims integration — 2026-10-31 (P4.4), Claims flow (operator), Data planes, Env configuration, LP Claims integration (P4.4) — runbook and contract, Privacy, State vocabulary (normative), What the console still refuses to do (+13 more)

### Community 65 - "[Unreleased]"
Cohesion: 0.10
Nodes (20): Build + reliability — 2026-10-25 (Phase 1: type gate enforced, first CI, template cleanup), Changelog, D6-1 — claims route wiring correction behind the actionability gate — 2026-12-01 (GY-D6-SPEC-002 v1.15 §14.5, GY-D6-ODR-001 v1.3), D6-3 corrections round — PR #21 review findings — 2026-12-02 (same branch, same PR; reviewed head `4a727c8` preserved), D6-3 final correction round 2 — PR #21 review findings 3 — 2026-12-02 (same branch, same PR; prior heads untouched), D6-3 final corrections round — PR #21 review findings 2 — 2026-12-02 (same branch, same PR; head `19bbdf2` untouched), D6-3 retention archive-recovery corrections — third review round — 2026-12-02 (same branch, same PR; prior heads untouched), D6-4 — alerts, delivery, escalation, and audit visibility — 2026-12-02 (feat/d6-4-alerts-delivery-escalation; §18.1 PR 5) (+12 more)

### Community 66 - "estimator.ts"
Cohesion: 0.21
Nodes (11): estimateSalvageEconomics(), EstimatorConfigInputs, EstimatorCostInputs, EstimatorPoolInputs, reject(), CONFIG, COSTS_BASE_FEE, COSTS_ZERO (+3 more)

### Community 68 - "Console lifecycle integration — technical design (DRAFT for owner review)"
Cohesion: 0.13
Nodes (21): 10. What this design deliberately does NOT do, 11. Test plan (defined now, executed at implementation time), 12. Implementation surface estimate (for the O4 decision), 4. RPC commitment, endpoint, and transport, 5.1 Explicit account-read model (no nullable reads), 5.2 Lifecycle states, 5.4 Epoch progress (separate from the lifecycle state), 5.5 Canonical-state mapping notes (checked against the protocol docs) (+13 more)

### Community 70 - "D6Rpc"
Cohesion: 0.10
Nodes (10): 1. What D6-2 is, 2. Read-only guarantees (§16.1), 3. Missing owner inputs (fail closed), 4. Documented deviations (reported, not silent), 5. What D6-2 does NOT do, D6 Monitoring — Observation Service (D6-2), D6CoordinationPoint, D6Rpc (+2 more)

### Community 71 - "createGitHubOwnerCommitSource"
Cohesion: 0.28
Nodes (6): createGitHubOwnerCommitSource(), getCommitDetail(), getJsonAllPages(), getJsonWithRes(), nextPageUrl(), VerificationUnavailableError

### Community 72 - "createD6HealthEmitter"
Cohesion: 0.13
Nodes (4): createD6HealthEmitter(), payloadFor(), postJson(), unqualifiedSpool()

### Community 73 - "ref_bun_test"
Cohesion: 0.19
Nodes (9): D6ClassificationInsert, D6ObservationInsert, D6WalletPreState, detectionLatencySeconds(), b58(), walletFromSeed(), createPerFileTestDb(), expectRejection() (+1 more)

### Community 74 - "fleet.tsx"
Cohesion: 0.33
Nodes (13): GraveYieldConsole(), AlertRow(), EventRow(), Fleet(), FleetBanner(), fmtClockMs(), SEVERITY_TONE, TransportBanner() (+5 more)

### Community 75 - "next.config.ts"
Cohesion: 0.18
Nodes (9): CSP, nextConfig, root, securityHeaders, next@^16.4.6, next, HeaderRow, HeaderTable (+1 more)

### Community 76 - "d6Retention.test.ts"
Cohesion: 0.18
Nodes (4): ArchiveBatch, ArchiveWriteResult, D6_RETENTION_DEFAULTS, D6RetentionEntity

### Community 77 - "d6AlertDelivery.test.ts"
Cohesion: 0.17
Nodes (8): D6_CRITICAL_ACK_TIMEOUT_MS, D6AlertRecord, D6AlertTransitionRequest, D6DeliveryState, D6DeliveryStateHistoryEntry, D6IndependenceRecord, insertOne(), nowAt()

### Community 78 - "identity.ts"
Cohesion: 0.18
Nodes (12): D4. Delivery pipeline (mechanisms 1–3 and 5) — at-least-once, validateEventDeliveryIndependence(), bindIdentityToScope(), D6GenesisStatus, D6InventoryScope, D6ProviderQualification, D6ScopeBindingResult, D6UpstreamDisclosure (+4 more)

### Community 79 - "GraveYield Console — Phase 2 Implementation Report"
Cohesion: 0.29
Nodes (6): A. Baseline verification, C. Deferred findings and owner-gated items (NOT implemented, by instruction), E. Test and build results (exact commands, actual results), G. Remaining risks, GraveYield Console — Phase 2 Implementation Report, H. Final assessment

### Community 80 - "Snapshot artifact transport (P4.1 Step 1)"
Cohesion: 0.22
Nodes (9): Defense in depth, Explicitly out of scope (Step 1), Operator runbook, Refresh semantics, Snapshot artifact transport (P4.1 Step 1), Sources, The four artifact states, The question this answers (+1 more)

### Community 83 - "eslint.config.mjs"
Cohesion: 0.25
Nodes (5): __dirname, eslintConfig, __filename, eslint-config-next@^16.1.1, eslint-config-next

### Community 84 - "scripts"
Cohesion: 0.29
Nodes (7): scripts, build, dev, lint, start, test, typecheck

### Community 85 - "errors.ts"
Cohesion: 0.38
Nodes (6): assertNotGraveYieldError(), DecodedGraveYieldError, decodeGraveYieldError(), decodeGraveYieldErrorCode(), ERROR_TABLE, ErrorMeta

### Community 87 - "health.ts"
Cohesion: 0.12
Nodes (15): D6CoordinationHealth, D6DatabaseHealth, D6HealthDeliveryAttemptResult, D6HealthDeliveryState, D6HealthDeps, D6HealthEvent, D6HealthEventKind, D6HealthPriority (+7 more)

### Community 88 - "tailwindcss"
Cohesion: 0.33
Nodes (5): tailwindcss-animate@^1.0.7, tailwindcss@^4, tailwindcss, tailwindcss-animate, config

### Community 95 - "D6-4 — Alerts, Delivery, Escalation, and Audit Visibility (§18.1 PR 5)"
Cohesion: 0.14
Nodes (13): Console suppression + watchlist UI (D6-5, §18.1 PR 6), D1. What D6-4 adds (§18.1 PR 5 scope), D2. §12.5 alert generation, priorities, dedup, D3. §12.8 event-delivery state machine (§17.18), D5. Machine vs. human acknowledgment, D6-4 — Alerts, Delivery, Escalation, and Audit Visibility (§18.1 PR 5), D6. Missing owner inputs and unqualified capabilities (fail closed, named), D7. Tests (+5 more)

### Community 98 - "B. Implemented corrections"
Cohesion: 0.17
Nodes (12): B.2 — A2 (audit finding 5.11) [LOW] — estimator input orientation, B.3 — A3 (audit finding 5.10) [LOW] — criteriaOf hardening, B.4 — A4 (audit finding 5.9) [LOW] — vault instruction reference, B.5 — A5 (audit finding 5.13) [LOW] — score presentation, B.6 — A6 (audit finding 5.7) [LOW] — global footer, B.7 — B1 (audit finding 5.4) [MEDIUM] — unified RPC configuration, B.8 — B2 (audit finding 5.5) [MEDIUM] — genesis-hash cluster verification, B.9 Modification summary (+4 more)

### Community 99 - ".runPass"
Cohesion: 0.33
Nodes (3): D6RetentionExecutorDeps, deterministicBatchId(), planRetentionCycle()

### Community 100 - "2. Step-by-Step Owner Staging Procedure"
Cohesion: 0.25
Nodes (7): 1. Preserved Governance Invariants, 2. Step-by-Step Owner Staging Procedure, D6 Owner Activation Input Staging Runbook (Track 2 / B2), Step A — Emit Non-Authoritative Staging Templates Locally, Step B — Populate Owner-Supplied Values & Compute Canonical SHA-256 Digest, Step C — Validate Complete Staged Pair (Fail-Closed), Step D — Owner-Verified Commit of `config/d6/salvor-inventory.v1.json`

### Community 101 - "D6 Monitoring — Persistence, Scheduling, Health, Retention (D6-3)"
Cohesion: 0.18
Nodes (10): 1. What D6-3 adds (§18.1 PR 4 scope), 2. Concurrency guarantees and their honest limits, 3. Health monitoring (D6-4 boundary respected), 4. Retention and archival, 5. Missing owner inputs (fail closed, named — never invented), 6. Tests, 7. Corrections round (PR #21 review findings, 2026-12-02), 8. Final corrections round (PR #21 review findings 2, 2026-12-02) (+2 more)

### Community 102 - "claimsOnchain.ts"
Cohesion: 0.33
Nodes (9): fetchClaimsEpoch(), hex(), readClaimsOnchain(), toStr(), tsMs(), fetchPoolRegistry(), fetchSalvageReceipt(), lpHolderPoolVaultPda() (+1 more)

### Community 103 - "rpc.ts"
Cohesion: 0.18
Nodes (10): D6Cluster, D6AccountView, D6BatchResponse, D6RpcFailureKind, D6SingleResponse, HttpRpcAdapterOptions, JsonRpcResponse, RpcAccountJson (+2 more)

### Community 104 - "Snapshot stable-pointer resolution — Console-side production contract"
Cohesion: 0.22
Nodes (8): 1. Why a two-step resolver, 2. The resolution chain (fail-closed at every step), 3. Failure taxonomy (the envelope names WHERE it failed), 4. Configuration (server-side only), 5. Honesty and security properties, 6. Terminology — two distinct protections, never conflated, 7. Testing, Snapshot stable-pointer resolution — Console-side production contract

### Community 105 - "protocolLive.ts"
Cohesion: 0.24
Nodes (10): asNonNegativeInt(), b64ToBytes(), DEFAULT_DEVNET_RPC_HOST, EpochInfoValue, fetchEpochTelemetry(), getAccountInfo(), ProgramPulse, PulseResult (+2 more)

### Community 107 - "GraveYield — Salvage Console"
Cohesion: 0.10
Nodes (15): Client-side double gate, Console configuration, Explicit out of scope, Fleet ingestion — the Salvor Fleet view's data contract (P4.3), Operator runbook, The state machine, What the fleet actually writes, What the view does and does not show (+7 more)

### Community 114 - "protocolLive.test.ts"
Cohesion: 0.29
Nodes (10): base58Encode(), decodeScannerConfigLive(), decodeVaultConfigLive(), PROTOCOL_CONFIG_DISCRIMINATOR, readPubkey(), readU16(), readU64(), buildScannerConfig() (+2 more)

### Community 115 - "sdkVendored.test.ts"
Cohesion: 0.11
Nodes (18): Canonical SDK vendoring, preparedInstruction(), deriveObservationPdas(), installChainAccounts(), installChainAccounts(), BYTE_PINS, VENDOR, writer() (+10 more)

### Community 116 - "ref_node_crypto"
Cohesion: 0.36
Nodes (7): isBase58_32Bytes(), BASE58_DECODE, decodeBase58To32Bytes(), sha256(), walletAdvisoryLockKey(), b58(), walletFromSeed()

### Community 117 - "Committed snapshot fixture — provenance"
Cohesion: 0.33
Nodes (5): Committed snapshot fixture — provenance, Current fixture digest, Pinned producer version, Regeneration procedure, What is real, what is synthetic

### Community 118 - "ack/route.ts"
Cohesion: 0.28
Nodes (6): AckBody, dynamic, POST(), runtime, createD6AlertStore(), timingSafeTokenMatch()

### Community 122 - "createD6Store"
Cohesion: 0.32
Nodes (5): dynamic, GET(), runtime, createD6Store(), createD6WatchlistReader()

### Community 126 - "D6EventSpool"
Cohesion: 0.29
Nodes (3): D6AlertDeliveryDeps, D6EventSpool, D6IndependenceResolver

### Community 130 - "Vendored canonical SDK — `@graveyield/sdk`"
Cohesion: 0.29
Nodes (6): Canonical source, Compatibility note, Import-shim files (`borsh.js`, `discriminators.js`, `pdas.js`, `web3compat.js`), Runtime boundary, Transcribed file (golden-vector pinned, not byte-identical), Vendored canonical SDK — `@graveyield/sdk`

## Knowledge Gaps
- **34 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@solana/web3.js` connect `@solana/web3.js` to `claimsD4.test.ts`, `use-toast.ts`, `d6Observation.test.ts`, `claimsD6Gate.test.ts`, `claimsContract.ts`, `d6Acceptance17x6.test.ts`, `d6Suppression.test.ts`, `dependencies`, `d6Reconcile.test.ts`, `pdas.ts`, `inventory.ts`, `accountDecoders.ts`, `package.json`, `ownerCommit.ts`, `d6Classify.test.ts`, `config.ts`, `claims.tsx`, `suppression.ts`, `claimsTransport.test.ts`, `SnapshotMerkleTree`, `d6-a-6-10-local-fork-drill.ts`, `identity.ts`, `claimsOnchain.ts`, `protocolLive.test.ts`, `sdkVendored.test.ts`?**
  _High betweenness centrality (0.132) - this node is a cross-community bridge._
- **Are the 13 inferred relationships involving `runD6TickOnce()` (e.g. with `.admitRun()` and `.releaseRun()`) actually correct?**
  _`runD6TickOnce()` has 13 INFERRED edges - model-reasoned connections that need verification._
- **Should `fleetContract.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06961770623742455 - nodes in this community are weakly interconnected._
- **Why does `react` connect `graveyard.tsx` to `watchlist.tsx`, `widgets.tsx`, `use-toast.ts`, `protocol.tsx`, `dependencies`, `package.json`, `claims.tsx`, `fleet.tsx`?**
  _High betweenness centrality (0.058) - this node is a cross-community bridge._
- **Should `alerts.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07686274509803921 - nodes in this community are weakly interconnected._
- **Why does `postgres` connect `postgres` to `alerts.ts`, `retention.ts`, `store.ts`, `package.json`, `watchlist.ts`, `ref_bun_test`?**
  _High betweenness centrality (0.031) - this node is a cross-community bridge._
- **Should `runD6TickOnce` be split into smaller, more focused modules?**
  _Cohesion score 0.09247311827956989 - nodes in this community are weakly interconnected._