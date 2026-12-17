# Graph Report - graveyield-console  (2026-12-17)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 2592 nodes · 5679 edges · 129 communities (103 shown, 26 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 258 edges (avg confidence: 0.92)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `db27200d`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- fleetContract.ts
- alerts.ts
- runner.ts
- d6Runner.test.ts
- cn
- sidebar.tsx
- react
- snapshotContract.ts
- stablePointer.ts
- claims.tsx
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
- health.ts
- watchlist.tsx
- d6HealthCoordination.test.ts
- claimsStablePointerResolver.ts
- suppression.ts
- dependencies
- ref_bun_test
- d6Reconcile.test.ts
- createD6AlertDelivery
- d6-a-6-10-drill.yml
- retention.ts
- pdas.ts
- data.ts
- inventory.ts
- protocol.tsx
- accountDecoders.ts
- package.json
- alert-dialog.tsx
- claimsTransport.ts
- claimsSource.ts
- rpc.ts
- ownerCommit.ts
- stablePointerResolver.test.ts
- generate-fixture.ts
- d6Classify.test.ts
- graphify.yml
- config.ts
- protocolLive.ts
- snapshotTransport.ts
- machine.ts
- compilerOptions
- components.json
- form.tsx
- watchlist.ts
- claimsD4.test.ts
- menubar.tsx
- claimsOnchain.ts
- updates
- shell.tsx
- d6-a-6-10-local-fork-drill.ts
- @solana/web3.js
- devDependencies
- carousel.tsx
- .processBatch
- ClaimRecord
- [Unreleased]
- estimator.ts
- BorshReader
- PoolRegistry
- D6AlertDeliveryEngine
- D6Rpc
- createGitHubOwnerCommitSource
- page.tsx
- context-menu.tsx
- BorshWriter
- next.config.ts
- d6AlertsPg.test.ts
- d6AlertDelivery.test.ts
- chart.tsx
- drawer.tsx
- select.tsx
- navigation-menu.tsx
- stablePointerResolver.ts
- eslint.config.mjs
- scripts
- errors.ts
- next-themes
- collapsible.tsx
- tailwindcss
- buildHistory
- buildInventoryChain
- @radix-ui/react-aspect-ratio
- memoryArchive
- ArchiveDestination
- d6Retention.test.ts
- D6-4 — Alerts, Delivery, Escalation, and Audit Visibility (§18.1 PR 5)
- D6AlertStore
- embla-carousel-react
- breadcrumb.tsx
- @radix-ui/react-accordion
- @radix-ui/react-alert-dialog
- D6 Monitoring — Persistence, Scheduling, Health, Retention (D6-3)
- Console snapshot contract — schemaVersion 2 (D-01 M1-sourcing extension)
- @radix-ui/react-progress
- Snapshot stable-pointer resolution — Console-side production contract
- Fleet ingestion — the Salvor Fleet view's data contract (P4.3)
- @radix-ui/react-switch
- Snapshot artifact transport (P4.1 Step 1)
- @radix-ui/react-toast
- react-hook-form
- sharp@^0.35.5
- tailwind-merge
- postcss.config.mjs
- GraveYield Console — Phase 2 Implementation Report
- .runPass
- Vendored canonical SDK — `@graveyield/sdk`
- D6-1 — route wiring correction and actionability gate (2026-12-01)
- Committed snapshot fixture — provenance
- D4 — claims artifact verification, stable pointer, and on-chain binding (2026-11-27)
- 7. Failure handling (all fail-closed, all explicit)
- absenceRpc
- serviceRpc
- unqualifiedArchiveDestination
- @radix-ui/react-avatar
- @radix-ui/react-menubar
- @radix-ui/react-popover
- @radix-ui/react-slider
- @solana/wallet-adapter-base
- @solana/wallet-adapter-react

## God Nodes (most connected - your core abstractions)
1. `cn()` - 258 edges
2. `react` - 56 edges
3. `PoolSheet()` - 34 edges
4. `runD6TickOnce()` - 34 edges
5. `overrides` - 34 edges
6. `@solana/web3.js` - 32 edges
7. `lucide-react` - 29 edges
8. `[Unreleased]` - 29 edges
9. `ToneBadge()` - 24 edges
10. `SnapshotError` - 23 edges

## Surprising Connections (you probably didn't know these)
- `Claims flow (operator)` --references--> `PoolRegistry`  [INFERRED]
  docs/claims-integration.md → src/lib/gy/vendor/graveyield-sdk/accountDecoders.ts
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

## Communities (129 total, 26 thin omitted)

### Community 0 - "fleetContract.ts"
Cohesion: 0.07
Nodes (63): Fleet-state ingestion — 2026-10-31 (P4.3), dynamic, GET(), runtime, FLEET_ALERT_SEVERITIES, FLEET_CLOCK_SKEW_TOLERANCE_MS, FLEET_DEFAULT_MAX_AGE_MS, FLEET_EVENT_TYPES (+55 more)

### Community 1 - "alerts.ts"
Cohesion: 0.07
Nodes (51): claimedDetectionAlertKey(), claimEvidenceSignalAlertKey(), d5GatedAlertKey(), D6_ALERT_DELIVERY_DEFAULTS, D6_ALERT_PRIORITIES, D6_DELIVERY_ATTEMPT_KINDS, D6_DELIVERY_STATES, D6_DELIVERY_TERMINAL_STATES (+43 more)

### Community 2 - "runner.ts"
Cohesion: 0.06
Nodes (39): D6-3 — PostgreSQL persistence, scheduling/coordination, health monitoring, retention/archival — 2026-12-02 (GY-D6-SPEC-002 v1.16-draft §12/§13/§19, §18.1 "PR 4"; GY-D6-ODR-001 v1.4), 1. What D6-3 adds (§18.1 PR 4 scope), 7. Corrections round (PR #21 review findings, 2026-12-02), D6AlertPipeline, composeClassification(), D6HealthEmitter, probeStoreAvailability(), verifyProviderGenesis() (+31 more)

### Community 3 - "d6Runner.test.ts"
Cohesion: 0.06
Nodes (35): D6_MIGRATIONS, D6Migration, D6ClassificationInsert, D6ObservationInsert, D6RunCompletion, D6RunRegistration, D6StoreError, D6StoreOptions (+27 more)

### Community 4 - "cn"
Cohesion: 0.06
Nodes (39): AccordionContent(), AccordionItem(), AccordionTrigger(), Avatar(), AvatarFallback(), AvatarImage(), CardAction(), CardDescription() (+31 more)

### Community 5 - "sidebar.tsx"
Cohesion: 0.07
Nodes (33): Separator(), SidebarContent(), SidebarContext, SidebarContextProps, SidebarFooter(), SidebarGroup(), SidebarGroupAction(), SidebarGroupContent() (+25 more)

### Community 6 - "react"
Cohesion: 0.07
Nodes (24): class-variance-authority@^0.7.1, class-variance-authority, react, Alert(), AlertDescription(), AlertTitle(), alertVariants, Badge() (+16 more)

### Community 7 - "snapshotContract.ts"
Cohesion: 0.10
Nodes (44): Snapshot contract v2 adoption — 2026-11-21 (D-01 M1-sourcing extension, strict v2-only), F. Preservation verification, WSOL_MINT, Contract-sharing mechanism (producer ↔ consumer), RAW_SNAPSHOT, SNAPSHOT, bool(), CANONICAL_WSOL_MINT (+36 more)

### Community 8 - "stablePointer.ts"
Cohesion: 0.08
Nodes (39): buildStablePointer(), CHECKSUM_ASSET_NAME, COMPLETENESS_STAGES, parseAssetDigest(), parsePublicationProvenance(), parseStablePointer(), PROVENANCE_ASSET_NAME, PUBLICATION_PROVENANCE_KEYS (+31 more)

### Community 9 - "claims.tsx"
Cohesion: 0.12
Nodes (25): Claims(), epochLabel(), FactRow(), rootsMatch(), STATE_META, TxStatusRow(), WalletClaimCard(), MiniStat() (+17 more)

### Community 10 - "with"
Cohesion: 0.05
Nodes (40): concurrency, cancel-in-progress, group, defaults, if, runs-on, steps, run (+32 more)

### Community 11 - "use-toast.ts"
Cohesion: 0.09
Nodes (32): inter, metadata, RootLayout(), viewport, SolanaProviders(), Toast, ToastAction, ToastActionElement (+24 more)

### Community 12 - "d6Observation.test.ts"
Cohesion: 0.08
Nodes (33): validateEventDeliveryIndependence(), bindIdentityToScope(), D6GenesisStatus, D6InventoryScope, D6ProviderQualification, D6ScopeBindingResult, D6UpstreamDisclosure, isRetiredGraveVaultProgramId() (+25 more)

### Community 13 - "graveyard.tsx"
Cohesion: 0.10
Nodes (33): lucide-react, CriteriaRow(), FILTERS, LifecycleStepper(), PoolSheet(), Row(), SheetSectionTitle(), SortKey (+25 more)

### Community 14 - "claimsD6Gate.test.ts"
Cohesion: 0.09
Nodes (35): AMM, artifactText(), assertIntermediateDeploymentState(), BALANCES, buildChain(), callRoute(), ChainOptions, claimableView() (+27 more)

### Community 15 - "overrides"
Cohesion: 0.05
Nodes (38): brace-expansion, overrides, ajv, @babel/core, baseline-browser-mapping, brace-expansion, browserslist, cross-spawn (+30 more)

### Community 16 - "claimsContract.ts"
Cohesion: 0.11
Nodes (37): Security review & hardening — 2026-10-31 (full regression + security pass), canonicalQueryWallet(), CLAIMS_SINK_LEDGER_SCHEMA_VERSION, ClaimsError, DISTRIBUTION_FORMAT_VERSION, expectedClaimAmountLamports(), hex32(), isObj() (+29 more)

### Community 17 - "d6Acceptance17x6.test.ts"
Cohesion: 0.07
Nodes (34): RegistryFacts, ChainAccountsOptions, AMM, artifactText(), BALANCES, buildChain(), ChainAccountsOptions, ChainOptions (+26 more)

### Community 18 - "ci.yml"
Cohesion: 0.06
Nodes (35): concurrency, cancel-in-progress, group, env, BUN_VERSION, GY_TEST_DATABASE_URL, POSTGRES_DB, POSTGRES_PASSWORD (+27 more)

### Community 19 - "observation.ts"
Cohesion: 0.10
Nodes (31): authoritativeCapable(), D6_CLASSIFICATION_VALUES, D6Classification, D6ClassificationResult, D6ScopeExclusion, D6ObservationConfig, D6GenesisCheck, D6IndependenceResolver (+23 more)

### Community 20 - "health.ts"
Cohesion: 0.09
Nodes (17): D6AlertDeliveryDeps, D6CoordinationHealth, D6DatabaseHealth, D6EventSpool, D6HealthDeliveryAttemptResult, D6HealthDeliveryState, D6HealthDeps, D6HealthEvent (+9 more)

### Community 21 - "watchlist.tsx"
Cohesion: 0.15
Nodes (32): AlertRow(), EventRow(), Fleet(), FleetBanner(), fmtClockMs(), SEVERITY_TONE, TransportBanner(), KIND_STYLE (+24 more)

### Community 22 - "d6HealthCoordination.test.ts"
Cohesion: 0.05
Nodes (24): D6AdmissionDecision, D6AdmissionRequest, D6CoordinationConfig, D6CoordinationEnv, D6CoordinationLoadResult, D6CoordinationMode, D6CoordinationUnavailableError, InFlightReservation (+16 more)

### Community 23 - "claimsStablePointerResolver.ts"
Cohesion: 0.11
Nodes (29): CLAIMS_ARTIFACT_ASSET_NAME, CLAIMS_CHECKSUM_ASSET_NAME, CLAIMS_MANIFEST_ASSET_NAME, CLAIMS_MANIFEST_SCHEMA, CLAIMS_POINTER_KEYS, CLAIMS_POINTER_SCHEMA, CLAIMS_STABLE_REF_DEFAULT, CLAIMS_VERSIONED_TAG_PATTERN (+21 more)

### Community 24 - "suppression.ts"
Cohesion: 0.07
Nodes (41): dynamic, GET(), runtime, WalletClaimInput, DEFAULT_CLAIMS_RPC_HOST, CLAIMS_ACTIONABILITY_GATE_NOTE, isClaimsActionabilityGateInvalid(), INVENTORY_SCHEMA_ID (+33 more)

### Community 25 - "dependencies"
Cohesion: 0.06
Nodes (31): dependencies, lucide-react@^0.525.0, postcss@^8.5.31, @radix-ui/react-checkbox@^1.3.2, @radix-ui/react-context-menu@^2.2.15, @radix-ui/react-dialog@^1.1.14, @radix-ui/react-dropdown-menu@^2.1.15, @radix-ui/react-label@^2.1.7 (+23 more)

### Community 26 - "ref_bun_test"
Cohesion: 0.11
Nodes (14): dynamic, GET(), runtime, SnapshotSourceDeps, TransportReasonCode, resolveSnapshotArtifact(), D6_DIR, FORBIDDEN_IDENTIFIERS (+6 more)

### Community 27 - "d6Reconcile.test.ts"
Cohesion: 0.09
Nodes (29): DistributionEntry, entryForWallet(), ClaimsSourceDeps, ClaimsSourceEnv, ClaimsResolverEnv, D6ArtifactReconciliationStatus, D6D5AcceptanceResolver, d6ReconciliationFromTransport() (+21 more)

### Community 28 - "createD6AlertDelivery"
Cohesion: 0.27
Nodes (9): createD6AlertDelivery(), alertToHealthEvent(), attemptOnChannel(), maybeWriteRecoverySummaryFn(), postJson(), processNewAlertsFn(), qualification(), raiseDeliveryFailureAlert() (+1 more)

### Community 29 - "d6-a-6-10-drill.yml"
Cohesion: 0.05
Nodes (39): concurrency, cancel-in-progress, group, env, name, runs-on, services, steps (+31 more)

### Community 30 - "retention.ts"
Cohesion: 0.17
Nodes (11): ArchiveManifest, ArchiveManifestLine, D6_RETENTION_DEFAULTS, D6_RETENTION_ORDER, D6RetentionConfig, D6RetentionResult, REDACTION_RULES, REDACTIONS (+3 more)

### Community 31 - "pdas.ts"
Cohesion: 0.09
Nodes (29): 7.3 Malformed, incorrectly owned, or misidentified accounts, D. Lifecycle technical design (design only — NOT implemented), CLAIM_RECORD_SEED, ELIGIBILITY_ANCHOR_SEED, ELIGIBILITY_CERT_SEED, eligibilityAnchorPda(), eligibilityCertPda(), LAUNCH_PRICE_SEED (+21 more)

### Community 32 - "data.ts"
Cohesion: 0.07
Nodes (31): 3. Read strategy: per selected pool, on sheet open (recommended), B.1 — A1 (audit finding 5.1) [HIGH] — pool token orientation, B.3 — A3 (audit finding 5.10) [LOW] — criteriaOf hardening, B.4 — A4 (audit finding 5.9) [LOW] — vault instruction reference, B.5 — A5 (audit finding 5.13) [LOW] — score presentation, B.6 — A6 (audit finding 5.7) [LOW] — global footer, B.8 — B2 (audit finding 5.5) [MEDIUM] — genesis-hash cluster verification, B.9 Modification summary (+23 more)

### Community 33 - "inventory.ts"
Cohesion: 0.09
Nodes (26): ATTESTATION_KEYS, canonicalJsonBytes(), canonicalize(), D6_COMPLETENESS_ATTESTATION_TEXT, D6_WALLET_ROLES, D6InventoryAttestation, D6InventoryDocument, D6InventoryParsed (+18 more)

### Community 34 - "protocol.tsx"
Cohesion: 0.11
Nodes (25): Protocol operations & transaction UX — 2026-10-31 (P4.5), ALL_ERRORS, IndexerHealthSummary, PDAS, Protocol(), SCANNER_ERRORS, SCANNER_IX, VAULT_ERRORS (+17 more)

### Community 35 - "accountDecoders.ts"
Cohesion: 0.18
Nodes (22): 2. Canonical SDK usage (no console-side derivation), assertDiscriminator(), decodeClaimRecord(), decodeEligibilityAnchor(), decodeEligibilityCert(), decodeLaunchPrice(), decodePoolRegistry(), decodeSalvageReceipt() (+14 more)

### Community 36 - "package.json"
Cohesion: 0.08
Nodes (25): clsx@^2.1.1, cmdk@^1.1.1, input-otp@^1.4.2, postgres@3.4.7, @radix-ui/react-hover-card@^1.1.14, @radix-ui/react-scroll-area@^1.2.9, @radix-ui/react-select@^2.2.5, @radix-ui/react-tabs@^1.1.12 (+17 more)

### Community 37 - "alert-dialog.tsx"
Cohesion: 0.11
Nodes (19): AlertDialogAction(), AlertDialogCancel(), AlertDialogContent(), AlertDialogDescription(), AlertDialogFooter(), AlertDialogHeader(), AlertDialogOverlay(), AlertDialogPortal() (+11 more)

### Community 38 - "claimsTransport.ts"
Cohesion: 0.13
Nodes (31): DistributionPublic, PreparedClaimInstruction, WalletClaimRecord, WalletClaimState, ClaimsOnchainRead, ArtifactState, asCachedClaimsDisplay(), CLAIMS_REASON_CODES (+23 more)

### Community 39 - "claimsSource.ts"
Cohesion: 0.10
Nodes (31): DistributionArtifact, publicDistribution(), ClaimsActionabilityGate, claimsBytesToPayload(), unavailable(), ClaimsResolution, DEFAULT_CLAIMS_FETCH_TIMEOUT_MS, DEFAULT_CLAIMS_MAX_AGE_MS (+23 more)

### Community 40 - "rpc.ts"
Cohesion: 0.13
Nodes (14): D6Cluster, assertSlot(), D6BatchResponse, D6RpcError, D6RpcFailureKind, D6SingleResponse, decodeAccountJson(), httpRpcAdapter() (+6 more)

### Community 41 - "ownerCommit.ts"
Cohesion: 0.09
Nodes (16): D6-5 remediation — review findings 1–4 (PR #23 review; §7.2, §8.6, §14.1–14.3, §17.6) — 2026-12-02 (feat/d6-5-suppression-watchlist), D6InventoryParseResult, D6ApprovedVersionHistory, D6ApprovingReview, D6CommitInfo, D6CommitVerification, D6DecisionRecordResolution, D6HistoryVersionFailure (+8 more)

### Community 42 - "stablePointerResolver.test.ts"
Cohesion: 0.11
Nodes (19): SnapshotResolverStage, DEFAULT_MAX_JSON_BYTES, artifactBytes(), assetUrl(), bytesResponse(), checksumBytesFor(), deps(), dispatchDeps() (+11 more)

### Community 43 - "generate-fixture.ts"
Cohesion: 0.14
Nodes (9): a, b, digest, enrichments, indexerCheckout, NOW_MS, outPath, snap (+1 more)

### Community 44 - "d6Classify.test.ts"
Cohesion: 0.10
Nodes (20): D6InventoryFact, D6RecordValidation, D6InventoryProvider, AMM, APPROVED, compose(), independenceRecordFixture(), LP_MINT (+12 more)

### Community 45 - "graphify.yml"
Cohesion: 0.09
Nodes (21): permissions, runs-on, steps, concurrency, cancel-in-progress, group, jobs, build-graph (+13 more)

### Community 46 - "config.ts"
Cohesion: 0.14
Nodes (21): classify(), D6_CLUSTERS, D6_HEAD_LAG_TOLERANCE_SLOTS, D6ConfigError, D6ConfigErrorKind, D6ConfigLoadResult, fail(), isBase58_32Bytes() (+13 more)

### Community 47 - "protocolLive.ts"
Cohesion: 0.16
Nodes (22): B.7 — B1 (audit finding 5.4) [MEDIUM] — unified RPC configuration, b64ToBytes(), base58Encode(), decodeScannerConfigLive(), decodeVaultConfigLive(), DEFAULT_DEVNET_RPC_HOST, EpochInfoValue, EpochTelemetry (+14 more)

### Community 48 - "snapshotTransport.ts"
Cohesion: 0.18
Nodes (19): Eligibility visualization honesty — 2026-10-31 (P4.2: audit D5/D6), Defense in depth, asCachedDisplay(), effectiveTransportState(), hydrateTransportPayload(), isObj(), optFinite(), optStr() (+11 more)

### Community 49 - "machine.ts"
Cohesion: 0.10
Nodes (25): ALL_EVENTS, Edge, PATHS, run(), commit(), failureNote(), initialTxState(), isTerminalTxState() (+17 more)

### Community 50 - "compilerOptions"
Cohesion: 0.10
Nodes (19): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+11 more)

### Community 51 - "components.json"
Cohesion: 0.11
Nodes (17): aliases, components, hooks, lib, ui, utils, iconLibrary, rsc (+9 more)

### Community 52 - "form.tsx"
Cohesion: 0.21
Nodes (11): FormControl(), FormDescription(), FormFieldContext, FormFieldContextValue, FormItem(), FormItemContext, FormItemContextValue, FormLabel() (+3 more)

### Community 53 - "watchlist.ts"
Cohesion: 0.09
Nodes (24): D6WatchlistAlert, D6WatchlistClaimEvidence, D6WatchlistDeliveryVisibility, D6WatchlistEntry, D6WatchlistInventoryVersion, D6WatchlistReader, D6WatchlistReaderOptions, D6WatchlistReconciliationEvidence (+16 more)

### Community 54 - "claimsD4.test.ts"
Cohesion: 0.21
Nodes (17): AMM, artifactText(), BALANCES, chain(), claimableView(), envelope(), hex(), MINT (+9 more)

### Community 55 - "menubar.tsx"
Cohesion: 0.12
Nodes (12): Menubar(), MenubarCheckboxItem(), MenubarContent(), MenubarItem(), MenubarLabel(), MenubarPortal(), MenubarRadioItem(), MenubarSeparator() (+4 more)

### Community 56 - "claimsOnchain.ts"
Cohesion: 0.14
Nodes (18): preparedInstruction(), fetchClaimsEpoch(), hex(), readClaimsOnchain(), toStr(), tsMs(), fetchPoolRegistry(), fetchSalvageReceipt() (+10 more)

### Community 57 - "updates"
Cohesion: 0.12
Nodes (15): npm-security, applies-to, patterns, day, interval, time, timezone, updates (+7 more)

### Community 58 - "shell.tsx"
Cohesion: 0.22
Nodes (11): BrandMark(), INSTALL_SUGGESTIONS, NAV, NavList(), Shell(), shortAddr(), TopBar(), ViewId (+3 more)

### Community 59 - "d6-a-6-10-local-fork-drill.ts"
Cohesion: 0.12
Nodes (23): AckBody, dynamic, POST(), runtime, dynamic, GET(), runtime, createD6AlertStore() (+15 more)

### Community 60 - "@solana/web3.js"
Cohesion: 0.15
Nodes (11): @solana/web3.js@1, @solana/web3.js, entryProofVerifies(), BYTE_PINS, VENDOR, compareBytes(), computeLeaf(), hashPair() (+3 more)

### Community 61 - "devDependencies"
Cohesion: 0.13
Nodes (15): devDependencies, bun-types@^1.3.4, eslint@^9, @tailwindcss/postcss@^4, tw-animate-css@^1.3.5, @types/react@^19, @types/react-dom@^19, typescript@^5 (+7 more)

### Community 62 - "carousel.tsx"
Cohesion: 0.17
Nodes (13): Carousel(), CarouselApi, CarouselContent(), CarouselContext, CarouselContextProps, CarouselItem(), CarouselNext(), CarouselOptions (+5 more)

### Community 63 - ".processBatch"
Cohesion: 0.36
Nodes (8): 10. Retention archive-recovery corrections (third review round, PR #21, 2026-12-02), buildArchiveBatch(), createD6RetentionExecutor(), batchAlreadyArchivedAndVerified(), hasUnresolvedPublishIntent(), logAction(), persistedArchiveRef(), redactArchiveRow()

### Community 64 - "ClaimRecord"
Cohesion: 0.09
Nodes (21): Canonical SDK vendoring, Claims flow (operator), Env configuration, LP Claims integration (P4.4) — runbook and contract, Privacy, State vocabulary (normative), What the console still refuses to do, Deliberately out of scope (unchanged by P4.5) (+13 more)

### Community 65 - "[Unreleased]"
Cohesion: 0.09
Nodes (21): Build + reliability — 2026-10-25 (Phase 1: type gate enforced, first CI, template cleanup), Changelog, D6-1 — claims route wiring correction behind the actionability gate — 2026-12-01 (GY-D6-SPEC-002 v1.15 §14.5, GY-D6-ODR-001 v1.3), D6-2 — read-only claim-observation service, identity binding, and claim-state classification — 2026-12-02 (GY-D6-SPEC-002 v1.16-draft §8/§9/§10/§11, §18.1 "PR 3"; GY-D6-ODR-001 v1.4), D6-3 corrections round — PR #21 review findings — 2026-12-02 (same branch, same PR; reviewed head `4a727c8` preserved), D6-3 final correction round 2 — PR #21 review findings 3 — 2026-12-02 (same branch, same PR; prior heads untouched), D6-3 final corrections round — PR #21 review findings 2 — 2026-12-02 (same branch, same PR; head `19bbdf2` untouched), D6-3 retention archive-recovery corrections — third review round — 2026-12-02 (same branch, same PR; prior heads untouched) (+13 more)

### Community 66 - "estimator.ts"
Cohesion: 0.17
Nodes (13): B.2 — A2 (audit finding 5.11) [LOW] — estimator input orientation, EconomicEstimate, estimateSalvageEconomics(), EstimatorConfigInputs, EstimatorCostInputs, EstimatorPoolInputs, reject(), CONFIG (+5 more)

### Community 68 - "PoolRegistry"
Cohesion: 0.16
Nodes (25): LP Claims integration — 2026-10-31 (P4.4), Data planes, 10. What this design deliberately does NOT do, 11. Test plan (defined now, executed at implementation time), 12. Implementation surface estimate (for the O4 decision), 1. Account set and fact ownership, 4. RPC commitment, endpoint, and transport, 5.1 Explicit account-read model (no nullable reads) (+17 more)

### Community 70 - "D6Rpc"
Cohesion: 0.09
Nodes (9): 1. What D6-2 is, 2. Read-only guarantees (§16.1), 3. Missing owner inputs (fail closed), 4. Documented deviations (reported, not silent), 5. What D6-2 does NOT do, D6 Monitoring — Observation Service (D6-2), D6CoordinationPoint, D6Rpc (+1 more)

### Community 71 - "createGitHubOwnerCommitSource"
Cohesion: 0.28
Nodes (6): createGitHubOwnerCommitSource(), getCommitDetail(), getJsonAllPages(), getJsonWithRes(), nextPageUrl(), VerificationUnavailableError

### Community 72 - "page.tsx"
Cohesion: 0.26
Nodes (13): Hygiene + honesty — 2026-10-30 (P4.1 Step 0: audit remediation, owner-approved), GraveYieldConsole(), ClaimsBanner(), Graveyard(), resolvePools(), fmtDays(), fmtNum(), fmtSol() (+5 more)

### Community 73 - "context-menu.tsx"
Cohesion: 0.12
Nodes (9): ContextMenuCheckboxItem(), ContextMenuContent(), ContextMenuItem(), ContextMenuLabel(), ContextMenuRadioItem(), ContextMenuSeparator(), ContextMenuShortcut(), ContextMenuSubContent() (+1 more)

### Community 75 - "next.config.ts"
Cohesion: 0.18
Nodes (9): CSP, nextConfig, root, securityHeaders, next@^16.4.6, next, HeaderRow, HeaderTable (+1 more)

### Community 76 - "d6AlertsPg.test.ts"
Cohesion: 0.10
Nodes (5): D6_GENESIS_HASH_TABLE, createLocalOnlyCoordination(), nextId(), b58(), wallet()

### Community 77 - "d6AlertDelivery.test.ts"
Cohesion: 0.14
Nodes (9): createD6AlertPipeline(), D6_CRITICAL_ACK_TIMEOUT_MS, D6AlertRecord, D6AlertTransitionRequest, D6DeliveryState, D6DeliveryStateHistoryEntry, D6IndependenceRecord, insertOne() (+1 more)

### Community 78 - "chart.tsx"
Cohesion: 0.27
Nodes (10): ChartConfig, ChartContainer(), ChartContext, ChartContextProps, ChartLegendContent(), ChartStyle(), ChartTooltipContent(), getPayloadConfigFromPayload() (+2 more)

### Community 79 - "drawer.tsx"
Cohesion: 0.22
Nodes (7): DrawerContent(), DrawerDescription(), DrawerFooter(), DrawerHeader(), DrawerOverlay(), DrawerPortal(), DrawerTitle()

### Community 80 - "select.tsx"
Cohesion: 0.22
Nodes (7): SelectContent(), SelectItem(), SelectLabel(), SelectScrollDownButton(), SelectScrollUpButton(), SelectSeparator(), SelectTrigger()

### Community 81 - "navigation-menu.tsx"
Cohesion: 0.24
Nodes (9): NavigationMenu(), NavigationMenuContent(), NavigationMenuIndicator(), NavigationMenuItem(), NavigationMenuLink(), NavigationMenuList(), NavigationMenuTrigger(), navigationMenuTriggerStyle (+1 more)

### Community 82 - "stablePointerResolver.ts"
Cohesion: 0.21
Nodes (20): Validation / rejection behaviour in the console, bytesToPayload(), DEFAULT_FETCH_TIMEOUT_MS, DEFAULT_MAX_ARTIFACT_BYTES, errText(), redactUrlForDisplay(), resolveSnapshotSource(), scrubUrl() (+12 more)

### Community 83 - "eslint.config.mjs"
Cohesion: 0.25
Nodes (5): __dirname, eslintConfig, __filename, eslint-config-next@^16.1.1, eslint-config-next

### Community 84 - "scripts"
Cohesion: 0.29
Nodes (7): scripts, build, dev, lint, start, test, typecheck

### Community 85 - "errors.ts"
Cohesion: 0.38
Nodes (6): assertNotGraveYieldError(), DecodedGraveYieldError, decodeGraveYieldError(), decodeGraveYieldErrorCode(), ERROR_TABLE, ErrorMeta

### Community 86 - "next-themes"
Cohesion: 0.33
Nodes (4): next-themes@^0.4.6, sonner@^2.0.6, next-themes, sonner

### Community 88 - "tailwindcss"
Cohesion: 0.33
Nodes (5): tailwindcss-animate@^1.0.7, tailwindcss@^4, tailwindcss, tailwindcss-animate, config

### Community 89 - "buildHistory"
Cohesion: 0.47
Nodes (6): buildHistory(), b64(), filesFor(), handler(), inventoryDoc(), pk()

### Community 90 - "buildInventoryChain"
Cohesion: 0.50
Nodes (4): buildInventoryChain(), b64(), serveInventory(), pk()

### Community 94 - "d6Retention.test.ts"
Cohesion: 0.14
Nodes (5): ArchiveBatch, ArchiveWriteResult, D6RetentionEntity, defaultRetentionQueries(), RetentionCandidateSet

### Community 95 - "D6-4 — Alerts, Delivery, Escalation, and Audit Visibility (§18.1 PR 5)"
Cohesion: 0.13
Nodes (14): Console suppression + watchlist UI (D6-5, §18.1 PR 6), D1. What D6-4 adds (§18.1 PR 5 scope), D2. §12.5 alert generation, priorities, dedup, D3. §12.8 event-delivery state machine (§17.18), D4. Delivery pipeline (mechanisms 1–3 and 5) — at-least-once, D5. Machine vs. human acknowledgment, D6-4 — Alerts, Delivery, Escalation, and Audit Visibility (§18.1 PR 5), D6. Missing owner inputs and unqualified capabilities (fail closed, named) (+6 more)

### Community 96 - "D6AlertStore"
Cohesion: 0.17
Nodes (3): D6AlertStore, deliveryConfigurationAlertKey(), escalationRenotifyAlertKey()

### Community 98 - "breadcrumb.tsx"
Cohesion: 0.20
Nodes (8): @radix-ui/react-slot@^1.2.3, @radix-ui/react-slot, BreadcrumbEllipsis(), BreadcrumbItem(), BreadcrumbLink(), BreadcrumbList(), BreadcrumbPage(), BreadcrumbSeparator()

### Community 101 - "D6 Monitoring — Persistence, Scheduling, Health, Retention (D6-3)"
Cohesion: 0.22
Nodes (8): 2. Concurrency guarantees and their honest limits, 3. Health monitoring (D6-4 boundary respected), 4. Retention and archival, 5. Missing owner inputs (fail closed, named — never invented), 6. Tests, 8. Final corrections round (PR #21 review findings 2, 2026-12-02), 9. Final correction round 2 (PR #21 review findings 3, 2026-12-02), D6 Monitoring — Persistence, Scheduling, Health, Retention (D6-3)

### Community 102 - "Console snapshot contract — schemaVersion 2 (D-01 M1-sourcing extension)"
Cohesion: 0.22
Nodes (8): Console snapshot contract — schemaVersion 2 (D-01 M1-sourcing extension), Counts consistency (drift is a rejection), Producer/consumer lockstep (cross-repo mechanism), Regenerating a v1 artifact (operator path), Rollout / deployment order (no v2 into a v1-only console), The artifact (schemaVersion 2), Version policy — strict v2-only (explicit decision), WSOL sourcing semantics (the v2 addition, D-01 / GY-M1-ODR-001 §3)

### Community 104 - "Snapshot stable-pointer resolution — Console-side production contract"
Cohesion: 0.22
Nodes (8): 1. Why a two-step resolver, 2. The resolution chain (fail-closed at every step), 3. Failure taxonomy (the envelope names WHERE it failed), 4. Configuration (server-side only), 5. Honesty and security properties, 6. Terminology — two distinct protections, never conflated, 7. Testing, Snapshot stable-pointer resolution — Console-side production contract

### Community 105 - "Fleet ingestion — the Salvor Fleet view's data contract (P4.3)"
Cohesion: 0.25
Nodes (8): Client-side double gate, Console configuration, Explicit out of scope, Fleet ingestion — the Salvor Fleet view's data contract (P4.3), Operator runbook, The state machine, What the fleet actually writes, What the view does and does not show

### Community 107 - "Snapshot artifact transport (P4.1 Step 1)"
Cohesion: 0.25
Nodes (8): Explicitly out of scope (Step 1), Operator runbook, Refresh semantics, Snapshot artifact transport (P4.1 Step 1), Sources, The four artifact states, The question this answers, What the test battery proves

### Community 113 - "GraveYield Console — Phase 2 Implementation Report"
Cohesion: 0.29
Nodes (6): A. Baseline verification, C. Deferred findings and owner-gated items (NOT implemented, by instruction), E. Test and build results (exact commands, actual results), G. Remaining risks, GraveYield Console — Phase 2 Implementation Report, H. Final assessment

### Community 114 - ".runPass"
Cohesion: 0.33
Nodes (3): D6RetentionExecutorDeps, deterministicBatchId(), planRetentionCycle()

### Community 115 - "Vendored canonical SDK — `@graveyield/sdk`"
Cohesion: 0.29
Nodes (6): Canonical source, Compatibility note, Import-shim files (`borsh.js`, `discriminators.js`, `pdas.js`, `web3compat.js`), Runtime boundary, Transcribed file (golden-vector pinned, not byte-identical), Vendored canonical SDK — `@graveyield/sdk`

### Community 116 - "D6-1 — route wiring correction and actionability gate (2026-12-01)"
Cohesion: 0.33
Nodes (6): D6-1 — route wiring correction and actionability gate (2026-12-01), D6-F01 — the stable-pointer source was unreachable through the route, Not delivered by D6-1 (tracked, not forgotten), Release conditions, The actionability gate — `GY_CLAIMS_ACTIONABILITY_GATE`, Verification

### Community 117 - "Committed snapshot fixture — provenance"
Cohesion: 0.33
Nodes (5): Committed snapshot fixture — provenance, Current fixture digest, Pinned producer version, Regeneration procedure, What is real, what is synthetic

### Community 118 - "D4 — claims artifact verification, stable pointer, and on-chain binding (2026-11-27)"
Cohesion: 0.40
Nodes (5): D4 — claims artifact verification, stable pointer, and on-chain binding (2026-11-27), Environment, Production source enforcement (D4 review), Required verification before a claim is actionable, Stale/cached data is informational-only

### Community 119 - "7. Failure handling (all fail-closed, all explicit)"
Cohesion: 0.40
Nodes (5): 7.1 Account absence, 7.2 RPC failures and partial reads, 7.4 Stale reads must not overwrite newer results, 7.5 Cluster time and certificate expiry (no local-time substitution), 7. Failure handling (all fail-closed, all explicit)

## Knowledge Gaps
- **26 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `cn()` connect `cn` to `sidebar.tsx`, `react`, `claims.tsx`, `use-toast.ts`, `graveyard.tsx`, `watchlist.tsx`, `protocol.tsx`, `alert-dialog.tsx`, `form.tsx`, `menubar.tsx`, `shell.tsx`, `carousel.tsx`, `page.tsx`, `context-menu.tsx`, `chart.tsx`, `drawer.tsx`, `select.tsx`, `navigation-menu.tsx`, `breadcrumb.tsx`?**
  _High betweenness centrality (0.158) - this node is a cross-community bridge._
- **Should `fleetContract.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06729264475743349 - nodes in this community are weakly interconnected._
- **Why does `@solana/web3.js` connect `@solana/web3.js` to `claims.tsx`, `use-toast.ts`, `d6Observation.test.ts`, `claimsD6Gate.test.ts`, `claimsContract.ts`, `d6Acceptance17x6.test.ts`, `suppression.ts`, `d6Reconcile.test.ts`, `pdas.ts`, `data.ts`, `inventory.ts`, `accountDecoders.ts`, `package.json`, `claimsSource.ts`, `ownerCommit.ts`, `d6Classify.test.ts`, `config.ts`, `protocolLive.ts`, `claimsD4.test.ts`, `claimsOnchain.ts`, `d6-a-6-10-local-fork-drill.ts`?**
  _High betweenness centrality (0.129) - this node is a cross-community bridge._
- **Should `alerts.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06829573934837092 - nodes in this community are weakly interconnected._
- **Why does `react` connect `react` to `cn`, `sidebar.tsx`, `claims.tsx`, `use-toast.ts`, `graveyard.tsx`, `watchlist.tsx`, `dependencies`, `protocol.tsx`, `package.json`, `alert-dialog.tsx`, `form.tsx`, `menubar.tsx`, `shell.tsx`, `carousel.tsx`, `page.tsx`, `context-menu.tsx`, `chart.tsx`, `drawer.tsx`, `select.tsx`, `navigation-menu.tsx`, `breadcrumb.tsx`?**
  _High betweenness centrality (0.070) - this node is a cross-community bridge._
- **Should `runner.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.055944055944055944 - nodes in this community are weakly interconnected._
- **Should `d6Runner.test.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05660377358490566 - nodes in this community are weakly interconnected._