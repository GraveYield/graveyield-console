"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import type { WalletName } from "@solana/wallet-adapter-base";
import { WalletReadyState } from "@solana/wallet-adapter-base";
import type { Wallet } from "@solana/wallet-adapter-react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

function MobileAdapterBadge({ size = "md" }: { size?: "md" | "sm" }) {
  const cls = size === "sm" ? "h-9 w-9 rounded-full" : "h-8 w-8 rounded-xl";
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center bg-[#121214] text-white dark:bg-[#27272E]",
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
    label: "Coinbase Wallet",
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
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/55 backdrop-blur-[3px] sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="gy-wallet-modal-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-fade-up w-full max-w-[440px] overflow-hidden rounded-t-[24px] border border-black/[0.08] bg-white text-[#121214] shadow-[0_12px_40px_rgba(0,0,0,0.22)] sm:rounded-2xl dark:border-white/[0.1] dark:bg-[#161619] dark:text-[#F4F4F5] dark:shadow-[0_18px_48px_rgba(0,0,0,0.75)]"
      >
        {/* Mobile drag handle */}
        <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-black/[0.14] dark:bg-white/[0.18]" />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-black/[0.07] px-5 pb-4 pt-3.5 sm:pt-5 dark:border-white/[0.08]">
          <div>
            <h2
              id="gy-wallet-modal-title"
              className="text-[18px] font-semibold tracking-[-0.02em] text-[#121214] dark:text-[#F4F4F5]"
            >
              Connect Wallet
            </h2>
            <p className="mt-1 text-[12.5px] leading-relaxed text-[#66666D] dark:text-[#9CA3AF]">
              Read-only telemetry &amp; deterministic LP claim preparation on Solana Devnet.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close wallet dialog"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#66666D] transition-colors hover:bg-black/[0.06] hover:text-[#121214] dark:text-[#9CA3AF] dark:hover:bg-white/[0.08] dark:hover:text-white"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-5 px-5 py-5">
          {/* Top Wallets — 2-column tile grid */}
          <div>
            <p className="mb-2.5 text-[12.5px] font-medium text-[#66666D] dark:text-[#9CA3AF]">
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
                      "group relative flex items-center gap-2.5 rounded-xl border px-3 py-3 text-left transition-all duration-150 active:scale-[0.98]",
                      isSelected
                        ? "border-[#1F5138]/40 bg-[#F1F6F3] dark:border-[#14F195]/40 dark:bg-[#1B2A23]"
                        : "border-black/[0.08] bg-[#F6F6F4] hover:border-black/[0.18] hover:bg-[#EFEFEC] dark:border-white/[0.08] dark:bg-[#1F1F25] dark:hover:border-white/[0.18] dark:hover:bg-[#26262E]",
                    )}
                  >
                    <img
                      src={iconUrl}
                      alt=""
                      className={cn(
                        "h-8 w-8 shrink-0 object-cover",
                        spec.roundFull ? "rounded-full" : "rounded-[10px]",
                      )}
                    />
                    <div className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-medium text-[#121214] dark:text-[#F4F4F5]">
                        {spec.label}
                      </span>
                      {detected && (
                        <span className="mt-0.5 flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-[#1F5138] dark:text-[#4ADE80]">
                          <i className="h-1.5 w-1.5 rounded-full bg-current" />
                          Detected
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}

              {/* Mobile Wallet Adapter tile when detected on Android Chrome (completes symmetric 2-col grid) */}
              {mwaAdapter && (
                <button
                  type="button"
                  onClick={() => onPick(mwaAdapter.adapter.name)}
                  className={cn(
                    "group relative flex items-center gap-2.5 rounded-xl border px-3 py-3 text-left transition-all duration-150 active:scale-[0.98]",
                    activeWalletName === mwaAdapter.adapter.name
                      ? "border-[#1F5138]/40 bg-[#F1F6F3] dark:border-[#14F195]/40 dark:bg-[#1B2A23]"
                      : "border-black/[0.08] bg-[#F6F6F4] hover:border-black/[0.18] hover:bg-[#EFEFEC] dark:border-white/[0.08] dark:bg-[#1F1F25] dark:hover:border-white/[0.18] dark:hover:bg-[#26262E]",
                  )}
                >
                  <MobileAdapterBadge />
                  <div className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-medium text-[#121214] dark:text-[#F4F4F5]">
                      Mobile Wallet
                    </span>
                    <span className="mt-0.5 flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-[#1F5138] dark:text-[#4ADE80]">
                      <i className="h-1.5 w-1.5 rounded-full bg-current" />
                      Android MWA
                    </span>
                  </div>
                </button>
              )}
            </div>
          </div>

          {/* More Wallets — compact horizontal icon row */}
          <div>
            <p className="mb-2.5 text-[12.5px] font-medium text-[#66666D] dark:text-[#9CA3AF]">
              More Wallets
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              {extraDetected.map((w) => (
                <button
                  key={w.adapter.name}
                  type="button"
                  onClick={() => onPick(w.adapter.name)}
                  title={`${w.adapter.name} (Detected)`}
                  aria-label={`Connect ${w.adapter.name}`}
                  className="relative flex h-9 w-9 items-center justify-center rounded-full border border-black/[0.1] bg-[#F6F6F4] transition-transform duration-150 hover:scale-105 active:scale-95 dark:border-white/[0.12] dark:bg-[#1F1F25]"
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
                      "relative flex h-9 w-9 items-center justify-center overflow-hidden rounded-full transition-transform duration-150 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#191919]/30 dark:focus-visible:ring-white/30",
                      spec.padded && !detected?.adapter.icon
                        ? "border border-black/[0.08] bg-white p-1.5 dark:border-white/[0.1] dark:bg-[#1F1F25]"
                        : "",
                    )}
                  >
                    <img
                      src={iconUrl}
                      alt=""
                      className={cn(
                        spec.padded && !detected?.adapter.icon
                          ? "h-full w-full object-contain"
                          : "h-9 w-9 object-cover",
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
                  className="rounded-full transition-transform duration-150 hover:scale-105 active:scale-95"
                >
                  <MobileAdapterBadge size="sm" />
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
