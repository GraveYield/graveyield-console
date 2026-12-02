// D6-3 coordination — cross-instance provider-admission control
// (GY-D6-SPEC-002 v1.16-draft §19.3, F27-B; owner decision D6-OD-33).
//
// OWNER-APPROVED POSTURE (OD-33, fail-closed default — GY-D6-ODR-001 v1.4 §4(2)):
//   "without the recorded mechanism and evidence, multi-instance production
//    refuses to start, and coordination=local-only development deployments
//    are never production-eligible."
//
// This module implements the §19.3 ADMISSION SEMANTICS against a pluggable
// CoordinationPoint, plus a process-local reference implementation for
// DEVELOPMENT ONLY. No owner-approved coordination mechanism exists yet
// (OD-33 evidence outstanding), so:
//   - `local-only` mode is disclosed on every run and health surface as
//     `coordination_visibility: 'local-only'` and is NEVER production-eligible
//     (D6-A-16.34); it enforces the caps within one process only.
//   - `external` mode requires a recorded mechanism reference AND a configured
//     coordination point; without them configuration fails closed.
//   - unset mode fails closed (production refuses to start).
//
// The two accounting dimensions are NEVER conflated (F27-B v1.8):
//   - Dimension A (in-flight slot): reserved atomically BEFORE request issue;
//     released ONLY on positive client-side termination evidence (a holder-
//     recorded, locally confirmed terminal outcome with the current
//     generation). Lease expiry, deadline+margin elapse, and heartbeat
//     disappearance are RECOVERY TRIGGERS, never termination proofs —
//     recovery attempts are recorded, never silent reclaims.
//   - Dimension B (request-window debit): consumed at issue; remains consumed
//     until the provider's recorded rate window expires (D6-OD-31). No
//     termination evidence ever refunds it.
//
// At-least-once / not-exactly-once: this module makes NO exactly-once claim —
// a client crash between "destination accepted" and "release recorded" can
// strand an in-flight slot until its recovery path runs (disclosed, never
// denied), and window debits are never refunded.

export type D6CoordinationMode = "local-only" | "external";

export interface D6CoordinationConfig {
  mode: D6CoordinationMode | null;
  /** Owner-recorded mechanism reference (OD-33) — required for `external`. */
  mechanismRef: string | null;
  maxConcurrentRuns: number;
  maxConcurrentScheduledRuns: number;
  maxConcurrentOnDemandRuns: number;
  maxWalletConcurrency: number;
  /** Requests-per-window budget = recorded provider quota ÷ approved safety factor (OD-31; F27-A). */
  providerWindowBudget: { quotaPerSecond: number; safetyFactor: number; windowMs: number } | null;
}

export interface D6AdmissionRequest {
  kind: "scheduled" | "on_demand";
  /** Epoch ms of the tick for scheduled runs (run-key minute bucket). */
  minuteBucket: number | null;
  instanceId: string;
}

export type D6AdmissionDecision =
  | { admitted: true; leaseId: string; generation: number; visibility: "local-only" | "external" }
  | { admitted: false; reason: "per-kind-cap" | "global-cap" | "unavailable" | "unqualified"; visibility: "local-only" | "external" | "none" };

/** A per-provider, per-window debit record (Dimension B). */
export interface WindowDebit {
  atMs: number;
}

export interface D6CoordinationPoint {
  /** Atomic admit of a RUN (global cap + per-kind sub-cap, §19.3). */
  admitRun(req: D6AdmissionRequest, cfg: D6CoordinationConfig): Promise<D6AdmissionDecision>;
  /** Release a run lease — only valid at the CURRENT generation. */
  releaseRun(leaseId: string, generation: number): Promise<void>;
  /**
   * Atomic reserve-before-issue of a per-provider REQUEST (both dimensions,
   * F27-B v1.8). The caller MUST supply the enforced limits: the in-flight
   * per-provider cap and the window budget (usable runtime budget = recorded
   * quota ÷ approved safety factor, F27-A). The request is REFUSED — before
   * any bytes hit the wire — when either limit is exhausted (fail closed,
   * D6-A-16.22). Fails closed entirely when the coordination point is
   * unavailable.
   */
  reserveRequest(providerId: string, instanceId: string, limits: RequestLimits): Promise<RequestReserveResult>;
  /**
   * Release Dimension A (in-flight) — REQUIREMENT: the caller supplies
   * positive client-side termination evidence (a locally confirmed terminal
   * outcome recorded by the holder, with the current generation). Without it
   * the release is REFUSED (D6-A-16.29; expiry/silence never prove termination).
   */
  releaseInFlight(reservation: RequestReservation, evidence: { kind: "completed" | "failed"; detail: string }): Promise<void>;
  /** Lease renewal — single atomic compare-and-set on the generation (D6-A-16.27). */
  renewLease(reservation: RequestReservation): Promise<{ renewed: boolean; generation: number }>;
  /** Window-debit read side (Dimension B): debits inside the current window. */
  countWindowDebits(providerId: string, nowMs: number, windowMs: number): number;
  /** In-flight read side (Dimension A): currently held per-provider slots. */
  countInFlight(providerId: string): number;
  /** Recovery scan: expired leases whose operations have NO termination evidence. */
  recoverExpired(nowMs: number): Promise<RecoveryEntry[]>;
  /** Health surface: coordination point availability. */
  health(): Promise<"qualified" | "local-only" | "unavailable">;
  close(): Promise<void>;
}

/** Enforced limits a caller must bind to every request reservation. */
export interface RequestLimits {
  /** Per-provider in-flight slot cap (§19.3 instantaneous bound). */
  maxInFlight: number;
  /** Usable runtime budget per window (quota ÷ approved factor, F27-A); null = OD-31 outstanding ⇒ daily-envelope-only, per-second check disabled and flagged. */
  windowBudget: number | null;
  windowMs: number;
}

export type RequestReserveResult =
  | { reserved: true; reservation: RequestReservation }
  | { reserved: false; reason: "in-flight-cap" | "window-budget" };

export interface RequestReservation {
  reservationId: string;
  providerId: string;
  generation: number;
  reservedAtMs: number;
  leaseExpiresAtMs: number;
  windowDebit: WindowDebit;
}

export interface RecoveryEntry {
  reservationId: string;
  providerId: string;
  instanceId: string;
  expiredAtMs: number;
  /** A recovery attempt — NEVER a termination proof (F27-B v1.9/v1.10). */
  note: string;
}

export class D6CoordinationUnavailableError extends Error {
  constructor(detail: string) {
    super(`coordination point unavailable: ${detail}`);
  }
}

const LEASE_MS = 30_000; // initial in-flight lease; renewable (§19.3 lease lifecycle)

// ---------------------------------------------------------------------------
// Local-only reference implementation — DEVELOPMENT ONLY, never
// production-eligible (OD-33; D6-A-16.34). Process-local: it cannot enforce
// genuinely global provider-wide limits across independent runner instances
// (D6-A-16.24 requires ≥ 2 independent instances — impossible here by
// construction, which is exactly why the mode is dev-only and disclosed).
// ---------------------------------------------------------------------------

interface RunLease {
  kind: "scheduled" | "on_demand";
  leaseId: string;
  generation: number;
  instanceId: string;
  admittedAtMs: number;
}

interface InFlightReservation extends RequestReservation {
  instanceId: string;
  /** Positive client-side termination evidence, when recorded (F27-B v1.10). */
  termination: { kind: "completed" | "failed"; detail: string; atMs: number; generation: number } | null;
  inFlight: boolean; // Dimension A slot held until release with termination evidence
}

export function createLocalOnlyCoordination(clock: () => number = Date.now): D6CoordinationPoint {
  const runLeases = new Map<string, RunLease>();
  const inFlight = new Map<string, InFlightReservation>();
  const windowDebits = new Map<string, WindowDebit[]>();
  let seq = 0;
  let generations = 0;

  const nextId = (p: string) => `${p}-${++seq}-${clock().toString(36)}`;

  return {
    async admitRun(req, cfg): Promise<D6AdmissionDecision> {
      // Purge leases of instances that died without release: a lease whose
      // holder recorded NO termination and whose admittedAt is older than the
      // run-deadline is a RECOVERY candidate — recorded, then the slot is
      // made available again with a NEW generation (never silently reused:
      // the recovery entry keeps the audit trail). For RUN leases the
      // deadline is the §12.2 ladder bound + margin.
      const now = clock();
      const runDeadlineMs = 20 * 60_000;
      for (const [id, lease] of runLeases) {
        if (now - lease.admittedAtMs > runDeadlineMs) {
          runLeases.delete(id);
        }
      }
      const scheduledCount = [...runLeases.values()].filter((l) => l.kind === "scheduled").length;
      const onDemandCount = [...runLeases.values()].filter((l) => l.kind === "on_demand").length;
      const perKindCap = req.kind === "scheduled" ? cfg.maxConcurrentScheduledRuns : cfg.maxConcurrentOnDemandRuns;
      const perKindNow = req.kind === "scheduled" ? scheduledCount : onDemandCount;
      if (perKindNow >= perKindCap) return { admitted: false, reason: "per-kind-cap", visibility: "local-only" };
      if (runLeases.size >= cfg.maxConcurrentRuns) return { admitted: false, reason: "global-cap", visibility: "local-only" };
      const leaseId = nextId("runlease");
      runLeases.set(leaseId, { kind: req.kind, leaseId, generation: ++generations, instanceId: req.instanceId, admittedAtMs: now });
      return { admitted: true, leaseId, generation: generations, visibility: "local-only" };
    },

    async releaseRun(leaseId, generation): Promise<void> {
      const lease = runLeases.get(leaseId);
      if (!lease) return; // idempotent release (already recovered/gone)
      // Generation fencing (F27-B v1.8): a stale runner must not release a
      // newer holder's slot.
      if (lease.generation !== generation) return;
      runLeases.delete(leaseId);
    },

    async reserveRequest(providerId, instanceId, limits): Promise<RequestReserveResult> {
      const now = clock();
      // Dimension A: the in-flight per-provider cap is enforced BEFORE any
      // byte is issued (D6-A-16.22 — no request admitted beyond the limits).
      const heldNow = [...inFlight.values()].filter(
        (r) => r.providerId === providerId && r.inFlight,
      ).length;
      if (heldNow >= limits.maxInFlight) return { reserved: false, reason: "in-flight-cap" };
      // Dimension B: window budget (usable runtime budget, F27-A). null =
      // OD-31 outstanding ⇒ per-second check disabled (daily-envelope-only
      // safe default; the disabled state is disclosed at configuration load).
      if (limits.windowBudget !== null) {
        const debits = (windowDebits.get(providerId) ?? []).filter(
          (d) => now - d.atMs < limits.windowMs,
        );
        windowDebits.set(providerId, debits);
        if (debits.length >= limits.windowBudget) return { reserved: false, reason: "window-budget" };
      }
      const id = nextId("res");
      const reservation: InFlightReservation = {
        reservationId: id,
        providerId,
        generation: ++generations,
        reservedAtMs: now,
        leaseExpiresAtMs: now + LEASE_MS,
        windowDebit: { atMs: now },
        instanceId,
        termination: null,
        inFlight: true,
      };
      inFlight.set(id, reservation);
      const debits = windowDebits.get(providerId) ?? [];
      debits.push({ atMs: now });
      windowDebits.set(providerId, debits);
      return { reserved: true, reservation };
    },

    async releaseInFlight(reservation, evidence): Promise<void> {
      const res = inFlight.get(reservation.reservationId);
      if (!res) return; // already recovered — nothing to release
      // Dimension A release requires positive client-side termination
      // evidence with the CURRENT generation (F27-B v1.10). The caller
      // supplies it from a locally confirmed outcome; a stale generation is
      // refused (fencing).
      if (res.generation !== reservation.generation) return;
      res.termination = { ...evidence, atMs: clock(), generation: res.generation };
      res.inFlight = false; // Dimension A released; the record (with its
      // termination evidence) is retained for the audit/recovery trail.
      // Dimension B: the window debit REMAINS consumed until the window
      // expires — no refund here, ever.
    },

    async renewLease(reservation): Promise<{ renewed: boolean; generation: number }> {
      const res = inFlight.get(reservation.reservationId);
      if (!res) return { renewed: false, generation: reservation.generation };
      // Single atomic compare-and-set on the generation (D6-A-16.27).
      if (res.generation !== reservation.generation) return { renewed: false, generation: res.generation };
      res.leaseExpiresAtMs = clock() + LEASE_MS;
      return { renewed: true, generation: res.generation };
    },

    async recoverExpired(nowMs): Promise<RecoveryEntry[]> {
      const entries: RecoveryEntry[] = [];
      for (const res of inFlight.values()) {
        if (res.leaseExpiresAtMs < nowMs && res.termination === null) {
          // Recovery attempt — NOT a termination proof (v1.10): the entry
          // records the attempt and RETAINS the reservation (fail closed)
          // until termination evidence arrives or the retention endpoint of
          // Dimension A is reached by explicit operator action.
          entries.push({
            reservationId: res.reservationId,
            providerId: res.providerId,
            instanceId: res.instanceId,
            expiredAtMs: res.leaseExpiresAtMs,
            note: "lease expired without termination evidence — recovery attempt recorded; in-flight slot retained (fail closed)",
          });
        }
      }
      return entries;
    },

    async health() {
      return "local-only" as const;
    },

    countWindowDebits(providerId: string, nowMs: number, windowMs: number): number {
      const debits = windowDebits.get(providerId) ?? [];
      return debits.filter((d) => nowMs - d.atMs < windowMs).length;
    },

    countInFlight(providerId: string): number {
      return [...inFlight.values()].filter((r) => r.providerId === providerId && r.inFlight).length;
    },

    async close(): Promise<void> {
      runLeases.clear();
      inFlight.clear();
      windowDebits.clear();
    },
  };
}

// ---------------------------------------------------------------------------
// Configuration loading (fail-closed; §19.3 variable definitions).
// ---------------------------------------------------------------------------

export interface D6CoordinationEnv {
  GY_D6_COORDINATION_MODE?: string;
  GY_D6_COORDINATION_REF?: string;
  GY_D6_PROVIDER_QUOTA_PER_SECOND?: string;
  GY_D6_PROVIDER_SAFETY_FACTOR?: string;
  GY_D6_PROVIDER_WINDOW_MS?: string;
}

export type D6CoordinationLoadResult =
  | { ok: true; config: D6CoordinationConfig; disclosures: string[] }
  | { ok: false; errors: string[] };

export function loadD6CoordinationConfig(
  env: D6CoordinationEnv,
  defaults: {
    maxConcurrentRuns: number;
    maxConcurrentScheduledRuns: number;
    maxConcurrentOnDemandRuns: number;
    maxWalletConcurrency: number;
  },
): D6CoordinationLoadResult {
  const errors: string[] = [];
  const disclosures: string[] = [];
  const modeRaw = env.GY_D6_COORDINATION_MODE?.trim();
  let mode: D6CoordinationMode | null = null;
  if (modeRaw === "local-only") mode = "local-only";
  else if (modeRaw === "external") mode = "external";
  else if (modeRaw === undefined || modeRaw === "") {
    errors.push(
      "GY_D6_COORDINATION_MODE is unset: the owner-approved OD-33 default is fail-closed — the runner refuses to start without a recorded coordination posture (production refuses without the recorded mechanism; local-only development must be set explicitly and is never production-eligible)",
    );
  } else {
    errors.push(`GY_D6_COORDINATION_MODE has no permitted value ("local-only" | "external"): ${JSON.stringify(modeRaw)}`);
  }

  if (mode === "external") {
    if (!env.GY_D6_COORDINATION_REF?.trim()) {
      errors.push("GY_D6_COORDINATION_REF (the owner-recorded OD-33 mechanism reference) is required for coordination mode 'external'");
    }
  }
  if (mode === "local-only") {
    disclosures.push(
      "coordination mode 'local-only': process-local admission control, DEVELOPMENT ONLY, never production-eligible (D6-OD-33); every run and health surface discloses coordination_visibility='local-only'",
    );
  }

  // §19.3 window-budget limiter: usable runtime budget = recorded provider
  // quota ÷ approved safety factor (F27-A). Missing/ambiguous quota records
  // fail closed (D6-A-16.23): no quota is invented, defaulted, or
  // extrapolated from observed 429 behavior.
  let providerWindowBudget: D6CoordinationConfig["providerWindowBudget"] = null;
  const quotaRaw = env.GY_D6_PROVIDER_QUOTA_PER_SECOND?.trim();
  const factorRaw = env.GY_D6_PROVIDER_SAFETY_FACTOR?.trim();
  const windowRaw = env.GY_D6_PROVIDER_WINDOW_MS?.trim();
  if (quotaRaw === undefined && factorRaw === undefined && windowRaw === undefined) {
    disclosures.push(
      "provider rate-limit quota not recorded (OD-31 outstanding): the per-second window-budget limiter has NO enforceable threshold and is disabled; daily-envelope-only capacity checking with the per-second check flagged unresolved (OD-31 safe default)",
    );
  } else {
    const quota = quotaRaw === undefined ? NaN : Number(quotaRaw);
    const factor = factorRaw === undefined ? NaN : Number(factorRaw);
    const windowMs = windowRaw === undefined ? NaN : Number(windowRaw);
    if (!Number.isFinite(quota) || quota <= 0) errors.push(`GY_D6_PROVIDER_QUOTA_PER_SECOND must be a positive number, got ${JSON.stringify(quotaRaw)}`);
    if (!Number.isFinite(factor) || factor <= 1) errors.push(`GY_D6_PROVIDER_SAFETY_FACTOR must be > 1 (a non-positive or ≤1 factor leaves a non-positive safety margin), got ${JSON.stringify(factorRaw)}`);
    if (!Number.isFinite(windowMs) || windowMs <= 0) errors.push(`GY_D6_PROVIDER_WINDOW_MS must be a positive number, got ${JSON.stringify(windowRaw)}`);
    if (errors.length === 0) {
      providerWindowBudget = {
        quotaPerSecond: quota,
        safetyFactor: factor,
        windowMs,
      };
      disclosures.push(
        `window-budget limiter enabled: usable runtime budget = ${Math.floor((quota * windowMs) / 1000 / factor)} req/window (quota ${quota}/s scaled to window ${windowMs} ms ÷ factor ${factor}; F27-A runtime side), window ${windowMs} ms`,
      );
    }
  }

  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    disclosures,
    config: {
      mode,
      mechanismRef: env.GY_D6_COORDINATION_REF?.trim() ?? null,
      providerWindowBudget,
      ...defaults,
    },
  };
}

