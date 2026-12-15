
import {
  randomPKCECodeVerifier,
  calculatePKCECodeChallenge,
  buildAuthorizationUrl,
} from "openid-client";

import { getOidcConfiguration } from "../config/oidc.js";
import { env } from "../config/env.js";
import { generateSecureToken } from "../utils/tokens.js";
import { createAuthTransaction } from "./auth-transaction.service.js";

/**
 * Initiate Cognito authorization using OAuth 2.0
 * Authorization Code Flow with PKCE.
 */
export async function initiateOidcLogin({
  prismaClient,
  now = new Date(),
} = {}) {
  const configuration = await getOidcConfiguration();

  // Generate an independent browser-binding token.
  const browserBinding = generateSecureToken();

  // Generate PKCE verifier and S256 challenge.
  const codeVerifier = randomPKCECodeVerifier();

  const codeChallenge =
    await calculatePKCECodeChallenge(codeVerifier);

  // Store the verifier securely and generate state and nonce.
  const transaction = await createAuthTransaction({
    browserBinding,
    codeVerifier,
    prismaClient,
    now,
  });

  // Build the Cognito authorization URL using the exact
  // state and nonce stored in the authentication transaction.
  const authorizationUrl = buildAuthorizationUrl(configuration, {
    redirect_uri: env.cognito.callbackUrl,
    scope: "openid email profile",
    response_type: "code",
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
    state: transaction.state,
    nonce: transaction.nonce,
  });

  return {
    authorizationUrl,
    browserBinding,
  };
}
