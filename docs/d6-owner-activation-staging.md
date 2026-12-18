# D6 Owner Activation Input Staging Runbook (Track 2 / B2)

**Status:** Staging kit ready (`2026-12-17`). No inventory file is committed by engineering; no production secrets are stored in git; `GY_CLAIMS_ACTIONABILITY_GATE` remains `OFF`.

## 1. Preserved Governance Invariants

1. **`GY_CLAIMS_ACTIONABILITY_GATE=OFF`:** Staging D6 inputs never enables claim preparation. Enabling the gate remains a separate, deliberate owner configuration change after all §14.5 / D6-OD-13 preconditions pass.
2. **D5 Acceptance Binding (`§11.5`, `D6-OD-15`):** `GY_D6_D5_ACCEPTANCE_REF` is bound to the ratified 9/9 D5 Operational Acceptance reference:
   - `GY_D6_D5_ACCEPTANCE_REF="GY-D5-ACCEPTANCE-2026-12-16-49812064947"` (`PASS_WITH_QUALIFICATIONS`, `OD-7` PR #173 `3cbdf0a`).
3. **Stranded `D-04` Salvor Leaf Invariant:** Salvor's LP share remains an unaltered leaf in the sealed Merkle distribution. Console suppression (`src/lib/gy/d6/suppression.ts`) is strictly a route-side control on `GET /api/gy/claims`, never an on-chain claim block and never a Merkle-tree exclusion.
4. **Provider Independence Honesty (`OD-2` / `DR-008`):** `OD-2` provider infrastructure independence remains `UNVERIFIED`. Keep `GY_D6_PROVIDER_INDEPENDENCE_REF` unset until owner-evidenced independent provider records exist; secondary RPC evidence remains provisional in the interim.
5. **Owner-Only Inventory Authorship (`§7.2`, `D6-OD-14`):** Engineering never authors or commits `config/d6/salvor-inventory.v1.json`. Only an allowlisted owner account (`GY_D6_APPROVER_ALLOWLIST`) may introduce it via a cryptographically verified commit touching **only** `config/d6/` files (or an exact-commit-SHA owner review approval).

## 2. Step-by-Step Owner Staging Procedure

### Step A — Emit Non-Authoritative Staging Templates Locally

```bash
bun run tools/d6-stage-owner-inputs.ts --emit-template /tmp/d6-b2-staging
```

This writes two local-only files (outside git):
- `/tmp/d6-b2-staging/salvor-inventory.v1.template.json` — strict `gy.d6-salvor-inventory.v1` schema with the verbatim `D6_COMPLETENESS_ATTESTATION_TEXT`.
- `/tmp/d6-b2-staging/d6.staging.env.template` — `GY_D6_*` env staging sheet pre-bound to `GY_D6_D5_ACCEPTANCE_REF="GY-D5-ACCEPTANCE-2026-12-16-49812064947"` and `GY_CLAIMS_ACTIONABILITY_GATE="off"`.

### Step B — Populate Owner-Supplied Values & Compute Canonical SHA-256 Digest

Edit your local copy of `salvor-inventory.v1.json` with:
- Real `scope` values (`cluster`, `pool_address`, `lp_mint`, `gravevault_program_id`, `expected_amm_program_id` — distinct 32-byte base58 IDs; `gravevault_program_id` must not be in `RETIRED_PROGRAM_IDS`).
- Real owner-attested `wallets` array (or `[]` if intentionally zero-coverage for v1).
- `approval_reference` pointing to an owner decision record in `GraveYield/salvor-bots` (`GY-D6-ODR-001`) that names `salvor-inventory.v1` version `1`.

Compute the canonical SHA-256 digest:

```bash
bun run tools/d6-stage-owner-inputs.ts --digest /tmp/d6-b2-staging/salvor-inventory.v1.json
```

Copy `canonicalDigest` into `GY_D6_INVENTORY_DIGEST` in your local staged env file, along with your owner-supplied `GY_D6_APPROVER_ALLOWLIST`, `GY_D6_INVENTORY_SCOPE_*`, and `GY_D6_RPC_PRIMARY_URL`.

### Step C — Validate Complete Staged Pair (Fail-Closed)

```bash
bun run tools/d6-stage-owner-inputs.ts --validate \
  /tmp/d6-b2-staging/salvor-inventory.v1.json \
  /tmp/d6-b2-staging/d6.staging.env
```

Validation exits `0` only when:
- `GY_CLAIMS_ACTIONABILITY_GATE` is `"off"` (or unset),
- `GY_D6_D5_ACCEPTANCE_REF` equals `GY-D5-ACCEPTANCE-2026-12-16-49812064947`,
- `salvor-inventory.v1.json` passes `parseInventoryDocument()` whole-document checks,
- `GY_D6_INVENTORY_DIGEST` equals the canonical SHA-256 digest,
- All `scope` fields match `GY_D6_*` and `GY_D6_INVENTORY_SCOPE_*`, and
- `loadD6ObservationConfig()` + `loadSuppressionVerificationConfig()` pass with zero errors.

### Step D — Owner-Verified Commit of `config/d6/salvor-inventory.v1.json`

Once validated:
1. Record `salvor-inventory.v1` version `1` and its canonical SHA-256 digest in `GraveYield/salvor-bots/docs/specs/D6_Owner_Decision_Record.md` (`GY-D6-ODR-001`).
2. Commit `config/d6/salvor-inventory.v1.json` to `GraveYield/graveyield-console` `main` using a **cryptographically verified owner commit** (GitHub web UI commit or GPG-signed commit by an account on `GY_D6_APPROVER_ALLOWLIST`) touching **only** `config/d6/`.
3. Load the staged `GY_D6_*` variables into your deployment environment secrets/config (never commit `.env` or RPC credentials to git), keeping `GY_CLAIMS_ACTIONABILITY_GATE="off"`.
