const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MOBILE_REGEX = /^\d{10}$/;
const OTP_REGEX = /^\d{6}$/;

export function normalizeEmail(value) {
  if (typeof value !== "string") return "";
  return value.trim().toLowerCase();
}

export function isValidEmail(value) {
  const email = normalizeEmail(value);
  return email.length > 0 && email.length <= 254 && EMAIL_REGEX.test(email);
}

export function validateFullName(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (trimmed.length < 2 || trimmed.length > 80) return null;
  return trimmed;
}

export function validateMobile(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!MOBILE_REGEX.test(trimmed)) return null;
  return trimmed;
}

export function isValidPassword(value) {
  return typeof value === "string" && value.length >= 6 && value.length <= 128;
}

export function isValidOtpFormat(value) {
  return typeof value === "string" && OTP_REGEX.test(value.trim());
}
