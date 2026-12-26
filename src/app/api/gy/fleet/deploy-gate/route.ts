// /api/gy/fleet/deploy-gate — fail-closed server gate for Salvor Fleet deploys.
//
// Mirrors /api/gy/claims GY_CLAIMS_ACTIONABILITY_GATE semantics:
//   - Defaults to "off" (fail-closed) whenever GY_FLEET_DEPLOY_GATE is unset,
//     "off", or any unrecognized value.
//   - Dynamic + no-store so operators never read a stale gate state.

import { resolveFleetDeployGate } from "@/lib/gy/fleetDeploy";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(): Promise<Response> {
  const resolution = resolveFleetDeployGate(process.env.GY_FLEET_DEPLOY_GATE ?? null);

  if (resolution.rawWasInvalid) {
    console.warn(`[gy/fleet/deploy-gate] ${resolution.reason}`);
  }

  return Response.json(
    {
      gate: resolution.gate,
      reason: resolution.reason,
      checkedAtUnixMs: Date.now(),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
