
import {
  discovery,
  ClientSecretBasic,
} from "openid-client";

import { env } from "./env.js";

let oidcConfigurationPromise;

/**
 * Discover and cache the Cognito OpenID Connect configuration.
 *
 * The Cognito client secret remains server-side.
 */
export function getOidcConfiguration() {
  if (!oidcConfigurationPromise) {
    oidcConfigurationPromise = discovery(
      new URL(env.cognito.issuer),
      env.cognito.clientId,
      {
        redirect_uris: [env.cognito.callbackUrl],
        response_types: ["code"],
        token_endpoint_auth_method: "client_secret_basic",
      },
      ClientSecretBasic(env.cognito.clientSecret),
    ).catch((error) => {
      // Allow a subsequent request to retry discovery.
      oidcConfigurationPromise = undefined;
      throw error;
    });
  }

  return oidcConfigurationPromise;
}
