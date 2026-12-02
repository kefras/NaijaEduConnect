
import { prisma } from "../config/prisma.js";
import { env } from "../config/env.js";
import AppError from "../utils/app-error.js";
import { isValidCsrfRequest } from "../utils/csrf.js";
import { isSessionUsable } from "../utils/session-expiry.js";

/**
 * Create CSRF protection middleware.
 *
 * Requires authentication middleware to run first.
 * The stored CSRF hash is retrieved internally and never
 * attached to the Express request object.
 */
export function createRequireCsrf({
  prismaClient = prisma,
  expectedOrigin = env.appOrigin,
  clock = () => new Date(),
} = {}) {
  return async function requireCsrf(req, res, next) {
    try {
      if (!req.auth?.id) {
        throw new AppError(
          401,
          "UNAUTHENTICATED",
          "Authentication is required",
        );
      }

      const now = clock();

      const session = await prismaClient.session.findUnique({
        where: { id: req.auth.id },
        select: {
          csrfTokenHash: true,
          revokedAt: true,
          idleExpiresAt: true,
          absoluteExpiresAt: true,
        },
      });

      if (!session || !isSessionUsable(session, now)) {
        throw new AppError(
          401,
          "INVALID_SESSION",
          "Your session is invalid or has expired",
        );
      }

      const isValid = isValidCsrfRequest({
        csrfToken: req.get("X-CSRF-Token"),
        storedCsrfTokenHash: session.csrfTokenHash,
        requestOrigin: req.get("Origin"),
        expectedOrigin,
      });

      if (!isValid) {
        throw new AppError(
          403,
          "CSRF_VALIDATION_FAILED",
          "CSRF token or request origin is invalid",
        );
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

// Default middleware for protected state-changing routes.
export const requireCsrf = createRequireCsrf();
