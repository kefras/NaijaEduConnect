
import { prisma } from "../config/prisma.js";
import AppError from "../utils/app-error.js";
import {
  generateSecureToken,
  hashToken,
} from "../utils/tokens.js";
import { encryptProviderToken } from "../utils/token-encryption.js";

const IDLE_TIMEOUT_MS = 30 * 60 * 1000;
const ABSOLUTE_TIMEOUT_MS = 8 * 60 * 60 * 1000;

/**
 * Create a server-side session for an already authenticated user.
 *
 * The caller must supply a user ID obtained from a trusted,
 * verified authentication process.
 *
 * Provider tokens are optional and encrypted before database storage.
 */
export async function createSession({
  userId,
  providerTokens = null,
  prismaClient = prisma,
  now = new Date(),
}) {
  if (typeof userId !== "string" || userId.trim().length === 0) {
    throw new AppError(400, "INVALID_USER_ID", "A valid user ID is required");
  }

  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) {
    throw new AppError(400, "INVALID_TIMESTAMP", "A valid timestamp is required");
  }

  // Validate optional provider-token data.
  if (
    providerTokens !== null &&
    (
      typeof providerTokens !== "object" ||
      Array.isArray(providerTokens)
    )
  ) {
    throw new AppError(
      400,
      "INVALID_PROVIDER_TOKENS",
      "Provider tokens must be supplied as an object",
    );
  }

  // Confirm that the user exists and is allowed to access the platform.
  const user = await prismaClient.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      accountStatus: true,
    },
  });

  if (!user) {
    throw new AppError(404, "USER_NOT_FOUND", "User account was not found");
  }

  if (user.accountStatus !== "active") {
    throw new AppError(403, "USER_NOT_ACTIVE", "This user account is not active");
  }

  // Generate independent secrets for authentication and CSRF protection.
  const sessionToken = generateSecureToken();
  const csrfToken = generateSecureToken();

  // Store hashes, never the raw session or CSRF tokens.
  const sessionTokenHash = hashToken(sessionToken);
  const csrfTokenHash = hashToken(csrfToken);

  // Encrypt provider tokens before storing them.
  const encryptedProviderTokens =
    providerTokens === null
      ? null
      : encryptProviderToken(JSON.stringify(providerTokens));

  const idleExpiresAt = new Date(now.getTime() + IDLE_TIMEOUT_MS);
  const absoluteExpiresAt = new Date(now.getTime() + ABSOLUTE_TIMEOUT_MS);

  const session = await prismaClient.session.create({
    data: {
      userId: user.id,
      sessionTokenHash,
      csrfTokenHash,
      encryptedProviderTokens,
      idleExpiresAt,
      absoluteExpiresAt,
    },
    select: {
      id: true,
      userId: true,
      createdAt: true,
      lastSeenAt: true,
      idleExpiresAt: true,
      absoluteExpiresAt: true,
    },
  });

  // Raw session and CSRF tokens are returned once.
  // Provider credentials are never returned.
  return {
    session,
    sessionToken,
    csrfToken,
  };
}
