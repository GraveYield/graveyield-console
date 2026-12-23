"use client";

// D6-5 — the Console Salvor watchlist view (GY-D6-SPEC-002 v1.16-draft
// §14.2, §14.3, §16.2 row 9).
//
// What this view renders, and the honesty rules it enforces:
//   * The §14.2 display for every monitored wallet: the D6 classification,
//     the TWO evidence dimensions separately (claim evidence with its
//     commitment / provider / slot context; artifact reconciliation with
//     its digest, status and D5-gate posture), the inventory version and
//     digest, machine-readable reasons, and an explicit "as of" stamp.
//   * The six display conditions are never conflated: claimed,
//     confirmed-unclaimed, unverified, unavailable, stale, not-yet-indexed
//     (pure derivation in d6/watchlistDisplay.ts, unit-tested).
//   * A detected claim is NEVER hidden or downgraded (§14.3): a claimed row
//     renders at full critical styling with its ClaimRecord evidence even
//     when artifact reconciliation is unavailable / stale / corrupt /
//     mismatched / d5-gated — those conditions render a SEPARATE
//     degraded-reconciliation banner naming the reason.
//   * Suppression copy (§16.2 row 9): the view states plainly that claim
//     preparation is disabled Console-side for governed wallets and that
//     this is NOT on-chain enforcement — suppression never claims
//     prevention.
//   * Data discipline: manual refresh only (initial fetch on mount + the
//     Refresh button), no polling, no caching beyond the held last-good
//     payload which is ALWAYS presented as cached ("as of" + stale badge),
//     never as current. Machine acknowledgment and human acknowledgment
//     are rendered as the DISTINCT fields the D6-4 API serves them as.

import { useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { CopyChip, FailClosedPanel, FaultBeaconIcon, SectionHead, SkeletonBlock, ToneBadge, ViewfinderReticleIcon, type Tone } from "./widgets";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  WATCHLIST_SUPPRESSION_COPY,
  deriveWatchlistSnapshotDisplay,
  type WatchlistWalletDisplay,
} from "@/lib/gy/d6/watchlistDisplay";
import type {
  D6WatchlistClaimEvidence,
  D6WatchlistReconciliationEvidence,
  D6WatchlistSnapshot,
} from "@/lib/gy/d6/watchlist";

const STATE_META: Record<string, { label: string; tone: Tone }> = {
  claimed: { label: "CLAIMED — on-chain claim record", tone: "bad" },
  "confirmed-unclaimed": { label: "confirmed-unclaimed", tone: "ok" },
  "wallet-without-leaf": { label: "wallet-without-leaf", tone: "muted" },
  unverified: { label: "unverified", tone: "warn" },
  unavailable: { label: "unavailable", tone: "warn" },
  stale: { label: "stale — beyond display freshness budget", tone: "warn" },
  "not-yet-indexed": { label: "not-yet-indexed", tone: "muted" },
};

const PRIORITY_TONE: Record<string, Tone> = {
  critical: "bad",
  high: "warn",
  warning: "warn",
  info: "info",
};

interface UnavailableEnvelope {
  status: "unavailable";
  reason: string;
}

type WatchlistResponse = D6WatchlistSnapshot | UnavailableEnvelope;

function isUnavailable(r: WatchlistResponse): r is UnavailableEnvelope {
  return (r as UnavailableEnvelope).status === "unavailable";
}

function shortDigest(d: string | null): string {
  if (d === null) return "—";
  return d.length > 16 ? `${d.slice(0, 8)}…${d.slice(-4)}` : d;
}

function shortAddr(a: string): string {
  return a.length > 14 ? `${a.slice(0, 6)}…${a.slice(-6)}` : a;
}

function FactRow({ label, value, mono = true }: { label: string; value: React.ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <span className="font-mono text-[11.5px] uppercase tracking-[0.06em] text-[#66666D]">{label}</span>
      <span className={cn("text-right text-[13px] text-[#3A3A40]", mono && "font-mono tabular-nums")}>{value}</span>
    </div>
  );
}

function WalletCard({
  w,
  claimEvidence,
  reconciliation,
  pointerTag,
}: {
  w: WatchlistWalletDisplay;
  claimEvidence: D6WatchlistClaimEvidence | null;
  reconciliation: D6WatchlistReconciliationEvidence | null;
  /** The run-level stable-pointer tag (§14.2) — null when not recorded. */
  pointerTag: string | null;
}) {
  const meta = STATE_META[w.displayState] ?? STATE_META["unavailable"]!;
  return (
    <Card
      className={cn(
        w.displayState === "claimed" && "border border-[#8C2323]/30 bg-[#FBF2F2]",
      )}
    >
      <CardContent className="space-y-3.5 p-6">
        <div className="flex flex-wrap items-center gap-2">
          <ToneBadge tone={meta.tone} dot>
            {meta.label}
          </ToneBadge>
          {w.provisional && <ToneBadge tone="warn">provisional — awaiting authoritative confirmation</ToneBadge>}
          {w.authoritative && <ToneBadge tone="info">authoritative</ToneBadge>}
          {w.stale && <ToneBadge tone="warn">stale</ToneBadge>}
          {w.disagreement && <ToneBadge tone="warn">provider disagreement</ToneBadge>}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CopyChip text={w.wallet} className="text-[12.5px] font-medium text-[#121214]" />
          {/* §14.2: the explicit "as of" stamp — never silently current. */}
          <span className="font-mono text-[12px] text-[#66666D]">
            as of {w.asOf === "" ? "—" : new Date(w.asOf).toISOString().replace("T", " ").slice(0, 19) + "Z"}
          </span>
        </div>

        {/* §14.3: the degraded-reconciliation banner — NEXT TO the fully-styled
            claim, never instead of it. */}
        {w.degradedReconciliation !== null && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-[#7A5210]/25 bg-[#FAF6EE] p-3.5 text-[13px] text-[#7A5210]">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{w.degradedReconciliation}</span>
          </div>
        )}

        <div className="grid gap-3.5 lg:grid-cols-2">
          {/* Dimension 1 — claim evidence (§14.2), with the ClaimRecord's OWN
              fields rendered PROMINENTLY on claimed rows (§14.1 item 3 —
              finding-3 remediation): slot, timestamp, amount. The governing
              context slot is context, never a substitute for this evidence. */}
          <div
            className={cn(
              "rounded-2xl border p-4",
              w.displayState === "claimed" ? "border-[#8C2323]/30 bg-[#FBF2F2]" : "border-black/[0.07] bg-[#F6F6F4]",
            )}
          >
            <div className="mb-2 font-mono text-[11.5px] font-semibold uppercase tracking-wide text-[#525258]">
              claim evidence (dimension 1) — {w.claimEvidence ?? "—"}
            </div>
            <FactRow label="claim record PDA" value={claimEvidence?.claimRecordPda ?? "—"} />
            <FactRow
              label="claimed at slot (record)"
              value={claimEvidence?.claimedAtSlot ?? "—"}
            />
            <FactRow
              label="claimed at time (record)"
              value={claimEvidence?.claimedAtTs !== null && claimEvidence?.claimedAtTs !== undefined
                ? new Date(Number(claimEvidence.claimedAtTs) * 1000).toISOString().replace("T", " ").slice(0, 19) + "Z"
                : "—"}
            />
            <FactRow
              label="claimed amount (record)"
              value={claimEvidence?.claimRecordAmountLamports !== null && claimEvidence?.claimRecordAmountLamports !== undefined
                ? `${claimEvidence.claimRecordAmountLamports} lamports`
                : "—"}
            />
            <FactRow label="record LP balance (snapshot)" value={claimEvidence?.claimRecordLpBalanceAtSnapshot ?? "—"} />
            <FactRow label="provider" value={claimEvidence?.providerId ?? "—"} />
            <FactRow label="commitment" value={claimEvidence?.commitment ?? "—"} />
            <FactRow label="evidence class" value={claimEvidence?.evidenceClass ?? "—"} />
            <FactRow label="governing context slot" value={w.governingContextSlot ?? "—"} />
            {claimEvidence?.recordAnomaly && (
              <p className="mt-2 text-[12px] leading-relaxed text-[#7A5210]">
                record anomaly: {claimEvidence.recordAnomalyDetail ?? "flagged"}
              </p>
            )}
          </div>
          {/* Dimension 2 — artifact reconciliation (§14.2): state, reason, and
              the digest / pointer tag / D5-gate triple. */}
          <div className="rounded-2xl border border-black/[0.07] bg-[#F6F6F4] p-4">
            <div className="mb-2 font-mono text-[11.5px] font-semibold uppercase tracking-wide text-[#525258]">
              artifact reconciliation (dimension 2)
            </div>
            <FactRow label="state" value={w.artifactReconciliation ?? "—"} />
            <FactRow label="reason" value={w.reasonCode ?? "—"} />
            <FactRow label="artifact digest" value={shortDigest(reconciliation?.artifactSha256 ?? null)} />
            <FactRow
              label="pointer tag"
              value={
                reconciliation !== null && reconciliation.artifactSha256 === null
                  ? "n/a (no artifact identity)"
                  : (pointerTag ?? "not recorded this run")
              }
            />
            <FactRow label="leaf present" value={reconciliation?.leafPresent === null || reconciliation?.leafPresent === undefined ? "—" : reconciliation.leafPresent ? "yes" : "no"} />
          </div>
        </div>
        {w.reasonDetail !== null && (
          <p className="text-[12.5px] leading-relaxed text-[#525258]">{w.reasonDetail}</p>
        )}
      </CardContent>
    </Card>
  );
}

export function Watchlist() {
  const [snapshot, setSnapshot] = useState<D6WatchlistSnapshot | null>(null);
  const [unavailableReason, setUnavailableReason] = useState<string | null>(null);
  const [error, setError] = useState<"unreachable" | "malformed" | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [lookup, setLookup] = useState("");

  const load = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    try {
      const res = await fetch("/api/gy/d6/watchlist", { cache: "no-store" });
      const json: unknown = await res.json();
      if (typeof json !== "object" || json === null || !("status" in (json as Record<string, unknown>))) {
        setUnavailableReason(null);
        setSnapshot(null);
        setError("malformed");
        return;
      }
      const r = json as WatchlistResponse;
      if (isUnavailable(r)) {
        setUnavailableReason(r.reason);
        setSnapshot(null);
      } else {
        setUnavailableReason(null);
        setSnapshot(r);
      }
      setError(null);
    } catch {
      // Keep the last good snapshot on screen — it stays labeled with its
      // own "as of" stamps; a failed refresh never masquerades as fresh.
      setError("unreachable");
    } finally {
      setLoadedOnce(true);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const display = snapshot !== null ? deriveWatchlistSnapshotDisplay(snapshot, Date.now()) : null;
  const lookupTrim = lookup.trim();
  const lookupRow =
    lookupTrim !== "" && snapshot !== null
      ? (display?.wallets.find((w) => w.wallet === lookupTrim) ?? null)
      : undefined; // undefined = nothing typed; null = typed but absent

  const showTopRefresh = loadedOnce && error === null && unavailableReason === null && snapshot !== null;

  return (
    <div className="animate-fade-up space-y-6">
      <SectionHead
        kicker="05 · D6 NO-CLAIM MONITORING"
        title="Salvor Watchlist."
        accent="Governance & compliance telemetry."
        subtitle="Read-only Salvor LP-holder no-claim monitoring (D6). Claim preparation is disabled Console-side for governed wallets — this is a monitoring view, not a claim surface."
        right={
          showTopRefresh ? (
            <Button onClick={() => void load()} disabled={refreshing} size="sm" variant="outline">
              <RefreshCw className={cn("size-3.5", refreshing && "animate-spin")} aria-hidden />
              Refresh
            </Button>
          ) : undefined
        }
      />

      {/* §16.2 row 9 copy contract: suppression is NEVER prevention. */}
      <div className="flex items-start gap-3 rounded-2xl border border-black/[0.08] bg-white px-4 py-3.5 text-[13.5px] leading-relaxed text-[#3A3A40] shadow-[0_1px_4px_rgba(0,0,0,0.04)] dark:border-white/[0.08] dark:bg-[#151619] dark:text-[#D4D4D8]">
        <FaultBeaconIcon className="mt-0.5 size-4 shrink-0 text-[#525258]" aria-hidden />
        <span>{WATCHLIST_SUPPRESSION_COPY}</span>
      </div>

      {!loadedOnce && (
        <div className="space-y-4" aria-label="Loading watchlist">
          <SkeletonBlock className="h-36 w-full rounded-[22px]" />
          <SkeletonBlock className="h-28 w-full rounded-[22px]" />
        </div>
      )}

      {loadedOnce && error === "unreachable" && (
        <FailClosedPanel
          icon={ViewfinderReticleIcon}
          badgeTone="bad"
          badgeLabel="watchlist unreachable"
          title="Could not reach the D6 watchlist endpoint"
          description={
            snapshot !== null
              ? "The console could not reach /api/gy/d6/watchlist — the last loaded data remains on screen, labeled with its own as-of stamps (cached, not current)."
              : "The console could not reach /api/gy/d6/watchlist. Monitoring states are withheld fail-closed."
          }
          refreshing={refreshing}
          onRefresh={() => void load()}
          refreshAriaLabel="Retry watchlist lookup"
        />
      )}
      {loadedOnce && error === "malformed" && (
        <FailClosedPanel
          icon={ViewfinderReticleIcon}
          badgeTone="bad"
          badgeLabel="payload rejected"
          title="Watchlist response failed validation"
          description="The watchlist response failed client-side validation (fail-closed) — nothing is rendered as data."
          refreshing={refreshing}
          onRefresh={() => void load()}
          refreshAriaLabel="Retry watchlist lookup"
        />
      )}
      {loadedOnce && error === null && unavailableReason !== null && (
        <FailClosedPanel
          icon={ViewfinderReticleIcon}
          badgeTone="warn"
          badgeLabel="watchlist unavailable"
          title="No D6 monitoring store is currently configured"
          description="No monitoring results or alert history can be served until a D6 PostgreSQL store is connected — fail-closed, nothing is invented."
          refreshing={refreshing}
          onRefresh={() => void load()}
          refreshAriaLabel="Refresh watchlist"
          diagnostics={
            <p>
              <span className="text-[#66666D]">reason: </span>
              {unavailableReason}
            </p>
          }
        />
      )}
      {loadedOnce && error === null && unavailableReason === null && snapshot !== null && display !== null && (
        <>
          {display.status === "empty" && (
            <Card>
              <CardContent className="p-6 text-[14px] leading-relaxed text-[#525258]">
                No monitoring results yet — the D6 store is reachable but no run has recorded classifications or
                alerts. Nothing is invented here: states appear after the first monitoring run persists them.
              </CardContent>
            </Card>
          )}
          {display.status === "available" && (
            <>
              {/* Run + inventory summary (§14.2). */}
              {snapshot.latestRun !== null && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex flex-wrap items-center gap-2">
                      Latest monitoring run
                      <ToneBadge tone={snapshot.latestRun.outcome === "completed" ? "ok" : "warn"} dot>
                        {snapshot.latestRun.outcome}
                      </ToneBadge>
                      {display.latestRunStale && <ToneBadge tone="warn">stale</ToneBadge>}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-1">
                    <FactRow label="run id" value={shortDigest(snapshot.latestRun.runId)} />
                    <FactRow
                      label="as of"
                      value={new Date(snapshot.latestRun.startedAt).toISOString().replace("T", " ").slice(0, 19) + "Z"}
                    />
                    <FactRow label="cluster" value={snapshot.latestRun.cluster ?? "—"} />
                    <FactRow label="inventory status" value={snapshot.latestRun.inventoryStatus ?? "—"} />
                    <FactRow label="inventory digest" value={shortDigest(snapshot.latestRun.inventoryId)} />
                    {snapshot.inventoryVersion !== null && (
                      <FactRow
                        label="inventory version"
                        value={`v${snapshot.inventoryVersion.version} · ${snapshot.inventoryVersion.walletCount} wallets · approver ${snapshot.inventoryVersion.approverLogin}${snapshot.inventoryVersion.signatureVerified ? " (verified commit)" : " (UNVERIFIED commit)"}`}
                      />
                    )}
                    <FactRow label="artifact status" value={snapshot.latestRun.artifactStatus ?? "—"} />
                    <FactRow label="artifact digest" value={shortDigest(snapshot.latestRun.artifactSha256)} />
                    <FactRow
                      label="pointer tag"
                      value={
                        snapshot.latestRun.artifactSha256 === null
                          ? "n/a (no artifact identity)"
                          : (snapshot.latestRun.artifactPointerTag ?? "not recorded this run")
                      }
                    />
                    <FactRow
                      label="D5 gate"
                      value={snapshot.latestRun.d5AcceptanceRef ?? "pending owner acceptance reference (§11.5)"}
                    />
                    <FactRow label="freshness assurance" value={snapshot.latestRun.freshnessAssurance ?? "—"} />
                  </CardContent>
                </Card>
              )}

              {display.notices.length > 0 && (
                <div className="space-y-1.5">
                  {display.notices.map((n) => (
                    <p key={n} className="rounded-xl border border-[#7A5210]/22 bg-[#FAF6EE] p-3 text-[11.5px] leading-relaxed text-[#7A5210]">
                      {n}
                    </p>
                  ))}
                </div>
              )}

              {/* Wallets (§14.2 display, §14.3 claim prominence). */}
              <div className="space-y-3.5">
                {display.wallets.map((w) => {
                  const raw = snapshot.wallets.find((e) => e.wallet === w.wallet) ?? null;
                  return (
                    <WalletCard
                      key={w.wallet}
                      w={w}
                      claimEvidence={raw?.claimEvidenceObservation ?? null}
                      reconciliation={raw?.reconciliationObservation ?? null}
                      pointerTag={snapshot.latestRun?.artifactPointerTag ?? null}
                    />
                  );
                })}
              </div>
            </>
          )}
        </>
      )}

      {/* Wallet lookup — scope-honest (§8.6 Case C). */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2.5">
            <ViewfinderReticleIcon className="h-[18px] w-[18px] text-[#3A3A40]" />
            Wallet lookup
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Input
            value={lookup}
            onChange={(e) => setLookup(e.target.value)}
            placeholder="Paste a wallet address to check its watchlist row"
            className="bg-[#F6F6F4] font-mono text-[13px]"
          />
          {lookupRow === null && (
            <p className="text-[13px] leading-relaxed text-[#525258]">
              <ToneBadge tone="muted" dot>
                {STATE_META["not-yet-indexed"]!.label}
              </ToneBadge>{" "}
              No watchlist row exists for this wallet. Wallets never included in an approved inventory are outside D6
              observation scope entirely (§8.6 Case C): no classification, coverage claim, or suppression claim is
              made for them.
            </p>
          )}
          {lookupRow !== null && lookupRow !== undefined && (
            <div className="text-[13px] text-[#525258]">
              Matching watchlist row is shown above ({shortAddr(lookupRow.wallet)})
            </div>
          )}
        </CardContent>
      </Card>

      {/* Alerts (D6-4 audit surface; machine vs human ack DISTINCT). */}
      {snapshot !== null && snapshot.alerts.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Alerts ({snapshot.alerts.length} most recent)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {snapshot.alerts.slice(0, 20).map((a) => (
              <div key={a.alertId} className="rounded-xl border border-black/[0.08] bg-[#FAFAFA] p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <ToneBadge tone={PRIORITY_TONE[a.priority] ?? "muted"} dot>
                    {a.priority}
                  </ToneBadge>
                  <span className="font-mono text-[11px] text-[#6E6E6E]">{a.kind}</span>
                  {a.escalated && <ToneBadge tone="warn">escalated</ToneBadge>}
                  <span className="ml-auto font-mono text-[11px] text-[#7A7A7A]">
                    {new Date(a.createdAt).toISOString().replace("T", " ").slice(0, 19) + "Z"}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#4A4A4A]">{a.message}</p>
                <div className="mt-1.5 font-mono text-[11px] text-[#7A7A7A]">
                  delivery: {a.deliveryStatus}
                  {a.deliveryState !== null && ` (state: ${a.deliveryState})`} · machine ack: {a.deliveryAckKind ?? "none"}
                  {a.acknowledgedBy !== null && a.acknowledgedAt !== null
                    ? ` · HUMAN ack by ${a.acknowledgedBy}`
                    : " · human ack: none"}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Recent transitions. */}
      {snapshot !== null && snapshot.recentTransitions.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Recent state transitions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5">
            {snapshot.recentTransitions.slice(0, 10).map((t, i) => (
              <div key={`${t.wallet}-${t.occurredAt}-${i}`} className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg border border-black/[0.07] bg-[#FAFAFA] px-3 py-2 text-xs">
                <span className="font-mono text-[#4A4A4A]">{shortAddr(t.wallet)}</span>
                <span className="text-[#6E6E6E]">
                  {t.prevClassification ?? "∅"} → <span className={t.newClassification === "claimed" ? "font-medium text-[#8C2323]" : "font-medium text-[#191919]"}>{t.newClassification}</span>
                </span>
                <span className="font-mono text-[11px] text-[#7A7A7A]">
                  {new Date(t.occurredAt).toISOString().replace("T", " ").slice(0, 19) + "Z"}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {snapshot !== null && (
        <p className="font-mono text-[11px] text-[#8A8A8A]">
          watchlist snapshot generated at{" "}
          {new Date(snapshot.generatedAt).toISOString().replace("T", " ").slice(0, 19) + "Z"} · read-only data API ·
          no polling (manual refresh only)
        </p>
      )}
    </div>
  );
}
