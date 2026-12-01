# GraveYield — Salvage Console

Operations console for the **GraveYield protocol** — certify and salvage derelict Solana LP pools.

GraveYield finds liquidity pools that have been abandoned by their communities, certifies them against an on-chain charter, and lets independent salvors recover the trapped liquidity under a fixed settlement split. This repository is the console UI that operators and salvors use to watch the graveyard, evaluate candidates, and drive the salvage flow.

![Overview](docs/overview.png)

## What's inside

Five views, one route:

| View | Purpose |
| --- | --- |
| **Overview** | Protocol pulse — **live** devnet reads of both deployed programs and their `ProtocolConfig` PDAs, plus KPI cards and a fleet activity feed that remain **simulated fixtures**. |
| **Graveyard** | Derelict pool explorer over **real indexer data** — the `grave-indexer console-snapshot` artifact is served by `/api/gy/snapshot` from a configured source and parsed by a fail-closed loader with per-pool provenance (sha256 account fingerprint, fetch timestamps) and a 24 h freshness budget. Four explicit artifact states — fresh / stale / unavailable / corrupt — with manual refresh (no polling). Search, state filters, sortable table (TVL / idle / collapse / score). Each pool opens a detail sheet with lifecycle position, six-criteria states, and the salvage estimator. |
| **Salvor Fleet** | The five-bot operations fleet driven by **real fleet-state ingestion** — `/api/gy/fleet` reads the salvor fleet's `FLEET_STATE_DIR` JSONL trails (`monitor-events.jsonl`, `alerts.jsonl`) through a fail-closed contract transcribed from `salvor-bots` fleet-core/fleet-ops. Same four artifact states as the Graveyard (fresh / stale / unavailable / corrupt) plus the cached holding state, manual refresh, and trail-derived numbers only — no simulated bot cards. Without a configured state dir the view honestly withholds fleet data. |
| **LP Claims** | Claim lookup over **real distribution + on-chain data** — the sealed `grave-snapshotter` artifact (Merkle root, per-holder leaves/proofs, reconciliation identity) is served by `/api/gy/claims` from a configured source, integrity-verified through the vendored canonical SDK, and bound to the live devnet `PoolRegistry`/`SalvageReceipt`/`ClaimRecord`/vault reads. Wallet lookup distinguishes exactly: no claim record found / snapshot unavailable / wallet not eligible / proof unavailable / claimable, plus the claim lifecycle driven by the shared transaction state machine (`lib/gy/tx/`): prepared → simulated (real devnet dry-run) → wallet approval → submitted → reconciling → **confirmed** (only after the client's own on-chain `ClaimRecord` re-read), with `failed` and `confirmation-unknown` as first-class outcomes. Non-expiring claim semantics; per-holder rows never leave the server (only the queried wallet's own row). |
| **Protocol** | **Live protocol operations** (one read per mount, manual refresh, no polling): live pause states, authorities, oracle-key presence/parity (facts only — never rotation claims), RPC health (latency/last-success), and indexer health from the snapshot transport — plus the charter invariants register, program IDs, a **spec-vs-live** config comparison, PDA map, and a full error decoder (6000–6034, 7000–7022). |

![Pool detail](docs/pool-detail.png)

## Salvage, briefly

A pool only becomes salvageable after passing **six criteria (C1–C6)** — trading inactivity, price collapse from launch, minimum residual TVL, unburned LP supply, no locked LP, and multi-epoch confirmation. Certification is two-phase: an on-chain anchor, an epoch confirmation gap, then a certificate with a **1-hour TTL** during which the salvage window is open.

Settlement is fixed on-chain: **40% LP holders · 40% salvor · ≤20% protocol treasury**. The built-in estimator is integer-exact (same arithmetic as the fleet-core off-chain estimator) — it walks direct WSOL withdrawal, the memecoin→WSOL leg with dust handling, slippage floors, and full cost accounting down to break-even. Every economics input comes from the **live vault `ProtocolConfig`** (shares, slippage ceiling, dust floor, fee ceiling) — with the config unreadable the estimate is withheld, never computed from baked-in numbers (audit F7). The route quote is labeled as what it is: an indicative full-reserve quote at pool price, not a live route quote. The pool sheet's actions are honestly scoped: *Evaluate (dry-run)* re-runs the console's snapshot-side evaluation at click time; *Certify & salvage* is disabled for submission — a valid evaluation needs a fresh oracle-signed attestation (512-slot SlotHashes window) a browser cannot produce, and the documented path is the indexer's `EvidenceBundle` plus the salvor fleet's pipeline.

## Real wallet, honest per-view data

The console connects to **real Solana wallets** via the Wallet Standard (Phantom, Solflare, Backpack, and any compatible wallet are auto-detected — no adapter packages required). Connecting shows your devnet SOL balance and links out to Solana Explorer.

Data honesty is per-view and labeled in the UI:

- **Graveyard pool rows are real**: a `ConsoleSnapshotV1` artifact produced by [`grave-indexer`](https://github.com/GraveYield/grave-indexer) `console-snapshot` (currently 12 of 118 supported WSOL pairs enriched) is delivered to the console through the `/api/gy/snapshot` route and parsed by a fail-closed loader that rejects malformed records, fabricates nothing, renders missing activity as *unavailable* (never zero), and marks the artifact stale after its 24 h freshness budget. The route supports two source topologies — `GY_SNAPSHOT_URL` (HTTPS artifact store; how serverless deploys obtain indexer output without assuming a persistent local directory) and `GY_SNAPSHOT_PATH` (indexer output volume; self-hosted) — and answers with an explicit four-state envelope: **valid / stale / missing / corrupt**. Stale artifacts are served but labeled; missing and corrupt ones serve no payload at all. Every payload is re-validated client-side through the same fail-closed parser. Refresh is **manual only** — the console never polls the indexer. See [`docs/snapshot-transport.md`](docs/snapshot-transport.md).
- **Freshness follows the wall clock, and failed refreshes never wipe data**: the Graveyard's freshness badge is re-evaluated against the current time on every render — an artifact that was fresh when fetched degrades to *stale* the moment its own budget lapses mid-session. When a manual refresh fails (transport down, payload rejected, missing/corrupt artifact), the last good artifact stays on screen explicitly labeled **cached** — real observations from a previous successful check that the latest check could not reconfirm; a cached artifact past its budget still reads stale. Unit-tested invariant: stale/invalid artifacts can never present as fresh (`eligibilityHonesty.test.ts`).
- **The epoch is live, not hard-coded**: the top-bar epoch number and progress come from one read-only `getEpochInfo` call per page load; if the RPC does not answer they render as *—* (unavailable) instead of a fabricated constant. The C6 epoch gap in the criteria engine is computed only from an explicitly provided current epoch — with none, C6 reads *pending · current epoch unavailable*, never a gap invented from a stale number.
- **The protocol pulse is live**: raw devnet JSON-RPC reads of both deployed programs and their `ProtocolConfig` PDAs, Anchor-discriminator-checked with byte-pinned decoders.
- **Fleet trails are real when a state dir is configured**: the Fleet view reads the salvor fleet's `FLEET_STATE_DIR` (the JSONL trails `@graveyield/fleet-ops` writes: the Monitor's `monitor-events.jsonl` and `alerts.jsonl`) through `/api/gy/fleet`, parsed by a fail-closed contract that transcribes the upstream `FleetEvent`/`Alert` schemas exactly and rejects any unknown vocabulary. The four-state envelope and wall-clock freshness semantics match the snapshot transport, including the cached holding state for failed refreshes. Counts are trail-derived only — no mode badges, no invented statuses; the Scout's separate `SCOUT_REPORT_FILE` trail is documented as out of premise, so an empty Scout card reports exactly that. With no source configured the view withholds fleet data instead of falling back to fixtures. See [`docs/fleet-ingestion.md`](docs/fleet-ingestion.md).
- **The claims view is real when a sealed distribution is configured**: the GraveYield protocol settles salvages against a pre-salvage LP-holder snapshot (Merkle root sealed into the on-chain `PoolRegistry`); the salvage operator publishes the `grave-snapshotter` sealed artifact and the console ingests it through `/api/gy/claims` with the same four-state envelope discipline as the Graveyard (valid / stale / missing / corrupt), plus a whole-artifact integrity gate — every leaf and proof re-derives through the **vendored canonical SDK** (`src/lib/gy/vendor/graveyield-sdk/`, byte-pinned against `graveyield-protocol` with CI drift protection; the console implements no competing Merkle or claim math). Eligibility is verified against the ON-CHAIN registry root, the claimable amount mirrors the normative `claim_lp_proceeds.rs` formula (labeled as expected — the chain decides at claim time). The claim action runs the **one console transaction state machine** (`lib/gy/tx/machine.ts`): prepare → **simulate the exact unsigned transaction on devnet** → show the result → explicit wallet approval → submit → bounded confirmation wait → reconcile the on-chain `ClaimRecord` PDA → only then "confirmed". A prepared, simulated, or submitted claim is never displayed as paid; a confirmation timeout is **unknown, not failed**; wallet rejection and simulation failure are explicit terminal states with reasons; duplicate submissions are refused and counted. See [`docs/claims-integration.md`](docs/claims-integration.md) and [`docs/transaction-ux.md`](docs/transaction-ux.md).
- **Everything else stays simulated on purpose**: overview KPIs and the overview fleet-activity feed remain fixtures, and no transaction other than a wallet-signed devnet `claim_lp_proceeds` is ever built or submitted. The console never signs oracle attestations, never constructs salvage transactions, and holds no keys.

## Tech stack

- **Next.js 16** (App Router) · **React 19** · **TypeScript**
- **Tailwind CSS** + shadcn/ui (Radix primitives) — dark-first flat neutral theme, Inter
- **@solana/web3.js** + **@solana/wallet-adapter-react** (Wallet Standard detection, devnet RPC)
- **Bun** as the package manager and runtime

## Getting started

```bash
# requires bun >= 1.1
bun install
bun run dev        # → http://localhost:3000
```

Optional: point the wallet connection at your own RPC by setting `NEXT_PUBLIC_SOLANA_RPC_URL` (defaults to the public devnet cluster).

Optional: configure the snapshot artifact source (none is set by default — with no source the Graveyard honestly renders *unavailable* instead of pretending):

```bash
# serverless (Vercel etc.): HTTPS artifact store URL of console-snapshot.json
GY_SNAPSHOT_URL="https://artifacts.example/gy/console-snapshot.json"

# self-hosted: path to the indexer's output file on a mounted volume
GY_SNAPSHOT_PATH="/var/lib/grave-indexer/console-snapshot.json"
```

See [docs/snapshot-transport.md](docs/snapshot-transport.md) for the artifact delivery runbook.

Optional: configure the fleet state source (none is set by default — with no source the Fleet view honestly renders *unavailable* instead of falling back to simulated bots):

```bash
# self-hosted: the salvor fleet's FLEET_STATE_DIR on a mounted volume
GY_FLEET_STATE_PATH="/var/lib/salvor-bots/fleet-state"

# optional: freshness budget for the trail (ms; default 1800000 = 30 min)
GY_FLEET_MAX_AGE_MS="1800000"
```

See [docs/fleet-ingestion.md](docs/fleet-ingestion.md) for the fleet ingestion runbook and state machine.

Optional: configure the claims distribution source (none is set by default — with no source the LP Claims view honestly renders *snapshot unavailable*; eligibility is never guessed):

```bash
# production (D4 stable pointer): owner/repo of the claims-artifact publication — the
# only source that can prepare a claim, and only while GY_CLAIMS_ACTIONABILITY_GATE is "on"
GY_CLAIMS_GITHUB_REPO="owner/repo"

# serverless (Vercel etc.): HTTPS artifact store URL of the sealed distribution JSON
# (informational-only: never prepares a claim instruction)
GY_CLAIMS_URL="https://artifacts.example/gy/distribution.json"

# self-hosted: path to the grave-snapshotter's sealed artifact on a mounted volume
# (informational-only: never prepares a claim instruction)
GY_CLAIMS_PATH="/var/lib/grave-snapshotter/distribution.json"

# optional: freshness budget (ms; default 604800000 = 7 days) and RPC host
GY_CLAIMS_MAX_AGE_MS="604800000"
GY_CLAIMS_RPC_HOST="api.devnet.solana.com"

# actionability gate (D6-1): exactly "on" | "off", default "off", fail-closed. While "off",
# NO wallet on the stable-pointer source gets a prepared claim instruction (ordinary LP
# holders included). Keep "off" until the owner-approved activation after D6-5.
GY_CLAIMS_ACTIONABILITY_GATE="off"
```

Exactly one source may be set. See [docs/claims-integration.md](docs/claims-integration.md) for the claims runbook, the state vocabulary, the vendored-SDK contract, and the D6-1 actionability gate.

```bash
bun run lint       # eslint
bun run test       # unit battery (bun test): estimator economics, criteria thresholds,
                   # snapshot artifact contract + transport (stale/invalid never fresh),
                   # fleet trail contract + transport (same invariant),
                   # claims contract + transport (same invariant) + the claim state machine,
                   # vendored-SDK drift pins (byte hashes, golden vector, live-cluster PDAs),
                   # tx machine (transition table + honesty invariants) + prepare + reconcile,
                   # protocol ops helpers (oracle parity, live-vs-spec),
                   # program-ID pins, display formatters
bun run build      # production build (typecheck enforced)
```

## Project structure

```
src/
├── app/
│   ├── api/gy/snapshot/  # artifact transport route (GY_SNAPSHOT_URL | GY_SNAPSHOT_PATH)
│   ├── api/gy/fleet/     # fleet trail transport route (GY_FLEET_STATE_PATH)
│   ├── api/gy/claims/    # claims transport route (GY_CLAIMS_GITHUB_REPO | GY_CLAIMS_URL | GY_CLAIMS_PATH + ?wallet=)
│   └── ...               # single-route console + providers
├── components/
│   ├── gy/               # GraveYield views (overview, graveyard, fleet, claims, protocol) + shell/widgets
│   └── ui/               # shadcn/ui primitives
└── lib/
    ├── gy/               # domain: types · snapshot contract (isomorphic fail-closed parser) ·
    │                     # transport envelope + client hydration gate · source resolver
    │                     # (path/url, four-state) · committed artifact (contract test seed) ·
    │                     # fleet contract (isomorphic fail-closed JSONL parsers, upstream
    │                     # vocabulary transcribed) · fleet transport + hydration · fleet
    │                     # source resolver (FLEET_STATE_DIR) · claims contract (sealed
    │                     # artifact parser + SDK integrity gate + claim state machine) ·
    │                     # claims transport + hydration · claims source resolver ·
    │                     # claimsOnchain (live registry/receipt/claim-record reads) ·
    │                     # tx/ (the one transaction state machine + prepare + reconcile) ·
    │                     # protocolLive (live devnet config reads) · protocolOps
    │                     # (oracle parity + live-vs-spec helpers) · estimator (integer-exact
    │                     # fleet-core port) · simulated fixtures (overview feed only) ·
    │                     # display formatters · __tests__ battery
    └── gy/vendor/graveyield-sdk/  # vendored canonical SDK (byte-pinned + golden-vector
                                   # drift protection; server-only) — see PROVENANCE.md
```

## Related repositories

- [`graveyield-protocol`](https://github.com/GraveYield/graveyield-protocol) — Anchor programs (GraveScanner / GraveVault), canonical SDK, indexer, snapshotter
- [`grave-indexer`](https://github.com/GraveYield/grave-indexer) — pool discovery + oracle evidence pipeline; produces the console's `ConsoleSnapshotV1` artifact
- [`salvor-bots`](https://github.com/GraveYield/salvor-bots) — the five-bot salvor fleet and fleet-core estimator
- [`graveyield-site`](https://github.com/GraveYield/graveyield-site) — public landing site

## Status

**Research preview.** Devnet only — no mainnet deployment, unaudited. Graveyard rows are real indexer observations, the Fleet view is real fleet-state ingestion, the Protocol view is live config/pulse/health, and LP Claims is real sealed-distribution + on-chain data when their sources are configured (staleness is badged, never hidden; with no source each view withholds instead of pretending). Overview KPIs and the overview activity feed remain simulated fixtures. The one transaction path is a wallet-signed devnet `claim_lp_proceeds`, driven by the shared state machine with reconciliation-gated confirmation. Terminology is normative: pools are *derelict*, recovery is *salvage*, and the operators are *salvors*.
