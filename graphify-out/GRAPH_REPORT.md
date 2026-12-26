# Graph Report - graveyield-console  (2026-12-26)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 2408 nodes · 5307 edges · 125 communities (95 shown, 30 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 276 edges (avg confidence: 0.92)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `8c0b47b0`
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
- ref_bun_test
- stablePointer.ts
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
- runD6TickOnce
- shell.tsx
- watchlist.tsx
- protocolOps.test.ts
- claimsStablePointerResolver.ts
- d6Suppression.test.ts
- package.json
- stablePointerResolver.ts
- d6Reconcile.test.ts
- createD6AlertDelivery
- d6-a-6-10-drill.yml
- d6Retention.test.ts
- pdas.ts
- health.ts
- inventory.ts
- Console lifecycle integration — technical design (DRAFT for owner review)
- accountDecoders.ts
- dependencies
- classify.ts
- claimsTransport.ts
- claimsSource.ts
- rpc.ts
- ownerCommit.ts
- stablePointerResolver.test.ts
- generate-fixture.ts
- observation.ts
- graphify.yml
- config.ts
- identity.ts
- eligibilityHonesty.test.ts
- snapshotContract.ts
- compilerOptions
- components.json
- createLocalOnlyCoordination
- watchlist.ts
- txPrepare.test.ts
- suppression.ts
- retention.ts
- updates
- B. Implemented corrections
- d6AlertsPg.test.ts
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
- createD6HealthEmitter
- claims/route.ts
- Snapshot stable-pointer resolution — Console-side production contract
- next.config.ts
- errors.ts
- d6AlertDelivery.test.ts
- protocol.tsx
- 2. Step-by-Step Owner Staging Procedure
- d6-a-6-10-local-fork-drill.ts
- estimator.ts
- GraveYield Console — Phase 2 Implementation Report
- eslint.config.mjs
- scripts
- claims.tsx
- embla-carousel-react@^8.6.0
- GraveYield — Salvage Console
- tailwindcss
- Snapshot artifact transport (P4.1 Step 1)
- @radix-ui/react-hover-card@^1.1.14
- @radix-ui/react-aspect-ratio@^1.1.7
- D6EventSpool
- D6-1 — route wiring correction and actionability gate (2026-12-01)
- 10. Retention archive-recovery corrections (third review round, PR #21, 2026-12-02)
- input-otp@^1.4.2
- protocolLive.ts
- postcss@^8.5.31
- buildInventoryChain
- memoryArchive
- @radix-ui/react-slider
- D6 Monitoring — Persistence, Scheduling, Health, Retention (D6-3)
- sdkVendored.test.ts
- sonner@^2.0.6
- defaultRetentionQueries
- unqualifiedArchiveDestination
- cmdk@^1.1.1
- next-themes
- @radix-ui/react-toggle-group@^1.1.10
- resolveSnapshotViaStablePointer
- @radix-ui/react-alert-dialog@^1.1.14
- postgres
- postcss.config.mjs
- @radix-ui/react-dropdown-menu@^2.1.15
- @radix-ui/react-menubar@^1.1.15
- @radix-ui/react-popover@^1.1.14
- @radix-ui/react-radio-group@^1.3.7
- @radix-ui/react-switch@^1.2.5
- @radix-ui/react-toggle@^1.1.9
- tailwind-merge
- @radix-ui/react-separator@^1.1.7
- vaul@^1.1.2
- planRetentionCycle
- @radix-ui/react-scroll-area@^1.2.9
- protocolLive.test.ts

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
- `10. What this design deliberately does NOT do` --references--> `EligibilityCert`  [INFERRED]
  docs/lifecycle-integration-design.md → src/lib/gy/vendor/graveyield-sdk/accountDecoders.ts
- `3. Read strategy: per selected pool, on sheet open (recommended)` --references--> `Pool`  [INFERRED]
  docs/lifecycle-integration-design.md → src/lib/gy/types.ts
- `C. Deferred findings and owner-gated items (NOT implemented, by instruction)` --references--> `SalvageReceipt`  [INFERRED]
  GraveYield-Console-Implementation-Report.md → src/lib/gy/vendor/graveyield-sdk/accountDecoders.ts
- `Canonical SDK vendoring` --references--> `buildClaimLpProceedsIx()`  [INFERRED]
  docs/claims-integration.md → src/lib/gy/vendor/graveyield-sdk/claimsInstructions.ts

## Import Cycles
- None detected.

## Communities (125 total, 30 thin omitted)

### Community 0 - "fleetContract.ts"
Cohesion: 0.06
Nodes (69): Fleet-state ingestion — 2026-10-31 (P4.3), Client-side double gate, Console configuration, Explicit out of scope, Fleet ingestion — the Salvor Fleet view's data contract (P4.3), Operator runbook, The state machine, What the fleet actually writes (+61 more)

### Community 1 - "alerts.ts"
Cohesion: 0.08
Nodes (47): claimedDetectionAlertKey(), claimEvidenceSignalAlertKey(), d5GatedAlertKey(), D6_ALERT_DELIVERY_DEFAULTS, D6_ALERT_PRIORITIES, D6_DELIVERY_ATTEMPT_KINDS, D6_DELIVERY_STATES, D6_DELIVERY_TERMINAL_STATES (+39 more)

### Community 2 - "runner.ts"
Cohesion: 0.09
Nodes (27): D6AlertPipeline, D6ObservationConfig, D6CoordinationConfig, loadD6CoordinationConfig(), D6HealthSinkConfig, claimEvidenceFromRows(), classificationInsertFromResult(), COMPOSED_SOURCE (+19 more)

### Community 3 - "d6Runner.test.ts"
Cohesion: 0.10
Nodes (20): D6InventoryProvider, governingObsIndices(), scaledProviderWindowBudget(), D6RunCompletion, D6RunRegistration, D6WalletWriteInput, b58(), coordinationStub() (+12 more)

### Community 4 - "coordination.ts"
Cohesion: 0.09
Nodes (14): D6AdmissionDecision, D6AdmissionRequest, D6CoordinationEnv, D6CoordinationLoadResult, D6CoordinationMode, D6CoordinationPoint, D6CoordinationUnavailableError, InFlightReservation (+6 more)

### Community 5 - "widgets.tsx"
Cohesion: 0.20
Nodes (19): IconProps, InvariantCoreIcon(), LifecycleArcIcon(), MerkleProofIcon(), ProtocolPulseIcon(), SalvageExtractIcon(), SalvorRadarIcon(), SplitLedgerIcon() (+11 more)

### Community 6 - "page.tsx"
Cohesion: 0.11
Nodes (20): IndexerHealthSummary, NAV, ViewId, CHARTER_INVARIANTS, CLUSTER, CONFIG, EVENT_GENERATOR, INITIAL_EVENTS (+12 more)

### Community 7 - "ref_bun_test"
Cohesion: 0.07
Nodes (30): AckBody, dynamic, POST(), runtime, dynamic, GET(), runtime, createD6AlertStore() (+22 more)

### Community 8 - "stablePointer.ts"
Cohesion: 0.08
Nodes (37): CHECKSUM_ASSET_NAME, COMPLETENESS_STAGES, parseAssetDigest(), parsePublicationProvenance(), parseStablePointer(), PROVENANCE_ASSET_NAME, PUBLICATION_PROVENANCE_KEYS, PublicationProvenance (+29 more)

### Community 9 - "claimsD4.test.ts"
Cohesion: 0.21
Nodes (17): AMM, artifactText(), BALANCES, chain(), claimableView(), envelope(), hex(), MINT (+9 more)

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
Nodes (37): lucide-react, @radix-ui/react-dialog, react, CriteriaRow(), FILTERS, LifecycleStepper(), PoolSheet(), Row() (+29 more)

### Community 14 - "claimsD6Gate.test.ts"
Cohesion: 0.09
Nodes (34): AMM, artifactText(), assertIntermediateDeploymentState(), BALANCES, buildChain(), callRoute(), ChainOptions, claimableView() (+26 more)

### Community 15 - "overrides"
Cohesion: 0.05
Nodes (38): brace-expansion, overrides, ajv, @babel/core, baseline-browser-mapping, brace-expansion, browserslist, cross-spawn (+30 more)

### Community 16 - "claimsContract.ts"
Cohesion: 0.12
Nodes (34): CLAIMS_SINK_LEDGER_SCHEMA_VERSION, ClaimsError, DISTRIBUTION_FORMAT_VERSION, expectedClaimAmountLamports(), hex32(), isObj(), parseAndVerifyDistributionFromText(), parseDistributionArtifact() (+26 more)

### Community 17 - "d6Acceptance17x6.test.ts"
Cohesion: 0.07
Nodes (33): AMM, artifactText(), BALANCES, buildChain(), callRoute(), ChainAccountsOptions, ChainOptions, claimRecordAccount() (+25 more)

### Community 18 - "ci.yml"
Cohesion: 0.06
Nodes (35): concurrency, cancel-in-progress, group, env, BUN_VERSION, GY_TEST_DATABASE_URL, POSTGRES_DB, POSTGRES_PASSWORD (+27 more)

### Community 19 - "runD6TickOnce"
Cohesion: 0.09
Nodes (13): 1. What D6-3 adds (§18.1 PR 4 scope), D6HealthEmitter, probeStoreAvailability(), issueSharedProbes(), observationRowsFromProviderResult(), observeReadOnly(), planSharedProbeAlertsSafe(), planWalletAlertRowsSafe() (+5 more)

### Community 20 - "shell.tsx"
Cohesion: 0.15
Nodes (20): @solana/wallet-adapter-base, @solana/wallet-adapter-react, useWalletConnectGuard(), BrandMark(), NavList(), Shell(), shortAddr(), ThemeToggle() (+12 more)

### Community 21 - "watchlist.tsx"
Cohesion: 0.17
Nodes (28): AlertRow(), EventRow(), Fleet(), FleetBanner(), fmtClockMs(), SEVERITY_TONE, FaultBeaconIcon(), ViewfinderReticleIcon() (+20 more)

### Community 22 - "protocolOps.test.ts"
Cohesion: 0.19
Nodes (11): Protocol operations & transaction UX — 2026-10-31 (P4.5), ScannerConfigLive, VaultConfigLive, isRegisteredPubkey(), OracleParity, oracleParity(), reg(), specCheck() (+3 more)

### Community 23 - "claimsStablePointerResolver.ts"
Cohesion: 0.11
Nodes (31): CLAIMS_ARTIFACT_ASSET_NAME, CLAIMS_CHECKSUM_ASSET_NAME, CLAIMS_MANIFEST_ASSET_NAME, CLAIMS_MANIFEST_SCHEMA, CLAIMS_POINTER_KEYS, CLAIMS_POINTER_SCHEMA, CLAIMS_STABLE_REF_DEFAULT, CLAIMS_VERSIONED_TAG_PATTERN (+23 more)

### Community 24 - "d6Suppression.test.ts"
Cohesion: 0.11
Nodes (21): CLAIMS_ACTIONABILITY_GATE_NOTE, LastKnownGoodMembership, SALVOR_SUPPRESSION_AMBIGUOUS_NOTE, SALVOR_SUPPRESSION_NOTE, SALVOR_SUPPRESSION_UNDETERMINABLE_NOTE, SALVOR_SUPPRESSION_UNRESOLVED_HISTORY_NOTE, SuppressionDecision, AMM (+13 more)

### Community 25 - "package.json"
Cohesion: 0.08
Nodes (23): class-variance-authority@^0.7.1, @radix-ui/react-accordion@^1.2.11, @radix-ui/react-checkbox@^1.3.2, @radix-ui/react-collapsible@^1.1.11, @radix-ui/react-label@^2.1.7, @radix-ui/react-progress@^1.1.7, @radix-ui/react-tabs@^1.1.12, @radix-ui/react-toast@^1.2.14 (+15 more)

### Community 26 - "stablePointerResolver.ts"
Cohesion: 0.10
Nodes (36): Validation / rejection behaviour in the console, dynamic, GET(), runtime, unavailable(), ConsoleSnapshot, bytesToPayload(), unavailable() (+28 more)

### Community 27 - "d6Reconcile.test.ts"
Cohesion: 0.08
Nodes (35): D4 — claims artifact verification, stable pointer, and on-chain binding (2026-11-27), Environment, Production source enforcement (D4 review), Required verification before a claim is actionable, Stale/cached data is informational-only, DistributionEntry, entryForWallet(), entryProofVerifies() (+27 more)

### Community 28 - "createD6AlertDelivery"
Cohesion: 0.12
Nodes (15): createD6AlertDelivery(), alertToHealthEvent(), attemptOnChannel(), maybeWriteRecoverySummaryFn(), postJson(), processNewAlertsFn(), qualification(), raiseDeliveryFailureAlert() (+7 more)

### Community 29 - "d6-a-6-10-drill.yml"
Cohesion: 0.05
Nodes (39): concurrency, cancel-in-progress, group, env, name, runs-on, services, steps (+31 more)

### Community 30 - "d6Retention.test.ts"
Cohesion: 0.15
Nodes (6): ArchiveBatch, ArchiveWriteResult, D6_RETENTION_DEFAULTS, D6RetentionEntity, deterministicBatchId(), RetentionCandidateSet

### Community 31 - "pdas.ts"
Cohesion: 0.06
Nodes (40): @solana/web3.js, CLAIM_RECORD_SEED, ELIGIBILITY_ANCHOR_SEED, ELIGIBILITY_CERT_SEED, LAUNCH_PRICE_SEED, launchPricePda(), LP_HOLDER_POOL_SEED, lpHolderPoolVaultPda() (+32 more)

### Community 32 - "health.ts"
Cohesion: 0.12
Nodes (15): D6CoordinationHealth, D6DatabaseHealth, D6HealthDeliveryAttemptResult, D6HealthDeliveryState, D6HealthDeps, D6HealthEvent, D6HealthEventKind, D6HealthPriority (+7 more)

### Community 33 - "inventory.ts"
Cohesion: 0.10
Nodes (25): ATTESTATION_KEYS, canonicalDigest(), canonicalJsonBytes(), canonicalize(), D6_WALLET_ROLES, D6InventoryAttestation, D6InventoryDocument, D6InventoryParsed (+17 more)

### Community 34 - "Console lifecycle integration — technical design (DRAFT for owner review)"
Cohesion: 0.15
Nodes (15): 10. What this design deliberately does NOT do, 11. Test plan (defined now, executed at implementation time), 12. Implementation surface estimate (for the O4 decision), 3. Read strategy: per selected pool, on sheet open (recommended), 4. RPC commitment, endpoint, and transport, 6. Lifecycle classification truth table, 7.1 Account absence, 7.2 RPC failures and partial reads (+7 more)

### Community 35 - "accountDecoders.ts"
Cohesion: 0.17
Nodes (24): 2. Canonical SDK usage (no console-side derivation), assertDiscriminator(), decodeClaimRecord(), decodeEligibilityAnchor(), decodeEligibilityCert(), decodeLaunchPrice(), decodePoolRegistry(), decodeSalvageReceipt() (+16 more)

### Community 36 - "dependencies"
Cohesion: 0.07
Nodes (29): dependencies, clsx@^2.1.1, lucide-react@^0.525.0, @radix-ui/react-avatar@^1.1.10, @radix-ui/react-context-menu@^2.2.15, @radix-ui/react-dialog@^1.1.14, @radix-ui/react-navigation-menu@^1.2.13, @radix-ui/react-select@^2.2.5 (+21 more)

### Community 37 - "classify.ts"
Cohesion: 0.21
Nodes (12): authoritativeCapable(), composeClassification(), D6_CLASSIFICATION_VALUES, D6Classification, D6ClassificationResult, D6InventoryFact, D6ScopeExclusion, D6AlertSignal (+4 more)

### Community 38 - "claimsTransport.ts"
Cohesion: 0.13
Nodes (31): WalletClaimState, ArtifactState, asCachedClaimsDisplay(), CLAIMS_REASON_CODES, claimsStaleReason(), effectiveClaimsState(), hydrateClaimsPayload(), hydrateClaimsPayloadInner() (+23 more)

### Community 39 - "claimsSource.ts"
Cohesion: 0.11
Nodes (27): Privacy, DistributionArtifact, DistributionPublic, publicDistribution(), ClaimsActionabilityGate, claimsBytesToPayload(), unavailable(), ClaimsResolution (+19 more)

### Community 40 - "rpc.ts"
Cohesion: 0.13
Nodes (14): D6Cluster, assertSlot(), D6BatchResponse, D6RpcError, D6RpcFailureKind, D6SingleResponse, decodeAccountJson(), httpRpcAdapter() (+6 more)

### Community 41 - "ownerCommit.ts"
Cohesion: 0.09
Nodes (16): D6InventoryParseResult, D6ApprovedVersionHistory, D6ApprovingReview, D6CommitInfo, D6CommitVerification, D6DecisionRecordResolution, D6HistoryVersionFailure, D6InventoryVerificationConfig (+8 more)

### Community 42 - "stablePointerResolver.test.ts"
Cohesion: 0.12
Nodes (20): buildStablePointer(), sha256Hex(), DEFAULT_MAX_JSON_BYTES, artifactBytes(), assetUrl(), bytesResponse(), checksumBytesFor(), deps() (+12 more)

### Community 43 - "generate-fixture.ts"
Cohesion: 0.10
Nodes (12): a, b, digest, enrichments, indexerCheckout, NOW_MS, outPath, snap (+4 more)

### Community 44 - "observation.ts"
Cohesion: 0.13
Nodes (22): D6-3 — PostgreSQL persistence, scheduling/coordination, health monitoring, retention/archival — 2026-12-02 (GY-D6-SPEC-002 v1.16-draft §12/§13/§19, §18.1 "PR 4"; GY-D6-ODR-001 v1.4), D6EventDeliveryQualification, D6GenesisCheck, D6IndependenceQualification, D6ProviderRole, applyValidations(), baseObservation(), D6_REASON_CODES (+14 more)

### Community 45 - "graphify.yml"
Cohesion: 0.09
Nodes (21): permissions, runs-on, steps, concurrency, cancel-in-progress, group, jobs, build-graph (+13 more)

### Community 46 - "config.ts"
Cohesion: 0.11
Nodes (26): classify(), D6_CLUSTERS, D6_GENESIS_HASH_TABLE, D6_HEAD_LAG_TOLERANCE_SLOTS, D6ConfigError, D6ConfigErrorKind, D6ConfigLoadResult, fail() (+18 more)

### Community 47 - "identity.ts"
Cohesion: 0.20
Nodes (11): D4. Delivery pipeline (mechanisms 1–3 and 5) — at-least-once, bindIdentityToScope(), D6GenesisStatus, D6InventoryScope, D6ProviderQualification, D6ScopeBindingResult, D6UpstreamDisclosure, isRetiredGraveVaultProgramId() (+3 more)

### Community 48 - "eligibilityHonesty.test.ts"
Cohesion: 0.33
Nodes (9): Eligibility visualization honesty — 2026-10-31 (P4.2: audit D5/D6), asCachedDisplay(), effectiveTransportState(), resolveDisplayPayload(), artifactBytes(), artifactJson(), c6(), D6_POOL (+1 more)

### Community 49 - "snapshotContract.ts"
Cohesion: 0.06
Nodes (56): Snapshot contract v2 adoption — 2026-11-21 (D-01 M1-sourcing extension, strict v2-only), Console snapshot contract — schemaVersion 2 (D-01 M1-sourcing extension), Counts consistency (drift is a rejection), Producer/consumer lockstep (cross-repo mechanism), Regenerating a v1 artifact (operator path), Rollout / deployment order (no v2 into a v1-only console), The artifact (schemaVersion 2), Version policy — strict v2-only (explicit decision) (+48 more)

### Community 50 - "compilerOptions"
Cohesion: 0.10
Nodes (19): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+11 more)

### Community 51 - "components.json"
Cohesion: 0.11
Nodes (17): aliases, components, hooks, lib, ui, utils, iconLibrary, rsc (+9 more)

### Community 53 - "watchlist.ts"
Cohesion: 0.09
Nodes (24): D6WatchlistAlert, D6WatchlistClaimEvidence, D6WatchlistDeliveryVisibility, D6WatchlistEntry, D6WatchlistInventoryVersion, D6WatchlistReader, D6WatchlistReaderOptions, D6WatchlistReconciliationEvidence (+16 more)

### Community 54 - "txPrepare.test.ts"
Cohesion: 0.06
Nodes (48): WalletClaimCard(), PreparedClaimInstruction, ALL_EVENTS, Edge, PATHS, run(), base64Of(), FEE_PAYER (+40 more)

### Community 55 - "suppression.ts"
Cohesion: 0.10
Nodes (27): D6_COMPLETENESS_ATTESTATION_TEXT, INVENTORY_SCHEMA_ID, D6InventoryVersionRecord, InventoryRejectionCode, D6_INVENTORY_DEFAULT_DECISION_RECORD_REPO, D6_INVENTORY_DEFAULT_FRESHNESS_DAYS, D6_INVENTORY_DEFAULT_PATH, D6_INVENTORY_DEFAULT_REPO (+19 more)

### Community 56 - "retention.ts"
Cohesion: 0.18
Nodes (10): ArchiveManifest, ArchiveManifestLine, D6_RETENTION_ORDER, D6RetentionConfig, D6RetentionResult, REDACTION_RULES, REDACTIONS, screenForSecrets() (+2 more)

### Community 57 - "updates"
Cohesion: 0.12
Nodes (15): npm-security, applies-to, patterns, day, interval, time, timezone, updates (+7 more)

### Community 58 - "B. Implemented corrections"
Cohesion: 0.20
Nodes (10): B.1 — A1 (audit finding 5.1) [HIGH] — pool token orientation, B.3 — A3 (audit finding 5.10) [LOW] — criteriaOf hardening, B.4 — A4 (audit finding 5.9) [LOW] — vault instruction reference, B.5 — A5 (audit finding 5.13) [LOW] — score presentation, B.6 — A6 (audit finding 5.7) [LOW] — global footer, B.7 — B1 (audit finding 5.4) [MEDIUM] — unified RPC configuration, B.8 — B2 (audit finding 5.5) [MEDIUM] — genesis-hash cluster verification, B.9 Modification summary (+2 more)

### Community 59 - "d6AlertsPg.test.ts"
Cohesion: 0.15
Nodes (3): absenceRpc(), b58(), wallet()

### Community 60 - "SnapshotMerkleTree"
Cohesion: 0.22
Nodes (6): compareBytes(), computeLeaf(), hashPair(), HolderEntry, SnapshotMerkleTree, verifyMerkleProof()

### Community 61 - "devDependencies"
Cohesion: 0.13
Nodes (15): devDependencies, bun-types@^1.3.4, eslint@^9, @tailwindcss/postcss@^4, tw-animate-css@^1.3.5, @types/react@^19, @types/react-dom@^19, typescript@^5 (+7 more)

### Community 62 - "D6-4 — Alerts, Delivery, Escalation, and Audit Visibility (§18.1 PR 5)"
Cohesion: 0.14
Nodes (13): Console suppression + watchlist UI (D6-5, §18.1 PR 6), D1. What D6-4 adds (§18.1 PR 5 scope), D2. §12.5 alert generation, priorities, dedup, D3. §12.8 event-delivery state machine (§17.18), D5. Machine vs. human acknowledgment, D6-4 — Alerts, Delivery, Escalation, and Audit Visibility (§18.1 PR 5), D6. Missing owner inputs and unqualified capabilities (fail closed, named), D7. Tests (+5 more)

### Community 63 - ".processBatch"
Cohesion: 0.30
Nodes (6): createD6RetentionExecutor(), batchAlreadyArchivedAndVerified(), hasUnresolvedPublishIntent(), logAction(), persistedArchiveRef(), D6RetentionExecutorDeps

### Community 64 - "ClaimRecord"
Cohesion: 0.15
Nodes (12): Canonical SDK vendoring, Claims flow (operator), Env configuration, LP Claims integration (P4.4) — runbook and contract, State vocabulary (normative), What the console still refuses to do, Deliberately out of scope (unchanged by P4.5), The honesty rules (each test-pinned) (+4 more)

### Community 65 - "[Unreleased]"
Cohesion: 0.09
Nodes (22): Build + reliability — 2026-10-25 (Phase 1: type gate enforced, first CI, template cleanup), Changelog, D6-1 — claims route wiring correction behind the actionability gate — 2026-12-01 (GY-D6-SPEC-002 v1.15 §14.5, GY-D6-ODR-001 v1.3), D6-2 — read-only claim-observation service, identity binding, and claim-state classification — 2026-12-02 (GY-D6-SPEC-002 v1.16-draft §8/§9/§10/§11, §18.1 "PR 3"; GY-D6-ODR-001 v1.4), D6-3 corrections round — PR #21 review findings — 2026-12-02 (same branch, same PR; reviewed head `4a727c8` preserved), D6-3 final correction round 2 — PR #21 review findings 3 — 2026-12-02 (same branch, same PR; prior heads untouched), D6-3 final corrections round — PR #21 review findings 2 — 2026-12-02 (same branch, same PR; head `19bbdf2` untouched), D6-3 retention archive-recovery corrections — third review round — 2026-12-02 (same branch, same PR; prior heads untouched) (+14 more)

### Community 66 - "d6Classify.test.ts"
Cohesion: 0.11
Nodes (17): D6RecordValidation, AMM, APPROVED, compose(), independenceRecordFixture(), LP_MINT, pk(), POOL (+9 more)

### Community 68 - "PoolRegistry"
Cohesion: 0.23
Nodes (20): LP Claims integration — 2026-10-31 (P4.4), Data planes, 1. Account set and fact ownership, 5.1 Explicit account-read model (no nullable reads), 5.2 Lifecycle states, 5.3 Deterministic classification (first match wins), 5.4 Epoch progress (separate from the lifecycle state), 5.5 Canonical-state mapping notes (checked against the protocol docs) (+12 more)

### Community 70 - "D6Rpc"
Cohesion: 0.13
Nodes (11): 1. What D6-2 is, 2. Read-only guarantees (§16.1), 3. Missing owner inputs (fail closed), 4. Documented deviations (reported, not silent), 5. What D6-2 does NOT do, 7. Corrections round (PR #21 review findings, 2026-12-02), D6 Monitoring — Observation Service (D6-2), verifyProviderGenesis() (+3 more)

### Community 71 - "createGitHubOwnerCommitSource"
Cohesion: 0.28
Nodes (6): createGitHubOwnerCommitSource(), getCommitDetail(), getJsonAllPages(), getJsonWithRes(), nextPageUrl(), VerificationUnavailableError

### Community 72 - "createD6HealthEmitter"
Cohesion: 0.13
Nodes (4): createD6HealthEmitter(), payloadFor(), postJson(), unqualifiedSpool()

### Community 73 - "claims/route.ts"
Cohesion: 0.11
Nodes (32): Security review & hardening — 2026-10-31 (full regression + security pass), dynamic, GET(), resolveLoopbackHttpBase(), runtime, canonicalQueryWallet(), RegistryFacts, WalletClaimInput (+24 more)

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
Cohesion: 0.17
Nodes (8): D6_CRITICAL_ACK_TIMEOUT_MS, D6AlertRecord, D6AlertTransitionRequest, D6DeliveryState, D6DeliveryStateHistoryEntry, D6IndependenceRecord, insertOne(), nowAt()

### Community 78 - "protocol.tsx"
Cohesion: 0.23
Nodes (12): ALL_ERRORS, PDAS, Protocol(), SCANNER_ERRORS, SCANNER_IX, VAULT_ERRORS, VAULT_IX, Tabs() (+4 more)

### Community 79 - "2. Step-by-Step Owner Staging Procedure"
Cohesion: 0.25
Nodes (7): 1. Preserved Governance Invariants, 2. Step-by-Step Owner Staging Procedure, D6 Owner Activation Input Staging Runbook (Track 2 / B2), Step A — Emit Non-Authoritative Staging Templates Locally, Step B — Populate Owner-Supplied Values & Compute Canonical SHA-256 Digest, Step C — Validate Complete Staged Pair (Fail-Closed), Step D — Owner-Verified Commit of `config/d6/salvor-inventory.v1.json`

### Community 80 - "d6-a-6-10-local-fork-drill.ts"
Cohesion: 0.36
Nodes (10): deriveObservationPdas(), deterministicPubkey(), DrillManifest, encodeClaimRecord(), encodePoolRegistry(), main(), prepareAccounts(), validatorAccountJson() (+2 more)

### Community 81 - "estimator.ts"
Cohesion: 0.17
Nodes (13): B.2 — A2 (audit finding 5.11) [LOW] — estimator input orientation, EconomicEstimate, estimateSalvageEconomics(), EstimatorConfigInputs, EstimatorCostInputs, EstimatorPoolInputs, reject(), CONFIG (+5 more)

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
Cohesion: 0.17
Nodes (24): Hygiene + honesty — 2026-10-30 (P4.1 Step 0: audit remediation, owner-approved), GraveYieldConsole(), Claims(), ClaimsBanner(), epochLabel(), FactRow(), rootsMatch(), STATE_META (+16 more)

### Community 87 - "GraveYield — Salvage Console"
Cohesion: 0.25
Nodes (8): Getting started, GraveYield — Salvage Console, Project structure, Real wallet, honest per-view data, Related repositories, Salvage, briefly, Status, Tech stack

### Community 88 - "tailwindcss"
Cohesion: 0.33
Nodes (5): tailwindcss-animate@^1.0.7, tailwindcss@^4, tailwindcss, tailwindcss-animate, config

### Community 89 - "Snapshot artifact transport (P4.1 Step 1)"
Cohesion: 0.22
Nodes (9): Defense in depth, Explicitly out of scope (Step 1), Operator runbook, Refresh semantics, Snapshot artifact transport (P4.1 Step 1), Sources, The four artifact states, The question this answers (+1 more)

### Community 92 - "D6EventSpool"
Cohesion: 0.29
Nodes (3): D6AlertDeliveryDeps, D6EventSpool, D6IndependenceResolver

### Community 93 - "D6-1 — route wiring correction and actionability gate (2026-12-01)"
Cohesion: 0.33
Nodes (6): D6-1 — route wiring correction and actionability gate (2026-12-01), D6-F01 — the stable-pointer source was unreachable through the route, Not delivered by D6-1 (tracked, not forgotten), Release conditions, The actionability gate — `GY_CLAIMS_ACTIONABILITY_GATE`, Verification

### Community 94 - "10. Retention archive-recovery corrections (third review round, PR #21, 2026-12-02)"
Cohesion: 0.33
Nodes (4): 10. Retention archive-recovery corrections (third review round, PR #21, 2026-12-02), ArchiveDestination, buildArchiveBatch(), redactArchiveRow()

### Community 96 - "protocolLive.ts"
Cohesion: 0.18
Nodes (20): P2.3 — LP-claim fixes, telemetry RPC override, MWA first-click UX, NS-3 parity & vendored SDK refresh — 2026-12-25 (`fix/p2-3-console-hardening`), asNonNegativeInt(), b64ToBytes(), base58Encode(), decodeScannerConfigLive(), decodeVaultConfigLive(), EpochInfoValue, fetchEpochTelemetry() (+12 more)

### Community 98 - "buildInventoryChain"
Cohesion: 0.50
Nodes (4): buildInventoryChain(), b64(), serveInventory(), pk()

### Community 101 - "D6 Monitoring — Persistence, Scheduling, Health, Retention (D6-3)"
Cohesion: 0.25
Nodes (8): 2. Concurrency guarantees and their honest limits, 3. Health monitoring (D6-4 boundary respected), 4. Retention and archival, 5. Missing owner inputs (fail closed, named — never invented), 6. Tests, 8. Final corrections round (PR #21 review findings 2, 2026-12-02), 9. Final correction round 2 (PR #21 review findings 3, 2026-12-02), D6 Monitoring — Persistence, Scheduling, Health, Retention (D6-3)

### Community 102 - "sdkVendored.test.ts"
Cohesion: 0.09
Nodes (19): preparedInstruction(), PROGRAM_IDS, BYTE_PINS, VENDOR, writer(), buildClaimLpProceedsIx(), metaReadOnly(), metaSigner() (+11 more)

### Community 109 - "resolveSnapshotViaStablePointer"
Cohesion: 0.42
Nodes (9): cancelQuietly(), errText(), isAbort(), isTransportPayload(), resolveSnapshotViaStablePointer(), fetchApiJson(), fetchAssetBytes(), readBodyUnderCap() (+1 more)

### Community 128 - "protocolLive.test.ts"
Cohesion: 0.47
Nodes (5): DEFAULT_DEVNET_RPC_HOST, PROTOCOL_CONFIG_DISCRIMINATOR, buildScannerConfig(), buildVaultConfig(), putPubkey()

## Knowledge Gaps
- **30 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@solana/web3.js` connect `pdas.ts` to `claimsD4.test.ts`, `use-toast.ts`, `d6Observation.test.ts`, `claimsD6Gate.test.ts`, `claimsContract.ts`, `d6Acceptance17x6.test.ts`, `d6Suppression.test.ts`, `package.json`, `d6Reconcile.test.ts`, `inventory.ts`, `accountDecoders.ts`, `dependencies`, `claimsTransport.ts`, `claimsSource.ts`, `ownerCommit.ts`, `config.ts`, `identity.ts`, `txPrepare.test.ts`, `suppression.ts`, `SnapshotMerkleTree`, `d6Classify.test.ts`, `claims/route.ts`, `d6-a-6-10-local-fork-drill.ts`, `sdkVendored.test.ts`, `protocolLive.test.ts`?**
  _High betweenness centrality (0.137) - this node is a cross-community bridge._
- **Are the 13 inferred relationships involving `runD6TickOnce()` (e.g. with `.admitRun()` and `.releaseRun()`) actually correct?**
  _`runD6TickOnce()` has 13 INFERRED edges - model-reasoned connections that need verification._
- **Should `fleetContract.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05809802012333658 - nodes in this community are weakly interconnected._
- **Why does `overrides` connect `overrides` to `package.json`?**
  _High betweenness centrality (0.042) - this node is a cross-community bridge._
- **Should `alerts.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07547169811320754 - nodes in this community are weakly interconnected._
- **Why does `react` connect `graveyard.tsx` to `widgets.tsx`, `page.tsx`, `use-toast.ts`, `shell.tsx`, `watchlist.tsx`, `package.json`, `dependencies`, `protocol.tsx`, `claims.tsx`?**
  _High betweenness centrality (0.036) - this node is a cross-community bridge._
- **Should `runner.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.08858858858858859 - nodes in this community are weakly interconnected._