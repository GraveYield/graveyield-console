"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NAV, Shell, type ViewId } from "@/components/gy/shell";
import { Overview } from "@/components/gy/overview";
import { Graveyard } from "@/components/gy/graveyard";
import { Fleet } from "@/components/gy/fleet";
import { Claims } from "@/components/gy/claims";
import { Watchlist } from "@/components/gy/watchlist";
import { Protocol, type IndexerHealthSummary } from "@/components/gy/protocol";
import {
  EVENT_GENERATOR,
  INITIAL_EVENTS,
  resolvePools,
} from "@/lib/gy/data";
import { snapshotPools, type ConsoleSnapshot } from "@/lib/gy/snapshotContract";
import {
  hydrateTransportPayload,
  resolveDisplayPayload,
  type SnapshotTransportPayload,
} from "@/lib/gy/snapshotTransport";
import {
  hydrateClaimsPayload,
  resolveDisplayClaimsPayload,
  type ClaimsTransportPayload,
} from "@/lib/gy/claimsTransport";
import {
  hydrateFleetPayload,
  resolveDisplayFleetPayload,
  type FleetTransportPayload,
} from "@/lib/gy/fleetTransport";
import type { BotEvent, Pool } from "@/lib/gy/types";
import { fmtUtcClock } from "@/lib/gy/format";

export default function GraveYieldConsole() {
  const [view, setView] = useState<ViewId>("overview");
  const [pools, setPools] = useState<Pool[]>(() => resolvePools());
  const [selectedAddr, setSelectedAddr] = useState<string | null>(null);
  const [events, setEvents] = useState<BotEvent[]>(INITIAL_EVENTS);
  const nextId = useRef(INITIAL_EVENTS.length + 1);

  /* Keyboard shortcuts 1–6 for instant section switching (ignored in text inputs). */
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      const match = NAV.find((item) => item.keyHint === e.key);
      if (match) {
        setView(match.id);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  /* Resolve client-relative timestamps (hydration-safe: values are
     stable within a render day; countdowns render post-mount only). */
  useEffect(() => {
    const raf = requestAnimationFrame(() => setPools(resolvePools()));
    return () => cancelAnimationFrame(raf);
  }, []);

  /* P4.1 Step 1 — the Graveyard reads /api/gy/snapshot. Manual refresh
     only: an initial fetch on mount plus the view's explicit Refresh
     button. There is NO polling — the console never implies automatic
     real-time ingestion. The payload is re-validated client-side through
     the same fail-closed parser the server used (hydrateTransportPayload);
     anything that fails is rendered as unavailable, never as data. */
  const [transport, setTransport] = useState<SnapshotTransportPayload | null>(null);
  /* P4.2 (audit D5) — the last good payload stays held when a later refresh
     fails: the view then shows it as "cached" instead of wiping real
     observations because a transport hiccup. Never presented as fresh. */
  const [lastGood, setLastGood] = useState<SnapshotTransportPayload | null>(null);
  const [lastGoodAtUnixMs, setLastGoodAtUnixMs] = useState<number | null>(null);
  const [transportLoading, setTransportLoading] = useState(true);
  const [transportError, setTransportError] = useState<"unreachable" | "malformed" | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const loadSnapshot = useCallback(async () => {
    setRefreshing(true);
    setTransportError(null);
    try {
      const res = await fetch("/api/gy/snapshot", { cache: "no-store" });
      const json: unknown = await res.json();
      const payload = hydrateTransportPayload(json, Date.now());
      setTransport(payload);
      setTransportError(payload === null ? "malformed" : null);
      if (payload !== null && payload.snapshot !== null) {
        setLastGood(payload);
        setLastGoodAtUnixMs(Date.now());
      }
    } catch {
      setTransport(null);
      setTransportError("unreachable");
      // D5: deliberately keep `lastGood` — a failed refresh must not erase
      // the data the operator was just looking at.
    } finally {
      setTransportLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  /* P4.2 (audit D5) — display derivation, applied against the wall clock on
     every render (the fleet feed re-renders the page every few seconds; no
     extra timer, no network). Pure rule, unit-tested in
     __tests__/eligibilityHonesty.test.ts. The raw `transport` is still
     passed to the view for its diagnostics. */
  const display = resolveDisplayPayload(transport, lastGood, Date.now());
  const cachedAtUnixMs =
    display !== null && display.dataState === "cached" ? lastGoodAtUnixMs : null;
  /* One composed sentence for WHY the current view is not a fresh check —
     only meaningful while a cached payload is on screen. */
  const latestFailure =
    transportError === "unreachable"
      ? "the console could not reach /api/gy/snapshot"
      : transportError === "malformed"
        ? "the transport payload failed client-side re-validation (fail-closed)"
        : transport !== null && transport.snapshot === null && transport.reason !== null
          ? transport.reason
          : null;

  const graveyardSnapshot: ConsoleSnapshot | null = display?.snapshot ?? null;

  const graveyardPools = useMemo(
    () => (graveyardSnapshot ? snapshotPools(graveyardSnapshot) : []),
    [graveyardSnapshot],
  );

  /* Streaming fleet feed — the Scout bridge feeding the Monitor.
     (Simulated fixture feed for the Overview view only — the Fleet view
     itself reads the real FLEET_STATE_DIR trails below; neither feed
     auto-polls its transport.) */
  useEffect(() => {
    const t = setInterval(() => {
      const pick = EVENT_GENERATOR[Math.floor(Math.random() * EVENT_GENERATOR.length)];
      const ev: BotEvent = {
        ...pick,
        id: nextId.current++,
        ts: fmtUtcClock(new Date()),
      };
      setEvents((prev) => [...prev.slice(-40), ev]);
    }, 4500);
    return () => clearInterval(t);
  }, []);

  const selected = selectedAddr
    ? (graveyardPools.find((p) => p.address === selectedAddr) ?? null)
    : null;

  /* P4.3 fleet ingestion — the Fleet view reads /api/gy/fleet. Manual
     refresh only (an initial fetch on mount plus the view's explicit
     Refresh button); NO polling. Same discipline as the snapshot
     transport: the payload is re-validated client-side through the same
     fail-closed parsers the server used (hydrateFleetPayload); anything
     that fails is rendered as unavailable, never as data. The simulated
     fixture bots are gone from this view — without a contract-clean trail
     the view honestly withholds fleet data instead of substituting
     fixtures. */
  const [fleetTransport, setFleetTransport] = useState<FleetTransportPayload | null>(null);
  /* D5 semantics — the last good trail stays held when a later refresh
     fails: the view then shows it as "cached" instead of erasing real
     observations. Never presented as fresh. */
  const [fleetLastGood, setFleetLastGood] = useState<FleetTransportPayload | null>(null);
  const [fleetLastGoodAtUnixMs, setFleetLastGoodAtUnixMs] = useState<number | null>(null);
  const [fleetLoading, setFleetLoading] = useState(true);
  const [fleetError, setFleetError] = useState<"unreachable" | "malformed" | null>(null);
  const [fleetRefreshing, setFleetRefreshing] = useState(false);

  const loadFleet = useCallback(async () => {
    setFleetRefreshing(true);
    setFleetError(null);
    try {
      const res = await fetch("/api/gy/fleet", { cache: "no-store" });
      const json: unknown = await res.json();
      const payload = hydrateFleetPayload(json, Date.now());
      setFleetTransport(payload);
      setFleetError(payload === null ? "malformed" : null);
      if (payload !== null && payload.fleet !== null) {
        setFleetLastGood(payload);
        setFleetLastGoodAtUnixMs(Date.now());
      }
    } catch {
      setFleetTransport(null);
      setFleetError("unreachable");
      // D5: deliberately keep `fleetLastGood` — a failed refresh must not
      // erase the trail the operator was just looking at.
    } finally {
      setFleetLoading(false);
      setFleetRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadFleet();
  }, [loadFleet]);

  /* Display derivation against the wall clock on every render — pure
     rule, unit-tested in __tests__/fleetTransport.test.ts. */
  const fleetDisplay = resolveDisplayFleetPayload(fleetTransport, fleetLastGood, Date.now());
  const fleetCachedAtUnixMs =
    fleetDisplay !== null && fleetDisplay.dataState === "cached" ? fleetLastGoodAtUnixMs : null;
  const fleetLatestFailure =
    fleetError === "unreachable"
      ? "the console could not reach /api/gy/fleet"
      : fleetError === "malformed"
        ? "the transport payload failed client-side re-validation (fail-closed)"
        : fleetTransport !== null && fleetTransport.fleet === null && fleetTransport.reason !== null
          ? fleetTransport.reason
          : null;

  /* P4.4 claims ingestion — the LP Claims view reads /api/gy/claims. Manual
     refresh only (initial fetch on mount + the view's Refresh button); NO
     polling. Same discipline as the snapshot/fleet transports: the payload
     is re-validated client-side through the fail-closed envelope gate
     (hydrateClaimsPayload); anything that fails renders as unavailable. The
     wallet query rides as ?wallet= — a connected or explicitly pasted
     address; the route answers only for THAT wallet (privacy). */
  const [claimsTransport, setClaimsTransport] = useState<ClaimsTransportPayload | null>(null);
  const [claimsLastGood, setClaimsLastGood] = useState<ClaimsTransportPayload | null>(null);
  const [claimsLastGoodAtUnixMs, setClaimsLastGoodAtUnixMs] = useState<number | null>(null);
  const [claimsLoading, setClaimsLoading] = useState(true);
  const [claimsError, setClaimsError] = useState<"unreachable" | "malformed" | null>(null);
  const [claimsRefreshing, setClaimsRefreshing] = useState(false);
  const [claimsWallet, setClaimsWallet] = useState<string | null>(null);

  const loadClaims = useCallback(async (wallet: string | null) => {
    setClaimsRefreshing(true);
    setClaimsError(null);
    try {
      const qs = wallet ? `?wallet=${encodeURIComponent(wallet)}` : "";
      const res = await fetch(`/api/gy/claims${qs}`, { cache: "no-store" });
      const json: unknown = await res.json();
      const payload = hydrateClaimsPayload(json, Date.now());
      setClaimsTransport(payload);
      setClaimsError(payload === null ? "malformed" : null);
      if (payload !== null && payload.distribution !== null) {
        setClaimsLastGood(payload);
        setClaimsLastGoodAtUnixMs(Date.now());
      }
    } catch {
      setClaimsTransport(null);
      setClaimsError("unreachable");
      // D5: deliberately keep `claimsLastGood` — a failed refresh must not
      // erase the data the operator was just looking at.
    } finally {
      setClaimsLoading(false);
      setClaimsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadClaims(claimsWallet);
  }, [loadClaims, claimsWallet]);

  /* Display derivation against the wall clock on every render — pure
     rule, unit-tested in __tests__/claimsTransport.test.ts. */
  const claimsDisplay = resolveDisplayClaimsPayload(claimsTransport, claimsLastGood, Date.now());
  const claimsCachedAtUnixMs =
    claimsDisplay !== null && claimsDisplay.dataState === "cached" ? claimsLastGoodAtUnixMs : null;
  const claimsLatestFailure =
    claimsError === "unreachable"
      ? "the console could not reach /api/gy/claims"
      : claimsError === "malformed"
        ? "the transport payload failed client-side re-validation (fail-closed)"
        : claimsTransport !== null && claimsTransport.distribution === null && claimsTransport.reason !== null
          ? claimsTransport.reason
          : null;

  /* P4.5 — indexer health for the Protocol view: the P4.1 transport's own
   * four-state verdict, counts and per-stage failures, from the display
   * payload (falling back to the raw latest check for its diagnostics). */
  const snapshotHealth: IndexerHealthSummary | null = useMemo(() => {
    const p = display ?? transport;
    if (!p) return null;
    const snap = p.snapshot;
    return {
      artifactState: p.artifactState,
      dataState: p.dataState,
      checkedAtUnixMs: p.checkedAtUnixMs,
      ageMs: p.ageMs,
      maxAgeMs: p.maxAgeMs,
      cluster: snap?.cluster ?? null,
      indexerGitHead: snap?.indexerGitHead ?? null,
      counts: snap?.counts ?? null,
      failures: snap?.failures ?? [],
      reason: p.reason,
      sourceKind: p.source.kind,
    };
  }, [display, transport]);

  const navBadges = useMemo(() => {
    const b: Partial<Record<ViewId, number | string>> = {};
    if (graveyardPools.length > 0) b.graveyard = graveyardPools.length;
    const alertCount = fleetDisplay?.fleet?.alerts.length ?? 0;
    if (alertCount > 0) b.fleet = alertCount;
    return b;
  }, [graveyardPools.length, fleetDisplay?.fleet?.alerts.length]);

  return (
    <Shell active={view} onSelect={(v) => setView(v)} badges={navBadges}>
      {view === "overview" && <Overview pools={pools} events={events} onNavigate={setView} />}
      {view === "graveyard" && (
        <Graveyard
          pools={graveyardPools}
          snapshot={graveyardSnapshot}
          transport={display}
          latestTransport={transport}
          cachedAtUnixMs={cachedAtUnixMs}
          latestFailure={latestFailure}
          transportLoading={transportLoading}
          transportError={transportError}
          refreshing={refreshing}
          onRefresh={() => void loadSnapshot()}
          selected={selected}
          onSelect={(p) => setSelectedAddr(p?.address ?? null)}
        />
      )}
      {view === "fleet" && (
        <Fleet
          fleet={fleetDisplay}
          latestTransport={fleetTransport}
          cachedAtUnixMs={fleetCachedAtUnixMs}
          latestFailure={fleetLatestFailure}
          loading={fleetLoading}
          error={fleetError}
          refreshing={fleetRefreshing}
          onRefresh={() => void loadFleet()}
        />
      )}
      {view === "claims" && (
        <Claims
          transport={claimsDisplay}
          latestTransport={claimsTransport}
          cachedAtUnixMs={claimsCachedAtUnixMs}
          latestFailure={claimsLatestFailure}
          loading={claimsLoading}
          error={claimsError}
          refreshing={claimsRefreshing}
          onRefresh={() => void loadClaims(claimsWallet)}
          walletQuery={claimsWallet}
          onWalletQueryChange={setClaimsWallet}
        />
      )}
      {view === "protocol" && <Protocol snapshotHealth={snapshotHealth} />}
      {view === "watchlist" && <Watchlist />}
    </Shell>
  );
}
