
import "dotenv/config";

const port = Number(process.env.PORT || 3000);
const nodeEnv = process.env.NODE_ENV || "development";
const databaseUrl = process.env.DATABASE_URL;

const appOrigin =
  process.env.APP_ORIGIN ||
  (nodeEnv === "development" ? "http://localhost:5173" : "");

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be a valid port number");
}

if (!databaseUrl) {
  throw new Error("DATABASE_URL is required");
}

const encryptionKeyBase64 =
  process.env.PROVIDER_TOKEN_ENCRYPTION_KEY;

if (!encryptionKeyBase64) {
  throw new Error("PROVIDER_TOKEN_ENCRYPTION_KEY is required");
}

const providerTokenEncryptionKey = Buffer.from(
  encryptionKeyBase64,
  "base64",
);

if (
  providerTokenEncryptionKey.length !== 32 ||
  providerTokenEncryptionKey.toString("base64") !== encryptionKeyBase64
) {
  throw new Error(
    "PROVIDER_TOKEN_ENCRYPTION_KEY must be valid Base64 encoding of exactly 32 bytes",
  );
}

if (!appOrigin) {
  throw new Error("APP_ORIGIN is required outside development");
}

function validateUrl(value, variableName, protocols = ["https:"]) {
  try {
    const parsed = new URL(value);

    if (
      !protocols.includes(parsed.protocol) ||
      parsed.username ||
      parsed.password
    ) {
      throw new Error();
    }

    return parsed;
  } catch {
    throw new Error(`${variableName} must be a valid URL`);
  }
}

let normalizedAppOrigin;

try {
  const parsedOrigin = new URL(appOrigin);

  if (
    !["http:", "https:"].includes(parsedOrigin.protocol) ||
    parsedOrigin.username ||
    parsedOrigin.password ||
    parsedOrigin.pathname !== "/" ||
    parsedOrigin.search ||
    parsedOrigin.hash
  ) {
    throw new Error();
  }

  normalizedAppOrigin = parsedOrigin.origin;
} catch {
  throw new Error("APP_ORIGIN must be a valid HTTP or HTTPS origin");
}

// Amazon Cognito configuration
const cognitoRegion = process.env.COGNITO_REGION;
const cognitoUserPoolId = process.env.COGNITO_USER_POOL_ID;
const cognitoIssuer = process.env.COGNITO_ISSUER;
const cognitoDomain = process.env.COGNITO_DOMAIN;
const cognitoClientId = process.env.COGNITO_CLIENT_ID;
const cognitoClientSecret = process.env.COGNITO_CLIENT_SECRET;
const cognitoCallbackUrl = process.env.COGNITO_CALLBACK_URL;
const cognitoLogoutUrl = process.env.COGNITO_LOGOUT_URL;

const cognitoRequired = {
  COGNITO_REGION: cognitoRegion,
  COGNITO_USER_POOL_ID: cognitoUserPoolId,
  COGNITO_ISSUER: cognitoIssuer,
  COGNITO_DOMAIN: cognitoDomain,
  COGNITO_CLIENT_ID: cognitoClientId,
  COGNITO_CLIENT_SECRET: cognitoClientSecret,
  COGNITO_CALLBACK_URL: cognitoCallbackUrl,
  COGNITO_LOGOUT_URL: cognitoLogoutUrl,
};

for (const [name, value] of Object.entries(cognitoRequired)) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`${name} is required`);
  }
}

if (!/^[a-z0-9-]+$/.test(cognitoRegion)) {
  throw new Error("COGNITO_REGION is invalid");
}

if (!cognitoUserPoolId.startsWith(`${cognitoRegion}_`)) {
  throw new Error(
    "COGNITO_USER_POOL_ID must belong to COGNITO_REGION",
  );
}

if (
  !/^[A-Za-z0-9_-]+$/.test(cognitoClientId) ||
  cognitoClientId.length > 128
) {
  throw new Error("COGNITO_CLIENT_ID is invalid");
}

const normalizedIssuer = validateUrl(
  cognitoIssuer,
  "COGNITO_ISSUER",
);

const expectedIssuer =
  `https://cognito-idp.${cognitoRegion}.amazonaws.com/${cognitoUserPoolId}`;

if (normalizedIssuer.href.replace(/\/$/, "") !== expectedIssuer) {
  throw new Error(
    "COGNITO_ISSUER does not match the configured user pool",
  );
}

const normalizedCognitoDomain = validateUrl(
  cognitoDomain,
  "COGNITO_DOMAIN",
);

const normalizedCallbackUrl = validateUrl(
  cognitoCallbackUrl,
  "COGNITO_CALLBACK_URL",
  nodeEnv === "production" ? ["https:"] : ["http:", "https:"],
);

const normalizedLogoutUrl = validateUrl(
  cognitoLogoutUrl,
  "COGNITO_LOGOUT_URL",
  nodeEnv === "production" ? ["https:"] : ["http:", "https:"],
);

if (
  normalizedCallbackUrl.pathname !== "/api/auth/callback" ||
  normalizedCallbackUrl.search ||
  normalizedCallbackUrl.hash
) {
  throw new Error(
    "COGNITO_CALLBACK_URL must point to /api/auth/callback",
  );
}

if (
  normalizedLogoutUrl.origin !== normalizedAppOrigin
) {
  throw new Error(
    "COGNITO_LOGOUT_URL must use the same origin as APP_ORIGIN",
  );
}

export const env = {
  port,
  nodeEnv,
  databaseUrl,
  appOrigin: normalizedAppOrigin,
  providerTokenEncryptionKey,

  cognito: {
    region: cognitoRegion,
    userPoolId: cognitoUserPoolId,
    issuer: normalizedIssuer.href.replace(/\/$/, ""),
    domain: normalizedCognitoDomain.origin,
    clientId: cognitoClientId,
    clientSecret: cognitoClientSecret,
    callbackUrl: normalizedCallbackUrl.href,
    logoutUrl: normalizedLogoutUrl.href,
  },
};
