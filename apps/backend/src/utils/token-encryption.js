
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
} from "node:crypto";

import { env } from "../config/env.js";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const VERSION = "v1";

/**
 * Encrypt sensitive provider tokens using AES-256-GCM.
 */
export function encryptProviderToken(plaintext) {
  if (typeof plaintext !== "string" || plaintext.length === 0) {
    throw new TypeError("A non-empty token string is required");
  }

  const iv = randomBytes(IV_LENGTH);

  const cipher = createCipheriv(
    ALGORITHM,
    env.providerTokenEncryptionKey,
    iv,
  );

  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);

  const authTag = cipher.getAuthTag();

  return [
    VERSION,
    iv.toString("base64url"),
    authTag.toString("base64url"),
    encrypted.toString("base64url"),
  ].join(".");
}

/**
 * Decrypt a previously encrypted provider token.
 */
export function decryptProviderToken(payload) {
  if (typeof payload !== "string") {
    throw new TypeError("A valid encrypted token is required");
  }

  const parts = payload.split(".");

  if (parts.length !== 4 || parts[0] !== VERSION) {
    throw new Error("Unsupported encrypted token format");
  }

  const [, ivEncoded, authTagEncoded, encryptedEncoded] = parts;

  const iv = Buffer.from(ivEncoded, "base64url");
  const authTag = Buffer.from(authTagEncoded, "base64url");
  const encrypted = Buffer.from(encryptedEncoded, "base64url");

  if (
    iv.length !== IV_LENGTH ||
    authTag.length !== AUTH_TAG_LENGTH ||
    encrypted.length === 0 ||
    iv.toString("base64url") !== ivEncoded ||
    authTag.toString("base64url") !== authTagEncoded ||
    encrypted.toString("base64url") !== encryptedEncoded
  ) {
    throw new Error("Invalid encrypted token payload");
  }

  const decipher = createDecipheriv(
    ALGORITHM,
    env.providerTokenEncryptionKey,
    iv,
  );

  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([
    decipher.update(encrypted),
    decipher.final(),
  ]);

  return decrypted.toString("utf8");
}
