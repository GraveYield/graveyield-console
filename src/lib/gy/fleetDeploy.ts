// Salvor Fleet deployment pre-flight contract — pure, fail-closed (Option 1).
//
// Models the user-facing per-bot Deploy and one-time Deploy Fleet preview
// contract in the Console without fabricating protocol fee amounts or
// broadcasting transactions while GY_FLEET_DEPLOY_GATE is off.
//
// Binding invariants:
//   - Fail-closed gate: only the exact literal "on" unlocks deployment
//     submission (matching parseClaimsActionabilityGate — no case-folding,
//     whitespace tolerance, or truthy aliases); unset, "off", or any other
//     value fails closed to "off".
//   - Honest fee separation: estimated Solana network gas fees are computed
//     in exact integer lamports (zero floats); protocol deployment fees
//     remain SOL-only and explicitly labeled TBD until Owner sign-off.
//   - Full-fleet deployment strictly incurs higher estimated Solana gas
//     fees than deploying a single Salvor bot.

import { FLEET_IDENTITY, type FleetBotIdentity } from "./fleetContract";

export type FleetDeployGateState = "off" | "on";

export interface FleetDeployGateResolution {
  gate: FleetDeployGateState;
  reason: string;
  rawWasInvalid: boolean;
}

export type FleetDeployMode = "single" | "fleet";

export interface FleetDeployPreview {
  mode: FleetDeployMode;
  bots: readonly FleetBotIdentity[];
  botCount: number;
  estimatedGasLamports: bigint;
  estimatedGasSol: string;
  singleBotGasLamports: bigint;
  singleBotGasSol: string;
  fleetGasLamports: bigint;
  fleetGasSol: string;
  gasMultiplier: number;
  protocolFeeLabel: string;
  summary: string;
}

const LAMPORTS_PER_SOL = 1_000_000_000n;

/** Standard Solana base fee per single-signature transaction (5,000 lamports). */
export const SINGLE_BOT_BASE_FEE_LAMPORTS = 5_000n;

/** Estimated priority-fee & compute headroom per single-bot deployment tx. */
export const SINGLE_BOT_PRIORITY_ESTIMATE_LAMPORTS = 10_000n;

/** Total estimated Solana network gas fee for deploying one Salvor bot. */
export const SINGLE_BOT_ESTIMATED_GAS_LAMPORTS =
  SINGLE_BOT_BASE_FEE_LAMPORTS + SINGLE_BOT_PRIORITY_ESTIMATE_LAMPORTS;

/** Total estimated Solana network gas fee for one-time Deploy Fleet (all bots). */
export const FLEET_DEPLOY_ESTIMATED_GAS_LAMPORTS =
  SINGLE_BOT_ESTIMATED_GAS_LAMPORTS * BigInt(FLEET_IDENTITY.length);

export const PROTOCOL_FEE_PENDING_LABEL = "TBD — SOL-only (zero GY token)";

/** Format an integer lamport amount as a fixed-precision SOL string without floats. */
export function formatLamportsAsSol(lamports: bigint, decimals = 6): string {
  if (lamports < 0n) {
    throw new RangeError("lamports must be non-negative");
  }
  const whole = lamports / LAMPORTS_PER_SOL;
  const rem = lamports % LAMPORTS_PER_SOL;
  const fracFull = rem.toString().padStart(9, "0");
  const frac = fracFull.slice(0, Math.min(9, Math.max(1, decimals)));
  return `${whole.toString()}.${frac} SOL`;
}

/**
 * Resolve server-side GY_FLEET_DEPLOY_GATE fail-closed.
 * Mirrors parseClaimsActionabilityGate: only the exact literal "on" enables
 * deployment submission; unset/blank and "off" are clean fail-closed defaults,
 * and any other value fails closed with rawWasInvalid = true.
 */
export function resolveFleetDeployGate(
  raw: string | null | undefined,
): FleetDeployGateResolution {
  if (raw === null || raw === undefined || raw.trim() === "") {
    return {
      gate: "off",
      reason:
        "GY_FLEET_DEPLOY_GATE is unset — failing closed until Owner authorization.",
      rawWasInvalid: false,
    };
  }
  if (raw === "on") {
    return {
      gate: "on",
      reason: "GY_FLEET_DEPLOY_GATE is explicitly enabled.",
      rawWasInvalid: false,
    };
  }
  if (raw === "off") {
    return {
      gate: "off",
      reason:
        "GY_FLEET_DEPLOY_GATE is set to off — deployment transactions remain locked until Owner authorization.",
      rawWasInvalid: false,
    };
  }
  return {
    gate: "off",
    reason:
      'GY_FLEET_DEPLOY_GATE is neither exact "on" nor "off" — failing closed (deployment transactions are locked).',
    rawWasInvalid: true,
  };
}

/**
 * Build a deterministic deployment pre-flight preview for either a single
 * Salvor bot or the full one-time Deploy Fleet action.
 */
export function buildFleetDeployPreview(
  mode: FleetDeployMode,
  botId?: string,
): FleetDeployPreview {
  const singleSol = formatLamportsAsSol(SINGLE_BOT_ESTIMATED_GAS_LAMPORTS);
  const fleetSol = formatLamportsAsSol(FLEET_DEPLOY_ESTIMATED_GAS_LAMPORTS);

  if (mode === "single") {
    const bot = FLEET_IDENTITY.find((b) => b.id === botId);
    if (!bot) {
      throw new RangeError(`Unknown Salvor bot id: ${String(botId)}`);
    }
    return {
      mode: "single",
      bots: [bot],
      botCount: 1,
      estimatedGasLamports: SINGLE_BOT_ESTIMATED_GAS_LAMPORTS,
      estimatedGasSol: singleSol,
      singleBotGasLamports: SINGLE_BOT_ESTIMATED_GAS_LAMPORTS,
      singleBotGasSol: singleSol,
      fleetGasLamports: FLEET_DEPLOY_ESTIMATED_GAS_LAMPORTS,
      fleetGasSol: fleetSol,
      gasMultiplier: 1,
      protocolFeeLabel: PROTOCOL_FEE_PENDING_LABEL,
      summary: `Deploy ${bot.name} (${bot.pkg}) individually with one Solana transaction (~${singleSol} estimated network gas).`,
    };
  }

  return {
    mode: "fleet",
    bots: FLEET_IDENTITY,
    botCount: FLEET_IDENTITY.length,
    estimatedGasLamports: FLEET_DEPLOY_ESTIMATED_GAS_LAMPORTS,
    estimatedGasSol: fleetSol,
    singleBotGasLamports: SINGLE_BOT_ESTIMATED_GAS_LAMPORTS,
    singleBotGasSol: singleSol,
    fleetGasLamports: FLEET_DEPLOY_ESTIMATED_GAS_LAMPORTS,
    fleetGasSol: fleetSol,
    gasMultiplier: FLEET_IDENTITY.length,
    protocolFeeLabel: PROTOCOL_FEE_PENDING_LABEL,
    summary: `Batch-deploy all ${FLEET_IDENTITY.length} Salvor bots in one action (~${fleetSol} estimated combined gas — ${FLEET_IDENTITY.length}x a single-bot deploy).`,
  };
}
