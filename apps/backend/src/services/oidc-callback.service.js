
import { authorizationCodeGrant } from "openid-client";

import { env } from "../config/env.js";
import { prisma } from "../config/prisma.js";
import { getOidcConfiguration } from "../config/oidc.js";

import { consumeAuthTransaction } from "./auth-transaction.service.js";
import { createSession } from "./session.service.js";

import AppError from "../utils/app-error.js";

/**
 * Resolve a verified Cognito identity to an application user.
 *
 * Identity matching uses issuer + subject, never email alone.
 * New public accounts always receive the learner role.
 */
async function resolveOidcUser({
  issuer,
  subject,
  email,
  fullName,
  prismaClient,
}) {
  const existingUser = await prismaClient.user.findUnique({
    where: {
      authIssuer_authSubject: {
        authIssuer: issuer,
        authSubject: subject,
      },
    },
    select: {
      id: true,
      email: true,
      accountStatus: true,
    },
  });

  if (existingUser) {
    return existingUser;
  }

  const existingEmail = await prismaClient.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (existingEmail) {
    throw new AppError(
      409,
      "ACCOUNT_LINKING_REQUIRED",
      "An account with this email already exists. Account linking is required.",
    );
  }

  const learnerRole = await prismaClient.role.findUnique({
    where: { name: "learner" },
    select: { id: true },
  });

  if (!learnerRole) {
    throw new AppError(
      500,
      "LEARNER_ROLE_NOT_CONFIGURED",
      "The learner role is not configured",
    );
  }

  try {
    return await prismaClient.user.create({
      data: {
        roleId: learnerRole.id,
        email,
        fullName,
        authIssuer: issuer,
        authSubject: subject,
      },
      select: {
        id: true,
        email: true,
        accountStatus: true,
      },
    });
  } catch (error) {
    if (error?.code === "P2002") {
      const concurrentUser = await prismaClient.user.findUnique({
        where: {
          authIssuer_authSubject: {
            authIssuer: issuer,
            authSubject: subject,
          },
        },
        select: {
          id: true,
          email: true,
          accountStatus: true,
        },
      });

      if (concurrentUser) {
        return concurrentUser;
      }

      throw new AppError(
        409,
        "ACCOUNT_REGISTRATION_CONFLICT",
        "The account could not be registered because of an existing account conflict",
      );
    }

    throw error;
  }
}

/**
 * Complete the Cognito Authorization Code + PKCE login.
 */
export async function completeOidcLogin({
  callbackUrl,
  browserBinding,
  prismaClient = prisma,
  now = new Date(),
}) {
  if (
    typeof callbackUrl !== "string" ||
    typeof browserBinding !== "string" ||
    browserBinding.length === 0
  ) {
    throw new AppError(
      400,
      "INVALID_AUTH_CALLBACK",
      "Invalid authentication callback",
    );
  }

  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) {
    throw new AppError(
      400,
      "INVALID_TIMESTAMP",
      "A valid timestamp is required",
    );
  }

  let currentUrl;

  try {
    currentUrl = new URL(callbackUrl);
  } catch {
    throw new AppError(
      400,
      "INVALID_AUTH_CALLBACK",
      "Invalid authentication callback URL",
    );
  }

  const expectedCallback = new URL(env.cognito.callbackUrl);

  if (
    currentUrl.origin !== expectedCallback.origin ||
    currentUrl.pathname !== expectedCallback.pathname
  ) {
    throw new AppError(
      400,
      "INVALID_AUTH_CALLBACK",
      "Unexpected authentication callback URL",
    );
  }

  const state = currentUrl.searchParams.get("state");

  if (!state) {
    throw new AppError(
      400,
      "AUTH_STATE_MISSING",
      "Authentication state is missing",
    );
  }

  // Consume the transaction before exchanging the authorization code.
  const transaction = await consumeAuthTransaction({
    state,
    browserBinding,
    prismaClient,
    now,
  });

  if (!transaction) {
    throw new AppError(
      400,
      "INVALID_AUTH_TRANSACTION",
      "Authentication transaction is invalid or expired",
    );
  }

  let tokenSet;
  let claims;

  // Only OIDC exchange and token-validation errors are mapped here.
  try {
    const configuration = await getOidcConfiguration();

    tokenSet = await authorizationCodeGrant(
      configuration,
      currentUrl,
      {
        expectedState: state,
        expectedNonce: transaction.nonce,
        pkceCodeVerifier: transaction.codeVerifier,
      },
    );

    claims = tokenSet.claims();
   } catch (error) {
    console.error("[OIDC CALLBACK DIAGNOSTIC]", {
      name: error?.name,
      code: error?.code,
      status: error?.status,
      oauthError: error?.error,
      causeName: error?.cause?.name,
      causeCode: error?.cause?.code,
    });

    throw new AppError(
      401,
      "OIDC_AUTHENTICATION_FAILED",
      "Authentication with the identity provider failed",
    );
  }

  if (
    !claims ||
    typeof claims.sub !== "string" ||
    claims.sub.length === 0 ||
    claims.iss !== env.cognito.issuer
  ) {
    throw new AppError(
      401,
      "INVALID_IDENTITY_TOKEN",
      "Cognito returned an invalid identity",
    );
  }

  if (
    typeof claims.email !== "string" ||
    claims.email.trim().length === 0 ||
    claims.email_verified !== true
  ) {
    throw new AppError(
      403,
      "VERIFIED_EMAIL_REQUIRED",
      "A verified email address is required",
    );
  }

  const email = claims.email.trim().toLowerCase();

  const fullName =
    typeof claims.name === "string" && claims.name.trim()
      ? claims.name.trim()
      : [
          claims.given_name,
          claims.family_name,
        ]
          .filter(
            (part) =>
              typeof part === "string" && part.trim().length > 0,
          )
          .join(" ") || email;

  // Database errors are deliberately not disguised as OIDC errors.
  const user = await resolveOidcUser({
    issuer: claims.iss,
    subject: claims.sub,
    email,
    fullName,
    prismaClient,
  });

  const providerTokens = {
    access_token: tokenSet.access_token,
    refresh_token: tokenSet.refresh_token,
    id_token: tokenSet.id_token,
    token_type: tokenSet.token_type,
    expires_in: tokenSet.expires_in,
    scope: tokenSet.scope,
  };

  // createSession verifies that the account is active.
  const sessionResult = await createSession({
    userId: user.id,
    providerTokens,
    prismaClient,
    now,
  });

  return {
    user: {
      id: user.id,
      email: user.email,
    },
    session: sessionResult.session,
    sessionToken: sessionResult.sessionToken,
    csrfToken: sessionResult.csrfToken,
  };
}
