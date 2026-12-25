"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useTheme } from "next-themes";
import type { WalletName } from "@solana/wallet-adapter-base";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { WalletReadyState } from "@solana/wallet-adapter-base";
import { cn } from "@/lib/utils";
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Loader2,
  LogOut,
  Menu,
  Moon,
  Sun,
  Wallet,
  X,
} from "lucide-react";
import { InvariantCoreIcon, MerkleProofIcon, ProtocolPulseIcon, SalvorRadarIcon, TombstoneIcon, ToneBadge, ViewfinderReticleIcon } from "./widgets";
import { fetchEpochTelemetry, type EpochTelemetry } from "@/lib/gy/protocolLive";
import { toast } from "@/hooks/use-toast";
import { useWalletConnectGuard } from "./providers";

export type ViewId = "overview" | "graveyard" | "fleet" | "claims" | "watchlist" | "protocol";

export const NAV: { id: ViewId; keyHint: string; label: string; icon: React.ElementType; hint: string }[] = [
  { id: "overview", keyHint: "1", label: "Overview", icon: ProtocolPulseIcon, hint: "Protocol pulse" },
  { id: "graveyard", keyHint: "2", label: "Graveyard", icon: TombstoneIcon, hint: "Derelict pool explorer" },
  { id: "fleet", keyHint: "3", label: "Salvor Fleet", icon: SalvorRadarIcon, hint: "Live fleet-state ingest" },
  { id: "claims", keyHint: "4", label: "LP Claims", icon: MerkleProofIcon, hint: "Merkle-verified claims" },
  { id: "watchlist", keyHint: "5", label: "Salvor Watchlist", icon: ViewfinderReticleIcon, hint: "D6 no-claim monitoring" },
  { id: "protocol", keyHint: "6", label: "Protocol", icon: InvariantCoreIcon, hint: "Invariants · config · errors" },
];

function NavList({
  active,
  onSelect,
  badges,
  showKeyHints = false,
}: {
  active: ViewId;
  onSelect: (v: ViewId) => void;
  badges?: Partial<Record<ViewId, number | string>>;
  showKeyHints?: boolean;
}) {
  return (
    <nav aria-label="Console sections" className="flex flex-col gap-1">
      {NAV.map((item) => {
        const isActive = active === item.id;
        const Icon = item.icon;
        const badge = badges?.[item.id];
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "group flex w-full items-center gap-3.5 rounded-2xl px-3.5 py-2.5 text-left transition-[background-color,box-shadow,color] duration-150",
              isActive
                ? "bg-white text-[#000000] shadow-[0_1px_4px_rgba(0,0,0,0.06),0_6px_16px_-4px_rgba(0,0,0,0.09)] dark:bg-[#1C1D21] dark:text-white dark:ring-1 dark:ring-white/10"
                : "text-[#525258] hover:bg-[#ECECE8] hover:text-[#121214]",
            )}
          >
            <Icon
              className={cn(
                "h-6 w-6 shrink-0 transition-colors duration-150",
                isActive
                  ? "text-[#000000] dark:text-white"
                  : "text-[#525258] group-hover:text-[#121214] dark:text-[#A1A1AA] dark:group-hover:text-white",
              )}
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span
                className={cn(
                  "truncate text-[14px] leading-tight",
                  isActive ? "font-semibold text-[#000000] dark:text-white" : "font-medium text-[#121214]",
                )}
              >
                {item.label}
              </span>
              <span className="truncate text-[12px] leading-tight text-[#66666D]">
                {item.hint}
              </span>
            </span>
            {badge !== undefined ? (
              <span className="shrink-0 rounded-full border border-black/[0.08] bg-[#F6F6F4] px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-[#525258]">
                {badge}
              </span>
            ) : showKeyHints ? (
              <kbd className="hidden shrink-0 rounded-md border border-black/[0.08] bg-[#F6F6F4] px-1.5 py-0.5 font-mono text-[10.5px] leading-none text-[#73737A] opacity-0 transition-opacity group-hover:opacity-100 lg:inline-block">
                {item.keyHint}
              </kbd>
            ) : null}
          </button>
        );
      })}
    </nav>
  );
}

/* ── Dark / Light theme toggle (hydration-safe CSS icon swap) ──── */
function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
      aria-label="Toggle dark and light theme"
      title="Toggle dark / light theme"
      className="inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full border border-black/[0.14] bg-white text-[#121214] transition-[background-color,border-color,transform] duration-150 hover:border-black/30 hover:bg-[#F6F6F4] active:scale-[0.96] sm:h-[38px] sm:w-[38px]"
    >
      <Moon className="h-[15px] w-[15px] sm:h-4 sm:w-4 dark:hidden" strokeWidth={2} aria-hidden="true" />
      <Sun className="hidden h-[15px] w-[15px] sm:h-4 sm:w-4 dark:block" strokeWidth={2} aria-hidden="true" />
    </button>
  );
}

/* ── Wallet connect (real Wallet Standard adapter stack, monochrome UI) ── */
const INSTALL_SUGGESTIONS = [
  { name: "Phantom", url: "https://phantom.app/download" },
  { name: "Solflare", url: "https://solflare.com/download" },
  { name: "Backpack", url: "https://backpack.app/downloads" },
];

const shortAddr = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

function WalletButton() {
  const { wallets, wallet, select, connect, disconnect, connecting, connected, publicKey } =
    useWallet();
  const { connection } = useConnection();
  const [open, setOpen] = useState(false);
  const [bal, setBal] = useState<{ key: string; value: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const { beginUserConnect, hasProviderToasted } = useWalletConnectGuard();
  const address = publicKey?.toBase58() ?? null;
  const balance = address && bal?.key === address ? bal.value : null;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!publicKey) return;
    let alive = true;
    connection
      .getBalance(publicKey)
      .then((b) => {
        if (alive) setBal({ key: publicKey.toBase58(), value: b });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [publicKey, connection]);

  // Computed only while the dropdown is open (post-interaction, client-only)
  // so SSR/hydration stays deterministic and no effect setState is needed.
  const mobileLinks: { name: string; url: string }[] = (() => {
    if (!open || typeof window === "undefined") return [];
    const ua = navigator.userAgent || "";
    const isMobileUa = /Android|iPhone|iPad|iPod/i.test(ua);
    const inWalletBrowser = /Phantom|Solflare/i.test(ua);
    if (!isMobileUa || inWalletBrowser) return [];
    const target = encodeURIComponent(window.location.href);
    const ref = encodeURIComponent(window.location.origin);
    return [
      { name: "Open in Phantom app", url: `https://phantom.app/ul/browse/${target}?ref=${ref}` },
      { name: "Open in Solflare app", url: `https://solflare.com/ul/v1/browse/${target}?ref=${ref}` },
    ];
  })();

  const detected = wallets.filter((w) => w.readyState !== WalletReadyState.NotDetected);

  const onPick = (name: WalletName) => {
    setOpen(false);
    if (wallet?.adapter.name === name) {
      connect().catch(() => {});
      return;
    }
    const target = wallets.find((w) => w.adapter.name === name);
    const canDirectConnect =
      target !== undefined &&
      (target.readyState === WalletReadyState.Installed ||
        target.readyState === WalletReadyState.Loadable) &&
      !target.adapter.connected &&
      !target.adapter.connecting;
    if (!canDirectConnect) {
      select(name);
      return;
    }
    // Suppress WalletProvider's autoConnect effect for this adapter before
    // calling select(name) so connect() runs exactly once inside the click gesture.
    beginUserConnect(target.adapter);
    select(name);
    target.adapter.connect().catch((err: unknown) => {
      const msg = String((err as Error)?.message || (err as Error)?.name || "Could not connect to wallet.");
      if (/not selected/i.test(msg)) return;
      if (!hasProviderToasted(target.adapter)) {
        toast({
          title: "Wallet connection failed",
          description: msg,
          variant: "destructive",
        });
      }
    });
  };

  const onCopy = async () => {
    if (!address) return;
    try {
      await navigator.clipboard.writeText(address);
    } catch {}
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={connected ? "Wallet menu" : "Connect wallet"}
        className={cn(
          "inline-flex h-[34px] items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[12.5px] font-medium transition-[background-color,border-color,transform] duration-150 active:scale-[0.98] sm:h-[38px] sm:gap-2 sm:px-4 sm:text-[13.5px]",
          connected
            ? "border-black/[0.15] bg-white font-mono text-[#121214] hover:border-black/30 hover:bg-[#F6F6F4]"
            : "border-[#121214] bg-[#121214] text-white hover:bg-[#222226]",
        )}
      >
        {connected && address ? (
          <>
            <i className="h-2 w-2 rounded-full bg-[#14F195] shadow-[0_0_8px_rgba(20,241,149,0.55)] animate-pulse-dot" />
            {shortAddr(address)}
            <ChevronDown className="h-3.5 w-3.5 opacity-60" />
          </>
        ) : connecting ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Connecting…
          </>
        ) : (
          <>Connect wallet</>
        )}
      </button>

      {open && (
        <div
          role="menu"
          className="animate-fade-up gy-card-sm absolute right-0 top-[calc(100%+0.5rem)] z-50 w-68 border border-black/[0.08] p-2"
        >
          {connected && address ? (
            <div className="p-1">
              <div className="rounded-2xl bg-[#F6F6F4] px-3.5 py-3 dark:bg-[#1C1D21]">
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 font-mono text-[11.5px] break-all text-[#121214]">
                    {address}
                  </span>
                  <button
                    type="button"
                    onClick={onCopy}
                    aria-label="Copy address"
                    className="shrink-0 text-[#66666D] transition-colors hover:text-[#121214]"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-[#1F5138]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
                <p className="mt-1.5 font-mono text-[12px] tabular-nums text-[#525258]">
                  {balance === null ? "—" : (balance / 1e9).toFixed(4)} SOL · devnet
                </p>
              </div>
              <a
                role="menuitem"
                href={`https://explorer.solana.com/address/${address}?cluster=devnet`}
                target="_blank"
                rel="noreferrer"
                className="mt-1.5 flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] text-[#525258] transition-colors hover:bg-[#EFEFEC] hover:text-[#121214]"
              >
                <ExternalLink className="h-3.5 w-3.5 text-[#73737A]" />
                View on explorer
              </a>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  disconnect().catch(() => {});
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13.5px] text-[#525258] transition-colors hover:bg-[#FBF2F2] hover:text-[#8C2323]"
              >
                <LogOut className="h-3.5 w-3.5 text-[#73737A]" />
                Disconnect
              </button>
            </div>
          ) : (
            <div className="p-1">
              <p className="px-2.5 pb-1.5 pt-1.5 font-mono text-[11px] uppercase tracking-wider text-[#66666D]">
                {detected.length ? "Detected wallets" : "No wallet detected"}
              </p>
              {detected.map((w) => (
                <button
                  key={w.adapter.name}
                  type="button"
                  role="menuitem"
                  onClick={() => onPick(w.adapter.name)}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13.5px] text-[#121214] transition-colors hover:bg-[#EFEFEC]"
                >
                  {w.adapter.icon && (
                    <img src={w.adapter.icon} alt="" className="h-5 w-5 rounded" />
                  )}
                  <span className="flex-1 truncate">{w.adapter.name}</span>
                  {wallet?.adapter.name === w.adapter.name && (
                    <span className="font-mono text-[11px] text-[#1F5138]">selected</span>
                  )}
                </button>
              ))}
              {detected.length === 0 && (
                <p className="px-2.5 py-1.5 text-[12.5px] leading-relaxed text-[#525258]">
                  {mobileLinks.length > 0
                    ? "Open this console inside Phantom or Solflare to connect on mobile."
                    : "Install a Solana Wallet Standard extension, then reload the page."}
                </p>
              )}
              {mobileLinks.length > 0 && (
                <>
                  <p className="px-2.5 pb-1 pt-2.5 font-mono text-[11px] uppercase tracking-wider text-[#66666D]">
                    Mobile wallet browser
                  </p>
                  {mobileLinks.map((m) => (
                    <a
                      key={m.name}
                      role="menuitem"
                      href={m.url}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] font-medium text-[#121214] transition-colors hover:bg-[#EFEFEC]"
                    >
                      <Wallet className="h-3.5 w-3.5 text-[#1F5138]" />
                      <span className="flex-1">{m.name}</span>
                      <ArrowUpRight className="h-3.5 w-3.5 text-[#73737A]" />
                    </a>
                  ))}
                </>
              )}
              <p className="px-2.5 pb-1 pt-2.5 font-mono text-[11px] uppercase tracking-wider text-[#66666D]">
                {mobileLinks.length > 0 ? "Install wallets" : "Popular wallets"}
              </p>
              {INSTALL_SUGGESTIONS.map((s) => (
                <a
                  key={s.name}
                  role="menuitem"
                  href={s.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] text-[#525258] transition-colors hover:bg-[#EFEFEC] hover:text-[#121214]"
                >
                  <Wallet className="h-3.5 w-3.5 text-[#73737A]" />
                  <span className="flex-1">{s.name}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-[#73737A]" />
                </a>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function BrandMark() {
  return (
    <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
      <Image
        src="/gy-mark-black.png"
        alt="GraveYield"
        width={512}
        height={478}
        priority
        className="h-[18px] w-auto shrink-0 sm:h-[20px] dark:hidden"
      />
      <Image
        src="/gy-mark-white.png"
        alt="GraveYield"
        width={512}
        height={478}
        priority
        className="hidden h-[18px] w-auto shrink-0 sm:h-[20px] dark:block"
      />
      <span className="truncate font-display text-[13px] font-semibold uppercase tracking-[0.04em] text-[#000000] sm:text-[14.5px] sm:tracking-[0.06em] dark:text-white">
        GRAVEYIELD
      </span>
      <span className="hidden rounded-full border border-black/[0.09] bg-[#EFEFEC] px-2 py-0.5 font-mono text-[10.5px] font-medium uppercase tracking-[0.08em] text-[#525258] sm:inline-flex dark:border-white/10 dark:bg-[#1C1D21] dark:text-[#A1A1AA]">
        Console
      </span>
    </div>
  );
}

function TopBar({
  mobileOpen,
  onToggleMobile,
}: {
  mobileOpen: boolean;
  onToggleMobile: () => void;
}) {
  const [epoch, setEpoch] = useState<EpochTelemetry | null>(null);
  const [epochState, setEpochState] = useState<"checking" | "live" | "unavailable">("checking");
  useEffect(() => {
    let alive = true;
    fetchEpochTelemetry()
      .then((e) => {
        if (alive) {
          setEpoch(e);
          setEpochState("live");
        }
      })
      .catch(() => {
        if (alive) setEpochState("unavailable");
      });
    return () => {
      alive = false;
    };
  }, []);
  const pct =
    epochState === "live" && epoch !== null
      ? Math.min(100, Math.max(0, Math.round(epoch.progress * 100)))
      : null;

  return (
    <header className="topbar-glass sticky top-0 z-40 h-[62px] border-b border-black/[0.065]">
      <div className="flex h-full items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3.5">
          <button
            type="button"
            onClick={onToggleMobile}
            aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={mobileOpen}
            className="inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full border border-black/[0.14] bg-white text-[#121214] transition-[background-color,transform] duration-150 hover:bg-[#F6F6F4] active:scale-[0.96] sm:h-[38px] sm:w-[38px] lg:hidden"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>

          <BrandMark />

          {epochState === "live" && epoch !== null ? (
            <div
              className="hidden items-center gap-2.5 rounded-full border border-black/[0.08] bg-white px-3 py-1 md:flex dark:border-white/10 dark:bg-[#151619]"
              title={`live getEpochInfo from ${epoch.rpcHost} (read-only; fetched once per load)`}
            >
              <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#66666D]">
                Epoch
              </span>
              <span className="font-mono text-[12px] font-semibold tabular-nums text-[#121214]">
                {epoch.epoch}
              </span>
              <div className="relative h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-[#EFEFEC] dark:bg-[#24252B]">
                <div
                  className="absolute inset-y-0 left-0 rounded-full bg-[#121214] transition-[width] duration-500 ease-out dark:bg-white"
                  style={{ width: `${pct ?? 0}%` }}
                />
              </div>
              <span className="font-mono text-[11.5px] tabular-nums text-[#525258]">
                {pct}%
              </span>
            </div>
          ) : (
            <div
              className="hidden items-center gap-2 rounded-full border border-black/[0.07] bg-[#EFEFEC]/80 px-3 py-1 font-mono text-[11px] text-[#66666D] md:flex dark:border-white/[0.08] dark:bg-[#151619] dark:text-[#94949E]"
              title={
                epochState === "unavailable"
                  ? "epoch lookup unavailable — the RPC did not answer; no value is fabricated"
                  : "checking the RPC…"
              }
            >
              <span className="uppercase tracking-[0.06em]">Epoch</span>
              <span>·</span>
              <span>{epochState === "unavailable" ? "RPC unavailable" : "syncing…"}</span>
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          <div className="hidden items-center gap-2 rounded-full border border-black/[0.09] bg-white px-3.5 py-1.5 font-mono text-[11.5px] font-medium tracking-[0.03em] text-[#121214] xl:inline-flex dark:border-white/10 dark:bg-[#151619] dark:text-[#E4E4E7]">
            <i className="h-2 w-2 rounded-full bg-[#14F195] shadow-[0_0_8px_rgba(20,241,149,0.55)]" />
            SOLANA DEVNET · NS-3
          </div>
          <ThemeToggle />
          <WalletButton />
        </div>
      </div>
    </header>
  );
}

export function Shell({
  active,
  onSelect,
  badges,
  children,
}: {
  active: ViewId;
  onSelect: (v: ViewId) => void;
  badges?: Partial<Record<ViewId, number | string>>;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F6F4] text-[#121214]">
      <TopBar mobileOpen={mobileOpen} onToggleMobile={() => setMobileOpen((v) => !v)} />

      {/* Mobile slide-over navigation drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 top-[62px] z-50 bg-black/25 backdrop-blur-[2px] lg:hidden"
          onClick={() => setMobileOpen(false)}
        >
          <div
            className="flex h-full w-[296px] max-w-[86vw] flex-col justify-between overflow-y-auto border-r border-black/[0.08] bg-[#F6F6F4]/95 px-3.5 py-5 backdrop-blur-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <p className="px-3 pb-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[#66666D]">
                Console
              </p>
              <NavList
                active={active}
                badges={badges}
                onSelect={(v) => {
                  onSelect(v);
                  setMobileOpen(false);
                }}
              />
            </div>
            <div className="mt-6 flex flex-col gap-2.5 border-t border-black/[0.08] px-3 pt-4 text-[13px] text-[#525258]">
              <ToneBadge tone="brand" dot className="w-fit">
                SOLANA DEVNET · NS-3
              </ToneBadge>
              <a
                href="https://graveyield.vercel.app"
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 flex items-center justify-between py-0.5 transition-colors hover:text-[#121214]"
              >
                Website <span>↗</span>
              </a>
              <a
                href="https://github.com/GraveYield/graveyield-protocol"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between py-0.5 transition-colors hover:text-[#121214]"
              >
                Protocol repo <span>↗</span>
              </a>
              <a
                href="https://github.com/GraveYield/graveyield-console"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between py-0.5 transition-colors hover:text-[#121214]"
              >
                Console repo <span>↗</span>
              </a>
            </div>
          </div>
        </div>
      )}

      <div className="flex w-full flex-1">
        {/* Desktop left rail — wider 268px, zero truncation, flat active pill */}
        <aside className="sticky top-[62px] hidden h-[calc(100vh-62px)] w-[268px] shrink-0 flex-col justify-between border-r border-black/[0.06] bg-[#F6F6F4] px-3.5 py-6 lg:flex">
          <div>
            <div className="flex items-center justify-between px-3 pb-3">
              <p className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[#66666D]">
                Console
              </p>
              <span className="font-mono text-[11px] text-[#73737A]" title="Press 1–6 to switch views">
                1–6
              </span>
            </div>
            <NavList active={active} onSelect={onSelect} badges={badges} showKeyHints />
          </div>
          <div className="flex flex-col gap-2.5 border-t border-black/[0.07] px-3 pt-4 text-[13px] text-[#525258]">
            <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#66666D]">
              NS-3 · Pre-Mainnet
            </span>
            <a
              href="https://graveyield.vercel.app"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between transition-colors hover:text-[#121214]"
            >
              Website <span>↗</span>
            </a>
            <a
              href="https://github.com/GraveYield/graveyield-protocol"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between transition-colors hover:text-[#121214]"
            >
              Protocol repo <span>↗</span>
            </a>
            <a
              href="https://github.com/GraveYield/graveyield-console"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between transition-colors hover:text-[#121214]"
            >
              Console repo <span>↗</span>
            </a>
          </div>
        </aside>

        {/* Main workspace column */}
        <div className="flex min-w-0 flex-1 flex-col">
          <main className="w-full max-w-[1260px] flex-1 px-4 py-7 sm:px-9 sm:py-9">
            {children}
          </main>
          <footer className="mt-auto border-t border-black/[0.06] bg-[#F6F6F4] px-4 py-5 sm:px-9">
            <div className="flex max-w-[1188px] flex-wrap items-center justify-between gap-3">
              <p className="text-[12.5px] text-[#66666D]">
                GraveYield Salvage Console · Solana Devnet (NS-3) · Not financial advice
              </p>
              <p className="font-mono text-[11.5px] text-[#66666D]">APACHE-2.0</p>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}
