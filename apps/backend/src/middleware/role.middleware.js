
import { prisma } from "../config/prisma.js";
import AppError from "../utils/app-error.js";

/**
 * Create role authorization middleware.
 *
 * Roles are loaded from the database on each request so that
 * role changes take effect without waiting for session expiry.
 */
export function createRequireRole({
  allowedRoles,
  prismaClient = prisma,
} = {}) {
  if (
    !Array.isArray(allowedRoles) ||
    allowedRoles.length === 0 ||
    allowedRoles.some(
      (role) => !["learner", "tutor", "admin"].includes(role),
    )
  ) {
    throw new Error("A valid list of allowed roles is required");
  }

  return async function requireRole(req, res, next) {
    try {
      if (!req.auth?.userId) {
        throw new AppError(
          401,
          "UNAUTHENTICATED",
          "Authentication is required",
        );
      }

      const user = await prismaClient.user.findUnique({
        where: { id: req.auth.userId },
        select: {
          accountStatus: true,
          role: {
            select: {
              name: true,
            },
          },
        },
      });

      if (!user || user.accountStatus !== "active") {
        throw new AppError(
          403,
          "ACCOUNT_ACCESS_DENIED",
          "Your account is not permitted to access this resource",
        );
      }

      if (!allowedRoles.includes(user.role.name)) {
        throw new AppError(
          403,
          "ROLE_ACCESS_DENIED",
          "Your account does not have permission to perform this action",
        );
      }

      req.auth.role = user.role.name;

      next();
    } catch (error) {
      next(error);
    }
  };
}
