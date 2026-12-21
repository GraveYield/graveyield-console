"use client";

import { useMemo } from "react";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { resolveDevnetRpcEndpoint } from "@/lib/gy/rpcEndpoint";

/**
 * Solana wallet stack on devnet (Wallet Standard auto-discovery).
 * RPC endpoint is centralized in src/lib/gy/rpcEndpoint.ts.
 */
export function SolanaProviders({ children }: { children: React.ReactNode }) {
  const endpoint = useMemo(() => resolveDevnetRpcEndpoint(), []);

  return (
    <ConnectionProvider endpoint={endpoint}>
      <WalletProvider wallets={[]} autoConnect>
        {children}
      </WalletProvider>
    </ConnectionProvider>
  );
}
