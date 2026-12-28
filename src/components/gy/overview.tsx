"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ArrowRight,
  ExternalLink,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { CopyChip, KpiCard, MerkleProofIcon, ProtocolPulseIcon, SectionHead, SplitBar, SplitLedgerIcon, ToneBadge, VaultChamberIcon } from "./widgets";
import type { ViewId } from "./shell";
import { explorerClusterQuery, resolveClusterProgramIds, resolveTelemetryCluster } from "@/lib/gy/data";
import { fetchProtocolPulse, type ProtocolPulse } from "@/lib/gy/protocolLive";
import type { BotEvent, Pool } from "@/lib/gy/types";
import { fmtSol, fmtUtcClock, shortAddr } from "@/lib/gy/format";
import { cn } from "@/lib/utils";

const KIND_STYLE: Record<BotEvent["kind"], string> = {
  discovery: "border-black/[0.08] bg-[#EFEFEC] text-[#3A3A40]",
  evaluation: "border-black/[0.08] bg-[#EFEFEC] text-[#3A3A40]",
  attestation: "border-[#1F5138]/22 bg-[#F1F6F3] text-[#1F5138]",
  lifecycle: "border-[#1F5138]/22 bg-[#F1F6F3] text-[#1F5138]",
  economics: "border-black/[0.08] bg-[#EFEFEC] text-[#3A3A40]",
  settlement: "border-[#1F5138]/22 bg-[#F1F6F3] text-[#1F5138]",
  guard: "border-[#7A5210]/24 bg-[#FAF6EE] text-[#7A5210]",
  alert: "border-[#7A5210]/24 bg-[#FAF6EE] text-[#7A5210]",
};

export function Overview({
  pools,
  events,
  onNavigate,
}: {
  pools: Pool[];
  events: BotEvent[];
  onNavigate?: (v: ViewId) => void;
}) {
  /* Live protocol pulse — read-only devnet reads, decoded with
     discriminator-checked layouts, partial availability preserved. */
  const [pulse, setPulse] = useState<ProtocolPulse | null>(null);
  const [pulseError, setPulseError] = useState<string | null>(null);
  const [pulseLoading, setPulseLoading] = useState(false);
  const refreshPulse = useCallback(() => {
    setPulseLoading(true);
    fetchProtocolPulse()
      .then((p) => {
        setPulse(p);
        setPulseError(null);
      })
      .catch((err) => setPulseError(String((err as Error).message ?? err).slice(0, 140)))
      .finally(() => setPulseLoading(false));
  }, []);
  useEffect(refreshPulse, [refreshPulse]);

  const certified = pools.filter((p) => p.state === "certified");
  const ready = pools.filter((p) => p.state === "certification-ready");
  const waiting = pools.filter((p) => p.state === "waiting-epochs");
  const settled = pools.filter((p) => p.state === "salvaged");
  const tracked = pools.filter(
    (p) => !["filtered-out", "evaluated-ineligible"].includes(p.state),
  );
  const trackedTvl = tracked.reduce((a, p) => a + p.quoteReserveLamports, 0n);
  const settledPool = settled[0];
  const receiptDemo = settledPool ? settledPool.quoteReserveLamports : 0n;
  const lpCut = (receiptDemo * 4000n) / 10000n;
  const bothProgramsLive = Boolean(pulse?.scanner.executable && pulse?.vault.executable);

  return (
    <div className="animate-fade-up space-y-7">
      {/* Authoritative editorial view header */}
      <SectionHead
        kicker="01 · PROTOCOL PULSE"
        title="Salvage Console."
        accent={resolveTelemetryCluster() === "testnet" ? "Solana Testnet (Scope A)." : "Solana Devnet (NS-3)."}
        subtitle="Live protocol telemetry and deterministic LP claim preparation for derelict Solana liquidity pools."
        right={
          onNavigate ? (
            <Button
              variant="default"
              onClick={() => onNavigate("graveyard")}
              className="gap-2"
            >
              Explore Graveyard
              <ArrowRight className="h-4 w-4" />
            </Button>
          ) : undefined
        }
      />

      {/* 4 distinct elevated floating KPI cards (labeled transparently as simulated fixture KPIs) */}
      <section aria-label="Protocol KPIs" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-mono text-[11.5px] font-medium uppercase tracking-[0.08em] text-[#66666D]">
            Watch-set summary
          </p>
          <ToneBadge tone="muted">SIMULATED FIXTURE KPIS</ToneBadge>
        </div>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <KpiCard
            label="Pools tracked"
            value={tracked.length}
            sub={`${waiting.length} waiting epochs · ${settled.length} settled`}
          />
          <KpiCard
            label="Salvageable now"
            value={certified.length + ready.length}
            sub={`${certified.length} cert live · ${ready.length} ready`}
          />
          <KpiCard
            label="Watch-set TVL"
            value={`${fmtSol(trackedTvl, 2)} SOL`}
            sub="quote reserves across tracked pools"
          />
          <KpiCard
            label="Settled"
            value={settled.length}
            sub={settledPool ? `${settledPool.baseSymbol} · claims open` : "none yet"}
          />
        </div>
      </section>

      {/* Signature Dark Obsidian Live Protocol Pulse Centerpiece (real read-only devnet RPC) */}
      <section aria-label="Live Protocol Pulse">
        <div className="gy-obsidian overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-white/[0.025] px-6 py-4">
            <div className="flex items-center gap-3">
              <span
                className={cn(
                  "h-2.5 w-2.5 shrink-0 rounded-full",
                  pulseError
                    ? "bg-red-400"
                    : pulse
                      ? "bg-[#14F195] shadow-[0_0_12px_rgba(20,241,149,0.7)] animate-pulse-dot"
                      : "bg-white/40 animate-pulse",
                )}
                aria-hidden="true"
              />
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-display text-[16px] font-medium tracking-[-0.015em] text-white">
                  {resolveTelemetryCluster() === "testnet" ? "Protocol pulse — live testnet" : "Protocol pulse — live devnet"}
                </span>
                <span className="font-mono text-[11.5px] uppercase tracking-[0.06em] text-white/45">
                  read-only rpc
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11.5px] font-medium",
                  pulseError
                    ? "border-red-400/30 bg-red-400/15 text-red-300"
                    : pulse
                      ? "border-emerald-400/30 bg-emerald-400/12 text-emerald-300"
                      : "border-white/15 bg-white/[0.06] text-white/70",
                )}
              >
                {pulseLoading ? "checking…" : pulseError ? "unavailable" : pulse ? "live · verified" : "checking…"}
              </span>
              <button
                type="button"
                onClick={refreshPulse}
                disabled={pulseLoading}
                aria-label="Re-check protocol pulse"
                className="inline-flex h-[34px] items-center gap-1.5 rounded-full border border-white/16 bg-white/[0.06] px-3.5 text-[12.5px] font-medium text-white/90 transition-[background-color,border-color,transform] duration-150 hover:border-white/30 hover:bg-white/[0.12] active:scale-[0.98] disabled:opacity-45"
              >
                <RefreshCw className={cn("h-3.5 w-3.5", pulseLoading && "animate-spin")} />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            </div>
          </div>

          <div className="p-6">
            {pulseError ? (
              <p className="rounded-2xl border border-red-400/30 bg-red-500/10 px-4 py-3 font-mono text-[13px] text-red-200">
                unavailable — {pulseError}
              </p>
            ) : !pulse ? (
              <div className="grid gap-4 sm:grid-cols-2" aria-label="Loading live protocol telemetry">
                <div className="h-[192px] animate-pulse rounded-[18px] bg-white/[0.05]" />
                <div className="h-[192px] animate-pulse rounded-[18px] bg-white/[0.05]" />
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid gap-4 lg:grid-cols-2">
                  {[pulse.scanner, pulse.vault].map((p) => {
                    const isScanner = p === pulse.scanner;
                    return (
                      <div
                        key={p.programId}
                        className="rounded-[18px] border border-white/[0.09] bg-[#151619] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3.5">
                          <div className="flex items-center gap-2.5">
                            <ProtocolPulseIcon className="h-4 w-4 text-white/70" />
                            <span className="font-display text-[15.5px] font-medium text-white">
                              {isScanner ? "GraveScanner" : "GraveVault"}
                            </span>
                          </div>
                          <span
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium",
                              p.executable === null
                                ? "border-white/15 bg-white/[0.06] text-white/65"
                                : p.executable
                                  ? "border-emerald-400/28 bg-emerald-400/12 text-emerald-300"
                                  : "border-red-400/30 bg-red-400/12 text-red-300",
                            )}
                          >
                            {p.executable === null
                              ? "lookup unavailable"
                              : p.executable
                                ? "deployed · executable"
                                : "not executable"}
                          </span>
                        </div>

                        <div className="mt-3.5 space-y-2.5 font-mono text-[13px]">
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-white/55">program</span>
                            <div className="flex items-center gap-1.5">
                              <CopyChip
                                text={p.programId}
                                displayText={shortAddr(p.programId, 6, 6)}
                                variant="obsidian"
                                className="h-7 px-2.5 py-0 text-[12px]"
                              />
                              <a
                                href={`https://explorer.solana.com/address/${p.programId}${explorerClusterQuery()}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`View ${isScanner ? "GraveScanner" : "GraveVault"} on Solana Explorer`}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/14 bg-white/[0.06] text-white/65 transition-colors hover:border-white/30 hover:text-white"
                              >
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            </div>
                          </div>

                          {p.config ? (
                            <>
                              <div className="flex items-center justify-between gap-3">
                                <span className="text-white/55">authority</span>
                                <span className="text-white/90">{shortAddr(p.config.authority, 5, 5)}</span>
                              </div>
                              {"inactivitySeconds" in p.config ? (
                                <>
                                  <div className="flex items-center justify-between gap-3">
                                    <span className="text-white/55">C1 window · C3 floor</span>
                                    <span className="tabular-nums text-white/90">
                                      {Number(BigInt(p.config.inactivitySeconds) / 86_400n)} d · {fmtSol(BigInt(p.config.minTvlLamports))} SOL
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between gap-3">
                                    <span className="text-white/55">paused · bump</span>
                                    <span className="tabular-nums">
                                      <span className={p.config.paused ? "text-amber-300" : "text-emerald-300"}>
                                        {String(p.config.paused)}
                                      </span>
                                      <span className="text-white/40"> · </span>
                                      <span className="text-white/90">{p.config.bump}</span>
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between gap-3">
                                    <span className="text-white/55">oracles (act · launch)</span>
                                    <span className="text-white/85">
                                      {shortAddr(p.config.activityOracle, 4, 4)} · {shortAddr(p.config.launchPriceOracle, 4, 4)}
                                    </span>
                                  </div>
                                </>
                              ) : (
                                <>
                                  <div className="flex items-center justify-between gap-3">
                                    <span className="text-white/55">split (LP / salvor / proto)</span>
                                    <span className="tabular-nums text-white/90">
                                      {p.config.lpHolderShareBps}/{p.config.salvorShareBps}/≤{p.config.protocolShareBps} bps
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between gap-3">
                                    <span className="text-white/55">slippage cap</span>
                                    <span className="tabular-nums text-white/90">{p.config.maxSlippageBps} bps</span>
                                  </div>
                                  <div className="flex items-center justify-between gap-3">
                                    <span className="text-white/55">emergency paused · bump</span>
                                    <span className="tabular-nums">
                                      <span className={p.config.emergencyPaused ? "text-amber-300" : "text-emerald-300"}>
                                        {String(p.config.emergencyPaused)}
                                      </span>
                                      <span className="text-white/40"> · </span>
                                      <span className="text-white/90">{p.config.bump}</span>
                                    </span>
                                  </div>
                                </>
                              )}
                            </>
                          ) : (
                            <div className="rounded-xl border border-amber-400/28 bg-amber-400/10 px-3 py-2 text-[12px] text-amber-200">
                              config unavailable — {p.configError}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <p className="text-[12.5px] leading-relaxed text-white/55">
                  Decoded from the deployed ProtocolConfig PDAs via{" "}
                  <span className="font-mono text-white/80">{pulse.rpcHost}</span> at{" "}
                  <span className="font-mono text-white/80">{fmtUtcClock(new Date(pulse.fetchedAtUnixMs))} UTC</span> —
                  Anchor-discriminator checked, layout-pinned by unit tests, cross-verified against the protocol SDK.
                  Unavailable rows are shown as such, never defaulted.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Split + receipt — 3 unified split cards (zero 6-box redundancy) */}
      <section className="grid gap-5 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2.5">
                <SplitLedgerIcon className="h-[18px] w-[18px] text-[#1F5138]" />
                Salvage split
              </span>
              <span className="font-mono text-[11.5px] font-normal uppercase tracking-[0.06em] text-[#66666D]">
                Bytecode bounded
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <SplitBar showBps />
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2.5">
                <MerkleProofIcon className="h-[18px] w-[18px] text-[#1F5138]" />
                Latest receipt
              </span>
              <ToneBadge tone="muted">simulated</ToneBadge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {settledPool ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[15px] font-semibold text-[#121214]">
                    {settledPool.baseSymbol} / {settledPool.quoteSymbol}
                  </span>
                  <ToneBadge tone="brand">SalvageCompleted</ToneBadge>
                </div>
                <div className="space-y-2.5 rounded-2xl bg-[#F6F6F4] p-4 font-mono text-[13px] dark:border dark:border-white/[0.06] dark:bg-[#1C1D21]">
                  <div className="flex justify-between gap-2">
                    <span className="text-[#66666D]">gross proceeds</span>
                    <span className="font-semibold tabular-nums text-[#121214]">
                      {fmtSol(receiptDemo)} SOL
                    </span>
                  </div>
                  <div className="flex justify-between gap-2 border-t border-black/[0.07] pt-2.5">
                    <span className="text-[#1F5138]">lp_holder_pool_vault</span>
                    <span className="font-semibold tabular-nums text-[#1F5138]">{fmtSol(lpCut)} SOL</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#525258]">salvor</span>
                    <span className="tabular-nums text-[#3A3A40]">{fmtSol(lpCut)} SOL</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#525258]">protocol treasury</span>
                    <span className="tabular-nums text-[#3A3A40]">
                      {fmtSol(receiptDemo - 2n * lpCut)} SOL
                    </span>
                  </div>
                </div>
                {onNavigate && (
                  <Button
                    variant="outline"
                    onClick={() => onNavigate("claims")}
                    className="w-full justify-between"
                  >
                    Open LP Claims
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                )}
              </div>
            ) : (
              <p className="text-[14px] text-muted-foreground">No settlement recorded yet.</p>
            )}
          </CardContent>
        </Card>
      </section>

      {/* Fleet activity — honestly badged as simulated fixture feed */}
      <section>
        <Card>
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2.5">
                <VaultChamberIcon className="h-[18px] w-[18px] text-[#3A3A40]" />
                Fleet activity
              </span>
              <ToneBadge tone="muted">simulated feed</ToneBadge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="scroll-slim max-h-80 space-y-2 overflow-y-auto pr-1" aria-live="polite">
              {events.map((e) => (
                <div
                  key={e.id}
                  className="animate-row-in flex items-start gap-3 rounded-2xl bg-[#F6F6F4] px-4 py-3 transition-colors hover:bg-[#EFEFEC] dark:border dark:border-white/[0.05] dark:bg-[#1C1D21] dark:hover:bg-[#23242A]"
                >
                  <span className="mt-0.5 shrink-0 font-mono text-[12px] tabular-nums text-[#66666D]">
                    {e.ts}
                  </span>
                  <span
                    className={cn(
                      "shrink-0 rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wider",
                      KIND_STYLE[e.kind],
                    )}
                  >
                    {e.bot}
                  </span>
                  <span
                    className={cn(
                      "flex-1 text-[13.5px] leading-snug",
                      e.level === "warn" ? "text-[#7A5210]" : "text-[#3A3A40]",
                    )}
                  >
                    {e.text}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </section>

      {/* Program IDs — synchronized truthfully with live pulse read */}
      <section className="gy-card-sm flex flex-wrap items-center justify-between gap-4 p-5 sm:px-6">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-display text-[15px] font-semibold text-[#121214]">
                {(() => {
                  const c = resolveTelemetryCluster();
                  const ids = resolveClusterProgramIds(c);
                  const label = c === "testnet" ? "Solana Testnet (Scope A)" : "Solana Devnet (NS-3)";
                  return bothProgramsLive
                    ? `Programs — live on ${label}`
                    : ids.deployedAt
                      ? `Programs — ${c} since ${ids.deployedAt}`
                      : `Programs — ${label}`;
                })()}
              </p>
              {bothProgramsLive && <ToneBadge tone="ok" dot>executable</ToneBadge>}
            </div>
            <p className="mt-0.5 text-[13px] text-[#525258]">
              Canonical {resolveTelemetryCluster() === "testnet" ? "Testnet Scope A" : "NS-3"} program addresses · click any chip to copy
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 font-mono text-[12px]">
          <div className="flex items-center gap-2">
            <span className="text-[#66666D]">Scanner</span>
            <CopyChip
              text={resolveClusterProgramIds().graveScanner}
              displayText={shortAddr(resolveClusterProgramIds().graveScanner, 6, 4)}
            />
            <a
              href={`https://explorer.solana.com/address/${resolveClusterProgramIds().graveScanner}${explorerClusterQuery()}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="View GraveScanner on Solana Explorer"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-black/[0.1] bg-[#F6F6F4] text-[#525258] transition-colors hover:border-black/25 hover:text-[#121214]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[#66666D]">Vault</span>
            <CopyChip
              text={resolveClusterProgramIds().graveVault}
              displayText={shortAddr(resolveClusterProgramIds().graveVault, 6, 4)}
            />
            <a
              href={`https://explorer.solana.com/address/${resolveClusterProgramIds().graveVault}${explorerClusterQuery()}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="View GraveVault on Solana Explorer"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-black/[0.1] bg-[#F6F6F4] text-[#525258] transition-colors hover:border-black/25 hover:text-[#121214]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
