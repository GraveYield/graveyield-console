import { clusterApiUrl } from "@solana/web3.js";

/**
 * Single source of truth for the browser Solana Devnet RPC endpoint.
 * Env-overridable via NEXT_PUBLIC_SOLANA_RPC_URL for dedicated/quota-ed RPCs;
 * defaults to Solana devnet (never mainnet unless explicitly configured).
 */
export function resolveDevnetRpcEndpoint(): string {
  const configured = process.env.NEXT_PUBLIC_SOLANA_RPC_URL?.trim();
  if (configured && configured.startsWith("https://")) {
    return configured;
  }
  return clusterApiUrl("devnet");
}
