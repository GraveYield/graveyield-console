"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Activity, Fingerprint, RefreshCw, Scale, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { KpiCard, SplitBar, ToneBadge, MiniStat } from "./widgets";
import { CONFIG, PROGRAM_IDS } from "@/lib/gy/data";
import { fetchProtocolPulse, type ProtocolPulse } from "@/lib/gy/protocolLive";
import type { BotEvent, Pool } from "@/lib/gy/types";
import { fmtSol, fmtUtcClock, shortAddr } from "@/lib/gy/format";
import { cn } from "@/lib/utils";

const KIND_STYLE: Record<BotEvent["kind"], string> = {
  discovery: "text-[#404040]",
  evaluation: "text-[#404040]",
  attestation: "text-[#1F5138]",
  lifecycle: "text-[#1F5138]",
  economics: "text-[#404040]",
  settlement: "text-[#1F5138]",
  guard: "text-[#7A5210]",
  alert: "text-[#7A5210]",
};

export function Overview({ pools, events }: { pools: Pool[]; events: BotEvent[] }) {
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
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#868686]">
            01 · Protocol Pulse
          </p>
          <h1 className="font-display mt-1.5 text-2xl font-normal tracking-[-0.025em] text-[#191919] sm:text-[28px]">
            Salvage Console. <span className="text-[#868686]">Solana Devnet (NS-3).</span>
          </h1>
          <p className="mt-1.5 max-w-2xl text-[13.5px] text-[#575757]">
            Read-only telemetry and deterministic claim preparation for Raydium AMM V4 WSOL-paired derelict pools. Real candidate pools are in the Graveyard view.
          </p>
        </div>
        <ToneBadge tone="muted">SIMULATED FIXTURE KPIS</ToneBadge>
      </header>

      {/* Unified 4-cell Swiss-grid hairline KPI bar */}
      <section aria-label="Protocol KPIs">
        <div className="grid grid-cols-2 overflow-hidden rounded-[10px] border border-black/[0.09] bg-white lg:grid-cols-4">
          <KpiCard
            label="Pools tracked"
            value={tracked.length}
            sub={`${waiting.length} waiting epochs · ${settled.length} settled`}
            className="rounded-none border-0 border-b border-r border-black/[0.09] lg:border-b-0"
          />
          <KpiCard
            label="Salvageable now"
            value={certified.length + ready.length}
            sub={`${certified.length} cert live · ${ready.length} ready`}
            className="rounded-none border-0 border-b border-black/[0.09] lg:border-b-0 lg:border-r"
          />
          <KpiCard
            label="Watch-set TVL"
            value={`${fmtSol(trackedTvl, 2)} SOL`}
            sub="quote reserves across tracked pools"
            className="rounded-none border-0 border-r border-black/[0.09]"
          />
          <KpiCard
            label="Settled"
            value={settled.length}
            sub={settledPool ? `${settledPool.baseSymbol} · claims open` : "none yet"}
            className="rounded-none border-0"
          />
        </div>
      </section>

      {/* Protocol pulse — LIVE read-only devnet state (P3-A Task 3.3). */}
      <section>
        <Card className="glass-panel border-black/[0.09]">
          <CardHeader className="pb-2">
            <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
              <span className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#404040]" />
                Protocol pulse — live (read-only devnet)
              </span>
              <span className="flex items-center gap-2">
                <ToneBadge tone={pulseError ? "bad" : pulse ? "ok" : "muted"} dot={!pulseLoading}>
                  {pulseLoading ? "checking…" : pulseError ? "unavailable" : pulse ? "live" : "checking…"}
                </ToneBadge>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 border-black/10 px-2 text-[11px] text-[#4A4A4A] hover:bg-[#F5F5F5]"
                  onClick={refreshPulse}
                  disabled={pulseLoading}
                  aria-label="Re-check protocol pulse"
                >
                  <RefreshCw className={cn("h-3 w-3", pulseLoading && "animate-spin")} />
                </Button>
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {pulseError ? (
              <p className="rounded-lg border border-[#8C2323]/25 bg-[#FBF2F2] px-3 py-2 font-mono text-xs text-[#8C2323]">
                unavailable — {pulseError}
              </p>
            ) : !pulse ? (
              <p className="text-xs text-[#7A7A7A]">reading deployed programs…</p>
            ) : (
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  {[pulse.scanner, pulse.vault].map((p) => (
                    <div
                      key={p.programId}
                      className="space-y-1.5 rounded-lg border border-black/[0.09] bg-[#F7F7F7] p-3 font-mono text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[#7A7A7A]">{p === pulse.scanner ? "GraveScanner" : "GraveVault"}</span>
                        <ToneBadge tone={p.executable === null ? "muted" : p.executable ? "ok" : "bad"}>
                          {p.executable === null ? "lookup unavailable" : p.executable ? "deployed · executable" : "not executable"}
                        </ToneBadge>
                      </div>
                      <div className="text-[#7A7A7A]">
                        program <span className="text-[#4A4A4A]">{shortAddr(p.programId, 6, 6)}</span>
                      </div>
                      {p.config ? (
                        <>
                          <div className="text-[#7A7A7A]">
                            authority <span className="text-[#4A4A4A]">{shortAddr(p.config.authority, 4, 4)}</span>
                          </div>
                          {"inactivitySeconds" in p.config ? (
                            <>
                              <div className="text-[#7A7A7A]">
                                C1 window <span className="text-[#4A4A4A]">{Number(BigInt(p.config.inactivitySeconds) / 86_400n)} d</span>
                                {" · "}C3 floor <span className="text-[#4A4A4A]">{fmtSol(BigInt(p.config.minTvlLamports))} SOL</span>
                              </div>
                              <div className="text-[#7A7A7A]">
                                paused <span className={p.config.paused ? "text-[#7A5210]" : "text-[#1F5138]"}>{String(p.config.paused)}</span>
                                {" · "}bump <span className="text-[#4A4A4A]">{p.config.bump}</span>
                              </div>
                              <div className="text-[#7A7A7A]">
                                activity oracle <span className="text-[#4A4A4A]">{shortAddr(p.config.activityOracle, 4, 4)}</span>
                                {" · "}launch-price oracle <span className="text-[#4A4A4A]">{shortAddr(p.config.launchPriceOracle, 4, 4)}</span>
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="text-[#7A7A7A]">
                                split <span className="text-[#4A4A4A]">{p.config.lpHolderShareBps}/{p.config.salvorShareBps}/≤{p.config.protocolShareBps} bps</span>
                                {" · "}slippage cap <span className="text-[#4A4A4A]">{p.config.maxSlippageBps} bps</span>
                              </div>
                              <div className="text-[#7A7A7A]">
                                emergency paused <span className={p.config.emergencyPaused ? "text-[#7A5210]" : "text-[#1F5138]"}>{String(p.config.emergencyPaused)}</span>
                                {" · "}bump <span className="text-[#4A4A4A]">{p.config.bump}</span>
                              </div>
                            </>
                          )}
                        </>
                      ) : (
                        <div className="text-[#7A5210]/85">config unavailable — {p.configError}</div>
                      )}
                    </div>
                  ))}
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
      <section className="grid gap-4 lg:grid-cols-5">
        <Card className="glass-panel border-black/[0.09] lg:col-span-3">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Scale className="h-4 w-4 text-[#1F5138]" />
              Salvage split
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <SplitBar />
            <div className="grid grid-cols-3 gap-2">
              <MiniStat label="LP holders" value={`${CONFIG.sharesBps.lpHolders} bps`} />
              <MiniStat label="Salvor" value={`${CONFIG.sharesBps.salvor} bps`} />
              <MiniStat label="Protocol" value={`≤ ${CONFIG.protocolShareCeilingBps} bps`} />
            </div>
          </CardContent>
        </Card>

        <Card className="glass-panel border-black/[0.09] lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between gap-2 text-base">
              <span className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#1F5138]" />
                Latest receipt
              </span>
              <ToneBadge tone="muted">simulated</ToneBadge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {settledPool ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-semibold text-foreground">
                    {settledPool.baseSymbol} / {settledPool.quoteSymbol}
                  </span>
                  <ToneBadge tone="brand" dot>
                    SalvageCompleted
                  </ToneBadge>
                </div>
                <div className="space-y-1.5 rounded-lg border border-black/[0.09] bg-[#F7F7F7] p-3 font-mono text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#7A7A7A]">gross proceeds</span>
                    <span className="tabular-nums text-[#191919]">
                      {fmtSol(receiptDemo)} SOL
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#1F5138]/85">lp_holder_pool_vault</span>
                    <span className="tabular-nums text-[#1F5138]">{fmtSol(lpCut)} SOL</span>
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
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No settlement recorded yet.</p>
            )}
          </CardContent>
        </Card>
      </section>

      {/* Fleet activity */}
      <section>
        <Card className="glass-panel border-black/[0.09]">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between gap-2 text-base">
              <span className="flex items-center gap-2">
                <Fingerprint className="h-4 w-4 text-[#1F5138]" />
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
                  className="animate-row-in flex items-start gap-2.5 rounded-lg border border-black/[0.08] bg-[#FAFAFA] px-3 py-2"
                >
                  <span className="mt-0.5 font-mono text-[10px] tabular-nums text-[#7A7A7A]">
                    {e.ts}
                  </span>
                  <span
                    className={cn(
                      "mt-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider",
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
      <section className="glass-panel flex flex-wrap items-center justify-between gap-4 rounded-xl p-4 sm:p-5">
        <p className="text-sm font-semibold text-foreground">
          {PROGRAM_IDS.deployedAt
            ? `Programs — devnet since ${PROGRAM_IDS.deployedAt}`
            : "Programs — NS-3 devnet deployment pending"}
        </p>
        <div className="flex flex-col gap-1.5 font-mono text-[11px]">
          <span className="text-[#7A7A7A]">
            Scanner{" "}
            <span className="text-[#1F5138]">{PROGRAM_IDS.graveScanner.slice(0, 12)}…</span>
          </span>
          <span className="text-[#7A7A7A]">
            Vault <span className="text-[#404040]">{PROGRAM_IDS.graveVault.slice(0, 12)}…</span>
          </span>
        </div>
      </section>
    </div>
  );
}
