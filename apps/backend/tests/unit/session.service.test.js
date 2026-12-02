
import {
  describe,
  test,
  expect,
  jest,
  beforeEach,
} from "@jest/globals";

import { createSession } from "../../src/services/session.service.js";
import { hashToken } from "../../src/utils/tokens.js";
import { decryptProviderToken } from "../../src/utils/token-encryption.js";

describe("createSession", () => {
  let prismaClient;

  const now = new Date("2026-11-27T10:00:00.000Z");

  const activeUser = {
    id: "11111111-1111-4111-8111-111111111111",
    accountStatus: "active",
  };

  const createdSession = {
    id: "22222222-2222-4222-8222-222222222222",
    userId: activeUser.id,
    createdAt: now,
    lastSeenAt: now,
    idleExpiresAt: new Date(now.getTime() + 30 * 60 * 1000),
    absoluteExpiresAt: new Date(now.getTime() + 8 * 60 * 60 * 1000),
  };

  beforeEach(() => {
    prismaClient = {
      user: {
        findUnique: jest.fn().mockResolvedValue(activeUser),
      },
      session: {
        create: jest.fn().mockResolvedValue(createdSession),
      },
    };
  });

  test("creates a session for an active user", async () => {
    const result = await createSession({
      userId: activeUser.id,
      prismaClient,
      now,
    });

    expect(result.session).toEqual(createdSession);
    expect(result.sessionToken).toBeTruthy();
    expect(result.csrfToken).toBeTruthy();

    expect(result.sessionToken).not.toBe(result.csrfToken);

    expect(prismaClient.user.findUnique).toHaveBeenCalledWith({
      where: { id: activeUser.id },
      select: {
        id: true,
        accountStatus: true,
      },
    });

    expect(prismaClient.session.create).toHaveBeenCalledTimes(1);
  });

  test("stores token hashes instead of raw tokens", async () => {
    const result = await createSession({
      userId: activeUser.id,
      prismaClient,
      now,
    });

    const createCall = prismaClient.session.create.mock.calls[0][0];

    expect(createCall.data.sessionTokenHash).toBe(
      hashToken(result.sessionToken),
    );

    expect(createCall.data.csrfTokenHash).toBe(
      hashToken(result.csrfToken),
    );

    expect(createCall.data.sessionTokenHash).not.toBe(
      result.sessionToken,
    );

    expect(createCall.data.csrfTokenHash).not.toBe(
      result.csrfToken,
    );

    expect(result.session).not.toHaveProperty("sessionTokenHash");
    expect(result.session).not.toHaveProperty("csrfTokenHash");
  });

  test("sets the correct idle and absolute expiry times", async () => {
    await createSession({
      userId: activeUser.id,
      prismaClient,
      now,
    });

    const createCall = prismaClient.session.create.mock.calls[0][0];

    expect(createCall.data.idleExpiresAt).toEqual(
      new Date(now.getTime() + 30 * 60 * 1000),
    );

    expect(createCall.data.absoluteExpiresAt).toEqual(
      new Date(now.getTime() + 8 * 60 * 60 * 1000),
    );
  });

  test("rejects a user who does not exist", async () => {
    prismaClient.user.findUnique.mockResolvedValue(null);

    await expect(
      createSession({
        userId: activeUser.id,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: "USER_NOT_FOUND",
    });

    expect(prismaClient.session.create).not.toHaveBeenCalled();
  });

  test("rejects an inactive user", async () => {
    prismaClient.user.findUnique.mockResolvedValue({
      ...activeUser,
      accountStatus: "disabled",
    });

    await expect(
      createSession({
        userId: activeUser.id,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 403,
      code: "USER_NOT_ACTIVE",
    });

    expect(prismaClient.session.create).not.toHaveBeenCalled();
  });

  test("rejects an empty user ID", async () => {
    await expect(
      createSession({
        userId: "",
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: "INVALID_USER_ID",
    });

    expect(prismaClient.user.findUnique).not.toHaveBeenCalled();
  });

  test("rejects an invalid timestamp", async () => {
    await expect(
      createSession({
        userId: activeUser.id,
        prismaClient,
        now: new Date("invalid"),
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: "INVALID_TIMESTAMP",
    });

    expect(prismaClient.user.findUnique).not.toHaveBeenCalled();
  });

  test("encrypts provider tokens before database storage", async () => {
    const providerTokens = {
      access_token: "test-access-token",
      refresh_token: "test-refresh-token",
      token_type: "Bearer",
    };

    await createSession({
      userId: activeUser.id,
      providerTokens,
      prismaClient,
      now,
    });

    const createCall = prismaClient.session.create.mock.calls[0][0];

    const encryptedTokens = createCall.data.encryptedProviderTokens;

    expect(encryptedTokens).toBeTruthy();
    expect(encryptedTokens).toMatch(/^v1\./);
    expect(encryptedTokens).not.toContain("test-refresh-token");

    expect(JSON.parse(decryptProviderToken(encryptedTokens))).toEqual(
      providerTokens,
    );
  });

  test("does not return provider credentials to the caller", async () => {
    const providerTokens = {
      access_token: "private-access-token",
      refresh_token: "private-refresh-token",
    };

    const result = await createSession({
      userId: activeUser.id,
      providerTokens,
      prismaClient,
      now,
    });

    expect(result).not.toHaveProperty("providerTokens");
    expect(result.session).not.toHaveProperty("encryptedProviderTokens");

    expect(JSON.stringify(result)).not.toContain("private-access-token");
    expect(JSON.stringify(result)).not.toContain("private-refresh-token");
  });

  test("stores null when provider tokens are not supplied", async () => {
    await createSession({
      userId: activeUser.id,
      prismaClient,
      now,
    });

    const createCall = prismaClient.session.create.mock.calls[0][0];

    expect(createCall.data.encryptedProviderTokens).toBeNull();
  });

  test("rejects array values as provider tokens", async () => {
    await expect(
      createSession({
        userId: activeUser.id,
        providerTokens: ["invalid-token-data"],
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: "INVALID_PROVIDER_TOKENS",
    });

    expect(prismaClient.session.create).not.toHaveBeenCalled();
  });
});
