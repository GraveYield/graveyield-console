"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useSyncExternalStore,
} from "react";
import { ThemeProvider } from "next-themes";
import type { Adapter, WalletError } from "@solana/wallet-adapter-base";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { resolveTelemetryCluster } from "@/lib/gy/data";
import {
  isWalletCluster,
  resolveWalletRpcEndpoint,
  type WalletCluster,
} from "@/lib/gy/rpcEndpoint";
import { toast } from "@/hooks/use-toast";

const WALLET_CLUSTER_STORAGE_KEY = "gy-wallet-cluster";
const clusterListeners = new Set<() => void>();

function subscribeWalletCluster(listener: () => void): () => void {
  clusterListeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === WALLET_CLUSTER_STORAGE_KEY) listener();
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    clusterListeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

function readStoredWalletCluster(): WalletCluster | null {
  try {
    const saved = window.localStorage.getItem(WALLET_CLUSTER_STORAGE_KEY);
    return isWalletCluster(saved) ? saved : null;
  } catch {
    return null;
  }
}

export interface WalletClusterState {
  cluster: WalletCluster;
  defaultCluster: WalletCluster;
  setCluster: (cluster: WalletCluster) => void;
}

const WalletClusterContext = createContext<WalletClusterState>({
  cluster: "devnet",
  defaultCluster: "devnet",
  setCluster: () => {},
});

export function useWalletCluster(): WalletClusterState {
  return useContext(WalletClusterContext);
}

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
 * Root client providers: dark/light theme + Solana wallet stack supporting
 * Devnet, Testnet, and Mainnet-beta wallet connections (read-only on Mainnet;
 * OD-6 and gate locks remain enforced).
 * RPC endpoint resolution is centralized in src/lib/gy/rpcEndpoint.ts.
 */
export function SolanaProviders({
  children,
  nonce,
}: {
  children: React.ReactNode;
  nonce?: string;
}) {
  const defaultCluster: WalletCluster = useMemo(() => resolveTelemetryCluster(), []);
  const storedCluster = useSyncExternalStore<WalletCluster | null>(
    subscribeWalletCluster,
    readStoredWalletCluster,
    () => null,
  );
  const cluster: WalletCluster = storedCluster ?? defaultCluster;

  const setCluster = useCallback((next: WalletCluster) => {
    try {
      window.localStorage.setItem(WALLET_CLUSTER_STORAGE_KEY, next);
    } catch {
      // Ignore storage access errors (private browsing / restricted iframes).
    }
    clusterListeners.forEach((listener) => listener());
  }, []);

  const clusterValue = useMemo<WalletClusterState>(
    () => ({ cluster, defaultCluster, setCluster }),
    [cluster, defaultCluster, setCluster],
  );

  const endpoint = useMemo(() => resolveWalletRpcEndpoint(cluster), [cluster]);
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
      nonce={nonce}
    >
      <WalletClusterContext.Provider value={clusterValue}>
        <ConnectionProvider endpoint={endpoint}>
          <WalletProvider wallets={wallets} autoConnect={shouldAutoConnect} onError={onWalletError}>
            <WalletConnectGuardContext.Provider value={guard}>
              {children}
            </WalletConnectGuardContext.Provider>
          </WalletProvider>
        </ConnectionProvider>
      </WalletClusterContext.Provider>
    </ThemeProvider>
  );
}
