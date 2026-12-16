import mongoose from "mongoose";
import AppError from "./AppError.js";

const ALLOWED_CREATE_FIELDS = new Set(["orderId", "rating", "comment"]);
const ALLOWED_UPDATE_FIELDS = new Set(["rating", "comment"]);
const ALLOWED_OWNER_REPLY_FIELDS = new Set(["comment"]);

const FORBIDDEN_REVIEW_FIELDS = new Set([
  "user",
  "userId",
  "restaurant",
  "restaurantId",
  "authorName",
  "ownerReply",
  "repliedBy",
  "repliedAt",
  "editedAt",
  "role",
  "moderationStatus",
  "isHidden",
  "_id",
]);

const FORBIDDEN_OWNER_REPLY_FIELDS = new Set([
  "rating",
  "user",
  "userId",
  "restaurant",
  "restaurantId",
  "order",
  "orderId",
  "authorName",
  "repliedBy",
  "repliedAt",
  "editedAt",
  "role",
  "_id",
]);

const ALLOWED_SORTS = new Set(["newest", "highest", "lowest"]);
const ALLOWED_REPLIED_FILTERS = new Set(["all", "true", "false"]);

export function validateObjectId(id, label = "ID") {
  if (typeof id !== "string" || !mongoose.isValidObjectId(id.trim())) {
    throw new AppError(`Invalid ${label}`, 400);
  }
  return id.trim();
}

export function validateReviewRating(value) {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 5) {
    throw new AppError("Rating must be an integer between 1 and 5", 400);
  }
  return value;
}

export function validateReviewComment(value) {
  if (value === undefined || value === null) {
    return "";
  }
  if (typeof value !== "string") {
    throw new AppError("Comment must be a string", 400);
  }
  const trimmed = value.trim();
  if (trimmed.length > 1000) {
    throw new AppError("Comment must not exceed 1000 characters", 400);
  }
  return trimmed;
}

export function validateOwnerReplyComment(value) {
  if (typeof value !== "string") {
    throw new AppError("Reply comment must be a string", 400);
  }
  const trimmed = value.trim();
  if (trimmed.length < 2 || trimmed.length > 600) {
    throw new AppError("Reply comment must be between 2 and 600 characters", 400);
  }
  return trimmed;
}

function assertCleanObject(body, label = "payload") {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AppError(`Invalid ${label}`, 400);
  }
}

export function validateCreateReviewPayload(body) {
  assertCleanObject(body, "review payload");
  const keys = Object.keys(body);

  for (const key of keys) {
    if (FORBIDDEN_REVIEW_FIELDS.has(key)) {
      throw new AppError(`Protected field '${key}' cannot be supplied`, 403);
    }
    if (!ALLOWED_CREATE_FIELDS.has(key)) {
      throw new AppError(`Unsupported field: ${key}`, 400);
    }
  }

  const orderId = validateObjectId(body.orderId, "order ID");
  const rating = validateReviewRating(body.rating);
  const comment = validateReviewComment(body.comment);

  return { orderId, rating, comment };
}

export function validateUpdateReviewPayload(body) {
  assertCleanObject(body, "review update payload");
  const keys = Object.keys(body);

  if (keys.length === 0) {
    throw new AppError("At least one field (rating or comment) is required", 400);
  }

  for (const key of keys) {
    if (FORBIDDEN_REVIEW_FIELDS.has(key) || key === "order" || key === "orderId") {
      throw new AppError(`Protected field '${key}' cannot be modified`, 403);
    }
    if (!ALLOWED_UPDATE_FIELDS.has(key)) {
      throw new AppError(`Unsupported field: ${key}`, 400);
    }
  }

  const updates = {};
  if ("rating" in body) {
    updates.rating = validateReviewRating(body.rating);
  }
  if ("comment" in body) {
    updates.comment = validateReviewComment(body.comment);
  }

  return updates;
}

export function validateOwnerReplyPayload(body) {
  assertCleanObject(body, "reply payload");
  const keys = Object.keys(body);

  if (keys.length === 0) {
    throw new AppError("Reply comment is required", 400);
  }

  for (const key of keys) {
    if (FORBIDDEN_OWNER_REPLY_FIELDS.has(key)) {
      throw new AppError(`Protected field '${key}' cannot be modified by owners`, 403);
    }
    if (!ALLOWED_OWNER_REPLY_FIELDS.has(key)) {
      throw new AppError(`Unsupported field: ${key}`, 400);
    }
  }

  const comment = validateOwnerReplyComment(body.comment);
  return { comment };
}

const ALLOWED_PAGINATION_KEYS = new Set(["page", "limit"]);
const ALLOWED_PUBLIC_QUERY_KEYS = new Set(["page", "limit", "rating", "sort"]);
const ALLOWED_OWNER_QUERY_KEYS = new Set(["page", "limit", "rating", "replied"]);

function assertAllowedQueryKeys(query, allowedSet) {
  if (!query || typeof query !== "object" || Array.isArray(query)) {
    throw new AppError("Invalid query parameters", 400);
  }
  for (const key of Object.keys(query)) {
    if (!allowedSet.has(key)) {
      throw new AppError(`Unsupported query parameter: ${key}`, 400);
    }
  }
}

function assertScalarQueryParam(val, fieldName) {
  if (val !== undefined && typeof val !== "string") {
    throw new AppError(`Invalid ${fieldName} query parameter`, 400);
  }
}

function parsePaginationFields(
  query = {},
  { defaultLimit = 10, maxLimit = 50 } = {}
) {
  assertScalarQueryParam(query.page, "page");
  assertScalarQueryParam(query.limit, "limit");

  const page = query.page !== undefined && query.page !== "" ? Number(query.page) : 1;
  const limit =
    query.limit !== undefined && query.limit !== ""
      ? Number(query.limit)
      : defaultLimit;

  if (!Number.isInteger(page) || page < 1) {
    throw new AppError("page must be a positive integer", 400);
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > maxLimit) {
    throw new AppError(
      `limit must be an integer between 1 and ${maxLimit}`,
      400
    );
  }

  return {
    page,
    limit,
    skip: (page - 1) * limit,
  };
}

export function validatePaginationQuery(query = {}, opts = {}) {
  assertAllowedQueryKeys(query, ALLOWED_PAGINATION_KEYS);
  return parsePaginationFields(query, opts);
}

export function validatePublicReviewsQuery(query = {}) {
  assertAllowedQueryKeys(query, ALLOWED_PUBLIC_QUERY_KEYS);
  const { page, limit, skip } = parsePaginationFields(query, {
    defaultLimit: 10,
    maxLimit: 50,
  });

  assertScalarQueryParam(query.rating, "rating");
  assertScalarQueryParam(query.sort, "sort");

  let ratingFilter = null;
  if (query.rating !== undefined && query.rating !== "" && query.rating !== "all") {
    const parsed = Number(query.rating);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 5) {
      throw new AppError("rating filter must be an integer between 1 and 5", 400);
    }
    ratingFilter = parsed;
  }

  const sort =
    query.sort !== undefined && query.sort !== "" ? query.sort.trim() : "newest";
  if (!ALLOWED_SORTS.has(sort)) {
    throw new AppError("sort must be one of newest, highest, or lowest", 400);
  }

  return { page, limit, skip, rating: ratingFilter, sort };
}

export function validateOwnerReviewsQuery(query = {}) {
  assertAllowedQueryKeys(query, ALLOWED_OWNER_QUERY_KEYS);
  const { page, limit, skip } = parsePaginationFields(query, {
    defaultLimit: 10,
    maxLimit: 50,
  });

  assertScalarQueryParam(query.rating, "rating");
  assertScalarQueryParam(query.replied, "replied");

  let ratingFilter = null;
  if (query.rating !== undefined && query.rating !== "" && query.rating !== "all") {
    const parsed = Number(query.rating);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 5) {
      throw new AppError("rating filter must be an integer between 1 and 5", 400);
    }
    ratingFilter = parsed;
  }

  const replied =
    query.replied !== undefined && query.replied !== ""
      ? query.replied.trim()
      : "all";
  if (!ALLOWED_REPLIED_FILTERS.has(replied)) {
    throw new AppError("replied filter must be all, true, or false", 400);
  }

  return { page, limit, skip, rating: ratingFilter, replied };
}
