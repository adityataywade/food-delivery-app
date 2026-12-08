import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import AppError from "./AppError.js";

const TOKEN_ERROR_MESSAGES = {
  "auth/id-token-expired": "Firebase ID token has expired",
  "auth/id-token-revoked": "Firebase ID token has been revoked",
  "auth/user-disabled": "This account has been disabled",
  "auth/argument-error": "Invalid Firebase ID token",
  "auth/invalid-id-token": "Invalid Firebase ID token",
};

const CONFIG_ERROR_CODES = new Set([
  "app/invalid-credential",
  "app/invalid-app-options",
  "auth/invalid-credential",
  "auth/project-not-found",
  "auth/insufficient-permission",
]);

const NETWORK_ERROR_CODES = new Set([
  "ETIMEDOUT",
  "ENOTFOUND",
  "ECONNREFUSED",
  "ECONNRESET",
  "EAI_AGAIN",
  "ESOCKETTIMEDOUT",
]);

function hasServiceAccountConfig() {
  return Boolean(
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim() ||
      process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim()
  );
}

function getFirebaseApp() {
  const existing = getApps();
  if (existing.length > 0) {
    return existing[0];
  }

  const serviceAccountRaw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (serviceAccountRaw) {
    let parsed;
    try {
      parsed = JSON.parse(serviceAccountRaw);
    } catch {
      throw new AppError("Google authentication service is misconfigured", 503);
    }
    return initializeApp({
      credential: cert(parsed),
      projectId: parsed.project_id || process.env.FIREBASE_PROJECT_ID?.trim(),
    });
  }

  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  if (!projectId) {
    throw new AppError("Google authentication is not configured on the server", 503);
  }

  return initializeApp({ projectId });
}

export function classifyFirebaseError(error) {
  const code =
    error?.code ||
    error?.errorInfo?.code ||
    error?.cause?.code ||
    "unknown";
  const rawMessage = typeof error?.message === "string" ? error.message : "";
  const causeCode = error?.cause?.code;

  const isNetworkFailure =
    NETWORK_ERROR_CODES.has(code) ||
    NETWORK_ERROR_CODES.has(causeCode) ||
    code === "auth/internal-error" ||
    /Error fetching public keys/i.test(rawMessage) ||
    /\b(ETIMEDOUT|ENOTFOUND|ECONNREFUSED|ECONNRESET|EAI_AGAIN|ESOCKETTIMEDOUT)\b/.test(
      rawMessage
    );

  if (isNetworkFailure) {
    return {
      category: "network",
      code: NETWORK_ERROR_CODES.has(causeCode) ? causeCode : code,
      statusCode: 503,
      publicMessage:
        "Unable to reach Google authentication servers. Please try again.",
    };
  }

  if (CONFIG_ERROR_CODES.has(code)) {
    return {
      category: "configuration",
      code,
      statusCode: 503,
      publicMessage: "Google authentication service is misconfigured",
    };
  }

  if (TOKEN_ERROR_MESSAGES[code]) {
    const isAudienceMismatch = /incorrect "(aud|iss)"/i.test(rawMessage);
    return {
      category: isAudienceMismatch ? "project_mismatch" : "token_invalid",
      code,
      statusCode: 401,
      publicMessage: TOKEN_ERROR_MESSAGES[code],
    };
  }

  return {
    category: "unknown",
    code,
    statusCode: 401,
    publicMessage: "Invalid or expired Firebase ID token",
  };
}

export async function verifyFirebaseIdToken(
  idToken,
  { authClient = null, checkRevoked = hasServiceAccountConfig() } = {}
) {
  if (!idToken || typeof idToken !== "string" || !idToken.trim()) {
    throw new AppError("Firebase ID token is required", 400);
  }

  const auth = authClient || getAuth(getFirebaseApp());

  try {
    const decoded = await auth.verifyIdToken(idToken.trim(), checkRevoked);
    if (!decoded?.email || decoded.email_verified !== true) {
      throw new AppError("Verified Google email is required", 401);
    }
    return decoded;
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    const classified = classifyFirebaseError(error);
    console.error("[firebase-auth] verification failed", {
      category: classified.category,
      code: classified.code,
      checkRevoked,
    });

    throw new AppError(classified.publicMessage, classified.statusCode);
  }
}

export const firebaseVerifier = {
  verifyIdToken: verifyFirebaseIdToken,
};
