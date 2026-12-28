# Graph Report - graveyield-console  (2026-12-28)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 2452 nodes · 5447 edges · 118 communities (87 shown, 31 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 278 edges (avg confidence: 0.92)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `338b351b`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- fleetContract.ts
- alerts.ts
- claims.tsx
- d6Runner.test.ts
- coordination.ts
- widgets.tsx
- graveyard.tsx
- ref_bun_test
- stablePointerResolver.ts
- Console lifecycle integration — technical design (DRAFT for owner review)
- with
- use-toast.ts
- d6Observation.test.ts
- cn
- claimsD6Gate.test.ts
- overrides
- claimsContract.ts
- d6Acceptance17x6.test.ts
- ci.yml
- runner.ts
- page.tsx
- protocol.tsx
- txPrepare.test.ts
- claimsStablePointerResolver.ts
- d6Suppression.test.ts
- package.json
- D6AlertStore
- d6Reconcile.test.ts
- createD6AlertDelivery
- d6-a-6-10-drill.yml
- retention.ts
- pdas.ts
- d6Retention.test.ts
- inventory.ts
- Vendored canonical SDK — `@graveyield/sdk`
- accountDecoders.ts
- dependencies
- claimsOnchain.ts
- claimsTransport.ts
- claimsSource.ts
- D6-4 — Alerts, Delivery, Escalation, and Audit Visibility (§18.1 PR 5)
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
- Fleet ingestion — the Salvor Fleet view's data contract (P4.3)
- watchlist.ts
- machine.ts
- suppression.ts
- .runPass
- updates
- depsWith
- D6AlertInsert
- SnapshotMerkleTree
- devDependencies
- D6 Monitoring — Persistence, Scheduling, Health, Retention (D6-3)
- .processBatch
- PoolRegistry
- PROGRAM_IDS
- d6Classify.test.ts
- BorshReader
- claimsD4.test.ts
- D6AlertDeliveryEngine
- D6Rpc
- createGitHubOwnerCommitSource
- createD6HealthEmitter
- health.ts
- Snapshot stable-pointer resolution — Console-side production contract
- next.config.ts
- errors.ts
- d6AlertDelivery.test.ts
- snapshotTransport.ts
- 2. Step-by-Step Owner Staging Procedure
- canonicalDigest
- estimator.ts
- absenceRpc
- eslint.config.mjs
- scripts
- ArchiveDestination
- defaultRetentionQueries
- unqualifiedArchiveDestination
- tailwindcss
- Snapshot artifact transport (P4.1 Step 1)
- class-variance-authority
- @radix-ui/react-aspect-ratio@^1.1.7
- @radix-ui/react-avatar@^1.1.10
- embla-carousel-react@^8.6.0
- protocolLive.ts
- @radix-ui/react-slider
- [Unreleased]
- postcss@^8.5.31
- react-day-picker@^9.8.0
- memoryArchive
- @radix-ui/react-collapsible@^1.1.11
- sharp@^0.35.5
- tailwind-merge
- @radix-ui/react-context-menu@^2.2.15
- @radix-ui/react-select@^2.2.5
- @radix-ui/react-slot
- Console snapshot contract — schemaVersion 2 (D-01 M1-sourcing extension)
- snapshotTransport.test.ts
- @radix-ui/react-toggle-group@^1.1.10
- @radix-ui/react-tabs
- @radix-ui/react-alert-dialog@^1.1.14
- vaul@^1.1.2
- postcss.config.mjs
- @radix-ui/react-dropdown-menu@^2.1.15
- react-dom
- sdkVendored.test.ts
- @radix-ui/react-separator@^1.1.7
- @radix-ui/react-scroll-area@^1.2.9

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
- `Client-side double gate` --references--> `hydrateFleetPayload()`  [INFERRED]
  docs/fleet-ingestion.md → src/lib/gy/fleetTransport.ts
- `Canonical SDK vendoring` --references--> `buildClaimLpProceedsIx()`  [INFERRED]
  docs/claims-integration.md → src/lib/gy/vendor/graveyield-sdk/claimsInstructions.ts
- `Required verification before a claim is actionable` --references--> `walletClaimView()`  [INFERRED]
  docs/claims-integration.md → src/lib/gy/claimsContract.ts
- `1. What D6-3 adds (§18.1 PR 4 scope)` --references--> `probeStoreAvailability()`  [INFERRED]
  docs/d6-monitoring.md → src/lib/gy/d6/health.ts
- `D6-1 — claims route wiring correction behind the actionability gate — 2026-12-01 (GY-D6-SPEC-002 v1.15 §14.5, GY-D6-ODR-001 v1.3)` --references--> `resolveClaimsSource()`  [INFERRED]
  CHANGELOG.md → src/lib/gy/claimsSource.ts

## Import Cycles
- None detected.

## Communities (118 total, 31 thin omitted)

### Community 0 - "fleetContract.ts"
Cohesion: 0.05
Nodes (77): Fleet-state ingestion — 2026-10-31 (P4.3), dynamic, GET(), runtime, dynamic, GET(), runtime, FLEET_ALERT_SEVERITIES (+69 more)

### Community 1 - "alerts.ts"
Cohesion: 0.07
Nodes (48): claimedDetectionAlertKey(), claimEvidenceSignalAlertKey(), d5GatedAlertKey(), D6_ALERT_DELIVERY_DEFAULTS, D6_ALERT_PRIORITIES, D6_DELIVERY_ATTEMPT_KINDS, D6_DELIVERY_STATES, D6_DELIVERY_TERMINAL_STATES (+40 more)

### Community 2 - "claims.tsx"
Cohesion: 0.12
Nodes (43): Claims(), ClaimsBanner(), epochLabel(), FactRow(), rootsMatch(), STATE_META, TxStatusRow(), WalletClaimCard() (+35 more)

### Community 3 - "d6Runner.test.ts"
Cohesion: 0.10
Nodes (19): governingObsIndices(), scaledProviderWindowBudget(), D6RunCompletion, D6WalletWriteInput, D6WalletWriteResult, b58(), coordinationStub(), deps() (+11 more)

### Community 4 - "coordination.ts"
Cohesion: 0.09
Nodes (14): createLocalOnlyCoordination(), nextId(), D6AdmissionDecision, D6AdmissionRequest, D6CoordinationEnv, D6CoordinationLoadResult, D6CoordinationMode, D6CoordinationUnavailableError (+6 more)

### Community 5 - "widgets.tsx"
Cohesion: 0.21
Nodes (10): IconProps, LifecycleArcIcon(), SalvageExtractIcon(), TombstoneIcon(), CRIT_TONE, criterionTone(), Tone, TONE_CHIP (+2 more)

### Community 6 - "graveyard.tsx"
Cohesion: 0.20
Nodes (21): Hygiene + honesty — 2026-10-30 (P4.1 Step 0: audit remediation, owner-approved), GraveYieldConsole(), CriteriaRow(), FILTERS, Graveyard(), SortKey, StateBadge(), STEPS (+13 more)

### Community 7 - "ref_bun_test"
Cohesion: 0.06
Nodes (31): AckBody, dynamic, POST(), runtime, dynamic, GET(), runtime, createD6AlertStore() (+23 more)

### Community 8 - "stablePointerResolver.ts"
Cohesion: 0.08
Nodes (47): SnapshotSourceEnv, CHECKSUM_ASSET_NAME, COMPLETENESS_STAGES, parseAssetDigest(), parsePublicationProvenance(), parseStablePointer(), PROVENANCE_ASSET_NAME, PUBLICATION_PROVENANCE_KEYS (+39 more)

### Community 9 - "Console lifecycle integration — technical design (DRAFT for owner review)"
Cohesion: 0.13
Nodes (21): 10. What this design deliberately does NOT do, 11. Test plan (defined now, executed at implementation time), 12. Implementation surface estimate (for the O4 decision), 4. RPC commitment, endpoint, and transport, 5.1 Explicit account-read model (no nullable reads), 5.2 Lifecycle states, 5.4 Epoch progress (separate from the lifecycle state), 5.5 Canonical-state mapping notes (checked against the protocol docs) (+13 more)

### Community 10 - "with"
Cohesion: 0.05
Nodes (43): concurrency, cancel-in-progress, group, defaults, if, permissions, runs-on, steps (+35 more)

### Community 11 - "use-toast.ts"
Cohesion: 0.08
Nodes (33): geistMono, geistSans, metadata, RootLayout(), viewport, SolanaProviders(), subscribeWalletCluster(), Toast (+25 more)

### Community 12 - "d6Observation.test.ts"
Cohesion: 0.06
Nodes (37): D6-2 — read-only claim-observation service, identity binding, and claim-state classification — 2026-12-02 (GY-D6-SPEC-002 v1.16-draft §8/§9/§10/§11, §18.1 "PR 3"; GY-D6-ODR-001 v1.4), D6Cluster, assertSlot(), D6AccountView, D6BatchResponse, D6RpcError, D6RpcFailureKind, D6SingleResponse (+29 more)

### Community 13 - "cn"
Cohesion: 0.11
Nodes (28): lucide-react, @radix-ui/react-dialog, LifecycleStepper(), PoolSheet(), Row(), SheetSectionTitle(), stepIndex(), CardAction() (+20 more)

### Community 14 - "claimsD6Gate.test.ts"
Cohesion: 0.08
Nodes (37): RegistryFacts, AMM, artifactText(), assertIntermediateDeploymentState(), BALANCES, buildChain(), callRoute(), ChainAccountsOptions (+29 more)

### Community 15 - "overrides"
Cohesion: 0.05
Nodes (38): brace-expansion, overrides, ajv, @babel/core, baseline-browser-mapping, brace-expansion, browserslist, cross-spawn (+30 more)

### Community 16 - "claimsContract.ts"
Cohesion: 0.10
Nodes (40): @solana/web3.js, CLAIMS_SINK_LEDGER_SCHEMA_VERSION, ClaimsError, DISTRIBUTION_FORMAT_VERSION, entryForWallet(), expectedClaimAmountLamports(), hex32(), isObj() (+32 more)

### Community 17 - "d6Acceptance17x6.test.ts"
Cohesion: 0.08
Nodes (31): AMM, artifactText(), BALANCES, buildChain(), ChainOptions, claimRecordAccount(), ENV_KEYS, FetchCall (+23 more)

### Community 18 - "ci.yml"
Cohesion: 0.06
Nodes (35): concurrency, cancel-in-progress, group, env, BUN_VERSION, GY_TEST_DATABASE_URL, POSTGRES_DB, POSTGRES_PASSWORD (+27 more)

### Community 19 - "runner.ts"
Cohesion: 0.06
Nodes (36): D6ObservationConfig, D6CoordinationConfig, loadD6CoordinationConfig(), RequestLimits, D6HealthEmitter, D6HealthSinkConfig, probeStoreAvailability(), claimEvidenceFromRows() (+28 more)

### Community 20 - "page.tsx"
Cohesion: 0.08
Nodes (41): P2.3 — LP-claim fixes, telemetry RPC override, MWA first-click UX, NS-3 parity & vendored SDK refresh — 2026-12-25 (`fix/p2-3-console-hardening`), next-themes, react, @solana/wallet-adapter-base, @solana/wallet-adapter-react, InvariantCoreIcon(), clusterListeners, readStoredWalletCluster() (+33 more)

### Community 21 - "protocol.tsx"
Cohesion: 0.16
Nodes (27): MerkleProofIcon(), ProtocolPulseIcon(), SplitLedgerIcon(), VaultChamberIcon(), KIND_STYLE, Overview(), ALL_ERRORS, IndexerHealthSummary (+19 more)

### Community 22 - "txPrepare.test.ts"
Cohesion: 0.14
Nodes (20): base64Of(), FEE_PAYER, HOLDER, makePreparedValid(), PDA, VAULT_PROGRAM, blockhashExpired(), buildClaimTransaction() (+12 more)

### Community 23 - "claimsStablePointerResolver.ts"
Cohesion: 0.11
Nodes (29): CLAIMS_ARTIFACT_ASSET_NAME, CLAIMS_CHECKSUM_ASSET_NAME, CLAIMS_MANIFEST_ASSET_NAME, CLAIMS_MANIFEST_SCHEMA, CLAIMS_POINTER_KEYS, CLAIMS_POINTER_SCHEMA, CLAIMS_STABLE_REF_DEFAULT, CLAIMS_VERSIONED_TAG_PATTERN (+21 more)

### Community 24 - "d6Suppression.test.ts"
Cohesion: 0.09
Nodes (28): dynamic, GET(), resolveLoopbackHttpBase(), runtime, canonicalQueryWallet(), WalletClaimInput, scrubRpcError(), isClaimsActionabilityGateInvalid() (+20 more)

### Community 25 - "package.json"
Cohesion: 0.08
Nodes (23): postgres@3.4.7, @radix-ui/react-checkbox@^1.3.2, @radix-ui/react-menubar@^1.1.15, @radix-ui/react-navigation-menu@^1.2.13, @radix-ui/react-popover@^1.1.14, @radix-ui/react-progress@^1.1.7, @radix-ui/react-radio-group@^1.3.7, @radix-ui/react-switch@^1.2.5 (+15 more)

### Community 26 - "D6AlertStore"
Cohesion: 0.21
Nodes (4): D6AlertStore, escalationRenotifyAlertKey(), insertOne(), nowAt()

### Community 27 - "d6Reconcile.test.ts"
Cohesion: 0.09
Nodes (30): Privacy, DistributionEntry, DistributionPublic, ClaimsSourceDeps, ClaimsTransport, ClaimsTransportPayload, D6ArtifactReconciliationStatus, D6D5AcceptanceResolver (+22 more)

### Community 28 - "createD6AlertDelivery"
Cohesion: 0.17
Nodes (14): createD6AlertDelivery(), alertToHealthEvent(), attemptOnChannel(), maybeWriteRecoverySummaryFn(), postJson(), processNewAlertsFn(), qualification(), raiseDeliveryFailureAlert() (+6 more)

### Community 29 - "d6-a-6-10-drill.yml"
Cohesion: 0.05
Nodes (39): concurrency, cancel-in-progress, group, env, name, runs-on, services, steps (+31 more)

### Community 30 - "retention.ts"
Cohesion: 0.17
Nodes (11): ArchiveManifest, ArchiveManifestLine, ArchiveWriteResult, D6_RETENTION_ORDER, D6RetentionConfig, D6RetentionResult, REDACTION_RULES, REDACTIONS (+3 more)

### Community 31 - "pdas.ts"
Cohesion: 0.06
Nodes (35): CLAIM_RECORD_SEED, ELIGIBILITY_ANCHOR_SEED, ELIGIBILITY_CERT_SEED, LAUNCH_PRICE_SEED, launchPricePda(), LP_HOLDER_POOL_SEED, PENDING_CONFIG_UPDATE_SEED, POOL_REGISTRY_SEED (+27 more)

### Community 32 - "d6Retention.test.ts"
Cohesion: 0.18
Nodes (4): ArchiveBatch, D6_RETENTION_DEFAULTS, D6RetentionEntity, RetentionCandidateSet

### Community 33 - "inventory.ts"
Cohesion: 0.11
Nodes (23): ATTESTATION_KEYS, D6_WALLET_ROLES, D6InventoryAttestation, D6InventoryDocument, D6InventoryParsed, D6InventoryRejection, D6InventoryRejectionCode, D6InventoryScope (+15 more)

### Community 34 - "Vendored canonical SDK — `@graveyield/sdk`"
Cohesion: 0.29
Nodes (6): Canonical source, Compatibility note, Import-shim files (`borsh.js`, `discriminators.js`, `pdas.js`, `raydiumV4Constants.js`, `web3compat.js`), Runtime boundary, Transcribed file (golden-vector pinned, not byte-identical), Vendored canonical SDK — `@graveyield/sdk`

### Community 35 - "accountDecoders.ts"
Cohesion: 0.16
Nodes (28): 1. Account set and fact ownership, 2. Canonical SDK usage (no console-side derivation), 7.3 Malformed, incorrectly owned, or misidentified accounts, D. Lifecycle technical design (design only — NOT implemented), assertDiscriminator(), decodeEligibilityAnchor(), decodeEligibilityCert(), decodeLaunchPrice() (+20 more)

### Community 36 - "dependencies"
Cohesion: 0.07
Nodes (30): dependencies, clsx@^2.1.1, cmdk@^1.1.1, input-otp@^1.4.2, lucide-react@^0.525.0, next-themes@^0.4.6, @radix-ui/react-accordion@^1.2.11, @radix-ui/react-dialog@^1.1.14 (+22 more)

### Community 37 - "claimsOnchain.ts"
Cohesion: 0.20
Nodes (15): DEFAULT_CLAIMS_RPC_HOST, fetchClaimsEpoch(), fetchEpochFromEndpoint(), hex(), isLoopbackHostname(), readClaimsOnchain(), resolveClaimsRpcUrl(), toStr() (+7 more)

### Community 38 - "claimsTransport.ts"
Cohesion: 0.18
Nodes (24): PreparedClaimInstruction, WalletClaimRecord, WalletClaimState, ClaimsOnchainRead, ArtifactState, CLAIMS_REASON_CODES, ClaimsOnchain, hydrateClaimsPayload() (+16 more)

### Community 39 - "claimsSource.ts"
Cohesion: 0.11
Nodes (27): D6-1 — route wiring correction and actionability gate (2026-12-01), D6-F01 — the stable-pointer source was unreachable through the route, Not delivered by D6-1 (tracked, not forgotten), Release conditions, The actionability gate — `GY_CLAIMS_ACTIONABILITY_GATE`, Verification, DistributionArtifact, publicDistribution() (+19 more)

### Community 40 - "D6-4 — Alerts, Delivery, Escalation, and Audit Visibility (§18.1 PR 5)"
Cohesion: 0.25
Nodes (8): D1. What D6-4 adds (§18.1 PR 5 scope), D2. §12.5 alert generation, priorities, dedup, D3. §12.8 event-delivery state machine (§17.18), D4. Delivery pipeline (mechanisms 1–3 and 5) — at-least-once, D5. Machine vs. human acknowledgment, D6-4 — Alerts, Delivery, Escalation, and Audit Visibility (§18.1 PR 5), D6. Missing owner inputs and unqualified capabilities (fail closed, named), D7. Tests

### Community 41 - "ownerCommit.ts"
Cohesion: 0.07
Nodes (21): D6-5 remediation — review findings 1–4 (PR #23 review; §7.2, §8.6, §14.1–14.3, §17.6) — 2026-12-02 (feat/d6-5-suppression-watchlist), Console suppression + watchlist UI (D6-5, §18.1 PR 6), E1. What D6-5 adds (scope), E2. Honest limitations (reported, not silent), E3. Activation runbook (unchanged boundaries), E4. D6-5 tests, D6InventoryParseResult, D6ApprovedVersionHistory (+13 more)

### Community 42 - "stablePointerResolver.test.ts"
Cohesion: 0.12
Nodes (20): buildStablePointer(), sha256Hex(), DEFAULT_MAX_JSON_BYTES, artifactBytes(), assetUrl(), bytesResponse(), checksumBytesFor(), deps() (+12 more)

### Community 43 - "generate-fixture.ts"
Cohesion: 0.14
Nodes (9): a, b, digest, enrichments, indexerCheckout, NOW_MS, outPath, snap (+1 more)

### Community 44 - "observation.ts"
Cohesion: 0.06
Nodes (57): D6-3 — PostgreSQL persistence, scheduling/coordination, health monitoring, retention/archival — 2026-12-02 (GY-D6-SPEC-002 v1.16-draft §12/§13/§19, §18.1 "PR 4"; GY-D6-ODR-001 v1.4), D6AlertDeliveryDeps, authoritativeCapable(), composeClassification(), D6_CLASSIFICATION_VALUES, D6Classification, D6ClassificationResult, D6ScopeExclusion (+49 more)

### Community 45 - "graphify.yml"
Cohesion: 0.09
Nodes (21): permissions, runs-on, steps, concurrency, cancel-in-progress, group, jobs, build-graph (+13 more)

### Community 46 - "config.ts"
Cohesion: 0.10
Nodes (25): classify(), D6_CLUSTERS, D6_GENESIS_HASH_TABLE, D6_HEAD_LAG_TOLERANCE_SLOTS, D6ConfigError, D6ConfigErrorKind, D6ConfigLoadResult, fail() (+17 more)

### Community 47 - "data.ts"
Cohesion: 0.11
Nodes (18): 3. Read strategy: per selected pool, on sheet open (recommended), CHARTER_INVARIANTS, CLUSTER, CONFIG, EVENT_GENERATOR, INITIAL_EVENTS, initialEvents, POOLS (+10 more)

### Community 48 - "claimsTransport.test.ts"
Cohesion: 0.15
Nodes (17): D4 — claims artifact verification, stable pointer, and on-chain binding (2026-11-27), Environment, Production source enforcement (D4 review), Required verification before a claim is actionable, Stale/cached data is informational-only, DEFAULT_CLAIMS_MAX_AGE_MS, asCachedClaimsDisplay(), claimsStaleReason() (+9 more)

### Community 49 - "snapshotContract.ts"
Cohesion: 0.10
Nodes (37): F. Preservation verification, WSOL_MINT, SNAPSHOT, bool(), CANONICAL_WSOL_MINT, criterionState(), exactKeys(), int() (+29 more)

### Community 50 - "compilerOptions"
Cohesion: 0.10
Nodes (19): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+11 more)

### Community 51 - "components.json"
Cohesion: 0.11
Nodes (17): aliases, components, hooks, lib, ui, utils, iconLibrary, rsc (+9 more)

### Community 52 - "Fleet ingestion — the Salvor Fleet view's data contract (P4.3)"
Cohesion: 0.25
Nodes (8): Client-side double gate, Console configuration, Explicit out of scope, Fleet ingestion — the Salvor Fleet view's data contract (P4.3), Operator runbook, The state machine, What the fleet actually writes, What the view does and does not show

### Community 53 - "watchlist.ts"
Cohesion: 0.09
Nodes (24): D6WatchlistAlert, D6WatchlistClaimEvidence, D6WatchlistDeliveryVisibility, D6WatchlistEntry, D6WatchlistInventoryVersion, D6WatchlistReader, D6WatchlistReaderOptions, D6WatchlistReconciliationEvidence (+16 more)

### Community 54 - "machine.ts"
Cohesion: 0.10
Nodes (25): ALL_EVENTS, Edge, PATHS, run(), commit(), failureNote(), initialTxState(), isTerminalTxState() (+17 more)

### Community 55 - "suppression.ts"
Cohesion: 0.10
Nodes (27): D6_COMPLETENESS_ATTESTATION_TEXT, INVENTORY_SCHEMA_ID, D6InventoryVersionRecord, InventoryRejectionCode, D6_INVENTORY_DEFAULT_DECISION_RECORD_REPO, D6_INVENTORY_DEFAULT_FRESHNESS_DAYS, D6_INVENTORY_DEFAULT_PATH, D6_INVENTORY_DEFAULT_REPO (+19 more)

### Community 56 - ".runPass"
Cohesion: 0.33
Nodes (3): D6RetentionExecutorDeps, deterministicBatchId(), planRetentionCycle()

### Community 57 - "updates"
Cohesion: 0.12
Nodes (15): npm-security, applies-to, patterns, day, interval, time, timezone, updates (+7 more)

### Community 60 - "SnapshotMerkleTree"
Cohesion: 0.22
Nodes (7): entryProofVerifies(), compareBytes(), computeLeaf(), hashPair(), HolderEntry, SnapshotMerkleTree, verifyMerkleProof()

### Community 61 - "devDependencies"
Cohesion: 0.13
Nodes (15): devDependencies, bun-types@^1.3.4, eslint@^9, @tailwindcss/postcss@^4, tw-animate-css@^1.3.5, @types/react@^19, @types/react-dom@^19, typescript@^5 (+7 more)

### Community 62 - "D6 Monitoring — Persistence, Scheduling, Health, Retention (D6-3)"
Cohesion: 0.20
Nodes (9): 1. What D6-3 adds (§18.1 PR 4 scope), 2. Concurrency guarantees and their honest limits, 3. Health monitoring (D6-4 boundary respected), 4. Retention and archival, 5. Missing owner inputs (fail closed, named — never invented), 6. Tests, 8. Final corrections round (PR #21 review findings 2, 2026-12-02), 9. Final correction round 2 (PR #21 review findings 3, 2026-12-02) (+1 more)

### Community 63 - ".processBatch"
Cohesion: 0.36
Nodes (8): 10. Retention archive-recovery corrections (third review round, PR #21, 2026-12-02), buildArchiveBatch(), createD6RetentionExecutor(), batchAlreadyArchivedAndVerified(), hasUnresolvedPublishIntent(), logAction(), persistedArchiveRef(), redactArchiveRow()

### Community 64 - "PoolRegistry"
Cohesion: 0.07
Nodes (33): LP Claims integration — 2026-10-31 (P4.4), Canonical SDK vendoring, Claims flow (operator), Data planes, Env configuration, LP Claims integration (P4.4) — runbook and contract, State vocabulary (normative), What the console still refuses to do (+25 more)

### Community 65 - "PROGRAM_IDS"
Cohesion: 0.40
Nodes (4): PROGRAM_IDS, RETIRED_PROGRAM_IDS, EXPECTED, RETIRED

### Community 66 - "d6Classify.test.ts"
Cohesion: 0.10
Nodes (18): D6InventoryFact, D6InventoryProvider, AMM, APPROVED, compose(), independenceRecordFixture(), LP_MINT, pk() (+10 more)

### Community 68 - "claimsD4.test.ts"
Cohesion: 0.18
Nodes (19): WalletClaimView, CLAIMS_ACTIONABILITY_GATE_NOTE, AMM, artifactText(), BALANCES, chain(), claimableView(), envelope() (+11 more)

### Community 70 - "D6Rpc"
Cohesion: 0.08
Nodes (13): 1. What D6-2 is, 2. Read-only guarantees (§16.1), 3. Missing owner inputs (fail closed), 4. Documented deviations (reported, not silent), 5. What D6-2 does NOT do, 7. Corrections round (PR #21 review findings, 2026-12-02), D6 Monitoring — Observation Service (D6-2), Track 2 / B1 Addendum — DEF-5 Consolidation & D6-A-6.10 Live Local-Fork Drill Harness (2026-12-17) (+5 more)

### Community 71 - "createGitHubOwnerCommitSource"
Cohesion: 0.28
Nodes (6): createGitHubOwnerCommitSource(), getCommitDetail(), getJsonAllPages(), getJsonWithRes(), nextPageUrl(), VerificationUnavailableError

### Community 72 - "createD6HealthEmitter"
Cohesion: 0.13
Nodes (4): createD6HealthEmitter(), payloadFor(), postJson(), unqualifiedSpool()

### Community 73 - "health.ts"
Cohesion: 0.09
Nodes (16): D6CoordinationHealth, D6DatabaseHealth, D6EventSpool, D6HealthDeliveryAttemptResult, D6HealthDeliveryState, D6HealthDeps, D6HealthEvent, D6HealthEventKind (+8 more)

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
Nodes (7): createD6AlertPipeline(), D6_CRITICAL_ACK_TIMEOUT_MS, D6AlertRecord, D6AlertTransitionRequest, D6DeliveryState, D6DeliveryStateHistoryEntry, D6IndependenceRecord

### Community 78 - "snapshotTransport.ts"
Cohesion: 0.14
Nodes (22): Eligibility visualization honesty — 2026-10-31 (P4.2: audit D5/D6), RAW_SNAPSHOT, ConsoleSnapshot, asCachedDisplay(), effectiveTransportState(), hydrateTransportPayload(), isObj(), optFinite() (+14 more)

### Community 79 - "2. Step-by-Step Owner Staging Procedure"
Cohesion: 0.29
Nodes (6): 1. Preserved Governance Invariants, 2. Step-by-Step Owner Staging Procedure, D6 Owner Activation Input Staging Runbook (Track 2 / B2), Step A — Emit Non-Authoritative Staging Templates Locally, Step C — Validate Complete Staged Pair (Fail-Closed), Step D — Owner-Verified Commit of `config/d6/salvor-inventory.v1.json`

### Community 80 - "canonicalDigest"
Cohesion: 0.16
Nodes (14): Step B — Populate Owner-Supplied Values & Compute Canonical SHA-256 Digest, canonicalDigest(), canonicalJsonBytes(), canonicalize(), buildInventoryChain(), b64(), serveInventory(), pk() (+6 more)

### Community 81 - "estimator.ts"
Cohesion: 0.17
Nodes (13): B.2 — A2 (audit finding 5.11) [LOW] — estimator input orientation, EconomicEstimate, estimateSalvageEconomics(), EstimatorConfigInputs, EstimatorCostInputs, EstimatorPoolInputs, reject(), CONFIG (+5 more)

### Community 83 - "eslint.config.mjs"
Cohesion: 0.29
Nodes (5): __dirname, eslintConfig, __filename, eslint-config-next@^16.1.1, eslint-config-next

### Community 84 - "scripts"
Cohesion: 0.29
Nodes (7): scripts, build, dev, lint, start, test, typecheck

### Community 88 - "tailwindcss"
Cohesion: 0.33
Nodes (5): tailwindcss-animate@^1.0.7, tailwindcss@^4, tailwindcss, tailwindcss-animate, config

### Community 89 - "Snapshot artifact transport (P4.1 Step 1)"
Cohesion: 0.22
Nodes (9): Defense in depth, Explicitly out of scope (Step 1), Operator runbook, Refresh semantics, Snapshot artifact transport (P4.1 Step 1), Sources, The four artifact states, The question this answers (+1 more)

### Community 94 - "protocolLive.ts"
Cohesion: 0.06
Nodes (46): Protocol operations & transaction UX — 2026-10-31 (P4.5), B.1 — A1 (audit finding 5.1) [HIGH] — pool token orientation, B.3 — A3 (audit finding 5.10) [LOW] — criteriaOf hardening, B.4 — A4 (audit finding 5.9) [LOW] — vault instruction reference, B.5 — A5 (audit finding 5.13) [LOW] — score presentation, B.6 — A6 (audit finding 5.7) [LOW] — global footer, B.7 — B1 (audit finding 5.4) [MEDIUM] — unified RPC configuration, B.8 — B2 (audit finding 5.5) [MEDIUM] — genesis-hash cluster verification (+38 more)

### Community 96 - "[Unreleased]"
Cohesion: 0.09
Nodes (21): Build + reliability — 2026-10-25 (Phase 1: type gate enforced, first CI, template cleanup), Changelog, D6-1 — claims route wiring correction behind the actionability gate — 2026-12-01 (GY-D6-SPEC-002 v1.15 §14.5, GY-D6-ODR-001 v1.3), D6-3 corrections round — PR #21 review findings — 2026-12-02 (same branch, same PR; reviewed head `4a727c8` preserved), D6-3 final correction round 2 — PR #21 review findings 3 — 2026-12-02 (same branch, same PR; prior heads untouched), D6-3 final corrections round — PR #21 review findings 2 — 2026-12-02 (same branch, same PR; head `19bbdf2` untouched), D6-3 retention archive-recovery corrections — third review round — 2026-12-02 (same branch, same PR; prior heads untouched), D6-4 — alerts, delivery, escalation, and audit visibility — 2026-12-02 (feat/d6-4-alerts-delivery-escalation; §18.1 PR 5) (+13 more)

### Community 106 - "Console snapshot contract — schemaVersion 2 (D-01 M1-sourcing extension)"
Cohesion: 0.11
Nodes (17): Snapshot contract v2 adoption — 2026-11-21 (D-01 M1-sourcing extension, strict v2-only), Console snapshot contract — schemaVersion 2 (D-01 M1-sourcing extension), Counts consistency (drift is a rejection), Producer/consumer lockstep (cross-repo mechanism), Regenerating a v1 artifact (operator path), Rollout / deployment order (no v2 into a v1-only console), The artifact (schemaVersion 2), Version policy — strict v2-only (explicit decision) (+9 more)

### Community 107 - "snapshotTransport.test.ts"
Cohesion: 0.11
Nodes (23): Validation / rejection behaviour in the console, dynamic, GET(), resolveLoopbackHttpBase(), runtime, snapshotFreshness(), bytesToPayload(), unavailable() (+15 more)

### Community 119 - "sdkVendored.test.ts"
Cohesion: 0.11
Nodes (18): preparedInstruction(), installChainAccounts(), BYTE_PINS, VENDOR, writer(), buildClaimLpProceedsIx(), metaReadOnly(), metaSigner() (+10 more)

## Knowledge Gaps
- **31 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@solana/web3.js` connect `claimsContract.ts` to `d6Observation.test.ts`, `claimsD6Gate.test.ts`, `d6Acceptance17x6.test.ts`, `page.tsx`, `txPrepare.test.ts`, `d6Suppression.test.ts`, `package.json`, `d6Reconcile.test.ts`, `pdas.ts`, `inventory.ts`, `accountDecoders.ts`, `dependencies`, `claimsOnchain.ts`, `ownerCommit.ts`, `observation.ts`, `config.ts`, `claimsTransport.test.ts`, `machine.ts`, `suppression.ts`, `SnapshotMerkleTree`, `PROGRAM_IDS`, `d6Classify.test.ts`, `claimsD4.test.ts`, `protocolLive.ts`, `sdkVendored.test.ts`?**
  _High betweenness centrality (0.112) - this node is a cross-community bridge._
- **Are the 13 inferred relationships involving `runD6TickOnce()` (e.g. with `.admitRun()` and `.releaseRun()`) actually correct?**
  _`runD6TickOnce()` has 13 INFERRED edges - model-reasoned connections that need verification._
- **Should `fleetContract.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.052434456928838954 - nodes in this community are weakly interconnected._
- **Why does `parseSnapshot()` connect `snapshotContract.ts` to `snapshotTransport.ts`, `Snapshot artifact transport (P4.1 Step 1)`, `Console snapshot contract — schemaVersion 2 (D-01 M1-sourcing extension)`, `snapshotTransport.test.ts`?**
  _High betweenness centrality (0.027) - this node is a cross-community bridge._
- **Should `alerts.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07197763801537387 - nodes in this community are weakly interconnected._
- **Why does `SnapshotMerkleTree` connect `SnapshotMerkleTree` to `claimsD6Gate.test.ts`, `claimsContract.ts`, `d6Acceptance17x6.test.ts`, `d6Reconcile.test.ts`, `pdas.ts`, `claimsTransport.test.ts`, `PoolRegistry`, `claimsD4.test.ts`, `sdkVendored.test.ts`?**
  _High betweenness centrality (0.027) - this node is a cross-community bridge._
- **Should `claims.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.12234042553191489 - nodes in this community are weakly interconnected._