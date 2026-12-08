const MIN_PROD_JWT_SECRET_LENGTH = 32;

/**
 * Validates environment variables and returns a frozen configuration object.
 * Never logs or includes secret values in error messages.
 */
export function validateEnv(source = process.env) {
  const missing = [];

  const mongodbUrl = typeof source.MONGODB_URL === "string" ? source.MONGODB_URL.trim() : "";
  const jwtSecret = typeof source.JWT_SECRET === "string" ? source.JWT_SECRET.trim() : "";

  if (!mongodbUrl) missing.push("MONGODB_URL");
  if (!jwtSecret) missing.push("JWT_SECRET");

  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }

  const nodeEnv = (typeof source.NODE_ENV === "string" ? source.NODE_ENV.trim() : "") || "development";
  const isProduction = nodeEnv === "production";

  if (isProduction && jwtSecret.length < MIN_PROD_JWT_SECRET_LENGTH) {
    throw new Error(
      `JWT_SECRET must be at least ${MIN_PROD_JWT_SECRET_LENGTH} characters in production`
    );
  }

  if (!isProduction && nodeEnv !== "test" && jwtSecret.length < MIN_PROD_JWT_SECRET_LENGTH) {
    console.warn(
      `[security] JWT_SECRET is shorter than ${MIN_PROD_JWT_SECRET_LENGTH} characters; use a stronger secret before production.`
    );
  }

  const rawPort = source.PORT !== undefined && source.PORT !== "" ? Number(source.PORT) : 5000;
  if (!Number.isInteger(rawPort) || rawPort < 1 || rawPort > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535");
  }

  const email = typeof source.EMAIL === "string" ? source.EMAIL.trim() : "";
  const emailPass =
    typeof source.PASS === "string" && source.PASS.trim()
      ? source.PASS.trim()
      : typeof source.PASSWORD === "string"
        ? source.PASSWORD.trim()
        : "";

  if ((email && !emailPass) || (!email && emailPass)) {
    throw new Error("EMAIL and PASS must both be set when configuring SMTP mail");
  }

  const corsOrigin =
    (typeof source.CLIENT_URL === "string" ? source.CLIENT_URL.trim() : "") ||
    "http://localhost:5173";

  const firebaseProjectId =
    typeof source.FIREBASE_PROJECT_ID === "string" ? source.FIREBASE_PROJECT_ID.trim() : "";

  return Object.freeze({
    port: rawPort,
    nodeEnv,
    isProduction,
    isTest: nodeEnv === "test",
    mongodbUrl,
    jwtSecret,
    corsOrigin,
    email,
    emailPass,
    firebaseProjectId,
  });
}

export function getJwtSecret(source = process.env) {
  const secret = typeof source.JWT_SECRET === "string" ? source.JWT_SECRET.trim() : "";
  if (!secret) {
    throw new Error("JWT_SECRET is not configured");
  }
  return secret;
}
