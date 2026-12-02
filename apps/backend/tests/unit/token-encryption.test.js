
import { describe, test, expect } from "@jest/globals";

import {
  encryptProviderToken,
  decryptProviderToken,
} from "../../src/utils/token-encryption.js";

describe("Provider token encryption", () => {
  const originalToken = "test-provider-refresh-token";

  test("encrypts and decrypts a provider token", () => {
    const encrypted = encryptProviderToken(originalToken);

    expect(decryptProviderToken(encrypted)).toBe(originalToken);
  });

  test("uses the versioned v1 payload format", () => {
    const encrypted = encryptProviderToken(originalToken);

    expect(encrypted.startsWith("v1.")).toBe(true);
    expect(encrypted.split(".")).toHaveLength(4);
  });

  test("does not expose plaintext in encrypted output", () => {
    const encrypted = encryptProviderToken(originalToken);

    expect(encrypted).not.toContain(originalToken);
  });

  test("generates different ciphertext for the same token", () => {
    const first = encryptProviderToken(originalToken);
    const second = encryptProviderToken(originalToken);

    expect(first).not.toBe(second);
    expect(decryptProviderToken(first)).toBe(originalToken);
    expect(decryptProviderToken(second)).toBe(originalToken);
  });

  test("rejects empty plaintext", () => {
    expect(() => encryptProviderToken("")).toThrow(TypeError);
  });

  test("rejects non-string plaintext", () => {
    expect(() => encryptProviderToken(null)).toThrow(TypeError);
  });

  test("rejects a non-string encrypted payload", () => {
    expect(() => decryptProviderToken(null)).toThrow(TypeError);
  });

  test("rejects an unsupported payload version", () => {
    expect(() => decryptProviderToken("v2.a.b.c")).toThrow(
      "Unsupported encrypted token format",
    );
  });

  test("rejects malformed encrypted payloads", () => {
    expect(() => decryptProviderToken("v1.invalid.payload")).toThrow(
      "Unsupported encrypted token format",
    );
  });

  test("rejects a tampered authentication tag", () => {
    const encrypted = encryptProviderToken(originalToken);
    const [version, iv, tag, ciphertext] = encrypted.split(".");

    const tagBytes = Buffer.from(tag, "base64url");
    tagBytes[0] ^= 1;

    const tamperedPayload = [
      version,
      iv,
      tagBytes.toString("base64url"),
      ciphertext,
    ].join(".");

    expect(() => decryptProviderToken(tamperedPayload)).toThrow();
  });

  test("rejects a tampered ciphertext", () => {
    const encrypted = encryptProviderToken(originalToken);
    const [version, iv, tag, ciphertext] = encrypted.split(".");

    const ciphertextBytes = Buffer.from(ciphertext, "base64url");
    ciphertextBytes[0] ^= 1;

    const tamperedPayload = [
      version,
      iv,
      tag,
      ciphertextBytes.toString("base64url"),
    ].join(".");

    expect(() => decryptProviderToken(tamperedPayload)).toThrow();
  });
});
