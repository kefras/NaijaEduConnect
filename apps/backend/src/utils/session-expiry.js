
/**
 * Determine whether a session can still be used.
 *
 * A session is valid only when:
 * - It exists.
 * - It has not been revoked.
 * - Its idle expiry is in the future.
 * - Its absolute expiry is in the future.
 *
 * Invalid session data fails closed.
 */
export function isSessionUsable(session, now = new Date()) {
  if (!session || typeof session !== "object") {
    return false;
  }

  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) {
    return false;
  }

  if (session.revokedAt !== null && session.revokedAt !== undefined) {
    return false;
  }

  const { idleExpiresAt, absoluteExpiresAt } = session;

  if (
    !(idleExpiresAt instanceof Date) ||
    !(absoluteExpiresAt instanceof Date) ||
    !Number.isFinite(idleExpiresAt.getTime()) ||
    !Number.isFinite(absoluteExpiresAt.getTime())
  ) {
    return false;
  }

  const currentTime = now.getTime();

  return (
    currentTime < idleExpiresAt.getTime() &&
    currentTime < absoluteExpiresAt.getTime()
  );
}
