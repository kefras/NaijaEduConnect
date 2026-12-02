
import { verifyToken } from "./tokens.js";

/**
 * Validate a CSRF token and the request Origin.
 *
 * Both checks must pass before a state-changing request is allowed.
 */
export function isValidCsrfRequest({
  csrfToken,
  storedCsrfTokenHash,
  requestOrigin,
  expectedOrigin,
}) {
  // Reject missing or malformed inputs.
  if (
    typeof csrfToken !== "string" ||
    csrfToken.length === 0 ||
    typeof storedCsrfTokenHash !== "string" ||
    typeof requestOrigin !== "string" ||
    typeof expectedOrigin !== "string"
  ) {
    return false;
  }

  let actualOrigin;
  let trustedOrigin;

  try {
    actualOrigin = new URL(requestOrigin).origin;
    trustedOrigin = new URL(expectedOrigin).origin;
  } catch {
    return false;
  }

  // Reject opaque origins and requests from untrusted origins.
  if (
    actualOrigin === "null" ||
    trustedOrigin === "null" ||
    actualOrigin !== trustedOrigin
  ) {
    return false;
  }

  // Verify the supplied CSRF token against its stored hash.
  return verifyToken(csrfToken, storedCsrfTokenHash);
}
