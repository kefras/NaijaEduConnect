
import { describe, test, expect, jest, beforeEach } from "@jest/globals";
import { validateSession } from "../../src/services/session-validation.service.js";
import { hashToken } from "../../src/utils/tokens.js";

describe("validateSession", () => {
  let prismaClient;

  const now = new Date("2026-12-02T10:00:00.000Z");
  const sessionToken = "test-session-token";

  const validSession = {
    id: "22222222-2222-4222-8222-222222222222",
    userId: "11111111-1111-4111-8111-111111111111",
    lastSeenAt: new Date("2026-12-02T09:45:00.000Z"),
    idleExpiresAt: new Date("2026-12-02T10:15:00.000Z"),
    absoluteExpiresAt: new Date("2026-12-02T18:00:00.000Z"),
    revokedAt: null,
    user: {
      id: "11111111-1111-4111-8111-111111111111",
      accountStatus: "active",
    },
  };

  beforeEach(() => {
    prismaClient = {
      session: {
        findUnique: jest.fn().mockResolvedValue(validSession),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
  });

  test("validates an active session", async () => {
    const result = await validateSession({
      sessionToken,
      prismaClient,
      now,
    });

    expect(result).not.toBeNull();
    expect(result.id).toBe(validSession.id);
    expect(result.userId).toBe(validSession.userId);
    expect(result.user.accountStatus).toBe("active");
    expect(prismaClient.session.updateMany).toHaveBeenCalledTimes(1);
  });

  test("looks up the session using the token hash", async () => {
    await validateSession({
      sessionToken,
      prismaClient,
      now,
    });

    expect(prismaClient.session.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          sessionTokenHash: hashToken(sessionToken),
        },
      }),
    );
  });

  test("rejects a missing session", async () => {
    prismaClient.session.findUnique.mockResolvedValue(null);

    const result = await validateSession({
      sessionToken,
      prismaClient,
      now,
    });

    expect(result).toBeNull();
    expect(prismaClient.session.updateMany).not.toHaveBeenCalled();
  });

  test("rejects a revoked session", async () => {
    prismaClient.session.findUnique.mockResolvedValue({
      ...validSession,
      revokedAt: new Date("2026-12-02T09:50:00.000Z"),
    });

    const result = await validateSession({
      sessionToken,
      prismaClient,
      now,
    });

    expect(result).toBeNull();
    expect(prismaClient.session.updateMany).not.toHaveBeenCalled();
  });

  test("rejects an idle-expired session", async () => {
    prismaClient.session.findUnique.mockResolvedValue({
      ...validSession,
      idleExpiresAt: new Date("2026-12-02T09:59:00.000Z"),
    });

    const result = await validateSession({
      sessionToken,
      prismaClient,
      now,
    });

    expect(result).toBeNull();
    expect(prismaClient.session.updateMany).not.toHaveBeenCalled();
  });

  test("rejects an absolutely expired session", async () => {
    prismaClient.session.findUnique.mockResolvedValue({
      ...validSession,
      absoluteExpiresAt: new Date("2026-12-02T09:59:00.000Z"),
    });

    const result = await validateSession({
      sessionToken,
      prismaClient,
      now,
    });

    expect(result).toBeNull();
    expect(prismaClient.session.updateMany).not.toHaveBeenCalled();
  });

  test("rejects a disabled user", async () => {
    prismaClient.session.findUnique.mockResolvedValue({
      ...validSession,
      user: {
        ...validSession.user,
        accountStatus: "disabled",
      },
    });

    const result = await validateSession({
      sessionToken,
      prismaClient,
      now,
    });

    expect(result).toBeNull();
    expect(prismaClient.session.updateMany).not.toHaveBeenCalled();
  });

  test("extends idle expiry by 30 minutes", async () => {
    await validateSession({
      sessionToken,
      prismaClient,
      now,
    });

    expect(prismaClient.session.updateMany).toHaveBeenCalledWith({
      where: {
        id: validSession.id,
        revokedAt: null,
        idleExpiresAt: { gt: now },
        absoluteExpiresAt: { gt: now },
      },
      data: {
        lastSeenAt: now,
        idleExpiresAt: new Date(now.getTime() + 30 * 60 * 1000),
      },
    });
  });

  test("never extends idle expiry beyond absolute expiry", async () => {
    const nearAbsoluteExpiry = new Date("2026-12-02T17:50:00.000Z");

    prismaClient.session.findUnique.mockResolvedValue({
      ...validSession,
      idleExpiresAt: new Date("2026-12-02T17:55:00.000Z"),
      absoluteExpiresAt: new Date("2026-12-02T18:00:00.000Z"),
    });

    await validateSession({
      sessionToken,
      prismaClient,
      now: nearAbsoluteExpiry,
    });

    const updateCall = prismaClient.session.updateMany.mock.calls[0][0];

    expect(updateCall.data.idleExpiresAt).toEqual(
      new Date("2026-12-02T18:00:00.000Z"),
    );
  });

  test("rejects when the conditional update affects no session", async () => {
    prismaClient.session.updateMany.mockResolvedValue({ count: 0 });

    const result = await validateSession({
      sessionToken,
      prismaClient,
      now,
    });

    expect(result).toBeNull();
  });

  test("rejects an empty token", async () => {
    const result = await validateSession({
      sessionToken: "",
      prismaClient,
      now,
    });

    expect(result).toBeNull();
    expect(prismaClient.session.findUnique).not.toHaveBeenCalled();
  });

  test("rejects an invalid timestamp", async () => {
    const result = await validateSession({
      sessionToken,
      prismaClient,
      now: new Date("invalid"),
    });

    expect(result).toBeNull();
    expect(prismaClient.session.findUnique).not.toHaveBeenCalled();
  });

  test("does not expose stored token hashes", async () => {
    const result = await validateSession({
      sessionToken,
      prismaClient,
      now,
    });

    expect(result).not.toHaveProperty("sessionTokenHash");
    expect(result).not.toHaveProperty("csrfTokenHash");
  });
});
