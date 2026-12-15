
import {
  describe,
  test,
  expect,
  jest,
  beforeEach,
} from "@jest/globals";

const mockAuthorizationCodeGrant = jest.fn();
const mockGetOidcConfiguration = jest.fn();
const mockConsumeAuthTransaction = jest.fn();
const mockCreateSession = jest.fn();

jest.unstable_mockModule("openid-client", () => ({
  authorizationCodeGrant: mockAuthorizationCodeGrant,
}));

jest.unstable_mockModule("../../src/config/env.js", () => ({
  env: {
    cognito: {
      issuer:
        "https://cognito-idp.us-east-1.amazonaws.com/us-east-1_testPool",
      callbackUrl: "http://localhost:3000/api/auth/callback",
    },
  },
}));

jest.unstable_mockModule("../../src/config/prisma.js", () => ({
  prisma: {},
}));

jest.unstable_mockModule("../../src/config/oidc.js", () => ({
  getOidcConfiguration: mockGetOidcConfiguration,
}));

jest.unstable_mockModule(
  "../../src/services/auth-transaction.service.js",
  () => ({
    consumeAuthTransaction: mockConsumeAuthTransaction,
  }),
);

jest.unstable_mockModule(
  "../../src/services/session.service.js",
  () => ({
    createSession: mockCreateSession,
  }),
);

const { completeOidcLogin } = await import(
  "../../src/services/oidc-callback.service.js"
);

describe("OIDC callback service", () => {
  const now = new Date("2026-12-03T12:00:00.000Z");

  const callbackUrl =
    "http://localhost:3000/api/auth/callback?code=test-code&state=test-state";

  const browserBinding = "test-browser-binding";

  const transaction = {
    codeVerifier: "test-code-verifier",
    nonce: "test-nonce",
    nonceHash: "test-nonce-hash",
  };

  const claims = {
    iss: "https://cognito-idp.us-east-1.amazonaws.com/us-east-1_testPool",
    sub: "cognito-user-123",
    email: "learner@example.com",
    email_verified: true,
    name: "Test Learner",
  };

  const tokenSet = {
    access_token: "test-access-token",
    refresh_token: "test-refresh-token",
    id_token: "test-id-token",
    token_type: "Bearer",
    expires_in: 3600,
    scope: "openid email profile",
    claims: jest.fn(),
  };

  let prismaClient;

  beforeEach(() => {
    jest.clearAllMocks();

    prismaClient = {
      user: {
        findUnique: jest.fn(),
        create: jest.fn(),
      },
      role: {
        findUnique: jest.fn(),
      },
    };

    mockGetOidcConfiguration.mockResolvedValue({
      issuer: "mock-cognito-configuration",
    });

    mockConsumeAuthTransaction.mockResolvedValue(transaction);

    tokenSet.claims.mockReturnValue(claims);

    mockAuthorizationCodeGrant.mockResolvedValue(tokenSet);

    mockCreateSession.mockResolvedValue({
      session: { id: "session-123" },
      sessionToken: "session-token",
      csrfToken: "csrf-token",
    });
  });

  test("rejects a missing OAuth state", async () => {
    await expect(
      completeOidcLogin({
        callbackUrl:
          "http://localhost:3000/api/auth/callback?code=test-code",
        browserBinding,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      code: "AUTH_STATE_MISSING",
    });

    expect(mockConsumeAuthTransaction).not.toHaveBeenCalled();
  });

  test("rejects an unexpected callback URL", async () => {
    await expect(
      completeOidcLogin({
        callbackUrl:
          "http://localhost:3000/another-path?code=test-code&state=test-state",
        browserBinding,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      code: "INVALID_AUTH_CALLBACK",
    });
  });

  test("rejects an invalid authentication transaction", async () => {
    mockConsumeAuthTransaction.mockResolvedValue(null);

    await expect(
      completeOidcLogin({
        callbackUrl,
        browserBinding,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      code: "INVALID_AUTH_TRANSACTION",
    });

    expect(mockAuthorizationCodeGrant).not.toHaveBeenCalled();
  });

  test("exchanges the authorization code using state, nonce and PKCE", async () => {
    prismaClient.user.findUnique.mockResolvedValue({
      id: "user-123",
      email: "learner@example.com",
      accountStatus: "active",
    });

    await completeOidcLogin({
      callbackUrl,
      browserBinding,
      prismaClient,
      now,
    });

    expect(mockAuthorizationCodeGrant).toHaveBeenCalledWith(
      expect.any(Object),
      expect.any(URL),
      {
        expectedState: "test-state",
        expectedNonce: transaction.nonce,
        pkceCodeVerifier: transaction.codeVerifier,
      },
    );
  });

  test("creates a session for an existing Cognito user", async () => {
    const existingUser = {
      id: "user-123",
      email: "learner@example.com",
      accountStatus: "active",
    };

    prismaClient.user.findUnique.mockResolvedValue(existingUser);

    const result = await completeOidcLogin({
      callbackUrl,
      browserBinding,
      prismaClient,
      now,
    });

    expect(result.user).toEqual({
      id: "user-123",
      email: "learner@example.com",
    });

    expect(mockCreateSession).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-123",
        prismaClient,
        now,
      }),
    );

    expect(result.sessionToken).toBe("session-token");
    expect(result.csrfToken).toBe("csrf-token");
  });

  test("registers a new Cognito user with the learner role", async () => {
    const newUser = {
      id: "new-user-123",
      email: "learner@example.com",
      accountStatus: "active",
    };

    prismaClient.user.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);

    prismaClient.role.findUnique.mockResolvedValue({
      id: "learner-role-id",
    });

    prismaClient.user.create.mockResolvedValue(newUser);

    const result = await completeOidcLogin({
      callbackUrl,
      browserBinding,
      prismaClient,
      now,
    });

    expect(prismaClient.role.findUnique).toHaveBeenCalledWith({
      where: { name: "learner" },
      select: { id: true },
    });

    expect(prismaClient.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          roleId: "learner-role-id",
          email: "learner@example.com",
          fullName: "Test Learner",
          authIssuer: claims.iss,
          authSubject: claims.sub,
        },
      }),
    );

    expect(result.user.id).toBe("new-user-123");
  });

  test("rejects automatic account linking by email", async () => {
    prismaClient.user.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: "existing-user-123" });

    await expect(
      completeOidcLogin({
        callbackUrl,
        browserBinding,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      code: "ACCOUNT_LINKING_REQUIRED",
    });

    expect(prismaClient.user.create).not.toHaveBeenCalled();
    expect(mockCreateSession).not.toHaveBeenCalled();
  });

  test("rejects an unverified email address", async () => {
    tokenSet.claims.mockReturnValue({
      ...claims,
      email_verified: false,
    });

    await expect(
      completeOidcLogin({
        callbackUrl,
        browserBinding,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      code: "VERIFIED_EMAIL_REQUIRED",
    });

    expect(prismaClient.user.findUnique).not.toHaveBeenCalled();
  });

  test("rejects an identity with an unexpected issuer", async () => {
    tokenSet.claims.mockReturnValue({
      ...claims,
      iss: "https://unexpected-issuer.example.com",
    });

    await expect(
      completeOidcLogin({
        callbackUrl,
        browserBinding,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      code: "INVALID_IDENTITY_TOKEN",
    });

    expect(mockCreateSession).not.toHaveBeenCalled();
  });

  test("rejects when OIDC token exchange fails", async () => {
    mockAuthorizationCodeGrant.mockRejectedValue(
      new Error("Token exchange failed"),
    );

    await expect(
      completeOidcLogin({
        callbackUrl,
        browserBinding,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      code: "OIDC_AUTHENTICATION_FAILED",
    });

    expect(mockCreateSession).not.toHaveBeenCalled();
  });

  test("does not hide database errors as OIDC failures", async () => {
    prismaClient.user.findUnique.mockRejectedValue(
      new Error("Database unavailable"),
    );

    await expect(
      completeOidcLogin({
        callbackUrl,
        browserBinding,
        prismaClient,
        now,
      }),
    ).rejects.toThrow("Database unavailable");
  });

  test("does not create a session when session creation fails", async () => {
    prismaClient.user.findUnique.mockResolvedValue({
      id: "user-123",
      email: "learner@example.com",
      accountStatus: "active",
    });

    mockCreateSession.mockRejectedValue(
      new Error("Account is inactive"),
    );

    await expect(
      completeOidcLogin({
        callbackUrl,
        browserBinding,
        prismaClient,
        now,
      }),
    ).rejects.toThrow("Account is inactive");
  });
});
