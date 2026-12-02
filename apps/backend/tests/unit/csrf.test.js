
import { describe, test, expect } from "@jest/globals";
import { isValidCsrfRequest } from "../../src/utils/csrf.js";
import { generateSecureToken, hashToken } from "../../src/utils/tokens.js";

describe("CSRF protection", () => {
  const csrfToken = generateSecureToken();
  const storedCsrfTokenHash = hashToken(csrfToken);

  const validRequest = {
    csrfToken,
    storedCsrfTokenHash,
    requestOrigin: "https://booking.example.com",
    expectedOrigin: "https://booking.example.com",
  };

  test("accepts a valid CSRF token and trusted origin", () => {
    expect(isValidCsrfRequest(validRequest)).toBe(true);
  });

  test("rejects an incorrect CSRF token", () => {
    expect(
      isValidCsrfRequest({
        ...validRequest,
        csrfToken: generateSecureToken(),
      }),
    ).toBe(false);
  });

  test("rejects an untrusted origin", () => {
    expect(
      isValidCsrfRequest({
        ...validRequest,
        requestOrigin: "https://malicious.example.com",
      }),
    ).toBe(false);
  });

  test("rejects a missing CSRF token", () => {
    expect(
      isValidCsrfRequest({
        ...validRequest,
        csrfToken: "",
      }),
    ).toBe(false);
  });

  test("rejects a missing stored token hash", () => {
    expect(
      isValidCsrfRequest({
        ...validRequest,
        storedCsrfTokenHash: "",
      }),
    ).toBe(false);
  });

  test("rejects a missing request origin", () => {
    expect(
      isValidCsrfRequest({
        ...validRequest,
        requestOrigin: "",
      }),
    ).toBe(false);
  });

  test("rejects a missing expected origin", () => {
    expect(
      isValidCsrfRequest({
        ...validRequest,
        expectedOrigin: "",
      }),
    ).toBe(false);
  });

  test("rejects malformed origins", () => {
    expect(
      isValidCsrfRequest({
        ...validRequest,
        requestOrigin: "not-a-valid-url",
      }),
    ).toBe(false);
  });

  test("accepts equivalent normalized origins", () => {
    expect(
      isValidCsrfRequest({
        ...validRequest,
        requestOrigin: "https://booking.example.com:443/path",
      }),
    ).toBe(true);
  });

  test("rejects different ports", () => {
    expect(
      isValidCsrfRequest({
        ...validRequest,
        requestOrigin: "https://booking.example.com:8443",
      }),
    ).toBe(false);
  });

  test("rejects an invalid stored token hash", () => {
    expect(
      isValidCsrfRequest({
        ...validRequest,
        storedCsrfTokenHash: "invalid-hash",
      }),
    ).toBe(false);
  });
});
