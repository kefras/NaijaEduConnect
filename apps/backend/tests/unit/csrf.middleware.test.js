
import { describe, test, expect, jest } from "@jest/globals";
import { createRequireCsrf } from "../../src/middleware/csrf.middleware.js";
import {
  generateSecureToken,
  hashToken,
} from "../../src/utils/tokens.js";

describe("CSRF middleware", () => {
  const now = new Date("2026-12-02T10:00:00.000Z");
  const csrfToken = generateSecureToken();

  const validSession = {
    csrfTokenHash: hashToken(csrfToken),
    revokedAt: null,
    idleExpiresAt: new Date("2026-12-02T10:30:00.000Z"),
    absoluteExpiresAt: new Date("2026-12-02T18:00:00.000Z"),
  };

  const expectedOrigin = "http://localhost:5173";

  function createRequest(overrides = {}) {
    return {
      auth: {
        id: "22222222-2222-4222-8222-222222222222",
      },
      get: jest.fn((header) => {
        const headers = {
          "X-CSRF-Token": csrfToken,
          Origin: expectedOrigin,
        };

        return headers[header];
      }),
      ...overrides,
    };
  }

  function createMiddleware(session = validSession) {
    const prismaClient = {
      session: {
        findUnique: jest.fn().mockResolvedValue(session),
      },
    };

    const middleware = createRequireCsrf({
      prismaClient,
      expectedOrigin,
      clock: () => now,
    });

    return { middleware, prismaClient };
  }

  test("allows a valid authenticated CSRF request", async () => {
    const { middleware, prismaClient } = createMiddleware();
    const req = createRequest();
    const next = jest.fn();

    await middleware(req, {}, next);

    expect(prismaClient.session.findUnique).toHaveBeenCalledWith({
      where: { id: req.auth.id },
      select: {
        csrfTokenHash: true,
        revokedAt: true,
        idleExpiresAt: true,
        absoluteExpiresAt: true,
      },
    });

    expect(next).toHaveBeenCalledWith();
  });

  test("rejects requests without authentication", async () => {
    const { middleware, prismaClient } = createMiddleware();
    const req = createRequest({ auth: undefined });
    const next = jest.fn();

    await middleware(req, {}, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 401,
        code: "UNAUTHENTICATED",
      }),
    );

    expect(prismaClient.session.findUnique).not.toHaveBeenCalled();
  });

  test("rejects a missing database session", async () => {
    const { middleware } = createMiddleware(null);
    const req = createRequest();
    const next = jest.fn();

    await middleware(req, {}, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 401,
        code: "INVALID_SESSION",
      }),
    );
  });

  test("rejects a revoked session", async () => {
    const { middleware } = createMiddleware({
      ...validSession,
      revokedAt: new Date("2026-12-02T09:50:00.000Z"),
    });

    const next = jest.fn();

    await middleware(createRequest(), {}, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 401,
        code: "INVALID_SESSION",
      }),
    );
  });

  test("rejects an expired session", async () => {
    const { middleware } = createMiddleware({
      ...validSession,
      idleExpiresAt: new Date("2026-12-02T09:59:00.000Z"),
    });

    const next = jest.fn();

    await middleware(createRequest(), {}, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 401,
        code: "INVALID_SESSION",
      }),
    );
  });

  test("rejects an incorrect CSRF token", async () => {
    const { middleware } = createMiddleware();

    const req = createRequest({
      get: jest.fn((header) => {
        if (header === "X-CSRF-Token") {
          return generateSecureToken();
        }

        return expectedOrigin;
      }),
    });

    const next = jest.fn();

    await middleware(req, {}, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 403,
        code: "CSRF_VALIDATION_FAILED",
      }),
    );
  });

  test("rejects an untrusted request origin", async () => {
    const { middleware } = createMiddleware();

    const req = createRequest({
      get: jest.fn((header) => {
        if (header === "Origin") {
          return "https://malicious.example.com";
        }

        return csrfToken;
      }),
    });

    const next = jest.fn();

    await middleware(req, {}, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 403,
        code: "CSRF_VALIDATION_FAILED",
      }),
    );
  });

  test("rejects requests without an Origin header", async () => {
    const { middleware } = createMiddleware();

    const req = createRequest({
      get: jest.fn((header) => {
        if (header === "X-CSRF-Token") {
          return csrfToken;
        }

        return undefined;
      }),
    });

    const next = jest.fn();

    await middleware(req, {}, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 403,
        code: "CSRF_VALIDATION_FAILED",
      }),
    );
  });

  test("forwards database errors to Express", async () => {
    const databaseError = new Error("Database connection failed");

    const { middleware } = createMiddleware();

    const failingClient = {
      session: {
        findUnique: jest.fn().mockRejectedValue(databaseError),
      },
    };

    const failingMiddleware = createRequireCsrf({
      prismaClient: failingClient,
      expectedOrigin,
      clock: () => now,
    });

    const next = jest.fn();

    await failingMiddleware(createRequest(), {}, next);

    expect(next).toHaveBeenCalledWith(databaseError);
  });
});
