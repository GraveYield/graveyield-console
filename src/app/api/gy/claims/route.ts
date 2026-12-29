// /api/gy/claims — server-side LP-claims transport (P4.4 claims integration).
//
// Pull-only, fail-closed, manual-refresh: every request re-resolves the
// configured distribution source (GY_CLAIMS_GITHUB_REPO stable pointer,
// GY_CLAIMS_URL, or GY_CLAIMS_PATH) through src/lib/gy/claimsSource.ts —
// resolver chain + schema gate + canonical-SDK integrity gate —
// and reads the live devnet settlement accounts for the artifact's pool
// through the canonical SDK (claimsOnchain.ts). The route answers with an
// explicit four-state envelope (valid | stale | missing | corrupt) for the
// distribution half, the on-chain settlement facts as an independent data
// plane, and — when ?wallet= is provided — that wallet's claim view computed
// by the fail-closed state machine (claimsContract.walletClaimView).
//
// PRIVACY: the route NEVER serves the distribution's per-holder entry set.
// The client receives the privacy-stripped projection (no rows) plus, for the
// queried wallet only, that wallet's own row. Any wallet address may be
// queried — the data is public on-chain — but the console surfaces only the
// queried wallet's own claim detail, never a directory of other holders.
//
// ACTIONABILITY GATE (D6-1, GY-D6-SPEC-002 v1.15 §14.5): the stable-pointer
// source is the only one permitted to attach a prepared claim instruction,
// and it does so ONLY while the server-side GY_CLAIMS_ACTIONABILITY_GATE is
// exactly "on". Default "off", fail-closed: while it is off, EVERY wallet
// served through that source — ordinary LP holders included — receives
// preparedClaim = null with the gate note; the artifact itself still
// resolves, verifies and displays. The gate is read from the server
// environment on every request; nothing in the request or the client can
// open it.
//
// SALVOR SUPPRESSION (D6-5, GY-D6-SPEC-002 v1.16-draft §14.1): server-side
// enforcement, NOT UI hiding. On every request the route loads the approved
// Salvor inventory by digest (§7.4 fail-closed rules) and, for the queried
// wallet, strips `preparedClaim` when the wallet is inventory-controlled —
// with the exact §14.1 note that this is a Console-side control, not on-chain
// enforcement. Suppression composes with the gate strip (both apply) and is
// effective REGARDLESS of the gate state. Fail closed (§14.1 item 4,
// D6-OD-10): when inventory status is undeterminable, wallets matched by the
// last known-good approved digest are still suppressed, with the reason
// surfaced; a prepared instruction is never served for an ambiguous wallet.
// When no inventory is configured, no suppression scope exists (§8.6 Case C)
// and wallet behavior is unchanged. A detected claim is never hidden by any
// of this: suppression touches ONLY `preparedClaim`/`amountNote`.
//
// The route NEVER caches (force-dynamic + no-store), NEVER polls upstream on
// its own, NEVER writes artifacts, and NEVER serves an artifact that failed
// the fail-closed contract. The state machine lives in the JSON payload, not
// the HTTP status: every outcome answers 200 so the envelope stays the single
// diagnostic surface.

import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";

import {
  enforceActionableClaimsSourcePolicy,
  isClaimsActionabilityGateInvalid,
  resolveClaimsSource,
  CLAIMS_ACTIONABILITY_GATE_NOTE,
} from "@/lib/gy/claimsSource";
import {
  applySalvorSuppressionToView,
  canonicalWalletKey,
  evaluateSuppression,
  loadSuppressionInventory,
  type LastKnownGoodMembership,
  type SalvorSuppressionPayload,
} from "@/lib/gy/d6/suppression";
import {
  canonicalQueryWallet,
  walletClaimView,
  type RegistryFacts,
  type WalletClaimInput,
  type WalletClaimRecord,
  type WalletClaimView,
} from "@/lib/gy/claimsContract";
import { readClaimsOnchain, scrubRpcError } from "@/lib/gy/claimsOnchain";
import { resolveClusterProgramIds, resolveClusterRpcHost } from "@/lib/gy/data";

// Dynamic + no-store: a cached stale response must never masquerade as a
// fresh check. Each request is a real evaluation of the configured source.
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// D6-5 (§14.1 item 4, D6-OD-10): the LAST KNOWN-GOOD verified membership,
// held at module scope per server instance as a disclosed FALLBACK for
// transient verification-source unavailability ONLY. The durable, auditable
// source of approved-version membership is the OWNER'S VERIFIED REPOSITORY
// HISTORY (§7.2 item 5 / §8.6 Cases A/B — read fresh by the loader on every
// request); this cache is never presented as durable history (the payload
// discloses lastKnownGoodSource). Produced ONLY by an approved load; any
// load failure leaves it intact.
let lastKnownGoodSuppressionInventory: LastKnownGoodMembership | null = null;

// In-flight singleflight coalescing only (cleared in finally, zero post-completion
// caching so force-dynamic + no-store remains strictly preserved).
const inFlightSuppression = new Map<string, Promise<Awaited<ReturnType<typeof loadSuppressionInventory>>>>();
const inFlightClaimsSource = new Map<string, Promise<Awaited<ReturnType<typeof resolveClaimsSource>>>>();

function envKey(obj: Record<string, string | null>): string {
  return createHash("sha256").update(JSON.stringify(obj)).digest("hex");
}

// Intentionally active without a NODE_ENV guard so `next start` local-fork
// E2E can point at a loopback mock GitHub server. Strictly accepts `http:` +
// loopback hostname with no userinfo/path/query/fragment; `GY_CLAIMS_GITHUB_TOKEN`
// is never forwarded and all tag/pointer/manifest/checksum/Merkle/D6 gates apply.
function resolveLoopbackHttpBase(raw: string | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    const h = url.hostname.toLowerCase();
    const isLoopback = h === "127.0.0.1" || h === "localhost" || h === "[::1]" || h === "::1";
    if (url.protocol !== "http:" || !isLoopback || url.username || url.password) return null;
    if (url.search || url.hash || (url.pathname && url.pathname !== "/")) return null;
    return url.origin;
  } catch {
    return null;
  }
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const walletParam = url.searchParams.get("wallet");
  // An invalid wallet parameter is refused with the same envelope (wallet:
  // null) — never guessed, never echoed as data. SECURITY (review
  // 2026-10-31, F1): "invalid" means the REAL PublicKey gate, not just the
  // base58 regex — canonicalQueryWallet rejects regex-passing strings that
  // do not decode to exactly 32 bytes, which previously crashed the route
  // with an unhandled 500 once a distribution artifact was configured.
  const wallet = canonicalQueryWallet(walletParam);

  // D6-1 (§14.5): the actionability gate comes from the SERVER environment
  // on every request — never from the request, never from the client. The
  // raw string is handed to the policy, which re-parses it and fails closed
  // to "off" for anything but the exact literal "on". A value that is
  // neither "on" nor "off" is logged, so a typo can never pass for a
  // deliberate gate-off (the raw value is never echoed).
  const actionabilityGate = process.env.GY_CLAIMS_ACTIONABILITY_GATE ?? null;
  if (isClaimsActionabilityGateInvalid(actionabilityGate)) {
    console.warn(
      "[gy/claims] GY_CLAIMS_ACTIONABILITY_GATE is neither \"on\" nor \"off\" — failing closed to off (stable-pointer claim preparation is disabled).",
    );
  }

  // D6-5 (§14.1 item 1 + §7.2 — the finding-1 remediation): the approved
  // Salvor inventory is verified on EVERY request by the authoritative D6-0
  // owner-commit procedure (signature + D6-OD-14 allowlist or exact-bound
  // owner review, config/d6/ paths, resolvable decision record, digest pin,
  // scope binding, freshness). A matching digest alone is NEVER approval.
  // The verified approved-version HISTORY (current + prior versions, §8.6
  // Cases A/B) supplies the suppression scope; an approved load refreshes
  // the disclosed last-known-good fallback cache, every other status leaves
  // it intact.
  const suppressionEnv = {
    GY_D6_APPROVER_ALLOWLIST: process.env.GY_D6_APPROVER_ALLOWLIST ?? null,
    GY_D6_INVENTORY_DIGEST: process.env.GY_D6_INVENTORY_DIGEST ?? null,
    GY_D6_INVENTORY_GITHUB_REPO: process.env.GY_D6_INVENTORY_GITHUB_REPO ?? null,
    GY_D6_INVENTORY_PATH: process.env.GY_D6_INVENTORY_PATH ?? null,
    GY_D6_INVENTORY_DECISION_RECORD_REPO: process.env.GY_D6_INVENTORY_DECISION_RECORD_REPO ?? null,
    GY_D6_INVENTORY_FRESHNESS_DAYS: process.env.GY_D6_INVENTORY_FRESHNESS_DAYS ?? null,
    GY_D6_INVENTORY_STALE_POLICY: process.env.GY_D6_INVENTORY_STALE_POLICY ?? null,
    GY_D6_INVENTORY_SCOPE_CLUSTER: process.env.GY_D6_INVENTORY_SCOPE_CLUSTER ?? null,
    GY_D6_INVENTORY_SCOPE_POOL_ADDRESS: process.env.GY_D6_INVENTORY_SCOPE_POOL_ADDRESS ?? null,
    GY_D6_INVENTORY_SCOPE_LP_MINT: process.env.GY_D6_INVENTORY_SCOPE_LP_MINT ?? null,
    GY_D6_INVENTORY_SCOPE_GRAVEVAULT_PROGRAM_ID: process.env.GY_D6_INVENTORY_SCOPE_GRAVEVAULT_PROGRAM_ID ?? null,
    GY_D6_INVENTORY_SCOPE_EXPECTED_AMM_PROGRAM_ID: process.env.GY_D6_INVENTORY_SCOPE_EXPECTED_AMM_PROGRAM_ID ?? null,
    GY_D6_INVENTORY_GITHUB_TOKEN: process.env.GY_D6_INVENTORY_GITHUB_TOKEN ?? null,
  };
  const suppressionKey = envKey(suppressionEnv);
  let suppressionLoad: Awaited<ReturnType<typeof loadSuppressionInventory>>;
  try {
    let pendingSuppression = inFlightSuppression.get(suppressionKey);
    if (!pendingSuppression) {
      pendingSuppression = loadSuppressionInventory(suppressionEnv, { nowMs: Date.now(), fetchImpl: fetch }).finally(() => {
        inFlightSuppression.delete(suppressionKey);
      });
      inFlightSuppression.set(suppressionKey, pendingSuppression);
    }
    suppressionLoad = await pendingSuppression;
  } catch (e) {
    // D6-5 (review round 2, defect 3): a suppressed exception here would
    // escape as an unhandled route failure (HTTP 500) — forbidden. Fail
    // closed INSIDE the approval/loading boundary: the diagnostic state is
    // `unverifiable` with no verified membership, the ordinary claims
    // envelope still renders, and the decision falls through to the
    // last-known-good / ambiguity rules below.
    console.error(
      `[gy/claims] suppression inventory load threw unexpectedly (fail closed, unverifiable): ${e instanceof Error ? e.message : String(e)}`,
    );
    suppressionLoad = {
      status: "unverifiable",
      reason: `inventory verification failed unexpectedly (${e instanceof Error ? e.message.slice(0, 200) : String(e)}) — inventory status is undeterminable; fail closed (§7.2, D6-OD-10)`,
      reasonCode: "verification-unavailable",
      approvedVersions: [],
      currentVersion: null,
      members: new Set(),
      stale: null,
      historyComplete: null,
      historyFailure: null,
      configSummary: null,
      checkedAtUnixMs: Date.now(),
    };
  }
  if (suppressionLoad.status === "approved") {
    // A verified approved load IS the durable evidence — the cache records
    // it with source "verified-history".
    lastKnownGoodSuppressionInventory =
      suppressionLoad.members.size > 0
        ? {
            members: suppressionLoad.members,
            checkedAtUnixMs: suppressionLoad.checkedAtUnixMs,
            source: "verified-history",
          }
        : lastKnownGoodSuppressionInventory;
  }
  const suppressionDecision = evaluateSuppression(
    wallet !== null ? canonicalWalletKey(wallet) : null,
    suppressionLoad,
    lastKnownGoodSuppressionInventory,
  );
  if (suppressionDecision.suppressed || suppressionDecision.ambiguousWithhold) {
    console.warn(
      `[gy/claims] Salvor suppression applied (${suppressionDecision.reasonCode}, basis ${suppressionDecision.basis ?? "ambiguous-withhold"}) — preparedClaim stripped for the queried wallet (Console-side control, not on-chain enforcement).`,
    );
  }

  // 1. Distribution artifact (four-state envelope + server-side artifact).
  const claimsEnv = {
    GY_CLAIMS_PATH: process.env.GY_CLAIMS_PATH ?? null,
    GY_CLAIMS_URL: process.env.GY_CLAIMS_URL ?? null,
    // D6-1 (D6-F01): without this the stable-pointer production source was
    // unreachable through the route — the resolver supports it, but the
    // HTTP composition never forwarded it.
    GY_CLAIMS_GITHUB_REPO: process.env.GY_CLAIMS_GITHUB_REPO ?? null,
    // Loopback-only test/local-fork overrides (fail-closed to canonical
    // github.com / api.github.com for any non-loopback host or scheme).
    GY_CLAIMS_GITHUB_API_BASE: resolveLoopbackHttpBase(process.env.GY_CLAIMS_GITHUB_API_BASE),
    GY_CLAIMS_GITHUB_ASSETS_BASE: resolveLoopbackHttpBase(process.env.GY_CLAIMS_GITHUB_ASSETS_BASE),
    GY_CLAIMS_MAX_AGE_MS: process.env.GY_CLAIMS_MAX_AGE_MS ?? null,
  };
  const claimsKey = envKey(claimsEnv);
  let pendingClaims = inFlightClaimsSource.get(claimsKey);
  if (!pendingClaims) {
    pendingClaims = resolveClaimsSource(claimsEnv, {
      nowMs: Date.now(),
      readFile: async (p) => new Uint8Array(await readFile(p)),
      statSize: async (p) => {
        const s = await stat(p);
        return s.size;
      },
      fetchImpl: fetch,
    }).finally(() => {
      inFlightClaimsSource.delete(claimsKey);
    });
    inFlightClaimsSource.set(claimsKey, pendingClaims);
  }
  const resolution = await pendingClaims;

  // 2. On-chain settlement facts — only meaningful when the artifact named a
  //    pool; otherwise the payload carries the envelope's honest reason and
  //    no on-chain half (we do not know WHICH settlement to read).
  //    SECURITY (review 2026-10-31, F2b): the on-chain read and the wallet
  //    state machine are wrapped — ANY failure they throw degrades to the
  //    honest envelope (no onchain half; wallet → snapshot-unavailable),
  //    never to an HTTP 500. The four-state contract survives every single
  //    component failure.
  let onchain: Awaited<ReturnType<typeof readClaimsOnchain>>["onchain"] | null = null;
  let walletView: WalletClaimView | null = null;
  const artifact = resolution.artifact;

  if (artifact !== null) {
    // Registry facts for the state machine, defaulting to "the read failed"
    // (registryError set → the machine answers snapshot-unavailable).
    let registryFacts: RegistryFacts | null = null;
    let registryAbsent = false;
    let registryError: string | null = null;
    let claimRecord: WalletClaimRecord | null = null;
    let claimRecordError = false;
    try {
      const read = await readClaimsOnchain(
        artifact.poolAddress,
        wallet,
        process.env.GY_CLAIMS_RPC_HOST?.trim() || resolveClusterRpcHost(),
      );
      onchain = read.onchain;
      registryFacts = read.registryFacts;
      registryAbsent = read.registryAbsent;
      registryError = read.registryError;
      claimRecord = read.claimRecord;
      claimRecordError = read.claimRecordError;
    } catch (e) {
      const msg = scrubRpcError(e);
      console.error(`[gy/claims] on-chain settlement read failed (fail-closed): ${msg}`);
      registryError = msg;
    }

    if (wallet !== null) {
      // 3. Wallet claim view — the fail-closed state machine. A failed
      //    claim-record read blocks the claimable path (fail-closed).
      const input: WalletClaimInput = {
        wallet,
        artifact,
        registry: registryFacts,
        registryAbsent,
        registryError,
        claimRecord,
        claimRecordError,
        vaultProgramId: resolveClusterProgramIds().graveVault,
      };
      try {
        // D4 (review): actionable claims require the immutable
        // stable-pointer source; path/url sources are informational-only.
        // D6-1 (§14.5): the stable-pointer source is itself actionable only
        // while the server-side gate is "on" (default off, fail-closed).
        walletView = enforceActionableClaimsSourcePolicy(
          walletClaimView(input),
          resolution.payload.source.kind,
          actionabilityGate,
        );
      } catch (e) {
        // Unreachable after the F1/F2 gates — kept as defense-in-depth: an
        // exception here degrades to snapshot-unavailable, never a 500.
        const msg = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
        console.error(`[gy/claims] wallet claim view failed (fail-closed): ${msg.slice(0, 180)}`);
        walletView = walletClaimView({
          wallet,
          artifact: null,
          registry: null,
          registryAbsent: false,
          registryError: null,
          claimRecord: null,
          claimRecordError: false,
          vaultProgramId: resolveClusterProgramIds().graveVault,
        });
      }
    }
  } else if (wallet !== null) {
    // No usable artifact → eligibility unknown; the state machine says so
    // honestly (snapshot-unavailable), with no registry to read.
    walletView = walletClaimView({
      wallet,
      artifact: null,
      registry: null,
      registryAbsent: false,
      registryError: null,
      claimRecord: null,
      claimRecordError: false,
      vaultProgramId: resolveClusterProgramIds().graveVault,
    });
  }

  // A corrupt artifact means real bytes failed the contract — loud in server
  // logs, not just in the UI banner.
  if (resolution.payload.artifactState === "corrupt") {
    console.error(`[gy/claims] corrupt artifact (${resolution.payload.reasonCode}): ${resolution.payload.reason}`);
  }

  // D6-5 (§14.1 item 2): suppression composes with the source-kind strip —
  // applied AFTER the gate policy, effective regardless of the gate state.
  // When the gate ALSO stripped this view, both honest notes ride. A
  // detected claim is never hidden: only `preparedClaim`/`amountNote` change.
  let suppressionActuallyApplied = false;
  if (walletView !== null) {
    const carriedPreparedClaim = walletView.preparedClaim !== null;
    const gateStripped =
      walletView.preparedClaim === null && walletView.amountNote === CLAIMS_ACTIONABILITY_GATE_NOTE;
    walletView = applySalvorSuppressionToView(
      walletView,
      suppressionDecision,
      gateStripped ? CLAIMS_ACTIONABILITY_GATE_NOTE : null,
    );
    suppressionActuallyApplied =
      suppressionDecision.suppressed ||
      (suppressionDecision.ambiguousWithhold && carriedPreparedClaim && walletView.preparedClaim === null);
  }

  // D6-5: the machine-readable suppression state — what was verified, from
  // where, whether the queried wallet was suppressed, and on what basis
  // (§8.5 machine reasons; §14.1 item 4 "reason surfaced"; §7.2 approval
  // evidence disclosed, never implied).
  const salvorSuppression: SalvorSuppressionPayload = {
    status: suppressionLoad.status,
    reason: suppressionLoad.reason,
    reasonCode: suppressionLoad.reasonCode,
    currentVersion: suppressionLoad.currentVersion,
    approvedVersionCount: suppressionLoad.approvedVersions.length,
    membershipWalletCount: suppressionLoad.members.size,
    historyComplete: suppressionLoad.historyComplete,
    historyFailure: suppressionLoad.historyFailure,
    stale: suppressionLoad.stale,
    configSummary: suppressionLoad.configSummary,
    // Identity of the newest verified approved version — the "known-good"
    // inventory the fail-closed scope derives from (null when nothing is
    // verifiable).
    lastKnownGoodInventoryId: suppressionLoad.approvedVersions[0]?.inventoryId ?? null,
    lastKnownGoodCheckedAtUnixMs: lastKnownGoodSuppressionInventory?.checkedAtUnixMs ?? null,
    lastKnownGoodSource: lastKnownGoodSuppressionInventory?.source ?? null,
    checkedAtUnixMs: suppressionLoad.checkedAtUnixMs,
    suppressionApplied: suppressionActuallyApplied,
    suppressionReasonCode: suppressionDecision.reasonCode,
    suppressionBasis: suppressionDecision.basis,
  };

  const payload = { ...resolution.payload, onchain, wallet: walletView, salvorSuppression };
  return Response.json(payload, { headers: { "cache-control": "no-store" } });
}
