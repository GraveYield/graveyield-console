"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import type { WalletName } from "@solana/wallet-adapter-base";
import { WalletReadyState } from "@solana/wallet-adapter-base";
import type { Wallet } from "@solana/wallet-adapter-react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/* ── Recognizable crisp SVG brand badges for top Solana wallets ─── */

function PhantomBadge() {
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#AB9FF2]">
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
        <path
          d="M19.2 10.6C19.2 6.8 16.2 4 12.2 4C7.7 4 4.5 7.5 4.5 12.1C4.5 16.4 7.1 19 10.7 19C12.1 19 13.4 18.5 14.5 17.7C14.8 17.5 15.2 17.5 15.5 17.7C16.1 18.1 16.8 18.2 17.5 17.9C18.6 17.4 19.2 15.8 19.2 13.7V10.6Z"
          fill="#FFFFFF"
        />
        <circle cx="10.2" cy="10.5" r="1.25" fill="#AB9FF2" />
        <circle cx="14.2" cy="10.5" r="1.25" fill="#AB9FF2" />
      </svg>
    </span>
  );
}

function SolflareBadge() {
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FFEF46]">
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
        <path
          d="M12.8 4.5L7.4 8.2C6.8 8.6 6.8 9.4 7.4 9.8L14.6 13.4C15.2 13.7 15.2 14.5 14.6 14.9L10.8 17.6M16.6 7.8L11.2 11.4M16.6 14.2L11.2 19.5"
          stroke="#121214"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

function BackpackBadge() {
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#E33E3F]">
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
        <path
          d="M9.5 6.5V5.8C9.5 4.8 10.3 4 11.3 4H12.7C13.7 4 14.5 4.8 14.5 5.8V6.5"
          stroke="#FFFFFF"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        <rect x="6.5" y="6.5" width="11" height="10" rx="4" fill="#FFFFFF" />
        <circle cx="12" cy="11.2" r="1.7" fill="#E33E3F" />
        <rect x="6.5" y="17.5" width="11" height="2.6" rx="1.2" fill="#FFFFFF" />
      </svg>
    </span>
  );
}

function CoinbaseBadge() {
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0052FF]">
      <span className="flex h-4.5 w-4.5 items-center justify-center rounded-full bg-white">
        <span className="h-2 w-2 rounded-[2px] bg-[#0052FF]" />
      </span>
    </span>
  );
}

function OkxBadge() {
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#111114] dark:bg-black">
      <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="#FFFFFF" aria-hidden="true">
        <rect x="4" y="4" width="5" height="5" rx="1" />
        <rect x="15" y="4" width="5" height="5" rx="1" />
        <rect x="9.5" y="9.5" width="5" height="5" rx="1" />
        <rect x="4" y="15" width="5" height="5" rx="1" />
        <rect x="15" y="15" width="5" height="5" rx="1" />
      </svg>
    </span>
  );
}

function MobileAdapterBadge({ size = "md" }: { size?: "md" | "sm" }) {
  const cls = size === "sm" ? "h-9 w-9 rounded-full" : "h-8 w-8 rounded-xl";
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center bg-[#121214] text-white dark:bg-[#27272E]",
        cls,
      )}
    >
      <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="7" y="3" width="10" height="18" rx="2.5" />
        <line x1="11" y1="17.5" x2="13" y2="17.5" />
      </svg>
    </span>
  );
}

function BraveBadge() {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FB542B] text-white">
      <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="currentColor" aria-hidden="true">
        <path d="M12 3.5L18.5 6.8L17.2 14.2L12 20.5L6.8 14.2L5.5 6.8L12 3.5ZM12 7.2L8.8 9.2L9.6 13.4L12 16.4L14.4 13.4L15.2 9.2L12 7.2Z" />
      </svg>
    </span>
  );
}

function TrustBadge() {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0500FF] text-white">
      <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3.5L18.5 6.2V11.8C18.5 16.2 15.6 19.3 12 20.5C8.4 19.3 5.5 16.2 5.5 11.8V6.2L12 3.5Z" />
      </svg>
    </span>
  );
}

function LedgerBadge() {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#19191C] text-white dark:bg-[#27272E]">
      <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M5 9V5H9M15 5H19V9M19 15V19H15M9 19H5V15" />
        <path d="M9.5 9V14.5H14.5" />
      </svg>
    </span>
  );
}

function BitgetBadge() {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#00F0FF] text-[#090D16]">
      <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M13.5 5.5L7.5 11.5L13.5 11.5" />
        <path d="M10.5 18.5L16.5 12.5L10.5 12.5" />
      </svg>
    </span>
  );
}

function GlowBadge() {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F5C542] text-[#121214]">
      <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="4.5" />
        <path d="M12 4.5V6M12 18V19.5M4.5 12H6M18 12H19.5" />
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
  badge: React.ReactNode;
}

const TOP_WALLETS: TopWalletSpec[] = [
  {
    id: "phantom",
    label: "Phantom",
    matchNames: ["phantom"],
    desktopUrl: "https://phantom.app/download",
    mobileDeepLink: (href, origin) =>
      `https://phantom.app/ul/browse/${encodeURIComponent(href)}?ref=${encodeURIComponent(origin)}`,
    badge: <PhantomBadge />,
  },
  {
    id: "solflare",
    label: "Solflare",
    matchNames: ["solflare"],
    desktopUrl: "https://solflare.com/download",
    mobileDeepLink: (href, origin) =>
      `https://solflare.com/ul/v1/browse/${encodeURIComponent(href)}?ref=${encodeURIComponent(origin)}`,
    badge: <SolflareBadge />,
  },
  {
    id: "backpack",
    label: "Backpack",
    matchNames: ["backpack"],
    desktopUrl: "https://backpack.app/downloads",
    badge: <BackpackBadge />,
  },
  {
    id: "coinbase",
    label: "Coinbase Wallet",
    matchNames: ["coinbase wallet", "coinbase"],
    desktopUrl: "https://www.coinbase.com/wallet/downloads",
    mobileDeepLink: (href) => `https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(href)}`,
    badge: <CoinbaseBadge />,
  },
  {
    id: "okx",
    label: "OKX Wallet",
    matchNames: ["okx wallet", "okx"],
    desktopUrl: "https://www.okx.com/web3",
    mobileDeepLink: (href) =>
      `https://www.okx.com/download?deeplink=${encodeURIComponent(`okx://wallet/dapp/url?dappUrl=${encodeURIComponent(href)}`)}`,
    badge: <OkxBadge />,
  },
];

interface MoreWalletSpec {
  id: string;
  label: string;
  matchNames: string[];
  url: string;
  badge: React.ReactNode;
}

const MORE_WALLETS: MoreWalletSpec[] = [
  {
    id: "brave",
    label: "Brave Wallet",
    matchNames: ["brave wallet", "brave"],
    url: "https://brave.com/wallet/",
    badge: <BraveBadge />,
  },
  {
    id: "trust",
    label: "Trust Wallet",
    matchNames: ["trust", "trust wallet"],
    url: "https://trustwallet.com/download",
    badge: <TrustBadge />,
  },
  {
    id: "ledger",
    label: "Ledger",
    matchNames: ["ledger"],
    url: "https://www.ledger.com/ledger-live",
    badge: <LedgerBadge />,
  },
  {
    id: "glow",
    label: "Glow",
    matchNames: ["glow"],
    url: "https://glow.app/",
    badge: <GlowBadge />,
  },
  {
    id: "bitget",
    label: "Bitget Wallet",
    matchNames: ["bitget wallet", "bitget"],
    url: "https://web3.bitget.com/",
    badge: <BitgetBadge />,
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
                    {detected?.adapter.icon ? (
                      <img
                        src={detected.adapter.icon}
                        alt=""
                        className="h-8 w-8 shrink-0 rounded-xl object-contain"
                      />
                    ) : (
                      spec.badge
                    )}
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
                  className="relative flex h-10 w-10 items-center justify-center rounded-full border border-black/[0.1] bg-[#F6F6F4] transition-transform duration-150 hover:scale-105 active:scale-95 dark:border-white/[0.12] dark:bg-[#1F1F25]"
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
                return (
                  <button
                    key={spec.id}
                    type="button"
                    onClick={() => handleMoreWalletClick(spec)}
                    title={detected ? `${spec.label} (Detected)` : spec.label}
                    aria-label={spec.label}
                    className="relative rounded-full transition-transform duration-150 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#191919]/30 dark:focus-visible:ring-white/30"
                  >
                    {detected?.adapter.icon ? (
                      <span className="flex h-9 w-9 items-center justify-center rounded-full border border-black/[0.08] bg-[#F6F6F4] dark:border-white/[0.1] dark:bg-[#1F1F25]">
                        <img src={detected.adapter.icon} alt="" className="h-6 w-6 rounded-full object-contain" />
                      </span>
                    ) : (
                      spec.badge
                    )}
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
