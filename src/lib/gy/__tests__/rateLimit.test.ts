// API rate-limiting battery (CON-07: Vercel WAF / Upstash + bounded memory fallback).

/// <reference types="bun-types" />
import { describe, test, expect, beforeEach } from "bun:test";
import { NextRequest } from "next/server";

import { proxy } from "../../../proxy";
import {
  InMemoryRateLimiter,
  buildRateLimitHeaders,
  checkApiRateLimit,
  classifyApiRateLimitTier,
  extractClientIp,
  resetDefaultMemoryRateLimiter,
} from "../rateLimit";

describe("CON-07 API rate limiting", () => {
  beforeEach(() => {
    resetDefaultMemoryRateLimiter();
  });

  test("classifyApiRateLimitTier separates read GET routes from mutating/operator routes", () => {
    expect(classifyApiRateLimitTier("/api/gy/snapshot", "GET")).toBe("read");
    expect(classifyApiRateLimitTier("/api/gy/claims", "GET")).toBe("read");
    expect(classifyApiRateLimitTier("/api/gy/fleet", "GET")).toBe("read");
    expect(classifyApiRateLimitTier("/api/gy/fleet/deploy-gate", "GET")).toBe("read");
    expect(classifyApiRateLimitTier("/api/gy/d6/watchlist", "GET")).toBe("read");

    expect(classifyApiRateLimitTier("/api/gy/d6/alerts/ack", "POST")).toBe("write");
    expect(classifyApiRateLimitTier("/api/gy/d6/alerts/ack", "GET")).toBe("write");
    expect(classifyApiRateLimitTier("/api/gy/snapshot", "POST")).toBe("write");
  });

  test("extractClientIp prefers trusted Vercel/proxy headers and rejects malformed values", () => {
    const h1 = new Headers({
      "x-vercel-forwarded-for": "203.0.113.10, 10.0.0.1",
      "x-forwarded-for": "198.51.100.5",
    });
    expect(extractClientIp(h1)).toBe("203.0.113.10");

    const h2 = new Headers({ "x-real-ip": "2001:db8::42" });
    expect(extractClientIp(h2)).toBe("2001:db8::42");

    const h3 = new Headers({ "x-forwarded-for": "malicious;value\r\n" });
    expect(extractClientIp(h3)).toBe("unknown");
  });

  test("InMemoryRateLimiter enforces sliding window, returns 429 metadata, and resets after window", () => {
    const limiter = new InMemoryRateLimiter(100);
    const t0 = 1_700_000_000_000;

    const r1 = limiter.check("k1", "read", 2, 60, t0);
    const r2 = limiter.check("k1", "read", 2, 60, t0 + 1_000);
    const r3 = limiter.check("k1", "read", 2, 60, t0 + 2_000);

    expect(r1.allowed).toBe(true);
    expect(r1.remaining).toBe(1);
    expect(r2.allowed).toBe(true);
    expect(r2.remaining).toBe(0);
    expect(r3.allowed).toBe(false);
    expect(r3.remaining).toBe(0);
    expect(r3.retryAfterSec).toBeGreaterThanOrEqual(58);

    const headers = buildRateLimitHeaders(r3);
    expect(headers["X-RateLimit-Limit"]).toBe("2");
    expect(headers["X-RateLimit-Remaining"]).toBe("0");
    expect(headers["Retry-After"]).toBe(String(r3.retryAfterSec));

    // After window expires, requests are allowed again.
    const r4 = limiter.check("k1", "read", 2, 60, t0 + 61_000);
    expect(r4.allowed).toBe(true);
    expect(r4.remaining).toBe(1);
  });

  test("InMemoryRateLimiter bounds key cardinality via oldest-entry eviction", () => {
    const limiter = new InMemoryRateLimiter(3);
    const t0 = 1_700_000_000_000;
    limiter.check("ip1", "read", 5, 60, t0);
    limiter.check("ip2", "read", 5, 60, t0 + 1);
    limiter.check("ip3", "read", 5, 60, t0 + 2);
    limiter.check("ip4", "read", 5, 60, t0 + 3);
    expect(limiter.size).toBe(3);
  });

  test("checkApiRateLimit uses Upstash REST pipeline when configured", async () => {
    let seenUrl = "";
    let seenAuth = "";
    let seenBody = "";
    const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      seenUrl = String(input);
      seenAuth = (init?.headers as Record<string, string>)?.Authorization ?? "";
      seenBody = String(init?.body ?? "");
      return new Response(
        JSON.stringify([{ result: 16 }, { result: 1 }, { result: 42_000 }]),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as unknown as typeof fetch;

    const result = await checkApiRateLimit({
      pathname: "/api/gy/d6/alerts/ack",
      method: "POST",
      headers: new Headers({ "x-vercel-forwarded-for": "203.0.113.55" }),
      env: {
        UPSTASH_REDIS_REST_URL: "https://example.upstash.io/",
        UPSTASH_REDIS_REST_TOKEN: "test-token-123",
        GY_RATE_LIMIT_WRITE_MAX: "15",
        GY_RATE_LIMIT_WINDOW_SEC: "60",
      },
      nowMs: 1_700_000_000_000,
      fetchImpl: mockFetch,
    });

    expect(seenUrl).toBe("https://example.upstash.io/pipeline");
    expect(seenAuth).toBe("Bearer test-token-123");
    expect(seenBody).toContain("gy:rl:write:203.0.113.55");
    expect(result.backend).toBe("upstash");
    expect(result.allowed).toBe(false);
    expect(result.remaining).toBe(0);
    expect(result.retryAfterSec).toBe(42);
  });

  test("checkApiRateLimit falls back to memory or fails closed on Upstash error", async () => {
    const failingFetch = (async () => {
      throw new Error("network down");
    }) as unknown as typeof fetch;

    const fallback = await checkApiRateLimit({
      pathname: "/api/gy/snapshot",
      method: "GET",
      headers: new Headers({ "x-real-ip": "198.51.100.7" }),
      env: {
        UPSTASH_REDIS_REST_URL: "https://example.upstash.io",
        UPSTASH_REDIS_REST_TOKEN: "test-token",
        GY_RATE_LIMIT_FAIL_MODE: "fallback",
      },
      fetchImpl: failingFetch,
      memoryLimiter: new InMemoryRateLimiter(),
    });
    expect(fallback.backend).toBe("memory");
    expect(fallback.allowed).toBe(true);

    const closed = await checkApiRateLimit({
      pathname: "/api/gy/d6/alerts/ack",
      method: "POST",
      headers: new Headers({ "x-real-ip": "198.51.100.7" }),
      env: {
        UPSTASH_REDIS_REST_URL: "https://example.upstash.io",
        UPSTASH_REDIS_REST_TOKEN: "test-token",
        GY_RATE_LIMIT_FAIL_MODE: "closed",
      },
      fetchImpl: failingFetch,
      memoryLimiter: new InMemoryRateLimiter(),
    });
    expect(closed.backend).toBe("fail-closed");
    expect(closed.allowed).toBe(false);
    expect(closed.retryAfterSec).toBe(60);
  });

  test("proxy() enforces rate limits on /api/gy/* and returns 429 JSON with headers", async () => {
    const prevWriteMax = process.env.GY_RATE_LIMIT_WRITE_MAX;
    process.env.GY_RATE_LIMIT_WRITE_MAX = "2";
    try {
      const makeReq = () =>
        new NextRequest("https://console.graveyield.xyz/api/gy/d6/alerts/ack", {
          method: "POST",
          headers: { "x-vercel-forwarded-for": "203.0.113.99" },
        });

      const r1 = await proxy(makeReq());
      const r2 = await proxy(makeReq());
      const r3 = await proxy(makeReq());

      expect(r1.status).toBe(200);
      expect(r1.headers.get("X-RateLimit-Limit")).toBe("2");
      expect(r1.headers.get("X-RateLimit-Remaining")).toBe("1");
      expect(r2.status).toBe(200);
      expect(r2.headers.get("X-RateLimit-Remaining")).toBe("0");

      expect(r3.status).toBe(429);
      expect(r3.headers.get("Retry-After")).toBeTruthy();
      expect(r3.headers.get("Content-Security-Policy")).toContain("default-src 'self'");
      const body = (await r3.json()) as { error: string; retryAfterSec: number };
      expect(body.error).toBe("rate_limited");
      expect(body.retryAfterSec).toBeGreaterThanOrEqual(1);
    } finally {
      if (prevWriteMax === undefined) delete process.env.GY_RATE_LIMIT_WRITE_MAX;
      else process.env.GY_RATE_LIMIT_WRITE_MAX = prevWriteMax;
    }
  });
});
