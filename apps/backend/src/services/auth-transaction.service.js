
import { prisma } from "../config/prisma.js";
import AppError from "../utils/app-error.js";
import {
  generateSecureToken,
  hashToken,
  verifyToken,
} from "../utils/tokens.js";
import {
  encryptProviderToken,
  decryptProviderToken,
} from "../utils/token-encryption.js";

const TRANSACTION_TTL_MS = 5 * 60 * 1000;

const PKCE_VERIFIER_PATTERN = /^[A-Za-z0-9\-._~]{43,128}$/;

/**
 * Create a temporary OAuth authentication transaction.
 *
 * Raw state and nonce values are returned once.
 * State and nonce hashes are stored for verification.
 * The nonce and PKCE verifier are encrypted at rest.
 */
export async function createAuthTransaction({
  browserBinding,
  codeVerifier,
  prismaClient = prisma,
  now = new Date(),
}) {
  if (
    typeof browserBinding !== "string" ||
    browserBinding.trim().length === 0
  ) {
    throw new AppError(
      400,
      "INVALID_BROWSER_BINDING",
      "A valid browser binding is required",
    );
  }

  if (
    typeof codeVerifier !== "string" ||
    !PKCE_VERIFIER_PATTERN.test(codeVerifier)
  ) {
    throw new AppError(
      400,
      "INVALID_CODE_VERIFIER",
      "A valid PKCE code verifier is required",
    );
  }

  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) {
    throw new AppError(
      400,
      "INVALID_TIMESTAMP",
      "A valid timestamp is required",
    );
  }

  const state = generateSecureToken();
  const nonce = generateSecureToken();

  const stateHash = hashToken(state);
  const nonceHash = hashToken(nonce);
  const browserBindingHash = hashToken(browserBinding);

  const encryptedCodeVerifier = encryptProviderToken(codeVerifier);
  const encryptedNonce = encryptProviderToken(nonce);

  const expiresAt = new Date(now.getTime() + TRANSACTION_TTL_MS);

  await prismaClient.authTransaction.create({
    data: {
      stateHash,
      nonceHash,
      encryptedNonce,
      browserBindingHash,
      encryptedCodeVerifier,
      expiresAt,
    },
  });

  return {
    state,
    nonce,
    expiresAt,
  };
}

/**
 * Atomically consume an OAuth authentication transaction.
 *
 * Expired, replayed and browser-mismatched transactions
 * are rejected.
 */
export async function consumeAuthTransaction({
  state,
  browserBinding,
  prismaClient = prisma,
  now = new Date(),
}) {
  if (
    typeof state !== "string" ||
    state.length === 0 ||
    typeof browserBinding !== "string" ||
    browserBinding.length === 0 ||
    !(now instanceof Date) ||
    !Number.isFinite(now.getTime())
  ) {
    return null;
  }

  const stateHash = hashToken(state);

  const transaction = await prismaClient.authTransaction.findUnique({
    where: {
      stateHash,
    },
  });

  if (!transaction) {
    return null;
  }

  // Compare browser binding using timing-safe verification.
  if (!verifyToken(browserBinding, transaction.browserBindingHash)) {
    return null;
  }

  // Atomically mark the transaction as consumed.
  const consumed = await prismaClient.authTransaction.updateMany({
    where: {
      id: transaction.id,
      consumedAt: null,
      expiresAt: {
        gt: now,
      },
    },
    data: {
      consumedAt: now,
    },
  });

  if (consumed.count !== 1) {
    return null;
  }

  let codeVerifier;
  let nonce;

  try {
    codeVerifier = decryptProviderToken(
      transaction.encryptedCodeVerifier,
    );

    nonce = decryptProviderToken(
      transaction.encryptedNonce,
    );
  } catch {
    throw new AppError(
      500,
      "AUTH_TRANSACTION_DECRYPTION_FAILED",
      "Authentication transaction could not be processed",
    );
  }

  return {
    codeVerifier,
    nonce,
    nonceHash: transaction.nonceHash,
  };
}
