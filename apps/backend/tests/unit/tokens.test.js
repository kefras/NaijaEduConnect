
import { describe, expect, test } from "@jest/globals";
import {
  generateSecureToken,
  hashToken,
  verifyToken,
} from "../../src/utils/tokens.js";

describe("Token security utilities", () => {
  test("generates a 43-character Base64URL token", () => {
    const token = generateSecureToken();

    expect(token).toHaveLength(43);
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  test("generates different tokens on each call", () => {
    const firstToken = generateSecureToken();
    const secondToken = generateSecureToken();

    expect(firstToken).not.toBe(secondToken);
  });

  test("generates a consistent SHA-256 hash", () => {
    const token = "test-session-token";
    const firstHash = hashToken(token);
    const secondHash = hashToken(token);

    expect(firstHash).toBe(secondHash);
    expect(firstHash).toHaveLength(64);
    expect(firstHash).toMatch(/^[a-f0-9]{64}$/);
  });

  test("rejects empty or invalid token values when hashing", () => {
    expect(() => hashToken("")).toThrow(TypeError);
    expect(() => hashToken(null)).toThrow(TypeError);
    expect(() => hashToken(undefined)).toThrow(TypeError);
  });

  test("accepts a token when its hash matches", () => {
    const token = generateSecureToken();
    const storedHash = hashToken(token);

    expect(verifyToken(token, storedHash)).toBe(true);
  });

  test("rejects an incorrect token", () => {
    const storedHash = hashToken("correct-token");

    expect(verifyToken("wrong-token", storedHash)).toBe(false);
  });

  test("rejects malformed stored hashes", () => {
    expect(verifyToken("some-token", "invalid-hash")).toBe(false);
    expect(verifyToken("some-token", "12345")).toBe(false);
  });

  test("rejects empty or invalid verification inputs", () => {
    const storedHash = hashToken("valid-token");

    expect(verifyToken("", storedHash)).toBe(false);
    expect(verifyToken(null, storedHash)).toBe(false);
    expect(verifyToken("valid-token", null)).toBe(false);
  });
});
