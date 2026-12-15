
import { describe, test, expect, jest, beforeEach } from "@jest/globals";

// Mock external OIDC and internal dependencies before importing the service.
const mockRandomPKCECodeVerifier = jest.fn();
const mockCalculatePKCECodeChallenge = jest.fn();
const mockBuildAuthorizationUrl = jest.fn();
const mockGetOidcConfiguration = jest.fn();
const mockGenerateSecureToken = jest.fn();
const mockCreateAuthTransaction = jest.fn();

jest.unstable_mockModule("openid-client", () => ({
  randomPKCECodeVerifier: mockRandomPKCECodeVerifier,
  calculatePKCECodeChallenge: mockCalculatePKCECodeChallenge,
  buildAuthorizationUrl: mockBuildAuthorizationUrl,
}));

jest.unstable_mockModule("../../src/config/oidc.js", () => ({
  getOidcConfiguration: mockGetOidcConfiguration,
}));

jest.unstable_mockModule("../../src/config/env.js", () => ({
  env: {
    cognito: {
      callbackUrl: "http://localhost:3000/api/auth/callback",
    },
  },
}));

jest.unstable_mockModule("../../src/utils/tokens.js", () => ({
  generateSecureToken: mockGenerateSecureToken,
}));

jest.unstable_mockModule(
  "../../src/services/auth-transaction.service.js",
  () => ({
    createAuthTransaction: mockCreateAuthTransaction,
  }),
);

const { initiateOidcLogin } = await import(
  "../../src/services/oidc-login.service.js"
);

describe("OIDC login service", () => {
  const configuration = { issuer: "mock-cognito-configuration" };
  const now = new Date("2026-12-03T12:00:00.000Z");
  const prismaClient = { authTransaction: {} };

  beforeEach(() => {
    jest.clearAllMocks();

    mockGetOidcConfiguration.mockResolvedValue(configuration);

    mockGenerateSecureToken.mockReturnValue("browser-binding-token");

    mockRandomPKCECodeVerifier.mockReturnValue(
      "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-._~",
    );

    mockCalculatePKCECodeChallenge.mockResolvedValue(
      "mock-pkce-challenge",
    );

    mockCreateAuthTransaction.mockResolvedValue({
      state: "generated-state",
      nonce: "generated-nonce",
      expiresAt: new Date("2026-12-03T12:05:00.000Z"),
    });

    mockBuildAuthorizationUrl.mockReturnValue(
      new URL("https://example.com/authorize"),
    );
  });

  test("initiates login and returns the authorization URL and browser binding", async () => {
    const result = await initiateOidcLogin({
      prismaClient,
      now,
    });

    expect(result.authorizationUrl).toBeInstanceOf(URL);
    expect(result.authorizationUrl.href).toBe(
      "https://example.com/authorize",
    );

    expect(result.browserBinding).toBe("browser-binding-token");
  });

  test("uses the discovered OIDC configuration", async () => {
    await initiateOidcLogin({ prismaClient, now });

    expect(mockGetOidcConfiguration).toHaveBeenCalledTimes(1);

    expect(mockBuildAuthorizationUrl).toHaveBeenCalledWith(
      configuration,
      expect.any(Object),
    );
  });

  test("creates a secure PKCE challenge using S256", async () => {
    await initiateOidcLogin({ prismaClient, now });

    expect(mockRandomPKCECodeVerifier).toHaveBeenCalledTimes(1);

    expect(mockCalculatePKCECodeChallenge).toHaveBeenCalledWith(
      mockRandomPKCECodeVerifier.mock.results[0].value,
    );

    const authorizationParameters =
      mockBuildAuthorizationUrl.mock.calls[0][1];

    expect(authorizationParameters.code_challenge).toBe(
      "mock-pkce-challenge",
    );

    expect(authorizationParameters.code_challenge_method).toBe("S256");
  });

  test("stores the browser binding and PKCE verifier in an authentication transaction", async () => {
    await initiateOidcLogin({ prismaClient, now });

    expect(mockCreateAuthTransaction).toHaveBeenCalledWith({
      browserBinding: "browser-binding-token",
      codeVerifier: mockRandomPKCECodeVerifier.mock.results[0].value,
      prismaClient,
      now,
    });
  });

  test("includes the expected callback URL, scopes, state and nonce", async () => {
    await initiateOidcLogin({ prismaClient, now });

    const authorizationParameters =
      mockBuildAuthorizationUrl.mock.calls[0][1];

    expect(authorizationParameters).toMatchObject({
      redirect_uri: "http://localhost:3000/api/auth/callback",
      scope: "openid email profile",
      response_type: "code",
      state: "generated-state",
      nonce: "generated-nonce",
    });
  });

  test("does not continue when OIDC discovery fails", async () => {
    mockGetOidcConfiguration.mockRejectedValueOnce(
      new Error("OIDC discovery failed"),
    );

    await expect(
      initiateOidcLogin({ prismaClient, now }),
    ).rejects.toThrow("OIDC discovery failed");

    expect(mockCreateAuthTransaction).not.toHaveBeenCalled();
    expect(mockBuildAuthorizationUrl).not.toHaveBeenCalled();
  });

  test("does not build an authorization URL when transaction creation fails", async () => {
    mockCreateAuthTransaction.mockRejectedValueOnce(
      new Error("Transaction storage failed"),
    );

    await expect(
      initiateOidcLogin({ prismaClient, now }),
    ).rejects.toThrow("Transaction storage failed");

    expect(mockBuildAuthorizationUrl).not.toHaveBeenCalled();
  });
});
