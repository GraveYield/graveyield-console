"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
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
  info: "bg-[#F5F5F5] text-[#404040] border-black/12",
  warn: "bg-[#FAF6EE] text-[#7A5210] border-[#7A5210]/24",
  bad: "bg-[#FBF2F2] text-[#8C2323] border-[#8C2323]/24",
  muted: "bg-[#F5F5F5] text-[#6E6E6E] border-black/[0.09]",
  brand: "bg-white text-[#575757] border-black/[0.11]",
};

const TONE_DOT: Record<Tone, string> = {
  ok: "bg-[#1F5138]",
  info: "bg-[#575757]",
  warn: "bg-[#7A5210]",
  bad: "bg-[#8C2323]",
  muted: "bg-[#868686]",
  brand: "bg-[#191919]",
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
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium leading-tight tracking-[0.02em]",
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

/* ── KPI card (Swiss-grid elevated surface) ────────────────────── */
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
        "bg-white rounded-2xl border-0 p-4 sm:p-5 shadow-[0_1px_2px_rgba(25,25,25,0.04),0_8px_24px_-6px_rgba(25,25,25,0.08)] transition-colors duration-150",
        className,
      )}
    >
      <p className="font-mono text-[11px] font-medium uppercase tracking-[0.07em] text-[#868686]">
        {label}
      </p>
      <p className="font-mono mt-2.5 text-2xl font-medium tracking-[-0.03em] tabular-nums text-[#191919] sm:text-[28px] sm:leading-none">
        {value}
      </p>
      {sub && <p className="mt-2 text-xs leading-relaxed text-[#575757]">{sub}</p>}
    </div>
  );
}

/* ── Section header (Swiss-grid two-tone institutional header) ─── */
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
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-black/[0.09] pb-5">
      <div className="min-w-0">
        {kicker && (
          <p className="mb-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[#868686]">
            {kicker}
          </p>
        )}
        <h2 className="font-display text-[26px] font-normal leading-[1.14] tracking-[-0.03em] text-[#191919] sm:text-[30px]">
          {title}
          {accent && <span className="text-[#868686]"> {accent}</span>}
        </h2>
        {subtitle && (
          <p className="mt-2 max-w-[68ch] text-[13.5px] leading-relaxed text-[#575757]">
            {subtitle}
          </p>
        )}
      </div>
      {right}
    </div>
  );
}

/* ── Six-criteria chips (compact row, >= 11px) ─────────────────── */
const CRIT_TONE = {
  pass: "ok",
  fail: "bad",
  pending: "muted",
} as const;

export function CriteriaChips({ criteria }: { criteria: Criterion[] }) {
  return (
    <div className="flex flex-wrap items-center gap-1" aria-label="six derelict-pool criteria">
      {criteria.map((c) => (
        <span
          key={c.id}
          title={`${c.name}: ${c.value} (${c.state})`}
          className={cn(
            "inline-flex h-[22px] items-center rounded-md border px-1.5 font-mono text-[11px] font-medium transition-colors",
            c.state === "pass" && "border-[#1F5138]/22 bg-[#F1F6F3] text-[#1F5138]",
            c.state === "fail" && "border-[#8C2323]/24 bg-[#FBF2F2] text-[#8C2323]",
            c.state === "pending" && "border-black/[0.09] bg-[#F5F5F5] text-[#6E6E6E]",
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
export function SplitBar({ compact }: { compact?: boolean }) {
  const segs = [
    { w: 40, label: "40%", who: "LP holders", cls: "bg-[#191919]" },
    { w: 40, label: "40%", who: "Salvor", cls: "bg-[#737373]" },
    { w: 20, label: "≤20%", who: "Protocol", cls: "bg-[#CFCFCF]" },
  ];
  return (
    <div>
      <div className={cn("relative", !compact && "pt-7")}>
        <div
          className={cn(
            "flex w-full overflow-hidden rounded-full border border-black/[0.09] bg-[#F5F5F5]",
            compact ? "h-2" : "h-3",
          )}
        >
          {segs.map((s) => (
            <div key={s.who} style={{ width: `${s.w}%` }} className={s.cls} title={`${s.who} — ${s.label}`} />
          ))}
        </div>
        {!compact && (
          <div className="pointer-events-none absolute bottom-[-3px] left-[80%] top-0 w-px bg-[#191919]">
            <span className="absolute right-1.5 top-0 whitespace-nowrap rounded-full border border-black/[0.14] bg-[#F5F5F5] px-2 py-0.5 font-mono text-[10.5px] font-medium leading-none text-[#575757]">
              20% CEILING · ERR 7005
            </span>
          </div>
        )}
      </div>
      {!compact && (
        <div className="mt-4 grid grid-cols-3 gap-2.5">
          {segs.map((s) => (
            <div key={s.who} className="min-w-0 rounded-xl border border-black/[0.08] bg-[#FCFCFC] px-3.5 py-2.5">
              <div className="flex items-center gap-1.5">
                <i className={cn("h-2 w-2 shrink-0 rounded-full", s.cls)} />
                <span className="truncate text-xs text-[#575757]">{s.who}</span>
              </div>
              <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#191919]">{s.label}</p>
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
  className,
}: {
  text: string;
  displayText?: string;
  label?: string;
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
        "group inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-lg border border-black/[0.11] bg-[#F5F5F5] px-2.5 py-1 font-mono text-[11.5px] text-[#404040] transition-[border-color,color,background-color,transform] duration-150 hover:border-black/25 hover:text-[#191919] active:scale-[0.98]",
        copied && "border-[#1F5138]/30 bg-[#F1F6F3] text-[#1F5138]",
        className,
      )}
      aria-label={label ?? `Copy ${text}`}
      title={copied ? "Copied to clipboard" : `Copy ${text}`}
    >
      <span className="min-w-0 truncate">{copied ? "Copied" : (displayText ?? text)}</span>
      {copied ? (
        <Check className="h-3 w-3 shrink-0 text-[#1F5138]" />
      ) : (
        <Copy className="h-3 w-3 shrink-0 opacity-50 transition-opacity group-hover:opacity-100" />
      )}
    </button>
  );
}

/* ── Stat row for bot cards ────────────────────────────────────── */
export function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-black/[0.08] bg-[#FCFCFC] px-3.5 py-2.5">
      <p className="truncate font-mono text-sm font-semibold tabular-nums text-[#191919]">
        {value}
      </p>
      <p className="mt-0.5 font-mono text-[10.5px] uppercase tracking-[0.06em] text-[#868686]">{label}</p>
    </div>
  );
}

/* ── Institutional loading skeleton block ──────────────────────── */
export function SkeletonBlock({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("animate-pulse rounded-xl bg-[#EFEFEF]", className)}
    />
  );
}

/* ── Custom Graveyard headstone icon (Lucide-compatible) ──────── */
export function TombstoneIcon({
  className,
  strokeWidth = 2,
  ...props
}: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...props}
    >
      <path d="M4.5 18V7.25h2a5.5 5.25 0 0 1 11 0h2V18" />
      <path d="M3.5 18h17a1.5 1.5 0 0 1 1.5 1.5V22H2v-2.5A1.5 1.5 0 0 1 3.5 18Z" />
      <line x1="8.25" y1="10.25" x2="15.75" y2="10.25" />
      <line x1="8.25" y1="14.25" x2="15.75" y2="14.25" />
    </svg>
  );
}

/* ── Custom LP Claims Merkle proof icon (Lucide-compatible) ───── */
export function MerkleProofIcon({
  className,
  strokeWidth = 2,
  ...props
}: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...props}
    >
      <path d="M12 2.25L15.25 5.5 12 8.75 8.75 5.5Z" />
      <path d="M12 8.75V12" />
      <path d="M5.5 16.25V13a1 1 0 0 1 1-1h11a1 1 0 0 1 1 1v1.25" />
      <circle cx="5.5" cy="18.75" r="2.25" />
      <path d="M14.75 18.75l2.25 2.25 4.5-4.75" />
    </svg>
  );
}

/* ── Custom Salvor Watchlist viewfinder reticle icon ──────────── */
export function ViewfinderReticleIcon({
  className,
  strokeWidth = 2,
  ...props
}: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...props}
    >
      <path d="M2.5 7.5V4.5a2 2 0 0 1 2-2h3" />
      <path d="M16.5 2.5h3a2 2 0 0 1 2 2v3" />
      <path d="M21.5 16.5v3a2 2 0 0 1-2 2h-3" />
      <path d="M7.5 21.5h-3a2 2 0 0 1-2-2v-3" />
      <circle cx="12" cy="12" r="4.25" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

/* ── Custom Protocol invariant core icon ──────────────────────── */
export function InvariantCoreIcon({
  className,
  strokeWidth = 2,
  ...props
}: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...props}
    >
      <path d="M12 2L20.5 6.85v10.3L12 22 3.5 17.15V6.85L12 2Z" />
      <path d="M9.25 11.25V9.5a2.75 2.75 0 0 1 5.5 0v1.75" />
      <rect x="7.75" y="11.25" width="8.5" height="5.75" rx="1.5" />
    </svg>
  );
}
