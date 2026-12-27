"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Loader2,
  RefreshCw,
  Search,
} from "lucide-react";
import { CopyChip, FaultBeaconIcon, InvariantCoreIcon, MiniStat, ProtocolPulseIcon, SectionHead, ToneBadge, VaultChamberIcon } from "./widgets";
import { CHARTER_INVARIANTS, CONFIG, resolveClusterProgramIds, resolveTelemetryCluster } from "@/lib/gy/data";
import {
  fetchProtocolPulse,
  type ProtocolPulse,
} from "@/lib/gy/protocolLive";
import {
  oracleParity,
  specCheck,
  specCheckTone,
  type SpecRowCheck,
} from "@/lib/gy/protocolOps";
import type { DataState } from "@/lib/gy/types";
import { fmtUtcClock, shortAddr } from "@/lib/gy/format";

/* Indexer health, as reported by the P4.1 snapshot transport (derived by
 * page.tsx from the display payload — the same four-state discipline). */
export interface IndexerHealthSummary {
  artifactState: "valid" | "stale" | "missing" | "corrupt";
  dataState: DataState;
  checkedAtUnixMs: number;
  ageMs: number | null;
  maxAgeMs: number | null;
  cluster: string | null;
  indexerGitHead: string | null;
  counts: {
    rawAccounts: number;
    parsedPools: number;
    supportedWsolPairs: number;
    m1SourcingRejected: number;
    enriched: number;
  } | null;
  failures: { stage: string; pool?: string; reason: string }[];
  reason: string | null;
  sourceKind: string;
}

/* Error tables — transcribed from docs/error_codes.md (authoritative). */
const SCANNER_ERRORS: [number, string, string][] = [
  [6000, "Unauthorized", "Caller lacks the multisig authority required."],
  [6001, "PoolNotEligible", "Pool does not satisfy all six derelict-pool criteria."],
  [6002, "LaunchPriceNotFound", "LaunchPrice PDA missing for this pool."],
  [6003, "UnsupportedAmm", "AMM program mismatch or unsupported pool layout."],
  [6004, "MathOverflow", "Arithmetic overflow during eligibility computation."],
  [6005, "InvalidClock", "Clock sysvar unavailable or returned invalid data."],
  [6006, "InvariantViolation", "Config init/update violates a locked invariant (Mainnet floors, timelock bounds, non-zero authority/oracles, or no-op toggle/update)."],
  [6007, "AmmAdapterUnimplemented", "AMM adapter registered but parser is a pre-mainnet stub."],
  [6008, "LockerAdapterUnimplemented", "Locker adapter registered but not implemented."],
  [6009, "PoolDataParseError", "Pool account data did not match the expected layout."],
  [6010, "ProtocolPaused", "GraveScanner is paused; evaluate_pool_* reverts."],
  [6011, "CriteriaBitmapMismatch", "Phase 2 bitmap disagrees with the originating anchor."],
  [6015, "AnchorNotFound", "Phase 2 attempted without an EligibilityAnchor PDA."],
  [6016, "EpochConfirmationPending", "Phase 2 before anchor epoch + MIN_EPOCH_CONFIRMATION."],
  [6017, "AnchorInvalidated", "Anchor was invalidated by multisig."],
  [6018, "AnchorNotStale", "sweep_stale_anchor called before the staleness window elapsed."],
  [6019, "CertTtlBelowMinimum", "cert_ttl_seconds below the 600s floor."],
  [6020, "LockerMarkerAccountRequired", "UNCX per-pool lock marker PDA not supplied."],
  [6021, "LockerLockEvidenceRequired", "Locker marker exists but no TokenLock evidence supplied."],
  [6022, "InvalidLockerAccount", "Locker-program account failed validation."],
  [6023, "LockerAccountMismatch", "TokenLock bound to a different (amm_id, lp_mint) pair."],
  [6024, "AttestationMissing", "No ed25519 verify instruction precedes the scanner instruction."],
  [6025, "InvalidAttestationOffsets", "Precompile offsets malformed or non-canonical."],
  [6026, "AttestationOracleMismatch", "Signed key is not the configured activity oracle."],
  [6027, "AttestationBindingMismatch", "Attestation binds different values than the params echo."],
  [6028, "AttestationTimestampInvalid", "Attested last-swap ts is zero or in the future."],
  [6029, "AttestationStale", "issued_slot no longer in SlotHashes (~512-slot window)."],
  [6030, "AttestationSlotHashMismatch", "Slot hash does not match the chain entry."],
  [6031, "AttestationSlotInvalid", "issued_slot is zero or in the future."],
  [6032, "InvalidLaunchPrice", "Attested launch price is zero."],
  [6033, "LaunchPriceMintMismatch", "Recorded baseline belongs to a different token pair."],
  [6034, "CertStillValid", "Phase 2 re-run while a live cert exists — wait for TTL, then reissue."],
  [6035, "TimelockNotElapsed", "Queued config update or pending authority transfer cannot execute before its 72h+ timelock ETA."],
  [6036, "AuthorityTransferPending", "propose_authority called while a pending_authority transfer is already active; cancel it first."],
  [6037, "NoPendingAuthorityTransfer", "accept_authority or cancel_authority_transfer called with no pending transfer."],
];

const VAULT_ERRORS: [number, string, string][] = [
  [7000, "Unauthorized", "Caller lacks the multisig authority required."],
  [7001, "InvalidEligibilityCert", "Cert PDA missing, expired, or wrong program."],
  [7002, "EligibilityCertExpired", "Cert TTL passed — re-run phase 2 for a fresh cert."],
  [7003, "ProtocolPaused", "Protocol paused — only claim_lp_proceeds is callable."],
  [7004, "InvalidShareSplit", "Shares did not sum to 10,000 bps."],
  [7005, "ProtocolShareExceedsCeiling", "Attempted to raise the protocol share above the Charter ceiling."],
  [7006, "LpHolderPoolUnsweepable", "Attempted to sweep the LP vault — unsweepable, ever."],
  [7007, "SlippageExceeded", "Jupiter swap-leg slippage exceeded max, or max_slippage_bps configured outside 1..=1,000."],
  [7008, "PriorityFeeExceedsCeiling", "Priority fee above the Charter ceiling (SDK-enforced)."],
  [7009, "MathOverflow", "Overflow during distribution math."],
  [7010, "InvalidClaimProof", "Holder not in the snapshot tree, or proof invalid."],
  [7011, "ClaimAlreadyProcessed", "Already claimed for this (pool, holder) pair."],
  [7012, "BelowDustThreshold", "Quote output below the dust threshold (skipped in v1.0)."],
  [7013, "PreflightFailed", "Pre-flight check against the on-chain pool failed."],
  [7014, "TimelockNotElapsed", "On-chain timelock window (floor 72h) has not elapsed for execute_config_update or accept_authority."],
  [7015, "AmmRedemptionFailed", "remove_liquidity CPI errored or returned zero."],
  [7016, "JupiterSwapFailed", "Jupiter v6 swap CPI errored or returned zero."],
  [7017, "AmmCpiUnimplemented", "CPI adapter is a pre-mainnet stub — not Raydium V4."],
  [7018, "InvalidSnapshotData", "Snapshot LP supply does not match on-chain mint supply."],
  [7019, "UnsupportedBaseToken", "Pool does not have exactly one WSOL side."],
  [7020, "DustNothingToSweep", "sweep_dust found no retained memecoin."],
  [7021, "DustAlreadySwept", "sweep_dust already ran for this pool — one-shot by design."],
  [7022, "InvariantViolation", "On-chain invariant violated (no-op pause toggle, invalid init/config bounds, zero oracle/authority, or invalid treasury withdraw destination/amount)."],
  [7023, "SnapshotAttestationMissing", "salvage_pool was not immediately preceded by an ed25519 verify instruction."],
  [7024, "InvalidSnapshotAttestationOffsets", "Snapshot ed25519 verify instruction failed canonical layout or CPI-wrapper spoof checks."],
  [7025, "SnapshotOracleMismatch", "Snapshot attestation signer does not match configured non-zero snapshot_oracle."],
  [7026, "SnapshotAttestationBindingMismatch", "Signed 192-byte GY_SNAP1 snapshot attestation failed domain, pool, mint, root, supply, or min burn bindings."],
  [7027, "SnapshotAttestationStale", "Snapshot attestation issued_slot aged out of SlotHashes (~512-slot window)."],
  [7028, "SnapshotAttestationSlotHashMismatch", "Snapshot attestation slot_hash does not match SlotHashes for issued_slot."],
  [7029, "SnapshotAttestationSlotInvalid", "Snapshot attestation issued_slot is zero or in the future."],
  [7030, "InsufficientLpBurn", "salvor_lp_amount is below max(ceil(supply * min_lp_burn_bps / 10_000).max(1), attested_min_lp_burn)."],
  [7031, "InsufficientTreasuryBalance", "withdraw_protocol_treasury exceeds balance above rent-exempt floor."],
  [7032, "AuthorityTransferPending", "propose_authority called while another pending_authority transfer is active."],
  [7033, "NoPendingAuthorityTransfer", "accept_authority or cancel_authority_transfer called with no active proposal."],
];

const ALL_ERRORS: { program: string; code: number; name: string; condition: string }[] = [
  ...SCANNER_ERRORS.map(([code, name, condition]) => ({ program: "GraveScanner", code, name, condition })),
  ...VAULT_ERRORS.map(([code, name, condition]) => ({ program: "GraveVault", code, name, condition })),
];

const SCANNER_IX = [
  ["initialize", "Creates ProtocolConfig — thresholds, cert TTL, timelock (72h..30d), pause flag."],
  ["record_launch_price", "Init-once LaunchPrice PDA (C2 baseline) from an oracle-signed attestation."],
  ["evaluate_pool_phase_1", "Evaluates all six criteria; writes the EligibilityAnchor (first_eligible_epoch)."],
  ["evaluate_pool_phase_2", "Re-evaluates after the epoch gap; bitmap equality required; issues the EligibilityCert."],
  ["invalidate_anchor", "Multisig-only censor of a wrong Phase 1 pass."],
  ["sweep_stale_anchor", "Permissionless rent reclaim for anchors older than 14 days."],
  ["queue_config_update", "Queues bounded threshold/oracle updates into PendingConfigUpdate (72h+ timelock)."],
  ["execute_config_update", "Executes a queued config update after its on-chain timelock ETA elapses."],
  ["cancel_config_update", "Authority-only cancellation of a queued config update."],
  ["propose_authority", "Starts 2-step authority transfer with 72h+ timelock."],
  ["accept_authority", "Pending authority finalizes transfer after timelock ETA."],
  ["cancel_authority_transfer", "Cancels an active pending authority transfer."],
  ["emergency_pause", "Immediate multisig-only pause; gates evaluate_pool_* only."],
] as const;

const VAULT_IX = [
  ["initialize", "Creates ProtocolConfig (40/40/20, fee/slippage/dust/min_lp_burn_bps) and pre-seeds protocol_treasury rent."],
  ["salvage_pool", "Oracle-attested GY_SNAP1 settlement instruction. One salvage per pool, ever."],
  ["claim_lp_proceeds", "Merkle-verified pro-rata withdrawal — live during pause."],
  ["sweep_dust", "One-shot sweep of retained below-dust memecoin to protocol_treasury."],
  ["withdraw_protocol_treasury", "Authority-gated withdrawal preserving protocol_treasury rent-exempt floor."],
  ["queue_config_update", "Queues bounded share/oracle/floor updates into PendingConfigUpdate (72h+ timelock; 20% ceiling enforced)."],
  ["execute_config_update", "Executes a queued config update after its on-chain timelock ETA elapses."],
  ["cancel_config_update", "Authority-only cancellation of a queued config update."],
  ["propose_authority", "Starts 2-step authority transfer with 72h+ timelock."],
  ["accept_authority", "Pending authority finalizes transfer after timelock ETA."],
  ["cancel_authority_transfer", "Cancels an active pending authority transfer."],
  ["emergency_pause", "Immediate multisig-only pause; gates salvage_pool only."],
] as const;

const PDAS = [
  ["ProtocolConfig", "both", "[\"protocol_config\"]", "governance-writable"],
  ["PendingConfigUpdate", "both", "[\"pending_config_update\"]", "timelock queue (72h+)"],
  ["LaunchPrice", "scanner", "[\"launch_price\", amm_program_id, pool]", "init-once"],
  ["EligibilityAnchor", "scanner", "[\"eligibility_anchor\", amm_program_id, pool]", "per-epoch; sweepable when stale"],
  ["EligibilityCert", "scanner", "[\"eligibility_cert\", amm_program_id, pool]", "expiry-gated reissue"],
  ["PoolRegistry", "vault", "[\"pool_registry\", pool]", "init-once at salvage"],
  ["SalvageReceipt", "vault", "[\"salvage_receipt\", pool]", "init-once at salvage"],
  ["lp_holder_pool_vault", "vault", "[\"lp_holder_pool\", pool]", "claim-only debits"],
  ["vault_sol_holding", "vault", "[\"vault_sol_holding\", pool]", "transient; drained by distribution"],
  ["vault_authority", "vault", "[\"vault_authority\"]", "signer-only PDA"],
  ["protocol_treasury", "vault", "[\"protocol_treasury\"]", "receives protocol share"],
  ["ClaimRecord", "vault", "[\"claim_record\", pool, holder]", "init-once; double-claim defense"],
] as const;

export function Protocol({ snapshotHealth }: { snapshotHealth: IndexerHealthSummary | null }) {
  const [errQuery, setErrQuery] = useState("");

  /* P4.5 — live protocol operations. One read per mount plus the explicit
   * Refresh button; NO polling (same discipline as the Overview pulse).
   * Latency and last-success are measured on THIS fetch — the RPC health
   * shown is the health of the console's own configured RPC path. */
  const [pulse, setPulse] = useState<ProtocolPulse | null>(null);
  const [pulseError, setPulseError] = useState<string | null>(null);
  const [pulseLoading, setPulseLoading] = useState(true);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [lastSuccessAtUnixMs, setLastSuccessAtUnixMs] = useState<number | null>(null);
  const refreshPulse = useCallback(() => {
    setPulseLoading(true);
    const t0 = Date.now();
    fetchProtocolPulse()
      .then((p) => {
        setPulse(p);
        setPulseError(null);
        setLatencyMs(Date.now() - t0);
        setLastSuccessAtUnixMs(Date.now());
      })
      .catch((err) => setPulseError(String((err as Error).message ?? err).slice(0, 140)))
      .finally(() => setPulseLoading(false));
  }, []);
  /* Initial read on mount: no synchronous setState inside the effect body —
   * the loaders flip inside the promise callbacks (the one external system
   * this effect synchronizes with is the devnet RPC). */
  useEffect(() => {
    let cancelled = false;
    const t0 = Date.now();
    fetchProtocolPulse()
      .then((p) => {
        if (cancelled) return;
        setPulse(p);
        setPulseError(null);
        setLatencyMs(Date.now() - t0);
        setLastSuccessAtUnixMs(Date.now());
      })
      .catch((err) => {
        if (cancelled) return;
        setPulseError(String((err as Error).message ?? err).slice(0, 140));
      })
      .finally(() => {
        if (!cancelled) setPulseLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const scannerCfg = pulse?.scanner.config ?? null;
  const vaultCfg = pulse?.vault.config ?? null;
  const parity = useMemo(
    () => (scannerCfg !== null && vaultCfg !== null ? oracleParity(scannerCfg, vaultCfg) : null),
    [scannerCfg, vaultCfg],
  );

  /* Live-vs-spec (P4.5, audit F8): the reference table stays, and every
   * comparable row is now verified against the live ProtocolConfig.
   * "differs" is not an error — the authority may move config inside its
   * Charter bounds; the view shows both values. */
  const liveChecks: SpecRowCheck[] = [
    specCheck("C1 inactivity window", "7,776,000 s (90 days)", "7776000", scannerCfg?.inactivitySeconds ?? null),
    specCheck("C2 price collapse", "≥ 9,900 bps (99%)", "9900", scannerCfg !== null ? String(scannerCfg.priceCollapseBps) : null),
    specCheck("C3 minimum residual TVL", "500,000,000 lamports (0.5 SOL)", "500000000", scannerCfg?.minTvlLamports ?? null),
    specCheck("C4 LP burn dust threshold", "1,000 raw LP units", "1000", scannerCfg?.lpBurnDustThreshold ?? null),
    specCheck("C5 locked LP", "exactly zero", "0", null), // in-transaction evidence (UNCX adapter), not config — reference-only
    specCheck("C6 epoch confirmation", "2 consecutive epochs", "2", null), // program constant, not config — reference-only
    specCheck("cert_ttl_seconds", "3,600 s (floor 600 s)", "3600", scannerCfg?.certTtlSeconds ?? null),
    specCheck("anchor_staleness_seconds", "1,209,600 s (14 days, floor 6)", "1209600", scannerCfg?.anchorStalenessSeconds ?? null),
    specCheck(
      "shares (LP/salvor/protocol)",
      "4000 / 4000 / 2000 bps",
      "400040002000",
      vaultCfg !== null ? `${vaultCfg.lpHolderShareBps} / ${vaultCfg.salvorShareBps} / ${vaultCfg.protocolShareBps} bps` : null,
    ),
    specCheck("protocol share ceiling", "2,000 bps — Charter", "2000", null), // enforced on-chain (7005), not config — reference-only
    specCheck("max slippage", "300 bps", "300", vaultCfg !== null ? String(vaultCfg.maxSlippageBps) : null),
    specCheck("jupiter dust threshold", "666,666 lamports (implied WSOL)", "666666", vaultCfg?.jupiterDustThresholdLamports ?? null),
    specCheck("timelock (parameter changes)", `${CONFIG.timelockHours} h`, String(CONFIG.timelockHours * 3600), vaultCfg?.timelockSeconds ?? null),
  ];

  const errMatches = useMemo(() => {
    const q = errQuery.trim().toLowerCase();
    if (!q) return [];
    return ALL_ERRORS.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        e.condition.toLowerCase().includes(q) ||
        (/^\d+$/.test(q) && e.code === Number(q)),
    ).slice(0, 8);
  }, [errQuery]);

  const codeMatch = useMemo(() => {
    if (!/^\d+$/.test(errQuery.trim())) return null;
    const n = Number(errQuery.trim());
    return ALL_ERRORS.find((e) => e.code === n) ?? null;
  }, [errQuery]);

  return (
    <div className="animate-fade-up space-y-6">
      <SectionHead
        kicker="06 · PROTOCOL SPECIFICATION"
        title="Protocol."
        accent="Live devnet state & error decoder."
        subtitle="On-chain program coordinates, immutable 40/40/≤20 split parameters, PDA derivation map, and full custom error decoder."
      />

      {/* ── Live protocol operations (P4.5) ──────────────────────────── */}
      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center justify-between gap-3">
            <span className="flex items-center gap-2.5">
              <ProtocolPulseIcon className="h-[18px] w-[18px] text-[#3A3A40]" />
              Live protocol operations · devnet
            </span>
            <div className="flex items-center gap-2">
              {pulseLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#66666D]" />}
              <button
                type="button"
                onClick={refreshPulse}
                className="inline-flex h-[34px] items-center gap-1.5 rounded-full border border-black/[0.14] bg-white px-3.5 text-[12.5px] font-medium text-[#121214] transition-colors hover:border-black/30 hover:bg-[#F6F6F4]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </button>
            </div>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* RPC health — this console's own configured path, measured on the
              read above. A failed read never substitutes a default. */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <MiniStat label="RPC host" value={pulse?.rpcHost ?? "unavailable"} />
            <MiniStat label="Read latency" value={latencyMs !== null ? `${(latencyMs / 1000).toFixed(2)} s` : "—"} />
            <MiniStat
              label="Last success"
              value={lastSuccessAtUnixMs !== null ? `${fmtUtcClock(new Date(lastSuccessAtUnixMs))} UTC` : "never"}
            />
            <MiniStat label="Pulse error" value={pulseError ?? (pulse === null ? "—" : "none")} />
          </div>

          {pulse === null ? (
            <p className="rounded-2xl border border-[#7A5210]/22 bg-[#FAF6EE] px-4 py-3 text-[13.5px] leading-relaxed text-[#7A5210]">
              {pulseLoading
                ? "Reading the live ProtocolConfigs…"
                : `The live pulse is unavailable${pulseError ? ` — ${pulseError}` : ""}. Nothing below is substituted: the pause states, authorities and oracle keys render only from a real devnet read (fail-closed).`}
            </p>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {/* GraveScanner — live authority / pause / oracles (deduplicated single CopyChip) */}
              <div className="min-w-0 space-y-3 rounded-2xl border border-black/[0.07] bg-[#F6F6F4] p-4 dark:border-white/[0.07] dark:bg-[#1C1D21]">
                <div className="flex flex-wrap items-center gap-2 border-b border-black/[0.06] pb-2.5 dark:border-white/[0.07]">
                  <span className="font-mono text-[12px] font-semibold uppercase tracking-[0.06em] text-[#121214]">
                    GraveScanner
                  </span>
                  <ToneBadge tone={scannerCfg === null ? "muted" : scannerCfg.paused ? "bad" : "ok"}>
                    {scannerCfg === null ? "config unavailable" : scannerCfg.paused ? "paused" : "not paused"}
                  </ToneBadge>
                  <ToneBadge tone={pulse.scanner.executable === true ? "ok" : pulse.scanner.executable === null ? "muted" : "bad"}>
                    {pulse.scanner.executable === null ? "executable ?" : pulse.scanner.executable ? "executable" : "not executable"}
                  </ToneBadge>
                </div>
                {scannerCfg === null ? (
                  <p className="text-[13px] leading-relaxed text-[#525258]">
                    Config read failed{pulse.scanner.configError ? ` — ${pulse.scanner.configError}` : ""}. Authority and
                    oracle rows are withheld rather than guessed.
                  </p>
                ) : (
                  <div className="min-w-0 space-y-2.5 font-mono text-[12.5px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="shrink-0 text-[#66666D]">authority</span>
                      <CopyChip
                        text={scannerCfg.authority}
                        displayText={shortAddr(scannerCfg.authority, 6, 6)}
                        label="Copy scanner authority"
                        className="bg-white"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="shrink-0 text-[#66666D]">activity oracle</span>
                      <CopyChip
                        text={scannerCfg.activityOracle}
                        displayText={shortAddr(scannerCfg.activityOracle, 6, 6)}
                        label="Copy activity oracle"
                        className="bg-white"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="shrink-0 text-[#66666D]">launch-price oracle</span>
                      <CopyChip
                        text={scannerCfg.launchPriceOracle}
                        displayText={shortAddr(scannerCfg.launchPriceOracle, 6, 6)}
                        label="Copy launch-price oracle"
                        className="bg-white"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* GraveVault — live authority / pause (deduplicated single CopyChip) */}
              <div className="min-w-0 space-y-3 rounded-2xl border border-black/[0.07] bg-[#F6F6F4] p-4 dark:border-white/[0.07] dark:bg-[#1C1D21]">
                <div className="flex flex-wrap items-center gap-2 border-b border-black/[0.06] pb-2.5 dark:border-white/[0.07]">
                  <span className="font-mono text-[12px] font-semibold uppercase tracking-[0.06em] text-[#121214]">
                    GraveVault
                  </span>
                  <ToneBadge tone={vaultCfg === null ? "muted" : vaultCfg.emergencyPaused ? "bad" : "ok"}>
                    {vaultCfg === null ? "config unavailable" : vaultCfg.emergencyPaused ? "emergency paused" : "not paused"}
                  </ToneBadge>
                  <ToneBadge tone={pulse.vault.executable === true ? "ok" : pulse.vault.executable === null ? "muted" : "bad"}>
                    {pulse.vault.executable === null ? "executable ?" : pulse.vault.executable ? "executable" : "not executable"}
                  </ToneBadge>
                </div>
                {vaultCfg === null ? (
                  <p className="text-[13px] leading-relaxed text-[#525258]">
                    Config read failed{pulse.vault.configError ? ` — ${pulse.vault.configError}` : ""}. The authority row
                    is withheld rather than guessed.
                  </p>
                ) : (
                  <div className="min-w-0 space-y-2.5 font-mono text-[12.5px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="shrink-0 text-[#66666D]">authority</span>
                      <CopyChip
                        text={vaultCfg.authority}
                        displayText={shortAddr(vaultCfg.authority, 6, 6)}
                        label="Copy vault authority"
                        className="bg-white"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="shrink-0 text-[#66666D]">pause gates</span>
                      <span className="min-w-0 text-right text-[#3A3A40]">
                        salvage_pool only · claims stay live
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Oracle parity — presence/parity AS FACTS. */}
          {parity !== null && (
            <p className="rounded-2xl bg-[#F6F6F4] px-4 py-3 text-[13px] leading-relaxed text-[#525258] dark:border dark:border-white/[0.06] dark:bg-[#1C1D21]">
              <span className="font-semibold text-[#121214]">Oracle parity:</span> {parity.summary}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Indexer health (P4.1 transport, surfaced here per P4.5) */}
      <Card>
        <CardHeader>
          <CardTitle>Indexer health · snapshot transport</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {snapshotHealth === null ? (
            <p className="text-[14px] text-[#525258]">
              The snapshot transport has not completed a check in this session — no indexer health is asserted.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2.5">
                <ToneBadge tone={snapshotHealth.dataState === "real" ? "ok" : snapshotHealth.dataState === "stale" ? "warn" : "muted"} dot>
                  artifact {snapshotHealth.artifactState} · {snapshotHealth.dataState}
                </ToneBadge>
                <span className="font-mono text-[12px] text-[#66666D]">
                  checked {fmtUtcClock(new Date(snapshotHealth.checkedAtUnixMs))} UTC
                  {snapshotHealth.maxAgeMs !== null && snapshotHealth.ageMs !== null
                    ? ` · age ${(snapshotHealth.ageMs / 3_600_000).toFixed(1)} h / budget ${(snapshotHealth.maxAgeMs / 3_600_000).toFixed(0)} h`
                    : ""}
                </span>
              </div>
              {snapshotHealth.counts !== null && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                  <MiniStat label="Raw accounts" value={snapshotHealth.counts.rawAccounts.toLocaleString()} />
                  <MiniStat label="Parsed pools" value={snapshotHealth.counts.parsedPools.toLocaleString()} />
                  <MiniStat label="WSOL pairs" value={snapshotHealth.counts.supportedWsolPairs.toLocaleString()} />
                  <MiniStat label="M1 rejected" value={snapshotHealth.counts.m1SourcingRejected.toLocaleString()} />
                  <MiniStat label="Enriched" value={snapshotHealth.counts.enriched.toLocaleString()} />
                </div>
              )}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1 font-mono text-[12px] text-[#66666D]">
                <span>cluster {snapshotHealth.cluster ?? "—"}</span>
                <span>indexer {snapshotHealth.indexerGitHead ? snapshotHealth.indexerGitHead.slice(0, 7) : "—"}</span>
                <span>source {snapshotHealth.sourceKind}</span>
                <span>failures {snapshotHealth.failures.length}</span>
              </div>
              {snapshotHealth.failures.length > 0 && (
                <ul className="space-y-1">
                  {snapshotHealth.failures.slice(0, 4).map((f, i) => (
                    <li key={`${f.stage}-${f.pool ?? ""}-${i}`} className="font-mono text-[12px] text-[#525258]">
                      {f.stage}
                      {f.pool ? ` · ${shortAddr(f.pool, 4, 4)}` : ""} — {f.reason}
                    </li>
                  ))}
                  {snapshotHealth.failures.length > 4 && (
                    <li className="font-mono text-[12px] text-[#73737A]">… {snapshotHealth.failures.length - 4} more</li>
                  )}
                </ul>
              )}
              {snapshotHealth.reason !== null && snapshotHealth.counts === null && (
                <details className="rounded-2xl bg-[#F6F6F4] px-4 py-2.5 text-[12.5px] text-[#525258] dark:border dark:border-white/[0.06] dark:bg-[#1C1D21]">
                  <summary className="cursor-pointer font-mono text-[12px] font-medium text-[#7A5210]">
                    Transport diagnostic detail
                  </summary>
                  <p className="mt-2 font-mono text-[12px] leading-relaxed text-[#7A5210]">
                    {snapshotHealth.reason}
                  </p>
                </details>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Invariants — crisp elevated register */}
      <Card>
        <CardContent className="p-0">
          <div className="flex items-center justify-between border-b border-black/[0.06] px-6 py-4 dark:border-white/[0.07]">
            <span className="font-mono text-[12px] font-medium uppercase tracking-[0.08em] text-[#66666D]">
              Charter invariants
            </span>
            <span className="font-mono text-[12px] tabular-nums text-[#66666D]">
              {CHARTER_INVARIANTS.length} rules
            </span>
          </div>
          <ul className="divide-y divide-black/[0.06]">
            {CHARTER_INVARIANTS.map((inv) => (
              <li
                key={inv.id}
                className="px-6 py-4 transition-colors hover:bg-[#F6F6F4]/70 dark:hover:bg-[#1C1D21]/60"
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <span className="font-mono text-[12px] font-semibold text-[#66666D]">
                    {inv.id}
                  </span>
                  <span className="text-[15px] font-medium text-[#121214]">
                    {inv.title}
                  </span>
                  <span className="ml-auto flex items-center gap-2.5">
                    {inv.error && (
                      <span className="font-mono text-[12px] font-medium tabular-nums text-[#8C2323]">
                        {inv.error.split(" · ")[0]}
                      </span>
                    )}
                    <ToneBadge
                      tone={
                        inv.enforcement === "bytecode"
                          ? "ok"
                          : inv.enforcement === "multisig"
                            ? "info"
                            : "muted"
                      }
                    >
                      {inv.enforcement}
                    </ToneBadge>
                  </span>
                </div>
                <p className="mt-1 text-[13.5px] leading-relaxed text-[#525258]">
                  {inv.detail}
                </p>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      {/* Programs */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2.5">
                <VaultChamberIcon className="h-[18px] w-[18px] text-[#1F5138]" />
                GraveScanner · eligibility
              </span>
              <ToneBadge tone="brand">{resolveTelemetryCluster()}</ToneBadge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <CopyChip
              text={resolveClusterProgramIds().graveScanner}
              displayText={shortAddr(resolveClusterProgramIds().graveScanner, 10, 8)}
              label="Copy scanner program ID"
            />
            <ul className="space-y-2.5">
              {SCANNER_IX.map(([name, desc]) => (
                <li key={name} className="text-[13.5px] leading-relaxed">
                  <span className="font-mono text-[12.5px] font-medium text-[#1F5138]">{name}</span>
                  <span className="text-[#525258]"> — {desc}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2.5">
                <VaultChamberIcon className="h-[18px] w-[18px] text-[#3A3A40]" />
                GraveVault · settlement
              </span>
              <ToneBadge tone="brand">{resolveTelemetryCluster()}</ToneBadge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <CopyChip
              text={resolveClusterProgramIds().graveVault}
              displayText={shortAddr(resolveClusterProgramIds().graveVault, 10, 8)}
              label="Copy vault program ID"
            />
            <ul className="space-y-2.5">
              {VAULT_IX.map(([name, desc]) => (
                <li key={name} className="text-[13.5px] leading-relaxed">
                  <span className="font-mono text-[12.5px] font-medium text-[#121214]">{name}</span>
                  <span className="text-[#525258]"> — {desc}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      {/* Reference tables */}
      <Tabs defaultValue="config" className="w-full">
        <TabsList>
          <TabsTrigger value="config">Config</TabsTrigger>
          <TabsTrigger value="pdas">PDA map</TabsTrigger>
          <TabsTrigger value="errors">Error decoder</TabsTrigger>
        </TabsList>

        <TabsContent value="config" className="mt-4 space-y-5">
          <Card>
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2.5">
                  <InvariantCoreIcon className="h-[18px] w-[18px] text-[#1F5138]" />
                  ProtocolConfig — spec vs live
                </span>
                <ToneBadge tone={scannerCfg !== null && vaultCfg !== null ? "ok" : "muted"} dot={scannerCfg !== null && vaultCfg !== null}>
                  {scannerCfg !== null && vaultCfg !== null ? "live read" : "live read unavailable"}
                </ToneBadge>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left font-mono text-[13px]">
                  <thead>
                    <tr className="border-b border-black/[0.06] bg-[#F6F6F4] text-[11px] uppercase tracking-[0.07em] text-[#66666D] dark:border-white/[0.07] dark:bg-[#1C1D21]">
                      <th className="px-6 py-3 font-medium">Parameter</th>
                      <th className="px-6 py-3 font-medium">Canonical spec</th>
                      <th className="px-6 py-3 text-right font-medium">Live devnet</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.06]">
                    {liveChecks.map((c) => (
                      <tr key={c.label} className="transition-colors hover:bg-[#F6F6F4]/60 dark:hover:bg-[#1C1D21]/50">
                        <td className="px-6 py-3 font-sans text-[13.5px] font-medium text-[#121214]">
                          {c.label}
                        </td>
                        <td className="px-6 py-3 text-[#525258]">{c.reference}</td>
                        <td className="px-6 py-3 text-right">
                          <ToneBadge tone={specCheckTone(c.status)}>
                            {c.status === "unavailable"
                              ? "live —"
                              : c.status === "match"
                                ? `live ${c.live} ✓`
                                : `live ${c.live} ≠ spec`}
                          </ToneBadge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="border-t border-black/[0.06] px-6 py-3.5 text-[12.5px] leading-relaxed text-[#66666D] dark:border-white/[0.07]">
                &ldquo;differs&rdquo; is not an error — the multisig authority may move config inside its Charter bounds; both
                values are shown. Reference-only rows are enforced in-transaction, not stored in config.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Governance parameters</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <MiniStat label="Parameter timelock" value={`${CONFIG.timelockHours} h`} />
                <MiniStat label="Upgrade notice" value={`${CONFIG.noticeDays} days`} />
                <MiniStat label="Emergency timelock" value={`${CONFIG.emergencyTimelockHours} h + ${CONFIG.postMortemDays}d`} />
                <MiniStat label="Multisig policy" value={CONFIG.multisig} />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="pdas" className="mt-4">
          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-[13.5px]">
                  <thead>
                    <tr className="border-b border-black/[0.06] bg-[#F6F6F4] font-mono text-[11px] uppercase tracking-[0.07em] text-[#66666D] dark:border-white/[0.07] dark:bg-[#1C1D21]">
                      <th className="px-6 py-3.5 font-medium">PDA</th>
                      <th className="px-6 py-3.5 font-medium">Program</th>
                      <th className="px-6 py-3.5 font-medium">Seeds</th>
                      <th className="px-6 py-3.5 font-medium">Mutability</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.06]">
                    {PDAS.map(([name, prog, seeds, mut]) => (
                      <tr key={name} className="transition-colors hover:bg-[#F6F6F4]/60 dark:hover:bg-[#1C1D21]/50">
                        <td className="px-6 py-3 font-mono text-[13px] font-medium text-[#121214]">{name}</td>
                        <td className="px-6 py-3">
                          <ToneBadge tone={prog === "scanner" ? "ok" : "info"}>{prog}</ToneBadge>
                        </td>
                        <td className="px-6 py-3 font-mono text-[12px] text-[#525258]">{seeds}</td>
                        <td className="px-6 py-3 text-[#525258]">{mut}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="errors" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center justify-between gap-3">
                <span className="flex items-center gap-2.5">
                  <FaultBeaconIcon className="h-[18px] w-[18px] text-[#7A5210]" />
                  On-chain error decoder
                </span>
                <div className="relative w-full sm:w-80">
                  <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#73737A]" />
                  <Input
                    value={errQuery}
                    onChange={(e) => setErrQuery(e.target.value)}
                    placeholder="Code or name — try 7005"
                    className="bg-[#F6F6F4] pl-10 font-mono text-[13px] placeholder:text-[#73737A]"
                    aria-label="Decode error code"
                  />
                </div>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[11.5px] uppercase tracking-[0.06em] text-[#66666D]">
                  Quick lookup:
                </span>
                {["7005", "7006", "6001", "6016", "7010"].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setErrQuery(preset)}
                    className="rounded-full border border-black/[0.1] bg-[#F6F6F4] px-3 py-1 font-mono text-[12px] font-medium text-[#3A3A40] transition-colors hover:border-black/30 hover:text-[#121214]"
                  >
                    {preset}
                  </button>
                ))}
              </div>

              {codeMatch && (
                <div className="rounded-2xl border border-[#7A5210]/25 bg-[#FAF6EE] p-5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono text-[22px] font-semibold tabular-nums text-[#7A5210]">
                      {codeMatch.code}
                    </span>
                    <span className="font-mono text-[15px] font-semibold text-[#121214]">
                      {codeMatch.name}
                    </span>
                    <ToneBadge tone={codeMatch.program === "GraveScanner" ? "ok" : "info"}>
                      {codeMatch.program}
                    </ToneBadge>
                  </div>
                  <p className="mt-2 text-[14px] leading-relaxed text-[#3A3A40]">
                    {codeMatch.condition}
                  </p>
                </div>
              )}
              {errMatches.length > 0 && !codeMatch && (
                <ul className="space-y-2">
                  {errMatches.map((e) => (
                    <li
                      key={`${e.program}-${e.code}`}
                      className="flex flex-wrap items-baseline gap-2.5 rounded-2xl border border-black/[0.07] bg-[#F6F6F4] px-4 py-3 text-[13.5px]"
                    >
                      <span className="font-mono font-semibold tabular-nums text-[#7A5210]">
                        {e.code}
                      </span>
                      <span className="font-mono font-medium text-[#121214]">{e.name}</span>
                      <span className="flex-1 text-[#525258]">{e.condition}</span>
                      <ToneBadge tone={e.program === "GraveScanner" ? "ok" : "info"}>
                        {e.program === "GraveScanner" ? "scanner" : "vault"}
                      </ToneBadge>
                    </li>
                  ))}
                </ul>
              )}
              {!errQuery && (
                <p className="text-[13.5px] leading-relaxed text-[#525258]">
                  GraveScanner custom error codes run 6000–6037; GraveVault codes run 7000–7033.
                </p>
              )}
              {errQuery && errMatches.length === 0 && !codeMatch && (
                <p className="text-[13.5px] text-[#525258]">
                  No match — codes run 6000–6037 (GraveScanner) and 7000–7033 (GraveVault).
                </p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
