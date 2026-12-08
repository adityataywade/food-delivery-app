import AppError from "./AppError.js";

const MAX_SEARCH_LENGTH = 100;
const MAX_FILTER_LENGTH = 60;
const DEFAULT_RESTAURANT_LIMIT = 12;
const DEFAULT_FOOD_LIMIT = 20;
const MAX_LIMIT = 50;

export const RESTAURANT_SORT_MAP = Object.freeze({
  recommended: { createdAt: -1, _id: 1 },
  rating_desc: { rating: -1, _id: 1 },
  rating_asc: { rating: 1, _id: 1 },
  deliveryTime_asc: { deliveryTime: 1, _id: 1 },
  deliveryTime_desc: { deliveryTime: -1, _id: 1 },
  price_asc: { priceForTwo: 1, _id: 1 },
  price_desc: { priceForTwo: -1, _id: 1 },
});

export const FOOD_SORT_MAP = Object.freeze({
  recommended: { createdAt: 1, _id: 1 },
  price_asc: { price: 1, _id: 1 },
  price_desc: { price: -1, _id: 1 },
  name_asc: { name: 1, _id: 1 },
  name_desc: { name: -1, _id: 1 },
});

export function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function assertSingleString(value, fieldName, maxLength = MAX_SEARCH_LENGTH) {
  if (typeof value !== "string") {
    throw new AppError(`Invalid ${fieldName} parameter`, 400);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new AppError(
      `${fieldName} must not exceed ${maxLength} characters`,
      400
    );
  }
  return trimmed;
}

function parsePositiveInt(value, fieldName, defaultValue, maxValue = Number.MAX_SAFE_INTEGER) {
  if (value === undefined || value === "") {
    return defaultValue;
  }
  if (typeof value !== "string" && typeof value !== "number") {
    throw new AppError(`${fieldName} must be a positive integer`, 400);
  }
  const str = String(value).trim();
  if (!/^\d+$/.test(str)) {
    throw new AppError(`${fieldName} must be a positive integer`, 400);
  }
  const num = Number(str);
  if (!Number.isSafeInteger(num) || num < 1 || num > maxValue) {
    throw new AppError(
      maxValue < Number.MAX_SAFE_INTEGER
        ? `${fieldName} must be an integer between 1 and ${maxValue}`
        : `${fieldName} must be a positive integer`,
      400
    );
  }
  return num;
}

function parseBooleanQuery(value, fieldName) {
  if (value === undefined || value === "") {
    return undefined;
  }
  if (typeof value !== "string") {
    throw new AppError(`${fieldName} must be 'true' or 'false'`, 400);
  }
  const normalized = value.trim().toLowerCase();
  if (normalized === "true") return true;
  if (normalized === "false") return false;
  throw new AppError(`${fieldName} must be 'true' or 'false'`, 400);
}

const ALLOWED_RESTAURANT_QUERY_KEYS = new Set([
  "q",
  "cuisine",
  "minRating",
  "isOpen",
  "sort",
  "page",
  "limit",
]);

const ALLOWED_FOOD_QUERY_KEYS = new Set([
  "q",
  "category",
  "isVeg",
  "sort",
  "page",
  "limit",
]);

function assertAllowedQueryKeys(query, allowedKeys) {
  for (const key of Object.keys(query)) {
    if (!allowedKeys.has(key)) {
      throw new AppError(`Unsupported query parameter: ${key}`, 400);
    }
  }
}

export function validateRestaurantQuery(query = {}) {
  assertAllowedQueryKeys(query, ALLOWED_RESTAURANT_QUERY_KEYS);
  const filter = {};

  if (query.q !== undefined && query.q !== "") {
    const q = assertSingleString(query.q, "q", MAX_SEARCH_LENGTH);
    if (q) {
      const regex = new RegExp(escapeRegex(q), "i");
      filter.$or = [{ name: regex }, { cuisine: regex }];
    }
  }

  if (query.cuisine !== undefined && query.cuisine !== "") {
    const cuisine = assertSingleString(query.cuisine, "cuisine", MAX_FILTER_LENGTH);
    if (cuisine && cuisine.toLowerCase() !== "all") {
      // Allow slug inputs such as "north-indian" to match "North Indian" safely
      const escapedPattern = escapeRegex(cuisine).replace(/[-_\s]+/g, "[-\\s]+");
      filter.cuisine = { $regex: new RegExp(`^${escapedPattern}$`, "i") };
    }
  }

  if (query.minRating !== undefined && query.minRating !== "") {
    if (typeof query.minRating !== "string" && typeof query.minRating !== "number") {
      throw new AppError("minRating must be a number between 0 and 5", 400);
    }
    const raw = String(query.minRating).trim();
    const num = Number(raw);
    if (!raw || !Number.isFinite(num) || num < 0 || num > 5) {
      throw new AppError("minRating must be a number between 0 and 5", 400);
    }
    filter.rating = { $gte: num };
  }

  const isOpen = parseBooleanQuery(query.isOpen, "isOpen");
  if (isOpen !== undefined) {
    filter.isOpen = isOpen;
  }

  let sortKey = "recommended";
  if (query.sort !== undefined && query.sort !== "") {
    sortKey = assertSingleString(query.sort, "sort", 40);
    if (!Object.prototype.hasOwnProperty.call(RESTAURANT_SORT_MAP, sortKey)) {
      throw new AppError("Invalid sort option", 400);
    }
  }

  const page = parsePositiveInt(query.page, "page", 1);
  const limit = parsePositiveInt(
    query.limit,
    "limit",
    DEFAULT_RESTAURANT_LIMIT,
    MAX_LIMIT
  );

  return {
    filter,
    sort: RESTAURANT_SORT_MAP[sortKey],
    sortKey,
    page,
    limit,
    skip: (page - 1) * limit,
  };
}

export function validateFoodQuery(query = {}) {
  assertAllowedQueryKeys(query, ALLOWED_FOOD_QUERY_KEYS);
  const filter = {
    isAvailable: true,
  };

  if (query.q !== undefined && query.q !== "") {
    const q = assertSingleString(query.q, "q", MAX_SEARCH_LENGTH);
    if (q) {
      filter.name = { $regex: new RegExp(escapeRegex(q), "i") };
    }
  }

  if (query.category !== undefined && query.category !== "") {
    const category = assertSingleString(
      query.category,
      "category",
      MAX_FILTER_LENGTH
    );
    if (category && category.toLowerCase() !== "all") {
      filter.category = {
        $regex: new RegExp(`^${escapeRegex(category)}$`, "i"),
      };
    }
  }

  const isVeg = parseBooleanQuery(query.isVeg, "isVeg");
  if (isVeg !== undefined) {
    filter.isVeg = isVeg;
  }

  let sortKey = "recommended";
  if (query.sort !== undefined && query.sort !== "") {
    sortKey = assertSingleString(query.sort, "sort", 40);
    if (!Object.prototype.hasOwnProperty.call(FOOD_SORT_MAP, sortKey)) {
      throw new AppError("Invalid sort option", 400);
    }
  }

  const page = parsePositiveInt(query.page, "page", 1);
  const limit = parsePositiveInt(query.limit, "limit", DEFAULT_FOOD_LIMIT, MAX_LIMIT);

  return {
    filter,
    sort: FOOD_SORT_MAP[sortKey],
    sortKey,
    page,
    limit,
    skip: (page - 1) * limit,
  };
}
