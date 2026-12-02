
import { describe, test, expect, jest } from "@jest/globals";
import { createRequireAuth } from "../../src/middleware/auth.middleware.js";

describe("Authentication middleware", () => {
  const validSession = {
    id: "22222222-2222-4222-8222-222222222222",
    userId: "11111111-1111-4111-8111-111111111111",
    user: {
      id: "11111111-1111-4111-8111-111111111111",
      accountStatus: "active",
    },
  };

  function createResponse() {
    return {};
  }

  test("rejects requests without a session cookie", async () => {
    const validateSessionFn = jest.fn();
    const middleware = createRequireAuth(validateSessionFn);

    const req = { cookies: {} };
    const res = createResponse();
    const next = jest.fn();

    await middleware(req, res, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 401,
        code: "UNAUTHENTICATED",
      }),
    );

    expect(validateSessionFn).not.toHaveBeenCalled();
  });

  test("rejects an invalid session", async () => {
    const validateSessionFn = jest.fn().mockResolvedValue(null);
    const middleware = createRequireAuth(validateSessionFn);

    const req = {
      cookies: { booking_session: "invalid-token" },
    };

    const next = jest.fn();

    await middleware(req, createResponse(), next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 401,
        code: "INVALID_SESSION",
      }),
    );
  });

  test("allows a valid session", async () => {
    const validateSessionFn = jest.fn().mockResolvedValue(validSession);
    const middleware = createRequireAuth(validateSessionFn);

    const req = {
      cookies: { booking_session: "valid-token" },
    };

    const next = jest.fn();

    await middleware(req, createResponse(), next);

    expect(req.auth).toEqual(validSession);
    expect(validateSessionFn).toHaveBeenCalledWith({
      sessionToken: "valid-token",
    });
    expect(next).toHaveBeenCalledWith();
  });

  test("forwards database errors to Express error handling", async () => {
    const databaseError = new Error("Database connection failed");

    const validateSessionFn = jest.fn().mockRejectedValue(databaseError);
    const middleware = createRequireAuth(validateSessionFn);

    const req = {
      cookies: { booking_session: "valid-token" },
    };

    const next = jest.fn();

    await middleware(req, createResponse(), next);

    expect(next).toHaveBeenCalledWith(databaseError);
  });
});
