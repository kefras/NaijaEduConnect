
import {
  describe,
  test,
  expect,
  jest,
  beforeEach,
} from "@jest/globals";

import {
  createAuthTransaction,
  consumeAuthTransaction,
} from "../../src/services/auth-transaction.service.js";

import { hashToken } from "../../src/utils/tokens.js";
import { decryptProviderToken } from "../../src/utils/token-encryption.js";

describe("Authentication transaction service", () => {
  let prismaClient;

  const now = new Date("2026-12-03T12:00:00.000Z");

  const browserBinding = "test-browser-binding";
  const codeVerifier = "a".repeat(64);

  beforeEach(() => {
    prismaClient = {
      authTransaction: {
        create: jest.fn().mockResolvedValue({ id: "transaction-1" }),
        findUnique: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
  });

  test("creates a secure authentication transaction", async () => {
    const result = await createAuthTransaction({
      browserBinding,
      codeVerifier,
      prismaClient,
      now,
    });

    expect(result.state).toBeTruthy();
    expect(result.nonce).toBeTruthy();
    expect(result.state).not.toBe(result.nonce);

    expect(result.expiresAt).toEqual(
      new Date(now.getTime() + 5 * 60 * 1000),
    );

    expect(prismaClient.authTransaction.create).toHaveBeenCalledTimes(1);
  });

  test("stores hashes rather than raw state and nonce", async () => {
    const result = await createAuthTransaction({
      browserBinding,
      codeVerifier,
      prismaClient,
      now,
    });

    const stored = prismaClient.authTransaction.create.mock.calls[0][0]
      .data;

    expect(stored.stateHash).toBe(hashToken(result.state));
    expect(stored.nonceHash).toBe(hashToken(result.nonce));

    expect(stored.stateHash).not.toBe(result.state);
    expect(stored.nonceHash).not.toBe(result.nonce);
  });

  test("encrypts the PKCE verifier before storage", async () => {
    await createAuthTransaction({
      browserBinding,
      codeVerifier,
      prismaClient,
      now,
    });

    const stored = prismaClient.authTransaction.create.mock.calls[0][0]
      .data;

    expect(stored.encryptedCodeVerifier).toMatch(/^v1\./);

    expect(
      decryptProviderToken(stored.encryptedCodeVerifier),
    ).toBe(codeVerifier);

    expect(stored.encryptedCodeVerifier).not.toContain(codeVerifier);
  });

  test("encrypts the nonce before storage", async () => {
    const result = await createAuthTransaction({
      browserBinding,
      codeVerifier,
      prismaClient,
      now,
    });

    const stored = prismaClient.authTransaction.create.mock.calls[0][0]
      .data;

    expect(stored.encryptedNonce).toMatch(/^v1\./);

    expect(
      decryptProviderToken(stored.encryptedNonce),
    ).toBe(result.nonce);

    expect(stored.encryptedNonce).not.toContain(result.nonce);
  });

  test("rejects an empty browser binding", async () => {
    await expect(
      createAuthTransaction({
        browserBinding: "",
        codeVerifier,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      code: "INVALID_BROWSER_BINDING",
    });

    expect(prismaClient.authTransaction.create).not.toHaveBeenCalled();
  });

  test("rejects an invalid PKCE verifier", async () => {
    await expect(
      createAuthTransaction({
        browserBinding,
        codeVerifier: "short",
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      code: "INVALID_CODE_VERIFIER",
    });
  });

  test("rejects an invalid timestamp", async () => {
    await expect(
      createAuthTransaction({
        browserBinding,
        codeVerifier,
        prismaClient,
        now: new Date("invalid"),
      }),
    ).rejects.toMatchObject({
      code: "INVALID_TIMESTAMP",
    });
  });

  test("consumes a valid authentication transaction", async () => {
    const created = await createAuthTransaction({
      browserBinding,
      codeVerifier,
      prismaClient,
      now,
    });

    const stored = prismaClient.authTransaction.create.mock.calls[0][0]
      .data;

    prismaClient.authTransaction.findUnique.mockResolvedValue({
      id: "transaction-1",
      nonceHash: stored.nonceHash,
      encryptedNonce: stored.encryptedNonce,
      browserBindingHash: stored.browserBindingHash,
      encryptedCodeVerifier: stored.encryptedCodeVerifier,
      expiresAt: stored.expiresAt,
      consumedAt: null,
    });

    const result = await consumeAuthTransaction({
      state: created.state,
      browserBinding,
      prismaClient,
      now,
    });

    expect(result.codeVerifier).toBe(codeVerifier);
    expect(result.nonce).toBe(created.nonce);
    expect(result.nonceHash).toBe(stored.nonceHash);

    expect(prismaClient.authTransaction.updateMany).toHaveBeenCalledWith({
      where: {
        id: "transaction-1",
        consumedAt: null,
        expiresAt: { gt: now },
      },
      data: {
        consumedAt: now,
      },
    });
  });

  test("rejects a missing transaction", async () => {
    prismaClient.authTransaction.findUnique.mockResolvedValue(null);

    const result = await consumeAuthTransaction({
      state: "unknown-state",
      browserBinding,
      prismaClient,
      now,
    });

    expect(result).toBeNull();
    expect(prismaClient.authTransaction.updateMany).not.toHaveBeenCalled();
  });

  test("rejects a mismatched browser binding", async () => {
    prismaClient.authTransaction.findUnique.mockResolvedValue({
      id: "transaction-1",
      browserBindingHash: hashToken("another-browser"),
    });

    const result = await consumeAuthTransaction({
      state: "test-state",
      browserBinding,
      prismaClient,
      now,
    });

    expect(result).toBeNull();
    expect(prismaClient.authTransaction.updateMany).not.toHaveBeenCalled();
  });

  test("rejects an already consumed transaction", async () => {
    prismaClient.authTransaction.findUnique.mockResolvedValue({
      id: "transaction-1",
      browserBindingHash: hashToken(browserBinding),
      expiresAt: new Date(now.getTime() + 60_000),
    });

    prismaClient.authTransaction.updateMany.mockResolvedValue({
      count: 0,
    });

    const result = await consumeAuthTransaction({
      state: "test-state",
      browserBinding,
      prismaClient,
      now,
    });

    expect(result).toBeNull();
  });

  test("rejects an expired transaction", async () => {
    prismaClient.authTransaction.findUnique.mockResolvedValue({
      id: "transaction-1",
      browserBindingHash: hashToken(browserBinding),
      expiresAt: new Date(now.getTime() - 1000),
    });

    prismaClient.authTransaction.updateMany.mockResolvedValue({
      count: 0,
    });

    const result = await consumeAuthTransaction({
      state: "test-state",
      browserBinding,
      prismaClient,
      now,
    });

    expect(result).toBeNull();
  });

  test("rejects missing callback values", async () => {
    const result = await consumeAuthTransaction({
      state: "",
      browserBinding,
      prismaClient,
      now,
    });

    expect(result).toBeNull();
    expect(prismaClient.authTransaction.findUnique).not.toHaveBeenCalled();
  });
});
