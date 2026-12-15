
import { Router } from "express";

import { env } from "../config/env.js";

import { requireAuth } from "../middleware/auth.middleware.js";
import { requireCsrf } from "../middleware/csrf.middleware.js";

import { logoutSession } from "../services/logout.service.js";
import { initiateOidcLogin } from "../services/oidc-login.service.js";
import { completeOidcLogin } from "../services/oidc-callback.service.js";
import { prisma } from "../config/prisma.js";
import AppError from "../utils/app-error.js";

import {
  SESSION_COOKIE_NAME,
  SESSION_COOKIE_OPTIONS,
  SESSION_COOKIE_CLEAR_OPTIONS,
} from "../config/session-cookie.js";

import {
  AUTH_BINDING_COOKIE_NAME,
  AUTH_BINDING_COOKIE_OPTIONS,
  AUTH_BINDING_COOKIE_CLEAR_OPTIONS,
} from "../config/auth-cookie.js";

import {
  CSRF_COOKIE_NAME,
  CSRF_COOKIE_OPTIONS,
  CSRF_COOKIE_CLEAR_OPTIONS,
} from "../config/csrf-cookie.js";

import {
  loginRateLimiter,
  callbackRateLimiter,
} from "../middleware/auth-rate-limit.middleware.js";

const router = Router();

function setNoStoreHeaders(res) {
  res.set({
    "Cache-Control": "no-store, no-cache, must-revalidate",
    Pragma: "no-cache",
  });
}

/**
 * GET /api/auth/login
 *
 * Starts the Cognito OIDC Authorization Code flow with PKCE.
 */
router.get("/login", loginRateLimiter, async (req, res, next) => {
  try {
    const { authorizationUrl, browserBinding } =
      await initiateOidcLogin();

    setNoStoreHeaders(res);

    res.cookie(
      AUTH_BINDING_COOKIE_NAME,
      browserBinding,
      AUTH_BINDING_COOKIE_OPTIONS,
    );

    return res.redirect(302, authorizationUrl.href);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/auth/callback
 *
 * Completes Cognito authentication and creates an application session.
 */
router.get("/callback", callbackRateLimiter, async (req, res, next) => {
  setNoStoreHeaders(res);

  try {
    const browserBinding =
      req.cookies?.[AUTH_BINDING_COOKIE_NAME];

    const callbackUrl = new URL(
      req.originalUrl,
      env.cognito.callbackUrl,
    ).href;

    const result = await completeOidcLogin({
      callbackUrl,
      browserBinding,
    });

    // Session identifier remains inaccessible to JavaScript.
    res.cookie(
      SESSION_COOKIE_NAME,
      result.sessionToken,
      SESSION_COOKIE_OPTIONS,
    );

    // Frontend reads this cookie and sends it in X-CSRF-Token.
    res.cookie(
      CSRF_COOKIE_NAME,
      result.csrfToken,
      CSRF_COOKIE_OPTIONS,
    );

    res.clearCookie(
      AUTH_BINDING_COOKIE_NAME,
      AUTH_BINDING_COOKIE_CLEAR_OPTIONS,
    );

    return res.redirect(303, env.appOrigin);
  } catch (error) {
    res.clearCookie(
      AUTH_BINDING_COOKIE_NAME,
      AUTH_BINDING_COOKIE_CLEAR_OPTIONS,
    );

    next(error);
  }
});

/**
 * POST /api/auth/logout
 *
 * Requires authentication and CSRF protection.
 */
router.post(
  "/logout",
  requireAuth,
  requireCsrf,
  async (req, res, next) => {
    try {
      const result = await logoutSession({
        sessionId: req.auth.id,
      });

      res.clearCookie(
        SESSION_COOKIE_NAME,
        SESSION_COOKIE_CLEAR_OPTIONS,
      );

      res.clearCookie(
        CSRF_COOKIE_NAME,
        CSRF_COOKIE_CLEAR_OPTIONS,
      );

      return res.status(200).json({
        message: "Successfully logged out",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  },
);

export default router;

/**
 * GET /api/auth/me
 *
 * Returns the authenticated user's safe application profile.
 */
router.get("/me", requireAuth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: {
        id: req.auth.userId,
      },
      select: {
        id: true,
        email: true,
        fullName: true,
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

    setNoStoreHeaders(res);

    return res.status(200).json({
      user: {
        id: user.id,
        email: user.email,
        full_name: user.fullName,
        account_status: user.accountStatus,
        role: user.role.name,
      },
    });
  } catch (error) {
    next(error);
  }
});