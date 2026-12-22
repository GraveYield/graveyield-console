"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ArrowRight,
  ExternalLink,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { CopyChip, KpiCard, MerkleProofIcon, MiniStat, ProtocolPulseIcon, SkeletonBlock, SplitBar, SplitLedgerIcon, ToneBadge, VaultChamberIcon } from "./widgets";
import type { ViewId } from "./shell";
import { CONFIG, PROGRAM_IDS } from "@/lib/gy/data";
import { fetchProtocolPulse, type ProtocolPulse } from "@/lib/gy/protocolLive";
import type { BotEvent, Pool } from "@/lib/gy/types";
import { fmtSol, fmtUtcClock, shortAddr } from "@/lib/gy/format";
import { cn } from "@/lib/utils";

const KIND_STYLE: Record<BotEvent["kind"], string> = {
  discovery: "border-black/[0.08] bg-[#F5F5F5] text-[#404040]",
  evaluation: "border-black/[0.08] bg-[#F5F5F5] text-[#404040]",
  attestation: "border-[#1F5138]/22 bg-[#F1F6F3] text-[#1F5138]",
  lifecycle: "border-[#1F5138]/22 bg-[#F1F6F3] text-[#1F5138]",
  economics: "border-black/[0.08] bg-[#F5F5F5] text-[#404040]",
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

  return (
    <div className="animate-fade-up space-y-6">
      {/* Institutional two-tone view header */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-black/[0.09] pb-5">
        <div className="min-w-0">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[#868686]">
            01 · Protocol Pulse
          </p>
          <h1 className="font-display mt-1.5 text-[26px] font-normal leading-[1.14] tracking-[-0.03em] text-[#191919] sm:text-[30px]">
            Salvage Console. <span className="text-[#868686]">Solana Devnet (NS-3).</span>
          </h1>
          <p className="mt-2 max-w-2xl text-[13.5px] leading-relaxed text-[#575757]">
            Live protocol telemetry and deterministic LP claim preparation for any derelict Solana liquidity pools.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ToneBadge tone="muted">SIMULATED FIXTURE KPIS</ToneBadge>
          {onNavigate && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => onNavigate("graveyard")}
              className="gap-1.5"
            >
              Explore Graveyard
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </header>

      {/* Unified 4-cell Swiss-grid KPI bar */}
      <section aria-label="Protocol KPIs">
        <div className="grid grid-cols-2 overflow-hidden rounded-2xl bg-white shadow-[0_2px_6px_rgba(25,25,25,0.09),0_12px_32px_-4px_rgba(25,25,25,0.16)] lg:grid-cols-4">
          <KpiCard
            label="Pools tracked"
            value={tracked.length}
            sub={`${waiting.length} waiting epochs · ${settled.length} settled`}
            className="rounded-none shadow-none border-0 border-b border-r border-black/[0.07] hover:bg-[#FAFAFA] lg:border-b-0"
          />
          <KpiCard
            label="Salvageable now"
            value={certified.length + ready.length}
            sub={`${certified.length} cert live · ${ready.length} ready`}
            className="rounded-none shadow-none border-0 border-b border-black/[0.07] hover:bg-[#FAFAFA] lg:border-b-0 lg:border-r"
          />
          <KpiCard
            label="Watch-set TVL"
            value={`${fmtSol(trackedTvl, 2)} SOL`}
            sub="quote reserves across tracked pools"
            className="rounded-none shadow-none border-0 border-r border-black/[0.07] hover:bg-[#FAFAFA]"
          />
          <KpiCard
            label="Settled"
            value={settled.length}
            sub={settledPool ? `${settledPool.baseSymbol} · claims open` : "none yet"}
            className="rounded-none shadow-none border-0 hover:bg-[#FAFAFA]"
          />
        </div>
      </section>

      {/* Protocol pulse — LIVE read-only devnet state (P3-A Task 3.3). */}
      <section>
        <Card>
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <ProtocolPulseIcon className="h-4 w-4 text-[#404040]" />
                Protocol pulse — live (read-only devnet)
              </span>
              <span className="flex items-center gap-2">
                <ToneBadge tone={pulseError ? "bad" : pulse ? "ok" : "muted"} dot={!pulseLoading}>
                  {pulseLoading ? "checking…" : pulseError ? "unavailable" : pulse ? "live" : "checking…"}
                </ToneBadge>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 border-black/10 px-2.5 text-[11px] text-[#4A4A4A] hover:bg-[#F5F5F5]"
                  onClick={refreshPulse}
                  disabled={pulseLoading}
                  aria-label="Re-check protocol pulse"
                >
                  <RefreshCw className={cn("h-3 w-3", pulseLoading && "animate-spin")} />
                  <span className="hidden sm:inline">Refresh</span>
                </Button>
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {pulseError ? (
              <p className="rounded-xl border border-[#8C2323]/25 bg-[#FBF2F2] px-3.5 py-2.5 font-mono text-xs text-[#8C2323]">
                unavailable — {pulseError}
              </p>
            ) : !pulse ? (
              <div className="grid gap-3 sm:grid-cols-2" aria-label="Loading live protocol telemetry">
                <SkeletonBlock className="h-[148px] w-full" />
                <SkeletonBlock className="h-[148px] w-full" />
              </div>
            ) : (
              <div className="space-y-3.5">
                <div className="grid gap-3.5 sm:grid-cols-2">
                  {[pulse.scanner, pulse.vault].map((p) => {
                    const isScanner = p === pulse.scanner;
                    return (
                      <div
                        key={p.programId}
                        className="space-y-2.5 rounded-xl border border-black/[0.08] bg-[#F7F7F7] p-4 font-mono text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.07] pb-2.5">
                          <span className="font-sans text-[13px] font-semibold text-[#191919]">
                            {isScanner ? "GraveScanner" : "GraveVault"}
                          </span>
                          <ToneBadge tone={p.executable === null ? "muted" : p.executable ? "ok" : "bad"}>
                            {p.executable === null ? "lookup unavailable" : p.executable ? "deployed · executable" : "not executable"}
                          </ToneBadge>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#7A7A7A]">program</span>
                          <CopyChip
                            text={p.programId}
                            displayText={shortAddr(p.programId, 6, 6)}
                            className="h-6 px-2 py-0 text-[11px]"
                          />
                        </div>
                        {p.config ? (
                          <div className="space-y-1.5 pt-0.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[#7A7A7A]">authority</span>
                              <span className="text-[#4A4A4A]">{shortAddr(p.config.authority, 4, 4)}</span>
                            </div>
                            {"inactivitySeconds" in p.config ? (
                              <>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[#7A7A7A]">C1 window · C3 floor</span>
                                  <span className="tabular-nums text-[#4A4A4A]">
                                    {Number(BigInt(p.config.inactivitySeconds) / 86_400n)} d · {fmtSol(BigInt(p.config.minTvlLamports))} SOL
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[#7A7A7A]">paused · bump</span>
                                  <span className="tabular-nums">
                                    <span className={p.config.paused ? "text-[#7A5210]" : "text-[#1F5138]"}>
                                      {String(p.config.paused)}
                                    </span>
                                    <span className="text-[#7A7A7A]"> · </span>
                                    <span className="text-[#4A4A4A]">{p.config.bump}</span>
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[#7A7A7A]">oracles (act · launch)</span>
                                  <span className="text-[#4A4A4A]">
                                    {shortAddr(p.config.activityOracle, 4, 4)} · {shortAddr(p.config.launchPriceOracle, 4, 4)}
                                  </span>
                                </div>
                              </>
                            ) : (
                              <>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[#7A7A7A]">split (LP / salvor / proto)</span>
                                  <span className="tabular-nums text-[#4A4A4A]">
                                    {p.config.lpHolderShareBps}/{p.config.salvorShareBps}/≤{p.config.protocolShareBps} bps
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[#7A7A7A]">slippage cap</span>
                                  <span className="tabular-nums text-[#4A4A4A]">{p.config.maxSlippageBps} bps</span>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[#7A7A7A]">emergency paused · bump</span>
                                  <span className="tabular-nums">
                                    <span className={p.config.emergencyPaused ? "text-[#7A5210]" : "text-[#1F5138]"}>
                                      {String(p.config.emergencyPaused)}
                                    </span>
                                    <span className="text-[#7A7A7A]"> · </span>
                                    <span className="text-[#4A4A4A]">{p.config.bump}</span>
                                  </span>
                                </div>
                              </>
                            )}
                          </div>
                        ) : (
                          <div className="rounded-lg border border-[#7A5210]/22 bg-[#FAF6EE] px-2.5 py-1.5 text-[#7A5210]">
                            config unavailable — {p.configError}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                <p className="text-[11px] leading-relaxed text-[#7A7A7A]">
                  Decoded from the deployed ProtocolConfig PDAs via {pulse.rpcHost} at{" "}
                  {fmtUtcClock(new Date(pulse.fetchedAtUnixMs))} UTC — Anchor-discriminator checked,
                  layout-pinned by unit tests, cross-verified against the protocol SDK. Unavailable
                  rows are shown as such, never defaulted.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </section>

      {/* Split + receipt */}
      <section className="grid gap-5 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <SplitLedgerIcon className="h-4 w-4 text-[#1F5138]" />
              Salvage split
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <SplitBar />
            <div className="grid grid-cols-3 gap-2.5">
              <MiniStat label="LP holders" value={`${CONFIG.sharesBps.lpHolders} bps`} />
              <MiniStat label="Salvor" value={`${CONFIG.sharesBps.salvor} bps`} />
              <MiniStat label="Protocol" value={`≤ ${CONFIG.protocolShareCeilingBps} bps`} />
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <MerkleProofIcon className="h-4 w-4 text-[#1F5138]" />
                Latest receipt
              </span>
              <ToneBadge tone="muted">simulated</ToneBadge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {settledPool ? (
              <div className="space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-semibold text-[#191919]">
                    {settledPool.baseSymbol} / {settledPool.quoteSymbol}
                  </span>
                  <ToneBadge tone="brand" dot>
                    SalvageCompleted
                  </ToneBadge>
                </div>
                <div className="space-y-2 rounded-xl border border-black/[0.08] bg-[#F7F7F7] p-3.5 font-mono text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#7A7A7A]">gross proceeds</span>
                    <span className="font-medium tabular-nums text-[#191919]">
                      {fmtSol(receiptDemo)} SOL
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-black/[0.07] pt-2">
                    <span className="text-[#1F5138]">lp_holder_pool_vault</span>
                    <span className="font-medium tabular-nums text-[#1F5138]">{fmtSol(lpCut)} SOL</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#575757]">salvor</span>
                    <span className="tabular-nums text-[#404040]">{fmtSol(lpCut)} SOL</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#575757]">protocol treasury</span>
                    <span className="tabular-nums text-[#404040]">
                      {fmtSol(receiptDemo - 2n * lpCut)} SOL
                    </span>
                  </div>
                </div>
                {onNavigate && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onNavigate("claims")}
                    className="w-full justify-between"
                  >
                    Open LP Claims
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No settlement recorded yet.</p>
            )}
          </CardContent>
        </Card>
      </section>

      {/* Fleet activity */}
      <section>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <VaultChamberIcon className="h-4 w-4 text-[#1F5138]" />
                Fleet activity
              </span>
              <ToneBadge tone="ok" dot>
                streaming
              </ToneBadge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="scroll-slim max-h-72 space-y-1.5 overflow-y-auto pr-1" aria-live="polite">
              {events.map((e) => (
                <div
                  key={e.id}
                  className="animate-row-in flex items-start gap-2.5 rounded-xl border border-black/[0.07] bg-[#FAFAFA] px-3.5 py-2.5 transition-colors hover:bg-[#F5F5F5]"
                >
                  <span className="mt-0.5 shrink-0 font-mono text-[11px] tabular-nums text-[#7A7A7A]">
                    {e.ts}
                  </span>
                  <span
                    className={cn(
                      "shrink-0 rounded-md border px-1.5 py-0.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider",
                      KIND_STYLE[e.kind],
                    )}
                  >
                    {e.bot}
                  </span>
                  <span
                    className={cn(
                      "flex-1 text-[12.5px] leading-snug",
                      e.level === "warn" ? "text-[#7A5210]" : "text-[#4A4A4A]",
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

      {/* Program IDs */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white p-5 shadow-[0_2px_6px_rgba(25,25,25,0.09),0_12px_32px_-4px_rgba(25,25,25,0.16)]">
        <div>
          <p className="text-sm font-semibold text-[#191919]">
            {PROGRAM_IDS.deployedAt
              ? `Programs — devnet since ${PROGRAM_IDS.deployedAt}`
              : "Programs — NS-3 devnet deployment pending"}
          </p>
          <p className="mt-0.5 text-xs text-[#7A7A7A]">
            Deterministic NS-3 program addresses · click any chip to copy
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 font-mono text-[11px]">
          <div className="flex items-center gap-1.5">
            <span className="text-[#7A7A7A]">Scanner</span>
            <CopyChip
              text={PROGRAM_IDS.graveScanner}
              displayText={shortAddr(PROGRAM_IDS.graveScanner, 6, 4)}
            />
            <a
              href={`https://explorer.solana.com/address/${PROGRAM_IDS.graveScanner}?cluster=devnet`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="View GraveScanner on Solana Explorer"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-black/[0.09] bg-[#F5F5F5] text-[#6E6E6E] transition-colors hover:border-black/25 hover:text-[#191919]"
            >
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[#7A7A7A]">Vault</span>
            <CopyChip
              text={PROGRAM_IDS.graveVault}
              displayText={shortAddr(PROGRAM_IDS.graveVault, 6, 4)}
            />
            <a
              href={`https://explorer.solana.com/address/${PROGRAM_IDS.graveVault}?cluster=devnet`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="View GraveVault on Solana Explorer"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-black/[0.09] bg-[#F5F5F5] text-[#6E6E6E] transition-colors hover:border-black/25 hover:text-[#191919]"
            >
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
