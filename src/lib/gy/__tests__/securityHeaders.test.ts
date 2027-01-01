// Security headers & CON-06 nonce-based CSP battery.
//
// The console is a wallet-connected surface: it must refuse framing
// (clickjacking), refuse MIME sniffing, minimize referrer leakage, carry a
// per-request nonce-based CSP with zero `'unsafe-inline'` in `script-src`,
// and narrow `connect-src` to explicit Solana RPC + MWA loopback origins
// (zero wildcard `https:` or `wss:`).

/// <reference types="bun-types" />
import { describe, test, expect } from "bun:test";
import { NextRequest } from "next/server";

import nextConfig from "../../../../next.config";
import { config as proxyConfig, proxy } from "../../../proxy";
import {
  NONCE_HEADER,
  buildContentSecurityPolicy,
  generateCspNonce,
  parseAllowedConnectOrigins,
  resolveConnectSrcOrigins,
} from "../securityHeaders";

type HeaderRow = { key: string; value: string };
type HeaderTable = { source: string; headers: HeaderRow[] };

async function headerTables(): Promise<HeaderTable[]> {
  const h = nextConfig.headers;
  if (typeof h !== "function") throw new Error("next.config headers() is missing");
  const fn = h as unknown as () => Promise<HeaderTable[]>;
  return await fn();
}

function getDirective(csp: string, name: string): string {
  const part = csp
    .split(";")
    .map((s) => s.trim())
    .find((s) => s.startsWith(`${name} `) || s === name);
  if (!part) throw new Error(`Missing CSP directive: ${name}`);
  return part;
}

const tablesPromise = headerTables();

describe("static security headers (next.config.ts)", () => {
  test("headers() applies one table to every route with static non-CSP headers", async () => {
    const tables = await tablesPromise;
    expect(tables.length).toBe(1);
    expect(tables[0]!.source).toBe("/:path*");
    expect(tables[0]!.headers.length).toBeGreaterThanOrEqual(5);
    // CSP is emitted dynamically per request in src/proxy.ts (no duplicate static header).
    expect(tables[0]!.headers.find((h) => h.key === "Content-Security-Policy")).toBeUndefined();
  });

  test("HSTS, X-Frame-Options DENY, nosniff, referrer, and permissions are present", async () => {
    const tables = await tablesPromise;
    const h = (k: string) => tables[0]!.headers.find((x) => x.key === k)?.value;
    expect(h("Strict-Transport-Security")).toContain("max-age=63072000");
    expect(h("X-Frame-Options")).toBe("DENY");
    expect(h("X-Content-Type-Options")).toBe("nosniff");
    expect(h("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(h("Permissions-Policy")).toContain("camera=()");
    expect(h("Permissions-Policy")).toContain("microphone=()");
    expect(h("Permissions-Policy")).toContain("payment=()");
  });

  test("the runtime banner is off (poweredByHeader)", () => {
    expect(nextConfig.poweredByHeader).toBe(false);
  });
});

describe("CON-06 nonce-based CSP & narrowed connect-src", () => {
  test("generateCspNonce produces unique 128-bit base64 nonces", () => {
    const a = generateCspNonce();
    const b = generateCspNonce();
    expect(a).not.toBe(b);
    expect(a.length).toBe(24);
    expect(/^[A-Za-z0-9+/]+=*$/.test(a)).toBe(true);
  });

  test("production CSP uses per-request nonce with zero 'unsafe-inline' or 'unsafe-eval' in script-src", () => {
    const nonce = generateCspNonce();
    const csp = buildContentSecurityPolicy({ nonce, isDev: false, env: {} });
    const scriptSrc = getDirective(csp, "script-src");

    expect(scriptSrc).toContain("'self'");
    expect(scriptSrc).toContain(`'nonce-${nonce}'`);
    expect(scriptSrc).toContain("'strict-dynamic'");
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(scriptSrc).not.toContain("'unsafe-eval'");

    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("upgrade-insecure-requests");
  });

  test("production connect-src removes wildcard https:/wss: while keeping canonical RPCs and MWA loopback", () => {
    const csp = buildContentSecurityPolicy({ nonce: generateCspNonce(), isDev: false, env: {} });
    const connectSrc = getDirective(csp, "connect-src");
    const tokens = connectSrc.split(/\s+/).slice(1);

    expect(tokens).not.toContain("https:");
    expect(tokens).not.toContain("wss:");
    expect(tokens).not.toContain("ws:");
    expect(tokens).not.toContain("*");

    expect(tokens).toContain("'self'");
    expect(tokens).toContain("https://api.devnet.solana.com");
    expect(tokens).toContain("wss://api.devnet.solana.com");
    expect(tokens).toContain("https://api.testnet.solana.com");
    expect(tokens).toContain("wss://api.testnet.solana.com");
    expect(tokens).toContain("https://api.mainnet-beta.solana.com");
    expect(tokens).toContain("wss://api.mainnet-beta.solana.com");
    // Android Solana Mobile Wallet Adapter loopback WebSocket.
    expect(tokens).toContain("ws://127.0.0.1:*");
    expect(tokens).toContain("ws://localhost:*");
  });

  test("custom NEXT_PUBLIC_SOLANA_RPC_URL adds origin + paired wss origin without leaking credentials or query keys", () => {
    const origins = resolveConnectSrcOrigins(
      {
        NEXT_PUBLIC_SOLANA_RPC_URL:
          "https://user:pass@devnet.helius-rpc.com/v0/?api-key=SUPER_SECRET_KEY",
      },
      false,
    );
    expect(origins).toContain("https://devnet.helius-rpc.com");
    expect(origins).toContain("wss://devnet.helius-rpc.com");
    for (const token of origins) {
      expect(token).not.toContain("SUPER_SECRET_KEY");
      expect(token).not.toContain("user:pass");
    }
  });

  test("parseAllowedConnectOrigins rejects wildcards, non-loopback http/ws, and malformed URLs", () => {
    expect(parseAllowedConnectOrigins("https://*.evil.example")).toEqual([]);
    expect(parseAllowedConnectOrigins("http://evil.example:8899")).toEqual([]);
    expect(parseAllowedConnectOrigins("ws://evil.example:8900")).toEqual([]);
    expect(parseAllowedConnectOrigins("javascript:alert(1)")).toEqual([]);
    expect(parseAllowedConnectOrigins("not-a-url")).toEqual([]);
    expect(parseAllowedConnectOrigins("http://127.0.0.1:8899")).toEqual([
      "http://127.0.0.1:8899",
      "ws://127.0.0.1:8899",
    ]);
  });

  test("proxy() emits unique per-request nonces and attaches Content-Security-Policy on page requests", async () => {
    const req1 = new NextRequest("https://console.graveyield.xyz/");
    const req2 = new NextRequest("https://console.graveyield.xyz/");
    const res1 = await proxy(req1);
    const res2 = await proxy(req2);

    const csp1 = res1.headers.get("Content-Security-Policy");
    const csp2 = res2.headers.get("Content-Security-Policy");
    expect(csp1).toBeTruthy();
    expect(csp2).toBeTruthy();
    expect(csp1).not.toBe(csp2);

    const script1 = getDirective(csp1!, "script-src");
    expect(script1).toContain("'nonce-");
    expect(script1).not.toContain("'unsafe-inline'");
    expect(NONCE_HEADER).toBe("x-nonce");
  });

  test("proxy config.matcher protects /api/gy/* unconditionally without prefetch bypass", () => {
    const matchers = proxyConfig.matcher;
    expect(Array.isArray(matchers)).toBe(true);
    expect(matchers).toContain("/api/gy/:path*");
    const pageMatcher = matchers.find(
      (entry) => typeof entry === "object" && entry !== null && "missing" in entry,
    );
    expect(pageMatcher).toBeDefined();
    expect((pageMatcher as { source: string }).source).toContain("api/gy");
  });
});
