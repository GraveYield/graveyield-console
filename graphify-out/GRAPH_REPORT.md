# Graph Report - graveyield-console  (2026-12-25)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 2399 nodes · 5283 edges · 121 communities (94 shown, 27 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 276 edges (avg confidence: 0.92)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `a685dc73`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- fleetContract.ts
- alerts.ts
- runner.ts
- d6Runner.test.ts
- coordination.ts
- widgets.tsx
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
- claimsContract.test.ts
- shell.tsx
- watchlist.tsx
- protocolOps.test.ts
- claimsStablePointerResolver.ts
- d6Suppression.test.ts
- package.json
- snapshotTransport.test.ts
- d6Reconcile.test.ts
- createD6AlertDelivery
- d6-a-6-10-drill.yml
- d6Retention.test.ts
- pdas.ts
- createD6Store
- inventory.ts
- Vendored canonical SDK — `@graveyield/sdk`
- accountDecoders.ts
- dependencies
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
- ref_bun_test
- SnapshotMerkleTree
- devDependencies
- D6-4 — Alerts, Delivery, Escalation, and Audit Visibility (§18.1 PR 5)
- .processBatch
- ClaimRecord
- [Unreleased]
- d6Classify.test.ts
- BorshReader
- PoolRegistry
- D6AlertDeliveryEngine
- D6Rpc
- createGitHubOwnerCommitSource
- health.ts
- claims/route.ts
- @solana/web3.js
- next.config.ts
- errors.ts
- d6AlertDelivery.test.ts
- protocol.tsx
- planWalletAlerts
- d6-a-6-10-local-fork-drill.ts
- estimator.ts
- GraveYield Console — Phase 2 Implementation Report
- eslint.config.mjs
- scripts
- claims.tsx
- embla-carousel-react@^8.6.0
- D6AlertStore
- tailwindcss
- Snapshot artifact transport (P4.1 Step 1)
- @radix-ui/react-hover-card@^1.1.14
- @radix-ui/react-aspect-ratio@^1.1.7
- BorshWriter
- D6-1 — route wiring correction and actionability gate (2026-12-01)
- clsx
- input-otp@^1.4.2
- protocolLive.ts
- postcss@^8.5.31
- @radix-ui/react-collapsible@^1.1.11
- @radix-ui/react-context-menu@^2.2.15
- @radix-ui/react-slider
- D6 Monitoring — Persistence, Scheduling, Health, Retention (D6-3)
- sdkVendored.test.ts
- sonner@^2.0.6
- @radix-ui/react-toast
- d6/reconcile.ts
- @radix-ui/react-toggle-group@^1.1.10
- resolveSnapshotViaStablePointer
- @radix-ui/react-alert-dialog@^1.1.14
- postcss.config.mjs
- @radix-ui/react-dropdown-menu@^2.1.15
- react-dom
- react-hook-form@^7.60.0
- ref_node_crypto
- @radix-ui/react-separator@^1.1.7
- @radix-ui/react-select@^2.2.5
- @radix-ui/react-avatar@^1.1.10
- @radix-ui/react-scroll-area@^1.2.9
- @radix-ui/react-slot
- protocolLive.test.ts
- absenceRpc

## God Nodes (most connected - your core abstractions)
1. `cn()` - 71 edges
2. `PoolSheet()` - 36 edges
3. `runD6TickOnce()` - 34 edges
4. `overrides` - 34 edges
5. `@solana/web3.js` - 34 edges
6. `Protocol()` - 26 edges
7. `ToneBadge()` - 25 edges
8. `Claims()` - 25 edges
9. `SnapshotError` - 23 edges
10. `react` - 23 edges

## Surprising Connections (you probably didn't know these)
- `Claims flow (operator)` --references--> `PoolRegistry`  [INFERRED]
  docs/claims-integration.md → src/lib/gy/vendor/graveyield-sdk/accountDecoders.ts
- `3. Read strategy: per selected pool, on sheet open (recommended)` --references--> `Pool`  [INFERRED]
  docs/lifecycle-integration-design.md → src/lib/gy/types.ts
- `C. Deferred findings and owner-gated items (NOT implemented, by instruction)` --references--> `SalvageReceipt`  [INFERRED]
  GraveYield-Console-Implementation-Report.md → src/lib/gy/vendor/graveyield-sdk/accountDecoders.ts
- `Producer/consumer lockstep (cross-repo mechanism)` --references--> `SnapshotError`  [INFERRED]
  docs/snapshot-contract.md → src/lib/gy/snapshotContract.ts
- `WSOL sourcing semantics (the v2 addition, D-01 / GY-M1-ODR-001 §3)` --references--> `SnapshotError`  [INFERRED]
  docs/snapshot-contract.md → src/lib/gy/snapshotContract.ts

## Import Cycles
- None detected.

## Communities (121 total, 27 thin omitted)

### Community 0 - "fleetContract.ts"
Cohesion: 0.07
Nodes (62): Fleet-state ingestion — 2026-10-31 (P4.3), dynamic, GET(), runtime, FLEET_ALERT_SEVERITIES, FLEET_CLOCK_SKEW_TOLERANCE_MS, FLEET_DEFAULT_MAX_AGE_MS, FLEET_EVENT_TYPES (+54 more)

### Community 1 - "alerts.ts"
Cohesion: 0.08
Nodes (40): d5GatedAlertKey(), D6_ALERT_DELIVERY_DEFAULTS, D6_ALERT_PRIORITIES, D6_DELIVERY_ATTEMPT_KINDS, D6_DELIVERY_STATES, D6_DELIVERY_TERMINAL_STATES, D6_DELIVERY_VISIBILITY_ALERT_SCOPE, D6_DISAGREEMENT_CRITICAL_RUNS (+32 more)

### Community 2 - "runner.ts"
Cohesion: 0.05
Nodes (39): D6AlertDeliveryDeps, D6AlertPipeline, planLatencyBudgetAlert(), D6ObservationConfig, D6CoordinationConfig, loadD6CoordinationConfig(), D6HealthEmitter, D6HealthSinkConfig (+31 more)

### Community 3 - "d6Runner.test.ts"
Cohesion: 0.12
Nodes (15): governingObsIndices(), scaledProviderWindowBudget(), b58(), coordinationStub(), deps(), GRAVEVAULT, healthStub(), inventoryProvider() (+7 more)

### Community 4 - "coordination.ts"
Cohesion: 0.08
Nodes (15): createLocalOnlyCoordination(), nextId(), D6AdmissionDecision, D6AdmissionRequest, D6CoordinationEnv, D6CoordinationLoadResult, D6CoordinationMode, D6CoordinationUnavailableError (+7 more)

### Community 5 - "widgets.tsx"
Cohesion: 0.19
Nodes (20): IconProps, InvariantCoreIcon(), LifecycleArcIcon(), MerkleProofIcon(), ProtocolPulseIcon(), SalvageExtractIcon(), SalvorRadarIcon(), SplitLedgerIcon() (+12 more)

### Community 6 - "page.tsx"
Cohesion: 0.10
Nodes (26): Hygiene + honesty — 2026-10-30 (P4.1 Step 0: audit remediation, owner-approved), IndexerHealthSummary, NAV, ViewId, CHARTER_INVARIANTS, CLUSTER, CONFIG, EVENT_GENERATOR (+18 more)

### Community 7 - "store.ts"
Cohesion: 0.09
Nodes (20): D6_MIGRATIONS, D6Migration, D6ClassificationInsert, D6ObservationInsert, D6RunCompletion, D6RunRegistration, D6StoreError, D6StoreOptions (+12 more)

### Community 8 - "stablePointerResolver.ts"
Cohesion: 0.10
Nodes (40): SnapshotSourceEnv, buildStablePointer(), CHECKSUM_ASSET_NAME, COMPLETENESS_STAGES, parseAssetDigest(), parsePublicationProvenance(), parseStablePointer(), PROVENANCE_ASSET_NAME (+32 more)

### Community 9 - "claimsD4.test.ts"
Cohesion: 0.18
Nodes (20): parseAndVerifyDistributionFromText(), WalletClaimView, CLAIMS_ACTIONABILITY_GATE_NOTE, AMM, artifactText(), BALANCES, chain(), claimableView() (+12 more)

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
Cohesion: 0.10
Nodes (42): B.3 — A3 (audit finding 5.10) [LOW] — criteriaOf hardening, F. Preservation verification, lucide-react, @radix-ui/react-dialog, CriteriaRow(), FILTERS, Graveyard(), LifecycleStepper() (+34 more)

### Community 14 - "claimsD6Gate.test.ts"
Cohesion: 0.09
Nodes (35): AMM, artifactText(), assertIntermediateDeploymentState(), BALANCES, buildChain(), callRoute(), ChainOptions, claimableView() (+27 more)

### Community 15 - "overrides"
Cohesion: 0.05
Nodes (38): brace-expansion, overrides, ajv, @babel/core, baseline-browser-mapping, brace-expansion, browserslist, cross-spawn (+30 more)

### Community 16 - "claimsContract.ts"
Cohesion: 0.20
Nodes (21): CLAIMS_SINK_LEDGER_SCHEMA_VERSION, ClaimsError, DistributionEntry, expectedClaimAmountLamports(), hex32(), isObj(), parseDistributionArtifact(), parseDistributionJsonExact() (+13 more)

### Community 17 - "d6Acceptance17x6.test.ts"
Cohesion: 0.06
Nodes (38): RegistryFacts, ChainAccountsOptions, AMM, artifactText(), BALANCES, buildChain(), buildInventoryChain(), b64() (+30 more)

### Community 18 - "ci.yml"
Cohesion: 0.06
Nodes (35): concurrency, cancel-in-progress, group, env, BUN_VERSION, GY_TEST_DATABASE_URL, POSTGRES_DB, POSTGRES_PASSWORD (+27 more)

### Community 19 - "claimsContract.test.ts"
Cohesion: 0.17
Nodes (15): DISTRIBUTION_FORMAT_VERSION, verifyDistributionIntegrity(), AMM, artifactJson(), BALANCES, hex(), MINT, OWNERS (+7 more)

### Community 20 - "shell.tsx"
Cohesion: 0.15
Nodes (20): @solana/wallet-adapter-base, @solana/wallet-adapter-react, useWalletConnectGuard(), BrandMark(), NavList(), Shell(), shortAddr(), ThemeToggle() (+12 more)

### Community 21 - "watchlist.tsx"
Cohesion: 0.16
Nodes (30): GraveYieldConsole(), AlertRow(), EventRow(), Fleet(), FleetBanner(), fmtClockMs(), SEVERITY_TONE, TransportBanner() (+22 more)

### Community 22 - "protocolOps.test.ts"
Cohesion: 0.19
Nodes (11): Protocol operations & transaction UX — 2026-10-31 (P4.5), ScannerConfigLive, VaultConfigLive, isRegisteredPubkey(), OracleParity, oracleParity(), reg(), specCheck() (+3 more)

### Community 23 - "claimsStablePointerResolver.ts"
Cohesion: 0.11
Nodes (29): CLAIMS_ARTIFACT_ASSET_NAME, CLAIMS_CHECKSUM_ASSET_NAME, CLAIMS_MANIFEST_ASSET_NAME, CLAIMS_MANIFEST_SCHEMA, CLAIMS_POINTER_KEYS, CLAIMS_POINTER_SCHEMA, CLAIMS_STABLE_REF_DEFAULT, CLAIMS_VERSIONED_TAG_PATTERN (+21 more)

### Community 24 - "d6Suppression.test.ts"
Cohesion: 0.12
Nodes (19): SALVOR_SUPPRESSION_AMBIGUOUS_NOTE, SALVOR_SUPPRESSION_NOTE, SALVOR_SUPPRESSION_UNDETERMINABLE_NOTE, SALVOR_SUPPRESSION_UNRESOLVED_HISTORY_NOTE, SuppressionDecision, AMM, buildHistory(), b64() (+11 more)

### Community 25 - "package.json"
Cohesion: 0.08
Nodes (23): class-variance-authority@^0.7.1, cmdk@^1.1.1, @radix-ui/react-accordion@^1.2.11, @radix-ui/react-navigation-menu@^1.2.13, @radix-ui/react-tabs@^1.1.12, @radix-ui/react-tooltip@^1.2.7, recharts@^2.15.4, sharp@^0.35.5 (+15 more)

### Community 26 - "snapshotTransport.test.ts"
Cohesion: 0.11
Nodes (22): Validation / rejection behaviour in the console, dynamic, GET(), runtime, bytesToPayload(), unavailable(), DEFAULT_FETCH_TIMEOUT_MS, DEFAULT_MAX_ARTIFACT_BYTES (+14 more)

### Community 27 - "d6Reconcile.test.ts"
Cohesion: 0.14
Nodes (15): D6ReconciliationRegistryContext, AMM, artifactText(), BALANCES, hex(), input(), MINT, OWNER_KEYS (+7 more)

### Community 28 - "createD6AlertDelivery"
Cohesion: 0.18
Nodes (13): createD6AlertDelivery(), alertToHealthEvent(), attemptOnChannel(), maybeWriteRecoverySummaryFn(), postJson(), processNewAlertsFn(), qualification(), raiseDeliveryFailureAlert() (+5 more)

### Community 29 - "d6-a-6-10-drill.yml"
Cohesion: 0.05
Nodes (39): concurrency, cancel-in-progress, group, env, name, runs-on, services, steps (+31 more)

### Community 30 - "d6Retention.test.ts"
Cohesion: 0.07
Nodes (23): 10. Retention archive-recovery corrections (third review round, PR #21, 2026-12-02), ArchiveBatch, ArchiveDestination, ArchiveManifest, ArchiveManifestLine, ArchiveWriteResult, buildArchiveBatch(), D6_RETENTION_DEFAULTS (+15 more)

### Community 31 - "pdas.ts"
Cohesion: 0.08
Nodes (26): CLAIM_RECORD_SEED, ELIGIBILITY_ANCHOR_SEED, ELIGIBILITY_CERT_SEED, LAUNCH_PRICE_SEED, launchPricePda(), LP_HOLDER_POOL_SEED, PENDING_CONFIG_UPDATE_SEED, POOL_REGISTRY_SEED (+18 more)

### Community 32 - "createD6Store"
Cohesion: 0.15
Nodes (12): AckBody, dynamic, POST(), runtime, dynamic, GET(), runtime, createD6AlertStore() (+4 more)

### Community 33 - "inventory.ts"
Cohesion: 0.09
Nodes (26): ATTESTATION_KEYS, D6_WALLET_ROLES, D6InventoryAttestation, D6InventoryDocument, D6InventoryParsed, D6InventoryRejection, D6InventoryRejectionCode, D6InventoryScope (+18 more)

### Community 34 - "Vendored canonical SDK — `@graveyield/sdk`"
Cohesion: 0.29
Nodes (6): Canonical source, Compatibility note, Import-shim files (`borsh.js`, `discriminators.js`, `pdas.js`, `raydiumV4Constants.js`, `web3compat.js`), Runtime boundary, Transcribed file (golden-vector pinned, not byte-identical), Vendored canonical SDK — `@graveyield/sdk`

### Community 35 - "accountDecoders.ts"
Cohesion: 0.17
Nodes (24): 2. Canonical SDK usage (no console-side derivation), assertDiscriminator(), decodeClaimRecord(), decodeEligibilityAnchor(), decodeEligibilityCert(), decodeLaunchPrice(), decodePoolRegistry(), decodeSalvageReceipt() (+16 more)

### Community 36 - "dependencies"
Cohesion: 0.07
Nodes (29): dependencies, lucide-react@^0.525.0, next-themes@^0.4.6, @radix-ui/react-checkbox@^1.3.2, @radix-ui/react-dialog@^1.1.14, @radix-ui/react-label@^2.1.7, @radix-ui/react-menubar@^1.1.15, @radix-ui/react-popover@^1.1.14 (+21 more)

### Community 37 - "Console snapshot contract — schemaVersion 2 (D-01 M1-sourcing extension)"
Cohesion: 0.22
Nodes (8): Console snapshot contract — schemaVersion 2 (D-01 M1-sourcing extension), Counts consistency (drift is a rejection), Producer/consumer lockstep (cross-repo mechanism), Regenerating a v1 artifact (operator path), Rollout / deployment order (no v2 into a v1-only console), The artifact (schemaVersion 2), Version policy — strict v2-only (explicit decision), WSOL sourcing semantics (the v2 addition, D-01 / GY-M1-ODR-001 §3)

### Community 38 - "claimsTransport.ts"
Cohesion: 0.15
Nodes (27): Privacy, DistributionPublic, WalletClaimRecord, WalletClaimState, ClaimsOnchainRead, ArtifactState, CLAIMS_REASON_CODES, ClaimsOnchain (+19 more)

### Community 39 - "claimsSource.ts"
Cohesion: 0.12
Nodes (25): D6-1 — claims route wiring correction behind the actionability gate — 2026-12-01 (GY-D6-SPEC-002 v1.15 §14.5, GY-D6-ODR-001 v1.3), DistributionArtifact, parseDistributionFromTextExact(), publicDistribution(), ClaimsActionabilityGate, claimsBytesToPayload(), unavailable(), ClaimsResolution (+17 more)

### Community 40 - "rpc.ts"
Cohesion: 0.13
Nodes (14): D6Cluster, assertSlot(), D6BatchResponse, D6RpcError, D6RpcFailureKind, D6SingleResponse, decodeAccountJson(), httpRpcAdapter() (+6 more)

### Community 41 - "ownerCommit.ts"
Cohesion: 0.07
Nodes (21): D6-5 remediation — review findings 1–4 (PR #23 review; §7.2, §8.6, §14.1–14.3, §17.6) — 2026-12-02 (feat/d6-5-suppression-watchlist), Console suppression + watchlist UI (D6-5, §18.1 PR 6), E1. What D6-5 adds (scope), E2. Honest limitations (reported, not silent), E3. Activation runbook (unchanged boundaries), E4. D6-5 tests, D6InventoryParseResult, D6ApprovedVersionHistory (+13 more)

### Community 42 - "stablePointerResolver.test.ts"
Cohesion: 0.12
Nodes (18): DEFAULT_MAX_JSON_BYTES, artifactBytes(), assetUrl(), bytesResponse(), checksumBytesFor(), deps(), dispatchDeps(), env() (+10 more)

### Community 43 - "generate-fixture.ts"
Cohesion: 0.14
Nodes (9): a, b, digest, enrichments, indexerCheckout, NOW_MS, outPath, snap (+1 more)

### Community 44 - "observation.ts"
Cohesion: 0.10
Nodes (32): D6-3 — PostgreSQL persistence, scheduling/coordination, health monitoring, retention/archival — 2026-12-02 (GY-D6-SPEC-002 v1.16-draft §12/§13/§19, §18.1 "PR 4"; GY-D6-ODR-001 v1.4), D6_CLASSIFICATION_VALUES, D6Classification, D6ClassificationResult, D6ScopeExclusion, D6GenesisCheck, D6ProviderRole, verifyProviderGenesis() (+24 more)

### Community 45 - "graphify.yml"
Cohesion: 0.09
Nodes (21): permissions, runs-on, steps, concurrency, cancel-in-progress, group, jobs, build-graph (+13 more)

### Community 46 - "config.ts"
Cohesion: 0.13
Nodes (19): classify(), D6_CLUSTERS, D6_GENESIS_HASH_TABLE, D6_HEAD_LAG_TOLERANCE_SLOTS, D6ConfigError, D6ConfigErrorKind, D6ConfigLoadResult, fail() (+11 more)

### Community 47 - "txPrepare.test.ts"
Cohesion: 0.14
Nodes (21): PreparedClaimInstruction, base64Of(), FEE_PAYER, HOLDER, makePreparedValid(), PDA, VAULT_PROGRAM, blockhashExpired() (+13 more)

### Community 48 - "snapshotTransport.ts"
Cohesion: 0.17
Nodes (20): Eligibility visualization honesty — 2026-10-31 (P4.2: audit D5/D6), ConsoleSnapshot, asCachedDisplay(), effectiveTransportState(), hydrateTransportPayload(), isObj(), optFinite(), optStr() (+12 more)

### Community 49 - "snapshotContract.ts"
Cohesion: 0.08
Nodes (45): Snapshot contract v2 adoption — 2026-11-21 (D-01 M1-sourcing extension, strict v2-only), Committed snapshot fixture — provenance, Contract-sharing mechanism (producer ↔ consumer), Current fixture digest, Pinned producer version, Regeneration procedure, What is real, what is synthetic, RAW_SNAPSHOT (+37 more)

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
Cohesion: 0.11
Nodes (24): D6_COMPLETENESS_ATTESTATION_TEXT, INVENTORY_SCHEMA_ID, D6InventoryVersionRecord, InventoryRejectionCode, D6_INVENTORY_DEFAULT_DECISION_RECORD_REPO, D6_INVENTORY_DEFAULT_FRESHNESS_DAYS, D6_INVENTORY_DEFAULT_PATH, D6_INVENTORY_DEFAULT_REPO (+16 more)

### Community 56 - "claimsTransport.test.ts"
Cohesion: 0.15
Nodes (17): D4 — claims artifact verification, stable pointer, and on-chain binding (2026-11-27), Environment, Production source enforcement (D4 review), Required verification before a claim is actionable, Stale/cached data is informational-only, DEFAULT_CLAIMS_MAX_AGE_MS, asCachedClaimsDisplay(), claimsStaleReason() (+9 more)

### Community 57 - "updates"
Cohesion: 0.12
Nodes (15): npm-security, applies-to, patterns, day, interval, time, timezone, updates (+7 more)

### Community 58 - "raydiumV4Constants.ts"
Cohesion: 0.18
Nodes (9): ASSOCIATED_TOKEN_PROGRAM_ID, COMPUTE_BUDGET_PROGRAM_ID, JUPITER_V6_PROGRAM_ID, RAYDIUM_V4_AMM_AUTHORITY, RAYDIUM_V4_PROGRAM_ID, SPL_TOKEN_PROGRAM_ID, SYSTEM_PROGRAM_ID, UNCX_RAYDIUM_V4_LOCKER_PROGRAM_ID (+1 more)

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

### Community 64 - "ClaimRecord"
Cohesion: 0.10
Nodes (20): Canonical SDK vendoring, Claims flow (operator), Env configuration, LP Claims integration (P4.4) — runbook and contract, State vocabulary (normative), What the console still refuses to do, Deliberately out of scope (unchanged by P4.5), The honesty rules (each test-pinned) (+12 more)

### Community 65 - "[Unreleased]"
Cohesion: 0.10
Nodes (20): Build + reliability — 2026-10-25 (Phase 1: type gate enforced, first CI, template cleanup), Changelog, D6-2 — read-only claim-observation service, identity binding, and claim-state classification — 2026-12-02 (GY-D6-SPEC-002 v1.16-draft §8/§9/§10/§11, §18.1 "PR 3"; GY-D6-ODR-001 v1.4), D6-3 corrections round — PR #21 review findings — 2026-12-02 (same branch, same PR; reviewed head `4a727c8` preserved), D6-3 final correction round 2 — PR #21 review findings 3 — 2026-12-02 (same branch, same PR; prior heads untouched), D6-3 final corrections round — PR #21 review findings 2 — 2026-12-02 (same branch, same PR; head `19bbdf2` untouched), D6-3 retention archive-recovery corrections — third review round — 2026-12-02 (same branch, same PR; prior heads untouched), D6-4 — alerts, delivery, escalation, and audit visibility — 2026-12-02 (feat/d6-4-alerts-delivery-escalation; §18.1 PR 5) (+12 more)

### Community 66 - "d6Classify.test.ts"
Cohesion: 0.09
Nodes (21): authoritativeCapable(), composeClassification(), D6InventoryFact, D6RecordValidation, D6InventoryProvider, AMM, APPROVED, compose() (+13 more)

### Community 68 - "PoolRegistry"
Cohesion: 0.11
Nodes (35): LP Claims integration — 2026-10-31 (P4.4), Data planes, 10. What this design deliberately does NOT do, 11. Test plan (defined now, executed at implementation time), 12. Implementation surface estimate (for the O4 decision), 1. Account set and fact ownership, 3. Read strategy: per selected pool, on sheet open (recommended), 4. RPC commitment, endpoint, and transport (+27 more)

### Community 70 - "D6Rpc"
Cohesion: 0.09
Nodes (11): 1. What D6-2 is, 2. Read-only guarantees (§16.1), 3. Missing owner inputs (fail closed), 4. Documented deviations (reported, not silent), 5. What D6-2 does NOT do, 7. Corrections round (PR #21 review findings, 2026-12-02), D6 Monitoring — Observation Service (D6-2), D6CoordinationPoint (+3 more)

### Community 71 - "createGitHubOwnerCommitSource"
Cohesion: 0.28
Nodes (6): createGitHubOwnerCommitSource(), getCommitDetail(), getJsonAllPages(), getJsonWithRes(), nextPageUrl(), VerificationUnavailableError

### Community 72 - "health.ts"
Cohesion: 0.06
Nodes (19): createD6HealthEmitter(), payloadFor(), postJson(), D6CoordinationHealth, D6DatabaseHealth, D6HealthDeliveryAttemptResult, D6HealthDeliveryState, D6HealthDeps (+11 more)

### Community 73 - "claims/route.ts"
Cohesion: 0.16
Nodes (16): Security review & hardening — 2026-10-31 (full regression + security pass), dynamic, GET(), runtime, canonicalQueryWallet(), preparedInstruction(), WalletClaimInput, walletClaimView() (+8 more)

### Community 74 - "@solana/web3.js"
Cohesion: 0.20
Nodes (12): @solana/web3.js, fetchClaimsEpoch(), hex(), readClaimsOnchain(), toStr(), tsMs(), PROGRAM_IDS, RETIRED_PROGRAM_IDS (+4 more)

### Community 75 - "next.config.ts"
Cohesion: 0.17
Nodes (9): CSP, nextConfig, root, securityHeaders, next@^16.4.6, next, HeaderRow, HeaderTable (+1 more)

### Community 76 - "errors.ts"
Cohesion: 0.31
Nodes (7): assertNotGraveYieldError(), DecodedGraveYieldError, decodeGraveYieldError(), decodeGraveYieldErrorCode(), ERROR_TABLE, ErrorMeta, extractCustomErrorCode()

### Community 77 - "d6AlertDelivery.test.ts"
Cohesion: 0.12
Nodes (9): D6_CRITICAL_ACK_TIMEOUT_MS, D6AlertRecord, D6AlertTransitionRequest, D6DeliveryState, D6DeliveryStateHistoryEntry, validateEventDeliveryIndependence(), D6EventSpool, insertOne() (+1 more)

### Community 78 - "protocol.tsx"
Cohesion: 0.18
Nodes (13): react, ALL_ERRORS, PDAS, Protocol(), SCANNER_ERRORS, SCANNER_IX, VAULT_ERRORS, VAULT_IX (+5 more)

### Community 79 - "planWalletAlerts"
Cohesion: 0.29
Nodes (6): claimedDetectionAlertKey(), claimEvidenceSignalAlertKey(), d6AlertWindowId(), disagreementAlertKey(), planWalletAlerts(), unverifiedPersistentAlertKey()

### Community 80 - "d6-a-6-10-local-fork-drill.ts"
Cohesion: 0.14
Nodes (20): 1. Preserved Governance Invariants, 2. Step-by-Step Owner Staging Procedure, D6 Owner Activation Input Staging Runbook (Track 2 / B2), Step A — Emit Non-Authoritative Staging Templates Locally, Step B — Populate Owner-Supplied Values & Compute Canonical SHA-256 Digest, Step C — Validate Complete Staged Pair (Fail-Closed), Step D — Owner-Verified Commit of `config/d6/salvor-inventory.v1.json`, deriveObservationPdas() (+12 more)

### Community 81 - "estimator.ts"
Cohesion: 0.11
Nodes (21): B.1 — A1 (audit finding 5.1) [HIGH] — pool token orientation, B.2 — A2 (audit finding 5.11) [LOW] — estimator input orientation, B.4 — A4 (audit finding 5.9) [LOW] — vault instruction reference, B.5 — A5 (audit finding 5.13) [LOW] — score presentation, B.6 — A6 (audit finding 5.7) [LOW] — global footer, B.8 — B2 (audit finding 5.5) [MEDIUM] — genesis-hash cluster verification, B.9 Modification summary, B. Implemented corrections (+13 more)

### Community 82 - "GraveYield Console — Phase 2 Implementation Report"
Cohesion: 0.29
Nodes (6): A. Baseline verification, C. Deferred findings and owner-gated items (NOT implemented, by instruction), E. Test and build results (exact commands, actual results), G. Remaining risks, GraveYield Console — Phase 2 Implementation Report, H. Final assessment

### Community 83 - "eslint.config.mjs"
Cohesion: 0.29
Nodes (5): __dirname, eslintConfig, __filename, eslint-config-next@^16.1.1, eslint-config-next

### Community 84 - "scripts"
Cohesion: 0.29
Nodes (7): scripts, build, dev, lint, start, test, typecheck

### Community 85 - "claims.tsx"
Cohesion: 0.28
Nodes (14): Claims(), ClaimsBanner(), epochLabel(), FactRow(), rootsMatch(), STATE_META, TxStatusRow(), WalletClaimCard() (+6 more)

### Community 87 - "D6AlertStore"
Cohesion: 0.21
Nodes (4): D6AlertStore, deliveryConfigurationAlertKey(), escalationRenotifyAlertKey(), D6AlertInsert

### Community 88 - "tailwindcss"
Cohesion: 0.33
Nodes (5): tailwindcss-animate@^1.0.7, tailwindcss@^4, tailwindcss, tailwindcss-animate, config

### Community 89 - "Snapshot artifact transport (P4.1 Step 1)"
Cohesion: 0.11
Nodes (17): Client-side double gate, Console configuration, Explicit out of scope, Fleet ingestion — the Salvor Fleet view's data contract (P4.3), Operator runbook, The state machine, What the fleet actually writes, What the view does and does not show (+9 more)

### Community 93 - "D6-1 — route wiring correction and actionability gate (2026-12-01)"
Cohesion: 0.33
Nodes (6): D6-1 — route wiring correction and actionability gate (2026-12-01), D6-F01 — the stable-pointer source was unreachable through the route, Not delivered by D6-1 (tracked, not forgotten), Release conditions, The actionability gate — `GY_CLAIMS_ACTIONABILITY_GATE`, Verification

### Community 96 - "protocolLive.ts"
Cohesion: 0.16
Nodes (22): P2.3 — LP-claim fixes, telemetry RPC override, MWA first-click UX, NS-3 parity & vendored SDK refresh — 2026-12-25 (`fix/p2-3-console-hardening`), B.7 — B1 (audit finding 5.4) [MEDIUM] — unified RPC configuration, asNonNegativeInt(), b64ToBytes(), base58Encode(), decodeScannerConfigLive(), decodeVaultConfigLive(), EpochInfoValue (+14 more)

### Community 101 - "D6 Monitoring — Persistence, Scheduling, Health, Retention (D6-3)"
Cohesion: 0.25
Nodes (8): 1. What D6-3 adds (§18.1 PR 4 scope), 2. Concurrency guarantees and their honest limits, 3. Health monitoring (D6-4 boundary respected), 4. Retention and archival, 5. Missing owner inputs (fail closed, named — never invented), 6. Tests, 8. Final corrections round (PR #21 review findings 2, 2026-12-02), D6 Monitoring — Persistence, Scheduling, Health, Retention (D6-3)

### Community 102 - "sdkVendored.test.ts"
Cohesion: 0.13
Nodes (15): BYTE_PINS, VENDOR, writer(), buildClaimLpProceedsIx(), metaReadOnly(), metaSigner(), metaWritable(), pkBytes() (+7 more)

### Community 107 - "d6/reconcile.ts"
Cohesion: 0.33
Nodes (9): entryForWallet(), D6ArtifactReconciliationStatus, D6D5AcceptanceResolver, d6ReconciliationFromTransport(), evaluateArtifactReconciliation(), evaluateD5Gate(), evaluateValidArtifact(), isSinkBearing() (+1 more)

### Community 109 - "resolveSnapshotViaStablePointer"
Cohesion: 0.16
Nodes (17): 1. Why a two-step resolver, 2. The resolution chain (fail-closed at every step), 3. Failure taxonomy (the envelope names WHERE it failed), 4. Configuration (server-side only), 5. Honesty and security properties, 6. Terminology — two distinct protections, never conflated, 7. Testing, Snapshot stable-pointer resolution — Console-side production contract (+9 more)

### Community 119 - "ref_node_crypto"
Cohesion: 0.39
Nodes (6): BASE58_DECODE, decodeBase58To32Bytes(), sha256(), walletAdvisoryLockKey(), b58(), walletFromSeed()

### Community 128 - "protocolLive.test.ts"
Cohesion: 0.47
Nodes (5): DEFAULT_DEVNET_RPC_HOST, PROTOCOL_CONFIG_DISCRIMINATOR, buildScannerConfig(), buildVaultConfig(), putPubkey()

## Knowledge Gaps
- **27 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@solana/web3.js` connect `@solana/web3.js` to `claimsD4.test.ts`, `use-toast.ts`, `d6Observation.test.ts`, `claimsD6Gate.test.ts`, `claimsContract.ts`, `d6Acceptance17x6.test.ts`, `claimsContract.test.ts`, `d6Suppression.test.ts`, `package.json`, `d6Reconcile.test.ts`, `pdas.ts`, `inventory.ts`, `accountDecoders.ts`, `dependencies`, `ownerCommit.ts`, `config.ts`, `txPrepare.test.ts`, `machine.ts`, `suppression.ts`, `claimsTransport.test.ts`, `raydiumV4Constants.ts`, `SnapshotMerkleTree`, `d6Classify.test.ts`, `d6-a-6-10-local-fork-drill.ts`, `sdkVendored.test.ts`, `protocolLive.test.ts`?**
  _High betweenness centrality (0.153) - this node is a cross-community bridge._
- **Are the 13 inferred relationships involving `runD6TickOnce()` (e.g. with `.admitRun()` and `.releaseRun()`) actually correct?**
  _`runD6TickOnce()` has 13 INFERRED edges - model-reasoned connections that need verification._
- **Should `fleetContract.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06885758998435054 - nodes in this community are weakly interconnected._
- **Why does `overrides` connect `overrides` to `package.json`?**
  _High betweenness centrality (0.041) - this node is a cross-community bridge._
- **Should `alerts.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07536231884057971 - nodes in this community are weakly interconnected._
- **Why does `react` connect `protocol.tsx` to `widgets.tsx`, `page.tsx`, `use-toast.ts`, `graveyard.tsx`, `shell.tsx`, `watchlist.tsx`, `package.json`, `dependencies`, `claims.tsx`?**
  _High betweenness centrality (0.039) - this node is a cross-community bridge._
- **Should `runner.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05134575569358178 - nodes in this community are weakly interconnected._