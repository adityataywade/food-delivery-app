import AppError from "./AppError.js";
import { validateFullName, validateMobile } from "./validators.js";

export const ACTIVE_DELIVERY_STATUSES = ["ready", "picked_up"];

export const ALLOWED_VEHICLE_TYPES = new Set([
  "bike",
  "scooter",
  "bicycle",
  "other",
  "",
]);

export const DELIVERY_ORDER_PROJECTION =
  "-processedWebhookEventIds -payment.razorpaySignature -payment.razorpayOrderId -payment.razorpayPaymentId -__v";

const ALLOWED_PROFILE_FIELDS = new Set([
  "fullName",
  "mobile",
  "isAvailable",
  "vehicleType",
  "vehicleNumber",
]);

const FORBIDDEN_ORDER_MUTATION_FIELDS = new Set([
  "deliveryPartner",
  "deliveryPartnerId",
  "deliveryPartnerSnapshot",
  "deliveryFeeEarned",
  "payout",
  "payment",
  "paymentStatus",
  "bill",
  "grandTotal",
  "orderStatus",
  "user",
  "restaurant",
]);

const VEHICLE_NUMBER_REGEX = /^[A-Z0-9 -]{0,20}$/;

export function assertNoForbiddenDeliveryFields(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return;
  }
  const forbidden = Object.keys(body).filter((key) =>
    FORBIDDEN_ORDER_MUTATION_FIELDS.has(key)
  );
  if (forbidden.length > 0) {
    throw new AppError(
      "Protected order, payout, payment, or delivery partner fields cannot be modified by clients",
      403
    );
  }
}

export function validatePaginationQuery(
  query = {},
  { defaultLimit = 12, maxLimit = 50 } = {}
) {
  const page = query.page !== undefined ? Number(query.page) : 1;
  const limit = query.limit !== undefined ? Number(query.limit) : defaultLimit;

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

export function validateDeliveryProfilePayload(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AppError("Invalid request payload", 400);
  }

  const keys = Object.keys(body);
  if (keys.includes("role") || keys.includes("addresses")) {
    throw new AppError("Role and customer addresses cannot be modified here", 403);
  }

  const invalidKeys = keys.filter((key) => !ALLOWED_PROFILE_FIELDS.has(key));
  if (invalidKeys.length > 0) {
    throw new AppError(
      `Unsupported fields: ${invalidKeys.join(", ")}`,
      400
    );
  }

  if (keys.length === 0) {
    throw new AppError("At least one delivery profile field is required", 400);
  }

  const updates = {};

  if ("fullName" in body) {
    const validName = validateFullName(body.fullName);
    if (!validName) {
      throw new AppError(
        "Full name must be between 2 and 80 characters",
        400
      );
    }
    updates.fullName = validName;
  }

  if ("mobile" in body) {
    const validMobile = validateMobile(body.mobile);
    if (!validMobile) {
      throw new AppError("Mobile number must be exactly 10 digits", 400);
    }
    updates.mobile = validMobile;
  }

  if ("isAvailable" in body) {
    if (typeof body.isAvailable !== "boolean") {
      throw new AppError("isAvailable must be a boolean", 400);
    }
    updates["deliveryProfile.isAvailable"] = body.isAvailable;
  }

  if ("vehicleType" in body) {
    if (typeof body.vehicleType !== "string") {
      throw new AppError("vehicleType must be a string", 400);
    }
    const normalized = body.vehicleType.trim().toLowerCase();
    if (!ALLOWED_VEHICLE_TYPES.has(normalized)) {
      throw new AppError(
        "vehicleType must be bike, scooter, bicycle, other, or empty",
        400
      );
    }
    updates["deliveryProfile.vehicleType"] = normalized;
  }

  if ("vehicleNumber" in body) {
    if (typeof body.vehicleNumber !== "string") {
      throw new AppError("vehicleNumber must be a string", 400);
    }
    const normalized = body.vehicleNumber.trim().toUpperCase().replace(/\s+/g, " ");
    if (!VEHICLE_NUMBER_REGEX.test(normalized)) {
      throw new AppError(
        "vehicleNumber must contain at most 20 alphanumeric characters, spaces, or hyphens",
        400
      );
    }
    updates["deliveryProfile.vehicleNumber"] = normalized;
  }

  return updates;
}

/**
 * Strips full customer PII (fullName, mobile, houseNumber, street, landmark)
 * from unassigned orders in the public ready queue.
 */
export function sanitizeAvailableOrder(order, payout) {
  return {
    _id: order._id,
    orderNumber: order.orderNumber,
    orderStatus: order.orderStatus,
    createdAt: order.createdAt,
    restaurantSnapshot: order.restaurantSnapshot || {},
    itemsCount: Array.isArray(order.items)
      ? order.items.reduce((sum, item) => sum + Number(item.quantity || 0), 0)
      : 0,
    deliveryArea: {
      label: order.deliveryAddress?.label || "",
      area: order.deliveryAddress?.area || "",
      city: order.deliveryAddress?.city || "",
      state: order.deliveryAddress?.state || "",
      pincode: order.deliveryAddress?.pincode || "",
    },
    bill: {
      grandTotal: Number(order.bill?.grandTotal || 0),
    },
    payment: {
      method: order.payment?.method,
      status: order.payment?.status,
    },
    estimatedPayout: payout,
  };
}
