import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { GET as getDeployGate } from "../../../app/api/gy/fleet/deploy-gate/route";
import { FLEET_IDENTITY } from "../fleetContract";
import {
  buildFleetDeployPreview,
  FLEET_DEPLOY_ESTIMATED_GAS_LAMPORTS,
  formatLamportsAsSol,
  resolveFleetDeployGate,
  SINGLE_BOT_ESTIMATED_GAS_LAMPORTS,
} from "../fleetDeploy";

describe("resolveFleetDeployGate (fail-closed)", () => {
  test("fails closed to off when unset, blank, off, or any non-literal value", () => {
    for (const val of [
      undefined,
      null,
      "",
      "   ",
      "off",
      "OFF",
      "ON",
      " on ",
      "true",
      "1",
      "yes",
      "enabled",
    ]) {
      const res = resolveFleetDeployGate(val);
      expect(res.gate).toBe("off");
    }
    expect(resolveFleetDeployGate("true").rawWasInvalid).toBe(true);
    expect(resolveFleetDeployGate("ON").rawWasInvalid).toBe(true);
    expect(resolveFleetDeployGate(" on ").rawWasInvalid).toBe(true);
    expect(resolveFleetDeployGate("off").rawWasInvalid).toBe(false);
    expect(resolveFleetDeployGate(null).rawWasInvalid).toBe(false);
    expect(resolveFleetDeployGate("   ").rawWasInvalid).toBe(false);
  });

  test("unlocks only on exact literal on", () => {
    expect(resolveFleetDeployGate("on")).toMatchObject({ gate: "on", rawWasInvalid: false });
  });
});

describe("GET /api/gy/fleet/deploy-gate", () => {
  test("returns fail-closed off with no-store when unset and on only for exact literal on", async () => {
    const prev = process.env.GY_FLEET_DEPLOY_GATE;
    try {
      delete process.env.GY_FLEET_DEPLOY_GATE;
      const offRes = await getDeployGate();
      expect(offRes.status).toBe(200);
      expect(offRes.headers.get("cache-control")).toBe("no-store");
      const offBody = (await offRes.json()) as {
        gate: string;
        reason: string;
        checkedAtUnixMs: number;
      };
      expect(offBody.gate).toBe("off");
      expect(typeof offBody.reason).toBe("string");
      expect(typeof offBody.checkedAtUnixMs).toBe("number");

      process.env.GY_FLEET_DEPLOY_GATE = "on";
      const onRes = await getDeployGate();
      expect(onRes.status).toBe(200);
      const onBody = (await onRes.json()) as { gate: string };
      expect(onBody.gate).toBe("on");
    } finally {
      if (prev === undefined) {
        delete process.env.GY_FLEET_DEPLOY_GATE;
      } else {
        process.env.GY_FLEET_DEPLOY_GATE = prev;
      }
    }
  });
});

describe("buildFleetDeployPreview (single vs. one-time fleet)", () => {
  test("builds a single-bot preview for every documented Salvor bot", () => {
    for (const bot of FLEET_IDENTITY) {
      const preview = buildFleetDeployPreview("single", bot.id);
      expect(preview.mode).toBe("single");
      expect(preview.botCount).toBe(1);
      expect(preview.bots[0]?.id).toBe(bot.id);
      expect(preview.estimatedGasLamports).toBe(SINGLE_BOT_ESTIMATED_GAS_LAMPORTS);
      expect(preview.fleetGasLamports).toBe(FLEET_DEPLOY_ESTIMATED_GAS_LAMPORTS);
      expect(preview.gasMultiplier).toBe(1);
    }
  });

  test("throws RangeError for unknown bot ids", () => {
    expect(() => buildFleetDeployPreview("single", "nonexistent")).toThrow(RangeError);
  });

  test("full Deploy Fleet covers all bots and strictly exceeds single-bot gas fee", () => {
    const single = buildFleetDeployPreview("single", FLEET_IDENTITY[0].id);
    const fleet = buildFleetDeployPreview("fleet");

    expect(fleet.mode).toBe("fleet");
    expect(fleet.botCount).toBe(FLEET_IDENTITY.length);
    expect(fleet.bots.map((b) => b.id)).toEqual(FLEET_IDENTITY.map((b) => b.id));
    expect(fleet.estimatedGasLamports).toBe(FLEET_DEPLOY_ESTIMATED_GAS_LAMPORTS);
    expect(fleet.estimatedGasLamports > single.estimatedGasLamports).toBe(true);
    expect(fleet.gasMultiplier).toBe(FLEET_IDENTITY.length);
  });
});

describe("formatLamportsAsSol", () => {
  test("formats integer lamports without floating-point drift", () => {
    expect(formatLamportsAsSol(15_000n)).toBe("0.000015 SOL");
    expect(formatLamportsAsSol(75_000n)).toBe("0.000075 SOL");
    expect(formatLamportsAsSol(1_000_000_000n)).toBe("1.000000 SOL");
    expect(() => formatLamportsAsSol(-1n)).toThrow(RangeError);
  });
});

describe("Salvor Fleet UI deploy contract (source grep)", () => {
  const fleetSrc = readFileSync(new URL("../../../components/gy/fleet.tsx", import.meta.url), "utf8");

  test("exposes both per-bot Deploy and one-time Deploy Fleet controls behind fail-closed gate", () => {
    expect(fleetSrc).toContain("Deploy Fleet");
    expect(fleetSrc).toContain("Deploy ${bot.name}");
    expect(fleetSrc).toContain("GY_FLEET_DEPLOY_GATE=OFF");
    expect(fleetSrc).toContain("/api/gy/fleet/deploy-gate");
  });
});
