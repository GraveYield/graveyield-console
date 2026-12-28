# Graph Report - graveyield-console  (2026-12-28)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 2441 nodes · 5416 edges · 120 communities (92 shown, 28 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 276 edges (avg confidence: 0.92)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `8213ac3a`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- fleetContract.ts
- alerts.ts
- claims.tsx
- d6Runner.test.ts
- d6HealthCoordination.test.ts
- widgets.tsx
- page.tsx
- store.ts
- stablePointer.ts
- PoolRegistry
- with
- use-toast.ts
- d6Observation.test.ts
- graveyard.tsx
- claimsD6Gate.test.ts
- overrides
- claimsContract.ts
- d6Acceptance17x6.test.ts
- ci.yml
- runner.ts
- walletModal.tsx
- cn
- txPrepare.test.ts
- claimsStablePointerResolver.ts
- d6Suppression.test.ts
- package.json
- resolveSnapshotViaStablePointer
- d6Reconcile.test.ts
- createD6AlertDelivery
- d6-a-6-10-drill.yml
- d6Retention.test.ts
- pdas.ts
- fleetDeploy.ts
- inventory.ts
- ClaimRecord
- accountDecoders.ts
- dependencies
- claimsOnchain.ts
- claimsTransport.ts
- claimsSource.ts
- rpc.ts
- ownerCommit.ts
- stablePointerResolver.test.ts
- generate-fixture.ts
- observation.ts
- graphify.yml
- config.ts
- data.ts
- claimsTransport.test.ts
- snapshotContract.ts
- compilerOptions
- components.json
- createLocalOnlyCoordination
- watchlist.ts
- machine.ts
- suppression.ts
- d6WatchlistApi.test.ts
- updates
- rehearsalArtifacts.test.ts
- tx/reconcile.ts
- SnapshotMerkleTree
- devDependencies
- D6 Monitoring — Persistence, Scheduling, Health, Retention (D6-3)
- .processBatch
- GraveYield — Salvage Console
- raydiumV4Constants.ts
- d6Classify.test.ts
- BorshReader
- claimsD4.test.ts
- D6AlertDeliveryEngine
- D6Rpc
- createGitHubOwnerCommitSource
- health.ts
- D6EventSpool
- Snapshot stable-pointer resolution — Console-side production contract
- next.config.ts
- errors.ts
- d6AlertDelivery.test.ts
- stablePointerResolver.ts
- 2. Step-by-Step Owner Staging Procedure
- d6-a-6-10-local-fork-drill.ts
- estimator.ts
- ref_bun_test
- eslint.config.mjs
- scripts
- protocol.tsx
- D6OwnerCommitSource
- tailwindcss
- Snapshot artifact transport (P4.1 Step 1)
- clsx
- @radix-ui/react-aspect-ratio@^1.1.7
- @radix-ui/react-avatar@^1.1.10
- protocolLive.ts
- input-otp@^1.4.2
- [Unreleased]
- postcss@^8.5.31
- @radix-ui/react-checkbox@^1.3.2
- memoryArchive
- @radix-ui/react-collapsible@^1.1.11
- @radix-ui/react-context-menu@^2.2.15
- @radix-ui/react-select@^2.2.5
- @radix-ui/react-slot
- Console snapshot contract — schemaVersion 2 (D-01 M1-sourcing extension)
- snapshotTransport.ts
- @radix-ui/react-toggle-group@^1.1.10
- @radix-ui/react-tabs
- @radix-ui/react-alert-dialog@^1.1.14
- @radix-ui/react-toast
- postcss.config.mjs
- @radix-ui/react-dropdown-menu@^2.1.15
- ref_node_crypto
- claims/route.ts
- react-dom
- sdkVendored.test.ts
- @radix-ui/react-separator@^1.1.7
- react-hook-form@^7.60.0
- @solana/wallet-adapter-base
- @radix-ui/react-scroll-area@^1.2.9
- next-themes
- @radix-ui/react-menubar@^1.1.15

## God Nodes (most connected - your core abstractions)
1. `cn()` - 72 edges
2. `PoolSheet()` - 36 edges
3. `runD6TickOnce()` - 34 edges
4. `overrides` - 34 edges
5. `@solana/web3.js` - 34 edges
6. `Protocol()` - 28 edges
7. `Claims()` - 25 edges
8. `ToneBadge()` - 25 edges
9. `Overview()` - 25 edges
10. `Fleet()` - 24 edges

## Surprising Connections (you probably didn't know these)
- `Claims flow (operator)` --references--> `PoolRegistry`  [INFERRED]
  docs/claims-integration.md → src/lib/gy/vendor/graveyield-sdk/accountDecoders.ts
- `3. Read strategy: per selected pool, on sheet open (recommended)` --references--> `Pool`  [INFERRED]
  docs/lifecycle-integration-design.md → src/lib/gy/types.ts
- `Client-side double gate` --references--> `hydrateFleetPayload()`  [INFERRED]
  docs/fleet-ingestion.md → src/lib/gy/fleetTransport.ts
- `Canonical SDK vendoring` --references--> `buildClaimLpProceedsIx()`  [INFERRED]
  docs/claims-integration.md → src/lib/gy/vendor/graveyield-sdk/claimsInstructions.ts
- `B.5 — A5 (audit finding 5.13) [LOW] — score presentation` --references--> `formatCollapseCell()`  [INFERRED]
  GraveYield-Console-Implementation-Report.md → src/lib/gy/format.ts

## Import Cycles
- None detected.

## Communities (120 total, 28 thin omitted)

### Community 0 - "fleetContract.ts"
Cohesion: 0.07
Nodes (58): Fleet-state ingestion — 2026-10-31 (P4.3), dynamic, GET(), runtime, FLEET_ALERT_SEVERITIES, FLEET_CLOCK_SKEW_TOLERANCE_MS, FLEET_DEFAULT_MAX_AGE_MS, FLEET_EVENT_TYPES (+50 more)

### Community 1 - "alerts.ts"
Cohesion: 0.08
Nodes (45): claimedDetectionAlertKey(), claimEvidenceSignalAlertKey(), d5GatedAlertKey(), D6_ALERT_DELIVERY_DEFAULTS, D6_ALERT_PRIORITIES, D6_DELIVERY_ATTEMPT_KINDS, D6_DELIVERY_STATES, D6_DELIVERY_TERMINAL_STATES (+37 more)

### Community 2 - "claims.tsx"
Cohesion: 0.19
Nodes (26): Claims(), ClaimsBanner(), epochLabel(), FactRow(), rootsMatch(), STATE_META, AlertRow(), BOT_ROLE_ICON (+18 more)

### Community 3 - "d6Runner.test.ts"
Cohesion: 0.10
Nodes (20): governingObsIndices(), loadD6RunnerConfig(), scaledProviderWindowBudget(), D6RunCompletion, D6RunRegistration, D6WalletWriteInput, b58(), coordinationStub() (+12 more)

### Community 4 - "d6HealthCoordination.test.ts"
Cohesion: 0.08
Nodes (21): D6AdmissionDecision, D6AdmissionRequest, D6CoordinationConfig, D6CoordinationEnv, D6CoordinationLoadResult, D6CoordinationMode, D6CoordinationUnavailableError, InFlightReservation (+13 more)

### Community 5 - "widgets.tsx"
Cohesion: 0.12
Nodes (27): TxStatusRow(), FaultBeaconIcon(), IconProps, LifecycleArcIcon(), MerkleProofIcon(), ProtocolPulseIcon(), SalvageExtractIcon(), SalvorRadarIcon() (+19 more)

### Community 6 - "page.tsx"
Cohesion: 0.14
Nodes (14): B.1 — A1 (audit finding 5.1) [HIGH] — pool token orientation, GraveYieldConsole(), IndexerHealthSummary, NAV, NavList(), Shell(), resolvePools(), states() (+6 more)

### Community 7 - "store.ts"
Cohesion: 0.11
Nodes (15): D6_MIGRATIONS, D6Migration, D6ClassificationInsert, D6ObservationInsert, D6StoreError, D6StoreOptions, D6TransitionCandidate, D6TransitionRefusal (+7 more)

### Community 8 - "stablePointer.ts"
Cohesion: 0.14
Nodes (26): buildStablePointer(), CHECKSUM_ASSET_NAME, COMPLETENESS_STAGES, parseAssetDigest(), parsePublicationProvenance(), parseStablePointer(), PUBLICATION_PROVENANCE_KEYS, REQUIRED_ASSET_NAMES (+18 more)

### Community 9 - "PoolRegistry"
Cohesion: 0.09
Nodes (42): LP Claims integration — 2026-10-31 (P4.4), Data planes, 10. What this design deliberately does NOT do, 11. Test plan (defined now, executed at implementation time), 12. Implementation surface estimate (for the O4 decision), 1. Account set and fact ownership, 3. Read strategy: per selected pool, on sheet open (recommended), 4. RPC commitment, endpoint, and transport (+34 more)

### Community 10 - "with"
Cohesion: 0.05
Nodes (43): concurrency, cancel-in-progress, group, defaults, if, permissions, runs-on, steps (+35 more)

### Community 11 - "use-toast.ts"
Cohesion: 0.08
Nodes (37): geistMono, geistSans, metadata, RootLayout(), viewport, SolanaProviders(), WalletConnectGuard, WalletConnectGuardContext (+29 more)

### Community 12 - "d6Observation.test.ts"
Cohesion: 0.07
Nodes (33): D4. Delivery pipeline (mechanisms 1–3 and 5) — at-least-once, bindIdentityToScope(), D6GenesisStatus, D6InventoryScope, D6ProviderQualification, D6ScopeBindingResult, D6UpstreamDisclosure, isRetiredGraveVaultProgramId() (+25 more)

### Community 13 - "graveyard.tsx"
Cohesion: 0.09
Nodes (43): Hygiene + honesty — 2026-10-30 (P4.1 Step 0: audit remediation, owner-approved), F. Preservation verification, lucide-react, @radix-ui/react-dialog, CriteriaRow(), FILTERS, Graveyard(), LifecycleStepper() (+35 more)

### Community 14 - "claimsD6Gate.test.ts"
Cohesion: 0.08
Nodes (37): RegistryFacts, AMM, artifactText(), assertIntermediateDeploymentState(), BALANCES, buildChain(), callRoute(), ChainAccountsOptions (+29 more)

### Community 15 - "overrides"
Cohesion: 0.05
Nodes (38): brace-expansion, overrides, ajv, @babel/core, baseline-browser-mapping, brace-expansion, browserslist, cross-spawn (+30 more)

### Community 16 - "claimsContract.ts"
Cohesion: 0.10
Nodes (38): @solana/web3.js, CLAIMS_SINK_LEDGER_SCHEMA_VERSION, ClaimsError, DISTRIBUTION_FORMAT_VERSION, expectedClaimAmountLamports(), hex32(), isObj(), parseDistributionArtifact() (+30 more)

### Community 17 - "d6Acceptance17x6.test.ts"
Cohesion: 0.07
Nodes (34): AMM, artifactText(), BALANCES, buildChain(), buildInventoryChain(), b64(), serveInventory(), ChainOptions (+26 more)

### Community 18 - "ci.yml"
Cohesion: 0.06
Nodes (35): concurrency, cancel-in-progress, group, env, BUN_VERSION, GY_TEST_DATABASE_URL, POSTGRES_DB, POSTGRES_PASSWORD (+27 more)

### Community 19 - "runner.ts"
Cohesion: 0.07
Nodes (30): D6AlertPipeline, planLatencyBudgetAlert(), planProviderFreshnessAlert(), D6HealthEmitter, claimEvidenceFromRows(), classificationInsertFromResult(), COMPOSED_SOURCE, composedSource() (+22 more)

### Community 20 - "walletModal.tsx"
Cohesion: 0.25
Nodes (10): @solana/wallet-adapter-react, findDetectedAdapter(), MobileAdapterBadge(), MORE_WALLETS, MoreWalletSpec, TOP_WALLETS, TopWalletSpec, WalletConnectModal() (+2 more)

### Community 21 - "cn"
Cohesion: 0.14
Nodes (32): react, DeployPreflightPanel(), KIND_STYLE, Protocol(), FactRow(), isUnavailable(), PRIORITY_TONE, shortAddr() (+24 more)

### Community 22 - "txPrepare.test.ts"
Cohesion: 0.14
Nodes (22): Protocol operations & transaction UX — 2026-10-31 (P4.5), WalletClaimCard(), base64Of(), FEE_PAYER, HOLDER, makePreparedValid(), PDA, VAULT_PROGRAM (+14 more)

### Community 23 - "claimsStablePointerResolver.ts"
Cohesion: 0.11
Nodes (30): CLAIMS_ARTIFACT_ASSET_NAME, CLAIMS_CHECKSUM_ASSET_NAME, CLAIMS_MANIFEST_ASSET_NAME, CLAIMS_MANIFEST_SCHEMA, CLAIMS_POINTER_KEYS, CLAIMS_POINTER_SCHEMA, CLAIMS_STABLE_REF_DEFAULT, CLAIMS_VERSIONED_TAG_PATTERN (+22 more)

### Community 24 - "d6Suppression.test.ts"
Cohesion: 0.11
Nodes (21): CLAIMS_ACTIONABILITY_GATE_NOTE, LastKnownGoodMembership, SALVOR_SUPPRESSION_AMBIGUOUS_NOTE, SALVOR_SUPPRESSION_NOTE, SALVOR_SUPPRESSION_UNDETERMINABLE_NOTE, SALVOR_SUPPRESSION_UNRESOLVED_HISTORY_NOTE, SuppressionDecision, AMM (+13 more)

### Community 25 - "package.json"
Cohesion: 0.08
Nodes (23): cmdk@^1.1.1, @radix-ui/react-label@^2.1.7, @radix-ui/react-popover@^1.1.14, @radix-ui/react-radio-group@^1.3.7, @radix-ui/react-slider@^1.3.5, @radix-ui/react-toggle@^1.1.9, react-day-picker@^9.8.0, react-resizable-panels@^3.0.3 (+15 more)

### Community 26 - "resolveSnapshotViaStablePointer"
Cohesion: 0.42
Nodes (9): cancelQuietly(), errText(), isAbort(), isTransportPayload(), resolveSnapshotViaStablePointer(), fetchApiJson(), fetchAssetBytes(), readBodyUnderCap() (+1 more)

### Community 27 - "d6Reconcile.test.ts"
Cohesion: 0.09
Nodes (29): DistributionEntry, entryForWallet(), ClaimsSourceDeps, ClaimsSourceEnv, ClaimsResolverEnv, D6ArtifactReconciliationStatus, D6D5AcceptanceResolver, d6ReconciliationFromTransport() (+21 more)

### Community 28 - "createD6AlertDelivery"
Cohesion: 0.13
Nodes (14): createD6AlertDelivery(), alertToHealthEvent(), attemptOnChannel(), maybeWriteRecoverySummaryFn(), postJson(), processNewAlertsFn(), qualification(), raiseDeliveryFailureAlert() (+6 more)

### Community 29 - "d6-a-6-10-drill.yml"
Cohesion: 0.05
Nodes (39): concurrency, cancel-in-progress, group, env, name, runs-on, services, steps (+31 more)

### Community 30 - "d6Retention.test.ts"
Cohesion: 0.07
Nodes (22): 10. Retention archive-recovery corrections (third review round, PR #21, 2026-12-02), ArchiveBatch, ArchiveDestination, ArchiveManifest, ArchiveManifestLine, ArchiveWriteResult, buildArchiveBatch(), D6_RETENTION_DEFAULTS (+14 more)

### Community 31 - "pdas.ts"
Cohesion: 0.08
Nodes (28): CLAIM_RECORD_SEED, ELIGIBILITY_ANCHOR_SEED, ELIGIBILITY_CERT_SEED, LAUNCH_PRICE_SEED, launchPricePda(), LP_HOLDER_POOL_SEED, PENDING_CONFIG_UPDATE_SEED, POOL_REGISTRY_SEED (+20 more)

### Community 32 - "fleetDeploy.ts"
Cohesion: 0.16
Nodes (17): dynamic, GET(), runtime, FLEET_IDENTITY, FleetBotIdentity, buildFleetDeployPreview(), FLEET_DEPLOY_ESTIMATED_GAS_LAMPORTS, FleetDeployGateResolution (+9 more)

### Community 33 - "inventory.ts"
Cohesion: 0.10
Nodes (25): ATTESTATION_KEYS, canonicalJsonBytes(), canonicalize(), D6_WALLET_ROLES, D6InventoryAttestation, D6InventoryDocument, D6InventoryParsed, D6InventoryRejection (+17 more)

### Community 34 - "ClaimRecord"
Cohesion: 0.12
Nodes (18): Canonical SDK vendoring, Claims flow (operator), Env configuration, LP Claims integration (P4.4) — runbook and contract, State vocabulary (normative), What the console still refuses to do, Deliberately out of scope (unchanged by P4.5), The honesty rules (each test-pinned) (+10 more)

### Community 35 - "accountDecoders.ts"
Cohesion: 0.17
Nodes (24): 2. Canonical SDK usage (no console-side derivation), assertDiscriminator(), decodeClaimRecord(), decodeEligibilityAnchor(), decodeEligibilityCert(), decodeLaunchPrice(), decodePoolRegistry(), decodeSalvageReceipt() (+16 more)

### Community 36 - "dependencies"
Cohesion: 0.07
Nodes (28): dependencies, class-variance-authority@^0.7.1, embla-carousel-react@^8.6.0, lucide-react@^0.525.0, @radix-ui/react-accordion@^1.2.11, @radix-ui/react-dialog@^1.1.14, @radix-ui/react-hover-card@^1.1.14, @radix-ui/react-navigation-menu@^1.2.13 (+20 more)

### Community 37 - "claimsOnchain.ts"
Cohesion: 0.23
Nodes (13): DEFAULT_CLAIMS_RPC_HOST, fetchClaimsEpoch(), fetchEpochFromEndpoint(), hex(), isLoopbackHostname(), readClaimsOnchain(), resolveClaimsRpcUrl(), toStr() (+5 more)

### Community 38 - "claimsTransport.ts"
Cohesion: 0.18
Nodes (24): PreparedClaimInstruction, WalletClaimRecord, WalletClaimState, ClaimsOnchainRead, ArtifactState, CLAIMS_REASON_CODES, ClaimsOnchain, hydrateClaimsPayload() (+16 more)

### Community 39 - "claimsSource.ts"
Cohesion: 0.10
Nodes (28): D6-1 — route wiring correction and actionability gate (2026-12-01), D6-F01 — the stable-pointer source was unreachable through the route, Not delivered by D6-1 (tracked, not forgotten), Privacy, Release conditions, The actionability gate — `GY_CLAIMS_ACTIONABILITY_GATE`, Verification, DistributionArtifact (+20 more)

### Community 40 - "rpc.ts"
Cohesion: 0.13
Nodes (15): D6-2 — read-only claim-observation service, identity binding, and claim-state classification — 2026-12-02 (GY-D6-SPEC-002 v1.16-draft §8/§9/§10/§11, §18.1 "PR 3"; GY-D6-ODR-001 v1.4), D6Cluster, assertSlot(), D6BatchResponse, D6RpcError, D6RpcFailureKind, D6SingleResponse, decodeAccountJson() (+7 more)

### Community 41 - "ownerCommit.ts"
Cohesion: 0.12
Nodes (15): D6-5 remediation — review findings 1–4 (PR #23 review; §7.2, §8.6, §14.1–14.3, §17.6) — 2026-12-02 (feat/d6-5-suppression-watchlist), D6InventoryParseResult, D6ApprovedVersionHistory, D6ApprovingReview, D6CommitInfo, D6CommitVerification, D6DecisionRecordResolution, D6HistoryVersionFailure (+7 more)

### Community 42 - "stablePointerResolver.test.ts"
Cohesion: 0.12
Nodes (17): artifactBytes(), assetUrl(), bytesResponse(), checksumBytesFor(), deps(), dispatchDeps(), env(), jsonResponse() (+9 more)

### Community 43 - "generate-fixture.ts"
Cohesion: 0.14
Nodes (9): a, b, digest, enrichments, indexerCheckout, NOW_MS, outPath, snap (+1 more)

### Community 44 - "observation.ts"
Cohesion: 0.12
Nodes (25): D6-3 — PostgreSQL persistence, scheduling/coordination, health monitoring, retention/archival — 2026-12-02 (GY-D6-SPEC-002 v1.16-draft §12/§13/§19, §18.1 "PR 4"; GY-D6-ODR-001 v1.4), 1. What D6-3 adds (§18.1 PR 4 scope), D6EventDeliveryQualification, D6ObservationConfig, probeStoreAvailability(), D6GenesisCheck, D6IndependenceQualification, D6ProviderRole (+17 more)

### Community 45 - "graphify.yml"
Cohesion: 0.09
Nodes (21): permissions, runs-on, steps, concurrency, cancel-in-progress, group, jobs, build-graph (+13 more)

### Community 46 - "config.ts"
Cohesion: 0.13
Nodes (19): classify(), D6_CLUSTERS, D6_GENESIS_HASH_TABLE, D6_HEAD_LAG_TOLERANCE_SLOTS, D6ConfigError, D6ConfigErrorKind, D6ConfigLoadResult, fail() (+11 more)

### Community 47 - "data.ts"
Cohesion: 0.14
Nodes (14): CHARTER_INVARIANTS, CLUSTER, CONFIG, EVENT_GENERATOR, INITIAL_EVENTS, initialEvents, POOLS, PROGRAM_IDS (+6 more)

### Community 48 - "claimsTransport.test.ts"
Cohesion: 0.15
Nodes (17): D4 — claims artifact verification, stable pointer, and on-chain binding (2026-11-27), Environment, Production source enforcement (D4 review), Required verification before a claim is actionable, Stale/cached data is informational-only, DEFAULT_CLAIMS_MAX_AGE_MS, asCachedClaimsDisplay(), claimsStaleReason() (+9 more)

### Community 49 - "snapshotContract.ts"
Cohesion: 0.10
Nodes (38): RAW_SNAPSHOT, SNAPSHOT, bool(), CANONICAL_WSOL_MINT, ConsoleSnapshot, criterionState(), exactKeys(), int() (+30 more)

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
Cohesion: 0.18
Nodes (17): ALL_EVENTS, Edge, PATHS, run(), commit(), failureNote(), isTerminalTxState(), isTxInFlight() (+9 more)

### Community 55 - "suppression.ts"
Cohesion: 0.10
Nodes (27): D6_COMPLETENESS_ATTESTATION_TEXT, INVENTORY_SCHEMA_ID, D6InventoryVersionRecord, InventoryRejectionCode, D6_INVENTORY_DEFAULT_DECISION_RECORD_REPO, D6_INVENTORY_DEFAULT_FRESHNESS_DAYS, D6_INVENTORY_DEFAULT_PATH, D6_INVENTORY_DEFAULT_REPO (+19 more)

### Community 56 - "d6WatchlistApi.test.ts"
Cohesion: 0.16
Nodes (12): AckBody, dynamic, POST(), runtime, dynamic, GET(), runtime, createD6AlertStore() (+4 more)

### Community 57 - "updates"
Cohesion: 0.12
Nodes (15): npm-security, applies-to, patterns, day, interval, time, timezone, updates (+7 more)

### Community 58 - "rehearsalArtifacts.test.ts"
Cohesion: 0.14
Nodes (11): PROVENANCE_ASSET_NAME, STABLE_REF_DEFAULT, StablePointerResolverDeps, assetUrl(), depsWith(), makeFetch(), pointer, REAL_CHECKSUM_BYTES (+3 more)

### Community 59 - "tx/reconcile.ts"
Cohesion: 0.19
Nodes (9): initialTxState(), AwaitConfirmationOptions, awaitSignatureConfirmation(), ClaimRecordReconciliation, reconcileClaimRecord(), SignatureConfirmation, SignatureStatusLike, sleep() (+1 more)

### Community 60 - "SnapshotMerkleTree"
Cohesion: 0.22
Nodes (7): entryProofVerifies(), compareBytes(), computeLeaf(), hashPair(), HolderEntry, SnapshotMerkleTree, verifyMerkleProof()

### Community 61 - "devDependencies"
Cohesion: 0.13
Nodes (15): devDependencies, bun-types@^1.3.4, eslint@^9, @tailwindcss/postcss@^4, tw-animate-css@^1.3.5, @types/react@^19, @types/react-dom@^19, typescript@^5 (+7 more)

### Community 62 - "D6 Monitoring — Persistence, Scheduling, Health, Retention (D6-3)"
Cohesion: 0.10
Nodes (20): 2. Concurrency guarantees and their honest limits, 3. Health monitoring (D6-4 boundary respected), 4. Retention and archival, 5. Missing owner inputs (fail closed, named — never invented), 6. Tests, 8. Final corrections round (PR #21 review findings 2, 2026-12-02), Console suppression + watchlist UI (D6-5, §18.1 PR 6), D1. What D6-4 adds (§18.1 PR 5 scope) (+12 more)

### Community 63 - ".processBatch"
Cohesion: 0.24
Nodes (8): 9. Final correction round 2 (PR #21 review findings 3, 2026-12-02), createD6RetentionExecutor(), batchAlreadyArchivedAndVerified(), hasUnresolvedPublishIntent(), logAction(), persistedArchiveRef(), D6RetentionExecutorDeps, deterministicBatchId()

### Community 64 - "GraveYield — Salvage Console"
Cohesion: 0.10
Nodes (16): Client-side double gate, Console configuration, Explicit out of scope, Fleet ingestion — the Salvor Fleet view's data contract (P4.3), Operator runbook, The state machine, What the fleet actually writes, What the view does and does not show (+8 more)

### Community 65 - "raydiumV4Constants.ts"
Cohesion: 0.18
Nodes (9): ASSOCIATED_TOKEN_PROGRAM_ID, COMPUTE_BUDGET_PROGRAM_ID, JUPITER_V6_PROGRAM_ID, RAYDIUM_V4_AMM_AUTHORITY, RAYDIUM_V4_PROGRAM_ID, SPL_TOKEN_PROGRAM_ID, SYSTEM_PROGRAM_ID, UNCX_RAYDIUM_V4_LOCKER_PROGRAM_ID (+1 more)

### Community 66 - "d6Classify.test.ts"
Cohesion: 0.07
Nodes (30): authoritativeCapable(), composeClassification(), D6_CLASSIFICATION_VALUES, D6Classification, D6ClassificationResult, D6InventoryFact, D6ScopeExclusion, D6AlertSignal (+22 more)

### Community 68 - "claimsD4.test.ts"
Cohesion: 0.20
Nodes (19): parseAndVerifyDistributionFromText(), walletClaimView(), AMM, artifactText(), BALANCES, chain(), claimableView(), envelope() (+11 more)

### Community 70 - "D6Rpc"
Cohesion: 0.09
Nodes (12): 1. What D6-2 is, 2. Read-only guarantees (§16.1), 3. Missing owner inputs (fail closed), 4. Documented deviations (reported, not silent), 5. What D6-2 does NOT do, 7. Corrections round (PR #21 review findings, 2026-12-02), D6 Monitoring — Observation Service (D6-2), D6CoordinationPoint (+4 more)

### Community 71 - "createGitHubOwnerCommitSource"
Cohesion: 0.28
Nodes (6): createGitHubOwnerCommitSource(), getCommitDetail(), getJsonAllPages(), getJsonWithRes(), nextPageUrl(), VerificationUnavailableError

### Community 72 - "health.ts"
Cohesion: 0.06
Nodes (19): createD6HealthEmitter(), payloadFor(), postJson(), D6CoordinationHealth, D6DatabaseHealth, D6HealthDeliveryAttemptResult, D6HealthDeliveryState, D6HealthDeps (+11 more)

### Community 73 - "D6EventSpool"
Cohesion: 0.29
Nodes (3): D6AlertDeliveryDeps, D6EventSpool, D6IndependenceResolver

### Community 74 - "Snapshot stable-pointer resolution — Console-side production contract"
Cohesion: 0.22
Nodes (8): 1. Why a two-step resolver, 2. The resolution chain (fail-closed at every step), 3. Failure taxonomy (the envelope names WHERE it failed), 4. Configuration (server-side only), 5. Honesty and security properties, 6. Terminology — two distinct protections, never conflated, 7. Testing, Snapshot stable-pointer resolution — Console-side production contract

### Community 75 - "next.config.ts"
Cohesion: 0.17
Nodes (9): CSP, nextConfig, root, securityHeaders, next@^16.4.6, next, HeaderRow, HeaderTable (+1 more)

### Community 76 - "errors.ts"
Cohesion: 0.31
Nodes (7): assertNotGraveYieldError(), DecodedGraveYieldError, decodeGraveYieldError(), decodeGraveYieldErrorCode(), ERROR_TABLE, ErrorMeta, extractCustomErrorCode()

### Community 77 - "d6AlertDelivery.test.ts"
Cohesion: 0.15
Nodes (9): D6_CRITICAL_ACK_TIMEOUT_MS, D6AlertRecord, D6AlertTransitionRequest, D6DeliveryState, D6DeliveryStateHistoryEntry, validateEventDeliveryIndependence(), D6IndependenceRecord, insertOne() (+1 more)

### Community 78 - "stablePointerResolver.ts"
Cohesion: 0.22
Nodes (11): dynamic, GET(), resolveLoopbackHttpBase(), runtime, SnapshotSourceEnv, SnapshotResolverStage, PublicationProvenance, StablePointerV1 (+3 more)

### Community 79 - "2. Step-by-Step Owner Staging Procedure"
Cohesion: 0.25
Nodes (7): 1. Preserved Governance Invariants, 2. Step-by-Step Owner Staging Procedure, D6 Owner Activation Input Staging Runbook (Track 2 / B2), Step A — Emit Non-Authoritative Staging Templates Locally, Step B — Populate Owner-Supplied Values & Compute Canonical SHA-256 Digest, Step C — Validate Complete Staged Pair (Fail-Closed), Step D — Owner-Verified Commit of `config/d6/salvor-inventory.v1.json`

### Community 80 - "d6-a-6-10-local-fork-drill.ts"
Cohesion: 0.33
Nodes (11): deriveObservationPdas(), canonicalDigest(), deterministicPubkey(), DrillManifest, encodeClaimRecord(), encodePoolRegistry(), main(), prepareAccounts() (+3 more)

### Community 81 - "estimator.ts"
Cohesion: 0.11
Nodes (20): B.2 — A2 (audit finding 5.11) [LOW] — estimator input orientation, B.4 — A4 (audit finding 5.9) [LOW] — vault instruction reference, B.5 — A5 (audit finding 5.13) [LOW] — score presentation, B.6 — A6 (audit finding 5.7) [LOW] — global footer, B.8 — B2 (audit finding 5.5) [MEDIUM] — genesis-hash cluster verification, B.9 Modification summary, B. Implemented corrections, EconomicEstimate (+12 more)

### Community 82 - "ref_bun_test"
Cohesion: 0.11
Nodes (8): postgres@3.4.7, postgres, absenceRpc(), b58(), wallet(), createPerFileTestDb(), expectRejection(), PG_AVAILABLE

### Community 83 - "eslint.config.mjs"
Cohesion: 0.29
Nodes (5): __dirname, eslintConfig, __filename, eslint-config-next@^16.1.1, eslint-config-next

### Community 84 - "scripts"
Cohesion: 0.29
Nodes (7): scripts, build, dev, lint, start, test, typecheck

### Community 85 - "protocol.tsx"
Cohesion: 0.13
Nodes (17): B.3 — A3 (audit finding 5.10) [LOW] — criteriaOf hardening, ALL_ERRORS, PDAS, SCANNER_ERRORS, SCANNER_IX, VAULT_ERRORS, VAULT_IX, ScannerConfigLive (+9 more)

### Community 88 - "tailwindcss"
Cohesion: 0.33
Nodes (5): tailwindcss-animate@^1.0.7, tailwindcss@^4, tailwindcss, tailwindcss-animate, config

### Community 89 - "Snapshot artifact transport (P4.1 Step 1)"
Cohesion: 0.22
Nodes (9): Defense in depth, Explicitly out of scope (Step 1), Operator runbook, Refresh semantics, Snapshot artifact transport (P4.1 Step 1), Sources, The four artifact states, The question this answers (+1 more)

### Community 94 - "protocolLive.ts"
Cohesion: 0.12
Nodes (31): P2.3 — LP-claim fixes, telemetry RPC override, MWA first-click UX, NS-3 parity & vendored SDK refresh — 2026-12-25 (`fix/p2-3-console-hardening`), B.7 — B1 (audit finding 5.4) [MEDIUM] — unified RPC configuration, resolveClusterProgramIds(), resolveTelemetryCluster(), TESTNET_PROGRAM_IDS, asNonNegativeInt(), b64ToBytes(), base58Encode() (+23 more)

### Community 96 - "[Unreleased]"
Cohesion: 0.09
Nodes (21): Build + reliability — 2026-10-25 (Phase 1: type gate enforced, first CI, template cleanup), Changelog, D6-1 — claims route wiring correction behind the actionability gate — 2026-12-01 (GY-D6-SPEC-002 v1.15 §14.5, GY-D6-ODR-001 v1.3), D6-3 corrections round — PR #21 review findings — 2026-12-02 (same branch, same PR; reviewed head `4a727c8` preserved), D6-3 final correction round 2 — PR #21 review findings 3 — 2026-12-02 (same branch, same PR; prior heads untouched), D6-3 final corrections round — PR #21 review findings 2 — 2026-12-02 (same branch, same PR; head `19bbdf2` untouched), D6-3 retention archive-recovery corrections — third review round — 2026-12-02 (same branch, same PR; prior heads untouched), D6-4 — alerts, delivery, escalation, and audit visibility — 2026-12-02 (feat/d6-4-alerts-delivery-escalation; §18.1 PR 5) (+13 more)

### Community 106 - "Console snapshot contract — schemaVersion 2 (D-01 M1-sourcing extension)"
Cohesion: 0.11
Nodes (17): Snapshot contract v2 adoption — 2026-11-21 (D-01 M1-sourcing extension, strict v2-only), Console snapshot contract — schemaVersion 2 (D-01 M1-sourcing extension), Counts consistency (drift is a rejection), Producer/consumer lockstep (cross-repo mechanism), Regenerating a v1 artifact (operator path), Rollout / deployment order (no v2 into a v1-only console), The artifact (schemaVersion 2), Version policy — strict v2-only (explicit decision) (+9 more)

### Community 107 - "snapshotTransport.ts"
Cohesion: 0.09
Nodes (37): Eligibility visualization honesty — 2026-10-31 (P4.2: audit D5/D6), Validation / rejection behaviour in the console, bytesToPayload(), unavailable(), DEFAULT_FETCH_TIMEOUT_MS, DEFAULT_MAX_ARTIFACT_BYTES, errText(), redactUrlForDisplay() (+29 more)

### Community 114 - "ref_node_crypto"
Cohesion: 0.39
Nodes (6): BASE58_DECODE, decodeBase58To32Bytes(), sha256(), walletAdvisoryLockKey(), b58(), walletFromSeed()

### Community 116 - "claims/route.ts"
Cohesion: 0.20
Nodes (14): dynamic, GET(), resolveLoopbackHttpBase(), runtime, canonicalQueryWallet(), WalletClaimInput, scrubRpcError(), isClaimsActionabilityGateInvalid() (+6 more)

### Community 119 - "sdkVendored.test.ts"
Cohesion: 0.12
Nodes (16): preparedInstruction(), installChainAccounts(), installChainAccounts(), BYTE_PINS, VENDOR, writer(), buildClaimLpProceedsIx(), metaReadOnly() (+8 more)

## Knowledge Gaps
- **28 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@solana/web3.js` connect `claimsContract.ts` to `use-toast.ts`, `d6Observation.test.ts`, `claimsD6Gate.test.ts`, `d6Acceptance17x6.test.ts`, `txPrepare.test.ts`, `d6Suppression.test.ts`, `package.json`, `d6Reconcile.test.ts`, `pdas.ts`, `inventory.ts`, `accountDecoders.ts`, `dependencies`, `claimsOnchain.ts`, `ownerCommit.ts`, `config.ts`, `data.ts`, `claimsTransport.test.ts`, `suppression.ts`, `tx/reconcile.ts`, `SnapshotMerkleTree`, `raydiumV4Constants.ts`, `d6Classify.test.ts`, `claimsD4.test.ts`, `d6-a-6-10-local-fork-drill.ts`, `protocolLive.ts`, `sdkVendored.test.ts`?**
  _High betweenness centrality (0.126) - this node is a cross-community bridge._
- **Are the 13 inferred relationships involving `runD6TickOnce()` (e.g. with `.admitRun()` and `.releaseRun()`) actually correct?**
  _`runD6TickOnce()` has 13 INFERRED edges - model-reasoned connections that need verification._
- **Should `fleetContract.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07287093942054433 - nodes in this community are weakly interconnected._
- **Why does `react` connect `cn` to `claims.tsx`, `widgets.tsx`, `page.tsx`, `use-toast.ts`, `graveyard.tsx`, `walletModal.tsx`, `package.json`, `dependencies`, `protocol.tsx`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._
- **Should `alerts.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07686274509803921 - nodes in this community are weakly interconnected._
- **Why does `[Unreleased]` connect `[Unreleased]` to `fleetContract.ts`, `PoolRegistry`, `graveyard.tsx`, `txPrepare.test.ts`, `rpc.ts`, `ownerCommit.ts`, `observation.ts`, `protocolLive.ts`, `Console snapshot contract — schemaVersion 2 (D-01 M1-sourcing extension)`, `snapshotTransport.ts`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._
- **Should `d6Runner.test.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09852216748768473 - nodes in this community are weakly interconnected._