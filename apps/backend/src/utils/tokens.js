
import {
  createHash,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

/**
 * Generate a cryptographically secure opaque token.
 * 32 bytes provide 256 bits of randomness.
 */
export function generateSecureToken() {
  return randomBytes(32).toString("base64url");
}

/**
 * Hash a token using SHA-256.
 * Only the resulting hash should be stored in the database.
 */
export function hashToken(token) {
  if (typeof token !== "string" || token.length === 0) {
    throw new TypeError("A non-empty token string is required");
  }

  return createHash("sha256")
    .update(token, "utf8")
    .digest("hex");
}

/**
 * Verify a raw token against its stored SHA-256 hash.
 * Uses a timing-safe comparison.
 */
export function verifyToken(token, storedHash) {
  if (
    typeof token !== "string" ||
    token.length === 0 ||
    typeof storedHash !== "string" ||
    !/^[a-f0-9]{64}$/i.test(storedHash)
  ) {
    return false;
  }

  const computedHash = Buffer.from(hashToken(token), "hex");
  const expectedHash = Buffer.from(storedHash, "hex");

  return timingSafeEqual(computedHash, expectedHash);
}
