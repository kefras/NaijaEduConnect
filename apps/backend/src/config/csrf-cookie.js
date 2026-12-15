
import { env } from "./env.js";

export const CSRF_COOKIE_NAME = "booking_csrf";

export const CSRF_COOKIE_OPTIONS = Object.freeze({
  httpOnly: false,
  secure: env.nodeEnv === "production",
  sameSite: "lax",
  path: "/",
  maxAge: 8 * 60 * 60 * 1000,
});

export const CSRF_COOKIE_CLEAR_OPTIONS = Object.freeze({
  httpOnly: false,
  secure: env.nodeEnv === "production",
  sameSite: "lax",
  path: "/",
});
