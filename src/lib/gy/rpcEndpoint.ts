import { clusterApiUrl } from "@solana/web3.js";
import { resolveTelemetryCluster } from "./data";

function isLoopbackHost(hostname: string): boolean {
  return hostname === "127.0.0.1" || hostname === "localhost" || hostname === "[::1]" || hostname === "::1";
}

/**
 * Single source of truth for the browser Solana Devnet RPC endpoint.
 * Env-overridable via NEXT_PUBLIC_SOLANA_RPC_URL for dedicated/quota-ed RPCs
 * (https://) or local-fork testing (loopback http://); defaults to Solana
 * devnet (never mainnet unless explicitly configured).
 */
export function resolveDevnetRpcEndpoint(): string {
  const configured = process.env.NEXT_PUBLIC_SOLANA_RPC_URL?.trim();
  if (configured) {
    try {
      const url = new URL(configured);
      if (url.protocol === "https:" || (url.protocol === "http:" && isLoopbackHost(url.hostname))) {
        return url.toString();
      }
    } catch {
      // Fall through to canonical devnet endpoint.
    }
  }
  return clusterApiUrl(resolveTelemetryCluster());
}
