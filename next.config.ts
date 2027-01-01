import path from "path";
import type { NextConfig } from "next";
import { STATIC_SECURITY_HEADERS } from "./src/lib/gy/securityHeaders";

// Pin the workspace/project root explicitly. Without this, Next infers the
// root from parent lockfiles — building this repo from a nested directory
// (CI checkout, sandbox deployer, monorepo) makes Turbopack treat a PARENT
// as root and lay standalone output under `<inferred-root>/<relative-path>`,
// so `.next/standalone/server.js` never exists where `start` expects it.
const root = path.resolve();

// ── Security headers (CON-06) ────────────────────────────────────────────
// Static non-CSP security headers apply to every route (including static
// assets that bypass src/proxy.ts). The per-request nonce-based
// Content-Security-Policy (zero `'unsafe-inline'` in `script-src`, narrowed
// `connect-src`) is emitted dynamically in `src/proxy.ts`.
const securityHeaders = STATIC_SECURITY_HEADERS.map((row) => ({ ...row }));

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: root,
  turbopack: {
    root,
  },
  reactStrictMode: false,
  // The runtime banner is fingerprint noise; drop it.
  poweredByHeader: false,
  async headers() {
    return [
      {
        // Every route — pages, static assets, and API envelopes alike.
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
