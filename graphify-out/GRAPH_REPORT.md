# Graph Report - graveyield-console  (2026-12-26)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 2430 nodes · 5365 edges · 129 communities (102 shown, 27 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 276 edges (avg confidence: 0.92)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `17a94064`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- fleetContract.ts
- alerts.ts
- runner.ts
- d6Runner.test.ts
- d6HealthCoordination.test.ts
- protocol.tsx
- page.tsx
- store.ts
- stablePointerResolver.ts
- txPrepare.test.ts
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
- fleet.tsx
- D4 — claims artifact verification, stable pointer, and on-chain binding (2026-11-27)
- claimsStablePointerResolver.ts
- d6Suppression.test.ts
- package.json
- snapshotTransport.test.ts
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
- claims/route.ts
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
- snapshotTransport.ts
- snapshotContract.ts
- compilerOptions
- components.json
- createLocalOnlyCoordination
- watchlistDisplay.ts
- machine.ts
- suppression.ts
- sdkVendored.test.ts
- updates
- Fleet ingestion — the Salvor Fleet view's data contract (P4.3)
- ref_bun_test
- SnapshotMerkleTree
- devDependencies
- D6-4 — Alerts, Delivery, Escalation, and Audit Visibility (§18.1 PR 5)
- .processBatch
- PoolRegistry
- claims.tsx
- d6Classify.test.ts
- BorshReader
- claimsD4.test.ts
- D6AlertDeliveryEngine
- D6Rpc
- createGitHubOwnerCommitSource
- createD6HealthEmitter
- claimsOnchain.ts
- Snapshot stable-pointer resolution — Console-side production contract
- next.config.ts
- errors.ts
- d6AlertDelivery.test.ts
- Committed snapshot fixture — provenance
- 2. Step-by-Step Owner Staging Procedure
- d6-a-6-10-local-fork-drill.ts
- estimator.ts
- d6AlertsPg.test.ts
- eslint.config.mjs
- scripts
- protocolOps.test.ts
- embla-carousel-react@^8.6.0
- D6CoordinationPoint
- tailwindcss
- Snapshot artifact transport (P4.1 Step 1)
- @radix-ui/react-hover-card@^1.1.14
- @radix-ui/react-aspect-ratio@^1.1.7
- D6EventSpool
- D6AlertStore
- protocolLive.ts
- input-otp@^1.4.2
- [Unreleased]
- postcss@^8.5.31
- BorshWriter
- memoryArchive
- @radix-ui/react-slider
- D6 Monitoring — Persistence, Scheduling, Health, Retention (D6-3)
- B. Implemented corrections
- sonner@^2.0.6
- protocolLive.test.ts
- toast.tsx
- Console snapshot contract — schemaVersion 2 (D-01 M1-sourcing extension)
- resolveSnapshotViaStablePointer
- @radix-ui/react-toggle-group@^1.1.10
- providers.tsx
- @radix-ui/react-alert-dialog@^1.1.14
- watchlist.ts
- postcss.config.mjs
- @radix-ui/react-dropdown-menu@^2.1.15
- ref_node_crypto
- GraveYield Console — Phase 2 Implementation Report
- layout.tsx
- D6-1 — route wiring correction and actionability gate (2026-12-01)
- clsx
- @radix-ui/react-avatar@^1.1.10
- @radix-ui/react-separator@^1.1.7
- @radix-ui/react-collapsible@^1.1.11
- @radix-ui/react-context-menu@^2.2.15
- @radix-ui/react-select@^2.2.5
- @radix-ui/react-scroll-area@^1.2.9
- @radix-ui/react-slot
- @radix-ui/react-toast
- react-dom
- react-hook-form@^7.60.0

## God Nodes (most connected - your core abstractions)
1. `cn()` - 72 edges
2. `PoolSheet()` - 36 edges
3. `runD6TickOnce()` - 34 edges
4. `overrides` - 34 edges
5. `@solana/web3.js` - 34 edges
6. `Protocol()` - 26 edges
7. `ToneBadge()` - 25 edges
8. `Claims()` - 25 edges
9. `Fleet()` - 24 edges
10. `react` - 24 edges

## Surprising Connections (you probably didn't know these)
- `3. Read strategy: per selected pool, on sheet open (recommended)` --references--> `Pool`  [INFERRED]
  docs/lifecycle-integration-design.md → src/lib/gy/types.ts
- `C. Deferred findings and owner-gated items (NOT implemented, by instruction)` --references--> `SalvageReceipt`  [INFERRED]
  GraveYield-Console-Implementation-Report.md → src/lib/gy/vendor/graveyield-sdk/accountDecoders.ts
- `Producer/consumer lockstep (cross-repo mechanism)` --references--> `SnapshotError`  [INFERRED]
  docs/snapshot-contract.md → src/lib/gy/snapshotContract.ts
- `WSOL sourcing semantics (the v2 addition, D-01 / GY-M1-ODR-001 §3)` --references--> `SnapshotError`  [INFERRED]
  docs/snapshot-contract.md → src/lib/gy/snapshotContract.ts
- `Client-side double gate` --references--> `hydrateFleetPayload()`  [INFERRED]
  docs/fleet-ingestion.md → src/lib/gy/fleetTransport.ts

## Import Cycles
- None detected.

## Communities (129 total, 27 thin omitted)

### Community 0 - "fleetContract.ts"
Cohesion: 0.05
Nodes (73): Fleet-state ingestion — 2026-10-31 (P4.3), dynamic, GET(), runtime, dynamic, GET(), runtime, FLEET_ALERT_SEVERITIES (+65 more)

### Community 1 - "alerts.ts"
Cohesion: 0.07
Nodes (48): claimedDetectionAlertKey(), claimEvidenceSignalAlertKey(), d5GatedAlertKey(), D6_ALERT_DELIVERY_DEFAULTS, D6_ALERT_PRIORITIES, D6_DELIVERY_ATTEMPT_KINDS, D6_DELIVERY_STATES, D6_DELIVERY_TERMINAL_STATES (+40 more)

### Community 2 - "runner.ts"
Cohesion: 0.14
Nodes (19): planLatencyBudgetAlert(), D6InventoryFact, D6ObservationConfig, D6CoordinationConfig, claimEvidenceFromRows(), classificationInsertFromResult(), COMPOSED_SOURCE, composedSource() (+11 more)

### Community 3 - "d6Runner.test.ts"
Cohesion: 0.11
Nodes (19): governingObsIndices(), scaledProviderWindowBudget(), D6RunCompletion, D6RunRegistration, D6WalletWriteInput, b58(), coordinationStub(), deps() (+11 more)

### Community 4 - "d6HealthCoordination.test.ts"
Cohesion: 0.09
Nodes (19): D6AdmissionDecision, D6AdmissionRequest, D6CoordinationEnv, D6CoordinationLoadResult, D6CoordinationMode, D6CoordinationUnavailableError, InFlightReservation, loadD6CoordinationConfig() (+11 more)

### Community 5 - "protocol.tsx"
Cohesion: 0.12
Nodes (35): FaultBeaconIcon(), IconProps, InvariantCoreIcon(), LifecycleArcIcon(), MerkleProofIcon(), ProtocolPulseIcon(), SalvageExtractIcon(), SalvorRadarIcon() (+27 more)

### Community 6 - "page.tsx"
Cohesion: 0.10
Nodes (26): Hygiene + honesty — 2026-10-30 (P4.1 Step 0: audit remediation, owner-approved), GraveYieldConsole(), IndexerHealthSummary, NAV, NavList(), Shell(), ViewId, CHARTER_INVARIANTS (+18 more)

### Community 7 - "store.ts"
Cohesion: 0.11
Nodes (15): D6_MIGRATIONS, D6Migration, D6ClassificationInsert, D6ObservationInsert, D6StoreError, D6StoreOptions, D6TransitionCandidate, D6TransitionRefusal (+7 more)

### Community 8 - "stablePointerResolver.ts"
Cohesion: 0.09
Nodes (39): buildStablePointer(), CHECKSUM_ASSET_NAME, COMPLETENESS_STAGES, parseAssetDigest(), parsePublicationProvenance(), parseStablePointer(), PROVENANCE_ASSET_NAME, PUBLICATION_PROVENANCE_KEYS (+31 more)

### Community 9 - "txPrepare.test.ts"
Cohesion: 0.14
Nodes (20): base64Of(), FEE_PAYER, HOLDER, makePreparedValid(), PDA, VAULT_PROGRAM, blockhashExpired(), buildClaimTransaction() (+12 more)

### Community 10 - "with"
Cohesion: 0.05
Nodes (40): concurrency, cancel-in-progress, group, defaults, if, runs-on, steps, run (+32 more)

### Community 11 - "use-toast.ts"
Cohesion: 0.15
Nodes (18): ToastActionElement, ToastProps, Action, ActionType, actionTypes, addToRemoveQueue(), dispatch(), genId() (+10 more)

### Community 12 - "d6Observation.test.ts"
Cohesion: 0.10
Nodes (23): D6_GENESIS_HASH_TABLE, D6AccountView, acct(), AMM, baseEnv(), defaultScript(), encodePoolRegistry(), encodePoolRegistryBase() (+15 more)

### Community 13 - "graveyard.tsx"
Cohesion: 0.11
Nodes (35): @radix-ui/react-dialog, CriteriaRow(), FILTERS, LifecycleStepper(), PoolSheet(), Row(), SheetSectionTitle(), SortKey (+27 more)

### Community 14 - "claimsD6Gate.test.ts"
Cohesion: 0.09
Nodes (35): AMM, artifactText(), assertIntermediateDeploymentState(), BALANCES, buildChain(), callRoute(), ChainOptions, claimableView() (+27 more)

### Community 15 - "overrides"
Cohesion: 0.05
Nodes (38): brace-expansion, overrides, ajv, @babel/core, baseline-browser-mapping, brace-expansion, browserslist, cross-spawn (+30 more)

### Community 16 - "claimsContract.ts"
Cohesion: 0.11
Nodes (37): CLAIMS_SINK_LEDGER_SCHEMA_VERSION, ClaimsError, DISTRIBUTION_FORMAT_VERSION, expectedClaimAmountLamports(), hex32(), isObj(), parseAndVerifyDistributionFromText(), parseDistributionArtifact() (+29 more)

### Community 17 - "d6Acceptance17x6.test.ts"
Cohesion: 0.06
Nodes (38): RegistryFacts, ChainAccountsOptions, AMM, artifactText(), BALANCES, buildChain(), buildInventoryChain(), b64() (+30 more)

### Community 18 - "ci.yml"
Cohesion: 0.06
Nodes (35): concurrency, cancel-in-progress, group, env, BUN_VERSION, GY_TEST_DATABASE_URL, POSTGRES_DB, POSTGRES_PASSWORD (+27 more)

### Community 19 - "runD6TickOnce"
Cohesion: 0.08
Nodes (15): 1. What D6-3 adds (§18.1 PR 4 scope), authoritativeCapable(), composeClassification(), D6HealthEmitter, probeStoreAvailability(), coordinationHealthFromVisibility(), issueSharedProbes(), observationRowsFromProviderResult() (+7 more)

### Community 20 - "shell.tsx"
Cohesion: 0.12
Nodes (20): lucide-react, react, @solana/wallet-adapter-base, @solana/wallet-adapter-react, useWalletConnectGuard(), BrandMark(), shortAddr(), ThemeToggle() (+12 more)

### Community 21 - "fleet.tsx"
Cohesion: 0.16
Nodes (33): AlertRow(), BOT_ROLE_ICON, DeployPreflightPanel(), EventRow(), Fleet(), FLEET_DEPLOY_GAS_LABEL, FleetBanner(), fmtClockMs() (+25 more)

### Community 22 - "D4 — claims artifact verification, stable pointer, and on-chain binding (2026-11-27)"
Cohesion: 0.40
Nodes (5): D4 — claims artifact verification, stable pointer, and on-chain binding (2026-11-27), Environment, Production source enforcement (D4 review), Required verification before a claim is actionable, Stale/cached data is informational-only

### Community 23 - "claimsStablePointerResolver.ts"
Cohesion: 0.12
Nodes (27): CLAIMS_ARTIFACT_ASSET_NAME, CLAIMS_CHECKSUM_ASSET_NAME, CLAIMS_MANIFEST_ASSET_NAME, CLAIMS_MANIFEST_SCHEMA, CLAIMS_POINTER_KEYS, CLAIMS_STABLE_REF_DEFAULT, CLAIMS_VERSIONED_TAG_PATTERN, ClaimsManifest (+19 more)

### Community 24 - "d6Suppression.test.ts"
Cohesion: 0.11
Nodes (20): LastKnownGoodMembership, SALVOR_SUPPRESSION_AMBIGUOUS_NOTE, SALVOR_SUPPRESSION_NOTE, SALVOR_SUPPRESSION_UNDETERMINABLE_NOTE, SALVOR_SUPPRESSION_UNRESOLVED_HISTORY_NOTE, SuppressionDecision, AMM, buildHistory() (+12 more)

### Community 25 - "package.json"
Cohesion: 0.08
Nodes (23): class-variance-authority@^0.7.1, cmdk@^1.1.1, @radix-ui/react-accordion@^1.2.11, @radix-ui/react-navigation-menu@^1.2.13, @radix-ui/react-tabs@^1.1.12, @radix-ui/react-tooltip@^1.2.7, recharts@^2.15.4, sharp@^0.35.5 (+15 more)

### Community 26 - "snapshotTransport.test.ts"
Cohesion: 0.11
Nodes (21): dynamic, GET(), runtime, SNAPSHOT_CLOCK_SKEW_TOLERANCE_MS, DEFAULT_FETCH_TIMEOUT_MS, DEFAULT_MAX_ARTIFACT_BYTES, errText(), redactUrlForDisplay() (+13 more)

### Community 27 - "d6Reconcile.test.ts"
Cohesion: 0.09
Nodes (29): DistributionEntry, entryForWallet(), ClaimsSourceDeps, ClaimsSourceEnv, ClaimsResolverEnv, D6ArtifactReconciliationStatus, D6D5AcceptanceResolver, d6ReconciliationFromTransport() (+21 more)

### Community 28 - "createD6AlertDelivery"
Cohesion: 0.27
Nodes (9): createD6AlertDelivery(), alertToHealthEvent(), attemptOnChannel(), maybeWriteRecoverySummaryFn(), postJson(), processNewAlertsFn(), qualification(), raiseDeliveryFailureAlert() (+1 more)

### Community 29 - "d6-a-6-10-drill.yml"
Cohesion: 0.05
Nodes (39): concurrency, cancel-in-progress, group, env, name, runs-on, services, steps (+31 more)

### Community 30 - "d6Retention.test.ts"
Cohesion: 0.07
Nodes (22): 10. Retention archive-recovery corrections (third review round, PR #21, 2026-12-02), ArchiveBatch, ArchiveDestination, ArchiveManifest, ArchiveManifestLine, ArchiveWriteResult, buildArchiveBatch(), D6_RETENTION_DEFAULTS (+14 more)

### Community 31 - "pdas.ts"
Cohesion: 0.06
Nodes (38): @solana/web3.js, CLAIM_RECORD_SEED, ELIGIBILITY_ANCHOR_SEED, ELIGIBILITY_CERT_SEED, LAUNCH_PRICE_SEED, launchPricePda(), LP_HOLDER_POOL_SEED, lpHolderPoolVaultPda() (+30 more)

### Community 32 - "health.ts"
Cohesion: 0.12
Nodes (15): D6CoordinationHealth, D6DatabaseHealth, D6HealthDeliveryAttemptResult, D6HealthDeliveryState, D6HealthDeps, D6HealthEvent, D6HealthEventKind, D6HealthPriority (+7 more)

### Community 33 - "inventory.ts"
Cohesion: 0.11
Nodes (23): ATTESTATION_KEYS, D6_WALLET_ROLES, D6InventoryAttestation, D6InventoryDocument, D6InventoryParsed, D6InventoryRejection, D6InventoryRejectionCode, D6InventoryScope (+15 more)

### Community 34 - "Console lifecycle integration — technical design (DRAFT for owner review)"
Cohesion: 0.12
Nodes (24): 10. What this design deliberately does NOT do, 11. Test plan (defined now, executed at implementation time), 12. Implementation surface estimate (for the O4 decision), 3. Read strategy: per selected pool, on sheet open (recommended), 4. RPC commitment, endpoint, and transport, 5.1 Explicit account-read model (no nullable reads), 5.2 Lifecycle states, 5.3 Deterministic classification (first match wins) (+16 more)

### Community 35 - "accountDecoders.ts"
Cohesion: 0.16
Nodes (28): 1. Account set and fact ownership, 2. Canonical SDK usage (no console-side derivation), 7.3 Malformed, incorrectly owned, or misidentified accounts, D. Lifecycle technical design (design only — NOT implemented), assertDiscriminator(), decodeEligibilityAnchor(), decodeEligibilityCert(), decodeLaunchPrice() (+20 more)

### Community 36 - "dependencies"
Cohesion: 0.07
Nodes (29): dependencies, lucide-react@^0.525.0, next-themes@^0.4.6, @radix-ui/react-checkbox@^1.3.2, @radix-ui/react-dialog@^1.1.14, @radix-ui/react-label@^2.1.7, @radix-ui/react-menubar@^1.1.15, @radix-ui/react-popover@^1.1.14 (+21 more)

### Community 37 - "claims/route.ts"
Cohesion: 0.15
Nodes (19): Security review & hardening — 2026-10-31 (full regression + security pass), dynamic, GET(), resolveLoopbackHttpBase(), runtime, canonicalQueryWallet(), preparedInstruction(), WalletClaimInput (+11 more)

### Community 38 - "claimsTransport.ts"
Cohesion: 0.14
Nodes (29): PreparedClaimInstruction, WalletClaimRecord, WalletClaimState, ClaimsOnchainRead, ArtifactState, asCachedClaimsDisplay(), CLAIMS_REASON_CODES, ClaimsOnchain (+21 more)

### Community 39 - "claimsSource.ts"
Cohesion: 0.09
Nodes (33): D6-1 — claims route wiring correction behind the actionability gate — 2026-12-01 (GY-D6-SPEC-002 v1.15 §14.5, GY-D6-ODR-001 v1.3), Privacy, DistributionArtifact, DistributionPublic, publicDistribution(), ClaimsActionabilityGate, claimsBytesToPayload(), unavailable() (+25 more)

### Community 40 - "rpc.ts"
Cohesion: 0.13
Nodes (14): D6Cluster, assertSlot(), D6BatchResponse, D6RpcError, D6RpcFailureKind, D6SingleResponse, decodeAccountJson(), httpRpcAdapter() (+6 more)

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
Cohesion: 0.10
Nodes (31): D6-3 — PostgreSQL persistence, scheduling/coordination, health monitoring, retention/archival — 2026-12-02 (GY-D6-SPEC-002 v1.16-draft §12/§13/§19, §18.1 "PR 4"; GY-D6-ODR-001 v1.4), D6EventDeliveryQualification, D6_CLASSIFICATION_VALUES, D6Classification, D6ClassificationResult, D6ScopeExclusion, D6GenesisCheck, D6IndependenceQualification (+23 more)

### Community 45 - "graphify.yml"
Cohesion: 0.09
Nodes (21): permissions, runs-on, steps, concurrency, cancel-in-progress, group, jobs, build-graph (+13 more)

### Community 46 - "config.ts"
Cohesion: 0.15
Nodes (17): classify(), D6_CLUSTERS, D6_HEAD_LAG_TOLERANCE_SLOTS, D6ConfigError, D6ConfigErrorKind, D6ConfigLoadResult, fail(), isBase58_32Bytes() (+9 more)

### Community 47 - "identity.ts"
Cohesion: 0.15
Nodes (13): bindIdentityToScope(), D6GenesisStatus, D6InventoryScope, D6ProviderQualification, D6ScopeBindingResult, D6UpstreamDisclosure, isRetiredGraveVaultProgramId(), normIdentity() (+5 more)

### Community 48 - "snapshotTransport.ts"
Cohesion: 0.14
Nodes (24): Eligibility visualization honesty — 2026-10-31 (P4.2: audit D5/D6), unavailable(), bytesToPayload(), unavailable(), unavailable(), asCachedDisplay(), effectiveTransportState(), hydrateTransportPayload() (+16 more)

### Community 49 - "snapshotContract.ts"
Cohesion: 0.10
Nodes (43): Snapshot contract v2 adoption — 2026-11-21 (D-01 M1-sourcing extension, strict v2-only), F. Preservation verification, WSOL_MINT, Contract-sharing mechanism (producer ↔ consumer), RAW_SNAPSHOT, SNAPSHOT, bool(), CANONICAL_WSOL_MINT (+35 more)

### Community 50 - "compilerOptions"
Cohesion: 0.10
Nodes (19): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+11 more)

### Community 51 - "components.json"
Cohesion: 0.11
Nodes (17): aliases, components, hooks, lib, ui, utils, iconLibrary, rsc (+9 more)

### Community 53 - "watchlistDisplay.ts"
Cohesion: 0.17
Nodes (15): D6WatchlistEntry, D6WatchlistSnapshot, DEGRADED_RECONCILIATION, deriveWatchlistSnapshotDisplay(), deriveWatchlistWalletDisplay(), describeReconciliationDegraded(), isoToUnixMs(), WATCHLIST_DISPLAY_STALE_MS (+7 more)

### Community 54 - "machine.ts"
Cohesion: 0.10
Nodes (25): ALL_EVENTS, Edge, PATHS, run(), commit(), failureNote(), initialTxState(), isTerminalTxState() (+17 more)

### Community 55 - "suppression.ts"
Cohesion: 0.10
Nodes (27): D6_COMPLETENESS_ATTESTATION_TEXT, INVENTORY_SCHEMA_ID, D6InventoryVersionRecord, InventoryRejectionCode, D6_INVENTORY_DEFAULT_DECISION_RECORD_REPO, D6_INVENTORY_DEFAULT_FRESHNESS_DAYS, D6_INVENTORY_DEFAULT_PATH, D6_INVENTORY_DEFAULT_REPO (+19 more)

### Community 56 - "sdkVendored.test.ts"
Cohesion: 0.12
Nodes (16): installChainAccounts(), BYTE_PINS, VENDOR, writer(), buildClaimLpProceedsIx(), metaReadOnly(), metaSigner(), metaWritable() (+8 more)

### Community 57 - "updates"
Cohesion: 0.12
Nodes (15): npm-security, applies-to, patterns, day, interval, time, timezone, updates (+7 more)

### Community 58 - "Fleet ingestion — the Salvor Fleet view's data contract (P4.3)"
Cohesion: 0.25
Nodes (8): Client-side double gate, Console configuration, Explicit out of scope, Fleet ingestion — the Salvor Fleet view's data contract (P4.3), Operator runbook, The state machine, What the fleet actually writes, What the view does and does not show

### Community 59 - "ref_bun_test"
Cohesion: 0.13
Nodes (15): AckBody, dynamic, POST(), runtime, dynamic, GET(), runtime, createD6AlertStore() (+7 more)

### Community 60 - "SnapshotMerkleTree"
Cohesion: 0.21
Nodes (7): entryProofVerifies(), compareBytes(), computeLeaf(), hashPair(), HolderEntry, SnapshotMerkleTree, verifyMerkleProof()

### Community 61 - "devDependencies"
Cohesion: 0.13
Nodes (15): devDependencies, bun-types@^1.3.4, eslint@^9, @tailwindcss/postcss@^4, tw-animate-css@^1.3.5, @types/react@^19, @types/react-dom@^19, typescript@^5 (+7 more)

### Community 62 - "D6-4 — Alerts, Delivery, Escalation, and Audit Visibility (§18.1 PR 5)"
Cohesion: 0.13
Nodes (14): Console suppression + watchlist UI (D6-5, §18.1 PR 6), D1. What D6-4 adds (§18.1 PR 5 scope), D2. §12.5 alert generation, priorities, dedup, D3. §12.8 event-delivery state machine (§17.18), D4. Delivery pipeline (mechanisms 1–3 and 5) — at-least-once, D5. Machine vs. human acknowledgment, D6-4 — Alerts, Delivery, Escalation, and Audit Visibility (§18.1 PR 5), D6. Missing owner inputs and unqualified capabilities (fail closed, named) (+6 more)

### Community 63 - ".processBatch"
Cohesion: 0.24
Nodes (8): 9. Final correction round 2 (PR #21 review findings 3, 2026-12-02), createD6RetentionExecutor(), batchAlreadyArchivedAndVerified(), hasUnresolvedPublishIntent(), logAction(), persistedArchiveRef(), D6RetentionExecutorDeps, deterministicBatchId()

### Community 64 - "PoolRegistry"
Cohesion: 0.07
Nodes (30): LP Claims integration — 2026-10-31 (P4.4), Canonical SDK vendoring, Claims flow (operator), Data planes, Env configuration, LP Claims integration (P4.4) — runbook and contract, State vocabulary (normative), What the console still refuses to do (+22 more)

### Community 65 - "claims.tsx"
Cohesion: 0.19
Nodes (20): Claims(), ClaimsBanner(), epochLabel(), FactRow(), rootsMatch(), STATE_META, TxStatusRow(), WalletClaimCard() (+12 more)

### Community 66 - "d6Classify.test.ts"
Cohesion: 0.11
Nodes (18): D6RecordValidation, AMM, APPROVED, compose(), independenceRecordFixture(), LP_MINT, pk(), POOL (+10 more)

### Community 68 - "claimsD4.test.ts"
Cohesion: 0.18
Nodes (19): CLAIMS_ACTIONABILITY_GATE_NOTE, CLAIMS_POINTER_SCHEMA, AMM, artifactText(), BALANCES, chain(), claimableView(), envelope() (+11 more)

### Community 70 - "D6Rpc"
Cohesion: 0.13
Nodes (11): 1. What D6-2 is, 2. Read-only guarantees (§16.1), 3. Missing owner inputs (fail closed), 4. Documented deviations (reported, not silent), 5. What D6-2 does NOT do, 7. Corrections round (PR #21 review findings, 2026-12-02), D6 Monitoring — Observation Service (D6-2), verifyProviderGenesis() (+3 more)

### Community 71 - "createGitHubOwnerCommitSource"
Cohesion: 0.28
Nodes (6): createGitHubOwnerCommitSource(), getCommitDetail(), getJsonAllPages(), getJsonWithRes(), nextPageUrl(), VerificationUnavailableError

### Community 72 - "createD6HealthEmitter"
Cohesion: 0.13
Nodes (4): createD6HealthEmitter(), payloadFor(), postJson(), unqualifiedSpool()

### Community 73 - "claimsOnchain.ts"
Cohesion: 0.30
Nodes (10): fetchClaimsEpoch(), fetchEpochFromEndpoint(), hex(), isLoopbackHostname(), readClaimsOnchain(), resolveClaimsRpcUrl(), toStr(), tsMs() (+2 more)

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
Cohesion: 0.13
Nodes (10): createD6AlertPipeline(), D6_CRITICAL_ACK_TIMEOUT_MS, D6AlertRecord, D6AlertTransitionRequest, D6DeliveryState, D6DeliveryStateHistoryEntry, validateEventDeliveryIndependence(), D6IndependenceRecord (+2 more)

### Community 78 - "Committed snapshot fixture — provenance"
Cohesion: 0.33
Nodes (5): Committed snapshot fixture — provenance, Current fixture digest, Pinned producer version, Regeneration procedure, What is real, what is synthetic

### Community 79 - "2. Step-by-Step Owner Staging Procedure"
Cohesion: 0.25
Nodes (7): 1. Preserved Governance Invariants, 2. Step-by-Step Owner Staging Procedure, D6 Owner Activation Input Staging Runbook (Track 2 / B2), Step A — Emit Non-Authoritative Staging Templates Locally, Step B — Populate Owner-Supplied Values & Compute Canonical SHA-256 Digest, Step C — Validate Complete Staged Pair (Fail-Closed), Step D — Owner-Verified Commit of `config/d6/salvor-inventory.v1.json`

### Community 80 - "d6-a-6-10-local-fork-drill.ts"
Cohesion: 0.26
Nodes (13): deriveObservationPdas(), canonicalDigest(), canonicalJsonBytes(), canonicalize(), deterministicPubkey(), DrillManifest, encodeClaimRecord(), encodePoolRegistry() (+5 more)

### Community 81 - "estimator.ts"
Cohesion: 0.21
Nodes (11): estimateSalvageEconomics(), EstimatorConfigInputs, EstimatorCostInputs, EstimatorPoolInputs, reject(), CONFIG, COSTS_BASE_FEE, COSTS_ZERO (+3 more)

### Community 82 - "d6AlertsPg.test.ts"
Cohesion: 0.15
Nodes (3): absenceRpc(), b58(), wallet()

### Community 83 - "eslint.config.mjs"
Cohesion: 0.29
Nodes (5): __dirname, eslintConfig, __filename, eslint-config-next@^16.1.1, eslint-config-next

### Community 84 - "scripts"
Cohesion: 0.29
Nodes (7): scripts, build, dev, lint, start, test, typecheck

### Community 85 - "protocolOps.test.ts"
Cohesion: 0.19
Nodes (11): Protocol operations & transaction UX — 2026-10-31 (P4.5), ScannerConfigLive, VaultConfigLive, isRegisteredPubkey(), OracleParity, oracleParity(), reg(), specCheck() (+3 more)

### Community 87 - "D6CoordinationPoint"
Cohesion: 0.13
Nodes (5): D6AlertPipeline, D6CoordinationPoint, D6TickDeps, D6AlertInsert, D6RunKind

### Community 88 - "tailwindcss"
Cohesion: 0.33
Nodes (5): tailwindcss-animate@^1.0.7, tailwindcss@^4, tailwindcss, tailwindcss-animate, config

### Community 89 - "Snapshot artifact transport (P4.1 Step 1)"
Cohesion: 0.22
Nodes (9): Defense in depth, Explicitly out of scope (Step 1), Operator runbook, Refresh semantics, Snapshot artifact transport (P4.1 Step 1), Sources, The four artifact states, The question this answers (+1 more)

### Community 92 - "D6EventSpool"
Cohesion: 0.25
Nodes (4): D6AlertDeliveryDeps, D6EventSpool, D6HealthSinkConfig, D6IndependenceResolver

### Community 93 - "D6AlertStore"
Cohesion: 0.17
Nodes (3): D6AlertStore, deliveryConfigurationAlertKey(), escalationRenotifyAlertKey()

### Community 94 - "protocolLive.ts"
Cohesion: 0.22
Nodes (12): asNonNegativeInt(), b64ToBytes(), EpochInfoValue, fetchEpochTelemetry(), getAccountInfo(), isAllowedRpcUrl(), ProgramPulse, PulseResult (+4 more)

### Community 96 - "[Unreleased]"
Cohesion: 0.10
Nodes (20): Build + reliability — 2026-10-25 (Phase 1: type gate enforced, first CI, template cleanup), Changelog, D6-2 — read-only claim-observation service, identity binding, and claim-state classification — 2026-12-02 (GY-D6-SPEC-002 v1.16-draft §8/§9/§10/§11, §18.1 "PR 3"; GY-D6-ODR-001 v1.4), D6-3 corrections round — PR #21 review findings — 2026-12-02 (same branch, same PR; reviewed head `4a727c8` preserved), D6-3 final correction round 2 — PR #21 review findings 3 — 2026-12-02 (same branch, same PR; prior heads untouched), D6-3 final corrections round — PR #21 review findings 2 — 2026-12-02 (same branch, same PR; head `19bbdf2` untouched), D6-3 retention archive-recovery corrections — third review round — 2026-12-02 (same branch, same PR; prior heads untouched), D6-4 — alerts, delivery, escalation, and audit visibility — 2026-12-02 (feat/d6-4-alerts-delivery-escalation; §18.1 PR 5) (+12 more)

### Community 101 - "D6 Monitoring — Persistence, Scheduling, Health, Retention (D6-3)"
Cohesion: 0.29
Nodes (7): 2. Concurrency guarantees and their honest limits, 3. Health monitoring (D6-4 boundary respected), 4. Retention and archival, 5. Missing owner inputs (fail closed, named — never invented), 6. Tests, 8. Final corrections round (PR #21 review findings 2, 2026-12-02), D6 Monitoring — Persistence, Scheduling, Health, Retention (D6-3)

### Community 102 - "B. Implemented corrections"
Cohesion: 0.17
Nodes (12): B.1 — A1 (audit finding 5.1) [HIGH] — pool token orientation, B.2 — A2 (audit finding 5.11) [LOW] — estimator input orientation, B.3 — A3 (audit finding 5.10) [LOW] — criteriaOf hardening, B.4 — A4 (audit finding 5.9) [LOW] — vault instruction reference, B.5 — A5 (audit finding 5.13) [LOW] — score presentation, B.6 — A6 (audit finding 5.7) [LOW] — global footer, B.7 — B1 (audit finding 5.4) [MEDIUM] — unified RPC configuration, B.8 — B2 (audit finding 5.5) [MEDIUM] — genesis-hash cluster verification (+4 more)

### Community 104 - "protocolLive.test.ts"
Cohesion: 0.26
Nodes (11): base58Encode(), decodeScannerConfigLive(), decodeVaultConfigLive(), DEFAULT_DEVNET_RPC_HOST, PROTOCOL_CONFIG_DISCRIMINATOR, readPubkey(), readU16(), readU64() (+3 more)

### Community 105 - "toast.tsx"
Cohesion: 0.38
Nodes (8): Toast, ToastAction, ToastClose, ToastDescription, ToastTitle, toastVariants, ToastViewport, Toaster()

### Community 106 - "Console snapshot contract — schemaVersion 2 (D-01 M1-sourcing extension)"
Cohesion: 0.20
Nodes (9): Console snapshot contract — schemaVersion 2 (D-01 M1-sourcing extension), Counts consistency (drift is a rejection), Producer/consumer lockstep (cross-repo mechanism), Regenerating a v1 artifact (operator path), Rollout / deployment order (no v2 into a v1-only console), The artifact (schemaVersion 2), Validation / rejection behaviour in the console, Version policy — strict v2-only (explicit decision) (+1 more)

### Community 107 - "resolveSnapshotViaStablePointer"
Cohesion: 0.42
Nodes (9): cancelQuietly(), errText(), isAbort(), isTransportPayload(), resolveSnapshotViaStablePointer(), fetchApiJson(), fetchAssetBytes(), readBodyUnderCap() (+1 more)

### Community 109 - "providers.tsx"
Cohesion: 0.28
Nodes (7): P2.3 — LP-claim fixes, telemetry RPC override, MWA first-click UX, NS-3 parity & vendored SDK refresh — 2026-12-25 (`fix/p2-3-console-hardening`), WalletConnectGuard, WalletConnectGuardContext, onPick(), Toast, isLoopbackHost(), resolveDevnetRpcEndpoint()

### Community 111 - "watchlist.ts"
Cohesion: 0.14
Nodes (11): postgres@3.4.7, postgres, D6WatchlistAlert, D6WatchlistClaimEvidence, D6WatchlistDeliveryVisibility, D6WatchlistInventoryVersion, D6WatchlistReader, D6WatchlistReaderOptions (+3 more)

### Community 114 - "ref_node_crypto"
Cohesion: 0.39
Nodes (6): BASE58_DECODE, decodeBase58To32Bytes(), sha256(), walletAdvisoryLockKey(), b58(), walletFromSeed()

### Community 115 - "GraveYield Console — Phase 2 Implementation Report"
Cohesion: 0.25
Nodes (7): A. Baseline verification, C. Deferred findings and owner-gated items (NOT implemented, by instruction), E. Test and build results (exact commands, actual results), G. Remaining risks, GraveYield Console — Phase 2 Implementation Report, H. Final assessment, Scope of this PR (documentation-only — read before §B–§F)

### Community 116 - "layout.tsx"
Cohesion: 0.29
Nodes (6): geistMono, geistSans, metadata, RootLayout(), viewport, SolanaProviders()

### Community 117 - "D6-1 — route wiring correction and actionability gate (2026-12-01)"
Cohesion: 0.33
Nodes (6): D6-1 — route wiring correction and actionability gate (2026-12-01), D6-F01 — the stable-pointer source was unreachable through the route, Not delivered by D6-1 (tracked, not forgotten), Release conditions, The actionability gate — `GY_CLAIMS_ACTIONABILITY_GATE`, Verification

## Knowledge Gaps
- **27 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@solana/web3.js` connect `pdas.ts` to `txPrepare.test.ts`, `d6Observation.test.ts`, `claimsD6Gate.test.ts`, `claimsContract.ts`, `d6Acceptance17x6.test.ts`, `d6Suppression.test.ts`, `package.json`, `d6Reconcile.test.ts`, `inventory.ts`, `accountDecoders.ts`, `dependencies`, `claimsSource.ts`, `ownerCommit.ts`, `config.ts`, `identity.ts`, `machine.ts`, `suppression.ts`, `sdkVendored.test.ts`, `SnapshotMerkleTree`, `d6Classify.test.ts`, `claimsD4.test.ts`, `claimsOnchain.ts`, `d6-a-6-10-local-fork-drill.ts`, `protocolLive.test.ts`, `providers.tsx`?**
  _High betweenness centrality (0.131) - this node is a cross-community bridge._
- **Are the 13 inferred relationships involving `runD6TickOnce()` (e.g. with `.admitRun()` and `.releaseRun()`) actually correct?**
  _`runD6TickOnce()` has 13 INFERRED edges - model-reasoned connections that need verification._
- **Should `fleetContract.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05444596443228454 - nodes in this community are weakly interconnected._
- **Why does `postgres` connect `watchlist.ts` to `alerts.ts`, `store.ts`, `package.json`, `d6Retention.test.ts`, `ref_bun_test`?**
  _High betweenness centrality (0.037) - this node is a cross-community bridge._
- **Should `alerts.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07197763801537387 - nodes in this community are weakly interconnected._
- **Why does `react` connect `shell.tsx` to `protocol.tsx`, `page.tsx`, `use-toast.ts`, `graveyard.tsx`, `fleet.tsx`, `package.json`, `dependencies`, `claims.tsx`, `toast.tsx`, `providers.tsx`?**
  _High betweenness centrality (0.031) - this node is a cross-community bridge._
- **Should `runner.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.14285714285714285 - nodes in this community are weakly interconnected._