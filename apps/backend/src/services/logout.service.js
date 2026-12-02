
import { prisma } from "../config/prisma.js";
import AppError from "../utils/app-error.js";
import { isSessionUsable } from "../utils/session-expiry.js";
import {
  decryptProviderToken,
  encryptProviderToken,
} from "../utils/token-encryption.js";

const REVOCATION_DEADLINE_MS = 15 * 60 * 1000;

/**
 * Revoke an application session and create its durable
 * provider-revocation job in one database transaction.
 *
 * The session ID must come from a previously authenticated request.
 */
export async function logoutSession({
  sessionId,
  prismaClient = prisma,
  now = new Date(),
}) {
  if (typeof sessionId !== "string" || sessionId.trim().length === 0) {
    throw new AppError(
      400,
      "INVALID_SESSION_ID",
      "A valid session ID is required",
    );
  }

  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) {
    throw new AppError(
      400,
      "INVALID_TIMESTAMP",
      "A valid timestamp is required",
    );
  }

  try {
    return await prismaClient.$transaction(async (tx) => {
      // Retrieve the session and its encrypted provider credentials.
      const session = await tx.session.findUnique({
        where: { id: sessionId },
        select: {
          id: true,
          encryptedProviderTokens: true,
          revokedAt: true,
          idleExpiresAt: true,
          absoluteExpiresAt: true,
          user: {
            select: {
              accountStatus: true,
            },
          },
        },
      });

      if (
        !session ||
        session.user.accountStatus !== "active" ||
        !isSessionUsable(session, now)
      ) {
        throw new AppError(
          401,
          "INVALID_SESSION",
          "Your session is invalid or has expired",
        );
      }

      // Extract the refresh token from the encrypted provider data.
      let refreshToken = null;

      if (session.encryptedProviderTokens) {
        let providerTokens;

        try {
          providerTokens = JSON.parse(
            decryptProviderToken(session.encryptedProviderTokens),
          );
        } catch {
          throw new AppError(
            503,
            "PROVIDER_TOKEN_UNAVAILABLE",
            "Provider credentials could not be processed",
          );
        }

        if (
          !providerTokens ||
          typeof providerTokens !== "object" ||
          Array.isArray(providerTokens)
        ) {
          throw new AppError(
            503,
            "PROVIDER_TOKEN_UNAVAILABLE",
            "Provider credentials could not be processed",
          );
        }

        refreshToken = providerTokens.refresh_token ?? null;

        if (
          refreshToken !== null &&
          (typeof refreshToken !== "string" || refreshToken.length === 0)
        ) {
          throw new AppError(
            503,
            "PROVIDER_TOKEN_UNAVAILABLE",
            "Provider credentials could not be processed",
          );
        }
      }

      // Atomically revoke the session.
      // The conditions protect against concurrent logout requests.
      const revokeResult = await tx.session.updateMany({
        where: {
          id: session.id,
          revokedAt: null,
          idleExpiresAt: { gt: now },
          absoluteExpiresAt: { gt: now },
        },
        data: {
          revokedAt: now,
        },
      });

      if (revokeResult.count !== 1) {
        throw new AppError(
          401,
          "INVALID_SESSION",
          "Your session is invalid or has expired",
        );
      }

      // Encrypt the refresh token separately for the revocation job.
      const encryptedRefreshToken = refreshToken
        ? encryptProviderToken(refreshToken)
        : null;

      // No provider refresh token means no external revocation is needed.
      // Record the job as succeeded rather than scheduling empty work.
      const job = await tx.providerRevocationJob.create({
        data: {
          sessionId: session.id,
          encryptedRefreshToken,
          status: refreshToken ? "pending" : "succeeded",
          attempts: 0,
          nextAttemptAt: now,
          deadlineAt: new Date(
            now.getTime() + REVOCATION_DEADLINE_MS,
          ),
        },
        select: {
          id: true,
          status: true,
        },
      });

      return {
        sessionId: session.id,
        revokedAt: now,
        providerRevocation: {
          jobId: job.id,
          status: job.status,
        },
      };
    });
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    // Never report successful logout if the transaction failed.
    throw new AppError(
      503,
      "LOGOUT_UNAVAILABLE",
      "Logout could not be completed. Please try again.",
    );
  }
}
