import { env } from "./env.js";

export const SESSION_COOKIE_NAME = "booking_session";

export const SESSION_COOKIE_OPTIONS = Object.freeze({
  httpOnly: true,
  secure: env.nodeEnv === "production",
  sameSite: "lax",
  path: "/",
  maxAge: 8 * 60 * 60 * 1000,
});

export const SESSION_COOKIE_CLEAR_OPTIONS = Object.freeze({
  httpOnly: true,
  secure: env.nodeEnv === "production",
  sameSite: "lax",
  path: "/",
});