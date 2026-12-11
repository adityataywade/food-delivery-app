import AppError from "./AppError.js";

const ALLOWED_RESTAURANT_FIELDS = new Set([
  "name",
  "description",
  "image",
  "cuisine",
  "address",
  "deliveryTime",
  "priceForTwo",
  "isOpen",
]);

const ALLOWED_FOOD_FIELDS = new Set([
  "name",
  "description",
  "price",
  "category",
  "image",
  "isVeg",
  "isAvailable",
]);

export const OWNER_ALLOWED_TRANSITIONS = Object.freeze({
  placed: new Set(["confirmed", "cancelled"]),
  confirmed: new Set(["preparing", "cancelled"]),
  preparing: new Set(["ready"]),
});

export function validateImageUrl(value, fieldName = "Image URL") {
  if (typeof value !== "string") {
    throw new AppError(`${fieldName} must be a valid URL string`, 400);
  }
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 500) {
    throw new AppError(
      `${fieldName} is required and must not exceed 500 characters`,
      400
    );
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new AppError(`${fieldName} must be a valid http or https URL`, 400);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new AppError(`${fieldName} must use http or https protocol`, 400);
  }
  return trimmed;
}

function validateString(value, fieldName, minLen, maxLen, { required = true } = {}) {
  if (value === undefined || value === null) {
    if (required) throw new AppError(`${fieldName} is required`, 400);
    return undefined;
  }
  if (typeof value !== "string") {
    throw new AppError(`${fieldName} must be a string`, 400);
  }
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (!trimmed && !required) return "";
  if (trimmed.length < minLen || trimmed.length > maxLen) {
    throw new AppError(
      `${fieldName} must be between ${minLen} and ${maxLen} characters`,
      400
    );
  }
  return trimmed;
}

function validateNumber(value, fieldName, { min = 0, max = 100000, integer = false } = {}) {
  if (typeof value !== "number" && typeof value !== "string") {
    throw new AppError(`${fieldName} must be a valid number`, 400);
  }
  const raw = typeof value === "number" ? value : String(value).trim();
  if (raw === "") {
    throw new AppError(`${fieldName} is required`, 400);
  }
  const num = Number(raw);
  if (!Number.isFinite(num) || num < min || num > max) {
    throw new AppError(`${fieldName} must be between ${min} and ${max}`, 400);
  }
  if (integer && !Number.isInteger(num)) {
    throw new AppError(`${fieldName} must be a whole number`, 400);
  }
  return num;
}

function validateCuisine(value) {
  let list = [];
  if (Array.isArray(value)) {
    list = value;
  } else if (typeof value === "string") {
    list = value.split(",");
  } else {
    throw new AppError("Cuisine must be a non-empty list of cuisines", 400);
  }

  const cleaned = list
    .map((item) => (typeof item === "string" ? item.trim().replace(/\s+/g, " ") : ""))
    .filter(Boolean);

  if (cleaned.length === 0 || cleaned.length > 10) {
    throw new AppError("Please provide between 1 and 10 cuisines", 400);
  }

  for (const item of cleaned) {
    if (item.length < 2 || item.length > 40) {
      throw new AppError("Each cuisine name must be 2-40 characters", 400);
    }
  }

  return [...new Set(cleaned)];
}

export function validateRestaurantPayload(body = {}, { partial = false } = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AppError("Invalid restaurant payload", 400);
  }

  const keys = Object.keys(body);
  if (keys.includes("owner") || keys.includes("rating") || keys.includes("role")) {
    throw new AppError("Protected restaurant fields cannot be modified", 403);
  }

  const invalid = keys.filter((k) => !ALLOWED_RESTAURANT_FIELDS.has(k));
  if (invalid.length > 0) {
    throw new AppError(`Unsupported restaurant field: ${invalid[0]}`, 400);
  }

  if (partial && keys.length === 0) {
    throw new AppError("At least one restaurant field is required", 400);
  }

  const result = {};

  if (!partial || body.name !== undefined) {
    result.name = validateString(body.name, "Restaurant name", 2, 100);
  }
  if (body.description !== undefined) {
    result.description = validateString(body.description, "Description", 0, 500, {
      required: false,
    });
  } else if (!partial) {
    result.description = "";
  }
  if (!partial || body.image !== undefined) {
    result.image = validateImageUrl(body.image, "Restaurant image");
  }
  if (!partial || body.cuisine !== undefined) {
    result.cuisine = validateCuisine(body.cuisine);
  }
  if (!partial || body.address !== undefined) {
    result.address = validateString(body.address, "Address", 5, 200);
  }
  if (!partial || body.deliveryTime !== undefined) {
    result.deliveryTime = validateNumber(body.deliveryTime, "Delivery time", {
      min: 5,
      max: 180,
      integer: true,
    });
  }
  if (!partial || body.priceForTwo !== undefined) {
    result.priceForTwo = validateNumber(body.priceForTwo, "Price for two", {
      min: 50,
      max: 50000,
    });
  }
  if (body.isOpen !== undefined) {
    if (typeof body.isOpen !== "boolean") {
      throw new AppError("isOpen must be a boolean", 400);
    }
    result.isOpen = body.isOpen;
  }

  return result;
}

export function validateFoodPayload(body = {}, { partial = false } = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AppError("Invalid food payload", 400);
  }

  const keys = Object.keys(body);
  if (keys.includes("restaurant")) {
    throw new AppError("Food restaurant reference cannot be modified", 403);
  }

  const invalid = keys.filter((k) => !ALLOWED_FOOD_FIELDS.has(k));
  if (invalid.length > 0) {
    throw new AppError(`Unsupported food field: ${invalid[0]}`, 400);
  }

  if (partial && keys.length === 0) {
    throw new AppError("At least one food field is required", 400);
  }

  const result = {};

  if (!partial || body.name !== undefined) {
    result.name = validateString(body.name, "Food name", 2, 100);
  }
  if (body.description !== undefined) {
    result.description = validateString(body.description, "Description", 0, 400, {
      required: false,
    });
  } else if (!partial) {
    result.description = "";
  }
  if (!partial || body.price !== undefined) {
    result.price = validateNumber(body.price, "Price", {
      min: 1,
      max: 50000,
    });
  }
  if (!partial || body.category !== undefined) {
    result.category = validateString(body.category, "Category", 2, 50);
  }
  if (!partial || body.image !== undefined) {
    result.image = validateImageUrl(body.image, "Food image");
  }
  if (body.isVeg !== undefined) {
    if (typeof body.isVeg !== "boolean") {
      throw new AppError("isVeg must be a boolean", 400);
    }
    result.isVeg = body.isVeg;
  } else if (!partial) {
    result.isVeg = true;
  }
  if (body.isAvailable !== undefined) {
    if (typeof body.isAvailable !== "boolean") {
      throw new AppError("isAvailable must be a boolean", 400);
    }
    result.isAvailable = body.isAvailable;
  } else if (!partial) {
    result.isAvailable = true;
  }

  return result;
}
