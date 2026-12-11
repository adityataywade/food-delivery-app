import AppError from "./AppError.js";
import { validateFullName, validateMobile } from "./validators.js";

const PINCODE_REGEX = /^[1-9]\d{5}$/;
const ALLOWED_LABELS = new Set(["Home", "Work", "Other"]);
const ALLOWED_ADDRESS_FIELDS = new Set([
  "label",
  "fullName",
  "mobile",
  "houseNumber",
  "street",
  "landmark",
  "area",
  "city",
  "state",
  "pincode",
  "isDefault",
]);

function validateTextField(value, fieldName, minLen, maxLen, { required = true } = {}) {
  if (value === undefined || value === null) {
    if (required) {
      throw new AppError(`${fieldName} is required`, 400);
    }
    return undefined;
  }
  if (typeof value !== "string") {
    throw new AppError(`${fieldName} must be a string`, 400);
  }
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (!trimmed && !required) {
    return "";
  }
  if (trimmed.length < minLen || trimmed.length > maxLen) {
    throw new AppError(
      `${fieldName} must be between ${minLen} and ${maxLen} characters`,
      400
    );
  }
  return trimmed;
}

export function validateAddressPayload(body = {}, { partial = false } = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AppError("Invalid address payload", 400);
  }

  const keys = Object.keys(body);
  if (keys.includes("role")) {
    throw new AppError("Role cannot be modified", 403);
  }

  const invalidKeys = keys.filter((k) => !ALLOWED_ADDRESS_FIELDS.has(k));
  if (invalidKeys.length > 0) {
    throw new AppError(`Unsupported address field: ${invalidKeys[0]}`, 400);
  }

  if (partial && keys.length === 0) {
    throw new AppError("At least one address field is required to update", 400);
  }

  const result = {};

  if (!partial || body.label !== undefined) {
    const label = body.label === undefined ? "Home" : String(body.label).trim();
    if (!ALLOWED_LABELS.has(label)) {
      throw new AppError("Label must be Home, Work, or Other", 400);
    }
    result.label = label;
  }

  if (!partial || body.fullName !== undefined) {
    const fullName = validateFullName(body.fullName);
    if (!fullName) {
      throw new AppError("Full name must be between 2 and 80 characters", 400);
    }
    result.fullName = fullName;
  }

  if (!partial || body.mobile !== undefined) {
    const mobile = validateMobile(body.mobile);
    if (!mobile) {
      throw new AppError("Mobile number must be exactly 10 digits", 400);
    }
    result.mobile = mobile;
  }

  if (!partial || body.houseNumber !== undefined) {
    result.houseNumber = validateTextField(body.houseNumber, "House number", 1, 60);
  }

  if (!partial || body.street !== undefined) {
    result.street = validateTextField(body.street, "Street", 2, 120);
  }

  if (body.landmark !== undefined) {
    result.landmark = validateTextField(body.landmark, "Landmark", 0, 120, {
      required: false,
    });
  } else if (!partial) {
    result.landmark = "";
  }

  if (!partial || body.area !== undefined) {
    result.area = validateTextField(body.area, "Area", 2, 100);
  }

  if (!partial || body.city !== undefined) {
    result.city = validateTextField(body.city, "City", 2, 80);
  }

  if (!partial || body.state !== undefined) {
    result.state = validateTextField(body.state, "State", 2, 80);
  }

  if (!partial || body.pincode !== undefined) {
    if (typeof body.pincode !== "string" && typeof body.pincode !== "number") {
      throw new AppError("Valid 6-digit Indian PIN code is required", 400);
    }
    const pincode = String(body.pincode).trim();
    if (!PINCODE_REGEX.test(pincode)) {
      throw new AppError("PIN code must be a valid 6-digit Indian PIN code", 400);
    }
    result.pincode = pincode;
  }

  if (body.isDefault !== undefined) {
    if (typeof body.isDefault !== "boolean") {
      throw new AppError("isDefault must be a boolean", 400);
    }
    result.isDefault = body.isDefault;
  }

  return result;
}
