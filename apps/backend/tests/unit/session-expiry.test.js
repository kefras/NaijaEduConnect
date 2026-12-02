
import { describe, expect, test } from "@jest/globals";
import { isSessionUsable } from "../../src/utils/session-expiry.js";

describe("Session expiry utilities", () => {
  const now = new Date("2026-11-27T10:00:00Z");

  const validSession = {
    idleExpiresAt: new Date("2026-11-27T10:30:00Z"),
    absoluteExpiresAt: new Date("2026-11-27T18:00:00Z"),
    revokedAt: null,
  };

  test("accepts a valid active session", () => {
    expect(isSessionUsable(validSession, now)).toBe(true);
  });

  test("rejects a session at its idle expiry time", () => {
    const session = {
      ...validSession,
      idleExpiresAt: now,
    };

    expect(isSessionUsable(session, now)).toBe(false);
  });

  test("rejects a session at its absolute expiry time", () => {
    const session = {
      ...validSession,
      absoluteExpiresAt: now,
    };

    expect(isSessionUsable(session, now)).toBe(false);
  });

  test("rejects a revoked session", () => {
    const session = {
      ...validSession,
      revokedAt: now,
    };

    expect(isSessionUsable(session, now)).toBe(false);
  });

  test("rejects a missing session", () => {
    expect(isSessionUsable(null, now)).toBe(false);
    expect(isSessionUsable(undefined, now)).toBe(false);
  });

  test("rejects malformed session expiry values", () => {
    expect(
      isSessionUsable(
        {
          ...validSession,
          idleExpiresAt: "not-a-date",
        },
        now,
      ),
    ).toBe(false);
  });

  test("rejects an invalid current time", () => {
    expect(
      isSessionUsable(validSession, new Date("invalid")),
    ).toBe(false);
  });

  test("accepts a session just before expiry", () => {
    const justBeforeExpiry = new Date("2026-11-27T10:29:59.999Z");

    expect(isSessionUsable(validSession, justBeforeExpiry)).toBe(true);
  });
});
