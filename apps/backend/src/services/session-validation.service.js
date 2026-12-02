
import { prisma } from "../config/prisma.js";
import { hashToken } from "../utils/tokens.js";
import { isSessionUsable } from "../utils/session-expiry.js";

const IDLE_TIMEOUT_MS = 30 * 60 * 1000;

/**
 * Validate an opaque session token and refresh its idle expiry.
 *
 * Returns safe session information when valid, or null when invalid.
 * The absolute expiry is never extended.
 */
export async function validateSession({
  sessionToken,
  prismaClient = prisma,
  now = new Date(),
}) {
  if (
    typeof sessionToken !== "string" ||
    sessionToken.trim().length === 0
  ) {
    return null;
  }

  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) {
    return null;
  }

  const sessionTokenHash = hashToken(sessionToken);

  const session = await prismaClient.session.findUnique({
    where: { sessionTokenHash },
    select: {
      id: true,
      userId: true,
      lastSeenAt: true,
      idleExpiresAt: true,
      absoluteExpiresAt: true,
      revokedAt: true,
      user: {
        select: {
          id: true,
          accountStatus: true,
        },
      },
    },
  });

  if (!session || session.user.accountStatus !== "active") {
    return null;
  }

  if (!isSessionUsable(session, now)) {
    return null;
  }

  // Extend the idle expiry, but never exceed absolute expiry.
  const proposedIdleExpiry = new Date(
    now.getTime() + IDLE_TIMEOUT_MS,
  );

  const idleExpiresAt =
    proposedIdleExpiry < session.absoluteExpiresAt
      ? proposedIdleExpiry
      : session.absoluteExpiresAt;

  // Conditional update prevents refreshing a session that was
  // revoked or expired after it was initially retrieved.
  const updateResult = await prismaClient.session.updateMany({
    where: {
      id: session.id,
      revokedAt: null,
      idleExpiresAt: { gt: now },
      absoluteExpiresAt: { gt: now },
    },
    data: {
      lastSeenAt: now,
      idleExpiresAt,
    },
  });

  if (updateResult.count !== 1) {
    return null;
  }

  // Return only safe information. Never expose stored token hashes.
  return {
    id: session.id,
    userId: session.userId,
    lastSeenAt: now,
    idleExpiresAt,
    absoluteExpiresAt: session.absoluteExpiresAt,
    user: {
      id: session.user.id,
      accountStatus: session.user.accountStatus,
    },
  };
}
