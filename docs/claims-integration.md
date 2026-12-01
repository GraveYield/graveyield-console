# LP Claims integration (P4.4) — runbook and contract

The LP Claims view is wired to **actual snapshot, Merkle distribution, and
on-chain claim data**. This document is the operator/developer contract: where
the data comes from, what each state means, and what the console refuses to do.

## Data planes

```
grave-snapshotter (graveyield-protocol)          devnet GraveVault program
└── sealed SnapshotArtifact JSON                 ├── PoolRegistry      ["pool_registry", pool]
    (root, per-holder leaves + proofs,           ├── SalvageReceipt    ["salvage_receipt", pool]
     reconciliation identity)                    ├── ClaimRecord       ["claim_record", pool, wallet]
        │                                        └── lp_holder_pool_vault ["lp_holder_pool", pool]
        ▼                                                ▲
GY_CLAIMS_PATH (mounted volume)                          │
GY_CLAIMS_URL  (HTTPS artifact store)                    │
        │                                                │
        ▼                                                │
/api/gy/claims ── schema gate + SDK integrity gate ──────┘
        │            (canonical SDK: SnapshotMerkleTree + decoders + PDAs)
        ▼
privacy-stripped projection + queried wallet's own row
```

Three planes, independently gated, all fail-closed:

1. **Distribution artifact** — the sealed `SnapshotArtifact` (format_version 1)
   produced by `grave-snapshotter-cli` after an LP-holder snapshot. Transported
   exactly like the indexer snapshot (P4.1): `GY_CLAIMS_PATH` for mounted
   volumes (self-hosted/Docker), `GY_CLAIMS_URL` for HTTPS artifact stores
   (serverless). Every artifact is schema-validated **and** integrity-verified:
   the whole tree re-derives through the canonical SDK's `SnapshotMerkleTree`
   (root, every leaf, every proof, the reconciliation identity) — the
   console-side equivalent of `artifact.rs::verify_integrity`. A tampered or
   precision-damaged artifact is rejected as `corrupt`, never rendered.
2. **On-chain settlement** — live devnet reads through the canonical SDK's
   account decoders and PDA derivations. `PoolRegistry` is the authority for
   the sealed root and the LP-holder bucket; `SalvageReceipt` carries the
   salvage reference; `ClaimRecord` is the canonical evidence a claim was PAID.
3. **Claim transaction** — client-side lifecycle (see below), driven by the
   canonical SDK-built `claim_lp_proceeds` instruction.

## Canonical SDK vendoring

The SDK (`@graveyield/sdk`, in `graveyield-protocol/sdk`) is **vendored** at
`src/lib/gy/vendor/graveyield-sdk/` — the Phase 4.0 audit's Q1 Option A. See
that directory's `PROVENANCE.md`. Rules:

- Seven files are byte-identical to upstream (sha256-pinned by
  `__tests__/sdkVendored.test.ts`). Editing them locally fails CI; taking an
  upstream update is a deliberate re-pin + CHANGELOG entry.
- `claimsInstructions.ts` is a verbatim transcription of the canonical
  `buildClaimLpProceedsIx` (the canonical file top-level-imports
  `@solana/spl-token`, which this tree intentionally lacks). Its instruction
  encoding is asserted against an **independently computed golden vector**
  (Python implementation of the on-chain Anchor layout) on every CI run.
- The console does NOT implement a competing Merkle verification or claim
  calculation: every hash, proof fold, and PDA derivation calls the vendored
  canonical SDK. The only local arithmetic is the display of the normative
  claimable formula from `claim_lp_proceeds.rs` (`u128` intermediate,
  integer-division floor), labeled in the UI as *expected — final amount is
  determined on-chain at claim time*.
- The vendored code is **server-only** (Node runtime; `node:crypto`). The
  browser bundle imports none of it.

## Env configuration

```bash
# Exactly one distribution source (like the snapshot transport):
GY_CLAIMS_URL="https://artifacts.example/gy/distribution.json"   # serverless
GY_CLAIMS_PATH="/var/lib/grave-snapshotter/distribution.json"    # self-hosted

# Optional freshness budget (ms; default 604800000 = 7 days — a sealed
# distribution is a historical record; its root is bound to the on-chain
# PoolRegistry, the budget only stops an abandoned artifact reading current).
GY_CLAIMS_MAX_AGE_MS="604800000"

# Optional RPC host for the on-chain reads (default api.devnet.solana.com).
GY_CLAIMS_RPC_HOST="api.devnet.solana.com"
```

With neither source configured the view honestly renders *snapshot
unavailable* — it never falls back to fixtures.

## State vocabulary (normative)

Server-side wallet lookup (`claimsContract.walletClaimView`), in evaluation
order — each state maps 1:1 to the owner's acceptance vocabulary:

| State | Meaning |
| --- | --- |
| `claimed` | A `ClaimRecord` exists on-chain for (pool, wallet) — the canonical PAID evidence; amounts, slot and timestamp come from the record. Checked first: a chain fact independent of artifact transport. |
| `no-claim-record` | Nothing found: no `PoolRegistry` exists on-chain for the pool (no salvage has settled) and no claim record exists. |
| `snapshot-unavailable` | Eligibility is UNKNOWN — the artifact is missing/corrupt, the registry read failed, or the artifact's root does not match the on-chain registry root. Fail-closed: never conflated with "not eligible". |
| `wallet-not-eligible` | A healthy, root-bound distribution exists and the wallet holds no leaf in it — definitively not a claimant of this distribution. |
| `proof-unavailable` | The wallet holds a leaf but its proof does not fold to the on-chain registry root (defense-in-depth beyond the whole-artifact integrity gate). |
| `claimable` | Leaf present, proof verified against the on-chain root via the canonical SDK, no `ClaimRecord` — expected amount computed from the normative formula, instruction prepared. |

Client-side transaction lifecycle (overlay on `claimable`/`claimed`):

| Status | Meaning — and what it is NOT |
| --- | --- |
| `transaction prepared` | The canonical-SDK instruction exists, unsigned. Nothing has moved; nothing is promised. |
| `submitted` | The wallet broadcast to devnet. Submitted is NOT paid — confirmation is pending. |
| `confirmed` | Displayed ONLY after the console itself re-reads the `ClaimRecord` PDA from devnet. A confirmed transaction alone never reads as paid. |
| `failed` | No claim happened; no lamports moved (unless an earlier confirmed record exists). |

**Non-expiring semantics**: nothing in the pipeline models a deadline. The
on-chain `claim_lp_proceeds` has no expiry (it stays live even under emergency
pause), and the UI says so: distributions remain claimable indefinitely.

## Privacy

- The full per-holder entry set (other wallets' balances and proofs) NEVER
  leaves the server. The transport serves the privacy-stripped projection
  (`DistributionPublic` — counts and root only) plus, for the queried wallet,
  that wallet's own row. The client-side hydrator structurally rejects any
  payload whose "projection" carries per-holder rows.
- Any address may be queried (the data is public on-chain), but the console
  surfaces only the queried wallet's detail — never a holder directory.
- The demo fixture wallets from the simulated era are gone.

## Claims flow (operator)

1. After a salvage settles, run `grave-snapshotter` (pre-salvage, per the
   protocol's Phase 5 order: snapshot → root → salvage seals it into
   `PoolRegistry`), publish the sealed artifact to the artifact store.
2. Point the console at it (`GY_CLAIMS_URL`/`GY_CLAIMS_PATH`), refresh.
3. The view shows the sealed distribution facts + on-chain settlement, and
   binds them (root cross-check). Holders connect a wallet and look up their
   own claim; `claimable` rows can sign the SDK-prepared instruction with the
   connected wallet on devnet.

## What the console still refuses to do

- It never signs with anything but the user's own wallet, never submits
  anything but `claim_lp_proceeds` for the connected wallet, and never on
  mainnet.
- It never displays "claimed"/"paid" without an on-chain `ClaimRecord`
  (server read for the resting state; client re-read after confirmation).
- It never estimates eligibility from partial data: unknown is
  `snapshot-unavailable`, never "ineligible"; absent is `no-claim-record`,
  never "claimable".

## D4 — claims artifact verification, stable pointer, and on-chain binding (2026-11-27)

The console consumes **exactly** the D2 claims-grade v2 artifact the Rust
producer emits (`format_version: 2` with `exclusions`, `locked`, and
`provenance`). The legacy v1 contract is REFUSED — fail-closed at the
schema gate; no permissive parsing drops security-relevant fields.

### Required verification before a claim is actionable

Server-side (`claimsSource.ts` → `claimsContract.ts`), in order:

1. **Stable-pointer resolution** (when `GY_CLAIMS_GITHUB_REPO` is set;
   the recommended topology, mirroring the indexer's
   `grave-artifact-prod`/`claims-artifact-prod` publication): resolve
   `refs/tags/claims-artifact-prod` → annotated tag object → strict
   pointer parse (`graveyield.claims-artifact-stable-pointer.v1`) →
   fetch artifact + checksum from the POINTER's versioned release (never
   a repo-wide latest URL) → verify byte length + SHA-256 + checksum
   sidecar. Every stage failure maps to `missing`/`corrupt` with its
   resolver stage in the envelope.
2. **Contract gate**: exact-integer u64 parsing (float-rounded values
   refused), v2 schema (exclusions / locked report / provenance
   REQUIRED), provenance validation (lock evidence must be `rpc` from
   the UNCX Raydium AMM V4 locker program, commitment in
   {confirmed, finalized}, anchor slot = snapshot slot, records/totals
   agreement; governed sink-ledger provenance required with explicit
   sinks), full SDK Merkle re-derivation.
3. **On-chain binding** (`walletClaimView`): the artifact's pool (by
   registry-PDA derivation), AMM program, pinned LP supply, and Merkle
   root must all match the on-chain PoolRegistry before any claim row or
   prepared `claim_lp_proceeds` instruction is produced.

### Stale/cached data is informational-only

Freshness degradation (`effectiveClaimsState`) and the last-good
holding rule strip `wallet.preparedClaim` when the artifact leaves its
budget; the hydration gate REFUSES any envelope whose state is not
`valid` while carrying a prepared claim instruction. A stale row may
display, but it can never generate a claim instruction.

### Environment

| Variable | Meaning |
| --- | --- |
| `GY_CLAIMS_GITHUB_REPO` | `owner/repo` for the claims stable pointer (recommended); forwarded by the route since D6-1 (see below) |
| `GY_CLAIMS_GITHUB_TOKEN` | optional authenticated read for the resolver; server-only, never logged. Not forwarded by the HTTP route as of D6-1 — the route serves public repositories only |
| `GY_CLAIMS_ACTIONABILITY_GATE` | server-side claim-preparation gate for the stable-pointer source: exactly `on` or `off`, default `off`, fail-closed (D6-1, §14.5 — see below) |
| `GY_CLAIMS_URL` / `GY_CLAIMS_PATH` | legacy direct sources (still verified through the same gates) |

Exactly ONE source may be configured. Missing, stale, corrupt, or
mismatched artifacts render as unavailable/stale — never as claimable.

### Production source enforcement (D4 review)

Actionable claims (a prepared `claim_lp_proceeds` instruction) are
produced ONLY when the artifact arrived via the immutable stable-pointer
topology. `GY_CLAIMS_PATH` / `GY_CLAIMS_URL` remain usable for
non-production / informational display; their wallet views carry no
prepared instruction and an explicit note. The stable reference is a
FIXED part of the architecture (`claims-artifact-prod`) — the former
`GY_CLAIMS_STABLE_REF` override was removed. The published manifest is
fetched and verified (digest, length, schema, identity consistency with
the pointer) before any artifact can become actionable.

## D6-1 — route wiring correction and actionability gate (2026-12-01)

Governing documents: GY-D6-SPEC-002 v1.15-draft §14.5, §17.6, §18.1–18.2
and GY-D6-ODR-001 v1.3 (D6-OD-13). D6 remains read-only monitoring: the
console never authorizes, prepares, signs, submits or executes a claim on
behalf of a Salvor wallet.

### D6-F01 — the stable-pointer source was unreachable through the route

`resolveClaimsSource()` supported `GY_CLAIMS_GITHUB_REPO` since D4, but
`GET /api/gy/claims` never forwarded it: the route built its resolver
input from `GY_CLAIMS_PATH` / `GY_CLAIMS_URL` only, so a deployment that
set the recommended production variable answered the honest
`missing / NO_SOURCE_CONFIGURED` envelope and the D4 "recommended
topology" could not be reached over HTTP. The route now forwards
`process.env.GY_CLAIMS_GITHUB_REPO` into the same single resolver call —
there is no second resolution path, and source selection is unchanged
(exactly one of repo / URL / path, `SOURCE_CONFLICT` otherwise). Every
downstream gate is untouched: the resolver chain (stable ref → annotated
tag → strict pointer parse → versioned release assets by digest and byte
length), the v2 contract gate, the canonical-SDK Merkle integrity gate,
the on-chain PoolRegistry binding, and the four-state envelope
(200-always, `cache-control: no-store`).

### The actionability gate — `GY_CLAIMS_ACTIONABILITY_GATE`

Making the stable-pointer source reachable is also what makes it capable
of serving a prepared `claim_lp_proceeds` instruction, and server-side
Salvor suppression (D6-5) does not exist yet. The gate is the fail-closed
ordering that lets the wiring fix merge first:

- **Values.** Exactly `on` or `off` (case-sensitive, unpadded). Default
  `off` — also when unset or blank. Any other value (`true`, `1`, `ON`,
  `" on"`, …) is treated as `off` and logged once server-side; the raw
  value is never echoed.
- **Where it lives.** Server environment only, read on every request in
  `route.ts` and handed to `enforceActionableClaimsSourcePolicy(view,
  sourceKind, gate)`. Nothing in the request or the browser can open it.
- **Effect while `off` (global — the gate conditions the source kind,
  not the wallet).** Every wallet served through the stable-pointer
  source receives `preparedClaim = null`, ordinary LP holders included.
  The artifact still resolves, verifies and displays: the payload stays
  `valid / real`, the privacy-stripped distribution and the on-chain
  settlement facts (watchlist data) flow unchanged, and the state
  machine keeps its own verdicts (`claimable`, `wallet-not-eligible`,
  `claimed`, …). A `claimable` row carries the exact gate note in
  `amountNote`: `stable-pointer actionability is gated off pending
  Salvor suppression deployment`.
- **Non-stable-pointer sources are unchanged.** `GY_CLAIMS_PATH` /
  `GY_CLAIMS_URL` stay informational-only under every gate value; the
  gate never reclassifies them and never touches other states.
- **`on` is necessary, never sufficient.** With the gate `on`, the
  stable-pointer source behaves exactly as before D6-1 (D4 production
  source enforcement) — the gate is not an authorization bypass around
  the integrity gates or around the D6-5 inventory suppression, which
  will strip instructions for inventory-controlled wallets regardless of
  the gate. No inventory suppression is implemented by D6-1.

### Release conditions

The gate turns `on` only when all four §14.5 conditions hold: (1) a
deliberate, owner-approved production configuration change after D6-5 is
deployed and D6-A-6.1–6.10 pass (D6-OD-13); (2) a verifiably approved
inventory is loaded; (3) artifact identity and D5-gate checks pass for
the resolved artifact; (4) the queried wallet is not inventory-controlled.
No intermediate deployment may set `GY_CLAIMS_GITHUB_REPO` with the gate
`on`. Reverting D6-1 reverts the gate with it and returns the claims
view to the honest `missing` envelope.

### Verification

`src/lib/gy/__tests__/claimsD6Gate.test.ts` (33 tests) drives the real
route handler end to end — the route's own `fetch` walks a fake GitHub
chain through the real resolver, the real on-chain reader decodes
fabricated accounts, the real state machine and policy build the wallet
view — plus a pure policy battery over every gate value × source kind.
It covers the D6-F01 regression (the repo variable is forwarded; the
chain is walked in resolver order and nothing else is contacted), the
fail-closed cases (no source, malformed repo, conflicting sources, missing
stable ref, tampered digests, legacy v1 artifact, bad proof, on-chain root
mismatch), the unchanged `GY_CLAIMS_PATH` / `GY_CLAIMS_URL` behavior and
envelope shape, and the **D6-A-6.1 intermediate state** (repo configured,
valid artifact, gate `off` and unset: payload `valid`, artifact grounded,
`preparedClaim = null` for every wallet including ordinary LP holders,
exact gate note, watchlist data flowing). The gate-`on` route tests prove
only that the pre-D6-1 behavior is preserved; they are **not** the
D6-A-6.2–6.4 acceptance, which needs D6-5. Full suite: 444/444.

### Not delivered by D6-1 (tracked, not forgotten)

- The §14.5 communication clause also calls for a Console banner while
  the gate is off. The gate note is served in-product on the claimable
  row; a page-level banner needs a new payload field and hydration rule
  and is left for the D6-5 UI work.
- `GY_CLAIMS_GITHUB_TOKEN` / `GY_CLAIMS_GITHUB_API_BASE` are still not
  forwarded by the route (public repositories only over HTTP).
- D6-2…D6-5 (observation service, persistence, alerts, suppression and
  watchlist UI) and the D6-A-6.2–6.10 acceptance rows are not part of
  this change.
