import crypto from "node:crypto";
import { getJwtSecret } from "../config/env.js";

export const MAX_OTP_ATTEMPTS = 5;
export const OTP_TTL_MS = 5 * 60 * 1000;
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
export const RESET_TOKEN_TTL_MS = 10 * 60 * 1000;

export function generateNumericOtp() {
  return crypto.randomInt(100000, 1000000).toString();
}

export function hashOtp(userId, otp) {
  return crypto
    .createHmac("sha256", getJwtSecret())
    .update(`${String(userId)}:${String(otp)}`)
    .digest("hex");
}

export function generateResetToken() {
  return crypto.randomBytes(32).toString("hex");
}

export function hashResetToken(token) {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
}

export function safeEqualHex(firstHex, secondHex) {
  if (typeof firstHex !== "string" || typeof secondHex !== "string") {
    return false;
  }
  if (firstHex.length === 0 || firstHex.length !== secondHex.length) {
    return false;
  }
  try {
    const a = Buffer.from(firstHex, "hex");
    const b = Buffer.from(secondHex, "hex");
    if (a.length === 0 || a.length !== b.length) {
      return false;
    }
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
