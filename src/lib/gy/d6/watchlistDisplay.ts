// D6-5 — watchlist DISPLAY derivation (GY-D6-SPEC-002 v1.16-draft §14.2,
// §14.3, §8.6 decision matrix).
//
// PURE display rules — no I/O, no React, no store. The Console watchlist
// component (src/components/gy/watchlist.tsx) consumes these functions so
// the §14.2/§14.3 display contract is unit-testable exactly like the other
// transport-display derivations (snapshotTransport, claimsTransport, fleet).
//
// The contract this module enforces:
//   * Six honest conditions, never conflated (§14.2): claimed,
//     confirmed-unclaimed, unverified, unavailable, stale, not-yet-indexed.
//   * A detected claim is NEVER downgraded by a degraded reconciliation
//     (§14.3/§8.6 row 5): claimed stays claimed at full critical styling
//     with a separate degraded-reconciliation banner naming the artifact
//     reason — never rendered as unverified/unknown/held back. Staleness
//     likewise never relabels a claimed row: it adds an "as of" badge and
//     keeps the claim prominent (a stale claim is still a happened fact).
//   * Stale cached data is never represented as current authoritative state
//     (§14.2): every wallet display carries an explicit "as of" stamp, and
//     a classification older than the display freshness budget is flagged
//     stale (3× the D6-OD-2 5-minute cadence).
//   * Machine-readable reasons ride through verbatim (§8.5): reasonCode /
//     reasonDetail are never paraphrased into prose-only.
//   * Scope honesty (§8.6 Case C): a wallet with no watchlist row is
//     reported as not-yet-indexed / outside the observed scope — no
//     classification, coverage claim, or suppression claim is invented for
//     it.

import type {
  D6WatchlistEntry,
  D6WatchlistSnapshot,
} from "./watchlist";

/**
 * Display freshness budget: 3× the D6-OD-2 approved 5-minute cadence. A
 * classification older than this is DISPLAYED as stale (with its "as of"
 * stamp) — this is a presentation-level honesty bound, not a new
 * operational policy; the monitor's own freshness/lag machinery (§9.3,
 * §12.1) is unchanged.
 */
export const WATCHLIST_DISPLAY_STALE_MS = 15 * 60_000;

/** The six §14.2 display conditions. */
export type WatchlistDisplayState =
  | "claimed"
  | "confirmed-unclaimed"
  | "wallet-without-leaf"
  | "unverified"
  | "unavailable"
  | "stale"
  | "not-yet-indexed";

/** Reconciliation conditions that degrade (but never hide) a claim (§8.6 row 5). */
const DEGRADED_RECONCILIATION = new Set(["unavailable", "stale", "corrupt", "mismatch", "d5-gated"]);

/**
 * The §14.1 item 3 / §14.3 degraded-reconciliation sentence — the banner
 * text shown NEXT TO a fully-styled confirmed claim when artifact
 * reconciliation is degraded. The claim is never downgraded; the banner
 * explains the degraded dimension separately.
 */
export function describeReconciliationDegraded(
  entry: Pick<D6WatchlistEntry, "artifactReconciliation" | "reasonCode" | "reasonDetail">,
): string | null {
  const ar = entry.artifactReconciliation;
  if (ar === null || !DEGRADED_RECONCILIATION.has(ar)) return null;
  const reasonPart = entry.reasonCode !== null ? ` (reason: ${entry.reasonCode})` : "";
  return `claim evidence confirmed from chain; artifact reconciliation ${ar}${reasonPart}`;
}

/** D6-5 suppression copy (§14.1/§16.2 row 9): suppression is NEVER prevention. */
export const WATCHLIST_SUPPRESSION_COPY =
  "Governed Salvor watchlist wallets have claim preparation disabled Console-side (P2 monitoring policy). This is a Console-side control, not on-chain enforcement — a direct on-chain claim is still possible and is detected and alerted by the monitor.";

export interface WatchlistWalletDisplay {
  wallet: string;
  /** The §14.2 display condition — see the module contract above. */
  displayState: WatchlistDisplayState;
  /** The underlying persisted classification, kept visible under the display state. */
  classification: string | null;
  authoritative: boolean;
  /** Provisional = awaiting authoritative confirmation (§12.5) — never authoritative. */
  provisional: boolean;
  /** Beyond the display freshness budget — "as of" badge, never silently current. */
  stale: boolean;
  /** Explicit "as of" ISO stamp (§14.2) — always present. */
  asOf: string;
  asOfUnixMs: number;
  claimEvidence: string | null;
  artifactReconciliation: string | null;
  /** §14.3: the degraded-reconciliation banner text; null when not degraded. */
  degradedReconciliation: string | null;
  /** §8.5 machine reasons, verbatim. */
  reasonCode: string | null;
  reasonDetail: string | null;
  disagreement: boolean;
  governingContextSlot: string | null;
  runId: string;
}

function isoToUnixMs(iso: string): number {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
}

/**
 * Derive the display view of ONE watchlist row (pure).
 *
 * Rules:
 *   - claimed keeps its state under ANY reconciliation condition and ANY
 *     staleness (never downgraded — §14.3); degradation and staleness are
 *     carried as separate flags/banner.
 *   - confirmed-unclaimed / wallet-without-leaf / unverified older than the
 *     display budget render as `stale` (with the classification kept in
 *     `classification`) — stale cached state is never shown as current.
 *   - a row with no classification is `unavailable` (fail-closed display).
 */
export function deriveWatchlistWalletDisplay(entry: D6WatchlistEntry, nowMs: number): WatchlistWalletDisplay {
  const composedMs = isoToUnixMs(entry.composedAt);
  const stale = composedMs > 0 && nowMs - composedMs > WATCHLIST_DISPLAY_STALE_MS;
  const degradedReconciliation =
    entry.classification === "claimed" ? describeReconciliationDegraded(entry) : null;

  let displayState: WatchlistDisplayState;
  switch (entry.classification) {
    case "claimed":
      // Never downgraded by staleness or degraded reconciliation (§14.3).
      displayState = "claimed";
      break;
    case "confirmed-unclaimed":
    case "wallet-without-leaf":
    case "unverified":
      displayState = stale ? "stale" : (entry.classification as WatchlistDisplayState);
      break;
    default:
      displayState = "unavailable";
  }

  return {
    wallet: entry.wallet,
    displayState,
    classification: entry.classification,
    authoritative: entry.authoritative,
    provisional: !entry.authoritative,
    stale,
    asOf: entry.composedAt,
    asOfUnixMs: composedMs,
    claimEvidence: entry.claimEvidence,
    artifactReconciliation: entry.artifactReconciliation,
    degradedReconciliation,
    reasonCode: entry.reasonCode,
    reasonDetail: entry.reasonDetail,
    disagreement: entry.disagreement,
    governingContextSlot: entry.governingContextSlot,
    runId: entry.runId,
  };
}

export interface WatchlistSnapshotDisplay {
  /** available | empty | unavailable — the honest envelope, passed through. */
  status: "available" | "empty";
  /** Explicit "as of" for the whole view (the reader's generatedAt). */
  generatedAt: string;
  /** The latest run's started_at — null when no run has ever completed. */
  latestRunAsOf: string | null;
  /** True when the latest run itself is beyond the display freshness budget. */
  latestRunStale: boolean;
  wallets: WatchlistWalletDisplay[];
  /** Machine-readable view-level disclosures (run-level degradation etc.). */
  notices: string[];
}

/**
 * Derive the display view of a watchlist snapshot (pure). The caller passes
 * `snapshot: null` (or the route's unavailable envelope) when the data API
 * is unreachable — the UI then renders its own honest unavailable state and
 * this function is not used.
 */
export function deriveWatchlistSnapshotDisplay(
  snapshot: D6WatchlistSnapshot,
  nowMs: number,
): WatchlistSnapshotDisplay {
  const wallets = snapshot.wallets.map((w) => deriveWatchlistWalletDisplay(w, nowMs));

  const latestRunAsOf = snapshot.latestRun?.startedAt ?? null;
  const latestRunStale =
    latestRunAsOf !== null && nowMs - isoToUnixMs(latestRunAsOf) > WATCHLIST_DISPLAY_STALE_MS;

  const notices: string[] = [];
  const run = snapshot.latestRun;
  if (run !== null) {
    if (run.outcome !== "completed") {
      notices.push(`latest monitoring run outcome: ${run.outcome} — classifications may be absent or degraded (fail-closed display)`);
    }
    if (run.inventoryStatus !== "approved") {
      notices.push(
        `latest run inventory status: ${run.inventoryStatus ?? "missing"} — without a verifiably approved inventory no complete-coverage claim is made (§7.4)`,
      );
    }
    if (run.artifactStatus === "d5-gated") {
      notices.push(
        "artifact reconciliation is d5-gated: the D5 operational-acceptance gate is unsatisfied, so confirmed-unclaimed is unreachable (§11.5) — claim detection is unaffected",
      );
    }
  }

  return {
    status: snapshot.status,
    generatedAt: snapshot.generatedAt,
    latestRunAsOf,
    latestRunStale,
    wallets,
    notices,
  };
}
