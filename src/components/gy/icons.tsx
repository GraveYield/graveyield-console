"use client";

import type React from "react";

type IconProps = React.SVGProps<SVGSVGElement>;

/* ── 1. Overview / Protocol Pulse (telemetry bezel + live waveform) ── */
export function ProtocolPulseIcon({ className, strokeWidth = 2, ...props }: IconProps) {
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
      <rect x="2.5" y="3.5" width="19" height="17" rx="3" />
      <path d="M5.5 12h2.75l1.75-4.25 3 8.5 2-4.25h1.75" />
      <circle cx="18.25" cy="12" r="1.25" fill="currentColor" stroke="none" />
    </svg>
  );
}

/* ── 2. Graveyard (refined arched headstone + plinth) ─────────────── */
export function TombstoneIcon({ className, strokeWidth = 2, ...props }: IconProps) {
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

/* ── 3. Salvor Fleet (autonomous radar sweep + fleet target blips) ── */
export function SalvorRadarIcon({ className, strokeWidth = 2, ...props }: IconProps) {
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
      <path d="M19.07 4.93A10 10 0 1 0 22 12" />
      <path d="M15.54 8.46A5 5 0 1 0 17 12" />
      <path d="M12 12l6.25-6.25" />
      <circle cx="12" cy="12" r="1.35" fill="currentColor" stroke="none" />
      <circle cx="18.75" cy="16.25" r="1.3" fill="currentColor" stroke="none" />
      <circle cx="8.5" cy="6.25" r="1.15" fill="currentColor" stroke="none" />
    </svg>
  );
}

/* ── 4. LP Claims (Merkle root diamond + verified leaf proof) ─────── */
export function MerkleProofIcon({ className, strokeWidth = 2, ...props }: IconProps) {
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

/* ── 5. Salvor Watchlist (viewfinder surveillance reticle) ────────── */
export function ViewfinderReticleIcon({ className, strokeWidth = 2, ...props }: IconProps) {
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
      <circle cx="12" cy="12" r="1.25" fill="currentColor" stroke="none" />
    </svg>
  );
}

/* ── 6. Protocol (immutable hexagonal invariant core) ─────────────── */
export function InvariantCoreIcon({ className, strokeWidth = 2, ...props }: IconProps) {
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

/* ── 7. Economic Split / 80-20 Ledger (proportional cap ledger) ───── */
export function SplitLedgerIcon({ className, strokeWidth = 2, ...props }: IconProps) {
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
      <rect x="2.5" y="4.5" width="19" height="15" rx="2.5" />
      <path d="M15.25 4.5v15" />
      <line x1="6" y1="9.5" x2="11.75" y2="9.5" />
      <line x1="6" y1="14.5" x2="10.25" y2="14.5" />
      <path d="M15.25 14.25l6.25-5.25" />
    </svg>
  );
}

/* ── 8. Salvage Extraction (echoes GraveYield upward-right vector) ── */
export function SalvageExtractIcon({ className, strokeWidth = 2, ...props }: IconProps) {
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
      <path d="M4 12.5v6a2.5 2.5 0 0 0 2.5 2.5h11a2.5 2.5 0 0 0 2.5-2.5V14" />
      <path d="M9.5 14.5L19.5 4.5" />
      <path d="M13 4.5h6.5V11" />
    </svg>
  );
}

/* ── 9. Vault Chamber (cryptographic on-chain program chamber) ────── */
export function VaultChamberIcon({ className, strokeWidth = 2, ...props }: IconProps) {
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
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <circle cx="12" cy="12" r="4.25" />
      <circle cx="12" cy="12" r="1.25" fill="currentColor" stroke="none" />
      <path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21" />
    </svg>
  );
}

/* ── 10. Evidence Prism (hexagonal deterministic verification) ────── */
export function EvidencePrismIcon({ className, strokeWidth = 2, ...props }: IconProps) {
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
      <path d="M12 2.25L20.5 7v10L12 21.75 3.5 17V7L12 2.25Z" />
      <path d="M8.5 12.25l2.25 2.25 4.75-5" />
    </svg>
  );
}

/* ── 11. Fault Beacon (chamfered octagon error / alert signal) ────── */
export function FaultBeaconIcon({ className, strokeWidth = 2, ...props }: IconProps) {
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
      <path d="M8.25 2.5h7.5L21.5 8.25v7.5L15.75 21.5h-7.5L2.5 15.75v-7.5L8.25 2.5Z" />
      <path d="M12 7.75v5" />
      <circle cx="12" cy="16.25" r="1.25" fill="currentColor" stroke="none" />
    </svg>
  );
}

/* ── 12. Lifecycle Arc (orbital pool state progression) ───────────── */
export function LifecycleArcIcon({ className, strokeWidth = 2, ...props }: IconProps) {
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
      <path d="M20.5 12a8.5 8.5 0 1 1-2.5-6" />
      <path d="M18 2.75v3.5h-3.5" />
      <path d="M12 8v4l2.75 2.25" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  );
}
