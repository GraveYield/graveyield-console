"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { RefreshCw } from "lucide-react";
import { FailClosedPanel, FaultBeaconIcon, MiniStat, SalvorRadarIcon, SectionHead, ToneBadge, ViewfinderReticleIcon } from "./widgets";
import { FLEET_IDENTITY, type FleetAlert, type FleetTrailEvent } from "@/lib/gy/fleetContract";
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
  const trails = fleet?.fleet ?? null;

  /* Fail-closed, no-fabrication: without a contract-clean trail there is
     no fleet data at all — render one calm unified status card with collapsible
     operator diagnostics instead of duplicating the error message twice. */
  if (!fleet || !trails) {
    const diagSource = fleet ?? latestTransport;
    const badge = loading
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
          title="Fleet Telemetry."
          accent="Read-only trail ingestion."
          subtitle="Ingested directly from FLEET_STATE_DIR. The console never substitutes simulated bots for real operator trails."
        />
        <FailClosedPanel
          icon={SalvorRadarIcon}
          badgeTone={badge.tone}
          badgeLabel={badge.label}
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
      </div>
    );
  }

  const newestAge = fleet.ageMs;
  const events = trails.events;
  const alerts = trails.alerts;
  const visibleEvents = events.slice(-12);

  return (
    <div className="animate-fade-up space-y-6">
      <SectionHead
        kicker="03 · SALVOR FLEET"
        title="Fleet Telemetry."
        accent="Read-only trail ingestion."
        subtitle="Ingested directly from FLEET_STATE_DIR. The console never substitutes simulated bots for real operator trails."
      />

      {/* Data provenance banner — REAL fleet trails, four artifact states
          plus the cached holding state, freshness re-evaluated against the
          wall clock, manual refresh only. */}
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
              value={
                newestAge !== null
                  ? fmtDuration(newestAge)
                  : "no events yet"
              }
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
                {loading ? "…" : "zero alerts on file — a legal empty state (fleet-ops creates alerts.jsonl on the first alert)"}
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

      {/* Documented fleet identity — reference, not telemetry. */}
      <div>
        <p className="mb-3 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[#8A8A8A]">
          Documented fleet identity (salvor-bots README) — per-bot numbers are trail counts, not status
        </p>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {FLEET_IDENTITY.map((bot) => {
            const botEvents = events.filter((e) => e.botId === bot.id);
            const lastTs = botEvents.length > 0 ? botEvents[botEvents.length - 1].tsMs : null;
            return (
              <Card
                key={bot.id}
                className="mx-auto w-full max-w-[28rem] md:max-w-none"
              >
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-black/[0.09] bg-[#F5F5F5]">
                        <SalvorRadarIcon className="h-5 w-5 text-[#191919]" />
                      </span>
                      <div>
                        <CardTitle>{bot.name}</CardTitle>
                        <p className="font-mono text-[11px] text-[#7A7A7A]">{bot.pkg}</p>
                      </div>
                    </div>
                    <ToneBadge tone="muted">reference</ToneBadge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3.5">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#7A7A7A]">
                    {bot.role}
                  </p>
                  <div className="grid grid-cols-2 gap-2.5">
                    <MiniStat label="Trail events (botId)" value={botEvents.length.toLocaleString()} />
                    <MiniStat
                      label="Last trail event"
                      value={lastTs !== null ? `${fmtClockMs(lastTs)} UTC` : "— none in trail"}
                    />
                  </div>
                  <p className="text-[11.5px] leading-relaxed text-[#7A7A7A]">{bot.description}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-[#8A8A8A]">
          Attribution note: the ingested state dir carries the Monitor&apos;s trail
          (fleet-ops) plus any operator-enabled executor trails. The Scout&apos;s own
          report file (SCOUT_REPORT_FILE) is a separate upstream sink and is not part
          of this ingestion — an empty Scout card reports exactly that, not a guess.
        </p>
      </div>
    </div>
  );
}

/* ── Event row — verbatim trail fields ─────────────────────────── */
function EventRow({ event }: { event: FleetTrailEvent }) {
  const warn = event.failureClass !== undefined || event.type === "error" || event.type === "monitor-anomaly" || event.type === "monitor-mismatch";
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
      <span className={cn("min-w-0 flex-1 truncate font-mono text-[11px]", warn ? "text-[#7A5210]/85" : "text-[#6E6E6E]")}>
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
      <span className={cn("min-w-0 flex-1", alert.severity === "info" ? "text-[#6E6E6E]" : "text-[#7A5210]/85")}>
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
            source: {transport.source.kind === "none" ? "none configured" : `${transport.source.kind} ${transport.source.uri ?? ""}`}
          </span>
        </span>
      );
    }
  } else if (error === "unreachable") {
    detail = <span>The console could not reach /api/gy/fleet — the fleet transport itself is down. Retry with Refresh.</span>;
  } else if (error === "malformed") {
    detail = <span>The transport payload failed client-side re-validation (fail-closed) — treated as unavailable. Retry with Refresh.</span>;
  } else if (transport === null && latestTransport !== null) {
    detail = (
      <span>
        {latestTransport.reason ?? "No fleet trail available."}
        {" "}· checked {fmtUtcClock(new Date(latestTransport.checkedAtUnixMs))} UTC
        {" "}·{" "}
        <span className="text-[#7A7A7A]">
          source: {latestTransport.source.kind === "none" ? "none configured" : `${latestTransport.source.kind} ${latestTransport.source.uri ?? ""}`}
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
