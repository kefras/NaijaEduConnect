
import {
  describe,
  test,
  expect,
  jest,
  beforeEach,
} from "@jest/globals";

import { logoutSession } from "../../src/services/logout.service.js";

import {
  encryptProviderToken,
  decryptProviderToken,
} from "../../src/utils/token-encryption.js";

describe("logoutSession", () => {
  let prismaClient;
  let tx;

  const now = new Date("2026-12-02T10:00:00.000Z");

  const session = {
    id: "22222222-2222-4222-8222-222222222222",
    encryptedProviderTokens: encryptProviderToken(
      JSON.stringify({
        access_token: "test-access-token",
        refresh_token: "test-refresh-token",
      }),
    ),
    revokedAt: null,
    idleExpiresAt: new Date(now.getTime() + 30 * 60 * 1000),
    absoluteExpiresAt: new Date(now.getTime() + 8 * 60 * 60 * 1000),
    user: {
      accountStatus: "active",
    },
  };

  beforeEach(() => {
    tx = {
      session: {
        findUnique: jest.fn().mockResolvedValue(session),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      providerRevocationJob: {
        create: jest.fn().mockResolvedValue({
          id: "33333333-3333-4333-8333-333333333333",
          status: "pending",
        }),
      },
    };

    prismaClient = {
      $transaction: jest.fn(async (callback) => callback(tx)),
    };
  });

  test("revokes a valid session and creates a revocation job", async () => {
    const result = await logoutSession({
      sessionId: session.id,
      prismaClient,
      now,
    });

    expect(result.sessionId).toBe(session.id);
    expect(result.revokedAt).toEqual(now);

    expect(result.providerRevocation.status).toBe("pending");

    expect(tx.session.updateMany).toHaveBeenCalledWith({
      where: {
        id: session.id,
        revokedAt: null,
        idleExpiresAt: { gt: now },
        absoluteExpiresAt: { gt: now },
      },
      data: {
        revokedAt: now,
      },
    });

    expect(tx.providerRevocationJob.create).toHaveBeenCalledTimes(1);
  });

  test("stores the refresh token encrypted separately", async () => {
    await logoutSession({
      sessionId: session.id,
      prismaClient,
      now,
    });

    const createCall =
      tx.providerRevocationJob.create.mock.calls[0][0];

    const encryptedRefreshToken =
      createCall.data.encryptedRefreshToken;

    expect(encryptedRefreshToken).toMatch(/^v1\./);

    expect(encryptedRefreshToken).not.toContain(
      "test-refresh-token",
    );

    expect(decryptProviderToken(encryptedRefreshToken)).toBe(
      "test-refresh-token",
    );
  });

  test("creates a succeeded job when no provider refresh token exists", async () => {
    tx.session.findUnique.mockResolvedValue({
      ...session,
      encryptedProviderTokens: null,
    });

    tx.providerRevocationJob.create.mockResolvedValue({
      id: "33333333-3333-4333-8333-333333333333",
      status: "succeeded",
    });

    const result = await logoutSession({
      sessionId: session.id,
      prismaClient,
      now,
    });

    const createCall =
      tx.providerRevocationJob.create.mock.calls[0][0];

    expect(createCall.data.encryptedRefreshToken).toBeNull();
    expect(createCall.data.status).toBe("succeeded");
    expect(result.providerRevocation.status).toBe("succeeded");
  });

  test("rejects an invalid or expired session", async () => {
    tx.session.findUnique.mockResolvedValue({
      ...session,
      revokedAt: now,
    });

    await expect(
      logoutSession({
        sessionId: session.id,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 401,
      code: "INVALID_SESSION",
    });

    expect(tx.session.updateMany).not.toHaveBeenCalled();
    expect(tx.providerRevocationJob.create).not.toHaveBeenCalled();
  });

  test("rejects a session belonging to a disabled user", async () => {
    tx.session.findUnique.mockResolvedValue({
      ...session,
      user: {
        accountStatus: "disabled",
      },
    });

    await expect(
      logoutSession({
        sessionId: session.id,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 401,
      code: "INVALID_SESSION",
    });

    expect(tx.providerRevocationJob.create).not.toHaveBeenCalled();
  });

  test("rejects when the conditional revocation update affects no session", async () => {
    tx.session.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      logoutSession({
        sessionId: session.id,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 401,
      code: "INVALID_SESSION",
    });

    expect(tx.providerRevocationJob.create).not.toHaveBeenCalled();
  });

  test("rejects an empty session ID", async () => {
    await expect(
      logoutSession({
        sessionId: "",
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: "INVALID_SESSION_ID",
    });

    expect(prismaClient.$transaction).not.toHaveBeenCalled();
  });

  test("rejects an invalid timestamp", async () => {
    await expect(
      logoutSession({
        sessionId: session.id,
        prismaClient,
        now: new Date("invalid"),
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: "INVALID_TIMESTAMP",
    });

    expect(prismaClient.$transaction).not.toHaveBeenCalled();
  });

  test("returns a dependency error when the transaction fails", async () => {
    prismaClient.$transaction.mockRejectedValue(
      new Error("Database connection failed"),
    );

    await expect(
      logoutSession({
        sessionId: session.id,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 503,
      code: "LOGOUT_UNAVAILABLE",
    });
  });

  test("sets the provider revocation deadline to 15 minutes", async () => {
    await logoutSession({
      sessionId: session.id,
      prismaClient,
      now,
    });

    const createCall =
      tx.providerRevocationJob.create.mock.calls[0][0];

    expect(createCall.data.deadlineAt).toEqual(
      new Date(now.getTime() + 15 * 60 * 1000),
    );
  });
});
