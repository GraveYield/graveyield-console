// Claims distribution-artifact source resolver (P4.4) — server-side logic.
//
// WHERE does a deployed console obtain the sealed snapshot/distribution
// artifact? The same two topologies as the indexer snapshot (P4.1), because
// the same deployment shapes exist:
//
//   1. GY_CLAIMS_PATH — self-hosted / Docker: the operator mounts the
//      snapshotter's output volume and points the env at the sealed
//      SnapshotArtifact JSON (grave-snapshotter-cli output).
//   2. GY_CLAIMS_URL  — serverless (e.g. Vercel): the salvage operator
//      publishes the sealed artifact to an HTTPS artifact store (GitHub
//      Release asset, R2/S3, any GET endpoint); the console pulls it.
//
// Exactly one source may be configured. Pull-only and fail-closed: the
// resolver never writes artifacts, never polls, and maps every failure onto
// the four explicit artifact states (valid | stale | missing | corrupt) —
// transport-level failures are "missing"; contract-level rejections (bad
// JSON, schema violations, integrity failures) are "corrupt". Neither can
// ever yield dataState "real".
//
// A sealed distribution has no self-stamped generation time (the writer is
// deterministic Rust with no wall clock): the console stamps the check time
// and imposes the freshness budget server-side (DEFAULT_CLAIMS_MAX_AGE_MS,
// env-overridable). The client re-evaluates against its own wall clock — the
// check can degrade (valid → stale) but never upgrade.
//
// The artifact is served ONLY through its privacy-stripped projection: the
// full per-holder entry set (other wallets' balances and proofs) stays behind
// the route. resolveClaimsSource hands the parsed artifact to the caller
// (the route) so the wallet state machine can run server-side.
//
// All I/O is injected (readFile / statSize / fetchImpl), keeping the module
// unit-testable without a filesystem or network — see
// __tests__/claimsTransport.test.ts.

import {
  claimsTransportDataState,
  type ClaimsReasonCode,
  type ClaimsSourceKind,
  type ClaimsTransportPayload,
} from "./claimsTransport";
import {
  parseDistributionFromTextExact,
  publicDistribution,
  verifyDistributionIntegrity,
  ClaimsError,
  type DistributionArtifact,
} from "./claimsContract";
import {
  resolveClaimsStablePointer,
  ClaimsResolverError,
  type ClaimsResolverEnv,
  type ClaimsResolverStage,
} from "./claimsStablePointerResolver";
import { claimsSha256Hex } from "./claimsStablePointer";

/** Default hard cap for artifact size: a 47-holder artifact is ~40 KB; 8 MiB is generous headroom. */
export const DEFAULT_MAX_CLAIMS_ARTIFACT_BYTES = 8 * 1024 * 1024;
/** Default timeout for the artifact-store GET. */
export const DEFAULT_CLAIMS_FETCH_TIMEOUT_MS = 10_000;
/**
 * Default freshness budget for the SEALED distribution. Unlike the indexer's
 * living snapshot, a sealed distribution is a historical record — its root is
 * bound to the on-chain PoolRegistry (the real anchor). The budget exists so
 * an abandoned artifact can never present as current: 7 days, env-overridable.
 */
export const DEFAULT_CLAIMS_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export interface ClaimsSourceEnv extends ClaimsResolverEnv {
  GY_CLAIMS_PATH?: string | null;
  GY_CLAIMS_URL?: string | null;
  /**
   * D4 stable-pointer topology: GitHub repo ("owner/repo") whose
   * refs/tags/claims-artifact-prod identifies the immutable published
   * artifact. Mutually exclusive with PATH/URL.
   */
  GY_CLAIMS_GITHUB_REPO?: string | null;
  /** Freshness budget override (ms, positive integer). Unset → the default. */
  GY_CLAIMS_MAX_AGE_MS?: string | null;
}

export interface ClaimsSourceDeps {
  nowMs: number;
  readFile: (path: string) => Promise<Uint8Array>;
  /** Best-effort size probe; null when the stat fails (read is still attempted). */
  statSize: (path: string) => Promise<number | null>;
  fetchImpl: typeof fetch;
  maxBytes?: number;
  maxAgeMs?: number;
  fetchTimeoutMs?: number;
}

/** What the resolver hands the route: the client-facing payload plus the
 * parsed artifact (server-side only) for the wallet state machine. */
export interface ClaimsResolution {
  payload: ClaimsTransportPayload;
  /** Non-null only when the artifact passed schema + SDK integrity. */
  artifact: DistributionArtifact | null;
  /**
   * D6-4 (§12.5/§12.7; review fix 3): the sha256 digest of the EXACT artifact
   * bytes when the source records one — the stable-pointer path's
   * `pointer.artifact.sha256`, or the digest over the fetched/read bytes for
   * the path/url sources. Absent/null when no digest was recorded (the
   * §12.7 per-artifact-digest notice then discloses that, never guesses an
   * identity). Server-side resolution data only — deliberately NOT part of
   * the route's response envelope (frozen contract, claimsD6Gate.test.ts A5).
   */
  artifactSha256?: string | null;
}

/** Redact a configured URL for every diagnostic surface (mirrors snapshotSource). */
export function redactClaimsUrlForDisplay(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl);
    u.username = "";
    u.password = "";
    u.search = "";
    u.hash = "";
    return u.toString();
  } catch {
    return null;
  }
}

function errText(e: unknown): string {
  return e instanceof Error ? `${e.name}: ${e.message}` : String(e);
}

function scrubUrl(text: string, rawUrl: string): string {
  return text.split(rawUrl).join("<url>");
}

/** Parse the freshness-budget env; invalid values are rejected, not guessed. */
export function parseClaimsMaxAgeMs(raw: string | null | undefined): number | null {
  if (raw === undefined || raw === null || raw.trim() === "") return null;
  const v = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(v) || v <= 0 || String(v) !== raw.trim()) return null;
  return v;
}

export async function resolveClaimsSource(
  env: ClaimsSourceEnv,
  deps: ClaimsSourceDeps,
): Promise<ClaimsResolution> {
  const nowMs = deps.nowMs;
  const maxBytes = deps.maxBytes ?? DEFAULT_MAX_CLAIMS_ARTIFACT_BYTES;
  const maxAgeMs = deps.maxAgeMs ?? parseClaimsMaxAgeMs(env.GY_CLAIMS_MAX_AGE_MS) ?? DEFAULT_CLAIMS_MAX_AGE_MS;
  const checkedAtUnixMs = nowMs;

  const unavailable = (
    artifactState: "missing" | "corrupt",
    reasonCode: ClaimsReasonCode,
    reason: string,
    source: { kind: ClaimsSourceKind; uri: string | null },
  ): ClaimsResolution => ({
    payload: {
      artifactState,
      dataState: claimsTransportDataState(artifactState),
      reason,
      reasonCode,
      source,
      checkedAtUnixMs,
      ageMs: null,
      maxAgeMs,
      distribution: null,
      onchain: null,
      wallet: null,
    },
    artifact: null,
    artifactSha256: null,
  });

  const path = env.GY_CLAIMS_PATH?.trim() ? env.GY_CLAIMS_PATH.trim() : null;
  const url = env.GY_CLAIMS_URL?.trim() ? env.GY_CLAIMS_URL.trim() : null;

  const pointerRepo = env.GY_CLAIMS_GITHUB_REPO?.trim() || null;
  if ([path, url, pointerRepo].filter((x) => x !== null).length > 1) {
    return unavailable(
      "missing",
      "SOURCE_CONFLICT",
      "Multiple claims sources configured (GY_CLAIMS_PATH / GY_CLAIMS_URL / GY_CLAIMS_GITHUB_REPO) — set exactly one.",
      { kind: "none", uri: null },
    );
  }
  if (pointerRepo) {
    // D4 stable-pointer topology: resolve the chain, then the SAME contract
    // gate over the exact verified bytes. No caching, no latest-URL.
    const stage = (e: ClaimsResolverError): ClaimsResolverStage => e.stage;
    let resolved: Awaited<ReturnType<typeof resolveClaimsStablePointer>>;
    try {
      resolved = await resolveClaimsStablePointer(env, { fetchImpl: deps.fetchImpl, maxBytes: maxBytes, fetchTimeoutMs: deps.fetchTimeoutMs });
    } catch (e) {
      if (e instanceof ClaimsResolverError) {
        return unavailable(
          e.artifactState,
          "FETCH_FAILED",
          `Claims stable-pointer resolution failed at stage "${stage(e)}": ${e.message}`,
          { kind: "stable-pointer", uri: `${env.GY_CLAIMS_GITHUB_REPO?.trim()}@claims-artifact-prod` },
        );
      }
      return unavailable("missing", "FETCH_FAILED", `Claims stable-pointer resolution failed: ${errText(e)}`, { kind: "stable-pointer", uri: null });
    }
    return claimsBytesToPayload(resolved.artifactBytes, { nowMs, checkedAtUnixMs, source: { kind: "stable-pointer", uri: `${pointerRepo}@${resolved.pointer.versionedTag}` }, maxAgeMs, artifactSha256: resolved.artifactSha256 });
  }
  if (!path && !url) {
    return unavailable(
      "missing",
      "NO_SOURCE_CONFIGURED",
      "No distribution source configured — set GY_CLAIMS_URL (HTTPS artifact store; recommended for serverless deploys) or GY_CLAIMS_PATH (snapshotter output volume; self-hosted). Claim eligibility cannot be established without the sealed distribution.",
      { kind: "none", uri: null },
    );
  }

  // ── Transport ────────────────────────────────────────────────────────
  let bytes: Uint8Array;
  let source: { kind: ClaimsSourceKind; uri: string | null };

  if (path) {
    source = { kind: "path", uri: path };
    const size = await deps.statSize(path).catch(() => null);
    if (size !== null && size > maxBytes) {
      return unavailable("corrupt", "OVERSIZE", `Distribution artifact on disk is ${size} bytes — over the ${maxBytes}-byte transport cap.`, source);
    }
    try {
      bytes = await deps.readFile(path);
    } catch (e) {
      return unavailable("missing", "READ_FAILED", `Distribution artifact could not be read (${errText(e)}).`, source);
    }
    if (bytes.byteLength > maxBytes) {
      return unavailable("corrupt", "OVERSIZE", `Distribution artifact read ${bytes.byteLength} bytes — over the ${maxBytes}-byte transport cap.`, source);
    }
  } else {
    const rawUrl = url as string;
    const displayUrl = redactClaimsUrlForDisplay(rawUrl);
    source = { kind: "url", uri: displayUrl };
    let res: Response;
    try {
      res = await deps.fetchImpl(rawUrl, {
        redirect: "follow",
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(deps.fetchTimeoutMs ?? DEFAULT_CLAIMS_FETCH_TIMEOUT_MS),
      });
    } catch (e) {
      return unavailable("missing", "FETCH_FAILED", `Distribution store request failed (${scrubUrl(errText(e), rawUrl)}).`, source);
    }
    if (!res.ok) {
      return unavailable("missing", "FETCH_HTTP_STATUS", `Distribution store answered HTTP ${res.status} — the artifact is not retrievable at the configured URL.`, source);
    }
    const contentLength = res.headers.get("content-length");
    const declared = contentLength === null ? null : Number(contentLength);
    if (declared !== null && Number.isFinite(declared) && declared > maxBytes) {
      return unavailable("corrupt", "OVERSIZE", `Distribution store declares ${declared} bytes — over the ${maxBytes}-byte transport cap.`, source);
    }
    try {
      const reader = res.body?.getReader();
      if (!reader) throw new Error("response body is empty");
      const chunks: Uint8Array[] = [];
      let total = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          total += value.byteLength;
          if (total > maxBytes) {
            void reader.cancel();
            return unavailable("corrupt", "OVERSIZE", `Distribution stream exceeded the ${maxBytes}-byte transport cap.`, source);
          }
          chunks.push(value);
        }
      }
      const merged = new Uint8Array(total);
      let off = 0;
      for (const c of chunks) {
        merged.set(c, off);
        off += c.byteLength;
      }
      bytes = merged;
    } catch (e) {
      return unavailable("missing", "FETCH_FAILED", `Distribution body could not be read (${scrubUrl(errText(e), rawUrl)}).`, source);
    }
  }

  // ── Contract gate: schema → integrity (canonical SDK) → projection ───
  // D6-4 (§12.5/§12.7; review fix 3): the digest of the EXACT bytes is
  // recorded with the payload — the §12.7 per-artifact-digest notice and the
  // observation rows' artifact_sha256 identity are derived from it.
  return claimsBytesToPayload(bytes, { nowMs, checkedAtUnixMs, source, maxAgeMs, artifactSha256: claimsSha256Hex(bytes) });
}

/** Decode, JSON-parse, fail-closed-validate + integrity-verify raw artifact bytes. */
export function claimsBytesToPayload(
  bytes: Uint8Array,
  ctx: {
    nowMs: number;
    checkedAtUnixMs: number;
    source: { kind: ClaimsSourceKind; uri: string | null };
    maxAgeMs: number;
    /** D6-4: sha256 of the exact bytes when the source records one (null otherwise). */
    artifactSha256?: string | null;
  },
): ClaimsResolution {
  const unavailable = (
    reasonCode: ClaimsReasonCode,
    reason: string,
  ): ClaimsResolution => ({
    payload: {
      artifactState: "corrupt",
      dataState: claimsTransportDataState("corrupt"),
      reason,
      reasonCode,
      source: ctx.source,
      checkedAtUnixMs: ctx.checkedAtUnixMs,
      ageMs: null,
      maxAgeMs: ctx.maxAgeMs,
      distribution: null,
      onchain: null,
      wallet: null,
    },
    artifact: null,
    artifactSha256: ctx.artifactSha256 ?? null,
  });

  // D4: exact-integer parse + schema + provenance gate (PARSE_FAILED), then
  // the canonical SDK integrity gate (INTEGRITY_FAILED) — distinct codes.
  let artifact: DistributionArtifact;
  try {
    const rawText = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    artifact = parseDistributionFromTextExact(rawText);
  } catch (e) {
    const msg = e instanceof ClaimsError ? e.message : `${e instanceof Error ? e.message : String(e)}`;
    return unavailable("PARSE_FAILED", `Distribution artifact rejected by the fail-closed contract: ${msg}`);
  }
  try {
    verifyDistributionIntegrity(artifact);
  } catch (e) {
    const msg = e instanceof ClaimsError ? e.message : `${e instanceof Error ? e.message : String(e)}`;
    return unavailable("INTEGRITY_FAILED", msg);
  }

  return {
    payload: {
      artifactState: "valid",
      dataState: claimsTransportDataState("valid"),
      reason: null,
      reasonCode: null,
      source: ctx.source,
      checkedAtUnixMs: ctx.checkedAtUnixMs,
      // Sealed record: verified at check time; the wall clock degrades it.
      ageMs: 0,
      maxAgeMs: ctx.maxAgeMs,
      // The artifact is served ONLY through its privacy-stripped projection —
      // the full entry set stays behind the route.
      distribution: publicDistribution(artifact),
      onchain: null,
      wallet: null,
    },
    artifact,
    // D6-4 (review fix 3): the digest of the exact bytes rides on the
    // RESOLUTION (server-side only — the route envelope is untouched) so the
    // §12.5 d5-gated notice can dedup per artifact digest.
    artifactSha256: ctx.artifactSha256 ?? null,
  };
}


/**
 * D6-1 (GY-D6-SPEC-002 v1.15 §14.5) — the server-side ACTIONABILITY RELEASE
 * GATE for the stable-pointer source: `GY_CLAIMS_ACTIONABILITY_GATE`.
 *
 * The F01 route fix forwards GY_CLAIMS_GITHUB_REPO, which makes the
 * stable-pointer topology reachable through the HTTP route — and that
 * topology is the only one permitted to attach a prepared claim instruction.
 * Until server-side Salvor suppression exists (D6-5), the only fail-closed
 * ordering is to keep that source NON-actionable for everyone. Allowed
 * values are exactly "off" and "on"; the default is "off"; every other
 * value — unset, empty, padded, re-cased, misspelled — fails closed to
 * "off". The gate conditions the SOURCE KIND, never the wallet: while it is
 * off, every wallet served through the stable-pointer source (ordinary LP
 * holders included) receives `preparedClaim = null`; users of the direct
 * GY_CLAIMS_PATH / GY_CLAIMS_URL sources keep their existing rules. Turning
 * it on is an owner-authorized ops change (D6-OD-13) only after D6-5 is
 * deployed and accepted — never something code or config in this PR does.
 */
export type ClaimsActionabilityGate = "off" | "on";

/**
 * The exact §14.5 gate note. It rides on every stable-pointer wallet view the
 * gate strips — do not reword it: the release notes and the D6-A-6.1
 * regression test quote it verbatim.
 */
export const CLAIMS_ACTIONABILITY_GATE_NOTE =
  "stable-pointer actionability is gated off pending Salvor suppression deployment";

/**
 * Parse the RAW env value. Only the exact literal "on" opens the gate; there
 * is deliberately no truthiness, case-folding, or alias ("true", "1", "yes")
 * that could be mistaken for it.
 */
export function parseClaimsActionabilityGate(raw: string | null | undefined): ClaimsActionabilityGate {
  return raw === "on" ? "on" : "off";
}

/**
 * True when the env carries a gate value that is neither "on" nor "off" — a
 * misconfiguration that `parseClaimsActionabilityGate` fails closed to "off".
 * Unset or blank is the documented default, not a misconfiguration. The
 * route logs it, so a typo can never pass for a deliberate gate-off.
 */
export function isClaimsActionabilityGateInvalid(raw: string | null | undefined): boolean {
  if (raw === undefined || raw === null) return false;
  return raw.trim() !== "" && raw !== "on" && raw !== "off";
}

/**
 * D4 (review): PRODUCTION SOURCE ENFORCEMENT. An actionable claim
 * instruction (prepared `claim_lp_proceeds`) may be produced ONLY when
 * the artifact arrived through the immutable stable-pointer topology —
 * the only source whose bytes were digest-verified against the published
 * pointer. Direct GY_CLAIMS_PATH / GY_CLAIMS_URL sources remain usable
 * for non-production or informational display, but their wallet views
 * are stripped of `preparedClaim` (explicit non-actionable, with an
 * honest note): they can never bypass stable-pointer verification.
 *
 * D6-1 (§14.5): the stable-pointer source is additionally conditioned on
 * the actionability gate. Gate "off" (the default) treats it as
 * non-actionable exactly like the direct sources — the artifact still
 * resolves, verifies and displays; only `preparedClaim` is stripped, with
 * the gate note. Gate "on" keeps the pre-existing stable-pointer rules and
 * is NECESSARY, never sufficient: §14.5's wallet-level conditions
 * (verifiably approved inventory loaded, artifact identity + D5-gate
 * checks, wallet not inventory-controlled) belong to the D6-2…D6-5 stages,
 * and D6-5 composes inventory suppression with this strip (both apply) —
 * so "on" is never an authorization bypass around that suppression.
 *
 * The gate argument is deliberately the RAW env string, re-parsed here on
 * every call: a caller cannot open the gate by passing a truthy value, and
 * omitting the argument is the default-off state.
 */
export function enforceActionableClaimsSourcePolicy(
  walletView: import("./claimsContract").WalletClaimView,
  sourceKind: import("./claimsTransport").ClaimsSourceKind,
  actionabilityGate: string | null | undefined = null,
): import("./claimsContract").WalletClaimView {
  const gateOpen =
    sourceKind === "stable-pointer" && parseClaimsActionabilityGate(actionabilityGate) === "on";
  if (gateOpen) return walletView;
  if (walletView.preparedClaim === null && walletView.state !== "claimable") return walletView;
  return {
    ...walletView,
    preparedClaim: null,
    amountNote:
      walletView.state === "claimable"
        ? sourceKind === "stable-pointer"
          ? CLAIMS_ACTIONABILITY_GATE_NOTE
          : "This environment's claims source is not the immutable stable pointer (GY_CLAIMS_GITHUB_REPO unset) — the view is informational-only and cannot prepare a claim transaction. Production actionable claims require the verified claims-artifact publication."
        : walletView.amountNote,
  };
}
