"use client";

import { createContext, useCallback, useContext, useMemo, useRef } from "react";
import { ThemeProvider } from "next-themes";
import type { Adapter, WalletError } from "@solana/wallet-adapter-base";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { resolveDevnetRpcEndpoint } from "@/lib/gy/rpcEndpoint";
import { toast } from "@/hooks/use-toast";

export interface WalletConnectGuard {
  /** Mark an adapter as having a user-click-initiated connect() in flight so
   *  WalletProvider's autoConnect effect does not fire a second connect(). */
  beginUserConnect: (adapter: Adapter) => void;
  /** True when WalletProvider's onError already toasted an error for this adapter
   *  during the current user-click attempt. */
  hasProviderToasted: (adapter: Adapter) => boolean;
}

const WalletConnectGuardContext = createContext<WalletConnectGuard>({
  beginUserConnect: () => {},
  hasProviderToasted: () => false,
});

export function useWalletConnectGuard(): WalletConnectGuard {
  return useContext(WalletConnectGuardContext);
}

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
  const skipAutoConnectRef = useRef<WeakSet<Adapter>>(new WeakSet());
  const toastedAdaptersRef = useRef<WeakSet<Adapter>>(new WeakSet());

  const guard = useMemo<WalletConnectGuard>(
    () => ({
      beginUserConnect: (adapter: Adapter) => {
        skipAutoConnectRef.current.add(adapter);
        toastedAdaptersRef.current.delete(adapter);
      },
      hasProviderToasted: (adapter: Adapter) => toastedAdaptersRef.current.has(adapter),
    }),
    [],
  );

  const shouldAutoConnect = useCallback(async (adapter: Adapter) => {
    if (skipAutoConnectRef.current.has(adapter)) {
      return false;
    }
    return true;
  }, []);

  const onWalletError = useCallback((error: WalletError, adapter?: Adapter) => {
    const msg = error.message || error.name || "Could not connect to wallet.";
    // Ignore benign silent-autoconnect rejections when no prior session exists.
    if (/not selected/i.test(msg)) return;
    if (adapter) toastedAdaptersRef.current.add(adapter);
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
        <WalletProvider wallets={wallets} autoConnect={shouldAutoConnect} onError={onWalletError}>
          <WalletConnectGuardContext.Provider value={guard}>
            {children}
          </WalletConnectGuardContext.Provider>
        </WalletProvider>
      </ConnectionProvider>
    </ThemeProvider>
  );
}
