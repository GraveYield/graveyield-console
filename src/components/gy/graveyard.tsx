"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Slider } from "@/components/ui/slider";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ArrowLeft,
  ArrowUpDown,
  Clock3,
  Info,
  RefreshCw,
  Search,
  Timer,
} from "lucide-react";
import { CriteriaChips, FailClosedPanel, SectionHead, ToneBadge, CopyChip, criterionTone, useNow,
  EvidencePrismIcon,
  LifecycleArcIcon,
  SalvageExtractIcon,
  SplitLedgerIcon,
  TombstoneIcon,
} from "./widgets";
import type { Pool, PoolState } from "@/lib/gy/types";
import { criteriaOf, estimateSalvageEconomics, WSOL_MINT } from "@/lib/gy/estimator";
import { fetchProtocolPulse, type ProtocolPulse } from "@/lib/gy/protocolLive";
import { snapshotCriteriaOf, type ConsoleSnapshot } from "@/lib/gy/snapshotContract";
import type { SnapshotTransportPayload } from "@/lib/gy/snapshotTransport";
import { fmtDuration, fmtNum, fmtSol, fmtUtcClock, formatCollapseCell, formatIdleDaysCell, POOL_STATE_META, shortAddr } from "@/lib/gy/format";
import { cn } from "@/lib/utils";

type SortKey = "score" | "tvl" | "inactivity";
const FILTERS: { id: string; label: string; match: (s: PoolState) => boolean }[] = [
  { id: "all", label: "All", match: () => true },
  {
    id: "salvageable",
    label: "Salvageable",
    match: (s) => s === "certified" || s === "certification-ready",
  },
  {
    id: "pipeline",
    label: "In pipeline",
    match: (s) => s === "discovered" || s === "waiting-epochs",
  },
  {
    id: "closed",
    label: "Ineligible / settled",
    match: (s) =>
      s === "filtered-out" || s === "evaluated-ineligible" || s === "salvaged",
  },
];

export function Graveyard({
  pools,
  snapshot,
  transport,
  latestTransport,
  cachedAtUnixMs,
  latestFailure,
  transportLoading,
  transportError,
  refreshing,
  onRefresh,
  selected,
  onSelect,
}: {
  pools: Pool[];
  snapshot: ConsoleSnapshot | null;
  /** Effective display payload — freshness re-evaluated against the wall
      clock; dataState may be "cached" when held from a prior good check. */
  transport: SnapshotTransportPayload | null;
  /** Raw latest check result — diagnostics for the no-data banner. */
  latestTransport: SnapshotTransportPayload | null;
  /** When the display payload is held from a previous successful check
      (audit D5 "cached" state), the unix-ms time of that check. */
  cachedAtUnixMs: number | null;
  /** Why the latest check did not produce an artifact (while cached data is
      on screen). Null when the display payload is from the latest check. */
  latestFailure: string | null;
  transportLoading: boolean;
  transportError: "unreachable" | "malformed" | null;
  refreshing: boolean;
  onRefresh: () => void;
  selected: Pool | null;
  onSelect: (p: Pool | null) => void;
}) {
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  // Snapshot rows carry no fabricated score — default to sorting by real TVL.
  const [sortKey, setSortKey] = useState<SortKey>("tvl");

  const rows = useMemo(() => {
    const f = FILTERS.find((x) => x.id === filter) ?? FILTERS[0];
    const q = query.trim().toLowerCase();
    return pools
      .filter((p) => f.match(p.state))
      .filter(
        (p) =>
          !q ||
          p.baseSymbol.toLowerCase().includes(q) ||
          p.address.toLowerCase().includes(q),
      )
      .sort((a, b) => {
        if (sortKey === "score") return b.score - a.score;
        if (sortKey === "tvl") {
          const d = b.quoteReserveLamports - a.quoteReserveLamports;
          return d > 0n ? 1 : d < 0n ? -1 : 0;
        }
        return a.lastSwapUnix - b.lastSwapUnix;
      });
  }, [pools, filter, query, sortKey]);

  const cycle = (key: SortKey) => setSortKey(key);

  const searchBox = (
    <div className="relative w-full sm:w-72">
      <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#73737A]" />
      <Input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search symbol or pool address"
        className="bg-white pl-10 font-mono text-[13px] placeholder:text-[#73737A]"
        aria-label="Search pools"
      />
    </div>
  );

  /* Fail-closed, no-fabrication: without a contract-clean artifact there is
     no pool data at all — render one calm unified status card with collapsible
     operator diagnostics instead of duplicating the error message twice. */
  if (!snapshot) {
    const diagSource = transport ?? latestTransport;
    const badge = transportLoading
      ? { tone: "muted" as const, label: "checking snapshot…" }
      : transportError === "unreachable"
        ? { tone: "bad" as const, label: "snapshot transport unreachable" }
        : transportError === "malformed"
          ? { tone: "bad" as const, label: "transport payload rejected" }
          : diagSource === null
            ? { tone: "muted" as const, label: "checking snapshot…" }
            : diagSource.artifactState === "corrupt"
              ? { tone: "bad" as const, label: "snapshot corrupt" }
              : { tone: "warn" as const, label: "snapshot unavailable" };

    return (
      <div className="animate-fade-up space-y-6">
        <SectionHead
          kicker="02 · DERELICT POOL EXPLORER"
          title="Graveyard."
          accent="Six criteria, evaluated fail-closed."
          subtitle="Every pool requires an observed C1–C6 pass before salvage eligibility. Click any row to inspect criteria, reserves, and lifecycle state."
          right={searchBox}
        />
        <FailClosedPanel
          icon={TombstoneIcon}
          badgeTone={badge.tone}
          badgeLabel={badge.label}
          title={
            transportLoading
              ? "Checking indexer snapshot artifact…"
              : "No snapshot artifact is currently served"
          }
          description="Pool data is withheld fail-closed rather than substituted with fixtures. Once a signed indexer snapshot is reachable, refresh manually to load observed Raydium V4 pools."
          refreshing={refreshing}
          loading={transportLoading}
          onRefresh={onRefresh}
          refreshAriaLabel="Manually refresh snapshot"
          diagnostics={
            <>
              <p>
                <span className="text-[#66666D]">status: </span>
                {transportError === "unreachable"
                  ? "The console could not reach /api/gy/snapshot."
                  : transportError === "malformed"
                    ? "The transport payload failed client-side re-validation (fail-closed)."
                    : (diagSource?.reason ?? latestFailure ?? "No artifact available.")}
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
                Configure GY_SNAPSHOT_URL (HTTPS artifact store, serverless) or GY_SNAPSHOT_PATH (indexer output volume, self-hosted). See docs/snapshot-transport.md, then use Refresh (manual — no auto-polling).
              </p>
            </>
          }
        />
      </div>
    );
  }

  return (
    <div className="animate-fade-up space-y-6">
      <SectionHead
        kicker="02 · DERELICT POOL EXPLORER"
        title="Graveyard."
        accent="Six criteria, evaluated fail-closed."
        subtitle="Every pool requires an observed C1–C6 pass before salvage eligibility. Click any row to inspect criteria, reserves, and lifecycle state."
        right={searchBox}
      />

      {/* Data provenance banner — REAL snapshot data, four artifact states
          plus the P4.2 cached holding state, freshness re-evaluated against
          the wall clock, manual refresh only. */}
      <TransportBanner
        transport={transport}
        latestTransport={latestTransport}
        cachedAtUnixMs={cachedAtUnixMs}
        latestFailure={latestFailure}
        loading={transportLoading}
        error={transportError}
        refreshing={refreshing}
        onRefresh={onRefresh}
      />

      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter pools">
        {FILTERS.map((f) => {
          const count = pools.filter((p) => f.match(p.state)).length;
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(f.id)}
              className={cn(
                "inline-flex h-[36px] items-center gap-2 rounded-full border px-4 text-[13px] font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98]",
                active
                  ? "border-[#121214] bg-[#121214] text-white"
                  : "border-black/[0.09] bg-white text-[#525258] hover:border-black/25 hover:text-[#121214]",
              )}
            >
              <span>{f.label}</span>
              <span
                className={cn(
                  "font-mono text-[11.5px] tabular-nums",
                  active ? "opacity-75" : "text-[#66666D]",
                )}
              >
                {count}
              </span>
            </button>
          );
        })}
        <span className="ml-auto font-mono text-[12px] text-[#66666D]">
          {rows.length} pool{rows.length === 1 ? "" : "s"}
        </span>
      </div>

      {/* Desktop table */}
      <Card className="hidden overflow-hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-[14px]">
            <thead>
              <tr className="border-b border-black/[0.07] bg-[#F6F6F4] font-mono text-[11.5px] uppercase tracking-[0.07em] text-[#66666D]">
                <th className="px-5 py-3.5 font-medium">Pool</th>
                <th className="px-5 py-3.5 font-medium">State</th>
                <th className="px-5 py-3.5 font-medium">C1–C6</th>
                <th className="px-5 py-3.5 text-right font-medium">
                  <button
                    className={cn("inline-flex items-center gap-1 transition-colors hover:text-[#191919]", sortKey === "tvl" && "font-semibold text-[#191919]")}
                    onClick={() => cycle("tvl")}
                  >
                    TVL <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-3 text-right font-medium">
                  <button
                    className={cn("inline-flex items-center gap-1 transition-colors hover:text-[#191919]", sortKey === "inactivity" && "font-semibold text-[#191919]")}
                    onClick={() => cycle("inactivity")}
                  >
                    Idle <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-3 text-right font-medium">Collapse</th>
                <th className="px-4 py-3 text-right font-medium">
                  <button
                    className={cn("inline-flex items-center gap-1 transition-colors hover:text-[#191919]", sortKey === "score" && "font-semibold text-[#191919]")}
                    onClick={() => cycle("score")}
                  >
                    Score <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center">
                    <p className="text-sm text-[#6E6E6E]">No pools match the current filter.</p>
                    {(filter !== "all" || query.trim() !== "") && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="mt-3"
                        onClick={() => {
                          setFilter("all");
                          setQuery("");
                        }}
                      >
                        Clear filters
                      </Button>
                    )}
                  </td>
                </tr>
              )}
              {rows.map((p) => {
                const meta = POOL_STATE_META[p.state];
                return (
                  <tr
                    key={p.address}
                    onClick={() => onSelect(p)}
                    className="group cursor-pointer border-b border-black/[0.07] transition-colors last:border-0 hover:bg-[#F5F5F5]"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-black/10 bg-[#F5F5F5] font-mono text-[11px] font-bold text-[#4A4A4A]">
                          {p.baseSymbol.slice(0, 3)}
                        </span>
                        <span>
                          <span className="block font-mono text-[13px] font-semibold text-foreground">
                            {p.baseSymbol} / {p.quoteSymbol}
                          </span>
                          <span className="block font-mono text-[11px] text-[#7A7A7A]">
                            {shortAddr(p.address, 6, 4)} · {p.amm}
                          </span>
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StateBadge state={p.state} />
                    </td>
                    <td className="px-4 py-3">
                      <CriteriaRow pool={p} snapshot={snapshot} />
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[13px] tabular-nums text-[#191919]">
                      {fmtSol(p.quoteReserveLamports, 2)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[13px] tabular-nums text-[#6E6E6E]">
                      {formatIdleDaysCell(p.lastSwapUnix, Date.now())}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[13px] tabular-nums text-[#4A4A4A]">
                      {formatCollapseCell(p.collapseBps, p.snapshotMeta !== undefined)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span
                        className={cn(
                          "font-mono text-[13px] font-semibold tabular-nums",
                          p.score >= 0.8
                            ? "text-[#1F5138]"
                            : p.score >= 0.5
                              ? "text-[#404040]"
                              : "text-[#6E6E6E]",
                        )}
                      >
                        {p.score.toFixed(2)}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Mobile cards */}
      <div className="grid gap-3 md:hidden">
        {rows.map((p) => (
          <button
            key={p.address}
            type="button"
            onClick={() => onSelect(p)}
            className="rounded-2xl bg-white p-4 text-left shadow-[0_2px_6px_rgba(25,25,25,0.09),0_12px_32px_-4px_rgba(25,25,25,0.16)] transition-colors hover:bg-[#F8F8F8]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-sm font-semibold text-foreground">
                {p.baseSymbol} / {p.quoteSymbol}
              </span>
              <StateBadge state={p.state} />
            </div>
            <div className="mt-3 flex items-center justify-between gap-2">
              <CriteriaRow pool={p} snapshot={snapshot} />
              <span className="font-mono text-xs tabular-nums text-[#6E6E6E]">
                {fmtSol(p.quoteReserveLamports, 2)} SOL
              </span>
            </div>
          </button>
        ))}
      </div>

      {rows.length === 0 && (
        <Card className="p-10 text-center">
          <p className="text-sm text-muted-foreground">No pools match.</p>
        </Card>
      )}

      {selected && snapshot && (
        <PoolSheet
          pool={selected}
          snapshot={snapshot}
          open={!!selected}
          onClose={() => onSelect(null)}
        />
      )}
    </div>
  );
}

function StateBadge({ state }: { state: PoolState }) {
  const meta = POOL_STATE_META[state];
  return (
    <ToneBadge tone={meta.tone} dot={state === "certified"}>
      {meta.label}
    </ToneBadge>
  );
}

/* ── Snapshot transport banner (P4.1 Step 1; P4.2 D5) ──────────
   Five explicit display states — fresh / stale / cached / missing /
   corrupt. Freshness is re-evaluated against the wall clock, so a
   valid-at-fetch artifact degrades to stale the moment its budget
   lapses mid-session; a failed refresh keeps the last good artifact
   on screen as cached (staleness still wins). Stale, cached, missing
   and corrupt data can never present as fresh. Manual refresh only —
   the console never polls the indexer. */
function TransportBanner({
  transport,
  latestTransport,
  cachedAtUnixMs,
  latestFailure,
  loading,
  error,
  refreshing,
  onRefresh,
}: {
  transport: SnapshotTransportPayload | null;
  latestTransport: SnapshotTransportPayload | null;
  cachedAtUnixMs: number | null;
  latestFailure: string | null;
  loading: boolean;
  error: "unreachable" | "malformed" | null;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const cached = transport !== null && cachedAtUnixMs !== null;
  const state = loading
    ? { tone: "muted" as const, label: "checking snapshot…" }
    : cached
      ? transport.artifactState === "stale"
        ? { tone: "warn" as const, label: "snapshot cached (stale)" }
        : { tone: "info" as const, label: "snapshot cached" }
      : error === "unreachable"
        ? { tone: "bad" as const, label: "snapshot transport unreachable" }
        : error === "malformed"
          ? { tone: "bad" as const, label: "transport payload rejected" }
          : transport === null
            ? latestTransport === null
              ? { tone: "muted" as const, label: "checking snapshot…" }
              : latestTransport.artifactState === "missing"
                ? { tone: "warn" as const, label: "snapshot unavailable" }
                : { tone: "bad" as const, label: "snapshot corrupt" }
            : transport.artifactState === "valid"
              ? { tone: "ok" as const, label: "snapshot fresh" }
              : transport.artifactState === "stale"
                ? { tone: "warn" as const, label: "snapshot stale" }
                : transport.artifactState === "missing"
                  ? { tone: "warn" as const, label: "snapshot unavailable" }
                  : { tone: "bad" as const, label: "snapshot corrupt" };

  const checkedAt =
    transport === null ? null : (
      <>checked {fmtUtcClock(new Date(transport.checkedAtUnixMs))} UTC</>
    );
  const lastGoodCheckedAt =
    cachedAtUnixMs === null ? null : fmtUtcClock(new Date(cachedAtUnixMs));

  let detail: React.ReactNode = null;
  if (!loading && cached && transport !== null) {
    // P4.2 D5 — cached holding state: the artifact on screen is from a
    // previous successful check and the latest check failed. Its own
    // freshness verdict (fresh vs stale) is still stated explicitly.
    const s = transport.snapshot;
    detail = (
      <span>
        <span className="font-semibold text-[#191919]">Held from the last good check</span> — fetched{" "}
        {lastGoodCheckedAt ?? "unknown"} UTC · artifact{" "}
        {transport.artifactState === "stale"
          ? `stale (age ${transport.ageMs !== null ? fmtDuration(transport.ageMs) : "unknown"} exceeds its ${
              transport.maxAgeMs !== null ? fmtDuration(transport.maxAgeMs) : "24h"
            } budget — never presented as fresh)`
          : `still inside its ${transport.maxAgeMs !== null ? fmtDuration(transport.maxAgeMs) : "24h"} freshness budget, but not reconfirmed`}
        {s !== null && (
          <>
            {' '}· generated {fmtUtcClock(new Date(s.generatedAtUnixMs))} UTC
          </>
        )}
        {latestFailure !== null && (
          <>
            {' '}· <span className="text-[#7A5210]">latest check failed: {latestFailure}</span>
          </>
        )}
        {' '}· Retry with Refresh.
      </span>
    );
  } else if (!loading && error === null && transport !== null) {
    const s = transport.snapshot;
    if (transport.artifactState === "valid" && s) {
      detail = (
        <span>
          <span className="font-semibold text-[#191919]">Real mainnet Raydium V4 pools</span> — indexer
          snapshot {s.counts.enriched} of {s.counts.supportedWsolPairs} WSOL-supported pools enriched ·
          generated {fmtUtcClock(new Date(s.generatedAtUnixMs))} UTC · slots{" "}
          {s.provenance.slotLowerBound.toLocaleString()}–{s.provenance.slotUpperBound.toLocaleString()}
          {checkedAt !== null && (
            <>
              {' '}· {checkedAt}
            </>
          )}
          {s.failures.length > 0 && (
            <span className="text-[#7A7A7A]">
              {' '}· {s.failures.length} field(s) unavailable (recorded per pool, shown as “unavailable”)
            </span>
          )}
        </span>
      );
    } else if (transport.artifactState === "stale") {
      detail = (
        <span>
          <span className="font-semibold text-[#7A5210]">Real but stale</span> — artifact age{" "}
          {transport.ageMs !== null ? fmtDuration(transport.ageMs) : "unknown"} exceeds its{" "}
          {transport.maxAgeMs !== null ? fmtDuration(transport.maxAgeMs) : "24h"} freshness budget.
          Figures remain labeled stale — never presented as fresh.
          {checkedAt !== null && (
            <>
              {' '}· {checkedAt}
            </>
          )}
        </span>
      );
    } else {
      // missing | corrupt — the route's reason is the diagnostic surface.
      detail = (
        <span>
          {transport.reason ?? "No artifact available."}
          {checkedAt !== null && (
            <>
              {' '}· {checkedAt}
            </>
          )}
          {' '}·{' '}
          <span className="text-[#7A7A7A]">
            source: {transport.source.kind === "none" ? "none configured" : `${transport.source.kind} ${transport.source.uri ?? ""}`}
          </span>
        </span>
      );
    }
  } else if (error === "unreachable") {
    detail = <span>The console could not reach /api/gy/snapshot — the snapshot transport itself is down. Retry with Refresh.</span>;
  } else if (error === "malformed") {
    detail = <span>The transport payload failed client-side re-validation (fail-closed) — treated as unavailable. Retry with Refresh.</span>;
  } else if (transport === null && latestTransport !== null) {
    // No artifact is on screen — the latest raw check's reason is the
    // diagnostic surface (missing | corrupt).
    detail = (
      <span>
        {latestTransport.reason ?? "No artifact available."}
        {' '}· checked {fmtUtcClock(new Date(latestTransport.checkedAtUnixMs))} UTC
        {' '}·{' '}
        <span className="text-[#7A7A7A]">
          source: {latestTransport.source.kind === "none" ? "none configured" : `${latestTransport.source.kind} ${latestTransport.source.uri ?? ""}`}
        </span>
      </span>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-black/10 bg-[#F7F7F7] px-3.5 py-2.5 text-[11.5px] leading-relaxed text-[#6E6E6E]">
      <ToneBadge tone={state.tone}>{state.label}</ToneBadge>
      {detail}
      <Button
        variant="outline"
        size="sm"
        className="ml-auto min-h-8 shrink-0 border-black/10 bg-[#F5F5F5] px-3 text-xs text-[#4A4A4A] hover:bg-[#EFEFEF] hover:text-foreground"
        onClick={onRefresh}
        disabled={refreshing || loading}
        aria-label="Manually refresh snapshot"
      >
        <RefreshCw className={`h-3.5 w-3.5${refreshing ? " animate-spin" : ""}`} />
        Refresh
      </Button>
      <span className="text-[11px] text-[#8A8A8A]">manual — no auto-polling</span>
    </div>
  );
}

function CriteriaRow({ pool, snapshot }: { pool: Pool; snapshot: ConsoleSnapshot }) {
  const now = Date.now();
  const criteria = pool.snapshotCriteria
    ? snapshotCriteriaOf(pool, now, snapshot)
    // D6 fail-closed: non-snapshot rows have no truthful current epoch to
    // name here — C6 stays "pending · current epoch unavailable" instead of
    // inheriting a stale constant. Snapshot rows never reach this branch.
    : criteriaOf(pool, now, null);
  return <CriteriaChips criteria={criteria} />;
}

/* ── Pool detail sheet ─────────────────────────────────────────── */
function PoolSheet({
  pool,
  snapshot,
  open,
  onClose,
}: {
  pool: Pool;
  snapshot: ConsoleSnapshot;
  open: boolean;
  onClose: () => void;
}) {
  const now = useNow();
  const criteria = useMemo(
    () =>
      pool.snapshotCriteria
        ? snapshotCriteriaOf(pool, now ?? Date.now(), snapshot)
        : criteriaOf(pool, now ?? Date.now(), null),
    [pool, now, snapshot],
  );
  const [lpPct, setLpPct] = useState([100]);
  const [slippageOverride, setSlippageOverride] = useState<number>(300);

  /* P4.5 (audit F7): the estimate's economics come from the LIVE vault
   * ProtocolConfig — shares, slippage ceiling, dust threshold, priority-fee
   * ceiling — never from baked-in constants. One read per sheet open (no
   * polling); an unreachable config WITHHOLDS the estimate (fail-closed):
   * it never falls back to hardcoded economics. */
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
  useEffect(() => {
    if (open) refreshPulse();
  }, [open, refreshPulse]);

  const vaultConfig = pulse?.vault.config ?? null;
  const slippageMax = vaultConfig?.maxSlippageBps ?? 300;
  /* Clamp the operator's override to the live ceiling when it arrives. */
  useEffect(() => {
    setSlippageOverride((prev) => Math.min(prev, slippageMax));
  }, [slippageMax]);

  /* Read-only re-evaluation (P4.5): the Evaluate action runs the console's
   * evaluation at click time and timestamps the result — a real event, not
   * a fabricated "queued" toast. */
  const [evalOpen, setEvalOpen] = useState(false);
  const [evalAt, setEvalAt] = useState<number | null>(null);
  const evalCriteria = useMemo(
    () =>
      evalAt === null
        ? []
        : pool.snapshotCriteria
          ? snapshotCriteriaOf(pool, evalAt, snapshot)
          : criteriaOf(pool, evalAt, null),
    [evalAt, pool, snapshot],
  );
  const openEvaluate = useCallback(() => {
    setEvalAt(Date.now());
    setEvalOpen(true);
  }, []);

  const estimate = useMemo(() => {
    if (vaultConfig === null) return null;
    // Full-reserve quote at pool price — indicative, integer-exact, and
    // labeled as indicative in the UI (not a live route quote).
    const quoteOut = pool.quoteReserveLamports;
    const quoteIn = pool.baseReserve;
    return estimateSalvageEconomics({
      pool: {
        coinReserve: pool.baseReserve,
        pcReserve: pool.quoteReserveLamports,
        lpSupply: BigInt(pool.lpSupply),
        // Oriented per the 7019 guard: quote side is WSOL.
        coinMint: pool.baseSymbol,
        pcMint: WSOL_MINT,
        wsolMint: WSOL_MINT,
      },
      quoteInAmount: quoteIn,
      quoteOutLamports: quoteOut,
      salvorLpAmount: BigInt(Math.max(1, Math.floor((pool.lpSupply * lpPct[0]) / 100))),
      config: {
        salvorShareBps: vaultConfig.salvorShareBps,
        maxSlippageBps: vaultConfig.maxSlippageBps,
        jupiterDustThresholdLamports: BigInt(vaultConfig.jupiterDustThresholdLamports),
      },
      costs: {
        // Worst case at the LIVE Charter ceiling (7008) — the console does
        // not guess the salvor's fee plan; it prices the ceiling the
        // protocol enforces.
        priorityFeeBudgetLamports: BigInt(vaultConfig.maxPriorityFeeCeilingLamports),
        // fee payer + salvor signer in the salvage transaction.
        signatureCount: 2,
        // fleet-core DEFAULT_TUNABLES.frontedRentLamports — the fleet's own
        // documented cost-model constant, not an invented number.
        frontedRentLamports: 1_000_000n,
      },
      slippageBpsOverride: slippageOverride,
      minNetProfitLamports: 0n,
    });
  }, [pool, lpPct, slippageOverride, vaultConfig]);

  const certMsLeft = pool.certExpiresAt && now ? pool.certExpiresAt - now : null;

  /* Browser/OS back button closes the sheet instead of leaving the app. */
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  useEffect(() => {
    if (!open) return;
    history.pushState({ gyPoolSheet: true }, "");
    const onPop = () => onCloseRef.current();
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if (history.state?.gyPoolSheet) history.back();
    };
  }, [open]);

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        side="right"
        className="scroll-slim w-full overflow-y-auto border-black/10 bg-white p-0 sm:max-w-xl"
      >
        <div className="sticky top-0 z-10 border-b border-black/[0.09] bg-white/95 px-5 py-4 backdrop-blur">
          <SheetHeader className="p-0">
            <div className="flex flex-wrap items-center justify-between gap-2 pr-8">
              <div className="flex min-w-0 items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Back to Graveyard"
                  className="inline-flex h-9 min-w-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-black/10 bg-[#F5F5F5] text-[#4A4A4A] transition-colors hover:bg-[#EFEFEF] hover:text-foreground"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span className="hidden text-xs font-semibold sm:inline">Graveyard</span>
                </button>
                <SheetTitle className="truncate font-display text-lg font-bold text-foreground">
                  {pool.baseSymbol} / {pool.quoteSymbol}
                </SheetTitle>
              </div>
              <StateBadge state={pool.state} />
            </div>
            <SheetDescription className="mt-1.5 flex flex-wrap items-center gap-2">
              <CopyChip text={pool.address} />
              <span className="font-mono text-[11px] text-[#7A7A7A]">{pool.amm}</span>
            </SheetDescription>
          </SheetHeader>
          {pool.state === "certified" && (
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-[#1F5138]/25 bg-[#F1F6F3] px-3 py-2">
              <Timer className="h-4 w-4 shrink-0 text-[#1F5138]" />
              <p className="font-mono text-xs text-[#1F5138]">
                cert TTL{" "}
                <span className="font-semibold tabular-nums">
                  {certMsLeft === null ? "—" : fmtDuration(certMsLeft)}
                </span>{" "}
                — salvage window open
              </p>
            </div>
          )}
        </div>

        <div className="space-y-6 px-5 py-5">
          {/* Live evidence — real snapshot facts + provenance (P3-A). */}
          {pool.snapshotReserves && pool.snapshotMeta && (
            <section>
              <SheetSectionTitle icon={EvidencePrismIcon}>Live evidence (indexer snapshot)</SheetSectionTitle>
              <Card>
                <CardContent className="space-y-1.5 p-4 font-mono text-xs">
                  <Row
                    k="WSOL reserve (vault)"
                    v={`${fmtSol(pool.quoteReserveLamports)} SOL`}
                    strong
                  />
                  <Row
                    k="memecoin reserve (vault)"
                    v={`${pool.snapshotReserves.memecoinReserveRaw} raw · ${pool.baseDecimals} decimals`}
                  />
                  <Row k="LP supply" v={`${pool.snapshotReserves.lpSupplyRaw} raw`} />
                  <Row
                    k="last swap"
                    v={
                      pool.snapshotReserves.lastSwap
                        ? `${fmtUtcClock(new Date(pool.snapshotReserves.lastSwap.unixTs * 1000))} UTC (slot ${pool.snapshotReserves.lastSwap.slot.toLocaleString()})`
                        : "unavailable — not derivable in this run"
                    }
                  />
                  <div className="my-1.5 border-t border-black/[0.09]" />
                  <Row
                    k="fetched at"
                    v={`${fmtUtcClock(new Date(pool.snapshotMeta.fetchedAtUnixMs))} UTC`}
                  />
                  <Row
                    k="artifact generated"
                    v={`${fmtUtcClock(new Date(pool.snapshotMeta.generatedAtUnixMs))} UTC · stale after ${fmtDuration(pool.snapshotMeta.maxAgeMs)}`}
                  />
                  <Row
                    k="cluster / source"
                    v={`${snapshot.cluster} · ${snapshot.provenance.endpointKind} · ${snapshot.provenance.source}`}
                  />
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-[#7A7A7A]">account fingerprint (sha256)</span>
                    <span className="truncate font-mono text-[11px] text-[#6E6E6E]">
                      {pool.snapshotFingerprint ? shortAddr(pool.snapshotFingerprint, 10, 8) : "—"}
                    </span>
                  </div>
                  {pool.snapshotFingerprint && (
                    <div className="pt-1">
                      <CopyChip text={pool.snapshotFingerprint} label="Copy account fingerprint" />
                    </div>
                  )}
                </CardContent>
              </Card>
            </section>
          )}

          {/* Lifecycle stepper */}
          <section>
            <SheetSectionTitle icon={LifecycleArcIcon}>Lifecycle position</SheetSectionTitle>
            <LifecycleStepper state={pool.state} anchorEpoch={pool.anchorEpoch} />
          </section>

          {/* Criteria */}
          <section>
            <SheetSectionTitle icon={EvidencePrismIcon}>Six-criteria evaluation</SheetSectionTitle>
            <div className="space-y-2">
              {criteria.map((c) => (
                <div
                  key={c.id}
                  className="rounded-lg border border-black/[0.09] bg-[#F7F7F7] p-3"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "inline-flex h-5 items-center rounded border px-1.5 font-mono text-[11px] font-semibold",
                        c.state === "pass" && "border-[#1F5138]/25 bg-[#F1F6F3] text-[#1F5138]",
                        c.state === "fail" && "border-[#8C2323]/25 bg-[#FBF2F2] text-[#8C2323]",
                        c.state === "pending" && "border-black/10 bg-[#F5F5F5] text-[#6E6E6E]",
                      )}
                    >
                      {c.id}
                    </span>
                    <span className="text-[13px] font-medium text-foreground">{c.name}</span>
                    <ToneBadge tone={criterionTone(c.state)} className="ml-auto">
                      {c.value}
                    </ToneBadge>
                  </div>
                  <p className="mt-1.5 text-[12px] leading-relaxed text-muted-foreground">
                    {c.detail}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-[#7A7A7A]">
                    threshold {c.threshold}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Estimator */}
          <section>
            <SheetSectionTitle icon={SplitLedgerIcon}>Salvage estimate</SheetSectionTitle>
            <Card>
              <CardContent className="space-y-4 p-4">
                <div>
                  <div className="flex items-center justify-between text-xs text-[#6E6E6E]">
                    <span>Salvor LP to burn</span>
                    <span className="font-mono tabular-nums text-[#191919]">
                      {lpPct[0]}% ·{" "}
                      {fmtNum(Math.floor((pool.lpSupply * lpPct[0]) / 100), 0)} LP
                    </span>
                  </div>
                  <Slider
                    value={lpPct}
                    onValueChange={setLpPct}
                    min={5}
                    max={100}
                    step={5}
                    className="mt-2"
                    aria-label="Salvor LP percentage"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between text-xs text-[#6E6E6E]">
                    <span>Slippage floor (≤ live config {slippageMax} bps)</span>
                    <span className="font-mono tabular-nums text-[#191919]">
                      {slippageOverride} bps
                    </span>
                  </div>
                  <Slider
                    value={[slippageOverride]}
                    onValueChange={(v) => setSlippageOverride(v[0])}
                    min={Math.min(50, slippageMax)}
                    max={slippageMax}
                    step={10}
                    className="mt-2"
                    aria-label="Slippage override"
                  />
                </div>

                {vaultConfig === null ? (
                  <p className="rounded-lg border border-[#7A5210]/25 bg-[#FAF6EE] px-3 py-2 text-xs leading-relaxed text-[#7A5210]">
                    Estimate unavailable — the live vault ProtocolConfig could not be read
                    {pulseLoading ? " (reading…)" : pulseError ? ` (${pulseError})` : ""}. The console does not
                    estimate with baked-in economics: shares, slippage ceiling, dust floor and the fee ceiling are read
                    from devnet (audit F7), and without them nothing is computed.
                  </p>
                ) : estimate === null ? (
                  <p className="rounded-lg border border-[#7A5210]/25 bg-[#FAF6EE] px-3 py-2 text-xs text-[#7A5210]">
                    Estimate unavailable.
                  </p>
                ) : estimate.status === "reject" ? (
                  <p className="rounded-lg border border-[#8C2323]/25 bg-[#FBF2F2] px-3 py-2 text-xs text-[#8C2323]">
                    reject — {estimate.reason}
                  </p>
                ) : (
                  <div className="space-y-1.5 rounded-lg border border-black/[0.09] bg-white p-3 font-mono text-xs">
                    <Row k="direct WSOL withdraw" v={`${fmtSol(estimate.directWsolOut ?? 0n)} SOL`} />
                    <Row
                      k={estimate.swapLegBelowDust ? "swap leg (below dust — skipped, D6)" : "memecoin → WSOL leg"}
                      v={
                        estimate.swapLegBelowDust
                          ? "retained as dust"
                          : `${fmtSol((estimate.grossProceedsWsolLamports ?? 0n) - (estimate.directWsolOut ?? 0n))} SOL`
                      }
                    />
                    <div className="my-1.5 border-t border-black/[0.09]" />
                    <Row
                      k="gross proceeds"
                      v={`${fmtSol(estimate.grossProceedsWsolLamports ?? 0n)} SOL`}
                      strong
                    />
                    <Row
                      k={`salvor share (${(vaultConfig.salvorShareBps / 100).toLocaleString()}% live)`}
                      v={`${fmtSol(estimate.salvorGrossShareLamports ?? 0n)} SOL`}
                      tone="text-[#404040]"
                    />
                    <Row
                      k="costs (fee plan + base + rent)"
                      v={`−${fmtSol(estimate.costs?.total ?? 0n)} SOL`}
                      tone="text-[#7A5210]"
                    />
                    <div className="my-1.5 border-t border-black/[0.09]" />
                    <Row
                      k="net profit"
                      v={`${fmtSol(estimate.netProfitLamports ?? 0n)} SOL`}
                      tone={(estimate.netProfitLamports ?? 0n) > 0n ? "text-[#1F5138]" : "text-[#8C2323]"}
                      strong
                    />
                    <Row
                      k="break-even gross"
                      v={`${fmtSol(estimate.breakEvenGrossWsolLamports ?? 0n)} SOL`}
                    />
                    <Row
                      k="min_quote_output floor"
                      v={`${fmtSol(estimate.minQuoteOutputLamports ?? 0n)} SOL @ ${estimate.effectiveSlippageBps} bps`}
                    />
                  </div>
                )}
                <div className="space-y-1.5 text-[11px] leading-relaxed text-[#7A7A7A]">
                  <p className="flex items-start gap-1.5">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    Quote provenance: indicative full-reserve quote at pool price — NOT a live route quote. The fleet&apos;s
                    live quotes come from a Jupiter route adapter; this sheet prices the ceiling the protocol enforces
                    (priority fee at the live Charter ceiling, fronted rent per fleet-core&apos;s cost model), dry-run only.
                  </p>
                </div>
              </CardContent>
            </Card>
          </section>

          {/* Actions (P4.5) — honest scoping. Evaluate is a real read-only
              re-evaluation at click time (the fabricated "Dry-run queued"
              toast is gone); certify & salvage is disabled for submission
              with the reason, and the old "Simulated" toast — which implied
              a simulation had run — is gone with it. */}
          <section>
            <SheetSectionTitle icon={SalvageExtractIcon}>Salvor actions</SheetSectionTitle>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <Button
                variant="outline"
                className="min-h-11 flex-1 border-black/15 bg-[#F5F5F5] text-[#191919] hover:bg-[#ECECEC] hover:text-[#191919]"
                onClick={openEvaluate}
              >
                <EvidencePrismIcon className="mr-2 h-4 w-4" />
                Evaluate (dry-run)
              </Button>
              <Button
                className="min-h-11 flex-1 bg-[#191919] font-semibold text-white opacity-50 hover:bg-[#2E2E2E]"
                disabled
              >
                <SalvageExtractIcon className="mr-2 h-4 w-4" />
                Certify &amp; salvage
              </Button>
            </div>
            <p className="mt-2 flex items-start gap-1.5 text-[11.5px] leading-relaxed text-[#7A7A7A]">
              <Clock3 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Certify &amp; salvage is disabled for submission — out of console scope. A valid evaluation requires a
              fresh oracle-signed attestation inside the ~512-slot SlotHashes window (6026/6029 otherwise), which a
              browser cannot produce; the documented path is the indexer&apos;s EvidenceBundle and the salvor fleet&apos;s
              pipeline. The console stays out of the settlement-signing business.
            </p>
            {pool.note && (
              <p className="mt-3 rounded-lg border border-black/[0.09] bg-[#F7F7F7] px-3 py-2 text-[12px] leading-relaxed text-[#6E6E6E]">
                {pool.note}
              </p>
            )}
          </section>

          {/* Evaluate dialog — the console's read-only evaluation, run at
              click time and stamped with when it ran. Not the on-chain
              evaluate_pool_phase_1: that needs a fresh oracle attestation a
              browser cannot mint. Nothing was submitted; nothing queued. */}
          <Dialog open={evalOpen} onOpenChange={setEvalOpen}>
            <DialogContent className="border-black/10 bg-white text-foreground sm:max-w-lg">
              <DialogHeader>
                <DialogTitle className="font-display">
                  Read-only re-evaluation — {pool.baseSymbol} / {pool.quoteSymbol}
                </DialogTitle>
                <DialogDescription className="leading-relaxed text-[#6E6E6E]">
                  {evalAt !== null
                    ? `Evaluated at ${fmtUtcClock(new Date(evalAt))} UTC against the indexer snapshot — the same fail-closed evaluation the Graveyard renders, re-run at click time.`
                    : "Evaluated against the indexer snapshot."}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  {evalCriteria.map((c) => (
                    <ToneBadge key={c.id} tone={criterionTone(c.state)}>
                      {c.id} {c.state}
                    </ToneBadge>
                  ))}
                </div>
                <p className="rounded-lg border border-black/[0.09] bg-[#F7F7F7] px-3 py-2.5 text-[12px] leading-relaxed text-[#6E6E6E]">
                  This is the console&apos;s snapshot-side evaluation only. The on-chain{" "}
                  <span className="font-mono text-[#4A4A4A]">evaluate_pool_phase_1/2</span> requires a fresh
                  oracle-signed attestation valid within the ~512-slot SlotHashes window — a browser cannot produce one
                  (the 6024–6029 error family exists for exactly this). The documented path is the indexer&apos;s{" "}
                  <span className="font-mono text-[#4A4A4A]">EvidenceBundle</span> and the salvor fleet&apos;s pipeline.
                  Nothing was submitted; nothing was queued.
                </p>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function Row({
  k,
  v,
  tone,
  strong,
}: {
  k: string;
  v: string;
  tone?: string;
  strong?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-[#7A7A7A]">{k}</span>
      <span
        className={cn(
          "tabular-nums",
          strong ? "font-semibold" : "font-normal",
          tone ?? "text-[#191919]",
        )}
      >
        {v}
      </span>
    </div>
  );
}

function SheetSectionTitle({
  icon: Icon,
  children,
}: {
  icon: React.ElementType;
  children: React.ReactNode;
}) {
  return (
    <h3 className="mb-2.5 flex items-center gap-2 text-[13px] font-semibold uppercase tracking-wider text-[#4A4A4A]">
      <Icon className="h-4 w-4 text-[#1F5138]" />
      {children}
    </h3>
  );
}

const STEPS: { id: string; label: string }[] = [
  { id: "discovered", label: "Discovered" },
  { id: "phase1", label: "Phase 1 · anchor" },
  { id: "epochs", label: "Epoch gap" },
  { id: "certified", label: "Certified" },
  { id: "salvaged", label: "Settled" },
];

function stepIndex(pool: Pool): number {
  switch (pool.state) {
    case "discovered":
    case "filtered-out":
      return 0;
    case "waiting-epochs":
      return 2;
    case "certification-ready":
      return 2;
    case "certified":
      return 3;
    case "salvaged":
      return 4;
    default:
      return pool.anchorEpoch !== null ? 1 : 0;
  }
}

function LifecycleStepper({ state, anchorEpoch }: { state: PoolState; anchorEpoch: number | null }) {
  const idx = stepIndex({ state, anchorEpoch } as Pool);
  const failed = state === "filtered-out" || state === "evaluated-ineligible";
  return (
    <ol className="flex items-stretch gap-1.5">
      {STEPS.map((s, i) => {
        const done = !failed && i <= idx;
        const current = !failed && i === idx && state !== "salvaged";
        return (
          <li key={s.id} className="min-w-0 flex-1">
            <div
              className={cn(
                "h-1.5 rounded-full transition-colors",
                failed && i === 1
                  ? "bg-[#8C2323]"
                  : done
                    ? "bg-gradient-to-r from-[#191919] to-[#7A7A7A]"
                    : "bg-[#EFEFEF]",
              )}
            />
            <p
              className={cn(
                "mt-1.5 truncate text-center text-[11px] leading-tight",
                current ? "font-semibold text-[#1F5138]" : done ? "text-[#4A4A4A]" : "text-[#8A8A8A]",
              )}
            >
              {failed && i === 1 ? "rejected" : s.label}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
