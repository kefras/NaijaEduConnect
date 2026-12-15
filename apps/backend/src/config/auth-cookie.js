
import { env } from "./env.js";

export const AUTH_BINDING_COOKIE_NAME = "booking_auth_binding";

export const AUTH_BINDING_COOKIE_OPTIONS = Object.freeze({
  httpOnly: true,
  secure: env.nodeEnv === "production",
  sameSite: "lax",
  path: "/api/auth/callback",
  maxAge: 5 * 60 * 1000,
});

export const AUTH_BINDING_COOKIE_CLEAR_OPTIONS = Object.freeze({
  httpOnly: true,
  secure: env.nodeEnv === "production",
  sameSite: "lax",
  path: "/api/auth/callback",
});
