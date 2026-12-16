import mongoose from "mongoose";
import { roundCurrency } from "../config/pricing.js";
import Order from "../models/order.model.js";
import { OWNER_ALLOWED_TRANSITIONS } from "../utils/ownerValidators.js";
import { emitOrderStatusUpdated } from "../utils/socketEvents.js";

const FILTERABLE_OWNER_ORDER_STATUSES = new Set([
  "placed",
  "confirmed",
  "preparing",
  "ready",
  "picked_up",
  "delivered",
  "cancelled",
]);

const DELIVERY_ONLY_STATUSES = new Set(["picked_up", "delivered"]);

const OWNER_ORDER_PROJECTION =
  "-processedWebhookEventIds -payment.razorpaySignature -payment.razorpayOrderId -payment.razorpayPaymentId -__v";

export const getOwnerOrders = async (req, res, next) => {
  try {
    const restaurantId = req.ownerRestaurant._id;
    const filter = {
      restaurant: restaurantId,
      orderStatus: { $ne: "pending_payment" },
    };

    const rawStatus =
      typeof req.query.status === "string" ? req.query.status.trim() : "";
    if (rawStatus && rawStatus !== "all") {
      if (!FILTERABLE_OWNER_ORDER_STATUSES.has(rawStatus)) {
        return res.status(400).json({
          success: false,
          message: "Invalid order status filter",
        });
      }
      filter.orderStatus = rawStatus;
    }

    const rawPage = req.query.page ? Number(req.query.page) : 1;
    const rawLimit = req.query.limit ? Number(req.query.limit) : 12;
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
      Order.find(filter)
        .select(OWNER_ORDER_PROJECTION)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(rawLimit)
        .lean(),
      Order.countDocuments(filter),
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

export const getOwnerOrderById = async (req, res, next) => {
  try {
    const { orderId } = req.params;
    if (!mongoose.isValidObjectId(orderId)) {
      return res.status(400).json({ success: false, message: "Invalid order ID" });
    }

    const order = await Order.findOne({
      _id: orderId,
      restaurant: req.ownerRestaurant._id,
    })
      .select(OWNER_ORDER_PROJECTION)
      .lean();

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found for your restaurant",
      });
    }

    return res.status(200).json({
      success: true,
      order,
    });
  } catch (error) {
    return next(error);
  }
};

export const updateOwnerOrderStatus = async (req, res, next) => {
  try {
    const { orderId } = req.params;
    if (!mongoose.isValidObjectId(orderId)) {
      return res.status(400).json({ success: false, message: "Invalid order ID" });
    }

    const body = req.body ?? {};
    if ("payment" in body || "paymentStatus" in body || "bill" in body) {
      return res.status(403).json({
        success: false,
        message: "Payment status and bill fields cannot be modified by restaurant owners",
      });
    }

    const nextStatus =
      typeof body.status === "string" ? body.status.trim() : "";

    if (!nextStatus) {
      return res.status(400).json({
        success: false,
        message: "Target order status is required",
      });
    }

    if (DELIVERY_ONLY_STATUSES.has(nextStatus)) {
      return res.status(403).json({
        success: false,
        message: "Restaurant owners cannot mark orders as picked up or delivered",
      });
    }

    const order = await Order.findOne({
      _id: orderId,
      restaurant: req.ownerRestaurant._id,
    })
      .select(OWNER_ORDER_PROJECTION)
      .lean();

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found for your restaurant",
      });
    }

    if (order.orderStatus === "pending_payment") {
      return res.status(400).json({
        success: false,
        message: "Unpaid online orders cannot be processed before payment completion",
      });
    }

    if (
      order.payment?.method === "razorpay" &&
      order.payment?.status !== "paid" &&
      nextStatus !== "cancelled"
    ) {
      return res.status(400).json({
        success: false,
        message: "Unpaid Razorpay orders cannot be confirmed or prepared",
      });
    }

    const allowedNext = OWNER_ALLOWED_TRANSITIONS[order.orderStatus];
    if (!allowedNext || !allowedNext.has(nextStatus)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status transition from '${order.orderStatus}' to '${nextStatus}'`,
      });
    }

    const setFields = { orderStatus: nextStatus };

    if (nextStatus === "cancelled") {
      const reason =
        typeof body.reason === "string" ? body.reason.trim().slice(0, 200) : "";
      if (reason.length < 3) {
        return res.status(400).json({
          success: false,
          message: "A rejection reason (at least 3 characters) is required",
        });
      }

      setFields.cancellationReason = reason;
      setFields.cancelledAt = new Date();

      if (order.payment?.status === "paid") {
        setFields["payment.refundRequired"] = true;
      } else if (
        order.payment?.method === "cod" &&
        order.payment?.status === "pending"
      ) {
        setFields["payment.status"] = "failed";
        setFields["payment.failureReason"] = "Order rejected by restaurant";
      }
    }

    const updated = await Order.findOneAndUpdate(
      {
        _id: orderId,
        restaurant: req.ownerRestaurant._id,
        orderStatus: order.orderStatus,
      },
      { $set: setFields },
      { returnDocument: "after" }
    )
      .select(OWNER_ORDER_PROJECTION)
      .lean();

    if (!updated) {
      return res.status(409).json({
        success: false,
        message: "Order status changed concurrently. Please refresh and try again.",
      });
    }

    emitOrderStatusUpdated(updated);

    return res.status(200).json({
      success: true,
      message: `Order status updated to ${nextStatus}`,
      order: updated,
    });
  } catch (error) {
    return next(error);
  }
};

export const getOwnerAnalytics = async (req, res, next) => {
  try {
    const restaurantId = new mongoose.Types.ObjectId(
      String(req.ownerRestaurant._id)
    );
    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);

    const [result] = await Order.aggregate([
      {
        $match: {
          restaurant: restaurantId,
          orderStatus: { $ne: "pending_payment" },
        },
      },
      {
        $facet: {
          summary: [
            {
              $group: {
                _id: null,
                totalOrders: { $sum: 1 },
                todayOrders: {
                  $sum: {
                    $cond: [{ $gte: ["$createdAt", startOfToday] }, 1, 0],
                  },
                },
                activeOrders: {
                  $sum: {
                    $cond: [
                      {
                        $in: [
                          "$orderStatus",
                          ["placed", "confirmed", "preparing", "ready", "picked_up"],
                        ],
                      },
                      1,
                      0,
                    ],
                  },
                },
                completedOrders: {
                  $sum: {
                    $cond: [{ $eq: ["$orderStatus", "delivered"] }, 1, 0],
                  },
                },
                cancelledOrders: {
                  $sum: {
                    $cond: [{ $eq: ["$orderStatus", "cancelled"] }, 1, 0],
                  },
                },
                completedRevenue: {
                  $sum: {
                    $cond: [
                      {
                        $and: [
                          { $ne: ["$orderStatus", "cancelled"] },
                          { $eq: ["$payment.status", "paid"] },
                        ],
                      },
                      "$bill.grandTotal",
                      0,
                    ],
                  },
                },
                pendingCodRevenue: {
                  $sum: {
                    $cond: [
                      {
                        $and: [
                          { $ne: ["$orderStatus", "cancelled"] },
                          { $eq: ["$payment.method", "cod"] },
                          { $eq: ["$payment.status", "pending"] },
                        ],
                      },
                      "$bill.grandTotal",
                      0,
                    ],
                  },
                },
                eligibleOrdersCount: {
                  $sum: {
                    $cond: [
                      {
                        $and: [
                          { $ne: ["$orderStatus", "cancelled"] },
                          {
                            $or: [
                              { $eq: ["$payment.status", "paid"] },
                              {
                                $and: [
                                  { $eq: ["$payment.method", "cod"] },
                                  { $eq: ["$payment.status", "pending"] },
                                ],
                              },
                            ],
                          },
                        ],
                      },
                      1,
                      0,
                    ],
                  },
                },
              },
            },
          ],
          popularItems: [
            {
              $match: {
                orderStatus: { $ne: "cancelled" },
              },
            },
            { $unwind: "$items" },
            {
              $group: {
                _id: "$items.food",
                name: { $first: "$items.name" },
                totalQuantity: { $sum: "$items.quantity" },
                totalRevenue: { $sum: "$items.lineTotal" },
                orderCount: { $sum: 1 },
              },
            },
            { $sort: { totalQuantity: -1, totalRevenue: -1 } },
            { $limit: 5 },
          ],
        },
      },
    ]);

    const rawSummary = result?.summary?.[0] || {};
    const completedRevenue = roundCurrency(rawSummary.completedRevenue || 0);
    const pendingCodRevenue = roundCurrency(rawSummary.pendingCodRevenue || 0);
    const totalSales = roundCurrency(completedRevenue + pendingCodRevenue);
    const eligibleOrdersCount = Number(rawSummary.eligibleOrdersCount || 0);
    const averageOrderValue =
      eligibleOrdersCount > 0
        ? roundCurrency(totalSales / eligibleOrdersCount)
        : 0;

    return res.status(200).json({
      success: true,
      analytics: {
        totalOrders: Number(rawSummary.totalOrders || 0),
        todayOrders: Number(rawSummary.todayOrders || 0),
        activeOrders: Number(rawSummary.activeOrders || 0),
        completedOrders: Number(rawSummary.completedOrders || 0),
        cancelledOrders: Number(rawSummary.cancelledOrders || 0),
        completedRevenue,
        pendingCodRevenue,
        totalSales,
        averageOrderValue,
        popularItems: (result?.popularItems || []).map((item) => ({
          foodId: String(item._id),
          name: item.name,
          totalQuantity: Number(item.totalQuantity || 0),
          totalRevenue: roundCurrency(item.totalRevenue || 0),
          orderCount: Number(item.orderCount || 0),
        })),
      },
    });
  } catch (error) {
    return next(error);
  }
};
