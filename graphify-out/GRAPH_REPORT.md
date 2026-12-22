# Graph Report - graveyield-console  (2026-12-22)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 2346 nodes · 5086 edges · 133 communities (99 shown, 34 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 261 edges (avg confidence: 0.92)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `5ebdfb9b`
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

## God Nodes (most connected - your core abstractions)
1. `cn()` - 66 edges
2. `PoolSheet()` - 34 edges
3. `runD6TickOnce()` - 34 edges
4. `overrides` - 34 edges
5. `@solana/web3.js` - 33 edges
6. `ToneBadge()` - 24 edges
7. `SnapshotError` - 23 edges
8. `Protocol()` - 22 edges
9. `parseSnapshot()` - 21 edges
10. `Claims()` - 21 edges

## Surprising Connections (you probably didn't know these)
- `3. Read strategy: per selected pool, on sheet open (recommended)` --references--> `Pool`  [INFERRED]
  docs/lifecycle-integration-design.md → src/lib/gy/types.ts
- `C. Deferred findings and owner-gated items (NOT implemented, by instruction)` --references--> `SalvageReceipt`  [INFERRED]
  GraveYield-Console-Implementation-Report.md → src/lib/gy/vendor/graveyield-sdk/accountDecoders.ts
- `2. Read-only guarantees (§16.1)` --references--> `D6Rpc`  [INFERRED]
  docs/d6-monitoring.md → src/lib/gy/d6/rpc.ts
- `Producer/consumer lockstep (cross-repo mechanism)` --references--> `SnapshotError`  [INFERRED]
  docs/snapshot-contract.md → src/lib/gy/snapshotContract.ts
- `WSOL sourcing semantics (the v2 addition, D-01 / GY-M1-ODR-001 §3)` --references--> `SnapshotError`  [INFERRED]
  docs/snapshot-contract.md → src/lib/gy/snapshotContract.ts

## Import Cycles
- None detected.

## Communities (133 total, 34 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.07
Nodes (64): Fleet-state ingestion — 2026-10-31 (P4.3), dynamic, GET(), runtime, FLEET_ALERT_SEVERITIES, FLEET_CLOCK_SKEW_TOLERANCE_MS, FLEET_DEFAULT_MAX_AGE_MS, FLEET_EVENT_TYPES (+56 more)

### Community 1 - "Community 1"
Cohesion: 0.08
Nodes (45): claimedDetectionAlertKey(), claimEvidenceSignalAlertKey(), d5GatedAlertKey(), D6_ALERT_DELIVERY_DEFAULTS, D6_ALERT_PRIORITIES, D6_DELIVERY_ATTEMPT_KINDS, D6_DELIVERY_STATES, D6_DELIVERY_TERMINAL_STATES (+37 more)

### Community 2 - "Community 2"
Cohesion: 0.10
Nodes (11): D6HealthEmitter, probeStoreAvailability(), coordinationHealthFromVisibility(), issueSharedProbes(), observationRowsFromProviderResult(), observeReadOnly(), runD6Tick(), runD6TickOnce() (+3 more)

### Community 3 - "Community 3"
Cohesion: 0.11
Nodes (16): D6InventoryProvider, governingObsIndices(), scaledProviderWindowBudget(), b58(), coordinationStub(), deps(), GRAVEVAULT, healthStub() (+8 more)

### Community 4 - "Community 4"
Cohesion: 0.12
Nodes (22): D6AlertPipeline, planLatencyBudgetAlert(), planProviderFreshnessAlert(), D6ObservationConfig, D6CoordinationConfig, D6HealthSinkConfig, claimEvidenceFromRows(), classificationInsertFromResult() (+14 more)

### Community 5 - "Community 5"
Cohesion: 0.11
Nodes (33): react, ALL_ERRORS, IndexerHealthSummary, PDAS, Protocol(), SCANNER_ERRORS, SCANNER_IX, VAULT_ERRORS (+25 more)

### Community 6 - "Community 6"
Cohesion: 0.23
Nodes (10): GraveYieldConsole(), BrandMark(), INSTALL_SUGGESTIONS, NAV, NavList(), Shell(), shortAddr(), TopBar() (+2 more)

### Community 7 - "Community 7"
Cohesion: 0.13
Nodes (22): F. Preservation verification, RAW_SNAPSHOT, SNAPSHOT, CANONICAL_WSOL_MINT, PendingCriterion, poolFromSnapshot(), SnapshotCriteria, snapshotCriteriaOf() (+14 more)

### Community 8 - "Community 8"
Cohesion: 0.13
Nodes (24): DEFAULT_FETCH_TIMEOUT_MS, SnapshotResolverStage, CHECKSUM_ASSET_NAME, COMPLETENESS_STAGES, parseAssetDigest(), parsePublicationProvenance(), parseStablePointer(), PUBLICATION_PROVENANCE_KEYS (+16 more)

### Community 9 - "Community 9"
Cohesion: 0.21
Nodes (25): Claims(), ClaimsBanner(), epochLabel(), FactRow(), rootsMatch(), STATE_META, TxStatusRow(), WalletClaimCard() (+17 more)

### Community 10 - "Community 10"
Cohesion: 0.05
Nodes (40): concurrency, cancel-in-progress, group, defaults, if, runs-on, steps, run (+32 more)

### Community 11 - "Community 11"
Cohesion: 0.05
Nodes (53): @solana/web3.js, geistMono, geistSans, metadata, RootLayout(), viewport, SolanaProviders(), Toast (+45 more)

### Community 12 - "Community 12"
Cohesion: 0.11
Nodes (22): D6AccountView, acct(), AMM, baseEnv(), defaultScript(), encodePoolRegistry(), encodePoolRegistryBase(), fakeFetch() (+14 more)

### Community 13 - "Community 13"
Cohesion: 0.10
Nodes (32): lucide-react, @radix-ui/react-dialog, CriteriaRow(), FILTERS, Graveyard(), LifecycleStepper(), PoolSheet(), Row() (+24 more)

### Community 14 - "Community 14"
Cohesion: 0.08
Nodes (38): CLAIMS_ACTIONABILITY_GATE_NOTE, enforceActionableClaimsSourcePolicy(), parseClaimsActionabilityGate(), AMM, artifactText(), assertIntermediateDeploymentState(), BALANCES, buildChain() (+30 more)

### Community 15 - "Community 15"
Cohesion: 0.05
Nodes (38): brace-expansion, overrides, ajv, @babel/core, baseline-browser-mapping, brace-expansion, browserslist, cross-spawn (+30 more)

### Community 16 - "Community 16"
Cohesion: 0.13
Nodes (32): CLAIMS_SINK_LEDGER_SCHEMA_VERSION, ClaimsError, DISTRIBUTION_FORMAT_VERSION, expectedClaimAmountLamports(), hex32(), isObj(), parseDistributionArtifact(), parseDistributionJsonExact() (+24 more)

### Community 17 - "Community 17"
Cohesion: 0.07
Nodes (33): RegistryFacts, ChainAccountsOptions, AMM, artifactText(), BALANCES, buildChain(), ChainAccountsOptions, ChainOptions (+25 more)

### Community 18 - "Community 18"
Cohesion: 0.06
Nodes (35): concurrency, cancel-in-progress, group, env, BUN_VERSION, GY_TEST_DATABASE_URL, POSTGRES_DB, POSTGRES_PASSWORD (+27 more)

### Community 19 - "Community 19"
Cohesion: 0.09
Nodes (33): D4. Delivery pipeline (mechanisms 1–3 and 5) — at-least-once, D6EventDeliveryQualification, bindIdentityToScope(), D6GenesisCheck, D6GenesisStatus, D6IndependenceQualification, D6IndependenceResolver, D6InventoryScope (+25 more)

### Community 20 - "Community 20"
Cohesion: 0.12
Nodes (15): D6CoordinationHealth, D6DatabaseHealth, D6HealthDeliveryAttemptResult, D6HealthDeliveryState, D6HealthDeps, D6HealthEvent, D6HealthEventKind, D6HealthPriority (+7 more)

### Community 21 - "Community 21"
Cohesion: 0.09
Nodes (28): KIND_STYLE, Overview(), CRIT_TONE, KpiCard(), SplitBar(), TONE_CHIP, TONE_DOT, CardHeader() (+20 more)

### Community 22 - "Community 22"
Cohesion: 0.09
Nodes (19): D6AdmissionDecision, D6AdmissionRequest, D6CoordinationEnv, D6CoordinationLoadResult, D6CoordinationMode, D6CoordinationUnavailableError, InFlightReservation, loadD6CoordinationConfig() (+11 more)

### Community 23 - "Community 23"
Cohesion: 0.12
Nodes (29): CLAIMS_ARTIFACT_ASSET_NAME, CLAIMS_CHECKSUM_ASSET_NAME, CLAIMS_MANIFEST_ASSET_NAME, CLAIMS_MANIFEST_SCHEMA, CLAIMS_POINTER_KEYS, CLAIMS_STABLE_REF_DEFAULT, CLAIMS_VERSIONED_TAG_PATTERN, ClaimsManifest (+21 more)

### Community 24 - "Community 24"
Cohesion: 0.12
Nodes (19): SALVOR_SUPPRESSION_AMBIGUOUS_NOTE, SALVOR_SUPPRESSION_NOTE, SALVOR_SUPPRESSION_UNDETERMINABLE_NOTE, SALVOR_SUPPRESSION_UNRESOLVED_HISTORY_NOTE, SuppressionDecision, AMM, buildHistory(), b64() (+11 more)

### Community 25 - "Community 25"
Cohesion: 0.07
Nodes (29): dependencies, class-variance-authority@^0.7.1, input-otp@^1.4.2, lucide-react@^0.525.0, postcss@^8.5.31, @radix-ui/react-accordion@^1.2.11, @radix-ui/react-collapsible@^1.1.11, @radix-ui/react-dialog@^1.1.14 (+21 more)

### Community 26 - "Community 26"
Cohesion: 0.15
Nodes (16): Validation / rejection behaviour in the console, SNAPSHOT_CLOCK_SKEW_TOLERANCE_MS, bytesToPayload(), DEFAULT_MAX_ARTIFACT_BYTES, errText(), redactUrlForDisplay(), resolveSnapshotSource(), scrubUrl() (+8 more)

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
Cohesion: 0.17
Nodes (11): ArchiveManifest, ArchiveManifestLine, D6_RETENTION_ORDER, D6RetentionConfig, D6RetentionResult, REDACTION_RULES, REDACTIONS, RetentionCandidateSet (+3 more)

### Community 31 - "Community 31"
Cohesion: 0.08
Nodes (26): BYTE_PINS, VENDOR, VaultIx, CLAIM_RECORD_SEED, ELIGIBILITY_ANCHOR_SEED, ELIGIBILITY_CERT_SEED, LAUNCH_PRICE_SEED, launchPricePda() (+18 more)

### Community 32 - "Community 32"
Cohesion: 0.10
Nodes (19): D6_MIGRATIONS, D6Migration, D6ClassificationInsert, D6ObservationInsert, D6RunCompletion, D6RunRegistration, D6StoreError, D6StoreOptions (+11 more)

### Community 33 - "Community 33"
Cohesion: 0.10
Nodes (26): ATTESTATION_KEYS, canonicalDigest(), canonicalJsonBytes(), canonicalize(), D6_WALLET_ROLES, D6InventoryAttestation, D6InventoryDocument, D6InventoryParsed (+18 more)

### Community 35 - "Community 35"
Cohesion: 0.16
Nodes (28): 1. Account set and fact ownership, 2. Canonical SDK usage (no console-side derivation), 7.3 Malformed, incorrectly owned, or misidentified accounts, D. Lifecycle technical design (design only — NOT implemented), assertDiscriminator(), decodeClaimRecord(), decodeEligibilityAnchor(), decodeEligibilityCert() (+20 more)

### Community 36 - "Community 36"
Cohesion: 0.08
Nodes (23): clsx@^2.1.1, @radix-ui/react-context-menu@^2.2.15, @radix-ui/react-hover-card@^1.1.14, @radix-ui/react-navigation-menu@^1.2.13, @radix-ui/react-progress@^1.1.7, @radix-ui/react-radio-group@^1.3.7, @radix-ui/react-toast@^1.2.14, @radix-ui/react-toggle-group@^1.1.10 (+15 more)

### Community 37 - "Community 37"
Cohesion: 0.20
Nodes (19): Snapshot contract v2 adoption — 2026-11-21 (D-01 M1-sourcing extension, strict v2-only), Contract-sharing mechanism (producer ↔ consumer), bool(), criterionState(), exactKeys(), int(), isObj(), noUnknownKeys() (+11 more)

### Community 38 - "Community 38"
Cohesion: 0.13
Nodes (32): DistributionPublic, PreparedClaimInstruction, WalletClaimRecord, WalletClaimState, ClaimsOnchainRead, ArtifactState, asCachedClaimsDisplay(), CLAIMS_REASON_CODES (+24 more)

### Community 39 - "Community 39"
Cohesion: 0.11
Nodes (29): D6-1 — claims route wiring correction behind the actionability gate — 2026-12-01 (GY-D6-SPEC-002 v1.15 §14.5, GY-D6-ODR-001 v1.3), DistributionArtifact, parseDistributionFromTextExact(), publicDistribution(), ClaimsActionabilityGate, claimsBytesToPayload(), unavailable(), ClaimsResolution (+21 more)

### Community 40 - "Community 40"
Cohesion: 0.12
Nodes (15): D6-2 — read-only claim-observation service, identity binding, and claim-state classification — 2026-12-02 (GY-D6-SPEC-002 v1.16-draft §8/§9/§10/§11, §18.1 "PR 3"; GY-D6-ODR-001 v1.4), D6Cluster, assertSlot(), D6BatchResponse, D6RpcError, D6RpcFailureKind, D6SingleResponse, decodeAccountJson() (+7 more)

### Community 41 - "Community 41"
Cohesion: 0.09
Nodes (16): D6-5 remediation — review findings 1–4 (PR #23 review; §7.2, §8.6, §14.1–14.3, §17.6) — 2026-12-02 (feat/d6-5-suppression-watchlist), D6InventoryParseResult, D6ApprovedVersionHistory, D6ApprovingReview, D6CommitInfo, D6CommitVerification, D6DecisionRecordResolution, D6HistoryVersionFailure (+8 more)

### Community 42 - "Community 42"
Cohesion: 0.12
Nodes (17): artifactBytes(), assetUrl(), bytesResponse(), checksumBytesFor(), deps(), dispatchDeps(), env(), jsonResponse() (+9 more)

### Community 43 - "Community 43"
Cohesion: 0.14
Nodes (9): a, b, digest, enrichments, indexerCheckout, NOW_MS, outPath, snap (+1 more)

### Community 44 - "Community 44"
Cohesion: 0.11
Nodes (17): D6RecordValidation, AMM, APPROVED, compose(), independenceRecordFixture(), LP_MINT, pk(), POOL (+9 more)

### Community 45 - "Community 45"
Cohesion: 0.09
Nodes (21): permissions, runs-on, steps, concurrency, cancel-in-progress, group, jobs, build-graph (+13 more)

### Community 46 - "Community 46"
Cohesion: 0.14
Nodes (18): classify(), D6_CLUSTERS, D6_GENESIS_HASH_TABLE, D6_HEAD_LAG_TOLERANCE_SLOTS, D6ConfigError, D6ConfigErrorKind, D6ConfigLoadResult, fail() (+10 more)

### Community 47 - "Community 47"
Cohesion: 0.07
Nodes (42): Protocol operations & transaction UX — 2026-10-31 (P4.5), B.1 — A1 (audit finding 5.1) [HIGH] — pool token orientation, B.3 — A3 (audit finding 5.10) [LOW] — criteriaOf hardening, B.4 — A4 (audit finding 5.9) [LOW] — vault instruction reference, B.5 — A5 (audit finding 5.13) [LOW] — score presentation, B.6 — A6 (audit finding 5.7) [LOW] — global footer, B.7 — B1 (audit finding 5.4) [MEDIUM] — unified RPC configuration, B.8 — B2 (audit finding 5.5) [MEDIUM] — genesis-hash cluster verification (+34 more)

### Community 48 - "Community 48"
Cohesion: 0.17
Nodes (19): Eligibility visualization honesty — 2026-10-31 (P4.2: audit D5/D6), ConsoleSnapshot, asCachedDisplay(), effectiveTransportState(), hydrateTransportPayload(), isObj(), optFinite(), optStr() (+11 more)

### Community 49 - "Community 49"
Cohesion: 0.10
Nodes (26): ALL_EVENTS, Edge, PATHS, run(), commit(), failureNote(), initialTxState(), isTerminalTxState() (+18 more)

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
Cohesion: 0.09
Nodes (24): D6WatchlistAlert, D6WatchlistClaimEvidence, D6WatchlistDeliveryVisibility, D6WatchlistEntry, D6WatchlistInventoryVersion, D6WatchlistReader, D6WatchlistReaderOptions, D6WatchlistReconciliationEvidence (+16 more)

### Community 54 - "Community 54"
Cohesion: 0.19
Nodes (19): parseAndVerifyDistributionFromText(), CLAIMS_POINTER_SCHEMA, AMM, artifactText(), BALANCES, chain(), claimableView(), envelope() (+11 more)

### Community 55 - "Community 55"
Cohesion: 0.10
Nodes (27): D6_COMPLETENESS_ATTESTATION_TEXT, INVENTORY_SCHEMA_ID, D6InventoryVersionRecord, InventoryRejectionCode, D6_INVENTORY_DEFAULT_DECISION_RECORD_REPO, D6_INVENTORY_DEFAULT_FRESHNESS_DAYS, D6_INVENTORY_DEFAULT_PATH, D6_INVENTORY_DEFAULT_REPO (+19 more)

### Community 56 - "Community 56"
Cohesion: 0.22
Nodes (14): DEFAULT_CLAIMS_RPC_HOST, fetchClaimsEpoch(), hex(), readClaimsOnchain(), toStr(), tsMs(), installChainAccounts(), fetchPoolRegistry() (+6 more)

### Community 57 - "Community 57"
Cohesion: 0.12
Nodes (15): npm-security, applies-to, patterns, day, interval, time, timezone, updates (+7 more)

### Community 58 - "Community 58"
Cohesion: 0.27
Nodes (9): Hygiene + honesty — 2026-10-30 (P4.1 Step 0: audit remediation, owner-approved), resolvePools(), criteriaOf(), fmtDays(), fmtNum(), formatCollapseCell(), formatIdleDaysCell(), POOL_STATE_META (+1 more)

### Community 59 - "Community 59"
Cohesion: 0.09
Nodes (18): AckBody, dynamic, POST(), runtime, dynamic, GET(), runtime, createD6AlertStore() (+10 more)

### Community 60 - "Community 60"
Cohesion: 0.21
Nodes (7): entryProofVerifies(), compareBytes(), computeLeaf(), hashPair(), HolderEntry, SnapshotMerkleTree, verifyMerkleProof()

### Community 61 - "Community 61"
Cohesion: 0.13
Nodes (15): devDependencies, bun-types@^1.3.4, eslint@^9, @tailwindcss/postcss@^4, tw-animate-css@^1.3.5, @types/react@^19, @types/react-dom@^19, typescript@^5 (+7 more)

### Community 62 - "Community 62"
Cohesion: 0.20
Nodes (12): deriveObservationPdas(), AccountDisc, ScannerIx, deterministicPubkey(), DrillManifest, encodeClaimRecord(), encodePoolRegistry(), main() (+4 more)

### Community 63 - "Community 63"
Cohesion: 0.36
Nodes (8): 10. Retention archive-recovery corrections (third review round, PR #21, 2026-12-02), buildArchiveBatch(), createD6RetentionExecutor(), batchAlreadyArchivedAndVerified(), hasUnresolvedPublishIntent(), logAction(), persistedArchiveRef(), redactArchiveRow()

### Community 64 - "Community 64"
Cohesion: 0.09
Nodes (28): LP Claims integration — 2026-10-31 (P4.4), Canonical SDK vendoring, Claims flow (operator), Data planes, Env configuration, LP Claims integration (P4.4) — runbook and contract, Privacy, State vocabulary (normative) (+20 more)

### Community 65 - "Community 65"
Cohesion: 0.10
Nodes (20): Build + reliability — 2026-10-25 (Phase 1: type gate enforced, first CI, template cleanup), Changelog, D6-3 corrections round — PR #21 review findings — 2026-12-02 (same branch, same PR; reviewed head `4a727c8` preserved), D6-3 final correction round 2 — PR #21 review findings 3 — 2026-12-02 (same branch, same PR; prior heads untouched), D6-3 final corrections round — PR #21 review findings 2 — 2026-12-02 (same branch, same PR; head `19bbdf2` untouched), D6-3 — PostgreSQL persistence, scheduling/coordination, health monitoring, retention/archival — 2026-12-02 (GY-D6-SPEC-002 v1.16-draft §12/§13/§19, §18.1 "PR 4"; GY-D6-ODR-001 v1.4), D6-3 retention archive-recovery corrections — third review round — 2026-12-02 (same branch, same PR; prior heads untouched), D6-4 — alerts, delivery, escalation, and audit visibility — 2026-12-02 (feat/d6-4-alerts-delivery-escalation; §18.1 PR 5) (+12 more)

### Community 66 - "Community 66"
Cohesion: 0.17
Nodes (14): B.2 — A2 (audit finding 5.11) [LOW] — estimator input orientation, EconomicEstimate, estimateSalvageEconomics(), EstimatorConfigInputs, EstimatorCostInputs, EstimatorPoolInputs, reject(), WSOL_MINT (+6 more)

### Community 68 - "Community 68"
Cohesion: 0.18
Nodes (17): 10. What this design deliberately does NOT do, 11. Test plan (defined now, executed at implementation time), 12. Implementation surface estimate (for the O4 decision), 3. Read strategy: per selected pool, on sheet open (recommended), 4. RPC commitment, endpoint, and transport, 5.1 Explicit account-read model (no nullable reads), 5.2 Lifecycle states, 5.4 Epoch progress (separate from the lifecycle state) (+9 more)

### Community 70 - "Community 70"
Cohesion: 0.11
Nodes (7): D6CoordinationPoint, D6ProviderInput, D6Rpc, admissionControlledRpc(), issue(), D6TickDeps, D6RunKind

### Community 71 - "Community 71"
Cohesion: 0.28
Nodes (6): createGitHubOwnerCommitSource(), getCommitDetail(), getJsonAllPages(), getJsonWithRes(), nextPageUrl(), VerificationUnavailableError

### Community 72 - "Community 72"
Cohesion: 0.13
Nodes (4): createD6HealthEmitter(), payloadFor(), postJson(), unqualifiedSpool()

### Community 73 - "Community 73"
Cohesion: 0.22
Nodes (11): authoritativeCapable(), D6_CLASSIFICATION_VALUES, D6Classification, D6ClassificationResult, D6InventoryFact, D6ScopeExclusion, D6AlertSignal, D6ClaimEvidenceValue (+3 more)

### Community 75 - "Community 75"
Cohesion: 0.18
Nodes (9): CSP, nextConfig, root, securityHeaders, next@^16.4.6, next, HeaderRow, HeaderTable (+1 more)

### Community 77 - "Community 77"
Cohesion: 0.15
Nodes (9): D6_CRITICAL_ACK_TIMEOUT_MS, D6AlertRecord, D6AlertTransitionRequest, D6DeliveryState, D6DeliveryStateHistoryEntry, validateEventDeliveryIndependence(), D6IndependenceRecord, insertOne() (+1 more)

### Community 78 - "Community 78"
Cohesion: 0.54
Nodes (7): buildStablePointer(), sha256Hex(), verifyStablePointerMatchesArtifacts(), artifactBytes(), checksumBytesFor(), provenanceBytesFor(), validTriple()

### Community 79 - "Community 79"
Cohesion: 0.29
Nodes (6): A. Baseline verification, C. Deferred findings and owner-gated items (NOT implemented, by instruction), E. Test and build results (exact commands, actual results), G. Remaining risks, GraveYield Console — Phase 2 Implementation Report, H. Final assessment

### Community 80 - "Community 80"
Cohesion: 0.33
Nodes (6): dynamic, GET(), runtime, SnapshotSourceEnv, resolveSnapshotArtifact(), StablePointerResolverEnv

### Community 81 - "Community 81"
Cohesion: 0.18
Nodes (15): Security review & hardening — 2026-10-31 (full regression + security pass), dynamic, GET(), runtime, canonicalQueryWallet(), preparedInstruction(), WalletClaimInput, walletClaimView() (+7 more)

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

### Community 87 - "Community 87"
Cohesion: 0.29
Nodes (6): Canonical source, Compatibility note, Import-shim files (`borsh.js`, `discriminators.js`, `pdas.js`, `web3compat.js`), Runtime boundary, Transcribed file (golden-vector pinned, not byte-identical), Vendored canonical SDK — `@graveyield/sdk`

### Community 88 - "Community 88"
Cohesion: 0.33
Nodes (5): tailwindcss-animate@^1.0.7, tailwindcss@^4, tailwindcss, tailwindcss-animate, config

### Community 90 - "Community 90"
Cohesion: 0.36
Nodes (7): isBase58_32Bytes(), BASE58_DECODE, decodeBase58To32Bytes(), sha256(), walletAdvisoryLockKey(), b58(), walletFromSeed()

### Community 94 - "Community 94"
Cohesion: 0.18
Nodes (4): ArchiveBatch, ArchiveWriteResult, D6_RETENTION_DEFAULTS, D6RetentionEntity

### Community 95 - "Community 95"
Cohesion: 0.10
Nodes (19): 1. What D6-2 is, 2. Read-only guarantees (§16.1), 3. Missing owner inputs (fail closed), 4. Documented deviations (reported, not silent), 5. What D6-2 does NOT do, Console suppression + watchlist UI (D6-5, §18.1 PR 6), D1. What D6-4 adds (§18.1 PR 5 scope), D2. §12.5 alert generation, priorities, dedup (+11 more)

### Community 96 - "Community 96"
Cohesion: 0.40
Nodes (5): 7.1 Account absence, 7.2 RPC failures and partial reads, 7.4 Stale reads must not overwrite newer results, 7.5 Cluster time and certificate expiry (no local-time substitution), 7. Failure handling (all fail-closed, all explicit)

### Community 99 - "Community 99"
Cohesion: 0.50
Nodes (4): buildInventoryChain(), b64(), serveInventory(), pk()

### Community 100 - "Community 100"
Cohesion: 0.25
Nodes (7): 1. Preserved Governance Invariants, 2. Step-by-Step Owner Staging Procedure, D6 Owner Activation Input Staging Runbook (Track 2 / B2), Step A — Emit Non-Authoritative Staging Templates Locally, Step B — Populate Owner-Supplied Values & Compute Canonical SHA-256 Digest, Step C — Validate Complete Staged Pair (Fail-Closed), Step D — Owner-Verified Commit of `config/d6/salvor-inventory.v1.json`

### Community 101 - "Community 101"
Cohesion: 0.18
Nodes (10): 1. What D6-3 adds (§18.1 PR 4 scope), 2. Concurrency guarantees and their honest limits, 3. Health monitoring (D6-4 boundary respected), 4. Retention and archival, 5. Missing owner inputs (fail closed, named — never invented), 6. Tests, 7. Corrections round (PR #21 review findings, 2026-12-02), 8. Final corrections round (PR #21 review findings 2, 2026-12-02) (+2 more)

### Community 102 - "Community 102"
Cohesion: 0.22
Nodes (8): Console snapshot contract — schemaVersion 2 (D-01 M1-sourcing extension), Counts consistency (drift is a rejection), Producer/consumer lockstep (cross-repo mechanism), Regenerating a v1 artifact (operator path), Rollout / deployment order (no v2 into a v1-only console), The artifact (schemaVersion 2), Version policy — strict v2-only (explicit decision), WSOL sourcing semantics (the v2 addition, D-01 / GY-M1-ODR-001 §3)

### Community 104 - "Community 104"
Cohesion: 0.22
Nodes (8): 1. Why a two-step resolver, 2. The resolution chain (fail-closed at every step), 3. Failure taxonomy (the envelope names WHERE it failed), 4. Configuration (server-side only), 5. Honesty and security properties, 6. Terminology — two distinct protections, never conflated, 7. Testing, Snapshot stable-pointer resolution — Console-side production contract

### Community 105 - "Community 105"
Cohesion: 0.25
Nodes (8): Client-side double gate, Console configuration, Explicit out of scope, Fleet ingestion — the Salvor Fleet view's data contract (P4.3), Operator runbook, The state machine, What the fleet actually writes, What the view does and does not show

### Community 107 - "Community 107"
Cohesion: 0.22
Nodes (9): Defense in depth, Explicitly out of scope (Step 1), Operator runbook, Refresh semantics, Snapshot artifact transport (P4.1 Step 1), Sources, The four artifact states, The question this answers (+1 more)

### Community 114 - "Community 114"
Cohesion: 0.33
Nodes (3): D6RetentionExecutorDeps, deterministicBatchId(), planRetentionCycle()

### Community 115 - "Community 115"
Cohesion: 0.29
Nodes (6): writer(), buildClaimLpProceedsIx(), metaReadOnly(), metaSigner(), metaWritable(), pkBytes()

### Community 116 - "Community 116"
Cohesion: 0.33
Nodes (6): D6-1 — route wiring correction and actionability gate (2026-12-01), D6-F01 — the stable-pointer source was unreachable through the route, Not delivered by D6-1 (tracked, not forgotten), Release conditions, The actionability gate — `GY_CLAIMS_ACTIONABILITY_GATE`, Verification

### Community 117 - "Community 117"
Cohesion: 0.33
Nodes (5): Committed snapshot fixture — provenance, Current fixture digest, Pinned producer version, Regeneration procedure, What is real, what is synthetic

### Community 118 - "Community 118"
Cohesion: 0.40
Nodes (5): D4 — claims artifact verification, stable pointer, and on-chain binding (2026-11-27), Environment, Production source enforcement (D4 review), Required verification before a claim is actionable, Stale/cached data is informational-only

## Knowledge Gaps
- **34 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@solana/web3.js` connect `Community 11` to `Community 9`, `Community 12`, `Community 14`, `Community 16`, `Community 17`, `Community 19`, `Community 21`, `Community 24`, `Community 25`, `Community 27`, `Community 31`, `Community 33`, `Community 35`, `Community 36`, `Community 39`, `Community 41`, `Community 44`, `Community 46`, `Community 47`, `Community 54`, `Community 55`, `Community 56`, `Community 60`, `Community 62`, `Community 115`?**
  _High betweenness centrality (0.137) - this node is a cross-community bridge._
- **Are the 13 inferred relationships involving `runD6TickOnce()` (e.g. with `.admitRun()` and `.releaseRun()`) actually correct?**
  _`runD6TickOnce()` has 13 INFERRED edges - model-reasoned connections that need verification._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.06590151795631248 - nodes in this community are weakly interconnected._
- **Why does `react` connect `Community 5` to `Community 6`, `Community 9`, `Community 11`, `Community 13`, `Community 21`, `Community 25`, `Community 36`?**
  _High betweenness centrality (0.058) - this node is a cross-community bridge._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.07686274509803921 - nodes in this community are weakly interconnected._
- **Why does `dependencies` connect `Community 25` to `Community 36`, `Community 75`, `Community 86`, `Community 88`, `Community 91`, `Community 97`, `Community 98`, `Community 106`, `Community 108`, `Community 110`, `Community 111`, `Community 113`, `Community 119`, `Community 120`, `Community 121`, `Community 123`, `Community 124`, `Community 125`, `Community 126`, `Community 127`, `Community 128`, `Community 129`, `Community 130`, `Community 131`, `Community 132`, `Community 133`?**
  _High betweenness centrality (0.040) - this node is a cross-community bridge._
- **Should `Community 2` be split into smaller, more focused modules?**
  _Cohesion score 0.09655172413793103 - nodes in this community are weakly interconnected._