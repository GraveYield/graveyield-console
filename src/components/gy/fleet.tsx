"use client";

import { useEffect, useRef, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Layers, Lock, RefreshCw, Rocket, ShieldAlert, Wallet, X } from "lucide-react";
import {
  FailClosedPanel,
  FaultBeaconIcon,
  MiniStat,
  SalvorRadarIcon,
  SectionHead,
  ToneBadge,
  ViewfinderReticleIcon,
} from "./widgets";
import { FLEET_IDENTITY, type FleetAlert, type FleetTrailEvent } from "@/lib/gy/fleetContract";
import {
  buildFleetDeployPreview,
  FLEET_DEPLOY_ESTIMATED_GAS_LAMPORTS,
  formatLamportsAsSol,
  SINGLE_BOT_ESTIMATED_GAS_LAMPORTS,
  type FleetDeployGateState,
  type FleetDeployPreview,
} from "@/lib/gy/fleetDeploy";
import type { FleetTransportPayload } from "@/lib/gy/fleetTransport";
import { fmtDuration, fmtUtcClock } from "@/lib/gy/format";
import { cn } from "@/lib/utils";

/* Severity → tone. The mapping is transparent styling, not re-evaluation:
   the trail's own severity field is shown verbatim next to it. */
const SEVERITY_TONE = {
  critical: "bad",
  warn: "warn",
  info: "info",
} as const;

function fmtClockMs(unixMs: number): string {
  return fmtUtcClock(new Date(unixMs));
}

const SINGLE_BOT_GAS_LABEL = formatLamportsAsSol(SINGLE_BOT_ESTIMATED_GAS_LAMPORTS);
const FLEET_DEPLOY_GAS_LABEL = formatLamportsAsSol(FLEET_DEPLOY_ESTIMATED_GAS_LAMPORTS);

export function Fleet({
  fleet,
  latestTransport,
  cachedAtUnixMs,
  latestFailure,
  loading,
  error,
  refreshing,
  onRefresh,
}: {
  /** Effective display payload — freshness re-evaluated against the wall
      clock; dataState may be "cached" when held from a prior good check. */
  fleet: FleetTransportPayload | null;
  /** Raw latest check result — diagnostics for the no-data banner. */
  latestTransport: FleetTransportPayload | null;
  /** When the display payload is held from a previous successful check
      (D5 "cached" state), the unix-ms time of that check. */
  cachedAtUnixMs: number | null;
  /** Why the latest check did not produce a trail (while cached data is on
      screen). Null when the display payload is from the latest check. */
  latestFailure: string | null;
  loading: boolean;
  error: "unreachable" | "malformed" | null;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const { connected, publicKey } = useWallet();
  const [deployGate, setDeployGate] = useState<{
    gate: FleetDeployGateState;
    reason: string;
  }>({
    gate: "off",
    reason:
      "GY_FLEET_DEPLOY_GATE is off — deployment submission remains locked until Owner authorization.",
  });
  const [selectedPreview, setSelectedPreview] = useState<FleetDeployPreview | null>(null);
  const preflightRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/gy/fleet/deploy-gate", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: unknown) => {
        if (!alive || !body || typeof body !== "object") return;
        const rec = body as Record<string, unknown>;
        if (rec.gate === "on" && typeof rec.reason === "string") {
          setDeployGate({ gate: "on", reason: rec.reason });
        } else if (typeof rec.reason === "string") {
          setDeployGate({ gate: "off", reason: rec.reason });
        }
      })
      .catch(() => {
        // Fail-closed: network errors always keep deployGate = "off".
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (selectedPreview && preflightRef.current) {
      preflightRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [selectedPreview]);

  const trails = fleet?.fleet ?? null;
  const events = trails?.events ?? [];
  const alerts = trails?.alerts ?? [];
  const newestAge = fleet?.ageMs ?? null;
  const visibleEvents = events.slice(-12);
  const isFleetSelected = selectedPreview?.mode === "fleet";

  const diagSource = fleet ?? latestTransport;
  const noTrailBadge = loading
    ? { tone: "muted" as const, label: "checking fleet state…" }
    : error === "unreachable"
      ? { tone: "bad" as const, label: "fleet transport unreachable" }
      : error === "malformed"
        ? { tone: "bad" as const, label: "transport payload rejected" }
        : diagSource === null
          ? { tone: "muted" as const, label: "checking fleet state…" }
          : diagSource.artifactState === "corrupt"
            ? { tone: "bad" as const, label: "fleet corrupt" }
            : { tone: "warn" as const, label: "fleet unavailable" };

  return (
    <div className="animate-fade-up space-y-6">
      <SectionHead
        kicker="03 · SALVOR FLEET"
        title="Salvor Fleet."
        accent="Individual & full-fleet deploy."
        subtitle={`Deploy Salvor bots one by one or launch the full ${FLEET_IDENTITY.length}-bot fleet in a single action. Operator telemetry below stays fail-closed and is never simulated.`}
      />

      {/* One-time Deploy Fleet action card */}
      <Card
        className={cn(
          isFleetSelected && "border-[#191919] ring-1 ring-[#191919]",
        )}
      >
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-black/[0.09] bg-[#F5F5F5]">
                <Layers className="h-5 w-5 text-[#191919]" />
              </span>
              <div className="min-w-0">
                <CardTitle>One-Time Deploy Fleet (All {FLEET_IDENTITY.length} Bots)</CardTitle>
                <p className="font-mono text-[11px] text-[#525258]">
                  est. gas ~{FLEET_DEPLOY_GAS_LABEL} ({FLEET_IDENTITY.length}x single-bot deploy) · SOL-only
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <ToneBadge tone={deployGate.gate === "on" ? "ok" : "warn"} dot>
                {deployGate.gate === "on" ? "deploy gate on" : "deploy locked (fail-closed)"}
              </ToneBadge>
              <Button
                size="sm"
                onClick={() => setSelectedPreview(buildFleetDeployPreview("fleet"))}
                aria-label="Review one-time Deploy Fleet pre-flight"
                aria-pressed={isFleetSelected}
              >
                <Rocket className="h-3.5 w-3.5" />
                {isFleetSelected ? "Reviewing Fleet…" : "Deploy Fleet"}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-[12px] leading-relaxed text-[#6E6E6E]">
            Launch all {FLEET_IDENTITY.length} Salvor bots together in one fleet action, or deploy individual bots one by one below.
            A full-fleet deploy incurs a higher combined Solana network gas fee (~{FLEET_DEPLOY_GAS_LABEL}) than deploying a single Salvor (~{SINGLE_BOT_GAS_LABEL}).
          </p>
        </CardContent>
      </Card>

      {/* Pre-flight deploy drawer (opened by any per-bot Deploy or Deploy Fleet button) */}
      {selectedPreview && (
        <div ref={preflightRef} className="scroll-mt-24">
          <DeployPreflightPanel
            preview={selectedPreview}
            gate={deployGate.gate}
            gateReason={deployGate.reason}
            connected={connected}
            walletAddress={publicKey?.toBase58() ?? null}
            onClose={() => setSelectedPreview(null)}
          />
        </div>
      )}

      {/* Individual 5-bot grid — balanced 2-column layout with full-width Monitor/Risk observer */}
      <div>
        <p className="mb-3 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[#525258]">
          Salvor Bot Roster ({FLEET_IDENTITY.length} bots) — deploy one by one · ~{SINGLE_BOT_GAS_LABEL} est. gas each
        </p>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {FLEET_IDENTITY.map((bot, idx) => {
            const botEvents = events.filter((e) => e.botId === bot.id);
            const lastTs = botEvents.length > 0 ? botEvents[botEvents.length - 1].tsMs : null;
            const isSelected =
              selectedPreview?.mode === "single" && selectedPreview.bots[0]?.id === bot.id;
            const isSpanFull =
              idx === FLEET_IDENTITY.length - 1 && FLEET_IDENTITY.length % 2 === 1;

            return (
              <Card
                key={bot.id}
                className={cn(
                  "flex w-full flex-col",
                  isSpanFull && "md:col-span-2",
                  isSelected && "border-[#191919] ring-1 ring-[#191919]",
                )}
              >
                <CardHeader>
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-black/[0.09] bg-[#F5F5F5]">
                        <SalvorRadarIcon className="h-5 w-5 text-[#191919]" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <CardTitle className="truncate">{bot.name}</CardTitle>
                        <p className="truncate font-mono text-[11px] text-[#525258]">
                          {bot.pkg}
                        </p>
                      </div>
                    </div>
                    <ToneBadge tone="muted" className="shrink-0">
                      ~{SINGLE_BOT_GAS_LABEL}
                    </ToneBadge>
                  </div>
                </CardHeader>
                <CardContent className="flex flex-1 flex-col justify-between space-y-3.5">
                  <div className="space-y-3">
                    <p className="font-mono text-[11px] uppercase tracking-wider text-[#525258]">
                      {bot.role}
                    </p>
                    <div className="grid grid-cols-2 gap-2.5">
                      <MiniStat
                        label="Trail events"
                        value={trails ? botEvents.length.toLocaleString() : "None"}
                      />
                      <MiniStat
                        label="Last trail event"
                        value={
                          trails
                            ? lastTs !== null
                              ? `${fmtClockMs(lastTs)} UTC`
                              : "None"
                            : "None"
                        }
                      />
                    </div>
                    <p className="text-[12px] leading-relaxed text-[#6E6E6E]">
                      {bot.description}
                    </p>
                  </div>
                  <div className="space-y-2.5 border-t border-black/[0.07] pt-3">
                    <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-[#525258]">
                      <span>1 transaction</span>
                      <span>est. gas ~{SINGLE_BOT_GAS_LABEL}</span>
                    </div>
                    <Button
                      variant={isSelected ? "default" : "outline"}
                      size="sm"
                      className="w-full"
                      onClick={() => setSelectedPreview(buildFleetDeployPreview("single", bot.id))}
                      aria-label={`Deploy ${bot.name}`}
                      aria-pressed={isSelected}
                    >
                      <Rocket className="h-3.5 w-3.5" />
                      {isSelected ? `Reviewing ${bot.name}…` : `Deploy ${bot.name}`}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-[#8A8A8A]">
          Telemetry attribution: operator trails are ingested from the configured fleet state directory
          (Monitor plus any enabled executor trails). Scout writes its discovery reports to a separate
          upstream sink, so an empty Scout count reflects that honestly rather than guessing.
        </p>
      </div>

      {/* Fail-closed operator trail ingestion — never fabricated when FLEET_STATE_DIR is absent */}
      {!fleet || !trails ? (
        <FailClosedPanel
          icon={SalvorRadarIcon}
          badgeTone={noTrailBadge.tone}
          badgeLabel={noTrailBadge.label}
          title={
            loading
              ? "Checking operator fleet trails…"
              : "No fleet trail is currently served"
          }
          description="Fleet telemetry is withheld fail-closed — the console never substitutes simulated bots for real operator trails."
          refreshing={refreshing}
          loading={loading}
          onRefresh={onRefresh}
          refreshAriaLabel="Manually refresh fleet state"
          diagnostics={
            <>
              <p>
                <span className="text-[#66666D]">status: </span>
                {error === "unreachable"
                  ? "The console could not reach /api/gy/fleet."
                  : error === "malformed"
                    ? "The transport payload failed client-side re-validation (fail-closed)."
                    : (diagSource?.reason ?? latestFailure ?? "No fleet trail available.")}
              </p>
              {diagSource && (
                <p>
                  <span className="text-[#66666D]">checked: </span>
                  {fmtUtcClock(new Date(diagSource.checkedAtUnixMs))} UTC ·{" "}
                  <span className="text-[#66666D]">source: </span>
                  {diagSource.source.kind === "none"
                    ? "none configured"
                    : `${diagSource.source.kind}${diagSource.source.uri ? ` (${diagSource.source.uri})` : ""}`}
                </p>
              )}
              <p className="text-[#66666D]">
                Configure GY_FLEET_STATE_PATH to the salvor fleet&apos;s FLEET_STATE_DIR (mounted volume, self-hosted deploys). See docs/fleet-ingestion.md, then use Refresh (manual — no auto-polling).
              </p>
            </>
          }
        />
      ) : (
        <>
          <FleetBanner
            transport={fleet}
            latestTransport={latestTransport}
            cachedAtUnixMs={cachedAtUnixMs}
            latestFailure={latestFailure}
            loading={loading}
            error={error}
            refreshing={refreshing}
            onRefresh={onRefresh}
          />

          {/* Observer card — only trail-derived numbers. */}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-black/[0.09] bg-[#F5F5F5]">
                    <ViewfinderReticleIcon className="h-5 w-5 text-[#191919]" />
                  </span>
                  <div>
                    <CardTitle>Observer trail — Monitor / Risk</CardTitle>
                    <p className="font-mono text-[11px] text-[#7A7A7A]">
                      fleet-ops · monitor-events.jsonl + alerts.jsonl
                    </p>
                  </div>
                </div>
                <ToneBadge tone="brand" dot>
                  ingested state dir
                </ToneBadge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <MiniStat label="Trail events" value={events.length.toLocaleString()} />
                <MiniStat label="Alerts on file" value={alerts.length.toLocaleString()} />
                <MiniStat
                  label="Newest line"
                  value={fleet.newestTsMs !== null ? `${fmtClockMs(fleet.newestTsMs)} UTC` : "none yet"}
                />
                <MiniStat
                  label="Trail age"
                  value={newestAge !== null ? fmtDuration(newestAge) : "no events yet"}
                />
              </div>
              <p className="text-[11px] leading-relaxed text-[#7A7A7A]">
                Every number above is counted from the ingested trail lines — nothing is
                estimated, extrapolated, or carried over from a fixture. The freshness
                budget ({fmtDuration(fleet.maxAgeMs)}) is console-side; the fleet stamps
                no freshness header of its own.
              </p>
            </CardContent>
          </Card>

          {/* Alert log — the fleet-ops alert trail, verbatim. */}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center gap-2">
                <FaultBeaconIcon className="h-4 w-4 text-[#7A5210]" />
                <CardTitle>Alert trail</CardTitle>
                {alerts.length === 0 && (
                  <ToneBadge tone="muted">
                    {loading
                      ? "…"
                      : "zero alerts on file — a legal empty state (fleet-ops creates alerts.jsonl on the first alert)"}
                  </ToneBadge>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {alerts.length === 0 ? (
                <p className="text-[11.5px] leading-relaxed text-[#7A7A7A]">
                  No alert has ever been raised in the ingested trail. Shown as zero —
                  never as “all clear”, which the console cannot verify.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {alerts.slice(-6).reverse().map((a, i) => (
                    <AlertRow key={`${a.atMs}-${a.code}-${i}`} alert={a} />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Event trail — the Monitor's FleetEvent log, verbatim types. */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <SalvorRadarIcon className="h-4 w-4 text-[#404040]" />
                <CardTitle>
                  Event trail (JSONL · newest {visibleEvents.length} of {events.length.toLocaleString()})
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              {events.length === 0 ? (
                <p className="text-[11.5px] leading-relaxed text-[#7A7A7A]">
                  The monitor trail is contract-clean but has zero lines — fleet-ops
                  created it at process start and has emitted nothing yet. Zero is the
                  trail&apos;s honest content.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {visibleEvents.map((e, i) => (
                    <EventRow key={`${e.tsMs}-${i}`} event={e} />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

/* ── Pre-flight Deploy Review Panel (Option 1 — fail-closed) ────── */
function DeployPreflightPanel({
  preview,
  gate,
  gateReason,
  connected,
  walletAddress,
  onClose,
}: {
  preview: FleetDeployPreview;
  gate: FleetDeployGateState;
  gateReason: string;
  connected: boolean;
  walletAddress: string | null;
  onClose: () => void;
}) {
  const isFleet = preview.mode === "fleet";
  const targetTitle = isFleet
    ? `Deploy Fleet — All ${preview.botCount} Salvor Bots`
    : `Deploy ${preview.bots[0]?.name ?? "Salvor"}`;

  return (
    <Card className="border-[#191919]">
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <Rocket className="h-4 w-4 shrink-0 text-[#191919]" />
            <div className="min-w-0">
              <CardTitle>{targetTitle}</CardTitle>
              <p className="font-mono text-[11px] text-[#525258]">
                Pre-flight fee review · {preview.botCount}{" "}
                {preview.botCount === 1 ? "bot" : "bots"} selected
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="h-8 w-8 shrink-0 border-black/15 bg-[#FAFAFA] p-0 text-[#4A4A4A] hover:bg-[#EFEFEF] hover:text-[#191919]"
            onClick={onClose}
            aria-label="Close deploy pre-flight panel"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-[12px] leading-relaxed text-[#6E6E6E]">{preview.summary}</p>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <MiniStat
            label="Estimated Solana Gas Fee"
            value={`~${preview.estimatedGasSol}`}
          />
          <MiniStat
            label="Gas Comparison"
            value={
              isFleet
                ? `${preview.gasMultiplier}x single-bot (~${preview.singleBotGasSol})`
                : `1/${FLEET_IDENTITY.length} of full fleet (~${preview.fleetGasSol})`
            }
          />
          <MiniStat
            label="Protocol Deployment Fee"
            value="TBD (SOL-only)"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-black/[0.08] bg-[#FAFAFA] px-3 py-2.5 text-[11.5px] text-[#525258]">
          <Wallet className="h-4 w-4 shrink-0 text-[#4A4A4A]" />
          {connected && walletAddress ? (
            <span className="font-mono">
              Wallet connected: {walletAddress.slice(0, 6)}…{walletAddress.slice(-6)}
            </span>
          ) : (
            <span>
              No wallet connected. Connect a Solana wallet in the top bar before signing once deployment is unlocked.
            </span>
          )}
        </div>

        <div className="flex items-start gap-2.5 rounded-xl border border-[#7A5210]/24 bg-[#FAF6EE] px-3.5 py-3 text-[11.5px] leading-relaxed text-[#7A5210]">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="space-y-1">
            <p className="font-semibold">
              {gate === "on"
                ? "Deployment gate enabled — awaiting on-chain execution wiring"
                : "Deployment broadcast is currently locked"}
            </p>
            <p>
              No transaction will be signed or broadcast and zero SOL is charged while deployment is locked.
              {" "}{preview.protocolFeeLabel}.
            </p>
            <p className="font-mono text-[10.5px] opacity-85">
              Gate status: {gate === "on" ? "GY_FLEET_DEPLOY_GATE=ON" : "GY_FLEET_DEPLOY_GATE=OFF"} · {gateReason}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled
            aria-disabled="true"
            className="cursor-not-allowed border-black/15 bg-[#F5F5F5] text-[#6E6E6E] opacity-75"
          >
            <Lock className="h-3.5 w-3.5" />
            {isFleet ? "Confirm Deploy Fleet (Locked)" : `Confirm Deploy ${preview.bots[0]?.name ?? "Bot"} (Locked)`}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

/* ── Event row — verbatim trail fields ─────────────────────────── */
function EventRow({ event }: { event: FleetTrailEvent }) {
  const warn =
    event.failureClass !== undefined ||
    event.type === "error" ||
    event.type === "monitor-anomaly" ||
    event.type === "monitor-mismatch";
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-black/[0.07] bg-[#FAFAFA] px-3 py-2 text-[11.5px] leading-snug transition-colors hover:bg-[#F5F5F5]">
      <span className="mt-0.5 shrink-0 font-mono text-[11px] tabular-nums text-[#8A8A8A]">
        {fmtClockMs(event.tsMs)}
      </span>
      <span className="mt-0.5 shrink-0 font-mono text-[11px] font-semibold uppercase text-[#7A7A7A]">
        {event.botId}
      </span>
      <span
        className={cn(
          "mt-0.5 shrink-0 font-mono text-[11px] font-semibold uppercase",
          warn ? "text-[#7A5210]" : "text-[#404040]",
        )}
        title={event.failureClass ? `failureClass: ${event.failureClass}` : undefined}
      >
        {event.type}
      </span>
      <span
        className={cn(
          "min-w-0 flex-1 truncate font-mono text-[11px]",
          warn ? "text-[#7A5210]/85" : "text-[#6E6E6E]",
        )}
      >
        {event.pool
          ? `pool ${event.pool}`
          : event.identityKey
            ? event.identityKey
            : event.data
              ? JSON.stringify(event.data).slice(0, 120)
              : ""}
      </span>
    </div>
  );
}

/* ── Alert row — verbatim trail fields ─────────────────────────── */
function AlertRow({ alert }: { alert: FleetAlert }) {
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-black/[0.07] bg-[#FAFAFA] px-3 py-2 text-[11.5px] leading-snug transition-colors hover:bg-[#F5F5F5]">
      <span className="mt-0.5 shrink-0 font-mono text-[11px] tabular-nums text-[#8A8A8A]">
        {fmtClockMs(alert.atMs)}
      </span>
      <ToneBadge tone={SEVERITY_TONE[alert.severity]}>{alert.severity}</ToneBadge>
      <span className="mt-0.5 shrink-0 font-mono text-[11px] font-semibold text-[#4A4A4A]">
        {alert.code}
      </span>
      <span
        className={cn(
          "min-w-0 flex-1",
          alert.severity === "info" ? "text-[#6E6E6E]" : "text-[#7A5210]/85",
        )}
      >
        {alert.message}
        {alert.suppressed && <span className="ml-1 text-[#8A8A8A]">(suppressed-repeat)</span>}
      </span>
    </div>
  );
}

/* ── Provenance banner (mirrors the Graveyard's TransportBanner) ── */
function FleetBanner({
  transport,
  latestTransport,
  cachedAtUnixMs,
  latestFailure,
  loading,
  error,
  refreshing,
  onRefresh,
}: {
  transport: FleetTransportPayload | null;
  latestTransport: FleetTransportPayload | null;
  cachedAtUnixMs: number | null;
  latestFailure: string | null;
  loading: boolean;
  error: "unreachable" | "malformed" | null;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const cached = transport !== null && cachedAtUnixMs !== null;
  const state = loading
    ? { tone: "muted" as const, label: "checking fleet state…" }
    : cached
      ? transport.artifactState === "stale"
        ? { tone: "warn" as const, label: "fleet cached (stale)" }
        : { tone: "info" as const, label: "fleet cached" }
      : error === "unreachable"
        ? { tone: "bad" as const, label: "fleet transport unreachable" }
        : error === "malformed"
          ? { tone: "bad" as const, label: "transport payload rejected" }
          : transport === null
            ? latestTransport === null
              ? { tone: "muted" as const, label: "checking fleet state…" }
              : latestTransport.artifactState === "missing"
                ? { tone: "warn" as const, label: "fleet unavailable" }
                : { tone: "bad" as const, label: "fleet corrupt" }
            : transport.artifactState === "valid"
              ? { tone: "ok" as const, label: "fleet trail fresh" }
              : transport.artifactState === "stale"
                ? { tone: "warn" as const, label: "fleet trail stale" }
                : transport.artifactState === "missing"
                  ? { tone: "warn" as const, label: "fleet unavailable" }
                  : { tone: "bad" as const, label: "fleet corrupt" };

  const checkedAt =
    transport === null ? null : (
      <>checked {fmtUtcClock(new Date(transport.checkedAtUnixMs))} UTC</>
    );
  const lastGoodCheckedAt =
    cachedAtUnixMs === null ? null : fmtUtcClock(new Date(cachedAtUnixMs));

  let detail: React.ReactNode = null;
  if (!loading && cached && transport !== null) {
    detail = (
      <span>
        <span className="font-semibold text-[#191919]">Held from the last good check</span> — fetched{" "}
        {lastGoodCheckedAt ?? "unknown"} UTC · trail{" "}
        {transport.artifactState === "stale"
          ? `stale (newest line ${
              transport.ageMs !== null ? fmtDuration(transport.ageMs) : "unknown"
            } ago exceeds the ${
              transport.maxAgeMs !== null ? fmtDuration(transport.maxAgeMs) : "30m"
            } budget — never presented as fresh)`
          : `still inside its ${
              transport.maxAgeMs !== null ? fmtDuration(transport.maxAgeMs) : "30m"
            } freshness budget, but not reconfirmed`}
        {latestFailure !== null && (
          <>
            {" "}
            · <span className="text-[#7A5210]">latest check failed: {latestFailure}</span>
          </>
        )}
        {" "}· Retry with Refresh.
      </span>
    );
  } else if (!loading && error === null && transport !== null) {
    if (transport.artifactState === "valid") {
      detail = (
        <span>
          <span className="font-semibold text-[#191919]">Real fleet-ops trails</span> —{" "}
          {transport.fleet !== null
            ? `${transport.fleet.counts.eventLines.toLocaleString()} events · ${transport.fleet.counts.alertLines.toLocaleString()} alerts`
            : "no trail"}
          {transport.newestTsMs !== null && (
            <> · newest line {fmtClockMs(transport.newestTsMs)} UTC</>
          )}
          {transport.newestTsMs === null && (
            <> · zero lines yet — no events are invented for an empty trail</>
          )}
          {checkedAt !== null && (
            <>
              {" "}· {checkedAt}
            </>
          )}
        </span>
      );
    } else if (transport.artifactState === "stale") {
      detail = (
        <span>
          <span className="font-semibold text-[#7A5210]">Real but stale</span> — trail age{" "}
          {transport.ageMs !== null ? fmtDuration(transport.ageMs) : "unknown"} since its newest
          line exceeds the{" "}
          {transport.maxAgeMs !== null ? fmtDuration(transport.maxAgeMs) : "30m"} freshness budget.
          Figures remain labeled stale — never presented as fresh.
          {checkedAt !== null && (
            <>
              {" "}· {checkedAt}
            </>
          )}
        </span>
      );
    } else {
      detail = (
        <span>
          {transport.reason ?? "No fleet trail available."}
          {checkedAt !== null && (
            <>
              {" "}· {checkedAt}
            </>
          )}
          {" "}·{" "}
          <span className="text-[#7A7A7A]">
            source:{" "}
            {transport.source.kind === "none"
              ? "none configured"
              : `${transport.source.kind} ${transport.source.uri ?? ""}`}
          </span>
        </span>
      );
    }
  } else if (error === "unreachable") {
    detail = (
      <span>
        The console could not reach /api/gy/fleet — the fleet transport itself is down. Retry with Refresh.
      </span>
    );
  } else if (error === "malformed") {
    detail = (
      <span>
        The transport payload failed client-side re-validation (fail-closed) — treated as unavailable. Retry with Refresh.
      </span>
    );
  } else if (transport === null && latestTransport !== null) {
    detail = (
      <span>
        {latestTransport.reason ?? "No fleet trail available."} · checked{" "}
        {fmtUtcClock(new Date(latestTransport.checkedAtUnixMs))} UTC ·{" "}
        <span className="text-[#7A7A7A]">
          source:{" "}
          {latestTransport.source.kind === "none"
            ? "none configured"
            : `${latestTransport.source.kind} ${latestTransport.source.uri ?? ""}`}
        </span>
      </span>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-black/10 bg-[#F7F7F7] px-4 py-3 text-[11.5px] leading-relaxed text-[#6E6E6E]">
      <ToneBadge tone={state.tone}>{state.label}</ToneBadge>
      {detail}
      <Button
        variant="outline"
        size="sm"
        className="ml-auto min-h-8 shrink-0 border-black/10 bg-[#F5F5F5] px-3 text-xs text-[#4A4A4A] hover:bg-[#EFEFEF] hover:text-foreground"
        onClick={onRefresh}
        disabled={refreshing || loading}
        aria-label="Manually refresh fleet state"
      >
        <RefreshCw className={`h-3.5 w-3.5${refreshing ? " animate-spin" : ""}`} />
        Refresh
      </Button>
      <span className="text-[11px] text-[#8A8A8A]">manual — no auto-polling</span>
    </div>
  );
}
