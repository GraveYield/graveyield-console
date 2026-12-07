// /api/gy/d6/watchlist — D6-4 READ-ONLY watchlist data API
// (GY-D6-SPEC-002 v1.16-draft §18.1 PR 5 "watchlist data API"; §14; §15.1).
//
// Serves the monitoring results (latest classification per wallet) and the
// alert history (§13.2 d6_alerts with the delivery/ack/escalation audit
// columns) from the D6 PostgreSQL store. GET only, no caching, no chain
// reads, no mutation, no suppression logic (suppression is D6-5 and is
// deliberately not built here).
//
// FAIL-CLOSED envelope: without GY_D6_DATABASE_URL the route answers with an
// explicit `unavailable` status and the reason — it never fabricates data or
// claims coverage. The data lives in the JSON payload, not the HTTP status:
// every outcome answers 200 so the envelope stays the single diagnostic
// surface (consistent with the claims route contract).
//
// HONESTY: each alert row carries BOTH machine delivery acknowledgment
// (delivery_ack_kind/delivered_at) AND human acknowledgment
// (acknowledged_by/acknowledged_at) as distinct fields. Machine acceptance is
// never merged with, or rendered as, human acknowledgment (§12.8; D6-A-15.14).

import { createD6Store } from "@/lib/gy/d6/store";
import { createD6WatchlistReader } from "@/lib/gy/d6/watchlist";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(): Promise<Response> {
  const databaseUrl = process.env.GY_D6_DATABASE_URL?.trim() ?? "";
  if (!databaseUrl) {
    return Response.json(
      {
        status: "unavailable",
        reason:
          "GY_D6_DATABASE_URL is not configured: no D6 store exists, so no monitoring results or alert history can be served (fail closed — nothing is invented)",
        disclosures: [
          "D6 monitoring data lives ONLY in PostgreSQL (§13.1, D6-OD-8); local files, process memory, and per-instance storage are rejected",
        ],
        latestRun: null,
        wallets: [],
        alerts: [],
        recentTransitions: [],
      },
      { status: 200, headers: { "cache-control": "no-store" } },
    );
  }

  try {
    const store = createD6Store(databaseUrl, { maxConnections: 2 });
    const reader = createD6WatchlistReader(store.sql);
    try {
      const snapshot = await reader.snapshot();
      return Response.json(snapshot, { status: 200, headers: { "cache-control": "no-store" } });
    } finally {
      await store.close().catch(() => {});
    }
  } catch (e) {
    // A store read failure is an explicit envelope state, never fabricated
    // data and never a silent empty answer. Log the raw driver error server-
    // side only so database host/role/schema details are never leaked publicly.
    console.error(`[gy/d6/watchlist] D6 store read failed: ${e instanceof Error ? e.message : String(e)}`);
    return Response.json(
      {
        status: "unavailable",
        reason: "D6 store read failed (internal database error — see server logs)",
        disclosures: ["database connectivity failed; no data is invented to cover the gap"],
        latestRun: null,
        wallets: [],
        alerts: [],
        recentTransitions: [],
      },
      { status: 200, headers: { "cache-control": "no-store" } },
    );
  }
}
