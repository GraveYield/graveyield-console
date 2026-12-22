"use client";

import { useCallback, useMemo } from "react";
import { ThemeProvider } from "next-themes";
import type { WalletError } from "@solana/wallet-adapter-base";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { resolveDevnetRpcEndpoint } from "@/lib/gy/rpcEndpoint";
import { toast } from "@/hooks/use-toast";

/**
 * Root client providers: dark/light theme + Solana wallet stack on devnet
 * (Wallet Standard + Solana Mobile Wallet Adapter auto-discovery).
 * RPC endpoint is centralized in src/lib/gy/rpcEndpoint.ts.
 */
export function SolanaProviders({ children }: { children: React.ReactNode }) {
  const endpoint = useMemo(() => resolveDevnetRpcEndpoint(), []);
  // Keep a stable array reference so WalletProvider does not tear down and
  // re-register Wallet Standard / Mobile Wallet Adapters between renders.
  const wallets = useMemo(() => [], []);

  const onWalletError = useCallback((error: WalletError) => {
    const msg = error.message || error.name || "Could not connect to wallet.";
    // Ignore benign silent-autoconnect rejections when no prior session exists.
    if (/not selected/i.test(msg)) return;
    toast({
      title: "Wallet connection failed",
      description: msg,
      variant: "destructive",
    });
  }, []);

  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="light"
      enableSystem={false}
      storageKey="gy-console-theme"
      disableTransitionOnChange
    >
      <ConnectionProvider endpoint={endpoint}>
        <WalletProvider wallets={wallets} autoConnect onError={onWalletError}>
          {children}
        </WalletProvider>
      </ConnectionProvider>
    </ThemeProvider>
  );
}
