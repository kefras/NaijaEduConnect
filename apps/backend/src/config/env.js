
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

export const env = {
  port,
  nodeEnv,
  databaseUrl,
  appOrigin: normalizedAppOrigin,
  providerTokenEncryptionKey,
};
