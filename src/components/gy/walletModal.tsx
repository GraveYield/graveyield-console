"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import type { WalletName } from "@solana/wallet-adapter-base";
import { WalletReadyState } from "@solana/wallet-adapter-base";
import type { Wallet } from "@solana/wallet-adapter-react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { WALLET_CLUSTERS } from "@/lib/gy/rpcEndpoint";
import { InvariantCoreIcon } from "./icons";
import { useWalletCluster } from "./providers";

function MobileAdapterBadge({ size = "md" }: { size?: "md" | "sm" }) {
  const cls = size === "sm" ? "h-10 w-10 rounded-full" : "h-8 w-8 rounded-[10px]";
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center bg-[#121214] text-white ring-1 ring-black/[0.08] dark:bg-[#27272E] dark:ring-white/[0.12]",
        cls,
      )}
    >
      <svg
        viewBox="0 0 24 24"
        className="h-4.5 w-4.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="7" y="3" width="10" height="18" rx="2.5" />
        <line x1="11" y1="17.5" x2="13" y2="17.5" />
      </svg>
    </span>
  );
}

interface TopWalletSpec {
  id: string;
  label: string;
  matchNames: string[];
  desktopUrl: string;
  mobileDeepLink?: (href: string, origin: string) => string;
  iconSrc: string;
  roundFull?: boolean;
}

const TOP_WALLETS: TopWalletSpec[] = [
  {
    id: "phantom",
    label: "Phantom",
    matchNames: ["phantom"],
    desktopUrl: "https://phantom.app/download",
    mobileDeepLink: (href, origin) =>
      `https://phantom.app/ul/browse/${encodeURIComponent(href)}?ref=${encodeURIComponent(origin)}`,
    iconSrc: "/wallets/phantom.svg",
  },
  {
    id: "solflare",
    label: "Solflare",
    matchNames: ["solflare"],
    desktopUrl: "https://solflare.com/download",
    mobileDeepLink: (href, origin) =>
      `https://solflare.com/ul/v1/browse/${encodeURIComponent(href)}?ref=${encodeURIComponent(origin)}`,
    iconSrc: "/wallets/solflare.svg",
  },
  {
    id: "backpack",
    label: "Backpack",
    matchNames: ["backpack"],
    desktopUrl: "https://backpack.app/downloads",
    iconSrc: "/wallets/backpack.svg",
  },
  {
    id: "coinbase",
    label: "Coinbase",
    matchNames: ["coinbase wallet", "coinbase"],
    desktopUrl: "https://www.coinbase.com/wallet/downloads",
    mobileDeepLink: (href) => `https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(href)}`,
    iconSrc: "/wallets/coinbase.svg",
    roundFull: true,
  },
  {
    id: "okx",
    label: "OKX Wallet",
    matchNames: ["okx wallet", "okx"],
    desktopUrl: "https://www.okx.com/web3",
    mobileDeepLink: (href) =>
      `https://www.okx.com/download?deeplink=${encodeURIComponent(`okx://wallet/dapp/url?dappUrl=${encodeURIComponent(href)}`)}`,
    iconSrc: "/wallets/okx.svg",
  },
];

interface MoreWalletSpec {
  id: string;
  label: string;
  matchNames: string[];
  url: string;
  iconSrc: string;
  padded?: boolean;
}

const MORE_WALLETS: MoreWalletSpec[] = [
  {
    id: "brave",
    label: "Brave Wallet",
    matchNames: ["brave wallet", "brave"],
    url: "https://brave.com/wallet/",
    iconSrc: "/wallets/brave.svg",
    padded: true,
  },
  {
    id: "trust",
    label: "Trust Wallet",
    matchNames: ["trust", "trust wallet"],
    url: "https://trustwallet.com/download",
    iconSrc: "/wallets/trust.svg",
  },
  {
    id: "ledger",
    label: "Ledger",
    matchNames: ["ledger"],
    url: "https://www.ledger.com/ledger-live",
    iconSrc: "/wallets/ledger.svg",
  },
  {
    id: "glow",
    label: "Glow",
    matchNames: ["glow"],
    url: "https://glow.app/",
    iconSrc: "/wallets/glow.svg",
  },
  {
    id: "bitget",
    label: "Bitget Wallet",
    matchNames: ["bitget wallet", "bitget"],
    url: "https://web3.bitget.com/",
    iconSrc: "/wallets/bitget.svg",
  },
];

function findDetectedAdapter(wallets: Wallet[], matchNames: string[]): Wallet | undefined {
  return wallets.find((w) => {
    if (w.readyState === WalletReadyState.NotDetected) return false;
    const lower = w.adapter.name.toLowerCase();
    return matchNames.some((m) => lower === m || lower.includes(m));
  });
}

export function WalletConnectModal({
  open,
  onClose,
  wallets,
  activeWalletName,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  wallets: Wallet[];
  activeWalletName: WalletName | null;
  onPick: (name: WalletName) => void;
}) {
  const { cluster, setCluster } = useWalletCluster();
  const activeClusterLabel =
    WALLET_CLUSTERS.find((c) => c.id === cluster)?.label ?? "Devnet";

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  const ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
  const isMobileUa = /Android|iPhone|iPad|iPod/i.test(ua);
  const inWalletBrowser = /Phantom|Solflare/i.test(ua);
  const href = typeof window !== "undefined" ? window.location.href : "";
  const origin = typeof window !== "undefined" ? window.location.origin : "";

  const mwaAdapter = wallets.find(
    (w) =>
      w.readyState !== WalletReadyState.NotDetected &&
      w.adapter.name.toLowerCase().includes("mobile wallet adapter"),
  );

  // Any other detected Wallet Standard adapters not covered by Top/More/MWA
  const knownMatchers = [
    ...TOP_WALLETS.flatMap((w) => w.matchNames),
    ...MORE_WALLETS.flatMap((w) => w.matchNames),
    "mobile wallet adapter",
  ];
  const extraDetected = wallets.filter((w) => {
    if (w.readyState === WalletReadyState.NotDetected) return false;
    const lower = w.adapter.name.toLowerCase();
    return !knownMatchers.some((m) => lower === m || lower.includes(m));
  });

  const handleTopWalletClick = (spec: TopWalletSpec) => {
    const detected = findDetectedAdapter(wallets, spec.matchNames);
    if (detected) {
      onPick(detected.adapter.name);
      return;
    }
    if (isMobileUa && !inWalletBrowser && spec.mobileDeepLink && href) {
      onClose();
      window.location.assign(spec.mobileDeepLink(href, origin));
      return;
    }
    onClose();
    window.open(spec.desktopUrl, "_blank", "noopener,noreferrer");
  };

  const handleMoreWalletClick = (spec: MoreWalletSpec) => {
    const detected = findDetectedAdapter(wallets, spec.matchNames);
    if (detected) {
      onPick(detected.adapter.name);
      return;
    }
    onClose();
    window.open(spec.url, "_blank", "noopener,noreferrer");
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/55 backdrop-blur-[4px] sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="gy-wallet-modal-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-fade-up w-full max-w-[432px] overflow-hidden rounded-t-[26px] bg-white text-[#121214] shadow-[0_16px_48px_rgba(0,0,0,0.24)] ring-1 ring-black/[0.08] sm:rounded-[22px] dark:bg-[#161619] dark:text-[#F4F4F5] dark:shadow-[0_24px_64px_rgba(0,0,0,0.82)] dark:ring-white/[0.1]"
      >
        {/* Mobile drag handle */}
        <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-black/[0.14] dark:bg-white/[0.18]" />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-black/[0.07] px-5 pb-4 pt-3.5 sm:pt-5 dark:border-white/[0.08]">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <img
                src="/gy-mark-black.png"
                alt=""
                className="h-[18px] w-auto shrink-0 dark:hidden"
              />
              <img
                src="/gy-mark-white.png"
                alt=""
                className="hidden h-[18px] w-auto shrink-0 dark:block"
              />
              <h2
                id="gy-wallet-modal-title"
                className="text-[17.5px] font-semibold tracking-[-0.02em] text-[#121214] dark:text-[#F4F4F5]"
              >
                Connect Wallet
              </h2>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-[#F5F5F3] px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.06em] text-[#525258] dark:border-white/[0.1] dark:bg-[#222228] dark:text-[#A1A1AA]">
                <span
                  className="relative inline-flex h-2 w-2 shrink-0 items-center justify-center"
                  aria-hidden="true"
                >
                  {cluster !== "mainnet-beta" && (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#10B981]/75 motion-reduce:animate-none dark:bg-[#34D399]/75" />
                  )}
                  <span
                    className={cn(
                      "relative inline-flex h-2 w-2 rounded-full",
                      cluster === "mainnet-beta"
                        ? "bg-[#B45309] dark:bg-[#FBBF24]"
                        : "animate-blink-dot bg-[#10B981] shadow-[0_0_6px_rgba(16,185,129,0.7)] motion-reduce:animate-none dark:bg-[#34D399]",
                    )}
                  />
                </span>
                {activeClusterLabel}
              </span>
            </div>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#66666D] dark:text-[#9CA3AF]">
              Read-only telemetry &amp; deterministic LP claim preparation.
            </p>
            <div
              role="group"
              aria-label="Solana wallet network"
              className="mt-3 inline-flex items-center gap-0.5 rounded-full border border-black/[0.12] bg-[#EFEFED] p-1 shadow-[inset_0_1px_2px_rgba(0,0,0,0.05)] dark:border-white/[0.14] dark:bg-[#1A1B20] dark:shadow-[inset_0_1px_2px_rgba(0,0,0,0.45)]"
            >
              {WALLET_CLUSTERS.map((net) => {
                const active = cluster === net.id;
                return (
                  <button
                    key={net.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCluster(net.id)}
                    className={cn(
                      "rounded-full px-3 py-1 font-mono text-[11px] uppercase tracking-[0.06em] antialiased transition-all",
                      active
                        ? "bg-white font-bold text-[#09090B] ring-1 ring-black/[0.1] shadow-[0_1px_3px_rgba(0,0,0,0.09)] dark:bg-[#2D2F38] dark:text-white dark:ring-white/[0.14] dark:shadow-[0_1px_3px_rgba(0,0,0,0.4)]"
                        : "font-semibold text-[#52525B] hover:text-[#09090B] dark:text-[#A1A1AA] dark:hover:text-white",
                    )}
                  >
                    {net.label}
                  </button>
                );
              })}
            </div>
            {cluster === "mainnet-beta" && (
              <p className="mt-2 text-[11.5px] leading-snug text-[#92400E] dark:text-[#FCD34D]">
                Mainnet wallet connection is read-only — claims and deploy actions remain locked (OD-6).
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close wallet dialog"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#66666D] transition-colors hover:bg-black/[0.06] hover:text-[#121214] active:scale-95 dark:text-[#9CA3AF] dark:hover:bg-white/[0.08] dark:hover:text-white"
          >
            <X className="h-4 w-4" strokeWidth={2.2} />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-5 px-5 py-5">
          {/* Top Wallets — 2-column grid */}
          <div>
            <p className="mb-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.07em] text-[#73737A] dark:text-[#9CA3AF]">
              Top Wallets
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {TOP_WALLETS.map((spec) => {
                const detected = findDetectedAdapter(wallets, spec.matchNames);
                const isSelected = Boolean(detected && activeWalletName === detected.adapter.name);
                const iconUrl = detected?.adapter.icon || spec.iconSrc;
                return (
                  <button
                    key={spec.id}
                    type="button"
                    onClick={() => handleTopWalletClick(spec)}
                    className={cn(
                      "group relative flex items-center gap-2.5 rounded-[14px] px-2.5 py-2.5 text-left transition-all duration-150 active:scale-[0.98]",
                      isSelected
                        ? "bg-[#F1F6F3] ring-1 ring-[#1F5138]/35 dark:bg-[#192821] dark:ring-[#4ADE80]/35"
                        : "bg-[#F7F7F5] ring-1 ring-black/[0.07] hover:-translate-y-[1px] hover:bg-white hover:shadow-[0_4px_14px_rgba(25,25,25,0.08)] hover:ring-black/[0.15] dark:bg-[#1E1E24] dark:ring-white/[0.08] dark:hover:bg-[#25252D] dark:hover:shadow-[0_6px_18px_rgba(0,0,0,0.45)] dark:hover:ring-white/[0.16]",
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden ring-1 ring-black/[0.08] dark:ring-white/[0.12]",
                        spec.roundFull ? "rounded-full" : "rounded-[10px]",
                      )}
                    >
                      <img
                        src={iconUrl}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    </span>
                    <div className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium tracking-[-0.01em] text-[#121214] dark:text-[#F4F4F5]">
                        {spec.label}
                      </span>
                      {detected && (
                        <span className="mt-0.5 flex items-center gap-1 font-mono text-[9.5px] uppercase tracking-[0.06em] text-[#1F5138] dark:text-[#4ADE80]">
                          <i className="h-1.5 w-1.5 rounded-full bg-current" />
                          Detected
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}

              {/* Mobile Wallet Adapter tile when detected on Android Chrome */}
              {mwaAdapter && (
                <button
                  type="button"
                  onClick={() => onPick(mwaAdapter.adapter.name)}
                  className={cn(
                    "group relative flex items-center gap-2.5 rounded-[14px] px-2.5 py-2.5 text-left transition-all duration-150 active:scale-[0.98]",
                    activeWalletName === mwaAdapter.adapter.name
                      ? "bg-[#F1F6F3] ring-1 ring-[#1F5138]/35 dark:bg-[#192821] dark:ring-[#4ADE80]/35"
                      : "bg-[#F7F7F5] ring-1 ring-black/[0.07] hover:-translate-y-[1px] hover:bg-white hover:shadow-[0_4px_14px_rgba(25,25,25,0.08)] hover:ring-black/[0.15] dark:bg-[#1E1E24] dark:ring-white/[0.08] dark:hover:bg-[#25252D] dark:hover:shadow-[0_6px_18px_rgba(0,0,0,0.45)] dark:hover:ring-white/[0.16]",
                  )}
                >
                  <MobileAdapterBadge />
                  <div className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium tracking-[-0.01em] text-[#121214] dark:text-[#F4F4F5]">
                      Mobile MWA
                    </span>
                    <span className="mt-0.5 flex items-center gap-1 font-mono text-[9.5px] uppercase tracking-[0.06em] text-[#1F5138] dark:text-[#4ADE80]">
                      <i className="h-1.5 w-1.5 rounded-full bg-current" />
                      Android
                    </span>
                  </div>
                </button>
              )}
            </div>
          </div>

          {/* More Wallets — tactile horizontal icon strip */}
          <div>
            <p className="mb-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.07em] text-[#73737A] dark:text-[#9CA3AF]">
              More Wallets
            </p>
            <div className="flex flex-wrap items-center gap-3">
              {extraDetected.map((w) => (
                <button
                  key={w.adapter.name}
                  type="button"
                  onClick={() => onPick(w.adapter.name)}
                  title={`${w.adapter.name} (Detected)`}
                  aria-label={`Connect ${w.adapter.name}`}
                  className="relative flex h-10 w-10 items-center justify-center rounded-full bg-[#F7F7F5] shadow-[0_1px_3px_rgba(0,0,0,0.07)] ring-1 ring-black/[0.09] transition-all duration-150 hover:-translate-y-[1px] hover:scale-105 active:scale-95 dark:bg-[#1E1E24] dark:ring-white/[0.14]"
                >
                  {w.adapter.icon ? (
                    <img src={w.adapter.icon} alt="" className="h-6 w-6 rounded-full object-contain" />
                  ) : (
                    <span className="font-mono text-xs font-semibold">
                      {w.adapter.name.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                  <i className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#14F195] dark:border-[#161619]" />
                </button>
              ))}

              {MORE_WALLETS.map((spec) => {
                const detected = findDetectedAdapter(wallets, spec.matchNames);
                const iconUrl = detected?.adapter.icon || spec.iconSrc;
                return (
                  <button
                    key={spec.id}
                    type="button"
                    onClick={() => handleMoreWalletClick(spec)}
                    title={detected ? `${spec.label} (Detected)` : spec.label}
                    aria-label={spec.label}
                    className={cn(
                      "relative flex h-10 w-10 items-center justify-center overflow-hidden rounded-full shadow-[0_1px_3px_rgba(0,0,0,0.08)] ring-1 ring-black/[0.08] transition-all duration-150 hover:-translate-y-[1px] hover:scale-105 hover:shadow-[0_4px_12px_rgba(0,0,0,0.14)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#191919]/30 dark:ring-white/[0.14] dark:focus-visible:ring-white/30",
                      spec.padded && !detected?.adapter.icon
                        ? "bg-white p-[7px] dark:bg-[#222228]"
                        : "",
                    )}
                  >
                    <img
                      src={iconUrl}
                      alt=""
                      className={cn(
                        spec.padded && !detected?.adapter.icon
                          ? "h-full w-full object-contain"
                          : "h-full w-full object-cover",
                      )}
                    />
                    {detected && (
                      <i className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#14F195] dark:border-[#161619]" />
                    )}
                  </button>
                );
              })}

              {!mwaAdapter && (
                <a
                  href="https://solanamobile.com/wallets"
                  target="_blank"
                  rel="noreferrer"
                  title="Solana Mobile Wallets"
                  aria-label="Solana Mobile Wallets"
                  className="rounded-full shadow-[0_1px_3px_rgba(0,0,0,0.08)] transition-all duration-150 hover:-translate-y-[1px] hover:scale-105 active:scale-95"
                >
                  <MobileAdapterBadge size="sm" />
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Non-custodial trust footer */}
        <div className="flex items-center gap-2 border-t border-black/[0.07] bg-[#FAFAFA] px-5 py-3 text-[11.5px] text-[#66666D] dark:border-white/[0.08] dark:bg-[#121215] dark:text-[#8B8B94]">
          <InvariantCoreIcon className="h-3.5 w-3.5 shrink-0 text-[#525258] dark:text-[#A1A1AA]" strokeWidth={2.1} />
          <span>Non-custodial · GraveYield never requests seed phrases.</span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
