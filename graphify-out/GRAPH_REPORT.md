# Graph Report - graveyield-console  (2026-12-22)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 2362 nodes · 5179 edges · 135 communities (102 shown, 33 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 267 edges (avg confidence: 0.92)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `133d518c`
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
- Community 113
- Community 114
- Community 115
- Community 116
- Community 117
- Community 118
- Community 119
- Community 120
- Community 121
- Community 122
- Community 123
- Community 124
- Community 125
- Community 126
- Community 127
- Community 128
- Community 129
- Community 130
- Community 131
- Community 132
- Community 133
- Community 134

## God Nodes (most connected - your core abstractions)
1. `cn()` - 67 edges
2. `PoolSheet()` - 36 edges
3. `runD6TickOnce()` - 34 edges
4. `overrides` - 34 edges
5. `@solana/web3.js` - 33 edges
6. `Protocol()` - 26 edges
7. `ToneBadge()` - 25 edges
8. `Claims()` - 24 edges
9. `SnapshotError` - 23 edges
10. `Overview()` - 23 edges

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

## Communities (135 total, 33 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.07
Nodes (62): Fleet-state ingestion — 2026-10-31 (P4.3), dynamic, GET(), runtime, FLEET_ALERT_SEVERITIES, FLEET_CLOCK_SKEW_TOLERANCE_MS, FLEET_DEFAULT_MAX_AGE_MS, FLEET_EVENT_TYPES (+54 more)

### Community 1 - "Community 1"
Cohesion: 0.08
Nodes (45): claimedDetectionAlertKey(), claimEvidenceSignalAlertKey(), d5GatedAlertKey(), D6_ALERT_DELIVERY_DEFAULTS, D6_ALERT_PRIORITIES, D6_DELIVERY_ATTEMPT_KINDS, D6_DELIVERY_STATES, D6_DELIVERY_TERMINAL_STATES (+37 more)

### Community 2 - "Community 2"
Cohesion: 0.10
Nodes (10): 1. What D6-3 adds (§18.1 PR 4 scope), D6HealthEmitter, probeStoreAvailability(), observationRowsFromProviderResult(), planWalletAlertRowsSafe(), runD6Tick(), runD6TickOnce(), transitionCandidateFromComposition() (+2 more)

### Community 3 - "Community 3"
Cohesion: 0.11
Nodes (16): governingObsIndices(), scaledProviderWindowBudget(), D6WalletWriteResult, b58(), coordinationStub(), deps(), GRAVEVAULT, healthStub() (+8 more)

### Community 4 - "Community 4"
Cohesion: 0.23
Nodes (11): Hygiene + honesty — 2026-10-30 (P4.1 Step 0: audit remediation, owner-approved), Graveyard(), criteriaOf(), fmtDays(), fmtNum(), fmtSol(), formatCollapseCell(), formatIdleDaysCell() (+3 more)

### Community 5 - "Community 5"
Cohesion: 0.14
Nodes (35): AlertRow(), EventRow(), Fleet(), FleetBanner(), fmtClockMs(), SEVERITY_TONE, TransportBanner(), FaultBeaconIcon() (+27 more)

### Community 6 - "Community 6"
Cohesion: 0.20
Nodes (13): @solana/wallet-adapter-react, GraveYieldConsole(), BrandMark(), INSTALL_SUGGESTIONS, NAV, NavList(), Shell(), shortAddr() (+5 more)

### Community 7 - "Community 7"
Cohesion: 0.14
Nodes (21): F. Preservation verification, SNAPSHOT, CANONICAL_WSOL_MINT, PendingCriterion, poolFromSnapshot(), SnapshotCriteria, snapshotCriteriaOf(), snapshotDataState() (+13 more)

### Community 8 - "Community 8"
Cohesion: 0.13
Nodes (24): DEFAULT_FETCH_TIMEOUT_MS, SnapshotResolverStage, CHECKSUM_ASSET_NAME, COMPLETENESS_STAGES, parseAssetDigest(), parsePublicationProvenance(), parseStablePointer(), PUBLICATION_PROVENANCE_KEYS (+16 more)

### Community 9 - "Community 9"
Cohesion: 0.19
Nodes (20): parseAndVerifyDistributionFromText(), preparedInstruction(), walletClaimView(), AMM, artifactText(), BALANCES, chain(), claimableView() (+12 more)

### Community 10 - "Community 10"
Cohesion: 0.05
Nodes (40): concurrency, cancel-in-progress, group, defaults, if, runs-on, steps, run (+32 more)

### Community 11 - "Community 11"
Cohesion: 0.08
Nodes (34): geistMono, geistSans, metadata, RootLayout(), viewport, SolanaProviders(), Toast, ToastAction (+26 more)

### Community 12 - "Community 12"
Cohesion: 0.11
Nodes (22): D6AccountView, acct(), AMM, baseEnv(), defaultScript(), encodePoolRegistry(), encodePoolRegistryBase(), fakeFetch() (+14 more)

### Community 13 - "Community 13"
Cohesion: 0.11
Nodes (34): lucide-react, @radix-ui/react-dialog, react, CriteriaRow(), FILTERS, LifecycleStepper(), PoolSheet(), Row() (+26 more)

### Community 14 - "Community 14"
Cohesion: 0.08
Nodes (36): enforceActionableClaimsSourcePolicy(), parseClaimsActionabilityGate(), AMM, artifactText(), assertIntermediateDeploymentState(), BALANCES, buildChain(), callRoute() (+28 more)

### Community 15 - "Community 15"
Cohesion: 0.05
Nodes (38): brace-expansion, overrides, ajv, @babel/core, baseline-browser-mapping, brace-expansion, browserslist, cross-spawn (+30 more)

### Community 16 - "Community 16"
Cohesion: 0.12
Nodes (34): Security review & hardening — 2026-10-31 (full regression + security pass), canonicalQueryWallet(), CLAIMS_SINK_LEDGER_SCHEMA_VERSION, ClaimsError, DISTRIBUTION_FORMAT_VERSION, expectedClaimAmountLamports(), hex32(), isObj() (+26 more)

### Community 17 - "Community 17"
Cohesion: 0.07
Nodes (33): RegistryFacts, ChainAccountsOptions, AMM, artifactText(), BALANCES, buildChain(), ChainAccountsOptions, ChainOptions (+25 more)

### Community 18 - "Community 18"
Cohesion: 0.06
Nodes (35): concurrency, cancel-in-progress, group, env, BUN_VERSION, GY_TEST_DATABASE_URL, POSTGRES_DB, POSTGRES_PASSWORD (+27 more)

### Community 19 - "Community 19"
Cohesion: 0.10
Nodes (33): D6-3 — PostgreSQL persistence, scheduling/coordination, health monitoring, retention/archival — 2026-12-02 (GY-D6-SPEC-002 v1.16-draft §12/§13/§19, §18.1 "PR 4"; GY-D6-ODR-001 v1.4), D6EventDeliveryQualification, authoritativeCapable(), D6_CLASSIFICATION_VALUES, D6Classification, D6ClassificationResult, D6ScopeExclusion, D6GenesisCheck (+25 more)

### Community 20 - "Community 20"
Cohesion: 0.19
Nodes (20): IconProps, LifecycleArcIcon(), MerkleProofIcon(), ProtocolPulseIcon(), SalvageExtractIcon(), SplitLedgerIcon(), TombstoneIcon(), VaultChamberIcon() (+12 more)

### Community 21 - "Community 21"
Cohesion: 0.08
Nodes (29): Protocol operations & transaction UX — 2026-10-31 (P4.5), ALL_ERRORS, IndexerHealthSummary, PDAS, SCANNER_ERRORS, SCANNER_IX, VAULT_ERRORS, VAULT_IX (+21 more)

### Community 22 - "Community 22"
Cohesion: 0.09
Nodes (19): D6AdmissionDecision, D6AdmissionRequest, D6CoordinationEnv, D6CoordinationLoadResult, D6CoordinationMode, D6CoordinationUnavailableError, InFlightReservation, loadD6CoordinationConfig() (+11 more)

### Community 23 - "Community 23"
Cohesion: 0.11
Nodes (29): CLAIMS_ARTIFACT_ASSET_NAME, CLAIMS_CHECKSUM_ASSET_NAME, CLAIMS_MANIFEST_ASSET_NAME, CLAIMS_MANIFEST_SCHEMA, CLAIMS_POINTER_KEYS, CLAIMS_POINTER_SCHEMA, CLAIMS_STABLE_REF_DEFAULT, CLAIMS_VERSIONED_TAG_PATTERN (+21 more)

### Community 24 - "Community 24"
Cohesion: 0.12
Nodes (19): SALVOR_SUPPRESSION_AMBIGUOUS_NOTE, SALVOR_SUPPRESSION_NOTE, SALVOR_SUPPRESSION_UNDETERMINABLE_NOTE, SALVOR_SUPPRESSION_UNRESOLVED_HISTORY_NOTE, SuppressionDecision, AMM, buildHistory(), b64() (+11 more)

### Community 25 - "Community 25"
Cohesion: 0.07
Nodes (30): dependencies, class-variance-authority@^0.7.1, input-otp@^1.4.2, lucide-react@^0.525.0, postcss@^8.5.31, @radix-ui/react-accordion@^1.2.11, @radix-ui/react-checkbox@^1.3.2, @radix-ui/react-collapsible@^1.1.11 (+22 more)

### Community 26 - "Community 26"
Cohesion: 0.13
Nodes (19): Validation / rejection behaviour in the console, SNAPSHOT_CLOCK_SKEW_TOLERANCE_MS, bytesToPayload(), unavailable(), DEFAULT_MAX_ARTIFACT_BYTES, errText(), redactUrlForDisplay(), resolveSnapshotSource() (+11 more)

### Community 27 - "Community 27"
Cohesion: 0.09
Nodes (29): DistributionEntry, entryForWallet(), ClaimsSourceDeps, ClaimsSourceEnv, ClaimsResolverEnv, D6ArtifactReconciliationStatus, D6D5AcceptanceResolver, d6ReconciliationFromTransport() (+21 more)

### Community 28 - "Community 28"
Cohesion: 0.13
Nodes (14): createD6AlertDelivery(), alertToHealthEvent(), attemptOnChannel(), maybeWriteRecoverySummaryFn(), postJson(), processNewAlertsFn(), qualification(), raiseDeliveryFailureAlert() (+6 more)

### Community 29 - "Community 29"
Cohesion: 0.05
Nodes (39): concurrency, cancel-in-progress, group, env, name, runs-on, services, steps (+31 more)

### Community 30 - "Community 30"
Cohesion: 0.15
Nodes (12): ArchiveManifest, ArchiveManifestLine, D6_RETENTION_DEFAULTS, D6_RETENTION_ORDER, D6RetentionConfig, D6RetentionResult, deterministicBatchId(), REDACTION_RULES (+4 more)

### Community 31 - "Community 31"
Cohesion: 0.09
Nodes (23): CLAIM_RECORD_SEED, ELIGIBILITY_ANCHOR_SEED, ELIGIBILITY_CERT_SEED, LAUNCH_PRICE_SEED, launchPricePda(), LP_HOLDER_POOL_SEED, POOL_REGISTRY_SEED, PROTOCOL_TREASURY_SEED (+15 more)

### Community 32 - "Community 32"
Cohesion: 0.10
Nodes (18): D6_MIGRATIONS, D6Migration, D6ClassificationInsert, D6ObservationInsert, D6RunCompletion, D6RunRegistration, D6StoreError, D6StoreOptions (+10 more)

### Community 33 - "Community 33"
Cohesion: 0.10
Nodes (25): ATTESTATION_KEYS, canonicalJsonBytes(), canonicalize(), D6_WALLET_ROLES, D6InventoryAttestation, D6InventoryDocument, D6InventoryParsed, D6InventoryRejection (+17 more)

### Community 34 - "Community 34"
Cohesion: 0.10
Nodes (27): D6AlertPipeline, planLatencyBudgetAlert(), planProviderFreshnessAlert(), composeClassification(), D6ObservationConfig, D6CoordinationConfig, verifyProviderGenesis(), claimEvidenceFromRows() (+19 more)

### Community 35 - "Community 35"
Cohesion: 0.17
Nodes (24): 2. Canonical SDK usage (no console-side derivation), assertDiscriminator(), decodeClaimRecord(), decodeEligibilityAnchor(), decodeEligibilityCert(), decodeLaunchPrice(), decodePoolRegistry(), decodeSalvageReceipt() (+16 more)

### Community 36 - "Community 36"
Cohesion: 0.08
Nodes (23): clsx@^2.1.1, next-themes@^0.4.6, @radix-ui/react-context-menu@^2.2.15, @radix-ui/react-navigation-menu@^1.2.13, @radix-ui/react-slot@^1.2.3, @radix-ui/react-toggle-group@^1.1.10, react-dom@^19.0.0, react-hook-form@^7.60.0 (+15 more)

### Community 37 - "Community 37"
Cohesion: 0.22
Nodes (8): Console snapshot contract — schemaVersion 2 (D-01 M1-sourcing extension), Counts consistency (drift is a rejection), Producer/consumer lockstep (cross-repo mechanism), Regenerating a v1 artifact (operator path), Rollout / deployment order (no v2 into a v1-only console), The artifact (schemaVersion 2), Version policy — strict v2-only (explicit decision), WSOL sourcing semantics (the v2 addition, D-01 / GY-M1-ODR-001 §3)

### Community 38 - "Community 38"
Cohesion: 0.14
Nodes (28): Privacy, DistributionPublic, PreparedClaimInstruction, WalletClaimRecord, WalletClaimState, ClaimsOnchainRead, ArtifactState, CLAIMS_REASON_CODES (+20 more)

### Community 39 - "Community 39"
Cohesion: 0.14
Nodes (21): DistributionArtifact, publicDistribution(), ClaimsActionabilityGate, claimsBytesToPayload(), unavailable(), ClaimsResolution, DEFAULT_CLAIMS_FETCH_TIMEOUT_MS, DEFAULT_MAX_CLAIMS_ARTIFACT_BYTES (+13 more)

### Community 40 - "Community 40"
Cohesion: 0.13
Nodes (14): D6Cluster, assertSlot(), D6BatchResponse, D6RpcError, D6RpcFailureKind, D6SingleResponse, decodeAccountJson(), httpRpcAdapter() (+6 more)

### Community 41 - "Community 41"
Cohesion: 0.08
Nodes (17): D6-5 remediation — review findings 1–4 (PR #23 review; §7.2, §8.6, §14.1–14.3, §17.6) — 2026-12-02 (feat/d6-5-suppression-watchlist), D6InventoryParseResult, D6ApprovedVersionHistory, D6ApprovingReview, D6CommitInfo, D6CommitVerification, D6DecisionRecordResolution, D6HistoryVersionFailure (+9 more)

### Community 42 - "Community 42"
Cohesion: 0.12
Nodes (17): artifactBytes(), assetUrl(), bytesResponse(), checksumBytesFor(), deps(), dispatchDeps(), env(), jsonResponse() (+9 more)

### Community 43 - "Community 43"
Cohesion: 0.10
Nodes (12): a, b, digest, enrichments, indexerCheckout, NOW_MS, outPath, snap (+4 more)

### Community 44 - "Community 44"
Cohesion: 0.12
Nodes (17): AMM, APPROVED, compose(), independenceRecordFixture(), LP_MINT, pk(), POOL, recon() (+9 more)

### Community 45 - "Community 45"
Cohesion: 0.09
Nodes (21): permissions, runs-on, steps, concurrency, cancel-in-progress, group, jobs, build-graph (+13 more)

### Community 46 - "Community 46"
Cohesion: 0.20
Nodes (16): classify(), D6_CLUSTERS, D6_GENESIS_HASH_TABLE, D6_HEAD_LAG_TOLERANCE_SLOTS, D6ConfigError, D6ConfigErrorKind, D6ConfigLoadResult, fail() (+8 more)

### Community 47 - "Community 47"
Cohesion: 0.07
Nodes (39): B.1 — A1 (audit finding 5.1) [HIGH] — pool token orientation, B.3 — A3 (audit finding 5.10) [LOW] — criteriaOf hardening, B.4 — A4 (audit finding 5.9) [LOW] — vault instruction reference, B.5 — A5 (audit finding 5.13) [LOW] — score presentation, B.6 — A6 (audit finding 5.7) [LOW] — global footer, B.7 — B1 (audit finding 5.4) [MEDIUM] — unified RPC configuration, B.8 — B2 (audit finding 5.5) [MEDIUM] — genesis-hash cluster verification, B.9 Modification summary (+31 more)

### Community 48 - "Community 48"
Cohesion: 0.17
Nodes (19): Eligibility visualization honesty — 2026-10-31 (P4.2: audit D5/D6), RAW_SNAPSHOT, ConsoleSnapshot, asCachedDisplay(), effectiveTransportState(), hydrateTransportPayload(), isObj(), optFinite() (+11 more)

### Community 49 - "Community 49"
Cohesion: 0.20
Nodes (19): Snapshot contract v2 adoption — 2026-11-21 (D-01 M1-sourcing extension, strict v2-only), Contract-sharing mechanism (producer ↔ consumer), bool(), criterionState(), exactKeys(), int(), isObj(), noUnknownKeys() (+11 more)

### Community 50 - "Community 50"
Cohesion: 0.10
Nodes (19): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+11 more)

### Community 51 - "Community 51"
Cohesion: 0.11
Nodes (17): aliases, components, hooks, lib, ui, utils, iconLibrary, rsc (+9 more)

### Community 52 - "Community 52"
Cohesion: 0.14
Nodes (11): PROVENANCE_ASSET_NAME, STABLE_REF_DEFAULT, StablePointerResolverDeps, assetUrl(), depsWith(), makeFetch(), pointer, REAL_CHECKSUM_BYTES (+3 more)

### Community 53 - "Community 53"
Cohesion: 0.17
Nodes (15): D6WatchlistEntry, D6WatchlistSnapshot, DEGRADED_RECONCILIATION, deriveWatchlistSnapshotDisplay(), deriveWatchlistWalletDisplay(), describeReconciliationDegraded(), isoToUnixMs(), WATCHLIST_DISPLAY_STALE_MS (+7 more)

### Community 54 - "Community 54"
Cohesion: 0.06
Nodes (55): Claims(), ClaimsBanner(), epochLabel(), FactRow(), rootsMatch(), STATE_META, TxStatusRow(), WalletClaimCard() (+47 more)

### Community 55 - "Community 55"
Cohesion: 0.10
Nodes (27): D6_COMPLETENESS_ATTESTATION_TEXT, INVENTORY_SCHEMA_ID, D6InventoryVersionRecord, InventoryRejectionCode, D6_INVENTORY_DEFAULT_DECISION_RECORD_REPO, D6_INVENTORY_DEFAULT_FRESHNESS_DAYS, D6_INVENTORY_DEFAULT_PATH, D6_INVENTORY_DEFAULT_REPO (+19 more)

### Community 56 - "Community 56"
Cohesion: 0.15
Nodes (17): D4 — claims artifact verification, stable pointer, and on-chain binding (2026-11-27), Environment, Production source enforcement (D4 review), Required verification before a claim is actionable, Stale/cached data is informational-only, DEFAULT_CLAIMS_MAX_AGE_MS, asCachedClaimsDisplay(), claimsStaleReason() (+9 more)

### Community 57 - "Community 57"
Cohesion: 0.12
Nodes (15): npm-security, applies-to, patterns, day, interval, time, timezone, updates (+7 more)

### Community 59 - "Community 59"
Cohesion: 0.22
Nodes (4): b58(), wallet(), createPerFileTestDb(), PG_AVAILABLE

### Community 60 - "Community 60"
Cohesion: 0.15
Nodes (11): @solana/web3.js, entryProofVerifies(), BYTE_PINS, VENDOR, VaultIx, compareBytes(), computeLeaf(), hashPair() (+3 more)

### Community 61 - "Community 61"
Cohesion: 0.13
Nodes (15): devDependencies, bun-types@^1.3.4, eslint@^9, @tailwindcss/postcss@^4, tw-animate-css@^1.3.5, @types/react@^19, @types/react-dom@^19, typescript@^5 (+7 more)

### Community 62 - "Community 62"
Cohesion: 0.27
Nodes (12): deriveObservationPdas(), canonicalDigest(), deterministicPubkey(), DrillManifest, encodeClaimRecord(), encodePoolRegistry(), main(), prepareAccounts() (+4 more)

### Community 63 - "Community 63"
Cohesion: 0.30
Nodes (6): createD6RetentionExecutor(), batchAlreadyArchivedAndVerified(), hasUnresolvedPublishIntent(), logAction(), persistedArchiveRef(), D6RetentionExecutorDeps

### Community 64 - "Community 64"
Cohesion: 0.10
Nodes (20): Canonical SDK vendoring, Claims flow (operator), Env configuration, LP Claims integration (P4.4) — runbook and contract, State vocabulary (normative), What the console still refuses to do, Deliberately out of scope (unchanged by P4.5), The honesty rules (each test-pinned) (+12 more)

### Community 65 - "Community 65"
Cohesion: 0.09
Nodes (21): Build + reliability — 2026-10-25 (Phase 1: type gate enforced, first CI, template cleanup), Changelog, D6-1 — claims route wiring correction behind the actionability gate — 2026-12-01 (GY-D6-SPEC-002 v1.15 §14.5, GY-D6-ODR-001 v1.3), D6-2 — read-only claim-observation service, identity binding, and claim-state classification — 2026-12-02 (GY-D6-SPEC-002 v1.16-draft §8/§9/§10/§11, §18.1 "PR 3"; GY-D6-ODR-001 v1.4), D6-3 corrections round — PR #21 review findings — 2026-12-02 (same branch, same PR; reviewed head `4a727c8` preserved), D6-3 final correction round 2 — PR #21 review findings 3 — 2026-12-02 (same branch, same PR; prior heads untouched), D6-3 final corrections round — PR #21 review findings 2 — 2026-12-02 (same branch, same PR; head `19bbdf2` untouched), D6-3 retention archive-recovery corrections — third review round — 2026-12-02 (same branch, same PR; prior heads untouched) (+13 more)

### Community 66 - "Community 66"
Cohesion: 0.17
Nodes (14): B.2 — A2 (audit finding 5.11) [LOW] — estimator input orientation, EconomicEstimate, estimateSalvageEconomics(), EstimatorConfigInputs, EstimatorCostInputs, EstimatorPoolInputs, reject(), WSOL_MINT (+6 more)

### Community 68 - "Community 68"
Cohesion: 0.11
Nodes (35): LP Claims integration — 2026-10-31 (P4.4), Data planes, 10. What this design deliberately does NOT do, 11. Test plan (defined now, executed at implementation time), 12. Implementation surface estimate (for the O4 decision), 1. Account set and fact ownership, 3. Read strategy: per selected pool, on sheet open (recommended), 4. RPC commitment, endpoint, and transport (+27 more)

### Community 70 - "Community 70"
Cohesion: 0.10
Nodes (10): 1. What D6-2 is, 2. Read-only guarantees (§16.1), 3. Missing owner inputs (fail closed), 4. Documented deviations (reported, not silent), 5. What D6-2 does NOT do, D6 Monitoring — Observation Service (D6-2), D6CoordinationPoint, D6Rpc (+2 more)

### Community 71 - "Community 71"
Cohesion: 0.28
Nodes (6): createGitHubOwnerCommitSource(), getCommitDetail(), getJsonAllPages(), getJsonWithRes(), nextPageUrl(), VerificationUnavailableError

### Community 72 - "Community 72"
Cohesion: 0.13
Nodes (4): createD6HealthEmitter(), payloadFor(), postJson(), unqualifiedSpool()

### Community 73 - "Community 73"
Cohesion: 0.19
Nodes (13): dynamic, GET(), runtime, WalletClaimInput, WalletClaimView, DEFAULT_CLAIMS_RPC_HOST, CLAIMS_ACTIONABILITY_GATE_NOTE, isClaimsActionabilityGateInvalid() (+5 more)

### Community 75 - "Community 75"
Cohesion: 0.18
Nodes (9): CSP, nextConfig, root, securityHeaders, next@^16.4.6, next, HeaderRow, HeaderTable (+1 more)

### Community 76 - "Community 76"
Cohesion: 0.14
Nodes (6): ArchiveBatch, ArchiveWriteResult, D6RetentionEntity, planRetentionCycle(), RetentionCandidateSet, expectRejection()

### Community 77 - "Community 77"
Cohesion: 0.17
Nodes (8): D6_CRITICAL_ACK_TIMEOUT_MS, D6AlertRecord, D6AlertTransitionRequest, D6DeliveryState, D6DeliveryStateHistoryEntry, D6IndependenceRecord, insertOne(), nowAt()

### Community 78 - "Community 78"
Cohesion: 0.13
Nodes (15): D4. Delivery pipeline (mechanisms 1–3 and 5) — at-least-once, validateEventDeliveryIndependence(), bindIdentityToScope(), D6GenesisStatus, D6InventoryScope, D6ProviderQualification, D6ScopeBindingResult, D6UpstreamDisclosure (+7 more)

### Community 79 - "Community 79"
Cohesion: 0.29
Nodes (6): A. Baseline verification, C. Deferred findings and owner-gated items (NOT implemented, by instruction), E. Test and build results (exact commands, actual results), G. Remaining risks, GraveYield Console — Phase 2 Implementation Report, H. Final assessment

### Community 80 - "Community 80"
Cohesion: 0.22
Nodes (9): Defense in depth, Explicitly out of scope (Step 1), Operator runbook, Refresh semantics, Snapshot artifact transport (P4.1 Step 1), Sources, The four artifact states, The question this answers (+1 more)

### Community 81 - "Community 81"
Cohesion: 0.17
Nodes (9): D6WatchlistAlert, D6WatchlistClaimEvidence, D6WatchlistDeliveryVisibility, D6WatchlistInventoryVersion, D6WatchlistReader, D6WatchlistReaderOptions, D6WatchlistReconciliationEvidence, D6WatchlistRunSummary (+1 more)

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
Cohesion: 0.42
Nodes (9): cancelQuietly(), errText(), isAbort(), isTransportPayload(), resolveSnapshotViaStablePointer(), fetchApiJson(), fetchAssetBytes(), readBodyUnderCap() (+1 more)

### Community 87 - "Community 87"
Cohesion: 0.12
Nodes (15): D6CoordinationHealth, D6DatabaseHealth, D6HealthDeliveryAttemptResult, D6HealthDeliveryState, D6HealthDeps, D6HealthEvent, D6HealthEventKind, D6HealthPriority (+7 more)

### Community 88 - "Community 88"
Cohesion: 0.33
Nodes (5): tailwindcss-animate@^1.0.7, tailwindcss@^4, tailwindcss, tailwindcss-animate, config

### Community 89 - "Community 89"
Cohesion: 0.54
Nodes (7): buildStablePointer(), sha256Hex(), verifyStablePointerMatchesArtifacts(), artifactBytes(), checksumBytesFor(), provenanceBytesFor(), validTriple()

### Community 90 - "Community 90"
Cohesion: 0.33
Nodes (6): dynamic, GET(), runtime, SnapshotSourceEnv, resolveSnapshotArtifact(), StablePointerResolverEnv

### Community 93 - "Community 93"
Cohesion: 0.33
Nodes (6): D6-1 — route wiring correction and actionability gate (2026-12-01), D6-F01 — the stable-pointer source was unreachable through the route, Not delivered by D6-1 (tracked, not forgotten), Release conditions, The actionability gate — `GY_CLAIMS_ACTIONABILITY_GATE`, Verification

### Community 94 - "Community 94"
Cohesion: 0.50
Nodes (4): buildInventoryChain(), b64(), serveInventory(), pk()

### Community 95 - "Community 95"
Cohesion: 0.14
Nodes (13): Console suppression + watchlist UI (D6-5, §18.1 PR 6), D1. What D6-4 adds (§18.1 PR 5 scope), D2. §12.5 alert generation, priorities, dedup, D3. §12.8 event-delivery state machine (§17.18), D5. Machine vs. human acknowledgment, D6-4 — Alerts, Delivery, Escalation, and Audit Visibility (§18.1 PR 5), D6. Missing owner inputs and unqualified capabilities (fail closed, named), D7. Tests (+5 more)

### Community 100 - "Community 100"
Cohesion: 0.25
Nodes (7): 1. Preserved Governance Invariants, 2. Step-by-Step Owner Staging Procedure, D6 Owner Activation Input Staging Runbook (Track 2 / B2), Step A — Emit Non-Authoritative Staging Templates Locally, Step B — Populate Owner-Supplied Values & Compute Canonical SHA-256 Digest, Step C — Validate Complete Staged Pair (Fail-Closed), Step D — Owner-Verified Commit of `config/d6/salvor-inventory.v1.json`

### Community 101 - "Community 101"
Cohesion: 0.22
Nodes (9): 2. Concurrency guarantees and their honest limits, 3. Health monitoring (D6-4 boundary respected), 4. Retention and archival, 5. Missing owner inputs (fail closed, named — never invented), 6. Tests, 7. Corrections round (PR #21 review findings, 2026-12-02), 8. Final corrections round (PR #21 review findings 2, 2026-12-02), 9. Final correction round 2 (PR #21 review findings 3, 2026-12-02) (+1 more)

### Community 102 - "Community 102"
Cohesion: 0.23
Nodes (12): fetchClaimsEpoch(), hex(), readClaimsOnchain(), toStr(), tsMs(), installChainAccounts(), installChainAccounts(), claimRecordPda() (+4 more)

### Community 104 - "Community 104"
Cohesion: 0.22
Nodes (8): 1. Why a two-step resolver, 2. The resolution chain (fail-closed at every step), 3. Failure taxonomy (the envelope names WHERE it failed), 4. Configuration (server-side only), 5. Honesty and security properties, 6. Terminology — two distinct protections, never conflated, 7. Testing, Snapshot stable-pointer resolution — Console-side production contract

### Community 107 - "Community 107"
Cohesion: 0.25
Nodes (8): Client-side double gate, Console configuration, Explicit out of scope, Fleet ingestion — the Salvor Fleet view's data contract (P4.3), Operator runbook, The state machine, What the fleet actually writes, What the view does and does not show

### Community 109 - "Community 109"
Cohesion: 0.33
Nodes (4): 10. Retention archive-recovery corrections (third review round, PR #21, 2026-12-02), ArchiveDestination, buildArchiveBatch(), redactArchiveRow()

### Community 115 - "Community 115"
Cohesion: 0.26
Nodes (6): writer(), buildClaimLpProceedsIx(), metaReadOnly(), metaSigner(), metaWritable(), pkBytes()

### Community 116 - "Community 116"
Cohesion: 0.39
Nodes (6): BASE58_DECODE, decodeBase58To32Bytes(), sha256(), walletAdvisoryLockKey(), b58(), walletFromSeed()

### Community 117 - "Community 117"
Cohesion: 0.33
Nodes (5): Committed snapshot fixture — provenance, Current fixture digest, Pinned producer version, Regeneration procedure, What is real, what is synthetic

### Community 118 - "Community 118"
Cohesion: 0.28
Nodes (6): AckBody, dynamic, POST(), runtime, createD6AlertStore(), timingSafeTokenMatch()

### Community 122 - "Community 122"
Cohesion: 0.32
Nodes (5): dynamic, GET(), runtime, createD6Store(), createD6WatchlistReader()

### Community 126 - "Community 126"
Cohesion: 0.25
Nodes (4): D6AlertDeliveryDeps, D6EventSpool, D6HealthSinkConfig, D6IndependenceResolver

### Community 130 - "Community 130"
Cohesion: 0.29
Nodes (6): Canonical source, Compatibility note, Import-shim files (`borsh.js`, `discriminators.js`, `pdas.js`, `web3compat.js`), Runtime boundary, Transcribed file (golden-vector pinned, not byte-identical), Vendored canonical SDK — `@graveyield/sdk`

## Knowledge Gaps
- **33 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@solana/web3.js` connect `Community 60` to `Community 9`, `Community 11`, `Community 12`, `Community 14`, `Community 16`, `Community 17`, `Community 24`, `Community 25`, `Community 27`, `Community 31`, `Community 33`, `Community 35`, `Community 36`, `Community 39`, `Community 41`, `Community 44`, `Community 46`, `Community 47`, `Community 54`, `Community 55`, `Community 56`, `Community 62`, `Community 78`, `Community 102`, `Community 115`?**
  _High betweenness centrality (0.148) - this node is a cross-community bridge._
- **Are the 13 inferred relationships involving `runD6TickOnce()` (e.g. with `.admitRun()` and `.releaseRun()`) actually correct?**
  _`runD6TickOnce()` has 13 INFERRED edges - model-reasoned connections that need verification._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.06885758998435054 - nodes in this community are weakly interconnected._
- **Why does `react` connect `Community 13` to `Community 5`, `Community 6`, `Community 11`, `Community 20`, `Community 21`, `Community 25`, `Community 36`, `Community 54`?**
  _High betweenness centrality (0.035) - this node is a cross-community bridge._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.07686274509803921 - nodes in this community are weakly interconnected._
- **Why does `parseSnapshot()` connect `Community 49` to `Community 7`, `Community 26`, `Community 37`, `Community 48`, `Community 80`?**
  _High betweenness centrality (0.033) - this node is a cross-community bridge._
- **Should `Community 2` be split into smaller, more focused modules?**
  _Cohesion score 0.09655172413793103 - nodes in this community are weakly interconnected._