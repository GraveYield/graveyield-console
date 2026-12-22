"use client";

import { useMemo } from "react";
import { ThemeProvider } from "next-themes";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { resolveDevnetRpcEndpoint } from "@/lib/gy/rpcEndpoint";

/**
 * Root client providers: dark/light theme + Solana wallet stack on devnet
 * (Wallet Standard auto-discovery). RPC endpoint is centralized in
 * src/lib/gy/rpcEndpoint.ts.
 */
export function SolanaProviders({ children }: { children: React.ReactNode }) {
  const endpoint = useMemo(() => resolveDevnetRpcEndpoint(), []);

  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="light"
      enableSystem={false}
      storageKey="gy-console-theme"
      disableTransitionOnChange
    >
      <ConnectionProvider endpoint={endpoint}>
        <WalletProvider wallets={[]} autoConnect>
          {children}
        </WalletProvider>
      </ConnectionProvider>
    </ThemeProvider>
  );
}
