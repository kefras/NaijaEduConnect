
import {
  describe,
  test,
  expect,
  jest,
  beforeAll,
  beforeEach,
  afterAll,
} from "@jest/globals";

// Authentication middleware dependency.
const mockValidateSession = jest.fn();

// CSRF middleware database dependency.
const mockFindSession = jest.fn();

// Authentication service dependencies.
const mockInitiateOidcLogin = jest.fn();
const mockCompleteOidcLogin = jest.fn();
const mockLogoutSession = jest.fn();

// Mock session validation while keeping the real
// authentication middleware.
jest.unstable_mockModule(
  "../../src/services/session-validation.service.js",
  () => ({
    validateSession: mockValidateSession,
  }),
);

// Mock the Prisma session lookup while keeping the
// real CSRF middleware and token validation.
jest.unstable_mockModule(
  "../../src/config/prisma.js",
  () => ({
    prisma: {
      session: {
        findUnique: mockFindSession,
      },
    },
  }),
);

// Mock authentication services.
jest.unstable_mockModule(
  "../../src/services/oidc-login.service.js",
  () => ({
    initiateOidcLogin: mockInitiateOidcLogin,
  }),
);

jest.unstable_mockModule(
  "../../src/services/oidc-callback.service.js",
  () => ({
    completeOidcLogin: mockCompleteOidcLogin,
  }),
);

jest.unstable_mockModule(
  "../../src/services/logout.service.js",
  () => ({
    logoutSession: mockLogoutSession,
  }),
);

// Import the application after registering the mocks.
const { default: app } = await import("../../src/app.js");
const { env } = await import("../../src/config/env.js");
const { hashToken } = await import("../../src/utils/tokens.js");

describe("Authentication routes integration", () => {
  let server;
  let baseUrl;

  const browserBinding = "test-browser-binding";
  const sessionToken = "test-session-token";
  const csrfToken = "test-csrf-token";
  const sessionId = "test-session-id";

  const getCookies = (response) =>
    response.headers.getSetCookie();

  beforeAll(async () => {
    server = app.listen(0, "127.0.0.1");

    await new Promise((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });

    baseUrl = `http://127.0.0.1:${server.address().port}/api/auth`;
  });

  beforeEach(() => {
    jest.clearAllMocks();

    mockInitiateOidcLogin.mockResolvedValue({
      authorizationUrl: new URL(
        "https://example.com/oauth2/authorize",
      ),
      browserBinding,
    });

    mockCompleteOidcLogin.mockResolvedValue({
      sessionToken,
      csrfToken,
    });

    mockLogoutSession.mockResolvedValue({
      revoked: true,
    });

    mockValidateSession.mockResolvedValue({
      id: sessionId,
    });

    mockFindSession.mockResolvedValue({
      csrfTokenHash: hashToken(csrfToken),
      revokedAt: null,
      idleExpiresAt: new Date(Date.now() + 30 * 60 * 1000),
      absoluteExpiresAt: new Date(Date.now() + 8 * 60 * 60 * 1000),
    });
  });

  afterAll(async () => {
    if (server) {
      await new Promise((resolve, reject) => {
        server.close((error) =>
          error ? reject(error) : resolve(),
        );
      });
    }
  });

  // ==========================================
  // GET /api/auth/login
  // ==========================================

  describe("GET /api/auth/login", () => {
    test("redirects the user to the Cognito authorization page", async () => {
      const response = await fetch(`${baseUrl}/login`, {
        redirect: "manual",
      });

      expect(response.status).toBe(302);

      expect(response.headers.get("location")).toBe(
        "https://example.com/oauth2/authorize",
      );

      expect(mockInitiateOidcLogin).toHaveBeenCalledTimes(1);
    });

    test("sets the temporary browser-binding cookie securely", async () => {
      const response = await fetch(`${baseUrl}/login`, {
        redirect: "manual",
      });

      const cookies = getCookies(response);

      const bindingCookie = cookies.find((cookie) =>
        cookie.startsWith("booking_auth_binding="),
      );

      expect(bindingCookie).toBeDefined();
      expect(bindingCookie).toContain("HttpOnly");
      expect(bindingCookie).toContain("SameSite=Lax");
      expect(bindingCookie).toContain(
        "Path=/api/auth/callback",
      );
    });

    test("prevents caching of the login response", async () => {
      const response = await fetch(`${baseUrl}/login`, {
        redirect: "manual",
      });

      expect(response.headers.get("cache-control")).toBe(
        "no-store, no-cache, must-revalidate",
      );

      expect(response.headers.get("pragma")).toBe("no-cache");
    });

    test("forwards login errors to the error handler", async () => {
      mockInitiateOidcLogin.mockRejectedValueOnce(
        new Error("OIDC discovery failed"),
      );

      const response = await fetch(`${baseUrl}/login`, {
        redirect: "manual",
      });

      expect(response.status).toBe(500);

      expect((await response.json()).error.code).toBe(
        "INTERNAL_SERVER_ERROR",
      );
    });

    test("blocks login requests after the configured limit", async () => {
      // Four login requests have already been made by the tests above.
      // Six more should be accepted, bringing the total to ten.

      for (let i = 0; i < 6; i++) {
        const response = await fetch(`${baseUrl}/login`, {
          redirect: "manual",
        });

        expect(response.status).toBe(302);
      }

      // The eleventh request must be rejected.
      const response = await fetch(`${baseUrl}/login`, {
        redirect: "manual",
      });

      expect(response.status).toBe(429);

      const body = await response.json();

      expect(body.error.code).toBe("RATE_LIMIT_EXCEEDED");

      expect(body.error.message).toBe(
        "Too many authentication requests. Please try again later.",
      );

      expect(response.headers.get("ratelimit-limit")).toBe("10");

      expect(mockInitiateOidcLogin).toHaveBeenCalledTimes(6);
    });
  });

  // ==========================================
  // GET /api/auth/callback
  // ==========================================

  describe("GET /api/auth/callback", () => {
    test("completes authentication and redirects to the frontend", async () => {
      const response = await fetch(
        `${baseUrl}/callback?code=test-authorization-code&state=test-state`,
        {
          headers: {
            Cookie: `booking_auth_binding=${browserBinding}`,
          },
          redirect: "manual",
        },
      );

      expect(response.status).toBe(303);

      expect(response.headers.get("location")).toBe(
        env.appOrigin,
      );

      expect(mockCompleteOidcLogin).toHaveBeenCalledTimes(1);
    });

    test("passes the callback URL and browser binding to the OIDC service", async () => {
      await fetch(
        `${baseUrl}/callback?code=test-authorization-code&state=test-state`,
        {
          headers: {
            Cookie: `booking_auth_binding=${browserBinding}`,
          },
          redirect: "manual",
        },
      );

      expect(mockCompleteOidcLogin).toHaveBeenCalledWith({
        callbackUrl: expect.stringContaining(
          "/api/auth/callback?code=test-authorization-code&state=test-state",
        ),
        browserBinding,
      });
    });

    test("sets the application session cookie as HttpOnly", async () => {
      const response = await fetch(
        `${baseUrl}/callback?code=test-code&state=test-state`,
        {
          headers: {
            Cookie: `booking_auth_binding=${browserBinding}`,
          },
          redirect: "manual",
        },
      );

      const cookies = getCookies(response);

      const sessionCookie = cookies.find((cookie) =>
        cookie.startsWith("booking_session="),
      );

      expect(sessionCookie).toBeDefined();
      expect(sessionCookie).toContain(sessionToken);
      expect(sessionCookie).toContain("HttpOnly");
      expect(sessionCookie).toContain("SameSite=Lax");
    });

    test("sets a JavaScript-readable CSRF cookie", async () => {
      const response = await fetch(
        `${baseUrl}/callback?code=test-code&state=test-state`,
        {
          headers: {
            Cookie: `booking_auth_binding=${browserBinding}`,
          },
          redirect: "manual",
        },
      );

      const cookies = getCookies(response);

      const csrfCookie = cookies.find((cookie) =>
        cookie.startsWith("booking_csrf="),
      );

      expect(csrfCookie).toBeDefined();
      expect(csrfCookie).toContain(csrfToken);
      expect(csrfCookie).toContain("SameSite=Lax");
      expect(csrfCookie).not.toContain("HttpOnly");
    });

    test("clears the temporary browser-binding cookie", async () => {
      const response = await fetch(
        `${baseUrl}/callback?code=test-code&state=test-state`,
        {
          headers: {
            Cookie: `booking_auth_binding=${browserBinding}`,
          },
          redirect: "manual",
        },
      );

      const cookies = getCookies(response);

      const clearedCookie = cookies.find((cookie) =>
        cookie.startsWith("booking_auth_binding="),
      );

      expect(clearedCookie).toBeDefined();
      expect(clearedCookie).toContain(
        "Expires=Thu, 01 Jan 1970 00:00:00 GMT",
      );
    });

    test("prevents caching of the callback response", async () => {
      const response = await fetch(
        `${baseUrl}/callback?code=test-code&state=test-state`,
        {
          headers: {
            Cookie: `booking_auth_binding=${browserBinding}`,
          },
          redirect: "manual",
        },
      );

      expect(response.headers.get("cache-control")).toBe(
        "no-store, no-cache, must-revalidate",
      );

      expect(response.headers.get("pragma")).toBe("no-cache");
    });

    test("clears the browser-binding cookie when authentication fails", async () => {
      mockCompleteOidcLogin.mockRejectedValueOnce(
        new Error("Authentication failed"),
      );

      const response = await fetch(
        `${baseUrl}/callback?code=invalid-code&state=invalid-state`,
        {
          headers: {
            Cookie: `booking_auth_binding=${browserBinding}`,
          },
          redirect: "manual",
        },
      );

      expect(response.status).toBe(500);

      const cookies = getCookies(response);

      const clearedCookie = cookies.find((cookie) =>
        cookie.startsWith("booking_auth_binding="),
      );

      expect(clearedCookie).toBeDefined();
      expect(clearedCookie).toContain(
        "Expires=Thu, 01 Jan 1970 00:00:00 GMT",
      );
    });

    test("blocks callback requests after the configured limit", async () => {
      // Seven callback requests have already been made above.
      // Thirteen more should be accepted, bringing the total to twenty.

      for (let i = 0; i < 13; i++) {
        const response = await fetch(
          `${baseUrl}/callback?code=test-code&state=test-state`,
          {
            headers: {
              Cookie: `booking_auth_binding=${browserBinding}`,
            },
            redirect: "manual",
          },
        );

        expect(response.status).toBe(303);
      }

      // The twenty-first request must be rejected.
      const response = await fetch(
        `${baseUrl}/callback?code=test-code&state=test-state`,
        {
          headers: {
            Cookie: `booking_auth_binding=${browserBinding}`,
          },
          redirect: "manual",
        },
      );

      expect(response.status).toBe(429);

      const body = await response.json();

      expect(body.error.code).toBe("RATE_LIMIT_EXCEEDED");

      expect(body.error.message).toBe(
        "Too many authentication requests. Please try again later.",
      );

      expect(response.headers.get("ratelimit-limit")).toBe("20");

      expect(mockCompleteOidcLogin).toHaveBeenCalledTimes(13);
    });
  });

  // ==========================================
  // POST /api/auth/logout
  // ==========================================

  describe("POST /api/auth/logout", () => {
    test("successfully logs out and clears session cookies", async () => {
      const response = await fetch(`${baseUrl}/logout`, {
        method: "POST",
        headers: {
          Cookie: `booking_session=${sessionToken}`,
          "X-CSRF-Token": csrfToken,
          Origin: env.appOrigin,
        },
      });

      expect(response.status).toBe(200);

      const body = await response.json();

      expect(body.message).toBe("Successfully logged out");
      expect(body.data).toEqual({ revoked: true });

      expect(mockValidateSession).toHaveBeenCalledWith({
        sessionToken,
      });

      expect(mockFindSession).toHaveBeenCalled();

      expect(mockLogoutSession).toHaveBeenCalledWith({
        sessionId,
      });

      const cookies = getCookies(response);

      const clearedSessionCookie = cookies.find((cookie) =>
        cookie.startsWith("booking_session="),
      );

      const clearedCsrfCookie = cookies.find((cookie) =>
        cookie.startsWith("booking_csrf="),
      );

      expect(clearedSessionCookie).toBeDefined();
      expect(clearedCsrfCookie).toBeDefined();

      expect(clearedSessionCookie).toContain(
        "Expires=Thu, 01 Jan 1970 00:00:00 GMT",
      );

      expect(clearedCsrfCookie).toContain(
        "Expires=Thu, 01 Jan 1970 00:00:00 GMT",
      );
    });

    test("rejects logout requests without a session cookie", async () => {
      const response = await fetch(`${baseUrl}/logout`, {
        method: "POST",
        headers: {
          "X-CSRF-Token": csrfToken,
          Origin: env.appOrigin,
        },
      });

      expect(response.status).toBe(401);

      expect(mockValidateSession).not.toHaveBeenCalled();
      expect(mockLogoutSession).not.toHaveBeenCalled();
    });

    test("rejects logout requests with an invalid CSRF token", async () => {
      const response = await fetch(`${baseUrl}/logout`, {
        method: "POST",
        headers: {
          Cookie: `booking_session=${sessionToken}`,
          "X-CSRF-Token": "incorrect-csrf-token",
          Origin: env.appOrigin,
        },
      });

      expect(response.status).toBe(403);

      expect(mockValidateSession).toHaveBeenCalled();
      expect(mockFindSession).toHaveBeenCalled();
      expect(mockLogoutSession).not.toHaveBeenCalled();
    });

    test("rejects logout requests from an untrusted origin", async () => {
      const response = await fetch(`${baseUrl}/logout`, {
        method: "POST",
        headers: {
          Cookie: `booking_session=${sessionToken}`,
          "X-CSRF-Token": csrfToken,
          Origin: "https://untrusted.example.com",
        },
      });

      expect(response.status).toBe(403);

      expect(mockFindSession).toHaveBeenCalled();
      expect(mockLogoutSession).not.toHaveBeenCalled();
    });
  });
});
