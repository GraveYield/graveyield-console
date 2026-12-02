// D6-4 battery — route-level tests for the read-only watchlist data API and
// the authenticated human-acknowledgment endpoint (§18.1 PR 5; §12.5;
// D6-A-15.14/D6-A-18.9).
//
// The route handlers are invoked directly (Next.js route handlers are plain
// request→response functions). The POST-ack store is REAL PostgreSQL (gated
// on GY_TEST_DATABASE_URL); the webhook-related behaviors are not exercised
// here (they are covered by d6AlertDelivery.test.ts with simulated
// transports).

/// <reference types="bun-types" />
import { describe, test, expect, afterAll, beforeEach } from "bun:test";

import { GET as watchlistGET } from "../../../app/api/gy/d6/watchlist/route";
import { POST as ackPOST } from "../../../app/api/gy/d6/alerts/ack/route";
import { createD6Store, type D6Store } from "../d6/store";
import { createD6AlertStore, type D6AlertStore } from "../d6/alerts";
import { createPerFileTestDb, PG_AVAILABLE } from "./d6TestDb";

const OWNER_TOKEN = "test-owner-operator-credential-not-a-real-secret";

let store: D6Store | null = null;
let alerts: D6AlertStore | null = null;

describe("d6 watchlist data API — fail-closed envelope", () => {
  const savedUrl = process.env.GY_D6_DATABASE_URL;

  test("without GY_D6_DATABASE_URL the API answers an explicit 'unavailable' envelope and invents nothing", async () => {
    delete process.env.GY_D6_DATABASE_URL;
    const res = await watchlistGET();
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.status).toBe("unavailable");
    expect(String(body.reason)).toContain("GY_D6_DATABASE_URL");
    expect((body.wallets as unknown[]).length).toBe(0);
    expect((body.alerts as unknown[]).length).toBe(0);
    expect(res.headers.get("cache-control")).toBe("no-store");
    process.env.GY_D6_DATABASE_URL = savedUrl;
  });
});

const describeIf = PG_AVAILABLE ? describe : describe.skip;

describeIf("d6 watchlist data API + ack endpoint — PostgreSQL integration", () => {
  beforeEach(async () => {
    if (!store) {
      const url = await createPerFileTestDb("d6watchapi");
      process.env.GY_D6_DATABASE_URL = url;
      store = createD6Store(url, { maxConnections: 4 });
      await store.applyMigrations();
      alerts = createD6AlertStore(store.sql);
    }
    await store.sql`TRUNCATE d6_alerts, d6_state_transitions, d6_classifications, d6_observations, d6_monitor_runs`;
    process.env.GY_D6_OPERATOR_ACK_TOKEN = OWNER_TOKEN;
  });

  afterAll(async () => {
    delete process.env.GY_D6_OPERATOR_ACK_TOKEN;
    if (store) await store.close().catch(() => {});
  });

  test("GET serves monitoring results and alert history as distinct structured fields", async () => {
    await store!.sql`
      INSERT INTO d6_monitor_runs (run_id, run_kind, run_key, started_at, software_version, outcome, finished_at)
      VALUES ('66666666-6666-4666-8666-666666666666', 'scheduled', 'scheduled:wl:1', now(), 'test', 'completed', now())`;
    const obs = await store!.sql`
      INSERT INTO d6_observations (run_id, wallet, provider_id, provider_role, attempt_no, purpose, evidence_class,
        commitment, rpc_method, batch_shared_context, response_status, observed_at)
      VALUES ('66666666-6666-4666-8666-666666666666', 'Wallet111111111111111111111111111111111111111', 'https://p.example',
        'primary', 1, 'scheduled', 'authoritative', 'finalized', 'get_multiple_accounts', TRUE, 'ok', now())
      RETURNING obs_id`;
    await store!.sql`
      INSERT INTO d6_classifications (run_id, wallet, classification, claim_evidence, artifact_reconciliation,
        authoritative, claim_obs_id, composed_at)
      VALUES ('66666666-6666-4666-8666-666666666666', 'Wallet111111111111111111111111111111111111111', 'confirmed-unclaimed',
        'record-absent', 'not-applicable', TRUE, ${obs[0].obs_id}, now())`;
    await alerts!.insertAlert({
      alertKey: "api-alert", priority: "high", kind: "d5-gated", wallet: null, runId: null, clsId: null,
      message: "gated coverage", payload: null, createdAt: new Date(1_000),
    });

    const res = await watchlistGET();
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.status).toBe("available");
    expect(body.latestRun).not.toBeNull();
    expect((body.wallets as unknown[]).length).toBe(1);
    expect((body.alerts as unknown[]).length).toBe(1);
    const alert = (body.alerts as Array<Record<string, unknown>>)[0];
    // BOTH acknowledgment regimes are surfaced as DISTINCT fields.
    expect(alert).toHaveProperty("deliveryAckKind");
    expect(alert).toHaveProperty("deliveredAt");
    expect(alert).toHaveProperty("acknowledgedBy");
    expect(alert).toHaveProperty("acknowledgedAt");
    expect(alert.acknowledgedBy).toBeNull(); // no human ack yet — never inferred
  });

  test("GET with an unreachable store URL surfaces the store error honestly (never fabricated data)", async () => {
    const saved = process.env.GY_D6_DATABASE_URL;
    process.env.GY_D6_DATABASE_URL = "postgres://nobody:nobody@127.0.0.1:1/none";
    const res = await watchlistGET();
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.status).toBe("unavailable");
    expect(String(body.reason)).toContain("D6 store read failed");
    process.env.GY_D6_DATABASE_URL = saved;
  });

  test("human acknowledgment endpoint: disabled (503) without the owner token — fail closed", async () => {
    delete process.env.GY_D6_OPERATOR_ACK_TOKEN;
    const res = await ackPOST(new Request("https://x/api/gy/d6/alerts/ack", {
      method: "POST",
      headers: { authorization: `Bearer ${OWNER_TOKEN}` },
      body: JSON.stringify({ alertKey: "a", operator: "op" }),
    }));
    expect(res.status).toBe(503);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.status).toBe("disabled");
    process.env.GY_D6_OPERATOR_ACK_TOKEN = OWNER_TOKEN;
  });

  test("human acknowledgment endpoint: wrong/missing credentials are denied with one uniform response", async () => {
    for (const auth of ["Bearer wrong-token", "", "Basic abc", `bearer ${OWNER_TOKEN}`]) {
      const headers: Record<string, string> = { "content-type": "application/json" };
      if (auth !== "") headers.authorization = auth;
      const res = await ackPOST(new Request("https://x/api/gy/d6/alerts/ack", {
        method: "POST", headers,
        body: JSON.stringify({ alertKey: "a", operator: "op" }),
      }));
      expect(res.status).toBe(401);
      const body = (await res.json()) as Record<string, unknown>;
      expect(body.status).toBe("denied");
    }
  });

  test("human acknowledgment endpoint: records acknowledged_by/at and NEVER touches machine delivery columns (D6-A-18.9)", async () => {
    const ins = await alerts!.insertAlert({
      alertKey: "ack-me", priority: "critical", kind: "claimed-detection", wallet: null, runId: null,
      clsId: null, message: "m", payload: null, createdAt: new Date(1_000),
    });
    // Machine delivery already acknowledged (HTTP 2xx recorded by the pipeline).
    await alerts!.applyDeliveryTransition(ins.alertId, {
      to: "persisted", attemptKind: null, actor: "t", note: "n", at: new Date(2_000),
    });
    const res = await ackPOST(new Request("https://x/api/gy/d6/alerts/ack", {
      method: "POST",
      headers: { authorization: `Bearer ${OWNER_TOKEN}`, "content-type": "application/json" },
      body: JSON.stringify({ alertKey: "ack-me", operator: "operator-ops" }),
    }));
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.status).toBe("recorded");
    expect(body.humanAcknowledgment).toBe(true);
    expect(body.machineDeliveryUntouched).toBe(true);
    const rec = await alerts!.getAlertByKey("ack-me");
    expect(rec!.acknowledgedBy).toBe("operator-ops");
    expect(rec!.acknowledgedAt!.getTime()).toBeGreaterThan(0);
    expect(rec!.deliveryState).toBe("persisted"); // machine state unchanged by the human act
    expect(rec!.deliveredAt).toBeNull();
    expect(rec!.deliveryAttempts).toBe(0);
  });

  test("human acknowledgment endpoint: unknown alert → 404; missing fields → 400; malformed body → 400", async () => {
    const res404 = await ackPOST(new Request("https://x/api/gy/d6/alerts/ack", {
      method: "POST",
      headers: { authorization: `Bearer ${OWNER_TOKEN}`, "content-type": "application/json" },
      body: JSON.stringify({ alertKey: "nope", operator: "op" }),
    }));
    expect(res404.status).toBe(404);

    const res400 = await ackPOST(new Request("https://x/api/gy/d6/alerts/ack", {
      method: "POST",
      headers: { authorization: `Bearer ${OWNER_TOKEN}`, "content-type": "application/json" },
      body: JSON.stringify({ alertKey: "ack-me" }),
    }));
    expect(res400.status).toBe(400);

    const res400b = await ackPOST(new Request("https://x/api/gy/d6/alerts/ack", {
      method: "POST",
      headers: { authorization: `Bearer ${OWNER_TOKEN}`, "content-type": "application/json" },
      body: "not json",
    }));
    expect(res400b.status).toBe(400);
  });
});
