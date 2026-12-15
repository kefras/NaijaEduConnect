
import { validateSession } from "../services/session-validation.service.js";
import { SESSION_COOKIE_NAME } from "../config/session-cookie.js";
import AppError from "../utils/app-error.js";

/**
 * Create authentication middleware.
 *
 * validateSessionFn can be injected during testing.
 */
export function createRequireAuth(
  validateSessionFn = validateSession,
) {
  return async function requireAuth(req, res, next) {
    try {
      const sessionToken = req.cookies?.[SESSION_COOKIE_NAME];

      if (!sessionToken) {
        throw new AppError(
          401,
          "UNAUTHENTICATED",
          "Authentication is required",
        );
      }

      const session = await validateSessionFn({ sessionToken });

      if (!session) {
        throw new AppError(
          401,
          "INVALID_SESSION",
          "Your session is invalid or has expired",
        );
      }

      req.auth = session;

      next();
    } catch (error) {
      next(error);
    }
  };
}

// Default middleware for application routes.
export const requireAuth = createRequireAuth();
