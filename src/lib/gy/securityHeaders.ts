// Edge-safe security header and nonce-based CSP builder (CON-06).
//
// Shared by:
//   - src/proxy.ts      (per-request nonce + dynamic Content-Security-Policy)
//   - next.config.ts    (static non-CSP security headers for all routes & assets)
//   - bun test          (securityHeaders.test.ts)
//
// Keep this module free of Node-only imports and TS path aliases so both the
// Next.js Edge/Proxy runtime and next.config.ts can import it directly.

export const NONCE_HEADER = "x-nonce";

export interface SecurityHeaderRow {
  readonly key: string;
  readonly value: string;
}

/**
 * Static security headers applied to every route (including static assets that
 * bypass src/proxy.ts). Content-Security-Policy is emitted dynamically per
 * request in src/proxy.ts with a fresh cryptographic nonce (CON-06).
 */
export const STATIC_SECURITY_HEADERS: readonly SecurityHeaderRow[] = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
];

/** Canonical public Solana RPC origins used by the cluster switcher. */
const CANONICAL_SOLANA_RPC_ORIGINS: readonly string[] = [
  "https://api.devnet.solana.com",
  "wss://api.devnet.solana.com",
  "https://api.testnet.solana.com",
  "wss://api.testnet.solana.com",
  "https://api.mainnet-beta.solana.com",
  "wss://api.mainnet-beta.solana.com",
];

/**
 * Solana Mobile Wallet Adapter (Android) associates over local loopback
 * WebSockets even in production builds.
 */
const MWA_LOOPBACK_WS_ORIGINS: readonly string[] = [
  "ws://127.0.0.1:*",
  "ws://localhost:*",
];

const DEV_LOOPBACK_HTTP_ORIGINS: readonly string[] = [
  "http://127.0.0.1:*",
  "http://localhost:*",
];

function isLoopbackHost(hostname: string): boolean {
  return (
    hostname === "127.0.0.1" ||
    hostname === "localhost" ||
    hostname === "[::1]" ||
    hostname === "::1"
  );
}

/**
 * Parse a single candidate RPC or extra connect-src URL into validated CSP
 * origin token(s). Strips credentials, paths, and query parameters so API keys
 * in query strings never leak into response headers.
 *
 * Returns an empty array for invalid, wildcard, or non-loopback plaintext URLs.
 */
export function parseAllowedConnectOrigins(rawUrl: string | null | undefined): string[] {
  const trimmed = rawUrl?.trim();
  if (!trimmed || trimmed.includes("*") || /\s/.test(trimmed)) {
    return [];
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return [];
  }

  const proto = parsed.protocol;
  const host = parsed.host;
  if (!host) return [];

  if (proto === "https:") {
    return [`https://${host}`, `wss://${host}`];
  }
  if (proto === "wss:") {
    return [`wss://${host}`];
  }
  if ((proto === "http:" || proto === "ws:") && isLoopbackHost(parsed.hostname)) {
    if (proto === "http:") {
      return [`http://${host}`, `ws://${host}`];
    }
    return [`ws://${host}`];
  }

  return [];
}

export interface CspEnv {
  [key: string]: string | undefined;
  NEXT_PUBLIC_SOLANA_RPC_URL?: string;
  NEXT_PUBLIC_CSP_CONNECT_SRC_EXTRA?: string;
}

/**
 * Resolve the narrowed connect-src allowlist (CON-06).
 * Eliminates wildcard `https:` and `wss:` while preserving:
 *   - `'self'` (same-origin `/api/gy/*` routes)
 *   - Canonical Solana Devnet, Testnet, and Mainnet-beta HTTPS + WSS RPCs
 *   - Validated `NEXT_PUBLIC_SOLANA_RPC_URL` origin (+ paired `wss://` origin)
 *   - Optional comma-separated `NEXT_PUBLIC_CSP_CONNECT_SRC_EXTRA` origins
 *   - Android Solana Mobile Wallet Adapter loopback WebSockets (`ws://127.0.0.1:*`, `ws://localhost:*`)
 *   - Localhost HTTP origins in development mode only
 */
export function resolveConnectSrcOrigins(
  env: CspEnv = process.env,
  isDev = process.env.NODE_ENV === "development",
): string[] {
  const origins = new Set<string>(["'self'"]);

  for (const origin of CANONICAL_SOLANA_RPC_ORIGINS) {
    origins.add(origin);
  }

  for (const origin of parseAllowedConnectOrigins(env.NEXT_PUBLIC_SOLANA_RPC_URL)) {
    origins.add(origin);
  }

  const extra = env.NEXT_PUBLIC_CSP_CONNECT_SRC_EXTRA?.trim();
  if (extra) {
    for (const part of extra.split(",")) {
      for (const origin of parseAllowedConnectOrigins(part)) {
        origins.add(origin);
      }
    }
  }

  for (const origin of MWA_LOOPBACK_WS_ORIGINS) {
    origins.add(origin);
  }

  if (isDev) {
    for (const origin of DEV_LOOPBACK_HTTP_ORIGINS) {
      origins.add(origin);
    }
  }

  return Array.from(origins);
}

/**
 * Generate a 128-bit cryptographic per-request CSP nonce (base64).
 * Uses Web Crypto API so it works identically in Edge, Node, and Bun.
 */
export function generateCspNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

export interface BuildCspOptions {
  nonce?: string;
  isDev?: boolean;
  env?: CspEnv;
}

/**
 * Build the per-request nonce-based Content-Security-Policy header value (CON-06).
 *
 * Production `script-src`: `'self' 'nonce-<nonce>' 'strict-dynamic'` (zero `'unsafe-inline'`, zero `'unsafe-eval'`).
 * Development `script-src`: adds `'unsafe-eval'` for Next.js Fast Refresh / React dev stack reconstruction.
 */
export function buildContentSecurityPolicy(options: BuildCspOptions = {}): string {
  const isDev = options.isDev ?? process.env.NODE_ENV === "development";
  const env = options.env ?? process.env;
  const connectSrc = resolveConnectSrcOrigins(env, isDev);

  const scriptTokens: string[] = ["'self'"];
  if (options.nonce) {
    scriptTokens.push(`'nonce-${options.nonce}'`, "'strict-dynamic'");
  }
  if (isDev) {
    scriptTokens.push("'unsafe-eval'");
  }

  const directives = [
    "default-src 'self'",
    `script-src ${scriptTokens.join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self'",
    `connect-src ${connectSrc.join(" ")}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];

  if (!isDev) {
    directives.push("upgrade-insecure-requests");
  }

  return directives.join("; ");
}
