// Track 2 / B2 — Owner activation input staging & validation helper
// (GY-D6-SPEC-002 §7, §10.3–10.4, §11.5, §14.1, §20.1).
//
// Validates owner-supplied `salvor-inventory.v1.json` and staged `GY_D6_*`
// environment files against the canonical D6-0…D6-5 validators WITHOUT
// inventing addresses, keys, or secrets, and while enforcing:
//   - `GY_D6_D5_ACCEPTANCE_REF` bound to `GY-D5-ACCEPTANCE-2026-12-16-49812064947`
//   - `GY_CLAIMS_ACTIONABILITY_GATE` kept OFF (never "on" during staging)
//   - Zero retired GraveVault program IDs (`RETIRED_PROGRAM_IDS`)
//   - Exact scope binding between `salvor-inventory.v1.json` and `GY_D6_*`
//   - Exact canonical SHA-256 digest match against `GY_D6_INVENTORY_DIGEST`
//
// READ-ONLY: zero RPC calls, zero chain writes, zero secret logging.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import {
  D6_COMPLETENESS_ATTESTATION_TEXT,
  INVENTORY_SCHEMA_ID,
  parseInventoryDocument,
} from "../src/lib/gy/d6/inventory";
import { loadD6ObservationConfig } from "../src/lib/gy/d6/config";
import {
  D6_INVENTORY_DEFAULT_DECISION_RECORD_REPO,
  D6_INVENTORY_DEFAULT_FRESHNESS_DAYS,
  D6_INVENTORY_DEFAULT_PATH,
  D6_INVENTORY_DEFAULT_REPO,
  D6_INVENTORY_DEFAULT_STALE_POLICY,
  loadSuppressionVerificationConfig,
  type SuppressionLoadEnv,
} from "../src/lib/gy/d6/suppression";

/** Canonical D5 Operational Acceptance reference (OD-7 PR #173 3cbdf0a, 2026-12-16). */
export const CANONICAL_D5_ACCEPTANCE_REF = "GY-D5-ACCEPTANCE-2026-12-16-49812064947";

export interface B2StagingValidationResult {
  ok: boolean;
  canonicalDigest: string | null;
  walletCount: number | null;
  emptyWalletList: boolean | null;
  errors: string[];
  warnings: string[];
}

/** Parse a minimal KEY=VALUE dotenv file (ignores blank lines and `#` comments). */
export function parseDotEnv(raw: string): Record<string, string> {
  const env: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed === "" || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    let key = trimmed.slice(0, eq).trim();
    if (key.startsWith("export ")) {
      key = key.slice("export ".length).trim();
    }
    if (key === "") continue;
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
      (val.startsWith("'") && val.endsWith("'") && val.length >= 2)
    ) {
      val = val.slice(1, -1);
    }
    env[key] = val;
  }
  return env;
}

/**
 * Validate a staged `salvor-inventory.v1.json` string and a staged `GY_D6_*`
 * env record against Track 2 / B2 activation-staging invariants.
 */
export function validateStagedOwnerInputs(
  inventoryRaw: string,
  env: Record<string, string | undefined>,
): B2StagingValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // 1. Preserve GY_CLAIMS_ACTIONABILITY_GATE=off during Track 2 / B2 staging.
  //    Match canonical claimsGate.ts contract: only lowercase "off" (or unset/blank)
  //    is valid without triggering route-level misconfiguration warnings.
  const gateRaw = (env.GY_CLAIMS_ACTIONABILITY_GATE ?? "").trim();
  if (gateRaw !== "" && gateRaw !== "off") {
    errors.push(
      `GY_CLAIMS_ACTIONABILITY_GATE must remain lowercase "off" (or unset) during B2 staging — got ${JSON.stringify(env.GY_CLAIMS_ACTIONABILITY_GATE)}`,
    );
  }

  // 2. Bind GY_D6_D5_ACCEPTANCE_REF to the ratified D5 operational acceptance ref.
  if (env.GY_D6_D5_ACCEPTANCE_REF !== CANONICAL_D5_ACCEPTANCE_REF) {
    errors.push(
      `GY_D6_D5_ACCEPTANCE_REF must equal "${CANONICAL_D5_ACCEPTANCE_REF}" (got ${JSON.stringify(env.GY_D6_D5_ACCEPTANCE_REF ?? null)})`,
    );
  }

  // 3. Validate inventory document with the canonical D6-0 strict parser.
  const parsed = parseInventoryDocument(inventoryRaw);
  if (!parsed.ok) {
    errors.push(`inventory(${parsed.code}): ${parsed.message}`);
  } else if (parsed.emptyWalletList) {
    warnings.push(
      "inventory wallet list is empty (schema-valid, coverage zero — confirm this is intentional before owner commit)",
    );
  }

  // 4. Validate D6 observation env contract (cluster, program IDs, pool, LP mint, RPCs, D5 ref).
  const obsCfg = loadD6ObservationConfig(env);
  if (!obsCfg.ok) {
    for (const e of obsCfg.errors) {
      errors.push(`env(${e.variable}/${e.kind}): ${e.message}`);
    }
  } else if (obsCfg.config.providerIndependenceRef === null) {
    warnings.push(
      "GY_D6_PROVIDER_INDEPENDENCE_REF is unset (consistent with OD-2 UNVERIFIED / DR-008: secondary cannot contribute authoritative evidence)",
    );
  }

  // 5. Validate D6-5 suppression governance env contract.
  const supEnv: SuppressionLoadEnv = {
    GY_D6_APPROVER_ALLOWLIST: env.GY_D6_APPROVER_ALLOWLIST ?? null,
    GY_D6_INVENTORY_DIGEST: env.GY_D6_INVENTORY_DIGEST ?? null,
    GY_D6_INVENTORY_GITHUB_REPO: env.GY_D6_INVENTORY_GITHUB_REPO ?? null,
    GY_D6_INVENTORY_PATH: env.GY_D6_INVENTORY_PATH ?? null,
    GY_D6_INVENTORY_DECISION_RECORD_REPO: env.GY_D6_INVENTORY_DECISION_RECORD_REPO ?? null,
    GY_D6_INVENTORY_FRESHNESS_DAYS: env.GY_D6_INVENTORY_FRESHNESS_DAYS ?? null,
    GY_D6_INVENTORY_STALE_POLICY: env.GY_D6_INVENTORY_STALE_POLICY ?? null,
    GY_D6_INVENTORY_SCOPE_CLUSTER: env.GY_D6_INVENTORY_SCOPE_CLUSTER ?? null,
    GY_D6_INVENTORY_SCOPE_POOL_ADDRESS: env.GY_D6_INVENTORY_SCOPE_POOL_ADDRESS ?? null,
    GY_D6_INVENTORY_SCOPE_LP_MINT: env.GY_D6_INVENTORY_SCOPE_LP_MINT ?? null,
    GY_D6_INVENTORY_SCOPE_GRAVEVAULT_PROGRAM_ID: env.GY_D6_INVENTORY_SCOPE_GRAVEVAULT_PROGRAM_ID ?? null,
    GY_D6_INVENTORY_SCOPE_EXPECTED_AMM_PROGRAM_ID: env.GY_D6_INVENTORY_SCOPE_EXPECTED_AMM_PROGRAM_ID ?? null,
    GY_D6_INVENTORY_GITHUB_TOKEN: env.GY_D6_INVENTORY_GITHUB_TOKEN ?? null,
  };
  const supCfg = loadSuppressionVerificationConfig(supEnv);
  if (supCfg === null) {
    errors.push(
      "suppression governance env incomplete: set GY_D6_APPROVER_ALLOWLIST, GY_D6_INVENTORY_DIGEST, and GY_D6_INVENTORY_SCOPE_*",
    );
  } else {
    if (supCfg.approverAllowlist.length === 0) {
      errors.push("GY_D6_APPROVER_ALLOWLIST is empty (D6-OD-14 requires at least one owner GitHub login)");
    }
    if (supCfg.scope.cluster === "") {
      errors.push("GY_D6_INVENTORY_SCOPE_CLUSTER is required for §7.3/§10.4 scope binding");
    }
    if (supCfg.scope.poolAddress === "") {
      errors.push("GY_D6_INVENTORY_SCOPE_POOL_ADDRESS is required for §7.3/§10.4 scope binding");
    }
    if (supCfg.scope.lpMint === "") {
      errors.push("GY_D6_INVENTORY_SCOPE_LP_MINT is required for §7.3/§10.4 scope binding");
    }
    if (supCfg.scope.gravevaultProgramId === "") {
      errors.push("GY_D6_INVENTORY_SCOPE_GRAVEVAULT_PROGRAM_ID is required for §7.3/§10.4 scope binding");
    }
  }

  // 6. Cross-bind inventory canonical digest & scope against staged env (observation + suppression).
  if (parsed.ok) {
    const pinnedDigest = (env.GY_D6_INVENTORY_DIGEST ?? "").trim().toLowerCase();
    if (pinnedDigest !== parsed.digest) {
      errors.push(
        `GY_D6_INVENTORY_DIGEST mismatch: env has ${JSON.stringify(pinnedDigest || null)} but canonical inventory SHA-256 is ${parsed.digest}`,
      );
    }

    const s = parsed.doc.scope;

    if (obsCfg.ok) {
      const c = obsCfg.config;
      if (s.cluster !== c.cluster) {
        errors.push(`scope.cluster (${s.cluster}) !== GY_D6_CLUSTER (${c.cluster})`);
      }
      if (s.pool_address !== c.poolAddress) {
        errors.push(`scope.pool_address (${s.pool_address}) !== GY_D6_POOL_ADDRESS (${c.poolAddress})`);
      }
      if (s.lp_mint !== c.lpMint) {
        errors.push(`scope.lp_mint (${s.lp_mint}) !== GY_D6_LP_MINT (${c.lpMint})`);
      }
      if (s.gravevault_program_id !== c.gravevaultProgramId) {
        errors.push(
          `scope.gravevault_program_id (${s.gravevault_program_id}) !== GY_D6_GRAVEVAULT_PROGRAM_ID (${c.gravevaultProgramId})`,
        );
      }
      if (c.expectedAmmProgramId !== null && s.expected_amm_program_id !== c.expectedAmmProgramId) {
        errors.push(
          `scope.expected_amm_program_id (${s.expected_amm_program_id}) !== GY_D6_EXPECTED_AMM_PROGRAM_ID (${c.expectedAmmProgramId})`,
        );
      }
    }

    if (supCfg !== null) {
      const ss = supCfg.scope;
      if (ss.cluster !== "" && s.cluster !== ss.cluster) {
        errors.push(`scope.cluster (${s.cluster}) !== GY_D6_INVENTORY_SCOPE_CLUSTER (${ss.cluster})`);
      }
      if (ss.poolAddress !== "" && s.pool_address !== ss.poolAddress) {
        errors.push(`scope.pool_address (${s.pool_address}) !== GY_D6_INVENTORY_SCOPE_POOL_ADDRESS (${ss.poolAddress})`);
      }
      if (ss.lpMint !== "" && s.lp_mint !== ss.lpMint) {
        errors.push(`scope.lp_mint (${s.lp_mint}) !== GY_D6_INVENTORY_SCOPE_LP_MINT (${ss.lpMint})`);
      }
      if (ss.gravevaultProgramId !== "" && s.gravevault_program_id !== ss.gravevaultProgramId) {
        errors.push(
          `scope.gravevault_program_id (${s.gravevault_program_id}) !== GY_D6_INVENTORY_SCOPE_GRAVEVAULT_PROGRAM_ID (${ss.gravevaultProgramId})`,
        );
      }
      if (ss.expectedAmmProgramId !== null && s.expected_amm_program_id !== ss.expectedAmmProgramId) {
        errors.push(
          `scope.expected_amm_program_id (${s.expected_amm_program_id}) !== GY_D6_INVENTORY_SCOPE_EXPECTED_AMM_PROGRAM_ID (${ss.expectedAmmProgramId})`,
        );
      }
    }
  }

  return {
    ok: errors.length === 0,
    canonicalDigest: parsed.ok ? parsed.digest : null,
    walletCount: parsed.ok ? parsed.doc.wallets.length : null,
    emptyWalletList: parsed.ok ? parsed.emptyWalletList : null,
    errors,
    warnings,
  };
}

/** Emit non-authoritative owner staging templates (fail closed until filled by owner). */
export function emitStagingTemplates(outDir: string): {
  inventoryTemplatePath: string;
  envTemplatePath: string;
} {
  mkdirSync(outDir, { recursive: true });

  const inventoryTemplate = {
    schema: INVENTORY_SCHEMA_ID,
    version: 1,
    scope: {
      cluster: "<OWNER_SUPPLIED: devnet | testnet | mainnet-beta>",
      pool_address: "<OWNER_SUPPLIED_BASE58_32B_POOL_ADDRESS>",
      lp_mint: "<OWNER_SUPPLIED_BASE58_32B_LP_MINT>",
      gravevault_program_id: "<OWNER_SUPPLIED_BASE58_32B_GRAVEVAULT_PROGRAM_ID>",
      expected_amm_program_id: "<OWNER_SUPPLIED_BASE58_32B_AMM_PROGRAM_ID>",
    },
    wallets: [
      {
        wallet: "<OWNER_SUPPLIED_BASE58_32B_SALVOR_WALLET>",
        label: "salvor-primary-executor",
        role: "executor",
        added_in_version: 1,
        notes: "Owner-attested Salvor wallet (replace or set wallets: [] if zero wallets active)",
      },
    ],
    attestation: {
      text: D6_COMPLETENESS_ATTESTATION_TEXT,
      effective_date: new Date().toISOString().slice(0, 10),
    },
    approval_reference: "GY-D6-ODR-001",
  };

  const envTemplate = [
    "# Track 2 / B2 — Staged GY_D6_* Owner Activation Inputs",
    "# NON-AUTHORITATIVE TEMPLATE — fill all <OWNER_SUPPLIED_...> fields locally; NEVER commit secrets.",
    "#",
    "# Preserved invariants:",
    "#   - GY_CLAIMS_ACTIONABILITY_GATE stays OFF (never turned on by staging).",
    "#   - Stranded D-04 Salvor leaf invariant is untouched (Console suppression is route-side only).",
    "#   - OD-2 provider infrastructure independence remains UNVERIFIED (DR-008) until evidenced.",
    "",
    'GY_CLAIMS_ACTIONABILITY_GATE="off"',
    `GY_D6_D5_ACCEPTANCE_REF="${CANONICAL_D5_ACCEPTANCE_REF}"`,
    "",
    "# Cluster & program/pool scope (must match config/d6/salvor-inventory.v1.json scope)",
    'GY_D6_CLUSTER="<OWNER_SUPPLIED: devnet | testnet | mainnet-beta>"',
    'GY_D6_GRAVEVAULT_PROGRAM_ID="<OWNER_SUPPLIED_BASE58_32B_GRAVEVAULT_PROGRAM_ID>"',
    'GY_D6_EXPECTED_AMM_PROGRAM_ID="<OWNER_SUPPLIED_BASE58_32B_AMM_PROGRAM_ID>"',
    'GY_D6_POOL_ADDRESS="<OWNER_SUPPLIED_BASE58_32B_POOL_ADDRESS>"',
    'GY_D6_LP_MINT="<OWNER_SUPPLIED_BASE58_32B_LP_MINT>"',
    "",
    "# RPC endpoints (HTTPS only, no embedded credentials; secondary stays provisional while OD-2 is UNVERIFIED)",
    'GY_D6_RPC_PRIMARY_URL="<OWNER_SUPPLIED_HTTPS_RPC_URL>"',
    '#GY_D6_RPC_SECONDARY_URL=""',
    '#GY_D6_PROVIDER_INDEPENDENCE_REF=""',
    "",
    "# Inventory governance (D6-OD-1 / D6-OD-3 / D6-OD-14)",
    'GY_D6_APPROVER_ALLOWLIST="<OWNER_SUPPLIED_GITHUB_OWNER_LOGINS>"',
    'GY_D6_INVENTORY_DIGEST="<COMPUTED_CANONICAL_SHA256_FROM_STAGE_TOOL>"',
    `GY_D6_INVENTORY_GITHUB_REPO="${D6_INVENTORY_DEFAULT_REPO}"`,
    `GY_D6_INVENTORY_PATH="${D6_INVENTORY_DEFAULT_PATH}"`,
    `GY_D6_INVENTORY_DECISION_RECORD_REPO="${D6_INVENTORY_DEFAULT_DECISION_RECORD_REPO}"`,
    `GY_D6_INVENTORY_FRESHNESS_DAYS="${D6_INVENTORY_DEFAULT_FRESHNESS_DAYS}"`,
    `GY_D6_INVENTORY_STALE_POLICY="${D6_INVENTORY_DEFAULT_STALE_POLICY}"`,
    'GY_D6_INVENTORY_SCOPE_CLUSTER="<OWNER_SUPPLIED: devnet | testnet | mainnet-beta>"',
    'GY_D6_INVENTORY_SCOPE_POOL_ADDRESS="<OWNER_SUPPLIED_BASE58_32B_POOL_ADDRESS>"',
    'GY_D6_INVENTORY_SCOPE_LP_MINT="<OWNER_SUPPLIED_BASE58_32B_LP_MINT>"',
    'GY_D6_INVENTORY_SCOPE_GRAVEVAULT_PROGRAM_ID="<OWNER_SUPPLIED_BASE58_32B_GRAVEVAULT_PROGRAM_ID>"',
    'GY_D6_INVENTORY_SCOPE_EXPECTED_AMM_PROGRAM_ID="<OWNER_SUPPLIED_BASE58_32B_AMM_PROGRAM_ID>"',
    "",
    "# Operational database, scheduling & ack credentials (owner-supplied, fail closed when unset)",
    '#GY_D6_DATABASE_URL=""',
    '#GY_D6_CAPACITY_MAX_INVENTORY=""',
    'GY_D6_ON_DEMAND_DAILY_CAP="60"',
    '#GY_D6_COORDINATION_MODE=""',
    '#GY_D6_COORDINATION_REF=""',
    '#GY_D6_OPERATOR_ACK_TOKEN=""',
    '#GY_D6_HEALTH_WEBHOOK_URL=""',
    '#GY_D6_HEALTH_SECONDARY_URL=""',
    '#GY_D6_EVENT_DELIVERY_INDEPENDENCE_REF=""',
    '#GY_D6_HEALTH_PING_URL=""',
    "",
  ].join("\n");

  const inventoryTemplatePath = join(outDir, "salvor-inventory.v1.template.json");
  const envTemplatePath = join(outDir, "d6.staging.env.template");
  writeFileSync(inventoryTemplatePath, JSON.stringify(inventoryTemplate, null, 2) + "\n");
  writeFileSync(envTemplatePath, envTemplate, { mode: 0o600 });
  return { inventoryTemplatePath, envTemplatePath };
}

function runCli(): void {
  const [mode, arg1, arg2] = process.argv.slice(2);
  if (mode === "--emit-template" && arg1) {
    const out = emitStagingTemplates(arg1);
    console.log(JSON.stringify({ stage: "emit-template", ...out }, null, 2));
    return;
  }
  if (mode === "--digest" && arg1) {
    const raw = readFileSync(arg1, "utf8");
    const parsed = parseInventoryDocument(raw);
    if (!parsed.ok) {
      console.error(JSON.stringify(parsed, null, 2));
      process.exit(1);
    }
    console.log(
      JSON.stringify(
        {
          ok: true,
          version: parsed.doc.version,
          walletCount: parsed.doc.wallets.length,
          emptyWalletList: parsed.emptyWalletList,
          canonicalDigest: parsed.digest,
        },
        null,
        2,
      ),
    );
    return;
  }
  if (mode === "--validate" && arg1 && arg2) {
    const invRaw = readFileSync(arg1, "utf8");
    const envRaw = readFileSync(arg2, "utf8");
    const result = validateStagedOwnerInputs(invRaw, parseDotEnv(envRaw));
    console.log(JSON.stringify(result, null, 2));
    if (!result.ok) process.exit(1);
    return;
  }
  console.error(
    "Usage:\n" +
      "  bun run tools/d6-stage-owner-inputs.ts --emit-template <out-dir>\n" +
      "  bun run tools/d6-stage-owner-inputs.ts --digest <salvor-inventory.v1.json>\n" +
      "  bun run tools/d6-stage-owner-inputs.ts --validate <salvor-inventory.v1.json> <staged.env>",
  );
  process.exit(2);
}

if (import.meta.main) {
  runCli();
}
