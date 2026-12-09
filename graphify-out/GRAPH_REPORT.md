# Graph Report - graveyield-console  (2026-12-09)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 2342 nodes · 5198 edges · 113 communities (86 shown, 27 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 71 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `96c99055`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Community 0
- Community 1
- Community 2
- Community 3
- Community 4
- Community 5
- Community 6
- Community 7
- Community 8
- Community 9
- Community 10
- Community 11
- Community 12
- Community 13
- Community 14
- Community 15
- Community 16
- Community 17
- Community 18
- Community 19
- Community 20
- Community 21
- Community 22
- Community 23
- Community 24
- Community 25
- Community 26
- Community 27
- Community 28
- Community 29
- Community 30
- Community 31
- Community 32
- Community 33
- Community 34
- Community 35
- Community 36
- Community 37
- Community 38
- Community 39
- Community 40
- Community 41
- Community 42
- Community 43
- Community 44
- Community 45
- Community 46
- Community 47
- Community 48
- Community 49
- Community 50
- Community 51
- Community 52
- Community 53
- Community 54
- Community 55
- Community 56
- Community 57
- Community 58
- Community 59
- Community 60
- Community 61
- Community 62
- Community 63
- Community 64
- Community 65
- Community 66
- Community 67
- Community 68
- Community 69
- Community 70
- Community 71
- Community 72
- Community 73
- Community 74
- Community 75
- Community 76
- Community 77
- Community 78
- Community 79
- Community 80
- Community 81
- Community 82
- Community 83
- Community 84
- Community 85
- Community 86
- Community 87
- Community 88
- Community 89
- Community 90
- Community 91
- Community 92
- Community 93
- Community 94
- Community 95
- Community 96
- Community 97
- Community 98
- Community 99
- Community 100
- Community 101
- Community 102
- Community 103
- Community 104
- Community 105
- Community 106
- Community 107
- Community 108
- Community 109
- Community 110
- Community 111
- Community 112

## God Nodes (most connected - your core abstractions)
1. `cn()` - 258 edges
2. `react` - 56 edges
3. `PoolSheet()` - 34 edges
4. `runD6TickOnce()` - 34 edges
5. `overrides` - 33 edges
6. `@solana/web3.js` - 31 edges
7. `lucide-react` - 29 edges
8. `ToneBadge()` - 24 edges
9. `Button()` - 23 edges
10. `Protocol()` - 22 edges

## Surprising Connections (you probably didn't know these)
- `unavailable()` --calls--> `transportDataState()`  [EXTRACTED]
  src/lib/gy/snapshotSource.ts → src/lib/gy/snapshotTransport.ts
- `unavailable()` --calls--> `transportDataState()`  [EXTRACTED]
  src/lib/gy/snapshotSource.ts → src/lib/gy/snapshotTransport.ts
- `DialogFooter()` --calls--> `cn()`  [EXTRACTED]
  src/components/ui/dialog.tsx → src/lib/utils.ts
- `c6()` --calls--> `criteriaOf()`  [EXTRACTED]
  src/lib/gy/__tests__/eligibilityHonesty.test.ts → src/lib/gy/estimator.ts
- `AlertDialogDescription()` --calls--> `cn()`  [EXTRACTED]
  src/components/ui/alert-dialog.tsx → src/lib/utils.ts

## Import Cycles
- None detected.

## Communities (113 total, 27 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.07
Nodes (61): dynamic, GET(), runtime, FLEET_ALERT_SEVERITIES, FLEET_CLOCK_SKEW_TOLERANCE_MS, FLEET_DEFAULT_MAX_AGE_MS, FLEET_EVENT_TYPES, FLEET_EXECUTION_STATES (+53 more)

### Community 1 - "Community 1"
Cohesion: 0.05
Nodes (56): claimedDetectionAlertKey(), claimEvidenceSignalAlertKey(), d5GatedAlertKey(), D6_ALERT_DELIVERY_DEFAULTS, D6_ALERT_PRIORITIES, D6_CRITICAL_ACK_TIMEOUT_MS, D6_DELIVERY_ATTEMPT_KINDS, D6_DELIVERY_STATES (+48 more)

### Community 2 - "Community 2"
Cohesion: 0.06
Nodes (41): D6AlertPipeline, planLatencyBudgetAlert(), planProviderFreshnessAlert(), authoritativeCapable(), composeClassification(), D6ObservationConfig, D6CoordinationConfig, D6HealthEmitter (+33 more)

### Community 3 - "Community 3"
Cohesion: 0.05
Nodes (33): AckBody, dynamic, POST(), runtime, dynamic, GET(), runtime, createD6AlertStore() (+25 more)

### Community 4 - "Community 4"
Cohesion: 0.06
Nodes (43): AccordionContent(), AccordionItem(), AccordionTrigger(), Avatar(), AvatarFallback(), AvatarImage(), BreadcrumbEllipsis(), BreadcrumbItem() (+35 more)

### Community 5 - "Community 5"
Cohesion: 0.06
Nodes (42): Separator(), Sheet(), SheetContent(), SheetDescription(), SheetFooter(), SheetHeader(), SheetOverlay(), SheetPortal() (+34 more)

### Community 6 - "Community 6"
Cohesion: 0.07
Nodes (24): class-variance-authority, react, Alert(), AlertDescription(), AlertTitle(), alertVariants, Checkbox(), HoverCardContent() (+16 more)

### Community 7 - "Community 7"
Cohesion: 0.10
Nodes (38): WSOL_MINT, RAW_SNAPSHOT, SNAPSHOT, bool(), CANONICAL_WSOL_MINT, criterionState(), exactKeys(), int() (+30 more)

### Community 8 - "Community 8"
Cohesion: 0.10
Nodes (38): buildStablePointer(), CHECKSUM_ASSET_NAME, COMPLETENESS_STAGES, parseAssetDigest(), parsePublicationProvenance(), parseStablePointer(), PROVENANCE_ASSET_NAME, PUBLICATION_PROVENANCE_KEYS (+30 more)

### Community 9 - "Community 9"
Cohesion: 0.09
Nodes (31): epochLabel(), FactRow(), rootsMatch(), STATE_META, TxStatusRow(), WalletClaimCard(), shortAddr(), base64Of() (+23 more)

### Community 10 - "Community 10"
Cohesion: 0.05
Nodes (40): concurrency, cancel-in-progress, group, defaults, if, runs-on, steps, run (+32 more)

### Community 11 - "Community 11"
Cohesion: 0.09
Nodes (32): inter, metadata, RootLayout(), viewport, SolanaProviders(), Toast, ToastAction, ToastActionElement (+24 more)

### Community 12 - "Community 12"
Cohesion: 0.07
Nodes (35): @solana/web3.js, validateEventDeliveryIndependence(), bindIdentityToScope(), D6GenesisStatus, D6IndependenceRecord, D6InventoryScope, D6ProviderQualification, D6ScopeBindingResult (+27 more)

### Community 13 - "Community 13"
Cohesion: 0.11
Nodes (31): CriteriaRow(), FILTERS, Graveyard(), LifecycleStepper(), PoolSheet(), Row(), SheetSectionTitle(), SortKey (+23 more)

### Community 14 - "Community 14"
Cohesion: 0.09
Nodes (35): AMM, artifactText(), assertIntermediateDeploymentState(), BALANCES, buildChain(), callRoute(), ChainOptions, claimableView() (+27 more)

### Community 15 - "Community 15"
Cohesion: 0.05
Nodes (37): brace-expansion, overrides, ajv, @babel/core, baseline-browser-mapping, brace-expansion, browserslist, cross-spawn (+29 more)

### Community 16 - "Community 16"
Cohesion: 0.12
Nodes (34): CLAIMS_SINK_LEDGER_SCHEMA_VERSION, ClaimsError, DISTRIBUTION_FORMAT_VERSION, expectedClaimAmountLamports(), hex32(), isObj(), parseAndVerifyDistributionFromText(), parseDistributionArtifact() (+26 more)

### Community 17 - "Community 17"
Cohesion: 0.07
Nodes (33): RegistryFacts, ChainAccountsOptions, AMM, artifactText(), BALANCES, buildChain(), ChainAccountsOptions, ChainOptions (+25 more)

### Community 18 - "Community 18"
Cohesion: 0.06
Nodes (35): concurrency, cancel-in-progress, group, env, BUN_VERSION, GY_TEST_DATABASE_URL, POSTGRES_DB, POSTGRES_PASSWORD (+27 more)

### Community 19 - "Community 19"
Cohesion: 0.10
Nodes (32): D6EventDeliveryQualification, D6_CLASSIFICATION_VALUES, D6Classification, D6ClassificationResult, D6ScopeExclusion, D6GenesisCheck, D6IndependenceQualification, D6ProviderRole (+24 more)

### Community 20 - "Community 20"
Cohesion: 0.06
Nodes (19): createD6HealthEmitter(), payloadFor(), postJson(), D6CoordinationHealth, D6DatabaseHealth, D6HealthDeliveryAttemptResult, D6HealthDeliveryState, D6HealthDeps (+11 more)

### Community 21 - "Community 21"
Cohesion: 0.20
Nodes (31): GraveYieldConsole(), Claims(), ClaimsBanner(), AlertRow(), EventRow(), Fleet(), FleetBanner(), fmtClockMs() (+23 more)

### Community 22 - "Community 22"
Cohesion: 0.07
Nodes (18): D6AdmissionDecision, D6AdmissionRequest, D6CoordinationEnv, D6CoordinationLoadResult, D6CoordinationMode, D6CoordinationPoint, D6CoordinationUnavailableError, InFlightReservation (+10 more)

### Community 23 - "Community 23"
Cohesion: 0.11
Nodes (29): CLAIMS_ARTIFACT_ASSET_NAME, CLAIMS_CHECKSUM_ASSET_NAME, CLAIMS_MANIFEST_ASSET_NAME, CLAIMS_MANIFEST_SCHEMA, CLAIMS_POINTER_KEYS, CLAIMS_POINTER_SCHEMA, CLAIMS_STABLE_REF_DEFAULT, CLAIMS_VERSIONED_TAG_PATTERN (+21 more)

### Community 24 - "Community 24"
Cohesion: 0.09
Nodes (29): INVENTORY_SCHEMA_ID, D6InventoryVersionRecord, InventoryRejectionCode, D6_INVENTORY_DEFAULT_DECISION_RECORD_REPO, D6_INVENTORY_DEFAULT_FRESHNESS_DAYS, D6_INVENTORY_DEFAULT_PATH, D6_INVENTORY_DEFAULT_REPO, D6_INVENTORY_DEFAULT_STALE_POLICY (+21 more)

### Community 25 - "Community 25"
Cohesion: 0.06
Nodes (32): dependencies, class-variance-authority@^0.7.1, lucide-react@^0.525.0, @radix-ui/react-context-menu@^2.2.15, @radix-ui/react-dropdown-menu@^2.1.15, @radix-ui/react-menubar@^1.1.15, @radix-ui/react-popover@^1.1.14, @radix-ui/react-radio-group@^1.3.7 (+24 more)

### Community 26 - "Community 26"
Cohesion: 0.10
Nodes (23): dynamic, GET(), runtime, SNAPSHOT_CLOCK_SKEW_TOLERANCE_MS, bytesToPayload(), unavailable(), DEFAULT_FETCH_TIMEOUT_MS, DEFAULT_MAX_ARTIFACT_BYTES (+15 more)

### Community 27 - "Community 27"
Cohesion: 0.09
Nodes (29): DistributionEntry, entryForWallet(), ClaimsSourceDeps, ClaimsSourceEnv, ClaimsResolverEnv, D6ArtifactReconciliationStatus, D6D5AcceptanceResolver, d6ReconciliationFromTransport() (+21 more)

### Community 28 - "Community 28"
Cohesion: 0.14
Nodes (13): createD6AlertDelivery(), alertToHealthEvent(), attemptOnChannel(), maybeWriteRecoverySummaryFn(), postJson(), processNewAlertsFn(), qualification(), raiseDeliveryFailureAlert() (+5 more)

### Community 29 - "Community 29"
Cohesion: 0.10
Nodes (19): D6InventoryFact, D6InventoryProvider, D6RunCompletion, D6RunRegistration, D6WalletWriteInput, b58(), coordinationStub(), deps() (+11 more)

### Community 30 - "Community 30"
Cohesion: 0.09
Nodes (17): ArchiveBatch, ArchiveManifest, ArchiveManifestLine, ArchiveWriteResult, D6_RETENTION_DEFAULTS, D6_RETENTION_ORDER, D6RetentionConfig, D6RetentionEntity (+9 more)

### Community 31 - "Community 31"
Cohesion: 0.09
Nodes (23): CLAIM_RECORD_SEED, ELIGIBILITY_ANCHOR_SEED, ELIGIBILITY_CERT_SEED, eligibilityAnchorPda(), eligibilityCertPda(), LAUNCH_PRICE_SEED, launchPricePda(), LP_HOLDER_POOL_SEED (+15 more)

### Community 32 - "Community 32"
Cohesion: 0.12
Nodes (23): KIND_STYLE, IndexerHealthSummary, CHARTER_INVARIANTS, CLUSTER, CONFIG, EVENT_GENERATOR, INITIAL_EVENTS, initialEvents (+15 more)

### Community 33 - "Community 33"
Cohesion: 0.09
Nodes (27): ATTESTATION_KEYS, canonicalDigest(), canonicalJsonBytes(), canonicalize(), D6_COMPLETENESS_ATTESTATION_TEXT, D6_WALLET_ROLES, D6InventoryAttestation, D6InventoryDocument (+19 more)

### Community 34 - "Community 34"
Cohesion: 0.12
Nodes (19): ALL_ERRORS, PDAS, SCANNER_ERRORS, SCANNER_IX, VAULT_ERRORS, VAULT_IX, Tabs(), TabsContent() (+11 more)

### Community 35 - "Community 35"
Cohesion: 0.14
Nodes (25): assertDiscriminator(), decodeClaimRecord(), decodeEligibilityAnchor(), decodeEligibilityCert(), decodeLaunchPrice(), decodePoolRegistry(), decodeSalvageReceipt(), decodeScannerProtocolConfig() (+17 more)

### Community 36 - "Community 36"
Cohesion: 0.08
Nodes (25): clsx@^2.1.1, postcss@^8.5.31, postgres@3.4.7, @radix-ui/react-avatar@^1.1.10, @radix-ui/react-hover-card@^1.1.14, @radix-ui/react-label@^2.1.7, @radix-ui/react-navigation-menu@^1.2.13, @radix-ui/react-toggle-group@^1.1.10 (+17 more)

### Community 37 - "Community 37"
Cohesion: 0.11
Nodes (19): AlertDialogAction(), AlertDialogCancel(), AlertDialogContent(), AlertDialogDescription(), AlertDialogFooter(), AlertDialogHeader(), AlertDialogOverlay(), AlertDialogPortal() (+11 more)

### Community 38 - "Community 38"
Cohesion: 0.18
Nodes (24): DistributionPublic, PreparedClaimInstruction, WalletClaimState, ArtifactState, CLAIMS_REASON_CODES, ClaimsTransport, ClaimsTransportPayload, hydrateClaimsPayload() (+16 more)

### Community 39 - "Community 39"
Cohesion: 0.13
Nodes (23): DistributionArtifact, publicDistribution(), ClaimsActionabilityGate, claimsBytesToPayload(), unavailable(), ClaimsResolution, DEFAULT_CLAIMS_FETCH_TIMEOUT_MS, DEFAULT_MAX_CLAIMS_ARTIFACT_BYTES (+15 more)

### Community 40 - "Community 40"
Cohesion: 0.13
Nodes (14): D6Cluster, assertSlot(), D6BatchResponse, D6RpcError, D6RpcFailureKind, D6SingleResponse, decodeAccountJson(), httpRpcAdapter() (+6 more)

### Community 41 - "Community 41"
Cohesion: 0.09
Nodes (15): D6InventoryParseResult, D6ApprovedVersionHistory, D6ApprovingReview, D6CommitInfo, D6CommitVerification, D6DecisionRecordResolution, D6HistoryVersionFailure, D6InventoryVerificationConfig (+7 more)

### Community 42 - "Community 42"
Cohesion: 0.12
Nodes (18): DEFAULT_MAX_JSON_BYTES, artifactBytes(), assetUrl(), bytesResponse(), checksumBytesFor(), deps(), dispatchDeps(), env() (+10 more)

### Community 43 - "Community 43"
Cohesion: 0.11
Nodes (16): isBase58_32Bytes(), BASE58_DECODE, decodeBase58To32Bytes(), sha256(), walletAdvisoryLockKey(), a, b, digest (+8 more)

### Community 44 - "Community 44"
Cohesion: 0.11
Nodes (17): D6RecordValidation, AMM, APPROVED, compose(), independenceRecordFixture(), LP_MINT, pk(), POOL (+9 more)

### Community 45 - "Community 45"
Cohesion: 0.09
Nodes (21): permissions, runs-on, steps, concurrency, cancel-in-progress, group, jobs, build-graph (+13 more)

### Community 46 - "Community 46"
Cohesion: 0.13
Nodes (18): classify(), D6_CLUSTERS, D6_GENESIS_HASH_TABLE, D6_HEAD_LAG_TOLERANCE_SLOTS, D6ConfigError, D6ConfigErrorKind, D6ConfigLoadResult, fail() (+10 more)

### Community 47 - "Community 47"
Cohesion: 0.17
Nodes (20): b64ToBytes(), base58Encode(), decodeScannerConfigLive(), decodeVaultConfigLive(), DEFAULT_DEVNET_RPC_HOST, EpochInfoValue, fetchProtocolPulse(), getAccountInfo() (+12 more)

### Community 48 - "Community 48"
Cohesion: 0.16
Nodes (20): ConsoleSnapshot, asCachedDisplay(), effectiveTransportState(), hydrateTransportPayload(), isObj(), optFinite(), optStr(), resolveDisplayPayload() (+12 more)

### Community 49 - "Community 49"
Cohesion: 0.18
Nodes (17): ALL_EVENTS, Edge, PATHS, run(), commit(), failureNote(), isTerminalTxState(), isTxInFlight() (+9 more)

### Community 50 - "Community 50"
Cohesion: 0.10
Nodes (19): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+11 more)

### Community 51 - "Community 51"
Cohesion: 0.11
Nodes (17): aliases, components, hooks, lib, ui, utils, iconLibrary, rsc (+9 more)

### Community 52 - "Community 52"
Cohesion: 0.16
Nodes (14): @radix-ui/react-slot, Badge(), badgeVariants, FormControl(), FormDescription(), FormFieldContext, FormFieldContextValue, FormItem() (+6 more)

### Community 53 - "Community 53"
Cohesion: 0.18
Nodes (14): D6WatchlistSnapshot, DEGRADED_RECONCILIATION, deriveWatchlistSnapshotDisplay(), deriveWatchlistWalletDisplay(), describeReconciliationDegraded(), isoToUnixMs(), WATCHLIST_DISPLAY_STALE_MS, WATCHLIST_SUPPRESSION_COPY (+6 more)

### Community 54 - "Community 54"
Cohesion: 0.21
Nodes (17): AMM, artifactText(), BALANCES, chain(), claimableView(), envelope(), hex(), MINT (+9 more)

### Community 55 - "Community 55"
Cohesion: 0.12
Nodes (12): Menubar(), MenubarCheckboxItem(), MenubarContent(), MenubarItem(), MenubarLabel(), MenubarPortal(), MenubarRadioItem(), MenubarSeparator() (+4 more)

### Community 56 - "Community 56"
Cohesion: 0.20
Nodes (12): preparedInstruction(), deriveObservationPdas(), installChainAccounts(), writer(), buildClaimLpProceedsIx(), metaReadOnly(), metaSigner(), metaWritable() (+4 more)

### Community 57 - "Community 57"
Cohesion: 0.12
Nodes (15): npm-security, applies-to, patterns, day, interval, time, timezone, updates (+7 more)

### Community 58 - "Community 58"
Cohesion: 0.18
Nodes (13): lucide-react, BrandMark(), INSTALL_SUGGESTIONS, NAV, NavList(), Shell(), shortAddr(), TopBar() (+5 more)

### Community 59 - "Community 59"
Cohesion: 0.12
Nodes (9): DropdownMenuCheckboxItem(), DropdownMenuContent(), DropdownMenuItem(), DropdownMenuLabel(), DropdownMenuRadioItem(), DropdownMenuSeparator(), DropdownMenuShortcut(), DropdownMenuSubContent() (+1 more)

### Community 60 - "Community 60"
Cohesion: 0.21
Nodes (7): entryProofVerifies(), compareBytes(), computeLeaf(), hashPair(), HolderEntry, SnapshotMerkleTree, verifyMerkleProof()

### Community 61 - "Community 61"
Cohesion: 0.13
Nodes (15): devDependencies, bun-types@^1.3.4, eslint@^9, @tailwindcss/postcss@^4, tw-animate-css@^1.3.5, @types/react@^19, @types/react-dom@^19, typescript@^5 (+7 more)

### Community 62 - "Community 62"
Cohesion: 0.17
Nodes (13): Carousel(), CarouselApi, CarouselContent(), CarouselContext, CarouselContextProps, CarouselItem(), CarouselNext(), CarouselOptions (+5 more)

### Community 63 - "Community 63"
Cohesion: 0.22
Nodes (9): buildArchiveBatch(), createD6RetentionExecutor(), batchAlreadyArchivedAndVerified(), hasUnresolvedPublishIntent(), logAction(), persistedArchiveRef(), D6RetentionExecutorDeps, deterministicBatchId() (+1 more)

### Community 64 - "Community 64"
Cohesion: 0.21
Nodes (13): dynamic, GET(), runtime, canonicalQueryWallet(), WalletClaimInput, walletClaimView(), CLAIMS_ACTIONABILITY_GATE_NOTE, isClaimsActionabilityGateInvalid() (+5 more)

### Community 65 - "Community 65"
Cohesion: 0.23
Nodes (12): DEFAULT_CLAIMS_MAX_AGE_MS, asCachedClaimsDisplay(), claimsStaleReason(), effectiveClaimsState(), resolveDisplayClaimsPayload(), artifactJson(), deps(), hex() (+4 more)

### Community 66 - "Community 66"
Cohesion: 0.19
Nodes (12): EconomicEstimate, estimateSalvageEconomics(), EstimatorConfigInputs, EstimatorCostInputs, EstimatorPoolInputs, reject(), CONFIG, COSTS_BASE_FEE (+4 more)

### Community 68 - "Community 68"
Cohesion: 0.24
Nodes (11): WalletClaimRecord, ClaimsOnchainRead, DEFAULT_CLAIMS_RPC_HOST, fetchClaimsEpoch(), hex(), readClaimsOnchain(), toStr(), tsMs() (+3 more)

### Community 70 - "Community 70"
Cohesion: 0.24
Nodes (3): D6Rpc, admissionControlledRpc(), issue()

### Community 71 - "Community 71"
Cohesion: 0.28
Nodes (6): createGitHubOwnerCommitSource(), getCommitDetail(), getJsonAllPages(), getJsonWithRes(), nextPageUrl(), VerificationUnavailableError

### Community 72 - "Community 72"
Cohesion: 0.15
Nodes (10): D6WatchlistAlert, D6WatchlistClaimEvidence, D6WatchlistDeliveryVisibility, D6WatchlistEntry, D6WatchlistInventoryVersion, D6WatchlistReader, D6WatchlistReaderOptions, D6WatchlistReconciliationEvidence (+2 more)

### Community 73 - "Community 73"
Cohesion: 0.18
Nodes (7): BYTE_PINS, VENDOR, AccountDisc, ScannerIx, VaultIx, scannerProtocolConfigPda(), vaultProtocolConfigPda()

### Community 75 - "Community 75"
Cohesion: 0.18
Nodes (9): CSP, nextConfig, root, securityHeaders, next@^16.4.6, next, HeaderRow, HeaderTable (+1 more)

### Community 77 - "Community 77"
Cohesion: 0.18
Nodes (10): CopyChip(), CRIT_TONE, criterionTone(), KpiCard(), SplitBar(), Tone, TONE_CHIP, TONE_DOT (+2 more)

### Community 78 - "Community 78"
Cohesion: 0.27
Nodes (10): ChartConfig, ChartContainer(), ChartContext, ChartContextProps, ChartLegendContent(), ChartStyle(), ChartTooltipContent(), getPayloadConfigFromPayload() (+2 more)

### Community 79 - "Community 79"
Cohesion: 0.22
Nodes (7): DrawerContent(), DrawerDescription(), DrawerFooter(), DrawerHeader(), DrawerOverlay(), DrawerPortal(), DrawerTitle()

### Community 80 - "Community 80"
Cohesion: 0.22
Nodes (7): SelectContent(), SelectItem(), SelectLabel(), SelectScrollDownButton(), SelectScrollUpButton(), SelectSeparator(), SelectTrigger()

### Community 81 - "Community 81"
Cohesion: 0.24
Nodes (9): NavigationMenu(), NavigationMenuContent(), NavigationMenuIndicator(), NavigationMenuItem(), NavigationMenuLink(), NavigationMenuList(), NavigationMenuTrigger(), navigationMenuTriggerStyle (+1 more)

### Community 82 - "Community 82"
Cohesion: 0.42
Nodes (9): cancelQuietly(), errText(), isAbort(), isTransportPayload(), resolveSnapshotViaStablePointer(), fetchApiJson(), fetchAssetBytes(), readBodyUnderCap() (+1 more)

### Community 83 - "Community 83"
Cohesion: 0.25
Nodes (5): __dirname, eslintConfig, __filename, eslint-config-next@^16.1.1, eslint-config-next

### Community 84 - "Community 84"
Cohesion: 0.29
Nodes (7): scripts, build, dev, lint, start, test, typecheck

### Community 85 - "Community 85"
Cohesion: 0.38
Nodes (6): assertNotGraveYieldError(), DecodedGraveYieldError, decodeGraveYieldError(), decodeGraveYieldErrorCode(), ERROR_TABLE, ErrorMeta

### Community 86 - "Community 86"
Cohesion: 0.33
Nodes (4): next-themes@^0.4.6, sonner@^2.0.6, next-themes, sonner

### Community 88 - "Community 88"
Cohesion: 0.33
Nodes (5): tailwindcss-animate@^1.0.7, tailwindcss@^4, tailwindcss, tailwindcss-animate, config

### Community 89 - "Community 89"
Cohesion: 0.47
Nodes (6): buildHistory(), b64(), filesFor(), handler(), inventoryDoc(), pk()

### Community 90 - "Community 90"
Cohesion: 0.50
Nodes (4): buildInventoryChain(), b64(), serveInventory(), pk()

## Knowledge Gaps
- **27 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `cn()` connect `Community 4` to `Community 5`, `Community 6`, `Community 9`, `Community 11`, `Community 13`, `Community 21`, `Community 32`, `Community 34`, `Community 37`, `Community 52`, `Community 55`, `Community 58`, `Community 59`, `Community 62`, `Community 77`, `Community 78`, `Community 79`, `Community 80`, `Community 81`?**
  _High betweenness centrality (0.180) - this node is a cross-community bridge._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.06921529175050302 - nodes in this community are weakly interconnected._
- **Why does `@solana/web3.js` connect `Community 12` to `Community 9`, `Community 11`, `Community 14`, `Community 16`, `Community 17`, `Community 24`, `Community 25`, `Community 27`, `Community 31`, `Community 32`, `Community 33`, `Community 35`, `Community 36`, `Community 39`, `Community 41`, `Community 44`, `Community 46`, `Community 47`, `Community 54`, `Community 56`, `Community 60`, `Community 65`, `Community 68`, `Community 73`?**
  _High betweenness centrality (0.154) - this node is a cross-community bridge._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.052313883299798795 - nodes in this community are weakly interconnected._
- **Why does `react` connect `Community 6` to `Community 4`, `Community 5`, `Community 9`, `Community 11`, `Community 13`, `Community 21`, `Community 25`, `Community 32`, `Community 34`, `Community 36`, `Community 37`, `Community 52`, `Community 55`, `Community 58`, `Community 59`, `Community 62`, `Community 77`, `Community 78`, `Community 79`, `Community 80`, `Community 81`?**
  _High betweenness centrality (0.067) - this node is a cross-community bridge._
- **Should `Community 2` be split into smaller, more focused modules?**
  _Cohesion score 0.05687645687645688 - nodes in this community are weakly interconnected._
- **Should `Community 3` be split into smaller, more focused modules?**
  _Cohesion score 0.051203277009728626 - nodes in this community are weakly interconnected._