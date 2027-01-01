import { NextResponse, type NextRequest } from "next/server";
import {
  NONCE_HEADER,
  buildContentSecurityPolicy,
  generateCspNonce,
} from "./lib/gy/securityHeaders";
import {
  buildRateLimitHeaders,
  checkApiRateLimit,
} from "./lib/gy/rateLimit";

/**
 * Next.js 16 edge proxy (CON-06 + CON-07):
 *   1. Enforces distributed/fallback rate limiting on `/api/gy/*` routes.
 *   2. Generates a cryptographic per-request CSP nonce and attaches a strict
 *      nonce-based Content-Security-Policy (zero `'unsafe-inline'` in
 *      `script-src`, narrowed `connect-src`) to both forwarded request headers
 *      (for Next.js automatic script noncing) and HTTP responses.
 */
export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;
  const nonce = generateCspNonce();
  const csp = buildContentSecurityPolicy({ nonce });

  if (pathname === "/api/gy" || pathname.startsWith("/api/gy/")) {
    const rateLimit = await checkApiRateLimit({
      pathname,
      method: request.method,
      headers: request.headers,
    });
    const rlHeaders = buildRateLimitHeaders(rateLimit);

    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          error: "rate_limited",
          message: "Too many requests. Please retry after the rate-limit window resets.",
          retryAfterSec: rateLimit.retryAfterSec,
        },
        {
          status: 429,
          headers: {
            ...rlHeaders,
            "Cache-Control": "no-store",
            "Content-Security-Policy": csp,
          },
        },
      );
    }

    const requestHeaders = new Headers(request.headers);
    requestHeaders.set(NONCE_HEADER, nonce);
    requestHeaders.set("Content-Security-Policy", csp);

    const response = NextResponse.next({
      request: { headers: requestHeaders },
    });
    response.headers.set("Content-Security-Policy", csp);
    for (const [k, v] of Object.entries(rlHeaders)) {
      response.headers.set(k, v);
    }
    return response;
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(NONCE_HEADER, nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    /*
     * Always run on /api/gy/* without prefetch exemptions so callers cannot
     * bypass CON-07 rate limiting via `next-router-prefetch` or
     * `purpose: prefetch` headers.
     */
    "/api/gy/:path*",
    /*
     * Run on all application pages, skipping static Next.js chunks, image
     * optimization, static public assets, and Next.js router prefetches.
     */
    {
      source: "/((?!api/gy(?:/|$)|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?)$).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
