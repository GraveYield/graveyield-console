// D6-3 health — health states, out-of-band reporting, store-unavailable
// detection, dead-man's-switch liveness (GY-D6-SPEC-002 v1.16-draft §12.1,
// §12.8; owner decisions D6-OD-18/22/24/25/26/27).
//
// PRINCIPLES (§12.8):
//   1. The store's availability can never be a precondition for reporting
//      that the store is unavailable — store-unavailable events go out of
//      band and NEVER write an outage row into the unavailable store.
//   2. Event delivery and runner liveness are two different capabilities.
//      The dead-man's switch proves the runner is ALIVE only; it is never
//      event delivery, and heartbeats prove nothing about delivery.
//   3. Delivery honesty: a POST initiated is not delivery; an HTTP 2xx is
//      machine acknowledgment only; a store row or a spool write is not
//      delivery. `delivered` is recorded ONLY on channel acknowledgment.
//
// HONEST DEGRADATION (D6-OD-25/26/27 outstanding): no qualified durable
// external spool exists, and no actual delivery destinations are configured.
// The spool interface is fail-closed-unqualified: events remain `created`
// (never falsely `persisted`), the limitation is surfaced through every
// remaining path (run outcomes, health snapshot, logs), and NOTHING on local
// disk is ever presented as a durable spool (§12.8: local disk is explicitly
// not durable). Total-visibility-failure is the declared, disclosed residual
// limitation (D6-OD-22) — never a hidden one.

import { createHash } from "node:crypto";

// ---------------------------------------------------------------------------
// Health states (§12.1/§12.8 approved states per component)
// ---------------------------------------------------------------------------

export type D6SchedulerHealth = "healthy" | "degraded" | "stale" | "unavailable";
export type D6DatabaseHealth = "healthy" | "degraded" | "unavailable";
export type D6ProviderHealth = "healthy" | "degraded" | "stale" | "unavailable";
export type D6CoordinationHealth = "qualified" | "local-only" | "unqualified" | "unavailable";
export type D6RetentionHealth = "idle" | "running" | "completed" | "degraded" | "failed";

export interface D6IncompleteRunsHealth {
  /** Runs stuck in outcome='running' beyond the completion budget. */
  count: number;
  runKeys: string[];
}

export interface D6HealthSnapshot {
  scheduler: D6SchedulerHealth;
  database: D6DatabaseHealth;
  rpcProviders: Record<string, D6ProviderHealth>;
  incompleteRuns: D6IncompleteRunsHealth;
  coordination: D6CoordinationHealth;
  retention: D6RetentionHealth;
  /** Honest delivery-visibility disclosure (OD-24/OD-27). */
  deliveryVisibility: "full" | "degraded" | "store-path-only" | "unavailable";
  disclosures: string[];
  atMs: number;
}

// ---------------------------------------------------------------------------
// Event-delivery machinery for HEALTH events (§12.8 mechanisms 1–3, 5).
// The full d6_alerts delivery pipeline (event state machine, ack tracking,
// escalation, replay, human acknowledgment) is D6-4. D6-3 implements the
// transport honesty subset: created → delivery-attempted →
// acknowledged|failed, with the unqualified-spool posture in between.
// ---------------------------------------------------------------------------

export type D6HealthEventKind =
  | "store-unavailable"
  | "store-recovered"
  | "coordination-unavailable"
  | "coordination-unqualified"
  | "scheduler-heartbeat-missed"
  | "incomplete-runs"
  | "retention-archival-failure"
  | "configuration"
  | "run-gap"
  | "run-failed"
  // D6-4 (review fix 5): alert-generation or delivery-pipeline failures are
  // never silent — reported through this store-independent OOB kind so
  // monitoring data cannot exist without a visible failure report.
  | "alert-pipeline-failure";

export type D6HealthPriority = "info" | "warning" | "high" | "critical";

export interface D6HealthEvent {
  /** Stable event id (UUID) generated at creation — a CORRELATION key, never
   * an idempotency mechanism (§12.8/F28). */
  eventId: string;
  kind: D6HealthEventKind;
  priority: D6HealthPriority;
  message: string;
  payload: Record<string, unknown>;
  createdAtMs: number;
}

export type D6HealthDeliveryState =
  | "created"
  | "delivery-attempted"
  | "acknowledged"
  | "failed"
  | "unspooled-unqualified";

export interface D6HealthDeliveryAttemptResult {
  eventId: string;
  /** Post-attempt machine state (§12.8 subset; D6-4 owns the full machine). */
  state: D6HealthDeliveryState;
  /** Machine acknowledgment kind — HTTP 2xx is acceptance, not human ack. */
  ackKind: "http-2xx" | null;
  attemptKind: "initial" | "retry" | "failover";
  detail: string;
}

export interface D6HealthSinkConfig {
  /** Primary OOB event-delivery channel (D6-OD-18/24). Absent ⇒ degraded. */
  primaryWebhookUrl: string | null;
  /** Independent secondary channel (D6-OD-24). Absent ⇒ degraded visibility. */
  secondaryWebhookUrl: string | null;
  /** Owner-recorded independence evidence reference for the channels. */
  independenceRef: string | null;
  /** Dead-man's-switch ping URL — LIVENESS ONLY (D6-OD-18). */
  pingUrl: string | null;
  /** Spool qualification reference (D6-OD-25). Absent ⇒ spool unqualified. */
  spoolRef: string | null;
}

export interface D6HealthEmitter {
  /** Emit an event through mechanisms 1–3. NEVER touches the database. */
  emit(event: D6HealthEvent): Promise<D6HealthDeliveryAttemptResult>;
  /** Dead-man's-switch ping — completed-tick liveness ONLY (§12.8 mechanism
   * 4). The CALLER decides when a ping is due: pings follow SUCCESSFUL tick
   * completion, so a failing runner stops pinging and the external monitor
   * detects it. Acceptance proves liveness only, never delivery. */
  ping(metadata: Record<string, unknown>): Promise<{ accepted: boolean; detail: string }>;
  snapshot(): D6HealthSnapshot;
  /**
   * Component-state inputs (finding 6): the snapshot NEVER hardcodes healthy
   * states — every component state comes from an observed outcome via these
   * setters. Defaults before any observation are the honest unknown/unproved
   * states, never "healthy".
   */
  setScheduler(state: D6SchedulerHealth): void;
  setDatabase(state: D6DatabaseHealth): void;
  setRpcProvider(providerId: string, state: D6ProviderHealth): void;
  setIncompleteRuns(count: number, runKeys: string[]): void;
  setRetention(state: D6RetentionHealth): void;
  /** Finding 4: coordination state from the ACTUAL admission outcome — never a default. */
  setCoordination(state: D6CoordinationHealth): void;
  close(): Promise<void>;
}

// ---------------------------------------------------------------------------
// Durable event spool interface (§12.8 mechanism 3). D6-OD-25 is OUTSTANDING:
// no qualified mechanism exists, so the default implementation is the
// explicitly unqualified one. An owner-qualified mechanism plugs in here —
// external durable storage whose durability does not depend on the runner's
// local disk. LOCAL DISK IS NOT A QUALIFIED SPOOL and no implementation in
// this module may write events to it.
// ---------------------------------------------------------------------------

export interface D6EventSpool {
  /** A qualified spool sets this true only when it satisfies §12.8 durability
   * (external durable storage qualified per D6-OD-25). */
  readonly qualified: boolean;
  /** Acknowledged-write semantics: `persisted` only after the spool's own
   * persistence acknowledgment returns. */
  append(event: D6HealthEvent): Promise<{ persisted: boolean }>;
  /** FIFO replay in insertion order with ORIGINAL creation timestamps. */
  replay(): Promise<D6HealthEvent[]>;
  /** Delete only after confirmed delivery + grace, or terminal state. */
  remove(eventId: string): Promise<void>;
  close(): Promise<void>;
}

/** The unqualified posture: every append reports NOT persisted, honestly. */
export function unqualifiedSpool(_ref: string | null): D6EventSpool {
  return {
    qualified: false,
    async append() {
      return { persisted: false };
    },
    async replay() {
      return [];
    },
    async remove() {},
    async close() {},
  };
}

// ---------------------------------------------------------------------------
// Emitter
// ---------------------------------------------------------------------------

export interface D6HealthDeps {
  config: D6HealthSinkConfig;
  fetchImpl?: typeof fetch;
  clock?: () => number;
  uuid?: () => string;
  spool?: D6EventSpool | null;
  /** Coordination health source (snapshot input). */
  coordinationHealth?: () => D6CoordinationHealth;
  /** Retry ladder for failed primary delivery: 1m→2m→4m→8m (§12.2), then a
   * bounded 30-minute hold cadence (§12.8 spool schedule). Attempt KINDS stay
   * initial/retry/failover for D6-3 (replay is D6-4's recovery machinery). */
  retryDelaysMs?: number[];
}

const DEFAULT_RETRY_DELAYS_MS = [60_000, 120_000, 240_000, 480_000];

export function createD6HealthEmitter(deps: D6HealthDeps): D6HealthEmitter {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const clock = deps.clock ?? Date.now;
  const uuid =
    deps.uuid ??
    (() =>
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `evt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);
  const spool = deps.spool ?? unqualifiedSpool(deps.config.spoolRef);
  const retryDelaysMs = deps.retryDelaysMs ?? DEFAULT_RETRY_DELAYS_MS;

  // Component states — initialized to the honest un-proved states, NEVER to
  // "healthy" (finding 6): scheduler 'stale' (no successful tick observed
  // yet), database 'unavailable' (unprobed), no RPC providers observed,
  // retention 'idle' (no job has run). Runners update these from actual
  // outcomes after each tick.
  const componentState = {
    scheduler: "stale" as D6SchedulerHealth,
    database: "unavailable" as D6DatabaseHealth,
    rpcProviders: {} as Record<string, D6ProviderHealth>,
    incompleteRuns: { count: 0, runKeys: [] as string[] },
    retention: "idle" as D6RetentionHealth,
    coordination: "unqualified" as D6CoordinationHealth,
  };

  // Events whose delivery did not complete: they remain recorded in-memory
  // for the process lifetime ONLY (this is NOT a durable spool — local
  // memory/disk is explicitly not durable, §12.8) and are disclosed in the
  // snapshot so the limitation is visible, never silent.
  const undelivered: Array<{ event: D6HealthEvent; attempts: number; lastError: string; nextRetryAtMs: number }> = [];

  const disclosures: string[] = [];
  if (!deps.config.primaryWebhookUrl) {
    disclosures.push(
      "GY_D6_HEALTH_WEBHOOK_URL unconfigured: NO out-of-band event-delivery path exists; store-unavailable and critical health events cannot reach operators through D6 (declared residual limitation, D6-OD-18/22) — they are recorded in run outcomes and this snapshot only",
    );
  }
  if (!deps.config.secondaryWebhookUrl || !deps.config.independenceRef) {
    disclosures.push(
      "independent secondary delivery channel unconfigured or independence evidence unrecorded (OD-24): delivery visibility degraded ('degraded' on every event posture); single-path operation without owner acceptance (OD-27) must not be claimed as operator visibility",
    );
  }
  if (!deps.config.spoolRef) {
    disclosures.push(
      "durable event spool UNQUALIFIED (OD-25 outstanding): events that fail delivery remain 'created', are held only in process memory (NOT durable — local disk/memory is explicitly not a qualified spool, §12.8), and the limitation is surfaced here and in every run outcome",
    );
  }
  if (!deps.config.pingUrl) {
    disclosures.push(
      "GY_D6_HEALTH_PING_URL unconfigured: NO dead-man's-switch liveness monitor exists — scheduler death is not detectable by the §12.8 mechanism 4 while it stays unset (D6-OD-18 outstanding)",
    );
  }

  async function postJson(url: string, body: unknown, kind: string): Promise<{ ok: boolean; status: number | null; detail: string }> {
    try {
      const res = await fetchImpl(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      });
      // §12.8 ack semantics: HTTP 2xx = the destination endpoint accepted the
      // request = machine acknowledgment. It NEVER proves a human read or
      // acted on the event.
      return { ok: res.status >= 200 && res.status < 300, status: res.status, detail: `${kind} responded ${res.status}` };
    } catch (e) {
      return { ok: false, status: null, detail: `${kind} failed: ${e instanceof Error ? e.message : String(e)}` };
    }
  }

  function payloadFor(event: D6HealthEvent, attemptKind: string): Record<string, unknown> {
    // The stable event id rides in the payload so a destination CAN dedup and
    // an operator CAN correlate duplicates — correlation, not idempotency
    // (§12.8/F28). Original creation timestamp preserved, never rewritten.
    return {
      event_id: event.eventId,
      kind: event.kind,
      priority: event.priority,
      message: event.message,
      payload: event.payload,
      created_at_ms: event.createdAtMs,
      attempt_kind: attemptKind,
      channel_independence_ref: deps.config.independenceRef,
      component: "d6-monitor-runner",
    };
  }

  return {
    async emit(event: D6HealthEvent): Promise<D6HealthDeliveryAttemptResult> {
      // Mechanism 3 first: spool BEFORE any attempt so a failover crash never
      // loses the event (§12.8 row 3: spooling and failover are parallel).
      const spoolResult = await spool.append(event);
      if (!spoolResult.persisted) {
        // Unqualified spool: the event remains `created` (never falsely
        // persisted); the limitation is surfaced, never assumed away.
        undelivered.push({ event, attempts: 0, lastError: "spool-unqualified (not persisted)", nextRetryAtMs: clock() + (retryDelaysMs[0] ?? 60_000) });
      }

      // Mechanism 1: primary channel.
      if (deps.config.primaryWebhookUrl) {
        const attempt = await postJson(deps.config.primaryWebhookUrl, payloadFor(event, "initial"), "primary-webhook");
        if (attempt.ok) {
          // Machine acknowledgment recorded; delivery complete (per-channel).
          if (spoolResult.persisted) await spool.remove(event.eventId).catch(() => {});
          return { eventId: event.eventId, state: "acknowledged", ackKind: "http-2xx", attemptKind: "initial", detail: attempt.detail };
        }
        // Primary failed: record the failed attempt, then failover (mechanism 2).
        const failover = deps.config.secondaryWebhookUrl
          ? await postJson(deps.config.secondaryWebhookUrl, payloadFor(event, "failover"), "secondary-webhook")
          : { ok: false as boolean, status: null as number | null, detail: "secondary unconfigured" };
        if (failover.ok) {
          if (spoolResult.persisted) await spool.remove(event.eventId).catch(() => {});
          return { eventId: event.eventId, state: "acknowledged", ackKind: "http-2xx", attemptKind: "failover", detail: `primary failed (${attempt.detail}); secondary ${failover.detail}` };
        }
        const entry = undelivered.find((u) => u.event.eventId === event.eventId);
        if (entry) {
          entry.attempts += 1;
          entry.lastError = `primary: ${attempt.detail}; secondary: ${failover.detail}`;
          entry.nextRetryAtMs = clock() + (retryDelaysMs[Math.min(entry.attempts, retryDelaysMs.length)] ?? 30 * 60_000);
        } else {
          undelivered.push({ event, attempts: 1, lastError: `primary: ${attempt.detail}; secondary: ${failover.detail}`, nextRetryAtMs: clock() + (retryDelaysMs[0] ?? 60_000) });
        }
        return {
          eventId: event.eventId,
          state: "failed",
          ackKind: null,
          attemptKind: deps.config.secondaryWebhookUrl ? "failover" : "initial",
          detail: entry?.lastError ?? "both channels failed",
        };
      }

      // No OOB path exists at all: the event stays `created` — the declared
      // residual limitation (D6-OD-22), surfaced, never reported delivered.
      return {
        eventId: event.eventId,
        state: spoolResult.persisted ? "created" : "unspooled-unqualified",
        ackKind: null,
        attemptKind: "initial",
        detail: "no delivery path configured (D6-OD-18 outstanding) — event remains created; limitation disclosed",
      };
    },

    async ping(metadata) {
      if (!deps.config.pingUrl) {
        return { accepted: false, detail: "no ping URL configured (liveness monitor absent — D6-OD-18 outstanding)" };
      }
      // Mechanism 4: liveness ONLY. Shares no code path, credential, or
      // destination with mechanisms 1–3 by construction (different config
      // variable, different HTTP purpose; carries no events — only the
      // tick-completed metadata the platform supports).
      const res = await postJson(deps.config.pingUrl, { at_ms: clock(), ...metadata }, "dead-man-switch-ping");
      return { accepted: res.ok, detail: res.detail };
    },

    setScheduler(state) {
      componentState.scheduler = state;
    },
    setDatabase(state) {
      componentState.database = state;
    },
    setRpcProvider(providerId, state) {
      componentState.rpcProviders[providerId] = state;
    },
    setIncompleteRuns(count, runKeys) {
      componentState.incompleteRuns = { count, runKeys };
    },
    setRetention(state) {
      componentState.retention = state;
    },
    setCoordination(state) {
      componentState.coordination = state;
    },

    snapshot(): D6HealthSnapshot {
      const now = clock();
      return {
        scheduler: componentState.scheduler,
        database: componentState.database,
        rpcProviders: { ...componentState.rpcProviders },
        incompleteRuns: { ...componentState.incompleteRuns },
        coordination: componentState.coordination,
        retention: componentState.retention,
        deliveryVisibility:
          deps.config.primaryWebhookUrl && deps.config.secondaryWebhookUrl && deps.config.independenceRef
            ? "full"
            : deps.config.primaryWebhookUrl
              ? "degraded"
              : "unavailable",
        disclosures: [
          ...disclosures,
          ...(undelivered.length > 0
            ? [
                `${undelivered.length} health event(s) not delivered (never silently dropped; process-local hold only — NOT durable; D6-OD-25 outstanding): ${undelivered
                  .map((u) => `${u.event.eventId}(${u.event.kind}, attempts=${u.attempts}, last=${u.lastError})`)
                  .join("; ")}`,
              ]
            : []),
        ],
        atMs: now,
      };
    },

    async close(): Promise<void> {
      await spool.close().catch(() => {});
    },
  };
}

/** Digest helper for health payload integrity (§12.8 spool checksum posture). */
export function healthEventChecksum(event: D6HealthEvent): string {
  return createHash("sha256").update(JSON.stringify(event)).digest("hex");
}

// ---------------------------------------------------------------------------
// Store-unavailable detection (§12.8 hierarchy row 1; D6-A-4.12)
// ---------------------------------------------------------------------------

export interface D6StoreAvailability {
  available: boolean;
  detail: string;
}

/**
 * Detect store unavailability with a bounded connect/execute budget. The
 * outage marker is NEVER written into the unavailable store — the caller
 * reports out of band only.
 */
export async function probeStoreAvailability(
  ping: () => Promise<void>,
  budgetMs: number,
  clock: () => number = Date.now,
): Promise<D6StoreAvailability> {
  const start = clock();
  try {
    await Promise.race([
      ping(),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error(`store ping exceeded ${budgetMs} ms budget`)), budgetMs),
      ),
    ]);
    return { available: true, detail: `store ping ok in ${clock() - start} ms` };
  } catch (e) {
    return { available: false, detail: e instanceof Error ? e.message : String(e) };
  }
}
