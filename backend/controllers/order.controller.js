import crypto from "node:crypto";
import mongoose from "mongoose";
import {
  calculateOrderBill,
  getPricingConfig,
  isCodEligible,
  roundCurrency,
} from "../config/pricing.js";
import Cart from "../models/cart.model.js";
import Order from "../models/order.model.js";
import User from "../models/user.model.js";
import AppError from "../utils/AppError.js";
import { runWithOptionalTransaction } from "../utils/dbTransaction.js";
import { razorpayService } from "../utils/razorpayClient.js";
import {
  emitOrderCreated,
  emitOrderStatusUpdated,
} from "../utils/socketEvents.js";

const CANCELLABLE_ORDER_STATUSES = new Set([
  "pending_payment",
  "placed",
  "confirmed",
]);

function generateOrderNumber() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const randomPart = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `ORD-${datePart}-${randomPart}`;
}

function validateIdempotencyKey(rawKey) {
  if (typeof rawKey !== "string") {
    throw new AppError("idempotencyKey is required", 400);
  }
  const trimmed = rawKey.trim();
  if (trimmed.length < 8 || trimmed.length > 128) {
    throw new AppError(
      "idempotencyKey must be between 8 and 128 characters",
      400
    );
  }
  return trimmed;
}

async function buildValidatedCheckoutData(userId) {
  const cartDoc = await Cart.findOne({ user: userId })
    .populate("restaurant", "_id name image address deliveryTime isOpen")
    .populate(
      "items.food",
      "_id name image price isVeg isAvailable category restaurant"
    );

  if (!cartDoc || !Array.isArray(cartDoc.items) || cartDoc.items.length === 0) {
    throw new AppError("Your cart is empty", 400);
  }

  const restaurant = cartDoc.restaurant;
  if (!restaurant || typeof restaurant !== "object" || !restaurant._id) {
    throw new AppError("Restaurant not found for cart items", 400);
  }

  if (restaurant.isOpen === false) {
    throw new AppError("Restaurant is currently closed", 400);
  }

  const itemsSnapshot = [];
  for (const entry of cartDoc.items) {
    const food = entry?.food;
    if (!food || typeof food !== "object" || !food._id) {
      throw new AppError(
        "Some items in your cart are no longer available. Please review your cart.",
        400
      );
    }
    if (!food.isAvailable) {
      throw new AppError(
        `${food.name} is currently unavailable. Please remove it from your cart.`,
        400
      );
    }
    if (String(food.restaurant) !== String(restaurant._id)) {
      throw new AppError(
        "Cart contains items from multiple restaurants. Please reset your cart.",
        400
      );
    }

    const quantity = Number(entry.quantity);
    const unitPrice = roundCurrency(Number(food.price));
    if (
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 99 ||
      !Number.isFinite(unitPrice) ||
      unitPrice < 0
    ) {
      throw new AppError("Invalid cart item quantity or price", 400);
    }

    itemsSnapshot.push({
      food: food._id,
      name: food.name,
      image: food.image || "",
      quantity,
      unitPrice,
      isVeg: Boolean(food.isVeg),
      lineTotal: roundCurrency(unitPrice * quantity),
    });
  }

  const itemTotal = roundCurrency(
    itemsSnapshot.reduce((sum, item) => sum + item.lineTotal, 0)
  );
  const bill = calculateOrderBill(itemTotal);

  return {
    restaurant,
    restaurantSnapshot: {
      name: restaurant.name,
      image: restaurant.image || "",
      address: restaurant.address || "",
      deliveryTime: restaurant.deliveryTime,
    },
    itemsSnapshot,
    bill,
  };
}

export const getCheckoutSummary = async (req, res, next) => {
  try {
    const { restaurant, itemsSnapshot, bill } = await buildValidatedCheckoutData(
      req.userId
    );
    const pricing = getPricingConfig();

    return res.status(200).json({
      success: true,
      summary: {
        restaurant: {
          _id: String(restaurant._id),
          name: restaurant.name,
          image: restaurant.image || "",
          address: restaurant.address || "",
          deliveryTime: restaurant.deliveryTime,
          isOpen: restaurant.isOpen !== false,
        },
        items: itemsSnapshot.map((item) => ({
          foodId: String(item.food),
          name: item.name,
          image: item.image,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          isVeg: item.isVeg,
          lineTotal: item.lineTotal,
        })),
        bill,
        codEligible: isCodEligible(bill.grandTotal),
        codMaxAmount: pricing.codMaxAmount,
        razorpayConfigured: razorpayService.isConfigured(),
        razorpayKeyId: razorpayService.getKeyId(),
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const checkoutOrder = async (req, res, next) => {
  try {
    const body = req.body ?? {};
    const { addressId, paymentMethod } = body;
    const rawIdempotencyKey =
      body.idempotencyKey ?? req.headers?.["idempotency-key"];

    if (!mongoose.isValidObjectId(addressId)) {
      return res.status(400).json({
        success: false,
        message: "Valid delivery address ID is required",
      });
    }

    if (paymentMethod !== "cod" && paymentMethod !== "razorpay") {
      return res.status(400).json({
        success: false,
        message: "Payment method must be 'razorpay' or 'cod'",
      });
    }

    const idempotencyKey = validateIdempotencyKey(rawIdempotencyKey);

    // Return existing order if this idempotencyKey was already processed for this user
    const existingOrder = await Order.findOne({
      user: req.userId,
      idempotencyKey,
    });
    if (existingOrder) {
      if (
        existingOrder.payment?.method === "razorpay" &&
        existingOrder.payment?.status === "pending" &&
        existingOrder.payment?.razorpayOrderId
      ) {
        return res.status(200).json({
          success: true,
          duplicate: true,
          order: existingOrder,
          razorpay: {
            keyId: razorpayService.getKeyId(),
            orderId: existingOrder.payment.razorpayOrderId,
            amount: Math.round(existingOrder.bill.grandTotal * 100),
            currency: "INR",
          },
        });
      }

      return res.status(200).json({
        success: true,
        duplicate: true,
        order: existingOrder,
      });
    }

    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const address = user.addresses?.id?.(addressId);
    if (!address) {
      return res.status(404).json({
        success: false,
        message: "Delivery address not found",
      });
    }

    const deliveryAddressSnapshot = {
      label: address.label || "Home",
      fullName: address.fullName,
      mobile: address.mobile,
      houseNumber: address.houseNumber,
      street: address.street,
      landmark: address.landmark || "",
      area: address.area,
      city: address.city,
      state: address.state,
      pincode: address.pincode,
    };

    const { restaurant, restaurantSnapshot, itemsSnapshot, bill } =
      await buildValidatedCheckoutData(req.userId);

    if (paymentMethod === "cod") {
      if (!isCodEligible(bill.grandTotal)) {
        const { codMaxAmount } = getPricingConfig();
        return res.status(400).json({
          success: false,
          message: `Cash on Delivery is available only for orders up to ₹${codMaxAmount}`,
        });
      }

      const createdOrder = await runWithOptionalTransaction(async (session) => {
        const orderPayload = {
          orderNumber: generateOrderNumber(),
          user: req.userId,
          restaurant: restaurant._id,
          restaurantSnapshot,
          items: itemsSnapshot,
          deliveryAddress: deliveryAddressSnapshot,
          bill,
          payment: {
            method: "cod",
            status: "pending",
          },
          orderStatus: "placed",
          idempotencyKey,
        };

        let order;
        if (session) {
          const [doc] = await Order.create([orderPayload], { session });
          order = doc;
          await Cart.findOneAndUpdate(
            { user: req.userId },
            { $set: { restaurant: null, items: [] } },
            { session }
          );
        } else {
          order = await Order.create(orderPayload);
          await Cart.findOneAndUpdate(
            { user: req.userId },
            { $set: { restaurant: null, items: [] } }
          );
        }
        return order;
      });

      emitOrderCreated(createdOrder);

      return res.status(201).json({
        success: true,
        message: "Order placed successfully",
        order: createdOrder,
      });
    }

    // Razorpay flow: require configured credentials, create pending order BEFORE external gateway call
    if (!razorpayService.isConfigured()) {
      throw new AppError(
        "Razorpay test credentials are not configured on the server",
        503
      );
    }

    let pendingOrder;
    try {
      pendingOrder = await Order.create({
        orderNumber: generateOrderNumber(),
        user: req.userId,
        restaurant: restaurant._id,
        restaurantSnapshot,
        items: itemsSnapshot,
        deliveryAddress: deliveryAddressSnapshot,
        bill,
        payment: {
          method: "razorpay",
          status: "pending",
        },
        orderStatus: "pending_payment",
        idempotencyKey,
      });
    } catch (err) {
      if (err?.code === 11000) {
        const raceOrder = await Order.findOne({
          user: req.userId,
          idempotencyKey,
        });
        if (raceOrder) {
          return res.status(200).json({
            success: true,
            duplicate: true,
            order: raceOrder,
            ...(raceOrder.payment?.razorpayOrderId
              ? {
                  razorpay: {
                    keyId: razorpayService.getKeyId(),
                    orderId: raceOrder.payment.razorpayOrderId,
                    amount: Math.round(raceOrder.bill.grandTotal * 100),
                    currency: "INR",
                  },
                }
              : {}),
          });
        }
      }
      throw err;
    }

    const amountInPaise = Math.round(bill.grandTotal * 100);
    let rzpOrder;
    try {
      rzpOrder = await razorpayService.createOrder({
        amount: amountInPaise,
        currency: "INR",
        receipt: pendingOrder.orderNumber,
        notes: {
          orderId: String(pendingOrder._id),
          userId: String(req.userId),
        },
      });
    } catch {
      // Compensating action: cancel pending order while preserving user's cart
      pendingOrder.payment.status = "failed";
      pendingOrder.payment.failureReason = "Payment gateway initialization failed";
      pendingOrder.orderStatus = "cancelled";
      pendingOrder.cancelledAt = new Date();
      pendingOrder.cancellationReason = "Payment gateway initialization failed";
      await pendingOrder.save().catch(() => {});

      throw new AppError(
        "Unable to initialize Razorpay payment. Your cart has been preserved.",
        502
      );
    }

    pendingOrder.payment.razorpayOrderId = rzpOrder.id;
    await pendingOrder.save();

    return res.status(201).json({
      success: true,
      message: "Payment order initialized",
      order: pendingOrder,
      razorpay: {
        keyId: razorpayService.getKeyId(),
        orderId: rzpOrder.id,
        amount: rzpOrder.amount ?? amountInPaise,
        currency: rzpOrder.currency || "INR",
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const verifyOrderPayment = async (req, res, next) => {
  try {
    const { orderId } = req.params;
    if (!mongoose.isValidObjectId(orderId)) {
      return res.status(400).json({ success: false, message: "Invalid order ID" });
    }

    const body = req.body ?? {};
    const razorpayOrderId =
      typeof body.razorpay_order_id === "string"
        ? body.razorpay_order_id.trim()
        : "";
    const razorpayPaymentId =
      typeof body.razorpay_payment_id === "string"
        ? body.razorpay_payment_id.trim()
        : "";
    const razorpaySignature =
      typeof body.razorpay_signature === "string"
        ? body.razorpay_signature.trim()
        : "";

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return res.status(400).json({
        success: false,
        message: "Missing Razorpay payment verification parameters",
      });
    }

    const order = await Order.findOne({ _id: orderId, user: req.userId });
    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }

    if (order.payment?.method !== "razorpay") {
      return res.status(400).json({
        success: false,
        message: "Payment verification is only applicable to Razorpay orders",
      });
    }

    if (order.payment.razorpayOrderId !== razorpayOrderId) {
      return res.status(400).json({
        success: false,
        message: "Razorpay order ID does not match this order",
      });
    }

    // Replay / idempotency handling
    if (order.payment.status === "paid") {
      if (order.payment.razorpayPaymentId === razorpayPaymentId) {
        return res.status(200).json({
          success: true,
          alreadyVerified: true,
          message: "Payment already verified",
          order,
        });
      }
      return res.status(409).json({
        success: false,
        message: "Order has already been paid",
      });
    }

    const existingWithPaymentId = await Order.findOne({
      "payment.razorpayPaymentId": razorpayPaymentId,
      _id: { $ne: order._id },
    }).lean();
    if (existingWithPaymentId) {
      return res.status(409).json({
        success: false,
        message: "Payment reference has already been used for another order",
      });
    }

    const signatureValid = razorpayService.verifyPaymentSignature({
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    });

    if (!signatureValid) {
      order.payment.status = "failed";
      order.payment.failureReason = "Invalid payment signature";
      await order.save();

      return res.status(400).json({
        success: false,
        message: "Invalid payment signature",
      });
    }

    const updatedOrder = await runWithOptionalTransaction(async (session) => {
      const updateOptions = session
        ? { returnDocument: "after", session }
        : { returnDocument: "after" };
      const updated = await Order.findOneAndUpdate(
        {
          _id: order._id,
          user: req.userId,
          "payment.status": { $ne: "paid" },
        },
        {
          $set: {
            "payment.status": "paid",
            "payment.razorpayPaymentId": razorpayPaymentId,
            "payment.razorpaySignature": razorpaySignature,
            "payment.paidAt": new Date(),
            "payment.failureReason": "",
            orderStatus: "placed",
          },
        },
        updateOptions
      );

      if (!updated) {
        return null;
      }

      const cartOptions = session ? { session } : {};
      await Cart.findOneAndUpdate(
        { user: req.userId, restaurant: order.restaurant },
        { $set: { restaurant: null, items: [] } },
        cartOptions
      );

      return updated;
    });

    if (!updatedOrder) {
      const latest = await Order.findOne({ _id: order._id, user: req.userId });
      if (
        latest?.payment?.status === "paid" &&
        latest.payment.razorpayPaymentId === razorpayPaymentId
      ) {
        return res.status(200).json({
          success: true,
          alreadyVerified: true,
          order: latest,
        });
      }
      return res.status(409).json({
        success: false,
        message: "Order payment state conflict",
      });
    }

    emitOrderCreated(updatedOrder);

    return res.status(200).json({
      success: true,
      message: "Payment verified and order placed",
      order: updatedOrder,
    });
  } catch (error) {
    return next(error);
  }
};

export const markOrderPaymentFailed = async (req, res, next) => {
  try {
    const { orderId } = req.params;
    if (!mongoose.isValidObjectId(orderId)) {
      return res.status(400).json({ success: false, message: "Invalid order ID" });
    }

    const order = await Order.findOne({ _id: orderId, user: req.userId });
    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }

    if (order.payment?.method !== "razorpay") {
      return res.status(400).json({
        success: false,
        message: "Only Razorpay orders can be marked as payment failed",
      });
    }

    if (order.payment.status === "paid") {
      return res.status(409).json({
        success: false,
        message: "Paid orders cannot be marked as failed",
      });
    }

    const rawReason =
      typeof req.body?.reason === "string" ? req.body.reason.trim() : "";

    if (order.payment.status === "pending") {
      order.payment.status = "failed";
      order.payment.failureReason = (rawReason || "Payment failed or cancelled").slice(
        0,
        200
      );
      await order.save();
    }

    return res.status(200).json({
      success: true,
      message: "Payment failure recorded. Your cart remains saved.",
      order,
    });
  } catch (error) {
    return next(error);
  }
};

export const handleRazorpayWebhook = async (req, res, next) => {
  try {
    const signature = req.headers?.["x-razorpay-signature"];
    const rawBody = req.rawBody;

    const isValid = razorpayService.verifyWebhookSignature(rawBody, signature);
    if (!isValid) {
      return res.status(400).json({
        success: false,
        message: "Invalid webhook signature",
      });
    }

    const payload = req.body ?? {};
    const event = payload.event;
    const paymentEntity = payload.payload?.payment?.entity;
    const orderEntity = payload.payload?.order?.entity;

    const razorpayOrderId = paymentEntity?.order_id || orderEntity?.id;
    const razorpayPaymentId = paymentEntity?.id;
    const eventId =
      (typeof req.headers?.["x-razorpay-event-id"] === "string" &&
        req.headers["x-razorpay-event-id"].trim()) ||
      (event && razorpayPaymentId ? `${event}:${razorpayPaymentId}` : "");

    if (!razorpayOrderId) {
      return res.status(200).json({ success: true, received: true });
    }

    const order = await Order.findOne({
      "payment.razorpayOrderId": razorpayOrderId,
    });
    if (!order) {
      return res.status(200).json({ success: true, received: true });
    }

    if (eventId && order.processedWebhookEventIds?.includes(eventId)) {
      return res.status(200).json({
        success: true,
        received: true,
        duplicate: true,
      });
    }

    if (event === "payment.captured" || event === "order.paid") {
      const expectedPaise = Math.round(order.bill.grandTotal * 100);
      const paidPaise = Number(paymentEntity?.amount ?? orderEntity?.amount_paid);
      if (Number.isFinite(paidPaise) && paidPaise !== expectedPaise) {
        return res.status(400).json({
          success: false,
          message: "Webhook payment amount mismatch",
        });
      }

      if (order.payment.status !== "paid") {
        let webhookUpdatedOrder = null;
        await runWithOptionalTransaction(async (session) => {
          const opts = session
            ? { returnDocument: "after", session }
            : { returnDocument: "after" };
          const setFields = {
            "payment.status": "paid",
            "payment.paidAt": new Date(),
            "payment.failureReason": "",
            orderStatus:
              order.orderStatus === "pending_payment"
                ? "placed"
                : order.orderStatus,
          };
          if (razorpayPaymentId) {
            setFields["payment.razorpayPaymentId"] = razorpayPaymentId;
          }

          webhookUpdatedOrder = await Order.findOneAndUpdate(
            { _id: order._id, "payment.status": { $ne: "paid" } },
            {
              $set: setFields,
              ...(eventId
                ? { $addToSet: { processedWebhookEventIds: eventId } }
                : {}),
            },
            opts
          );

          await Cart.findOneAndUpdate(
            { user: order.user, restaurant: order.restaurant },
            { $set: { restaurant: null, items: [] } },
            session ? { session } : {}
          );
        });

        if (
          webhookUpdatedOrder &&
          order.orderStatus === "pending_payment" &&
          webhookUpdatedOrder.orderStatus === "placed"
        ) {
          emitOrderCreated(webhookUpdatedOrder);
        }
      } else if (eventId) {
        await Order.findOneAndUpdate(
          { _id: order._id },
          { $addToSet: { processedWebhookEventIds: eventId } }
        );
      }
    } else if (event === "payment.failed") {
      if (order.payment.status === "pending") {
        await Order.findOneAndUpdate(
          { _id: order._id, "payment.status": "pending" },
          {
            $set: {
              "payment.status": "failed",
              "payment.failureReason":
                paymentEntity?.error_description || "Payment failed",
            },
            ...(eventId
              ? { $addToSet: { processedWebhookEventIds: eventId } }
              : {}),
          }
        );
      } else if (eventId) {
        await Order.findOneAndUpdate(
          { _id: order._id },
          { $addToSet: { processedWebhookEventIds: eventId } }
        );
      }
    }

    return res.status(200).json({ success: true, received: true });
  } catch (error) {
    return next(error);
  }
};

export const getMyOrders = async (req, res, next) => {
  try {
    const rawPage = req.query.page ? Number(req.query.page) : 1;
    const rawLimit = req.query.limit ? Number(req.query.limit) : 10;

    if (!Number.isInteger(rawPage) || rawPage < 1) {
      return res.status(400).json({
        success: false,
        message: "page must be a positive integer",
      });
    }
    if (!Number.isInteger(rawLimit) || rawLimit < 1 || rawLimit > 50) {
      return res.status(400).json({
        success: false,
        message: "limit must be an integer between 1 and 50",
      });
    }

    const skip = (rawPage - 1) * rawLimit;

    const [orders, totalOrders] = await Promise.all([
      Order.find({ user: req.userId })
        .select("-processedWebhookEventIds -payment.razorpaySignature -__v")
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(rawLimit)
        .lean(),
      Order.countDocuments({ user: req.userId }),
    ]);

    const totalPages = totalOrders === 0 ? 0 : Math.ceil(totalOrders / rawLimit);

    return res.status(200).json({
      success: true,
      count: orders.length,
      orders,
      pagination: {
        currentPage: rawPage,
        limit: rawLimit,
        totalOrders,
        totalPages,
        hasNextPage: rawPage < totalPages,
        hasPrevPage: rawPage > 1 && totalPages > 0,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const getOrderById = async (req, res, next) => {
  try {
    const { orderId } = req.params;
    if (!mongoose.isValidObjectId(orderId)) {
      return res.status(400).json({ success: false, message: "Invalid order ID" });
    }

    const order = await Order.findOne({ _id: orderId, user: req.userId });
    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }

    return res.status(200).json({
      success: true,
      order,
    });
  } catch (error) {
    return next(error);
  }
};

export const cancelOrder = async (req, res, next) => {
  try {
    const { orderId } = req.params;
    if (!mongoose.isValidObjectId(orderId)) {
      return res.status(400).json({ success: false, message: "Invalid order ID" });
    }

    const order = await Order.findOne({ _id: orderId, user: req.userId });
    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }

    if (!CANCELLABLE_ORDER_STATUSES.has(order.orderStatus)) {
      return res.status(400).json({
        success: false,
        message: "Order cannot be cancelled at this stage",
      });
    }

    const reason =
      typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 200) : "";

    const setFields = {
      orderStatus: "cancelled",
      cancelledAt: new Date(),
      cancellationReason: reason || "Cancelled by customer",
    };

    if (order.payment?.status === "pending") {
      setFields["payment.status"] = "failed";
      setFields["payment.failureReason"] = "Order cancelled before payment completion";
    } else if (order.payment?.status === "paid") {
      setFields["payment.refundRequired"] = true;
    }

    const cancelledOrder = await Order.findOneAndUpdate(
      {
        _id: orderId,
        user: req.userId,
        orderStatus: order.orderStatus,
      },
      { $set: setFields },
      { returnDocument: "after" }
    );

    if (!cancelledOrder) {
      return res.status(409).json({
        success: false,
        message: "Order status changed concurrently. Please refresh and try again.",
      });
    }

    emitOrderStatusUpdated(cancelledOrder);

    return res.status(200).json({
      success: true,
      message: "Order cancelled successfully",
      order: cancelledOrder,
    });
  } catch (error) {
    return next(error);
  }
};
