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
              "group flex w-full items-center gap-3 rounded-xl border px-2.5 py-2 text-left transition-[background-color,border-color,box-shadow,color] duration-150",
              isActive
                ? "border-black/[0.12] bg-white text-[#191919] shadow-[0_2px_6px_rgba(25,25,25,0.09),0_12px_32px_-4px_rgba(25,25,25,0.16)]"
                : "border-transparent text-[#575757] hover:bg-[#F5F5F5] hover:text-[#191919]",
            )}
          >
            <Icon
              className={cn(
                "h-6 w-6 shrink-0 text-[#191919] transition-opacity duration-150",
                isActive ? "opacity-100" : "opacity-75 group-hover:opacity-100",
              )}
              strokeWidth={2.35}
              aria-hidden="true"
            />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate text-[13.5px] font-medium leading-tight text-[#191919]">
                {item.label}
              </span>
              <span className="truncate text-[11.5px] leading-tight text-[#868686]">
                {item.hint}
              </span>
            </span>
            {badge !== undefined ? (
              <span className="shrink-0 rounded-full border border-black/[0.09] bg-[#F5F5F5] px-1.5 py-0.5 font-mono text-[10.5px] font-medium tabular-nums text-[#575757]">
                {badge}
              </span>
            ) : showKeyHints ? (
              <kbd className="hidden shrink-0 rounded border border-black/[0.08] bg-[#F5F5F5] px-1.5 py-0.5 font-mono text-[10px] leading-none text-[#868686] opacity-0 transition-opacity group-hover:opacity-100 lg:inline-block">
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
      className="inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full border border-black/[0.16] bg-white text-[#191919] transition-[background-color,border-color,transform] duration-150 hover:border-black/30 hover:bg-[#F5F5F5] active:scale-[0.96]"
    >
      <Moon className="h-4 w-4 dark:hidden" strokeWidth={2.1} aria-hidden="true" />
      <Sun className="hidden h-4 w-4 dark:block" strokeWidth={2.1} aria-hidden="true" />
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
      // Wallet already selected: invoke connect() directly inside the click
      // gesture (errors surface via WalletProvider onError toast).
      connect().catch(() => {});
    } else {
      select(name);
    }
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
          "inline-flex h-[34px] items-center gap-2 rounded-full border px-3.5 text-[12.5px] font-medium transition-[background-color,border-color,transform] duration-150 active:scale-[0.98]",
          connected
            ? "border-black/[0.16] bg-white font-mono text-[#191919] hover:border-black/30 hover:bg-[#F5F5F5]"
            : "border-[#191919] bg-[#191919] text-white hover:bg-[#2E2E2E]",
        )}
      >
        {connected && address ? (
          <>
            <i className="h-1.5 w-1.5 rounded-full bg-[#1F5138] animate-pulse-dot" />
            {shortAddr(address)}
            <ChevronDown className="h-3 w-3 opacity-60" />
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
          className="animate-fade-up absolute right-0 top-[calc(100%+0.5rem)] z-50 w-64 rounded-2xl border border-black/[0.12] bg-white p-1.5 shadow-[0_2px_6px_rgba(25,25,25,0.09),0_12px_32px_-4px_rgba(25,25,25,0.16)]"
        >
          {connected && address ? (
            <div className="p-1">
              <div className="rounded-xl border border-black/[0.08] bg-[#FCFCFC] px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 font-mono text-[11px] break-all text-[#191919]">
                    {address}
                  </span>
                  <button
                    type="button"
                    onClick={onCopy}
                    aria-label="Copy address"
                    className="shrink-0 text-[#868686] transition-colors hover:text-[#191919]"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-[#1F5138]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
                <p className="mt-1 font-mono text-[11px] tabular-nums text-[#868686]">
                  {balance === null ? "—" : (balance / 1e9).toFixed(4)} SOL · devnet
                </p>
              </div>
              <a
                role="menuitem"
                href={`https://explorer.solana.com/address/${address}?cluster=devnet`}
                target="_blank"
                rel="noreferrer"
                className="mt-1 flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] text-[#575757] transition-colors hover:bg-[#F5F5F5] hover:text-[#191919]"
              >
                <ExternalLink className="h-3.5 w-3.5 text-[#868686]" />
                View on explorer
              </a>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  disconnect().catch(() => {});
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] text-[#575757] transition-colors hover:bg-[#FBF2F2] hover:text-[#8C2323]"
              >
                <LogOut className="h-3.5 w-3.5 text-[#868686]" />
                Disconnect
              </button>
            </div>
          ) : (
            <div className="p-1">
              <p className="px-2 pb-1 pt-1.5 font-mono text-[11px] uppercase tracking-wider text-[#868686]">
                {detected.length ? "Detected wallets" : "No wallet detected"}
              </p>
              {detected.map((w) => (
                <button
                  key={w.adapter.name}
                  type="button"
                  role="menuitem"
                  onClick={() => onPick(w.adapter.name)}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] text-[#191919] transition-colors hover:bg-[#F5F5F5]"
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
                <p className="px-2 py-1.5 text-xs leading-relaxed text-[#6E6E6E]">
                  {mobileLinks.length > 0
                    ? "Open this console inside Phantom or Solflare to connect on mobile."
                    : "Install a Solana Wallet Standard extension, then reload the page."}
                </p>
              )}
              {mobileLinks.length > 0 && (
                <>
                  <p className="px-2 pb-1 pt-2.5 font-mono text-[11px] uppercase tracking-wider text-[#868686]">
                    Mobile wallet browser
                  </p>
                  {mobileLinks.map((m) => (
                    <a
                      key={m.name}
                      role="menuitem"
                      href={m.url}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-[#191919] transition-colors hover:bg-[#F5F5F5]"
                    >
                      <Wallet className="h-3.5 w-3.5 text-[#1F5138]" />
                      <span className="flex-1">{m.name}</span>
                      <ArrowUpRight className="h-3 w-3 text-[#868686]" />
                    </a>
                  ))}
                </>
              )}
              <p className="px-2 pb-1 pt-2.5 font-mono text-[11px] uppercase tracking-wider text-[#868686]">
                {mobileLinks.length > 0 ? "Install wallets" : "Popular wallets"}
              </p>
              {INSTALL_SUGGESTIONS.map((s) => (
                <a
                  key={s.name}
                  role="menuitem"
                  href={s.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] text-[#575757] transition-colors hover:bg-[#F5F5F5] hover:text-[#191919]"
                >
                  <Wallet className="h-3.5 w-3.5 text-[#868686]" />
                  <span className="flex-1">{s.name}</span>
                  <ArrowUpRight className="h-3 w-3 text-[#868686]" />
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
    <div className="flex items-center">
      <Image
        src="/gy-mark-black.png"
        alt="GraveYield"
        width={512}
        height={478}
        priority
        className="h-[24px] w-auto shrink-0 dark:hidden"
      />
      <Image
        src="/gy-mark-white.png"
        alt="GraveYield"
        width={512}
        height={478}
        priority
        className="hidden h-[24px] w-auto shrink-0 dark:block"
      />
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
    <header className="topbar-glass sticky top-0 z-40 h-[58px] border-b border-black/[0.09]">
      <div className="flex h-full items-center justify-between gap-3 px-4 sm:px-5">
        <div className="flex min-w-0 items-center gap-3.5">
          <button
            type="button"
            onClick={onToggleMobile}
            aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={mobileOpen}
            className="inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full border border-black/[0.16] bg-white text-[#191919] transition-[background-color,transform] duration-150 hover:bg-[#F5F5F5] active:scale-[0.96] lg:hidden"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>

          <BrandMark />

          <div className="hidden items-center gap-2.5 border-l border-black/[0.09] pl-3.5 md:flex">
            <span className="font-mono text-[11px] uppercase tracking-[0.05em] text-[#868686]">
              Epoch
            </span>
            <span
              className="font-mono text-xs font-medium tabular-nums text-[#191919]"
              title={
                epochState === "live"
                  ? `live getEpochInfo from ${epoch?.rpcHost} (read-only; fetched once per load)`
                  : epochState === "unavailable"
                    ? "epoch lookup unavailable — the RPC did not answer; no value is fabricated"
                    : "checking the RPC…"
              }
            >
              {epochState === "live" && epoch !== null
                ? epoch.epoch
                : epochState === "unavailable"
                  ? "—"
                  : "…"}
            </span>
            <div className="relative h-1.5 w-20 shrink-0 overflow-hidden rounded-full border border-black/[0.08] bg-[#F5F5F5]">
              <div
                className="absolute inset-y-0 left-0 rounded-full bg-[#191919] transition-[width] duration-500 ease-out"
                style={{ width: `${pct ?? 0}%` }}
              />
            </div>
            <span className="font-mono text-[11px] tabular-nums text-[#868686]">
              {pct !== null ? `${pct}%` : epochState === "unavailable" ? "unavailable" : "…"}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <ToneBadge tone="brand" dot className="hidden xl:inline-flex">
            SOLANA DEVNET · NS-3
          </ToneBadge>
          <ToneBadge
            tone="warn"
            title="Mixed data — per-view labels: Graveyard real (snapshot), epoch live (RPC), fleet ingested or withheld (FLEET_STATE_DIR), claims real (sealed distribution + devnet), overview simulated"
            className="hidden sm:inline-flex"
          >
            MIXED DATA · LABELED PER VIEW
          </ToneBadge>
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
    <div className="flex min-h-screen flex-col bg-[#FCFCFC] text-[#191919]">
      <TopBar mobileOpen={mobileOpen} onToggleMobile={() => setMobileOpen((v) => !v)} />

      {/* Mobile slide-over navigation drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 top-[58px] z-50 bg-black/20 backdrop-blur-[2px] lg:hidden"
          onClick={() => setMobileOpen(false)}
        >
          <div
            className="flex h-full w-[284px] max-w-[86vw] flex-col justify-between overflow-y-auto border-r border-black/[0.12] bg-[#FCFCFC]/95 px-3 py-4 backdrop-blur-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <p className="px-2.5 pb-2 font-mono text-[11px] font-medium uppercase tracking-[0.07em] text-[#868686]">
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
            <div className="mt-6 flex flex-col gap-2 border-t border-black/[0.09] px-2.5 pt-4 text-xs text-[#6E6E6E]">
              <ToneBadge tone="brand" dot className="w-fit">
                SOLANA DEVNET · NS-3
              </ToneBadge>
              <a
                href="https://graveyield.vercel.app"
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 flex items-center justify-between py-0.5 transition-colors hover:text-[#191919]"
              >
                Website <span>↗</span>
              </a>
              <a
                href="https://github.com/GraveYield/graveyield-protocol"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between py-0.5 transition-colors hover:text-[#191919]"
              >
                Protocol repo <span>↗</span>
              </a>
              <a
                href="https://github.com/GraveYield/graveyield-console"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between py-0.5 transition-colors hover:text-[#191919]"
              >
                Console repo <span>↗</span>
              </a>
            </div>
          </div>
        </div>
      )}

      <div className="flex w-full flex-1">
        {/* Desktop Swiss-grid left rail */}
        <aside className="sticky top-[58px] hidden h-[calc(100vh-58px)] w-[244px] shrink-0 flex-col justify-between border-r border-black/[0.09] bg-[#FCFCFC] px-3 py-5 lg:flex">
          <div>
            <div className="flex items-center justify-between px-2.5 pb-2.5">
              <p className="font-mono text-[11px] font-medium uppercase tracking-[0.07em] text-[#868686]">
                Console
              </p>
              <span className="font-mono text-[10px] text-[#8A8A8A]" title="Press 1–6 to switch views">
                1–6
              </span>
            </div>
            <NavList active={active} onSelect={onSelect} badges={badges} showKeyHints />
          </div>
          <div className="flex flex-col gap-2 border-t border-black/[0.09] px-2.5 pt-4 text-xs text-[#6E6E6E]">
            <span className="font-mono text-[11px] text-[#868686]">NS-3 · Pre-Mainnet</span>
            <a
              href="https://graveyield.vercel.app"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between transition-colors hover:text-[#191919]"
            >
              Website <span>↗</span>
            </a>
            <a
              href="https://github.com/GraveYield/graveyield-protocol"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between transition-colors hover:text-[#191919]"
            >
              Protocol repo <span>↗</span>
            </a>
            <a
              href="https://github.com/GraveYield/graveyield-console"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between transition-colors hover:text-[#191919]"
            >
              Console repo <span>↗</span>
            </a>
          </div>
        </aside>

        {/* Main workspace column */}
        <div className="flex min-w-0 flex-1 flex-col">
          <main className="w-full max-w-[1240px] flex-1 px-4 py-6 sm:px-8 sm:py-8">
            {children}
          </main>
          <footer className="mt-auto border-t border-black/[0.09] bg-[#FCFCFC] px-4 py-5 sm:px-8">
            <div className="flex max-w-[1176px] flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[#868686]">
                GraveYield Salvage Console · Solana Devnet (NS-3) · Not financial advice
              </p>
              <p className="font-mono text-[11px] text-[#868686]">Apache-2.0</p>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}
