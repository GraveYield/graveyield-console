// D6-2 — read-only RPC surface for the claim-observation service
// (GY-D6-SPEC-002 v1.16-draft §9.2, §9.3, §9.8, §16.1).
//
// The observation service never touches `sendTransaction`, airdrops, or any
// write method: the ONLY chain methods it can reach are the four read
// methods below, and the only supported commitment is `finalized` (§9.1 —
// D6-OD-4). The interface exists so tests can inject deterministic fakes
// (§9/§11: behavior testable without real provider credentials).
//
// The production adapter speaks raw JSON-RPC over an INJECTED fetch (the
// same pattern the console's claimsOnchain.ts already uses) instead of
// `@solana/web3.js` `Connection`: the vendored web3.js 1.x `Connection`
// exposes no context-slot-bearing `getMultipleAccounts`, and the batch
// `context.slot` is the consistency-bearing fact of the whole §9 contract
// (§9.2) — the adapter must record it per response, never synthesize it.
//
// Import boundary (§16.1): nothing in `src/lib/gy/d6/` may import the
// vendored `claimsInstructions` or `tx/*` modules; enforced by
// __tests__/d6ReadOnlyBoundary.test.ts.

import type { D6Cluster } from "./config";

/** The subset of account facts the observation service validates against. */
export interface D6AccountView {
  /** The on-chain `owner` program id (base58) — checked against GraveVault (§8.4 step 2). */
  owner: string;
  /** Raw account bytes — the SDK decoders validate discriminator + layout. */
  data: Uint8Array;
  lamports: number;
}

export type D6RpcFailureKind = "timeout" | "unavailable" | "malformed" | "stale";

/** A failed read is never a fact: failures carry their kind, nothing else. */
export class D6RpcError extends Error {
  readonly kind: D6RpcFailureKind;
  constructor(kind: D6RpcFailureKind, message: string) {
    super(message);
    this.name = "D6RpcError";
    this.kind = kind;
  }
}

export interface D6BatchResponse {
  /**
   * The single `context.slot` the provider served the WHOLE batch at
   * (§9.2: one request carries both required PDAs; the response returns one
   * context slot for the entire batch). Recorded per provider as the
   * observation's slot.
   */
  contextSlot: number;
  /** Same order as the requested keys; `null` = account not found (a legal absence). */
  values: Array<D6AccountView | null>;
}

export interface D6SingleResponse {
  contextSlot: number;
  account: D6AccountView | null;
}

/**
 * The exact read-only method contract (§16.1): `getGenesisHash`, `getSlot`,
 * `getMultipleAccounts`, `getAccountInfo` — nothing else exists on this
 * type, so the observation service structurally cannot issue a write.
 * Every account read is served at `finalized` commitment.
 */
export interface D6Rpc {
  getGenesisHash(): Promise<string>;
  /** `getSlot` at `finalized` — the run-start finalized-head probe (§9.3 Measurement 1). */
  getSlotFinalized(): Promise<number>;
  /**
   * `getMultipleAccounts` at `finalized` with `minContextSlot` set to the
   * SAME provider's probe (§9.3 Measurement 2). A provider answering below
   * the slot errors — surfaced as a `D6RpcError` and mapped to
   * `rpc-stale-context` by the observation service.
   */
  getMultipleAccountsFinalized(keys: string[], minContextSlot: number): Promise<D6BatchResponse>;
  /**
   * Single-account fallback read (§9.2 fallback: used ONLY when a provider
   * cannot serve both PDAs in one batch; the resulting evidence is
   * non-authoritative, `rpc-batch-unavailable`). `minContextSlot` is still
   * anchored to the same provider's probe when available.
   */
  getAccountFinalized(key: string, minContextSlot?: number): Promise<D6SingleResponse | null>;
}

type JsonRpcResponse = {
  result?: unknown;
  error?: { code?: number | string; message?: string };
  id?: number | string | null;
};

interface RpcAccountJson {
  owner: string;
  data: [string, string]; // [base64, encoding]
  lamports: number;
}

function decodeAccountJson(v: unknown): D6AccountView | null {
  if (v === null || v === undefined) return null;
  const a = v as RpcAccountJson;
  if (typeof a.owner !== "string" || !Array.isArray(a.data) || typeof a.data[0] !== "string") {
    throw new D6RpcError("malformed", "getMultipleAccounts value is not a well-formed account");
  }
  if (a.data[1] !== "base64") {
    throw new D6RpcError("malformed", `unexpected account encoding ${String(a.data[1])} (expected base64)`);
  }
  return {
    owner: a.owner,
    data: new Uint8Array(Buffer.from(a.data[0], "base64")),
    lamports: typeof a.lamports === "number" ? a.lamports : 0,
  };
}

interface SlotValue { context?: { slot?: unknown }; value?: unknown }

function assertSlot(res: JsonRpcResponse, minContextSlot?: number): { contextSlot: number; result: unknown } {
  if (res.error !== undefined && res.error !== null) {
    // A provider that cannot serve at/above minContextSlot answers with a
    // JSON-RPC error — the §9.2 contract, surfaced as an RPC failure (the
    // observation service maps it to `rpc-stale-context` by slot comparison;
    // an explicit minContextSlot error from the provider is also stale).
    const message = typeof res.error.message === "string" ? res.error.message : JSON.stringify(res.error);
    throw new D6RpcError("unavailable", `provider JSON-RPC error: ${message.slice(0, 200)}`);
  }
  const slotValue = res.result as SlotValue | undefined;
  const slot = slotValue?.context?.slot;
  if (typeof slot !== "number" || !Number.isInteger(slot) || slot < 0) {
    throw new D6RpcError("malformed", "response carries no usable context.slot — the serving point is not auditable");
  }
  if (minContextSlot !== undefined && slot < minContextSlot) {
    // §9.2 item 2 + §9.3 Measurement 2: the client re-checks on EVERY
    // response regardless of provider-side enforcement. A distinct "stale"
    // kind lets the observation service map this to `below_min_context` /
    // `rpc-stale-context` instead of a generic transport failure.
    throw new D6RpcError("stale", `served at slot ${slot} below minContextSlot ${minContextSlot}`);
  }
  return { contextSlot: slot, result: slotValue?.value };
}

async function jsonRpcPost(
  url: string,
  method: string,
  params: unknown[],
  fetchImpl: typeof fetch,
  timeoutMs: number,
): Promise<JsonRpcResponse> {
  let res: Response;
  try {
    res = await fetchImpl(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    if (e instanceof Error && (e.name === "AbortError" || e.name === "TimeoutError")) {
      throw new D6RpcError("timeout", `${method} timed out after ${timeoutMs}ms`);
    }
    throw new D6RpcError("unavailable", `${method} transport failure: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (!res.ok) {
    throw new D6RpcError("unavailable", `${method} answered HTTP ${res.status}`);
  }
  try {
    return (await res.json()) as JsonRpcResponse;
  } catch {
    throw new D6RpcError("malformed", `${method} response body is not valid JSON`);
  }
}

export interface HttpRpcAdapterOptions {
  /** Absolute HTTPS endpoint (config-validated: no credentials, no HTTP). */
  url: URL;
  fetchImpl?: typeof fetch;
  /** Per-request timeout (default 10 000 ms — mapped to `rpc-timeout`). */
  timeoutMs?: number;
}

/**
 * Production adapter: raw JSON-RPC over the injected fetch. Read methods
 * only; every account read is requested at `finalized` with `base64`
 * encoding, and every response's `context.slot` is validated before use.
 */
export function httpRpcAdapter(options: HttpRpcAdapterOptions): D6Rpc {
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 10_000;
  const url = options.url.toString();

  return {
    async getGenesisHash(): Promise<string> {
      const res = await jsonRpcPost(url, "getGenesisHash", [], fetchImpl, timeoutMs);
      if (res.error !== undefined && res.error !== null) {
        throw new D6RpcError("unavailable", `getGenesisHash JSON-RPC error: ${String(res.error.message ?? "").slice(0, 200)}`);
      }
      if (typeof res.result !== "string" || res.result.length === 0) {
        throw new D6RpcError("malformed", "getGenesisHash returned no hash string");
      }
      return res.result;
    },
    async getSlotFinalized(): Promise<number> {
      const res = await jsonRpcPost(url, "getSlot", [{ commitment: "finalized" }], fetchImpl, timeoutMs);
      if (res.error !== undefined && res.error !== null) {
        throw new D6RpcError("unavailable", `getSlot JSON-RPC error: ${String(res.error.message ?? "").slice(0, 200)}`);
      }
      if (typeof res.result !== "number" || !Number.isInteger(res.result) || res.result < 0) {
        throw new D6RpcError("malformed", "getSlot returned no usable slot number");
      }
      return res.result;
    },
    async getMultipleAccountsFinalized(keys: string[], minContextSlot: number): Promise<D6BatchResponse> {
      const res = await jsonRpcPost(
        url,
        "getMultipleAccounts",
        [keys, { commitment: "finalized", encoding: "base64", minContextSlot }],
        fetchImpl,
        timeoutMs,
      );
      const { contextSlot, result } = assertSlot(res, minContextSlot);
      if (!Array.isArray(result)) {
        throw new D6RpcError("malformed", "getMultipleAccounts returned a non-array value");
      }
      return { contextSlot, values: result.map(decodeAccountJson) };
    },
    async getAccountFinalized(key: string, minContextSlot?: number): Promise<D6SingleResponse | null> {
      // §9.2 fallback: forward minContextSlot to the provider when supplied
      // so the single read is anchored to the same provider's probe. The
      // client-side context-slot validation in assertSlot still applies on
      // every response, with or without the anchor.
      const options: Record<string, unknown> = { commitment: "finalized", encoding: "base64" };
      if (minContextSlot !== undefined) {
        options.minContextSlot = minContextSlot;
      }
      const res = await jsonRpcPost(url, "getAccountInfo", [key, options], fetchImpl, timeoutMs);
      const { contextSlot, result } = assertSlot(res, minContextSlot);
      if (result === null || result === undefined) return { contextSlot, account: null };
      const account = decodeAccountJson(result);
      if (account === null) return { contextSlot, account: null };
      return { contextSlot, account };
    },
  };
}

/**
 * Cluster the adapter may target — re-exported so callers cannot drift from
 * the genesis table's vocabulary.
 */
export type { D6Cluster };
