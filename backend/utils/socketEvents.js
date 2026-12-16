import { getDeliveryPartnerPayout } from "../config/pricing.js";
import { sanitizeAvailableOrder } from "./deliveryValidators.js";

let ioInstance = null;

export function setSocketServer(io) {
  ioInstance = io || null;
}

export function getSocketServer() {
  return ioInstance;
}

function toIdString(value) {
  if (!value) return "";
  if (typeof value === "object" && value._id) {
    return String(value._id);
  }
  return String(value);
}

/**
 * Strips payment secrets, signatures, webhook IDs, and internal fields
 * before broadcasting order events to authorized rooms.
 */
export function serializeOrderForSocket(order) {
  if (!order) return null;
  const plain = typeof order.toJSON === "function" ? order.toJSON() : order;

  return {
    _id: toIdString(plain._id),
    orderNumber: plain.orderNumber,
    user: toIdString(plain.user),
    restaurant: toIdString(plain.restaurant),
    restaurantSnapshot: plain.restaurantSnapshot || {},
    items: Array.isArray(plain.items) ? plain.items : [],
    deliveryAddress: plain.deliveryAddress
      ? {
          label: plain.deliveryAddress.label || "Home",
          fullName: plain.deliveryAddress.fullName || "",
          mobile: plain.deliveryAddress.mobile || "",
          houseNumber: plain.deliveryAddress.houseNumber || "",
          street: plain.deliveryAddress.street || "",
          landmark: plain.deliveryAddress.landmark || "",
          area: plain.deliveryAddress.area || "",
          city: plain.deliveryAddress.city || "",
          state: plain.deliveryAddress.state || "",
          pincode: plain.deliveryAddress.pincode || "",
        }
      : undefined,
    bill: plain.bill || {},
    payment: {
      method: plain.payment?.method,
      status: plain.payment?.status,
      paidAt: plain.payment?.paidAt || null,
      refundRequired: Boolean(plain.payment?.refundRequired),
    },
    orderStatus: plain.orderStatus,
    cancellationReason: plain.cancellationReason || "",
    cancelledAt: plain.cancelledAt || null,
    deliveryPartner: toIdString(plain.deliveryPartner) || null,
    deliveryPartnerSnapshot: plain.deliveryPartnerSnapshot || null,
    deliveryTiming: plain.deliveryTiming || null,
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
  };
}

function getOrderParticipantRooms(order) {
  const orderId = toIdString(order?._id);
  const userId = toIdString(order?.user);
  const restaurantId = toIdString(order?.restaurant);
  const partnerId = toIdString(order?.deliveryPartner);

  const rooms = [];
  if (userId) rooms.push(`user:${userId}`);
  if (restaurantId) rooms.push(`restaurant:${restaurantId}`);
  if (partnerId) rooms.push(`delivery:${partnerId}`);
  if (orderId) rooms.push(`order:${orderId}`);
  return rooms;
}

export function joinOwnerSocketsToRestaurant(userId, restaurantId) {
  if (!ioInstance || !userId || !restaurantId) return;
  ioInstance.in(`user:${toIdString(userId)}`).socketsJoin(`restaurant:${toIdString(restaurantId)}`);
}

export function emitOrderCreated(order) {
  if (!ioInstance || !order) return;
  const payload = { order: serializeOrderForSocket(order) };
  const rooms = getOrderParticipantRooms(order);
  if (rooms.length > 0) {
    ioInstance.to(rooms).emit("order:created", payload);
  }
}

export function emitOrderStatusUpdated(order) {
  if (!ioInstance || !order) return;
  const safeOrder = serializeOrderForSocket(order);
  const rooms = getOrderParticipantRooms(order);
  if (rooms.length > 0) {
    ioInstance.to(rooms).emit("order:statusUpdated", { order: safeOrder });
  }

  const orderId = toIdString(order._id);
  const customerId = toIdString(order.user);

  if (order.orderStatus === "ready" && !order.deliveryPartner) {
    const availableOrder = sanitizeAvailableOrder(
      typeof order.toObject === "function" ? order.toObject() : order,
      getDeliveryPartnerPayout()
    );
    const target = customerId
      ? ioInstance.to("delivery:partners").except(`user:${customerId}`)
      : ioInstance.to("delivery:partners");
    target.emit("delivery:availableOrder", { order: availableOrder });
  } else if (order.orderStatus === "cancelled" && orderId) {
    ioInstance.to("delivery:partners").emit("delivery:orderRemoved", {
      orderId,
      reason: "cancelled",
    });
  }
}

export function emitOrderAssigned(order) {
  if (!ioInstance || !order) return;
  const safeOrder = serializeOrderForSocket(order);
  const rooms = getOrderParticipantRooms(order);
  if (rooms.length > 0) {
    ioInstance.to(rooms).emit("order:assigned", { order: safeOrder });
  }
  const orderId = toIdString(order._id);
  if (orderId) {
    ioInstance.to("delivery:partners").emit("delivery:orderRemoved", {
      orderId,
      reason: "assigned",
    });
  }
}

export function emitOrderPickedUp(order) {
  if (!ioInstance || !order) return;
  const safeOrder = serializeOrderForSocket(order);
  const rooms = getOrderParticipantRooms(order);
  if (rooms.length > 0) {
    ioInstance.to(rooms).emit("order:pickedUp", { order: safeOrder });
  }
}

export function emitOrderDelivered(order) {
  if (!ioInstance || !order) return;
  const safeOrder = serializeOrderForSocket(order);
  const rooms = getOrderParticipantRooms(order);
  if (rooms.length > 0) {
    ioInstance.to(rooms).emit("order:delivered", {
      order: safeOrder,
      deliveryFeeEarned: Number(order.deliveryFeeEarned || 0),
    });
  }
}

function serializePublicReview(review) {
  if (!review) return null;
  return {
    _id: toIdString(review._id),
    authorName: review.authorName,
    rating: review.rating,
    comment: review.comment || "",
    ownerReply:
      review.ownerReply && review.ownerReply.repliedAt
        ? {
            comment: review.ownerReply.comment || "",
            repliedAt: review.ownerReply.repliedAt,
          }
        : null,
    editedAt: review.editedAt || null,
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
  };
}

function emitReviewEvent(eventName, { restaurantId, userId, review, restaurantRating, extra = {} }) {
  if (!ioInstance) return;
  const restIdStr = toIdString(restaurantId);
  const userIdStr = toIdString(userId);
  const publicReview = serializePublicReview(review);

  const summary = restaurantRating
    ? {
        averageRating: Number(restaurantRating.averageRating ?? restaurantRating.rating) || 0,
        reviewCount: Number(restaurantRating.reviewCount) || 0,
        distribution: restaurantRating.distribution || { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
      }
    : null;

  const basePayload = {
    restaurantId: restIdStr,
    ...(publicReview ? { review: publicReview } : {}),
    ...(summary ? { summary } : {}),
    ...extra,
  };

  const rooms = [];
  if (restIdStr) {
    rooms.push(`restaurant:${restIdStr}`, `restaurant_reviews:${restIdStr}`);
  }
  if (userIdStr) {
    rooms.push(`user:${userIdStr}`);
  }

  if (rooms.length > 0) {
    ioInstance.to(rooms).emit(eventName, basePayload);
  }
}

export function emitReviewCreated({ restaurantId, userId, review, restaurantRating }) {
  emitReviewEvent("review:created", { restaurantId, userId, review, restaurantRating });
}

export function emitReviewUpdated({ restaurantId, userId, review, restaurantRating }) {
  emitReviewEvent("review:updated", { restaurantId, userId, review, restaurantRating });
}

export function emitReviewDeleted({ restaurantId, userId, reviewId, restaurantRating }) {
  emitReviewEvent("review:deleted", {
    restaurantId,
    userId,
    review: null,
    restaurantRating,
    extra: { reviewId: toIdString(reviewId) },
  });
}

export function emitReviewOwnerReplied({ restaurantId, userId, review }) {
  emitReviewEvent("review:ownerReplied", {
    restaurantId,
    userId,
    review,
    restaurantRating: null,
  });
}
