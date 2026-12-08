const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function resolveSameSite(isProduction) {
  const configured = process.env.COOKIE_SAME_SITE?.trim().toLowerCase();
  if (configured === "strict" || configured === "lax" || configured === "none") {
    return configured;
  }
  return isProduction ? "lax" : "strict";
}

export function getAuthCookieOptions(isProduction = process.env.NODE_ENV === "production") {
  const sameSite = resolveSameSite(isProduction);
  return {
    httpOnly: true,
    secure: isProduction || sameSite === "none",
    sameSite,
    maxAge: SEVEN_DAYS_MS,
  };
}

export function getClearCookieOptions(isProduction = process.env.NODE_ENV === "production") {
  const sameSite = resolveSameSite(isProduction);
  return {
    httpOnly: true,
    secure: isProduction || sameSite === "none",
    sameSite,
  };
}
