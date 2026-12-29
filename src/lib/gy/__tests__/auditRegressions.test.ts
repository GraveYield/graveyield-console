import { describe, expect, test } from "bun:test";
import { Keypair } from "@solana/web3.js";
import { claimsBytesToPayload } from "../claimsSource";
import { resolveClaimsStablePointer } from "../claimsStablePointerResolver";
import { createGitHubOwnerCommitSource } from "../d6/ownerCommit";
import { deserializeClaimInstruction, GyTxPrepareError } from "../tx/prepare";

describe("security audit regressions", () => {
  test("GY-LOW-16: invalid UTF-8 bytes in claimsBytesToPayload return PARSE_FAILED envelope instead of throwing", () => {
    const badUtf8 = new Uint8Array([0xff, 0xfe, 0xfd]);
    const res = claimsBytesToPayload(badUtf8, {
      nowMs: 1_700_000_000_000,
      checkedAtUnixMs: 1_700_000_000_000,
      source: { kind: "url", uri: "https://example.invalid/dist.json" },
      maxAgeMs: 60_000,
    });
    expect(res.payload.artifactState).toBe("corrupt");
    expect(res.payload.reasonCode).toBe("PARSE_FAILED");
    expect(res.artifact).toBeNull();
  });

  test("GY-MED-10: claimsStablePointerResolver rejects traversal repo slugs", async () => {
    for (const badRepo of ["../evil", "owner/..", "./repo", "owner/repo/extra"]) {
      await expect(
        resolveClaimsStablePointer(
          { GY_CLAIMS_GITHUB_REPO: badRepo },
          { fetchImpl: (async () => new Response("{}", { status: 200 })) as unknown as typeof fetch },
        ),
      ).rejects.toThrow(/owner\/repo/);
    }
  });

  test("GY-LOW-13: ownerCommit rejects cross-origin Link rel=next pagination header", async () => {
    const fakeFetch = async () =>
      new Response(JSON.stringify([]), {
        status: 200,
        headers: {
          "content-type": "application/json",
          link: '<https://evil.example/steal-token>; rel="next"',
        },
      });
    const client = createGitHubOwnerCommitSource({
      repo: "GraveYield/graveyield-console",
      fetchImpl: fakeFetch as unknown as typeof fetch,
      token: "test-token-value",
    });
    await expect(client.listTouchingCommits("config/d6/salvor-inventory.json")).rejects.toThrow(
      /cross-origin|non-HTTPS/i,
    );
  });

  test("GY-LOW-17: deserializeClaimInstruction enforces expectedProgramId and expectedSigner", () => {
    const expectedProg = Keypair.generate().publicKey.toBase58();
    const wrongProg = Keypair.generate().publicKey.toBase58();
    const expectedSigner = Keypair.generate().publicKey.toBase58();
    const otherSigner = Keypair.generate().publicKey.toBase58();

    const ix = {
      programId: wrongProg,
      keys: [{ pubkey: otherSigner, isSigner: true, isWritable: true }],
      data: btoa("abc"),
    };

    expect(() =>
      deserializeClaimInstruction(ix, { expectedProgramId: expectedProg, expectedSigner }),
    ).toThrow(GyTxPrepareError);

    expect(() =>
      deserializeClaimInstruction(
        { ...ix, programId: expectedProg },
        { expectedProgramId: expectedProg, expectedSigner },
      ),
    ).toThrow(GyTxPrepareError);

    const ok = deserializeClaimInstruction(
      {
        programId: expectedProg,
        keys: [{ pubkey: expectedSigner, isSigner: true, isWritable: true }],
        data: btoa("abc"),
      },
      { expectedProgramId: expectedProg, expectedSigner },
    );
    expect(ok.programId.toBase58()).toBe(expectedProg);
  });
});
