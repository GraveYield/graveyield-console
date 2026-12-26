import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  DEFAULT_CLAIMS_RPC_HOST,
  fetchClaimsEpoch,
  resolveClaimsRpcUrl,
  scrubRpcError,
} from "../claimsOnchain";
import { GET } from "@/app/api/gy/claims/route";

const ENV_KEYS = [
  "GY_CLAIMS_PATH",
  "GY_CLAIMS_URL",
  "GY_CLAIMS_GITHUB_REPO",
  "GY_CLAIMS_GITHUB_API_BASE",
  "GY_CLAIMS_GITHUB_ASSETS_BASE",
  "GY_CLAIMS_ACTIONABILITY_GATE",
  "GY_CLAIMS_RPC_HOST",
] as const;

const ORIGINAL_FETCH = globalThis.fetch;
let savedEnv: Partial<Record<(typeof ENV_KEYS)[number], string | undefined>> = {};

beforeEach(() => {
  savedEnv = {};
  for (const k of ENV_KEYS) {
    savedEnv[k] = process.env[k];
    delete process.env[k];
  }
});

afterEach(() => {
  globalThis.fetch = ORIGINAL_FETCH;
  for (const k of ENV_KEYS) {
    const v = savedEnv[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

const FALLBACK = {
  endpoint: `https://${DEFAULT_CLAIMS_RPC_HOST}`,
  rpcHost: DEFAULT_CLAIMS_RPC_HOST,
};

describe("resolveClaimsRpcUrl", () => {
  test("accepts loopback http:// URLs for local-fork testing", () => {
    expect(resolveClaimsRpcUrl("http://127.0.0.1:8899")).toEqual({
      endpoint: "http://127.0.0.1:8899",
      rpcHost: "127.0.0.1:8899",
    });
    expect(resolveClaimsRpcUrl("http://localhost:8899/")).toEqual({
      endpoint: "http://localhost:8899",
      rpcHost: "localhost:8899",
    });
    expect(resolveClaimsRpcUrl("http://[::1]:8899")).toEqual({
      endpoint: "http://[::1]:8899",
      rpcHost: "[::1]:8899",
    });
  });

  test("accepts https:// URLs without userinfo and strips path/query from rpcHost", () => {
    expect(resolveClaimsRpcUrl("https://custom.rpc.example:8443/v1?api-key=SECRET")).toEqual({
      endpoint: "https://custom.rpc.example:8443/v1?api-key=SECRET",
      rpcHost: "custom.rpc.example:8443",
    });
  });

  test("rejects embedded userinfo credentials (Node WHATWG fetch throws and leaks them)", () => {
    expect(
      resolveClaimsRpcUrl("https://user:pass@custom.rpc.example:8443/v1?api-key=SECRET"),
    ).toEqual(FALLBACK);
    expect(resolveClaimsRpcUrl("http://user:pass@127.0.0.1:8899")).toEqual(FALLBACK);
    expect(resolveClaimsRpcUrl("http://user@127.0.0.1:8899")).toEqual(FALLBACK);
    expect(resolveClaimsRpcUrl("http://:pass@127.0.0.1:8899")).toEqual(FALLBACK);
  });

  test("preserves bare host[:port] legacy behavior as https://", () => {
    expect(resolveClaimsRpcUrl("api.devnet.solana.com")).toEqual({
      endpoint: "https://api.devnet.solana.com",
      rpcHost: "api.devnet.solana.com",
    });
    expect(resolveClaimsRpcUrl("rpc.example.invalid:8443")).toEqual({
      endpoint: "https://rpc.example.invalid:8443",
      rpcHost: "rpc.example.invalid:8443",
    });
  });

  test("fails closed on non-loopback http://, SSRF bypasses, and invalid schemes", () => {
    const rejected = [
      "http://api.mainnet-beta.solana.com",
      "http://evil.example:8899",
      "http://127.0.0.1.evil.com:8899",
      "http://localhost.evil.com:8899",
      "http://169.254.169.254/latest/meta-data",
      "http://0.0.0.0:8899",
      "http://[::ffff:127.0.0.1]:8899",
      "http://127.0.0.1@evil.com:8899",
      "ws://127.0.0.1:8900",
      "ftp://127.0.0.1:8899",
      "javascript:alert(1)",
      "file:///etc/passwd",
      "//127.0.0.1:8899",
      "",
      "   ",
    ];
    for (const input of rejected) {
      expect(resolveClaimsRpcUrl(input)).toEqual(FALLBACK);
    }
  });
});

describe("scrubRpcError", () => {
  test("strips exact endpoint, prefix-extended URLs, trailing slashes, and arbitrary URL secrets", () => {
    const endpoint = "https://rpc.example.com/v1?api-key=SUPERSECRET";
    const err = new TypeError(`fetch failed for ${endpoint} and https://u:p@other.rpc.io/k?t=TOK`);
    const scrubbed = scrubRpcError(err, endpoint);
    expect(scrubbed).not.toContain("SUPERSECRET");
    expect(scrubbed).not.toContain("TOK");
    expect(scrubbed).not.toContain("u:p");
    expect(scrubbed).toContain("[rpc-endpoint]");
    expect(scrubbed).toContain("other.rpc.io");

    // Prefix-extended and trailing-slash mismatches must NOT leak suffix secrets.
    const prefixCases: Array<[string, string, string]> = [
      ["https://rpc.example.com/v1/SECRET_KEY?api-key=TOPSECRET", "https://rpc.example.com", "TOPSECRET"],
      ["https://rpc.example.com/v1/?api-key=SLASHSECRET", "https://rpc.example.com/v1", "SLASHSECRET"],
      ["https://rpc.example.com/v1?api-key=TOPSECRET&extra=LEAK", "https://rpc.example.com/v1", "LEAK"],
      ["http://127.0.0.1:8899/token/LOCALSECRET", "http://127.0.0.1:8899", "LOCALSECRET"],
    ];
    for (const [seen, ep, secret] of prefixCases) {
      const out = scrubRpcError(new TypeError(`fetch failed for ${seen}`), ep);
      expect(out).not.toContain(secret);
      expect(out).not.toContain("?");
      expect(out).not.toContain("SECRET");
    }
  });
});

describe("fetchClaimsEpoch", () => {
  test("decodes standard Solana JSON-RPC { result: { epoch, slotsInEpoch } }", async () => {
    let seenUrl = "";
    globalThis.fetch = (async (input: string | URL | Request) => {
      seenUrl = String(input);
      return new Response(
        JSON.stringify({ jsonrpc: "2.0", id: 1, result: { epoch: 4, slotsInEpoch: 32 } }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }) as unknown as typeof fetch;
    const info = await fetchClaimsEpoch("http://127.0.0.1:8899");
    expect(seenUrl).toBe("http://127.0.0.1:8899");
    expect(info).toEqual({ epoch: 4, slotsInEpoch: 32 });
  });

  test("remains compatible with legacy { result: { value: { epoch, slotsInEpoch } } }", async () => {
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          result: { value: { epoch: 1122, slotsInEpoch: 432000 } },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      )) as unknown as typeof fetch;
    const info = await fetchClaimsEpoch("rpc.example.invalid");
    expect(info).toEqual({ epoch: 1122, slotsInEpoch: 432000 });
  });

  test("rejects malformed, negative, zero-slot, HTTP error, json.error+result, and mixed payloads", async () => {
    const payloads = [
      { status: 500, body: "boom" },
      { status: 200, body: JSON.stringify({ jsonrpc: "2.0", id: 1, error: { code: -32000 } }) },
      {
        status: 200,
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          error: { code: -32000, message: "err" },
          result: { epoch: 5, slotsInEpoch: 32 },
        }),
      },
      { status: 200, body: JSON.stringify({ result: { epoch: -1, slotsInEpoch: 32 } }) },
      { status: 200, body: JSON.stringify({ result: { epoch: 1.5, slotsInEpoch: 32 } }) },
      { status: 200, body: JSON.stringify({ result: { epoch: 1, slotsInEpoch: 0 } }) },
      { status: 200, body: JSON.stringify({ result: { epoch: "1", slotsInEpoch: 32 } }) },
      { status: 200, body: JSON.stringify({ result: null }) },
      // Mixed flat + legacy must NOT combine fields from two shapes.
      { status: 200, body: JSON.stringify({ result: { epoch: 5, value: { slotsInEpoch: 32 } } }) },
    ];
    for (const p of payloads) {
      globalThis.fetch = (async () =>
        new Response(p.body, {
          status: p.status,
          headers: { "content-type": "application/json" },
        })) as unknown as typeof fetch;
      expect(await fetchClaimsEpoch("http://127.0.0.1:8899")).toBeNull();
    }
  });
});

describe("/api/gy/claims loopback mock base overrides", () => {
  test("forwards loopback http:// GY_CLAIMS_GITHUB_API_BASE and GY_CLAIMS_GITHUB_ASSETS_BASE", async () => {
    process.env.GY_CLAIMS_GITHUB_REPO = "GraveYield/local-fork-e2e";
    process.env.GY_CLAIMS_GITHUB_API_BASE = "http://127.0.0.1:18080";
    process.env.GY_CLAIMS_GITHUB_ASSETS_BASE = "http://127.0.0.1:18081";
    const urls: string[] = [];
    globalThis.fetch = (async (input: string | URL | Request) => {
      const u = String(input);
      urls.push(u);
      if (u.includes("/git/ref/tags/claims-artifact-prod")) {
        return new Response(JSON.stringify({ object: { sha: "a".repeat(40), type: "tag" } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (u.includes("/git/tags/")) {
        return new Response(
          JSON.stringify({
            message: JSON.stringify({
              pointerSchema: "graveyield.claims-artifact-stable-pointer.v1",
              stableRef: "claims-artifact-prod",
              versionedTag: "claims-artifact-prod-20261226T000000Z-000000000000",
              sourceCommit: "0".repeat(40),
              publishedAtUnixMs: Date.now(),
              artifact: { name: "claims-artifact.json", sha256: "b".repeat(64), byteLength: 2 },
              manifest: { name: "claims-artifact-manifest.json", sha256: "c".repeat(64), byteLength: 2 },
              checksum: { name: "claims-artifact.sha256", sha256: "d".repeat(64), byteLength: 2 },
              artifactSchemaVersion: 2,
              pool: "11111111111111111111111111111111",
              lpMint: "11111111111111111111111111111111",
              snapshotSlot: 1,
              merkleRoot: "e".repeat(64),
              producer: { identity: "test", version: "0.0.0" },
              previousVersionedTag: null,
              previousTagObjectSha: null,
            }),
            object: { sha: "0".repeat(40), type: "commit" },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response("not found", { status: 404 });
    }) as unknown as typeof fetch;
    const res = await GET(new Request("http://127.0.0.1:3000/api/gy/claims"));
    expect(res.status).toBe(200);
    expect(urls[0]).toBe(
      "http://127.0.0.1:18080/repos/GraveYield/local-fork-e2e/git/ref/tags/claims-artifact-prod",
    );
    expect(urls.some((u) => u.startsWith("http://127.0.0.1:18081/GraveYield/local-fork-e2e/releases/download/"))).toBe(
      true,
    );
  });

  test("rejects non-loopback, https://, userinfo, path, query, fragment, and SSRF base overrides for both API and assets", async () => {
    const rejected = [
      "http://evil.example:18080",
      "https://127.0.0.1:18080",
      "https://evil.example",
      "http://127.0.0.1:18080/prefix",
      "http://127.0.0.1:18080?x=1",
      "http://127.0.0.1:18080#frag",
      "http://user@127.0.0.1:18080",
      "http://:pass@127.0.0.1:18080",
      "http://user:pass@127.0.0.1:18080",
      "http://127.0.0.1.evil.com:18080",
      "http://localhost.evil.com:18080",
      "http://169.254.169.254:18080",
      "http://0.0.0.0:18080",
      "http://[::ffff:127.0.0.1]:18080",
    ];
    for (const bad of rejected) {
      process.env.GY_CLAIMS_GITHUB_REPO = "GraveYield/local-fork-e2e";
      process.env.GY_CLAIMS_GITHUB_API_BASE = bad;
      process.env.GY_CLAIMS_GITHUB_ASSETS_BASE = bad;
      const urls: string[] = [];
      globalThis.fetch = (async (input: string | URL | Request) => {
        const u = String(input);
        urls.push(u);
        if (u.includes("/git/ref/tags/claims-artifact-prod")) {
          return new Response(JSON.stringify({ object: { sha: "a".repeat(40), type: "tag" } }), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }
        if (u.includes("/git/tags/")) {
          return new Response(
            JSON.stringify({
              message: JSON.stringify({
                pointerSchema: "graveyield.claims-artifact-stable-pointer.v1",
                stableRef: "claims-artifact-prod",
                versionedTag: "claims-artifact-prod-20261226T000000Z-000000000000",
                sourceCommit: "0".repeat(40),
                publishedAtUnixMs: Date.now(),
                artifact: { name: "claims-artifact.json", sha256: "b".repeat(64), byteLength: 2 },
                manifest: { name: "claims-artifact-manifest.json", sha256: "c".repeat(64), byteLength: 2 },
                checksum: { name: "claims-artifact.sha256", sha256: "d".repeat(64), byteLength: 2 },
                artifactSchemaVersion: 2,
                pool: "11111111111111111111111111111111",
                lpMint: "11111111111111111111111111111111",
                snapshotSlot: 1,
                merkleRoot: "e".repeat(64),
                producer: { identity: "test", version: "0.0.0" },
                previousVersionedTag: null,
                previousTagObjectSha: null,
              }),
              object: { sha: "0".repeat(40), type: "commit" },
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        return new Response("not found", { status: 404 });
      }) as unknown as typeof fetch;
      const res = await GET(new Request("http://127.0.0.1:3000/api/gy/claims"));
      expect(res.status).toBe(200);
      expect(urls[0]).toBe(
        "https://api.github.com/repos/GraveYield/local-fork-e2e/git/ref/tags/claims-artifact-prod",
      );
      expect(
        urls.some((u) => u.startsWith("https://github.com/GraveYield/local-fork-e2e/releases/download/")),
      ).toBe(true);
    }
  });
});
