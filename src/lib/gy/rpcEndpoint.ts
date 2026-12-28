import { clusterApiUrl } from "@solana/web3.js";
import { resolveTelemetryCluster } from "./data";

export type WalletCluster = "devnet" | "testnet" | "mainnet-beta";

export const WALLET_CLUSTERS: ReadonlyArray<{
  id: WalletCluster;
  label: string;
}> = [
  { id: "devnet", label: "Devnet" },
  { id: "testnet", label: "Testnet" },
  { id: "mainnet-beta", label: "Mainnet" },
];

export function isWalletCluster(value: string | null | undefined): value is WalletCluster {
  return value === "devnet" || value === "testnet" || value === "mainnet-beta";
}

function isLoopbackHost(hostname: string): boolean {
  return hostname === "127.0.0.1" || hostname === "localhost" || hostname === "[::1]" || hostname === "::1";
}

/**
 * Resolve the browser Solana RPC endpoint for the selected wallet cluster.
 * When `cluster` matches the build-time telemetry cluster (or is omitted),
 * honors validated NEXT_PUBLIC_SOLANA_RPC_URL (https:// or loopback http://).
 * When the user switches to a different cluster in the wallet selector, falls
 * back to that cluster's canonical public RPC so requests never cross networks.
 */
export function resolveWalletRpcEndpoint(cluster?: WalletCluster): string {
  const defaultCluster = resolveTelemetryCluster();
  const activeCluster: WalletCluster = cluster ?? defaultCluster;

  if (activeCluster === defaultCluster) {
    const configured = process.env.NEXT_PUBLIC_SOLANA_RPC_URL?.trim();
    if (configured) {
      try {
        const url = new URL(configured);
        if (url.protocol === "https:" || (url.protocol === "http:" && isLoopbackHost(url.hostname))) {
          return url.toString();
        }
      } catch {
        // Fall through to canonical cluster endpoint.
      }
    }
  }

  return clusterApiUrl(activeCluster);
}

/** Backward-compatible alias for callers expecting the default telemetry RPC. */
export function resolveDevnetRpcEndpoint(): string {
  return resolveWalletRpcEndpoint();
}
