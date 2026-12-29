// SPDX-License-Identifier: Apache-2.0
//
// Owner-commit verification loader — D6-5 Console PORT of the authoritative
// D6-0 implementation (`salvor-bots/monitor/src/d6/ownerCommit.ts`; spec
// §7.2, §7.4, §7.5, §18.1 D6-0).
//
// PLACEMENT NOTE (documented adaptation, not a weaker parallel path): the two
// repositories share no package boundary, so this module ports the D6-0
// verification loader VERBATIM in semantics — same failure taxonomy, same
// §7.2 procedure and step order, same fail-closed pagination, same two
// authorization paths (verified owner commit / exact-commit-bound owner
// review), same decision-record resolution, same digest pin, same freshness
// budget (D6-OD-3). The D6-0 loader remains the approval authority for the
// monitor; this port gives the Console claims route the SAME mechanism so a
// matching digest is NEVER treated as approval (§7.2: a digest proves byte
// identity, never who authorized those bytes). D6-5 additions (clearly
// marked): the approved-version HISTORY verification used to preserve §8.6
// Cases A/B membership across rotations.
//
// Owner-commit verification loader (spec §7.2, §7.4, §7.5, §18.1 D6-0).
//
// A digest proves the identity of bytes; it does NOT prove who authorized
// those bytes. Approval is evidenced by a cryptographically verifiable
// commit authored/approved by an allowlisted OWNER account (D6-OD-14),
// plus a resolvable `approval_reference`, plus the digest pin — never by
// document fields alone, never by mere existence in the repository, and
// never by prior PR authorship or commit history of engineering accounts.
//
// ANY failing step ⇒ approval not verifiable ⇒ fail closed (§7.2/§7.4).
// A rejected verification NEVER exposes wallet addresses, never reports
// complete coverage, and must never be interpreted as an empty-but-valid
// approved inventory (§7.5).
//
// D6-0 state: the inventory FILE itself is left absent pending the
// owner's verified commit; the loader fails closed on `inventory-absent`
// until the owner supplies the inventory, the allowlist (D6-OD-14), the
// digest pin, and the GitHub repo coordinates.

import { PublicKey } from "@solana/web3.js";

import { parseInventoryDocument, type D6InventoryParseResult } from "./inventory";

// ─── Failure taxonomy (maps to §17.1 acceptance cases D6-A-1.1–1.13) ─────

export type InventoryRejectionCode =
  | "inventory-absent" // no inventory file yet — the D6-0 handover state
  | "inventory-invalid" // whole-document schema rejection (see detail)
  | "allowlist-absent" // D6-OD-14 allowlist missing/empty ⇒ fail closed
  | "commit-not-found" // no commit introducing the current blob on main
  | "touches-outside-config-d6" // commit touches files outside config/d6/
  | "commit-unsigned" // verification.verified != true
  | "approver-not-allowlisted" // author/committer/reviewer not in allowlist
  | "approval-reference-unresolved" // no existing owner decision record naming this version
  | "digest-mismatch" // recomputed digest != pinned digest
  | "identity-mismatch" // scope != configured environment (§7.4/§10.4)
  | "inventory-stale-halt" // stale approval AND policy = halt
  | "commit-timestamp-invalid" // commit/verification timestamp missing, unparseable, or in the future
  | "history-incomplete" // D6-5: a historical version's approval evidence failed verification — the history is NOT verified as a whole
  | "verification-unavailable"; // commit source itself failed (network/API)

export interface InventoryRejection {
  status: "rejected";
  reasonCode: InventoryRejectionCode;
  message: string;
  /** For `inventory-invalid`: the underlying whole-document schema rejection. */
  schemaRejection?: Extract<D6InventoryParseResult, { ok: false }>;
}

// ─── Commit / review / decision-record source abstraction ────────────────

/**
 * The verification-input subset the §7.2 procedure consumes. Mirrors the
 * D6-0 `D6Config` inventory fields; the Console supplies it from
 * `GY_D6_INVENTORY_*` environment variables (owner supply — engineering
 * never invents or defaults the allowlist, digest pin, or scope binding;
 * D6-OD-1/OD-3/OD-14).
 */
export interface D6InventoryVerificationConfig {
  /** D6-OD-14: owner GitHub accounts only; engineering excluded. */
  approverAllowlist: readonly string[];
  /** The owner's pinned digest (SHA-256 hex) of the approved canonical bytes. */
  inventoryDigest: string | null;
  /** The repo carrying the owner's verified inventory commits (D6-OD-1). */
  inventoryGithubRepo: string | null;
  /** The inventory path inside that repo (D6-OD-1 approved location). */
  inventoryPath: string;
  /** D6-OD-3: 30-day freshness budget default. */
  inventoryFreshnessDays: number;
  /** D6-OD-3: warn+flag default; halt configurable. */
  stalePolicy: "warn" | "halt";
  /** §7.3/§10.4 scope binding — the inventory must match THIS environment. */
  scope: {
    cluster: string;
    poolAddress: string;
    lpMint: string;
    gravevaultProgramId: string;
    /** §10.2 optional AMM cross-check pin; null when not pinned. */
    expectedAmmProgramId: string | null;
  };
}

export interface D6CommitVerification {
  /** GitHub commit verification: web-flow or GPG signing. */
  verified: boolean;
  reason: string | null;
}

export interface D6CommitInfo {
  sha: string;
  authorLogin: string | null;
  committerLogin: string | null;
  /** Commit (author) date, ISO 8601 — used for the freshness budget. */
  date: string;
  message: string;
  verification: D6CommitVerification;
  /** Files touched by the commit (`filename` + status). */
  files: ReadonlyArray<{ filename: string; status: string }>;
}

export interface D6ApprovingReview {
  /** Reviewer GitHub login (as returned by the API). */
  login: string;
  state: "APPROVED";
  /**
   * The commit SHA this review was actually submitted on (GitHub review
   * `commit_id`). NULL when the API did not bind the review to a commit —
   * such a review can never authorize a specific blob. The loader accepts
   * an owner review only when this EXACTLY matches the inventory-
   * introducing commit SHA; an approval made against an earlier commit
   * does not authorize later, different inventory content. Sources
   * return ONLY the reviewer's latest EFFECTIVE decision (an approval
   * superseded by that reviewer's later CHANGES_REQUESTED or DISMISSED
   * review is not an approval); this interface shape therefore cannot
   * carry a stale, overridden approval.
   */
  commitSha: string | null;
}

export interface D6DecisionRecordResolution {
  exists: boolean;
  /** The record's text, when it exists (used to check it names the version). */
  text: string | null;
}

/**
 * The pluggable source of the three external facts the verification
 * needs. The default implementation talks to the GitHub REST API (read-
 * only GETs, no RPC, no chain access); tests inject fakes. No method may
 * "trust" local git history: verification is against the remote `main`.
 */
export interface D6OwnerCommitSource {
  /** The newest commit on `main` that touches the inventory path. */
  getIntroducingCommit(inventoryPath: string): Promise<D6CommitInfo | null>;
  /**
   * Approving reviews associated with this exact commit SHA (PR-mediated
   * approval, §7.2 item 2). May return [] when the commit is not part of
   * a PR or the source cannot resolve reviews.
   */
  getApprovingReviews(commitSha: string): Promise<ReadonlyArray<D6ApprovingReview>>;
  /** Resolve an approval_reference to an owner decision record. */
  resolveDecisionRecord(reference: string): Promise<D6DecisionRecordResolution>;
  /**
   * D6-5 (§8.6 Cases A/B, §7.2 item 5): ALL commits on `main` touching the
   * inventory path, NEWEST FIRST — the durable, auditable version history
   * ("old versions remain in repository history"). Fail-closed
   * completeness: pagination fully followed (same discipline as every
   * other list endpoint); a truncated history is never returned.
   */
  listTouchingCommits(inventoryPath: string): Promise<ReadonlyArray<D6CommitInfo>>;
  /**
   * D6-5: the inventory blob bytes as of a specific commit (prior-version
   * membership recovery). Null when the path did not exist at that commit.
   */
  getBlobAt(inventoryPath: string, commitSha: string): Promise<string | null>;
}

export class VerificationUnavailableError extends Error {
  constructor(cause: unknown) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    super(`commit verification source unavailable (${detail})`);
    this.cause = cause;
  }
}

/**
 * Default source: GitHub REST API over `main` of the configured repo.
 * Read-only GETs only. Authentication token is OPTIONAL (public repos
 * verify unauthenticated; a token only raises rate limits and must never
 * be placed in .env.example).
 */
export function createGitHubOwnerCommitSource(options: {
  repo: string;
  apiBase?: string;
  token?: string | undefined;
  /** Paths searched for the approval_reference decision record. */
  decisionRecordPaths?: ReadonlyArray<string>;
  /**
   * Repo holding the owner decision record — MAY differ from the inventory
   * repo (D6-OD-1 places the inventory in `graveyield-console`, while the
   * canonical ODR lives in `salvor-bots/docs/specs/`). Defaults to the
   * inventory repo.
   */
  decisionRecordRepo?: string;
  /**
   * Page size for paginated list endpoints (GitHub allows 1..100; the
   * default is 100). Completeness checks use this value: a full page
   * with no `Link` rel="next" is an unresolvable completeness state.
   */
  perPage?: number;
  fetchImpl?: typeof fetch;
}): D6OwnerCommitSource {
  const api = (options.apiBase ?? "https://api.github.com").replace(/\/$/, "");
  const doFetch = options.fetchImpl ?? fetch;
  const perPage = options.perPage ?? 100;
  if (!Number.isInteger(perPage) || perPage < 1 || perPage > 100) {
    throw new Error(`perPage must be an integer in 1..100 (got ${perPage})`);
  }
  const recordPaths = options.decisionRecordPaths ?? ["docs/specs/D6_Owner_Decision_Record.md"];
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (options.token !== undefined && options.token !== "")
    headers.Authorization = `Bearer ${options.token}`;

  const apiOrigin = (() => {
    try {
      return new URL(api);
    } catch {
      throw new Error(`Invalid GitHub API base URL: ${api}`);
    }
  })();

  function assertAllowedGitHubUrl(raw: string, what: string): string {
    let parsed: URL;
    try {
      parsed = new URL(raw);
    } catch {
      throw new VerificationUnavailableError(new Error(`${what}: invalid URL`));
    }
    const isLoopbackHttp =
      apiOrigin.protocol === "http:" &&
      (apiOrigin.hostname === "127.0.0.1" || apiOrigin.hostname === "localhost" || apiOrigin.hostname === "[::1]");
    const protocolAllowed = parsed.protocol === "https:" || (isLoopbackHttp && parsed.protocol === "http:");
    if (!protocolAllowed || parsed.origin !== apiOrigin.origin) {
      throw new VerificationUnavailableError(
        new Error(`${what}: refusing cross-origin or non-HTTPS GitHub URL (${parsed.origin})`),
      );
    }
    return parsed.toString();
  }

  const MAX_OWNER_COMMIT_JSON_BYTES = 2 * 1024 * 1024;

  async function readJsonCapped<T>(res: Response, what: string): Promise<T> {
    if (res.body && typeof res.body.getReader === "function") {
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          total += value.byteLength;
          if (total > MAX_OWNER_COMMIT_JSON_BYTES) {
            await reader.cancel().catch(() => {});
            throw new VerificationUnavailableError(new Error(`${what}: response exceeds ${MAX_OWNER_COMMIT_JSON_BYTES} bytes`));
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
      try {
        return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(merged)) as T;
      } catch (err) {
        throw new VerificationUnavailableError(err);
      }
    }
    const text = await res.text();
    if (Buffer.byteLength(text, "utf8") > MAX_OWNER_COMMIT_JSON_BYTES) {
      throw new VerificationUnavailableError(new Error(`${what}: response exceeds ${MAX_OWNER_COMMIT_JSON_BYTES} bytes`));
    }
    try {
      return JSON.parse(text) as T;
    } catch (err) {
      throw new VerificationUnavailableError(err);
    }
  }

  async function getJsonWithRes<T>(
    urlOrPath: string,
  ): Promise<{ data: T; linkHeader: string | null }> {
    // Accepts either a path (joined onto the API base) or an absolute URL
    // (used when following GitHub pagination `Link` headers, which point
    // back at the API host).
    const rawUrl = /^https?:\/\//.test(urlOrPath) ? urlOrPath : `${api}${urlOrPath}`;
    const url = assertAllowedGitHubUrl(rawUrl, "ownerCommit");
    let res: Response;
    try {
      res = await doFetch(url, { headers, signal: AbortSignal.timeout(10_000) });
    } catch (err) {
      throw new VerificationUnavailableError(err);
    }
    if (!res.ok) {
      // D6-5 (review round 2, defect 3): the HTTP status is carried on the
      // error so callers can distinguish a GENUINE missing resource (404 —
      // e.g. the inventory blob the owner has not committed yet) from an
      // unavailable or failed source request (any other status). Without
      // this, a missing blob would be misclassified as a source failure.
      const err = new VerificationUnavailableError(new Error(`GET ${urlOrPath} -> HTTP ${res.status}`));
      (err as VerificationUnavailableError & { status?: number }).status = res.status;
      throw err;
    }
    const linkHeader = res.headers.get("link");
    const data = await readJsonCapped<T>(res, `GET ${urlOrPath}`);
    return { data, linkHeader };
  }

  async function getJson<T>(path: string): Promise<T> {
    const { data } = await getJsonWithRes<T>(path);
    return data;
  }

  /**
   * Extract the `rel="next"` target from a GitHub `Link` header. FAIL
   * CLOSED on a MALFORMED header: one that is present but cannot be
   * parsed reliably (no entry in the strict `<url>; rel="type"` form,
   * content outside that form besides the commas/whitespace joining
   * entries, an unquoted rel value, an empty target, or MORE THAN ONE
   * `rel="next"` entry) throws `VerificationUnavailableError` — it must
   * never be silently read as "no next page" or follow an ambiguous
   * continuation, which would let a page below the per-page cap be
   * mistaken for a genuinely final page or skip a continuation page and
   * leave the retrieved history truncated. A structurally VALID header
   * that carries exactly zero `rel="next"` entries is not malformed and
   * yields null (final page); exactly one yields its target.
   */
  function nextPageUrl(linkHeader: string | null, what: string): string | null {
    if (linkHeader === null) return null;
    const entryRe = /<([^>]+)>;\s*rel="([a-z0-9-]+)"/g;
    const entryStripRe = /<[^>]+>;\s*rel="[a-z0-9-]+"/g;
    let matched = false;
    let nextCount = 0;
    let next: string | null = null;
    let m: RegExpExecArray | null;
    while ((m = entryRe.exec(linkHeader)) !== null) {
      matched = true;
      if (m[2] === "next") {
        nextCount++;
        next = m[1] as string;
      }
    }
    const residual = linkHeader.replace(entryStripRe, "").replace(/[\s,]/g, "");
    if (!matched || residual !== "" || nextCount > 1) {
      throw new VerificationUnavailableError(
        new Error(
          nextCount > 1
            ? `${what}: Link header carries ${nextCount} rel="next" entries — the pagination continuation is ambiguous, result completeness cannot be established; fail closed`
            : `${what}: malformed Link header ("${linkHeader}") — pagination continuation cannot be established; fail closed`,
        ),
      );
    }
    return next === null ? null : assertAllowedGitHubUrl(next, `${what}: Link rel="next"`);
  }

  /**
   * GET a paginated list endpoint and follow EVERY `Link` rel="next"
   * page, returning the complete concatenated array. FAIL CLOSED ON
   * COMPLETENESS: a page at the per-page cap with no next link (header
   * missing/stripped), a MALFORMED Link header (present but not reliably
   * parseable — never silently treated as a final page, even below the
   * cap), a non-array payload, or pagination exceeding 50 pages all
   * throw `VerificationUnavailableError` — a truncated list is never
   * returned to the verification procedure.
   */
  async function getJsonAllPages(urlOrPath: string): Promise<Array<Record<string, unknown>>> {
    let url = urlOrPath;
    const out: Array<Record<string, unknown>> = [];
    let pages = 0;
    for (;;) {
      pages++;
      if (pages > 50) {
        throw new VerificationUnavailableError(
          new Error(
            `GET ${urlOrPath}: pagination exceeded 50 pages — result completeness cannot be established; fail closed`,
          ),
        );
      }
      const { data, linkHeader } = await getJsonWithRes<unknown>(url);
      if (!Array.isArray(data)) {
        throw new VerificationUnavailableError(
          new Error(
            `GET ${urlOrPath}: expected a JSON array payload — result completeness cannot be established; fail closed`,
          ),
        );
      }
      const pageItems = data as Array<Record<string, unknown>>;
      out.push(...pageItems);
      const next = nextPageUrl(linkHeader, `GET ${urlOrPath}`);
      if (next !== null) {
        url = next;
        continue;
      }
      if (pageItems.length >= perPage) {
        throw new VerificationUnavailableError(
          new Error(
            `GET ${urlOrPath}: a full ${perPage}-item page arrived with no pagination link — result completeness cannot be established; fail closed`,
          ),
        );
      }
      return out;
    }
  }

  /**
   * Commit-detail fetch shared by getIntroducingCommit and
   * listTouchingCommits: the list-commits endpoint does NOT include the
   * changed-file list; the detail endpoint is authoritative. Same
   * fail-closed pagination discipline as the D6-0 original (full 300-file
   * page without a next link ⇒ completeness unestablishable ⇒ throw).
   */
  async function getCommitDetail(sha: string): Promise<D6CommitInfo> {
    const detail = await getJsonWithRes<Record<string, unknown>>(`/repos/${options.repo}/commits/${sha}`);
    const commit = detail.data.commit as Record<string, unknown>;
    const author = detail.data.author as Record<string, unknown> | null;
    const committer = detail.data.committer as Record<string, unknown> | null;
    const verification = (commit.verification ?? {}) as Record<string, unknown>;
    const files: Array<{ filename: string; status: string }> = [];
    let page: Record<string, unknown> = detail.data;
    let link: string | null = detail.linkHeader;
    let pages = 0;
    for (;;) {
      pages++;
      if (pages > 50) {
        throw new VerificationUnavailableError(
          new Error(
            "commit detail pagination exceeded 50 pages — changed-file list completeness cannot be established; fail closed",
          ),
        );
      }
      const pageFiles = page.files;
      if (Array.isArray(pageFiles)) {
        for (const f of pageFiles as Array<{ filename: string; status: string }>) {
          files.push({ filename: f.filename, status: f.status });
        }
      }
      const atPageCap = Array.isArray(pageFiles) && pageFiles.length >= 300;
      const next = nextPageUrl(link, "commit detail");
      if (next !== null) {
        const nextPage = await getJsonWithRes<Record<string, unknown>>(next);
        page = nextPage.data;
        link = nextPage.linkHeader;
        continue;
      }
      if (atPageCap) {
        throw new VerificationUnavailableError(
          new Error(
            "commit detail returned a full 300-file page with no pagination link — changed-file list completeness cannot be established; fail closed",
          ),
        );
      }
      break;
    }
    return {
      sha,
      authorLogin: (author?.login as string | undefined) ?? null,
      committerLogin: (committer?.login as string | undefined) ?? null,
      date: (commit.author as Record<string, unknown>).date as string,
      message: commit.message as string,
      verification: {
        verified: verification.verified === true,
        reason: (verification.reason as string | undefined) ?? null,
      },
      files,
    };
  }

  return {
    async getIntroducingCommit(inventoryPath) {
      // The newest commit on main touching the inventory path introduces
      // the current blob (no reverts assumed; a revert is itself a
      // touching commit). per_page=1 + sort default = newest first.
      //
      // IMPORTANT: the list-commits response does NOT include the
      // changed-file list. The file list is fetched from the commit-
      // detail endpoint (`GET /repos/{repo}/commits/{sha}`), which is
      // the authoritative source for `files`. A missing/incomplete file
      // list yields `files: []` and the loader fails closed on an empty
      // list — never an assumed-complete list.
      const commits = await getJson<Array<Record<string, unknown>>>(
        `/repos/${options.repo}/commits?sha=main&path=${encodeURIComponent(inventoryPath)}&per_page=1`,
      );
      const summary = commits[0];
      if (summary === undefined) return null;
      return await getCommitDetail(summary.sha as string);
    },
    async listTouchingCommits(inventoryPath) {
      // D6-5 (§8.6 Cases A/B): every commit on main touching the inventory
      // path, newest first. Pagination is FULLY followed (getJsonAllPages —
      // fail-closed completeness); each commit's changed-file list comes
      // from the detail endpoint (the authoritative source).
      const summaries = await getJsonAllPages(
        `/repos/${options.repo}/commits?sha=main&path=${encodeURIComponent(inventoryPath)}&per_page=${perPage}`,
      );
      const out: D6CommitInfo[] = [];
      for (const summary of summaries) {
        out.push(await getCommitDetail(summary.sha as string));
      }
      return out;
    },
    async getBlobAt(inventoryPath, commitSha) {
      try {
        const res = await getJson<Record<string, unknown>>(
          `/repos/${options.repo}/contents/${inventoryPath}?ref=${commitSha}`,
        );
        const encoding = res.encoding as string | undefined;
        const content = res.content as string | undefined;
        if (content === undefined) return null;
        if (encoding !== "base64") {
          throw new VerificationUnavailableError(
            new Error(`inventory blob at ${commitSha.slice(0, 12)} arrived with unexpected encoding ${JSON.stringify(encoding)} — fail closed`),
          );
        }
        return Buffer.from(content, "base64").toString("utf8");
      } catch (err) {
        // D6-5 (review round 2, defect 3): the HTTP status travels on the
        // error — a 404 is a GENUINE missing blob (the path did not exist at
        // this ref; null, never an exception), while any other status is an
        // unavailable or failed source request (throw — the caller
        // classifies it as verification-unavailable). Order matters: the
        // status check must run before the type check.
        const status = (err as VerificationUnavailableError & { status?: number }).status;
        if (status === 404) {
          return null; // the path did not exist at this ref
        }
        if (err instanceof VerificationUnavailableError) throw err;
        throw new VerificationUnavailableError(err);
      }
    },
    async getApprovingReviews(commitSha) {
      // PRs associated with this exact commit, then their reviews. The
      // binding to the exact SHA is NOT the lookup: each review carries
      // its own `commit_id` (the commit it was submitted on), and that
      // is what the loader requires to equal the inventory-introducing
      // commit. An approval of an earlier commit is returned with that
      // earlier SHA and cannot authorize newer content.
      //
      // LATEST EFFECTIVE DECISION: GitHub review history is a sequence
      // per reviewer. An approval is superseded by that same reviewer's
      // later CHANGES_REQUESTED or DISMISSED review; COMMENTED does not
      // change the effective decision. For each reviewer, the latest
      // decision-bearing review (ordered by submitted_at, tie-broken by
      // id — never by assuming API ordering) must be APPROVED; a stale
      // approval followed by a change request is NOT an approval. Only
      // such effective approvals are returned here.
      //
      // PAGINATION: both the associated-PR lookup and each PR's review
      // list are paginated endpoints (default 30, max 100 per page).
      // EVERY page of both is followed via the Link header
      // (getJsonAllPages); otherwise an owner's later CHANGES_REQUESTED
      // on a subsequent page could be missed and a stale page-1 approval
      // would still authorize the commit. Completeness is fail-closed
      // (see getJsonAllPages).
      const DECISION_STATES = new Set(["APPROVED", "CHANGES_REQUESTED", "DISMISSED"]);
      const pulls = await getJsonAllPages(
        `/repos/${options.repo}/commits/${commitSha}/pulls?per_page=${perPage}`,
      );
      const out: Array<D6ApprovingReview> = [];
      for (const pr of pulls) {
        const reviews = await getJsonAllPages(
          `/repos/${options.repo}/pulls/${pr.number as number}/reviews?per_page=${perPage}`,
        );
        interface LatestReview {
          state: string;
          commitId: string | null;
          login: string;
          submittedAt: string;
          id: number;
        }
        const latest = new Map<string, LatestReview>();
        for (const r of reviews) {
          const state = r.state as string;
          if (!DECISION_STATES.has(state)) continue;
          const login = (r.user as Record<string, unknown> | null | undefined)?.login as
            string | undefined;
          if (login === undefined) continue;
          const key = login.toLowerCase();
          const submittedAt = (r.submitted_at as string | undefined) ?? "";
          const id = typeof r.id === "number" ? r.id : 0;
          const prev = latest.get(key);
          if (
            prev === undefined ||
            submittedAt > prev.submittedAt ||
            (submittedAt === prev.submittedAt && id > prev.id)
          ) {
            latest.set(key, {
              state,
              commitId: (r.commit_id as string | null | undefined) ?? null,
              login,
              submittedAt,
              id,
            });
          }
        }
        for (const v of latest.values()) {
          if (v.state === "APPROVED") {
            out.push({ login: v.login, state: "APPROVED", commitSha: v.commitId });
          }
        }
      }
      return out;
    },

    async resolveDecisionRecord(reference) {
      const recordRepo = options.decisionRecordRepo ?? options.repo;
      for (const p of recordPaths) {
        try {
          const res = await getJson<Record<string, unknown>>(
            `/repos/${recordRepo}/contents/${p}?ref=main`,
          );
          const text = Buffer.from(res.content as string, "base64").toString("utf8");
          if (text.includes(reference)) return { exists: true, text };
        } catch (err) {
          // D6-5 (review round 2, defects 1+3): a 404 means the record does
          // not exist at this candidate location (a verification FACT — try
          // the next candidate); any OTHER status or a transport failure is
          // an UNAVAILABLE evidence source and must fail closed, never be
          // mistaken for "no record".
          const status = (err as VerificationUnavailableError & { status?: number }).status;
          if (!(err instanceof VerificationUnavailableError)) throw err;
          if (status !== 404) throw err;
          // 404 for this path: try the next candidate record location.
        }
      }
      return { exists: false, text: null };
    },
  };
}

// ─── The verification procedure (§7.2 item 3, executed at every load) ────

export interface D6InventoryVersionRecord {
  /** SHA-256 of canonical bytes (§13.2 `inventory_id`). */
  inventoryId: string;
  version: number;
  /** The introducing commit on main. */
  commitSha: string;
  /** The allowlisted owner account that approved it. */
  approverLogin: string;
  /** commit.verification.verified result. */
  signatureVerified: boolean;
  approvalReference: string;
  completenessAttested: boolean;
  effectiveDate: string;
  walletCount: number;
  /** ISO timestamp of when this verification ran. */
  verifiedAt: string;
}

export interface InventoryApproved {
  status: "approved";
  /** §13.2-shaped record — persistence itself is D6-3 scope, not D6-0. */
  record: D6InventoryVersionRecord;
  /** Wallet addresses — present ONLY on the approved variant. */
  wallets: ReadonlyArray<{ wallet: string; label: string; role: string }>;
  /** §7.4: older than the freshness budget. */
  stale: boolean;
  /** §7.4: empty wallet list ⇒ valid, coverage 0, standing warning. */
  emptyWalletList: boolean;
  /** Whether observations may proceed under the configured stale policy. */
  usableForObservation: boolean;
}

export type InventoryVerification = InventoryApproved | InventoryRejection;

/** Local-system clock "now" (ISO) — injectable in tests via `nowIso`. */
function defaultNowIso(): string {
  return new Date().toISOString();
}

function loginMatches(login: string | null | undefined, allowlist: readonly string[]): boolean {
  if (login === null || login === undefined) return false;
  return allowlist.some((a) => a.toLowerCase() === login.toLowerCase());
}

/**
 * Run the full §7.2 verification procedure. Order is fail-closed: the
 * first failing step rejects with a specific reason code; nothing
 * partial is ever exposed. Pure with respect to the chain: no RPC calls,
 * no wallet reads — the wallet list is returned only after approval.
 */
export async function verifyInventoryApproval(input: {
  config: D6InventoryVerificationConfig;
  /** Reads the inventory document bytes from the configured location. */
  readInventoryFile: () => Promise<string | Buffer | null>;
  source: D6OwnerCommitSource;
  nowIso?: () => string;
}): Promise<InventoryVerification> {
  const { config, source } = input;
  const nowIso = input.nowIso ?? defaultNowIso;

  // 0. Defense in depth: the allowlist must exist and be non-empty
  // (D6-OD-14). Config load already fails closed on this; re-check so the
  // loader is safe even with a hand-built config object.
  if (config.approverAllowlist.length === 0) {
    return {
      status: "rejected",
      reasonCode: "allowlist-absent",
      message:
        "owner approver allowlist (D6-OD-14) is absent or empty — fail closed; the owner must supply the allowlist before inventory verification can run",
    };
  }
  if (config.inventoryDigest === null || config.inventoryGithubRepo === null) {
    return {
      status: "rejected",
      reasonCode: "allowlist-absent",
      message:
        "owner-supplied verification inputs are missing (pinned digest and/or GitHub repo coordinates) — fail closed; these cannot be invented by engineering",
    };
  }

  // 1. The inventory document itself. D6-0 handover state: absent.
  const raw = await input.readInventoryFile();
  if (raw === null) {
    return {
      status: "rejected",
      reasonCode: "inventory-absent",
      message:
        "no inventory document exists yet — D6-0 ships with NO inventory pending the owner's verified commit; this is not an empty approved inventory and must never be reported as coverage",
    };
  }

  // 2. Strict schema validation (whole-document; never partial-load).
  const parsed = parseInventoryDocument(raw);
  if (!parsed.ok) {
    return {
      status: "rejected",
      reasonCode: "inventory-invalid",
      message: `inventory rejected whole: ${parsed.code} — ${parsed.message}`,
      schemaRejection: parsed,
    };
  }
  const doc = parsed.doc;

  // 3. Scope binding vs configured environment (§7.4 row 5 / §10.4).
  const scopeMismatches: string[] = [];
  if (doc.scope.cluster !== config.scope.cluster) scopeMismatches.push("cluster");
  if (doc.scope.pool_address !== config.scope.poolAddress) scopeMismatches.push("pool_address");
  if (doc.scope.lp_mint !== config.scope.lpMint) scopeMismatches.push("lp_mint");
  if (doc.scope.gravevault_program_id !== config.scope.gravevaultProgramId)
    scopeMismatches.push("gravevault_program_id");
  if (
    doc.scope.expected_amm_program_id !== config.scope.expectedAmmProgramId &&
    config.scope.expectedAmmProgramId !== null
  ) {
    scopeMismatches.push("expected_amm_program_id");
  }
  if (scopeMismatches.length > 0) {
    return {
      status: "rejected",
      reasonCode: "identity-mismatch",
      message: `inventory scope differs from configured environment for: ${scopeMismatches.join(", ")} — refuse to run (§7.4, §10.4)`,
    };
  }

  // 4. The introducing commit on main (§7.2 item 3).
  let commit: D6CommitInfo | null;
  try {
    commit = await source.getIntroducingCommit(config.inventoryPath);
  } catch (err) {
    return {
      status: "rejected",
      reasonCode: "verification-unavailable",
      message: `could not fetch the introducing commit from the commit source: ${(err as Error).message}`,
    };
  }
  if (commit === null) {
    return {
      status: "rejected",
      reasonCode: "commit-not-found",
      message: `no commit on main introduces ${config.inventoryPath} — the current blob is unattributed; fail closed`,
    };
  }

  // 5. Commit touches only config/d6/ inventory files.
  const outside = commit.files.filter((f) => !f.filename.startsWith("config/d6/"));
  if (commit.files.length === 0 || outside.length > 0) {
    return {
      status: "rejected",
      reasonCode: "touches-outside-config-d6",
      message: `the introducing commit touches files outside config/d6/: ${outside.map((f) => f.filename).join(", ") || "(no file list available)"} — fail closed`,
    };
  }

  // 6. Authorization (§7.2 item 2, two mechanisms):
  //    path a — a cryptographically verified commit (web-flow/GPG,
  //    verification.verified == true) whose author or committer is on the
  //    allowlist; or
  //    path b — an allowlisted owner's approving review bound to this
  //    exact commit SHA on the PR that carries it.
  //    A signature alone proves identity, never authorization (§7.5);
  //    repository presence or prior PR authorship proves nothing.
  let approverLogin: string | null = null;
  const authorAllowlisted = loginMatches(commit.authorLogin, config.approverAllowlist);
  const committerAllowlisted = loginMatches(commit.committerLogin, config.approverAllowlist);
  if (!authorAllowlisted && !committerAllowlisted) {
    try {
      const reviews = await source.getApprovingReviews(commit.sha);
      // Exact-commit binding (§7.2 item 2): a review authorizes this blob
      // only if the review was submitted on THIS commit — its own
      // `commit_id` (review.commitSha) must equal the introducing SHA. A
      // review bound to an earlier commit does not approve later,
      // different inventory content; a review with no commit binding
      // (`null`) can never authorize a specific blob.
      const ownerReview = reviews.find(
        (r) =>
          loginMatches(r.login, config.approverAllowlist) &&
          r.commitSha !== null &&
          r.commitSha.toLowerCase() === commit.sha.toLowerCase(),
      );
      if (ownerReview !== undefined) {
        approverLogin = ownerReview.login;
      }
    } catch (err) {
      return {
        status: "rejected",
        reasonCode: "verification-unavailable",
        message: `could not fetch approving reviews: ${(err as Error).message}`,
      };
    }
    if (approverLogin === null) {
      return {
        status: "rejected",
        reasonCode: "approver-not-allowlisted",
        message: `commit ${commit.sha.slice(0, 12)} is not approved by an allowlisted owner account (author ${commit.authorLogin ?? "?"}, committer ${
          commit.committerLogin ?? "?"
        }; no allowlisted approving review) — repository presence and engineering authorship do not authorize inventory (§7.2, D6-OD-14)`,
      };
    }
  } else if (!commit.verification.verified) {
    return {
      status: "rejected",
      reasonCode: "commit-unsigned",
      message: `commit ${commit.sha.slice(0, 12)} carries an allowlisted owner as author/committer but is not cryptographically verified (verification.reason: ${
        commit.verification.reason ?? "unavailable"
      }) — the commit path requires verification.verified == true (§7.2 item 2, path a)`,
    };
  } else {
    approverLogin = authorAllowlisted
      ? (commit.authorLogin as string)
      : (commit.committerLogin as string);
  }

  // 7. approval_reference resolves to an existing owner decision record
  //    that names this inventory version (§7.2 items 2–3).
  let resolution: D6DecisionRecordResolution;
  try {
    resolution = await source.resolveDecisionRecord(doc.approval_reference);
  } catch (err) {
    return {
      status: "rejected",
      reasonCode: "verification-unavailable",
      message: `could not resolve approval_reference: ${(err as Error).message}`,
    };
  }
  const namesVersion =
    resolution.exists &&
    resolution.text !== null &&
    (resolution.text.includes(parsed.digest) ||
      new RegExp(`inventory version\\s+${doc.version}\\b`, "i").test(resolution.text) ||
      new RegExp(`salvor-inventory\\.v1.*version\\s+${doc.version}\\b`, "i").test(resolution.text));
  if (!resolution.exists || !namesVersion) {
    return {
      status: "rejected",
      reasonCode: "approval-reference-unresolved",
      message: `approval_reference "${doc.approval_reference}" does not resolve to an existing owner decision record that names inventory version ${doc.version} — fail closed (§7.2 item 3)`,
    };
  }

  // 8. Digest identity: recomputed canonical digest vs the owner's pin.
  if (parsed.digest !== config.inventoryDigest) {
    return {
      status: "rejected",
      reasonCode: "digest-mismatch",
      message: `recomputed digest ${parsed.digest} does not match the pinned digest ${config.inventoryDigest} — bytes differ from what the owner approved; fail closed (§7.2 item 3, D6-A-1.5)`,
    };
  }

  // 9. Freshness (D6-OD-3: 30-day budget default; warn+flag, halt
  //    configurable). Staleness never *approves* anything; under `halt`
  //    it refuses observation outright, under `warn` it flags.
  //
  //    FAIL CLOSED ON TIMESTAMP EVIDENCE: the current time comes from the
  //    injected clock (never the ambient Date.now(), so tests and the
  //    acceptance suite are deterministic). An unparseable commit date, a
  //    commit date in the FUTURE relative to the injected clock, or an
  //    unparseable current time are all treated as INVALID freshness
  //    evidence and reject — malformed timestamps can never make an
  //    approval look fresh.
  const nowMs = Date.parse(nowIso());
  const commitTime = Date.parse(commit.date);
  if (!Number.isFinite(nowMs)) {
    return {
      status: "rejected",
      reasonCode: "commit-timestamp-invalid",
      message:
        "the verification clock returned an unparseable timestamp — freshness evidence is invalid; fail closed (D6-OD-3)",
    };
  }
  if (!Number.isFinite(commitTime)) {
    return {
      status: "rejected",
      reasonCode: "commit-timestamp-invalid",
      message: `the introducing commit's author date (${JSON.stringify(commit.date)}) is missing or unparseable — freshness evidence is invalid; fail closed (D6-OD-3)`,
    };
  }
  if (commitTime > nowMs) {
    return {
      status: "rejected",
      reasonCode: "commit-timestamp-invalid",
      message: `the introducing commit's author date is in the future relative to the verification clock — timestamp evidence is invalid (clock skew or forged metadata); fail closed (D6-OD-3)`,
    };
  }
  const stale = nowMs - commitTime > config.inventoryFreshnessDays * 24 * 60 * 60 * 1000;
  if (stale && config.stalePolicy === "halt") {
    return {
      status: "rejected",
      reasonCode: "inventory-stale-halt",
      message: `approval is older than the ${config.inventoryFreshnessDays}-day freshness budget and stale policy is "halt" (D6-OD-3) — refuse to run`,
    };
  }

  return {
    status: "approved",
    record: {
      inventoryId: parsed.digest,
      version: doc.version,
      commitSha: commit.sha,
      approverLogin,
      signatureVerified: commit.verification.verified,
      approvalReference: doc.approval_reference,
      completenessAttested: true,
      effectiveDate: doc.attestation.effective_date,
      walletCount: doc.wallets.length,
      verifiedAt: nowIso(),
    },
    wallets: doc.wallets.map((w) => ({ wallet: w.wallet, label: w.label, role: w.role })),
    stale,
    emptyWalletList: parsed.emptyWalletList,
    usableForObservation: true,
  };
}

/**
 * The single gate observation code (D6-2+) may pass to obtain wallet
 * addresses. Rejected or stale-halted verifications yield nothing — this
 * is the structural guarantee that no wallet/RPC read can be driven from
 * an unverified or non-current inventory (§7.5 scope corollary, F23).
 */
export function assertUsableForObservation(verification: InventoryVerification): InventoryApproved {
  if (verification.status === "approved" && verification.usableForObservation) {
    return verification;
  }
  const reason =
    verification.status === "rejected"
      ? `${verification.reasonCode}: ${verification.message}`
      : "stale under halt policy";
  throw new Error(`inventory not usable for observation — ${reason}`);
}

// ─── D6-5 addition: approved-version HISTORY verification (§8.6 A/B) ──────

/**
 * D6-5 (review round 2, defect 1): a historical version whose approval
 * evidence failed. `rejected` = the evidence exists and FAILED verification
 * (unsigned commit, non-allowlisted approver, outside config/d6/, unresolved
 * decision reference, schema rejection, scope mismatch, missing blob);
 * `unavailable` = the evidence could not be retrieved (source failure —
 * propagated as `verification-unavailable`). Either way the enumeration
 * STOPS: an incomplete history is never reported as verified, and a version
 * is never silently skipped.
 */
export interface D6HistoryVersionFailure {
  commitSha: string;
  kind: "rejected" | "unavailable";
  code: InventoryRejectionCode;
  message: string;
}

export interface D6ApprovedVersionHistory {
  /**
   * Every version whose introducing commit passed the FULL §7.2
   * verification (signature + allowlist or exact-bound owner review,
   * config/d6/ paths, resolvable decision record, schema, digest
   * recomputation). Newest first. The freshness budget (D6-OD-3) applies
   * to the CURRENT version only — prior versions are naturally older and
   * MUST keep their membership (rotation rows 9–10: history is immutable;
   * membership removed by rotation stays in monitoring scope, §8.6 Cases
   * A/B, §14.1 F23 scope note).
   */
  versions: ReadonlyArray<D6InventoryVersionRecord>;
  /**
   * The union membership across ALL verified versions (canonical hex of
   * the decoded 32 bytes) — current + every prior approved version. This
   * is the durable, auditable suppression scope and the last-known-good
   * set for fail-closed behavior (D6-OD-10); it is NOT process-local
   * state.
   */
  membership: ReadonlySet<string>;
  /** Newest verified version (the "current" approved version), if any. */
  current: D6InventoryVersionRecord | null;
  /**
   * The FIRST historical version whose approval evidence failed (newest-first
   * enumeration) — null when every touching commit verified. When non-null,
   * `versions` holds only the VERIFIED PREFIX (newer than the failure) and
   * the history must NOT be reported as verified.
   */
  failure: D6HistoryVersionFailure | null;
  /** True ⇔ every touching commit was verified (no failure, no truncation). */
  complete: boolean;
}

/**
 * D6-5 (§14.1 F23 scope note + §8.6 Cases A/B): verify the approved-version
 * history so rotation NEVER silently drops historical membership. Every
 * touching commit is verified independently with the SAME §7.2 procedure
 * steps; commits that fail any step contribute NOTHING (a superseded,
 * unverified, or non-allowlisted version is not an approved version — no
 * partial credit). Source failures propagate (fail closed — a truncated
 * or unreadable history is never presented as complete).
 *
 * Pure with respect to the chain: no RPC, no wallet reads — membership
 * keys only.
 */
export async function verifyApprovedVersionHistory(input: {
  config: D6InventoryVerificationConfig;
  source: D6OwnerCommitSource;
  nowIso?: () => string;
}): Promise<D6ApprovedVersionHistory> {
  const { config, source } = input;
  const nowIso = input.nowIso ?? defaultNowIso;
  if (config.approverAllowlist.length === 0) {
    throw new VerificationUnavailableError(
      new Error("owner approver allowlist (D6-OD-14) is absent — history verification cannot run; fail closed"),
    );
  }
  const commits = await source.listTouchingCommits(config.inventoryPath);
  const versions: D6InventoryVersionRecord[] = [];
  const membership = new Set<string>();
  // D6-5 (review round 2, defect 1): EVERY historical version gets the SAME
  // verification as the current version — including the §10.4 deployment-
  // scope binding. A version whose approval evidence fails verification is
  // NEVER silently skipped: the enumeration stops (newest-first, so nothing
  // beyond an unverifiable point can establish completeness), the verified
  // PREFIX is returned, and the failure is reported for the caller to fail
  // closed on. Source-level failures (network/API) still throw — an
  // unreadable history source is `verification-unavailable`, distinct from a
  // rejected version.
  let failure: D6HistoryVersionFailure | null = null;
  const failRejected = (commitSha: string, code: InventoryRejectionCode, message: string): void => {
    if (failure === null) failure = { commitSha, kind: "rejected", code, message };
  };
  for (const commit of commits) {
    if (failure !== null) break; // enumeration stops at the first evidence failure
    // A commit that REMOVED the inventory path carries no version to verify
    // (the file did not exist at that commit) — honestly skipped, never
    // counted as evidence either way. Any other commit touching the path
    // MUST yield a verifiable blob.
    const inventoryFile = commit.files.find((f) => f.filename === config.inventoryPath);
    if (inventoryFile !== undefined && inventoryFile.status === "removed") continue;
    // Step 1 — the commit touches only config/d6/ inventory files.
    const outside = commit.files.filter((f) => !f.filename.startsWith("config/d6/"));
    if (commit.files.length === 0 || outside.length > 0) {
      failRejected(
        commit.sha,
        "touches-outside-config-d6",
        `historical version at ${commit.sha.slice(0, 12)} touches files outside config/d6/ (${outside.map((f) => f.filename).join(", ") || "no files"}) — approval evidence rejected; history incomplete`,
      );
      break;
    }
    // Step 2 — authorization (same two paths, same exact-commit binding).
    const authorAllowlisted = loginMatches(commit.authorLogin, config.approverAllowlist);
    const committerAllowlisted = loginMatches(commit.committerLogin, config.approverAllowlist);
    let approverLogin: string | null = null;
    if (authorAllowlisted || committerAllowlisted) {
      if (!commit.verification.verified) {
        failRejected(
          commit.sha,
          "commit-unsigned",
          `historical version at ${commit.sha.slice(0, 12)} is not cryptographically verified (verification.verified != true) — approval evidence rejected; history incomplete`,
        );
        break;
      }
      approverLogin = authorAllowlisted ? (commit.authorLogin as string) : (commit.committerLogin as string);
    } else {
      let ownerReview: D6ApprovingReview | undefined;
      try {
        const reviews = await source.getApprovingReviews(commit.sha);
        ownerReview = reviews.find(
          (r) =>
            loginMatches(r.login, config.approverAllowlist) &&
            r.commitSha !== null &&
            r.commitSha.toLowerCase() === commit.sha.toLowerCase(),
        );
      } catch (err) {
        // The evidence SOURCE for this commit could not be read — fail closed
        // as verification-unavailable (distinct from a rejected version).
        throw new VerificationUnavailableError(
          err instanceof Error ? err : new Error(`approving-review source failed for ${commit.sha.slice(0, 12)}`),
        );
      }
      if (ownerReview === undefined) {
        failRejected(
          commit.sha,
          "approver-not-allowlisted",
          `historical version at ${commit.sha.slice(0, 12)} has no D6-OD-14 allowlisted owner authorization (no verified owner commit and no exact-commit-bound owner review) — approval evidence rejected; history incomplete`,
        );
        break;
      }
      approverLogin = ownerReview.login;
    }
    // Step 3 — the blob AS OF this commit (prior-version content).
    let raw: string | null;
    try {
      raw = await source.getBlobAt(config.inventoryPath, commit.sha);
    } catch (err) {
      throw err; // source failure — completeness cannot be established; fail closed
    }
    if (raw === null) {
      failRejected(
        commit.sha,
        "inventory-absent",
        `historical version at ${commit.sha.slice(0, 12)} touched the inventory path but its blob cannot be retrieved at that commit — approval evidence rejected; history incomplete`,
      );
      break;
    }
    // Step 4 — strict schema + canonical digest (whole-document rejection).
    const parsed = parseInventoryDocument(raw);
    if (!parsed.ok) {
      failRejected(
        commit.sha,
        "inventory-invalid",
        `historical version at ${commit.sha.slice(0, 12)} fails the strict inventory schema (${parsed.code}) — approval evidence rejected; history incomplete`,
      );
      break;
    }
    // Step 4b — §10.4 deployment-scope binding, the SAME validation the
    // current version gets: the historical version must describe THIS
    // deployment's cluster, pool, LP mint, and program identities.
    {
      const doc = parsed.doc;
      const scopeMismatches: string[] = [];
      if (doc.scope.cluster !== config.scope.cluster) scopeMismatches.push("cluster");
      if (doc.scope.pool_address !== config.scope.poolAddress) scopeMismatches.push("pool_address");
      if (doc.scope.lp_mint !== config.scope.lpMint) scopeMismatches.push("lp_mint");
      if (doc.scope.gravevault_program_id !== config.scope.gravevaultProgramId)
        scopeMismatches.push("gravevault_program_id");
      if (
        doc.scope.expected_amm_program_id !== config.scope.expectedAmmProgramId &&
        config.scope.expectedAmmProgramId !== null
      ) {
        scopeMismatches.push("expected_amm_program_id");
      }
      if (scopeMismatches.length > 0) {
        failRejected(
          commit.sha,
          "identity-mismatch",
          `historical version at ${commit.sha.slice(0, 12)} (inventory version ${doc.version}) does not match the configured deployment scope (${scopeMismatches.join(", ")}) — approval evidence rejected; history incomplete`,
        );
        break;
      }
    }
    // Step 5 — the decision record must exist and name this version
    // (§7.2 item 3 applies to every approved version, not only the newest).
    let resolution: D6DecisionRecordResolution;
    try {
      resolution = await source.resolveDecisionRecord(parsed.doc.approval_reference);
    } catch (err) {
      throw err; // fail closed — an unreadable record source is not a skip
    }
    const namesVersion =
      resolution.exists &&
      resolution.text !== null &&
      (resolution.text.includes(parsed.digest) ||
        new RegExp(`inventory version\\s+${parsed.doc.version}\\b`, "i").test(resolution.text) ||
        new RegExp(`salvor-inventory\\.v1.*version\\s+${parsed.doc.version}\\b`, "i").test(resolution.text));
    if (!resolution.exists || !namesVersion) {
      failRejected(
        commit.sha,
        "approval-reference-unresolved",
        `historical version at ${commit.sha.slice(0, 12)} (inventory version ${parsed.doc.version}) has no resolvable owner decision record naming it — approval evidence rejected; history incomplete`,
      );
      break;
    }
    // Step 6 — timestamp evidence (same fail-closed discipline; a version
    // with invalid commit metadata is not a verified version).
    const commitTime = Date.parse(commit.date);
    if (!Number.isFinite(commitTime) || commitTime > Date.parse(nowIso())) {
      failRejected(
        commit.sha,
        "commit-timestamp-invalid",
        `historical version at ${commit.sha.slice(0, 12)} carries invalid or future commit timestamp metadata — approval evidence rejected; history incomplete`,
      );
      break;
    }
    versions.push({
      inventoryId: parsed.digest,
      version: parsed.doc.version,
      commitSha: commit.sha,
      approverLogin,
      signatureVerified: commit.verification.verified,
      approvalReference: parsed.doc.approval_reference,
      completenessAttested: true,
      effectiveDate: parsed.doc.attestation.effective_date,
      walletCount: parsed.doc.wallets.length,
      verifiedAt: nowIso(),
    });
    for (const w of parsed.doc.wallets) {
      // Canonical membership key: decoded 32 bytes as hex — the same
      // identity rule the suppression decision uses; base58 re-encodings
      // of the same wallet cannot escape (or fake) membership.
      membership.add(Buffer.from(new PublicKey(w.wallet).toBytes()).toString("hex"));
    }
  }
  return { versions, membership, current: versions[0] ?? null, failure, complete: failure === null };
}
