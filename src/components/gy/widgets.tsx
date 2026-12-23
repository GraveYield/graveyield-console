"use client";

import { useEffect, useState } from "react";
import { Check, ChevronDown, Copy, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Criterion } from "@/lib/gy/types";

/* ── Hydration-safe ticking clock ──────────────────────────────── */
export function useNow(intervalMs = 1000): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const update = () => setNow(Date.now());
    const raf = requestAnimationFrame(update);
    const t = setInterval(update, intervalMs);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(t);
    };
  }, [intervalMs]);
  return now;
}

/* ── Institutional restrained semantic tones ───────────────────── */
export type Tone = "ok" | "info" | "warn" | "bad" | "muted" | "brand";

const TONE_CHIP: Record<Tone, string> = {
  ok: "bg-[#F1F6F3] text-[#1F5138] border-[#1F5138]/22",
  info: "bg-[#EFEFEC] text-[#3A3A40] border-black/10",
  warn: "bg-[#FAF6EE] text-[#7A5210] border-[#7A5210]/24",
  bad: "bg-[#FBF2F2] text-[#8C2323] border-[#8C2323]/24",
  muted: "bg-[#EFEFEC] text-[#525258] border-black/[0.08]",
  brand: "bg-white text-[#3A3A40] border-black/[0.11]",
};

const TONE_DOT: Record<Tone, string> = {
  ok: "bg-[#1F5138]",
  info: "bg-[#525258]",
  warn: "bg-[#7A5210]",
  bad: "bg-[#8C2323]",
  muted: "bg-[#73737A]",
  brand: "bg-[#121214]",
};

export function ToneBadge({
  tone,
  children,
  dot,
  className,
  title,
}: {
  tone: Tone;
  children: React.ReactNode;
  dot?: boolean;
  className?: string;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 font-mono text-[11.5px] font-medium leading-tight tracking-[0.02em]",
        TONE_CHIP[tone],
        className,
      )}
    >
      {dot && (
        <i
          className={cn(
            "h-1.5 w-1.5 shrink-0 rounded-full",
            TONE_DOT[tone],
            (tone === "ok" || tone === "brand") && "animate-pulse-dot",
          )}
        />
      )}
      {children}
    </span>
  );
}

/* ── KPI card (elevated porcelain / obsidian surface, authoritative scale) ── */
export function KpiCard({
  label,
  value,
  sub,
  className,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  accent?: "emerald" | "cyan" | "violet" | "amber";
  className?: string;
}) {
  return (
    <div
      data-testid={`kpi-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
      className={cn(
        "gy-card-sm p-4 sm:p-6 transition-[transform,box-shadow] duration-200 hover:-translate-y-[1px]",
        className,
      )}
    >
      <p className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[#66666D] sm:text-[11.5px]">
        {label}
      </p>
      <p className="font-display mt-2.5 text-[24px] font-semibold leading-[1.08] tracking-[-0.036em] tabular-nums text-[#000000] sm:mt-3 sm:text-[34px] sm:leading-[1.06]">
        {value}
      </p>
      {sub && <p className="mt-2 text-[12.5px] leading-snug text-[#525258] sm:mt-2.5 sm:text-[13px]">{sub}</p>}
    </div>
  );
}

/* ── Section header (rail-free authoritative editorial header) ─── */
export function SectionHead({
  kicker,
  title,
  accent,
  subtitle,
  right,
}: {
  kicker?: string;
  title: string;
  accent?: string;
  subtitle?: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {kicker && (
          <p className="mb-2 font-mono text-[12px] font-medium uppercase tracking-[0.09em] text-[#66666D]">
            {kicker}
          </p>
        )}
        <h2 className="font-display text-[30px] font-medium leading-[1.1] tracking-[-0.034em] text-[#121214] sm:text-[38px]">
          {title}
          {accent && <span className="text-[#73737A]"> {accent}</span>}
        </h2>
        {subtitle && (
          <p className="mt-2.5 max-w-[64ch] text-[15px] leading-[1.56] text-[#525258] sm:text-[16px]">
            {subtitle}
          </p>
        )}
      </div>
      {right}
    </div>
  );
}

/* ── Six-criteria chips (compact row, crisp contrast) ──────────── */
const CRIT_TONE = {
  pass: "ok",
  fail: "bad",
  pending: "muted",
} as const;

export function CriteriaChips({ criteria }: { criteria: Criterion[] }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-label="six derelict-pool criteria">
      {criteria.map((c) => (
        <span
          key={c.id}
          title={`${c.name}: ${c.value} (${c.state})`}
          className={cn(
            "inline-flex h-[24px] items-center rounded-md border px-2 font-mono text-[11.5px] font-medium transition-colors",
            c.state === "pass" && "border-[#1F5138]/22 bg-[#F1F6F3] text-[#1F5138]",
            c.state === "fail" && "border-[#8C2323]/24 bg-[#FBF2F2] text-[#8C2323]",
            c.state === "pending" && "border-black/[0.09] bg-[#EFEFEC] text-[#525258]",
          )}
        >
          {c.id}
        </span>
      ))}
    </div>
  );
}

export function criterionTone(state: Criterion["state"]): Tone {
  return CRIT_TONE[state];
}

/* ── 40 / 40 / ≤20 monochrome split bar with 20% ceiling marker ── */
export function SplitBar({ compact, showBps }: { compact?: boolean; showBps?: boolean }) {
  const segs = [
    { w: 40, label: "40%", bps: "4,000 bps", who: "LP holders", cls: "bg-[#121214]" },
    { w: 40, label: "40%", bps: "4,000 bps", who: "Salvor", cls: "bg-[#737376]" },
    { w: 20, label: "≤20%", bps: "≤ 2,000 bps", who: "Protocol", cls: "bg-[#D4D4D2]" },
  ];
  return (
    <div>
      <div className={cn("relative", !compact && "pt-8")}>
        <div
          className={cn(
            "flex w-full overflow-hidden rounded-full bg-[#EFEFEC] shadow-[inset_0_1px_2px_rgba(0,0,0,0.10)] dark:bg-[#1C1D21]",
            compact ? "h-2.5" : "h-3.5",
          )}
        >
          {segs.map((s, idx) => (
            <div
              key={s.who}
              style={{ width: `${s.w}%` }}
              className={cn(
                s.cls,
                idx > 0 && "border-l border-white/80 dark:border-[#0D0E10]/70",
              )}
              title={`${s.who} — ${s.label}`}
            />
          ))}
        </div>
        {!compact && (
          <div className="pointer-events-none absolute bottom-[-4px] left-[80%] top-0 border-l border-dashed border-[#121214]/65 dark:border-white/55">
            <span className="absolute right-2 top-0 whitespace-nowrap rounded-md border border-black/[0.12] bg-[#F6F6F4] px-2 py-0.5 font-mono text-[11px] font-medium leading-none text-[#525258] dark:border-white/15 dark:bg-[#1C1D21] dark:text-[#D4D4D8]">
              20% CEILING · ERR 7005
            </span>
          </div>
        )}
      </div>
      {!compact && (
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {segs.map((s) => (
            <div
              key={s.who}
              className="min-w-0 rounded-2xl bg-[#F6F6F4] px-4 py-3.5 dark:border dark:border-white/[0.07] dark:bg-[#1C1D21]"
            >
              <div className="flex items-center gap-2">
                <i className={cn("h-2.5 w-2.5 shrink-0 rounded-[3px]", s.cls)} />
                <span className="truncate text-[13px] font-medium text-[#525258]">{s.who}</span>
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <p className="font-display text-[24px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[#000000]">
                  {s.label}
                </p>
                {showBps && (
                  <span className="font-mono text-[11.5px] tabular-nums text-[#66666D]">
                    {s.bps}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Copy-to-clipboard chip with instant confirmation ──────────── */
export function CopyChip({
  text,
  displayText,
  label,
  variant = "light",
  className,
}: {
  text: string;
  displayText?: string;
  label?: string;
  variant?: "light" | "obsidian";
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          /* clipboard unavailable — non-fatal */
        }
        setCopied(true);
        setTimeout(() => setCopied(false), 1400);
      }}
      className={cn(
        "group inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[12px] transition-[border-color,color,background-color,transform] duration-150 active:scale-[0.98]",
        variant === "obsidian"
          ? copied
            ? "border-emerald-400/40 bg-emerald-400/15 text-emerald-300"
            : "border-white/14 bg-white/[0.06] text-white/85 hover:border-white/30 hover:bg-white/[0.11] hover:text-white"
          : copied
            ? "border-[#1F5138]/30 bg-[#F1F6F3] text-[#1F5138]"
            : "border-black/[0.11] bg-[#F6F6F4] text-[#3A3A40] hover:border-black/25 hover:text-[#121214]",
        className,
      )}
      aria-label={label ?? `Copy ${text}`}
      title={copied ? "Copied to clipboard" : `Copy ${text}`}
    >
      <span className="min-w-0 truncate">{copied ? "Copied" : (displayText ?? text)}</span>
      {copied ? (
        <Check className={cn("h-3 w-3 shrink-0", variant === "obsidian" ? "text-emerald-300" : "text-[#1F5138]")} />
      ) : (
        <Copy className="h-3 w-3 shrink-0 opacity-55 transition-opacity group-hover:opacity-100" />
      )}
    </button>
  );
}

/* ── Stat tile for cards & telemetry grids ─────────────────────── */
export function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-[#F6F6F4] px-4 py-3 dark:border dark:border-white/[0.06] dark:bg-[#1C1D21]">
      <p className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[#66666D]">{label}</p>
      <p className="mt-1.5 truncate font-mono text-[15px] font-semibold tabular-nums text-[#121214]">
        {value}
      </p>
    </div>
  );
}

/* ── Unified calm fail-closed status card with collapsible diagnostics ── */
export function FailClosedPanel({
  icon: Icon,
  badgeTone,
  badgeLabel,
  title,
  description,
  refreshing,
  loading,
  onRefresh,
  refreshAriaLabel,
  diagnostics,
  diagnosticSummary = "Operator diagnostics & configuration",
}: {
  icon: React.ElementType;
  badgeTone: Tone;
  badgeLabel: string;
  title: string;
  description: React.ReactNode;
  refreshing?: boolean;
  loading?: boolean;
  onRefresh?: () => void;
  refreshAriaLabel?: string;
  diagnostics?: React.ReactNode;
  diagnosticSummary?: string;
}) {
  return (
    <div className="gy-card p-6 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F6F6F4] text-[#3A3A40] dark:border dark:border-white/[0.08] dark:bg-[#1C1D21] dark:text-[#D4D4D8]">
            <Icon className="h-6 w-6" strokeWidth={1.85} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <ToneBadge tone={badgeTone} dot>
              {badgeLabel}
            </ToneBadge>
            <h3 className="font-display mt-3 text-[20px] font-medium leading-snug tracking-[-0.02em] text-[#121214]">
              {title}
            </h3>
            <p className="mt-1.5 max-w-[62ch] text-[14.5px] leading-relaxed text-[#525258]">
              {description}
            </p>
          </div>
        </div>
        {onRefresh && (
          <div className="flex shrink-0 items-center gap-3">
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing || loading}
              aria-label={refreshAriaLabel ?? "Refresh"}
              className="inline-flex h-[38px] items-center gap-2 rounded-full border border-black/[0.14] bg-white px-4 text-[13.5px] font-medium text-[#121214] transition-[background-color,border-color,transform] duration-150 hover:border-black/30 hover:bg-[#F6F6F4] active:scale-[0.98] disabled:opacity-45 dark:border-white/15 dark:bg-[#1C1D21] dark:text-white dark:hover:bg-[#24252B]"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} />
              Refresh
            </button>
          </div>
        )}
      </div>

      {diagnostics && (
        <details className="group mt-6 rounded-2xl bg-[#F6F6F4] px-4 py-3 text-[13px] text-[#525258] dark:border dark:border-white/[0.07] dark:bg-[#1C1D21]">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-mono text-[12px] font-medium text-[#525258] transition-colors hover:text-[#121214] [&::-webkit-details-marker]:hidden">
            <span>{diagnosticSummary}</span>
            <ChevronDown className="h-4 w-4 shrink-0 transition-transform duration-150 group-open:rotate-180" />
          </summary>
          <div className="mt-3 space-y-2 border-t border-black/[0.07] pt-3 font-mono text-[12px] leading-relaxed text-[#525258] dark:border-white/[0.08]">
            {diagnostics}
          </div>
        </details>
      )}
    </div>
  );
}

/* ── Institutional loading skeleton block ──────────────────────── */
export function SkeletonBlock({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("animate-pulse rounded-2xl bg-[#EFEFEC]", className)}
    />
  );
}

export {
  EvidencePrismIcon,
  FaultBeaconIcon,
  InvariantCoreIcon,
  LifecycleArcIcon,
  MerkleProofIcon,
  ProtocolPulseIcon,
  SalvageExtractIcon,
  SalvorRadarIcon,
  SplitLedgerIcon,
  TombstoneIcon,
  VaultChamberIcon,
  ViewfinderReticleIcon,
} from "./icons";
