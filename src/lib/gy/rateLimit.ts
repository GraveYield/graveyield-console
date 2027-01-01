// Edge-compatible API rate limiter for /api/gy/* (CON-07).
//
// Supports:
//   1. Distributed Upstash Redis REST pipeline (`UPSTASH_REDIS_REST_URL` +
//      `UPSTASH_REDIS_REST_TOKEN`) with zero external SDK dependencies.
//   2. Bounded in-memory sliding-window fallback for local dev, standalone
//      Node/Docker deployments, and transient Upstash outages (or fail-closed
//      when `GY_RATE_LIMIT_FAIL_MODE=closed`).
//
// Designed to pair with Vercel Firewall / WAF rules at the CDN edge.

export type RateLimitTier = "read" | "write";
export type RateLimitBackend = "upstash" | "memory" | "fail-closed";

export interface RateLimitConfig {
  readMax: number;
  writeMax: number;
  windowSec: number;
  failMode: "fallback" | "closed";
  upstashUrl: string | null;
  upstashToken: string | null;
}

export interface RateLimitResult {
  allowed: boolean;
  tier: RateLimitTier;
  limit: number;
  remaining: number;
  resetEpochSec: number;
  retryAfterSec: number;
  backend: RateLimitBackend;
}

export interface RateLimitEnv {
  [key: string]: string | undefined;
  GY_RATE_LIMIT_READ_MAX?: string;
  GY_RATE_LIMIT_WRITE_MAX?: string;
  GY_RATE_LIMIT_WINDOW_SEC?: string;
  GY_RATE_LIMIT_FAIL_MODE?: string;
  UPSTASH_REDIS_REST_URL?: string;
  UPSTASH_REDIS_REST_TOKEN?: string;
}

const DEFAULT_READ_MAX = 60;
const DEFAULT_WRITE_MAX = 15;
const DEFAULT_WINDOW_SEC = 60;
const MAX_MEMORY_KEYS = 5_000;
const UPSTASH_TIMEOUT_MS = 1_500;

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function resolveRateLimitConfig(env: RateLimitEnv = process.env): RateLimitConfig {
  const upstashUrl = env.UPSTASH_REDIS_REST_URL?.trim() || null;
  const upstashToken = env.UPSTASH_REDIS_REST_TOKEN?.trim() || null;
  const failModeRaw = env.GY_RATE_LIMIT_FAIL_MODE?.trim().toLowerCase();

  return {
    readMax: parsePositiveInt(env.GY_RATE_LIMIT_READ_MAX, DEFAULT_READ_MAX),
    writeMax: parsePositiveInt(env.GY_RATE_LIMIT_WRITE_MAX, DEFAULT_WRITE_MAX),
    windowSec: parsePositiveInt(env.GY_RATE_LIMIT_WINDOW_SEC, DEFAULT_WINDOW_SEC),
    failMode: failModeRaw === "closed" ? "closed" : "fallback",
    upstashUrl: upstashUrl && upstashToken ? upstashUrl.replace(/\/+$/, "") : null,
    upstashToken: upstashUrl && upstashToken ? upstashToken : null,
  };
}

/**
 * Classify an `/api/gy/*` request into `write` (stricter) vs `read` tier.
 * Any non-GET/HEAD/OPTIONS method or the operator alert-ack route uses `write`.
 */
export function classifyApiRateLimitTier(pathname: string, method: string): RateLimitTier {
  const upper = method.toUpperCase();
  if (upper !== "GET" && upper !== "HEAD" && upper !== "OPTIONS") {
    return "write";
  }
  if (pathname.startsWith("/api/gy/d6/alerts/ack")) {
    return "write";
  }
  return "read";
}

/**
 * Extract the client IP from trusted proxy/Vercel headers.
 * Prefers Vercel's `x-vercel-forwarded-for`, then `x-real-ip`, then the first
 * address in `x-forwarded-for`. Normalized and bounded to prevent key bloat.
 */
export function extractClientIp(headers: Headers): string {
  const candidates = [
    headers.get("x-vercel-forwarded-for"),
    headers.get("x-real-ip"),
    headers.get("x-forwarded-for"),
  ];

  for (const raw of candidates) {
    if (!raw) continue;
    const first = raw.split(",")[0]?.trim();
    if (first && first.length <= 64 && /^[0-9a-fA-F:.]+$/.test(first)) {
      return first;
    }
  }

  return "unknown";
}

/**
 * Bounded in-memory sliding-window store used as local/standalone limiter
 * and Upstash fallback.
 */
export class InMemoryRateLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly maxKeys: number;

  constructor(maxKeys = MAX_MEMORY_KEYS) {
    this.maxKeys = maxKeys;
  }

  check(
    key: string,
    tier: RateLimitTier,
    limit: number,
    windowSec: number,
    nowMs = Date.now(),
  ): RateLimitResult {
    const windowMs = windowSec * 1_000;
    const cutoff = nowMs - windowMs;

    const existing = this.hits.get(key);
    const active = existing ? existing.filter((ts) => ts > cutoff) : [];

    // Maintain insertion-order recency for bounded eviction.
    if (this.hits.has(key)) {
      this.hits.delete(key);
    } else if (this.hits.size >= this.maxKeys) {
      const oldestKey = this.hits.keys().next().value;
      if (oldestKey !== undefined) {
        this.hits.delete(oldestKey);
      }
    }

    if (active.length >= limit) {
      this.hits.set(key, active);
      const oldestHit = active[0] ?? nowMs;
      const resetMs = oldestHit + windowMs;
      const retryAfterSec = Math.max(1, Math.ceil((resetMs - nowMs) / 1_000));
      return {
        allowed: false,
        tier,
        limit,
        remaining: 0,
        resetEpochSec: Math.ceil(resetMs / 1_000),
        retryAfterSec,
        backend: "memory",
      };
    }

    active.push(nowMs);
    this.hits.set(key, active);
    const oldestHit = active[0] ?? nowMs;
    const resetMs = oldestHit + windowMs;

    return {
      allowed: true,
      tier,
      limit,
      remaining: Math.max(0, limit - active.length),
      resetEpochSec: Math.ceil(resetMs / 1_000),
      retryAfterSec: 0,
      backend: "memory",
    };
  }

  clear(): void {
    this.hits.clear();
  }

  get size(): number {
    return this.hits.size;
  }
}

const defaultMemoryLimiter = new InMemoryRateLimiter();

export function resetDefaultMemoryRateLimiter(): void {
  defaultMemoryLimiter.clear();
}

interface UpstashPipelineEntry {
  result?: unknown;
  error?: string;
}

async function checkUpstashFixedWindow(
  key: string,
  tier: RateLimitTier,
  limit: number,
  windowSec: number,
  upstashUrl: string,
  upstashToken: string,
  nowMs: number,
  fetchImpl: typeof fetch,
): Promise<RateLimitResult> {
  const windowMs = windowSec * 1_000;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), UPSTASH_TIMEOUT_MS);

  try {
    const response = await fetchImpl(`${upstashUrl}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${upstashToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", key],
        ["PEXPIRE", key, windowMs, "NX"],
        ["PTTL", key],
      ]),
      cache: "no-store",
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Upstash REST returned HTTP ${response.status}`);
    }

    const payload = (await response.json()) as unknown;
    if (!Array.isArray(payload) || payload.length < 3) {
      throw new Error("Upstash REST returned malformed pipeline payload");
    }

    const incrEntry = payload[0] as UpstashPipelineEntry;
    const pttlEntry = payload[2] as UpstashPipelineEntry;

    if (incrEntry.error) {
      throw new Error(`Upstash INCR error: ${incrEntry.error}`);
    }

    const count = Number(incrEntry.result);
    if (!Number.isFinite(count) || count < 1) {
      throw new Error(`Upstash INCR returned non-positive count: ${String(incrEntry.result)}`);
    }

    const rawPttl = Number(pttlEntry.result);
    const ttlMs = Number.isFinite(rawPttl) && rawPttl > 0 ? rawPttl : windowMs;
    const resetMs = nowMs + ttlMs;
    const allowed = count <= limit;

    return {
      allowed,
      tier,
      limit,
      remaining: Math.max(0, limit - count),
      resetEpochSec: Math.ceil(resetMs / 1_000),
      retryAfterSec: allowed ? 0 : Math.max(1, Math.ceil(ttlMs / 1_000)),
      backend: "upstash",
    };
  } finally {
    clearTimeout(timeout);
  }
}

export interface CheckApiRateLimitOptions {
  pathname: string;
  method: string;
  headers: Headers;
  env?: RateLimitEnv;
  nowMs?: number;
  fetchImpl?: typeof fetch;
  memoryLimiter?: InMemoryRateLimiter;
}

/**
 * Evaluate the rate limit for an `/api/gy/*` request.
 * Uses Upstash Redis REST when configured; falls back to bounded in-memory
 * limiting (or fail-closed 429 when `GY_RATE_LIMIT_FAIL_MODE=closed`).
 */
export async function checkApiRateLimit(
  options: CheckApiRateLimitOptions,
): Promise<RateLimitResult> {
  const config = resolveRateLimitConfig(options.env ?? process.env);
  const tier = classifyApiRateLimitTier(options.pathname, options.method);
  const limit = tier === "write" ? config.writeMax : config.readMax;
  const clientIp = extractClientIp(options.headers);
  const nowMs = options.nowMs ?? Date.now();
  const key = `gy:rl:${tier}:${clientIp}`;
  const limiter = options.memoryLimiter ?? defaultMemoryLimiter;

  if (config.upstashUrl && config.upstashToken) {
    try {
      return await checkUpstashFixedWindow(
        key,
        tier,
        limit,
        config.windowSec,
        config.upstashUrl,
        config.upstashToken,
        nowMs,
        options.fetchImpl ?? fetch,
      );
    } catch {
      if (config.failMode === "closed") {
        const resetEpochSec = Math.ceil((nowMs + config.windowSec * 1_000) / 1_000);
        return {
          allowed: false,
          tier,
          limit,
          remaining: 0,
          resetEpochSec,
          retryAfterSec: config.windowSec,
          backend: "fail-closed",
        };
      }
      // Fall through to in-memory sliding-window limiter.
    }
  }

  return limiter.check(key, tier, limit, config.windowSec, nowMs);
}

/** Build standard rate-limit response headers for both allowed and 429 responses. */
export function buildRateLimitHeaders(result: RateLimitResult): Record<string, string> {
  const headers: Record<string, string> = {
    "X-RateLimit-Limit": String(result.limit),
    "X-RateLimit-Remaining": String(result.remaining),
    "X-RateLimit-Reset": String(result.resetEpochSec),
  };
  if (!result.allowed && result.retryAfterSec > 0) {
    headers["Retry-After"] = String(result.retryAfterSec);
  }
  return headers;
}
