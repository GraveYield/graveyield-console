// /api/gy/d6/alerts/ack — D6-4 authenticated HUMAN alert acknowledgment
// (GY-D6-SPEC-002 v1.16-draft §12.5, §12.8, §13.2; D6-A-15.14, D6-A-18.9).
//
// This endpoint is the ONLY writer of `acknowledged_by`/`acknowledged_at`.
// It is DISTINCT from machine delivery acknowledgment in both directions:
//   * A webhook HTTP 2xx recorded by the delivery pipeline NEVER populates
//     these columns (D6-A-15.14) — machine acceptance never implies a human
//     read or acted on the alert.
//   * A human acknowledgment here NEVER changes the event-delivery machine
//     state, delivery columns, or dedup behavior (D6-A-18.9) — it is recorded
//     exclusively in acknowledged_by/acknowledged_at.
//
// AUTHENTICATION (fail closed): the request must carry
// `Authorization: Bearer <token>` where <token> matches the owner-supplied
// GY_D6_OPERATOR_ACK_TOKEN (timing-safe comparison). The owner token is NOT
// shipped, NOT defaulted, and NOT invented: while it is unset the endpoint
// reports itself DISABLED (503) — an unauthenticated human-acknowledgment
// surface must not exist. The Console UI acknowledgment flow is D6-5; this
// endpoint is the D6-4 API surface the UI will call.
//
// POST body: { "alertKey": "...", "operator": "..." }. `operator` is the
// recorded attribution string (acknowledged_by) and is REQUIRED — an
// acknowledgment without a who is not an audit record.

import { timingSafeTokenMatch } from "@/lib/gy/d6/alerts";
import { createD6AlertStore } from "@/lib/gy/d6/alerts";
import { createD6Store } from "@/lib/gy/d6/store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface AckBody {
  alertKey?: unknown;
  operator?: unknown;
}

export async function POST(request: Request): Promise<Response> {
  const expectedToken = process.env.GY_D6_OPERATOR_ACK_TOKEN?.trim() ?? "";
  if (expectedToken === "") {
    return Response.json(
      {
        status: "disabled",
        reason:
          "GY_D6_OPERATOR_ACK_TOKEN is not configured: human acknowledgment is DISABLED (fail closed — an unauthenticated human-acknowledgment surface must not exist; the owner supplies the operator credential, never engineering)",
      },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }

  const authHeader = request.headers.get("authorization") ?? "";
  const provided = authHeader.startsWith("Bearer ") ? authHeader.slice("Bearer ".length).trim() : null;
  if (!timingSafeTokenMatch(provided, expectedToken)) {
    // Same response for missing, malformed, and wrong credentials — the
    // endpoint never discloses which check failed.
    return Response.json(
      { status: "denied", reason: "authentication failed" },
      { status: 401, headers: { "cache-control": "no-store" } },
    );
  }

  let body: AckBody;
  try {
    body = (await request.json()) as AckBody;
  } catch {
    return Response.json(
      { status: "invalid", reason: "request body must be JSON: { alertKey, operator }" },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }
  const alertKey = typeof body.alertKey === "string" ? body.alertKey.trim() : "";
  const operator = typeof body.operator === "string" ? body.operator.trim() : "";
  if (alertKey === "" || operator === "") {
    return Response.json(
      { status: "invalid", reason: "both alertKey and operator are required (the acknowledgment is an audit record — it names who acknowledged)" },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }
  const hasControlChars = (s: string): boolean => {
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      if (c < 0x20 || c === 0x7f) return true;
    }
    return false;
  };
  if (alertKey.length > 256 || operator.length > 128 || hasControlChars(alertKey) || hasControlChars(operator)) {
    return Response.json(
      { status: "invalid", reason: "alertKey (max 256) and operator (max 128) must be bounded printable strings" },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  const databaseUrl = process.env.GY_D6_DATABASE_URL?.trim() ?? "";
  if (!databaseUrl) {
    return Response.json(
      { status: "unavailable", reason: "GY_D6_DATABASE_URL is not configured: no D6 store exists (fail closed)" },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }

  try {
    const store = createD6Store(databaseUrl, { maxConnections: 2 });
    const alerts = createD6AlertStore(store.sql);
    try {
      const result = await alerts.recordHumanAcknowledgment(alertKey, operator, new Date());
      if (result.reason === "not-found") {
        return Response.json(
          { status: "not-found", reason: `no alert with alert_key ${alertKey}` },
          { status: 404, headers: { "cache-control": "no-store" } },
        );
      }
      return Response.json(
        {
          status: result.reason === "recorded" ? "recorded" : "already-recorded",
          humanAcknowledgment: true,
          machineDeliveryUntouched: true,
        },
        { status: 200, headers: { "cache-control": "no-store" } },
      );
    } finally {
      await store.close().catch(() => {});
    }
  } catch (e) {
    console.error(`[gy/d6/alerts/ack] store write failed: ${e instanceof Error ? e.message : String(e)}`);
    return Response.json(
      { status: "unavailable", reason: "store write failed (internal database error — see server logs)" },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
}
