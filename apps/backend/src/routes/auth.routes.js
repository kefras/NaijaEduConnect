
import { Router } from "express";

import { requireAuth } from "../middleware/auth.middleware.js";
import { requireCsrf } from "../middleware/csrf.middleware.js";
import { logoutSession } from "../services/logout.service.js";

import {
  SESSION_COOKIE_NAME,
  SESSION_COOKIE_CLEAR_OPTIONS,
} from "../config/session-cookie.js";

const router = Router();

/**
 * POST /api/auth/logout
 *
 * Requires authentication and CSRF protection.
 * Clears the browser cookie only after successful database logout.
 */
router.post("/logout", requireAuth, requireCsrf, async (req, res, next) => {
  try {
    const result = await logoutSession({
      sessionId: req.auth.id,
    });

    // Clear the cookie only after the database transaction commits.
    res.clearCookie(
      SESSION_COOKIE_NAME,
      SESSION_COOKIE_CLEAR_OPTIONS,
    );

    return res.status(200).json({
      message: "Successfully logged out",
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

export default router;
