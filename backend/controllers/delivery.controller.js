import mongoose from "mongoose";
import { getDeliveryPartnerPayout, roundCurrency } from "../config/pricing.js";
import Order from "../models/order.model.js";
import User from "../models/user.model.js";
import {
  ACTIVE_DELIVERY_STATUSES,
  DELIVERY_ORDER_PROJECTION,
  assertNoForbiddenDeliveryFields,
  sanitizeAvailableOrder,
  validateDeliveryProfilePayload,
  validatePaginationQuery,
} from "../utils/deliveryValidators.js";
import {
  emitOrderAssigned,
  emitOrderDelivered,
  emitOrderPickedUp,
} from "../utils/socketEvents.js";

function toObjectId(id) {
  return new mongoose.Types.ObjectId(String(id));
}

async function computePartnerEarningsSummary(partnerObjectId, { recentLimit = 0 } = {}) {
  const startOfToday = new Date();
  startOfToday.setUTCHours(0, 0, 0, 0);

  const facets = {
    summary: [
      {
        $addFields: {
          effectiveDeliveredAt: {
            $ifNull: ["$deliveryTiming.deliveredAt", "$updatedAt"],
          },
        },
      },
      {
        $group: {
          _id: null,
          totalDeliveries: { $sum: 1 },
          totalEarnings: { $sum: { $ifNull: ["$deliveryFeeEarned", 0] } },
          todayDeliveries: {
            $sum: {
              $cond: [{ $gte: ["$effectiveDeliveredAt", startOfToday] }, 1, 0],
            },
          },
          todayEarnings: {
            $sum: {
              $cond: [
                { $gte: ["$effectiveDeliveredAt", startOfToday] },
                { $ifNull: ["$deliveryFeeEarned", 0] },
                0,
              ],
            },
          },
        },
      },
    ],
  };

  if (recentLimit > 0) {
    facets.recentDeliveries = [
      {
        $addFields: {
          effectiveDeliveredAt: {
            $ifNull: ["$deliveryTiming.deliveredAt", "$updatedAt"],
          },
        },
      },
      { $sort: { effectiveDeliveredAt: -1, _id: -1 } },
      { $limit: recentLimit },
      {
        $project: {
          _id: 1,
          orderNumber: 1,
          restaurantName: "$restaurantSnapshot.name",
          deliveredAt: "$effectiveDeliveredAt",
          deliveryFeeEarned: { $ifNull: ["$deliveryFeeEarned", 0] },
          paymentMethod: "$payment.method",
          grandTotal: "$bill.grandTotal",
        },
      },
    ];
  }

  const [agg] = await Order.aggregate([
    {
      $match: {
        deliveryPartner: partnerObjectId,
        orderStatus: "delivered",
      },
    },
    { $facet: facets },
  ]);

  const rawSummary = agg?.summary?.[0] || {};
  return {
    totalDeliveries: Number(rawSummary.totalDeliveries || 0),
    todayDeliveries: Number(rawSummary.todayDeliveries || 0),
    totalEarnings: roundCurrency(rawSummary.totalEarnings || 0),
    todayEarnings: roundCurrency(rawSummary.todayEarnings || 0),
    recentDeliveries: Array.isArray(agg?.recentDeliveries)
      ? agg.recentDeliveries.map((entry) => ({
          _id: entry._id,
          orderNumber: entry.orderNumber,
          restaurantName: entry.restaurantName || "",
          deliveredAt: entry.deliveredAt,
          deliveryFeeEarned: roundCurrency(entry.deliveryFeeEarned || 0),
          paymentMethod: entry.paymentMethod,
          grandTotal: roundCurrency(entry.grandTotal || 0),
        }))
      : [],
  };
}

export const getDeliveryDashboard = async (req, res, next) => {
  try {
    const partnerObjectId = toObjectId(req.userId);

    const [partner, activeOrder, availableOrdersCount, earnings] = await Promise.all([
      User.findById(req.userId),
      Order.findOne({
        deliveryPartner: partnerObjectId,
        orderStatus: { $in: ACTIVE_DELIVERY_STATUSES },
      })
        .select(DELIVERY_ORDER_PROJECTION)
        .sort({ "deliveryTiming.assignedAt": -1, createdAt: -1 })
        .lean(),
      Order.countDocuments({
        orderStatus: "ready",
        deliveryPartner: null,
        user: { $ne: partnerObjectId },
      }),
      computePartnerEarningsSummary(partnerObjectId),
    ]);

    if (!partner) {
      return res.status(404).json({
        success: false,
        message: "Delivery partner account not found",
      });
    }

    return res.status(200).json({
      success: true,
      dashboard: {
        isAvailable: Boolean(partner.deliveryProfile?.isAvailable),
        vehicleType: partner.deliveryProfile?.vehicleType || "",
        vehicleNumber: partner.deliveryProfile?.vehicleNumber || "",
        payoutPerDelivery: getDeliveryPartnerPayout(),
        hasActiveDelivery: Boolean(activeOrder),
        activeOrder: activeOrder || null,
        availableOrdersCount,
        totalDeliveries: earnings.totalDeliveries,
        todayDeliveries: earnings.todayDeliveries,
        totalEarnings: earnings.totalEarnings,
        todayEarnings: earnings.todayEarnings,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const getAvailableOrders = async (req, res, next) => {
  try {
    const { page, limit, skip } = validatePaginationQuery(req.query, {
      defaultLimit: 12,
      maxLimit: 50,
    });
    const partnerObjectId = toObjectId(req.userId);
    const filter = {
      orderStatus: "ready",
      deliveryPartner: null,
      user: { $ne: partnerObjectId },
    };

    const [partner, orders, totalOrders] = await Promise.all([
      User.findById(req.userId),
      Order.find(filter)
        .select(
          "_id orderNumber orderStatus createdAt restaurantSnapshot items deliveryAddress.label deliveryAddress.area deliveryAddress.city deliveryAddress.state deliveryAddress.pincode bill.grandTotal payment.method payment.status"
        )
        .sort({ createdAt: 1, _id: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Order.countDocuments(filter),
    ]);

    const payout = getDeliveryPartnerPayout();
    const totalPages = totalOrders === 0 ? 0 : Math.ceil(totalOrders / limit);

    return res.status(200).json({
      success: true,
      isAvailable: Boolean(partner?.deliveryProfile?.isAvailable),
      count: orders.length,
      orders: orders.map((order) => sanitizeAvailableOrder(order, payout)),
      pagination: {
        currentPage: page,
        limit,
        totalOrders,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1 && totalPages > 0,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const acceptOrder = async (req, res, next) => {
  try {
    const { orderId } = req.params;
    if (!mongoose.isValidObjectId(orderId)) {
      return res.status(400).json({ success: false, message: "Invalid order ID" });
    }

    assertNoForbiddenDeliveryFields(req.body);

    const partnerObjectId = toObjectId(req.userId);
    const partner = await User.findById(req.userId);
    if (!partner) {
      return res.status(401).json({ success: false, message: "Authentication required" });
    }

    if (!partner.deliveryProfile?.isAvailable) {
      return res.status(400).json({
        success: false,
        code: "PARTNER_OFFLINE",
        message: "You must be online (isAvailable: true) before accepting orders",
      });
    }

    const activeDelivery = await Order.findOne({
      deliveryPartner: partnerObjectId,
      orderStatus: { $in: ACTIVE_DELIVERY_STATUSES },
    })
      .select("_id orderNumber")
      .lean();

    if (activeDelivery) {
      return res.status(409).json({
        success: false,
        code: "ACTIVE_DELIVERY_EXISTS",
        message: "Complete your active delivery before accepting another order",
      });
    }

    const payout = getDeliveryPartnerPayout();

    let assignedOrder;
    try {
      assignedOrder = await Order.findOneAndUpdate(
        {
          _id: orderId,
          orderStatus: "ready",
          deliveryPartner: null,
          user: { $ne: partnerObjectId },
        },
        {
          $set: {
            deliveryPartner: partnerObjectId,
            deliveryPartnerSnapshot: {
              fullName: partner.fullName || "",
              mobile: partner.mobile || "",
              vehicleType: partner.deliveryProfile?.vehicleType || "",
            },
            "deliveryTiming.assignedAt": new Date(),
            deliveryFeeEarned: payout,
          },
        },
        { returnDocument: "after" }
      )
        .select(DELIVERY_ORDER_PROJECTION)
        .lean();
    } catch (error) {
      if (error?.code === 11000) {
        return res.status(409).json({
          success: false,
          code: "ACTIVE_DELIVERY_EXISTS",
          message: "Complete your active delivery before accepting another order",
        });
      }
      throw error;
    }

    if (!assignedOrder) {
      const existing = await Order.findById(orderId)
        .select("_id user orderStatus deliveryPartner")
        .lean();

      if (!existing) {
        return res.status(404).json({
          success: false,
          message: "Order not found",
        });
      }

      if (String(existing.user) === req.userId) {
        return res.status(403).json({
          success: false,
          code: "SELF_DELIVERY_FORBIDDEN",
          message: "Delivery partners cannot accept their own orders",
        });
      }

      if (existing.deliveryPartner) {
        return res.status(409).json({
          success: false,
          code: "ORDER_ALREADY_ASSIGNED",
          message: "Order has already been claimed by a delivery partner",
        });
      }

      return res.status(400).json({
        success: false,
        code: "ORDER_NOT_READY",
        message: "Only unassigned orders marked as ready can be accepted",
      });
    }

    emitOrderAssigned(assignedOrder);

    return res.status(200).json({
      success: true,
      message: `Order ${assignedOrder.orderNumber} assigned to you`,
      order: assignedOrder,
    });
  } catch (error) {
    return next(error);
  }
};

export const getAssignedOrders = async (req, res, next) => {
  try {
    const partnerObjectId = toObjectId(req.userId);

    const orders = await Order.find({
      deliveryPartner: partnerObjectId,
      orderStatus: { $in: ACTIVE_DELIVERY_STATUSES },
    })
      .select(DELIVERY_ORDER_PROJECTION)
      .sort({ "deliveryTiming.assignedAt": -1, createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: orders.length,
      orders,
    });
  } catch (error) {
    return next(error);
  }
};

export const getDeliveryOrderById = async (req, res, next) => {
  try {
    const { orderId } = req.params;
    if (!mongoose.isValidObjectId(orderId)) {
      return res.status(400).json({ success: false, message: "Invalid order ID" });
    }

    const order = await Order.findOne({
      _id: orderId,
      deliveryPartner: toObjectId(req.userId),
    })
      .select(DELIVERY_ORDER_PROJECTION)
      .lean();

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Assigned order not found",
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

export const pickupOrder = async (req, res, next) => {
  try {
    const { orderId } = req.params;
    if (!mongoose.isValidObjectId(orderId)) {
      return res.status(400).json({ success: false, message: "Invalid order ID" });
    }

    assertNoForbiddenDeliveryFields(req.body);

    const partnerObjectId = toObjectId(req.userId);

    const updatedOrder = await Order.findOneAndUpdate(
      {
        _id: orderId,
        deliveryPartner: partnerObjectId,
        orderStatus: "ready",
      },
      {
        $set: {
          orderStatus: "picked_up",
          "deliveryTiming.pickedUpAt": new Date(),
        },
      },
      { returnDocument: "after" }
    )
      .select(DELIVERY_ORDER_PROJECTION)
      .lean();

    if (!updatedOrder) {
      const existing = await Order.findOne({
        _id: orderId,
        deliveryPartner: partnerObjectId,
      })
        .select("_id orderStatus")
        .lean();

      if (!existing) {
        return res.status(404).json({
          success: false,
          message: "Assigned order not found",
        });
      }

      if (existing.orderStatus === "picked_up") {
        return res.status(409).json({
          success: false,
          message: "Order has already been picked up",
        });
      }

      return res.status(400).json({
        success: false,
        message: `Invalid pickup transition from '${existing.orderStatus}'`,
      });
    }

    emitOrderPickedUp(updatedOrder);

    return res.status(200).json({
      success: true,
      message: "Order marked as picked up",
      order: updatedOrder,
    });
  } catch (error) {
    return next(error);
  }
};

export const deliverOrder = async (req, res, next) => {
  try {
    const { orderId } = req.params;
    if (!mongoose.isValidObjectId(orderId)) {
      return res.status(400).json({ success: false, message: "Invalid order ID" });
    }

    assertNoForbiddenDeliveryFields(req.body);

    const partnerObjectId = toObjectId(req.userId);
    const existing = await Order.findOne({
      _id: orderId,
      deliveryPartner: partnerObjectId,
    })
      .select(DELIVERY_ORDER_PROJECTION)
      .lean();

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Assigned order not found",
      });
    }

    if (existing.orderStatus === "delivered") {
      return res.status(409).json({
        success: false,
        message: "Order has already been marked as delivered",
      });
    }

    if (existing.orderStatus !== "picked_up") {
      return res.status(400).json({
        success: false,
        message: `Invalid delivery transition from '${existing.orderStatus}'. Order must be picked up first.`,
      });
    }

    const now = new Date();
    const setFields = {
      orderStatus: "delivered",
      "deliveryTiming.deliveredAt": now,
    };
    const updateFilter = {
      _id: orderId,
      deliveryPartner: partnerObjectId,
      orderStatus: "picked_up",
    };

    if (existing.payment?.method === "razorpay") {
      if (existing.payment?.status !== "paid") {
        return res.status(400).json({
          success: false,
          code: "RAZORPAY_PAYMENT_UNVERIFIED",
          message: "Razorpay payment must be verified before delivery completion",
        });
      }
      updateFilter["payment.status"] = "paid";
    } else if (existing.payment?.method === "cod") {
      if (req.body?.codCollected !== true) {
        return res.status(400).json({
          success: false,
          code: "COD_CONFIRMATION_REQUIRED",
          message:
            "Cash on Delivery collection must be explicitly confirmed before marking delivered",
        });
      }
      setFields["payment.status"] = "paid";
      setFields["payment.paidAt"] = now;
    } else {
      return res.status(400).json({
        success: false,
        message: "Unsupported order payment method",
      });
    }

    const updatedOrder = await Order.findOneAndUpdate(
      updateFilter,
      { $set: setFields },
      { returnDocument: "after" }
    )
      .select(DELIVERY_ORDER_PROJECTION)
      .lean();

    if (!updatedOrder) {
      return res.status(409).json({
        success: false,
        message: "Order state changed concurrently. Please refresh and try again.",
      });
    }

    emitOrderDelivered(updatedOrder);

    return res.status(200).json({
      success: true,
      message: "Order marked as delivered",
      order: updatedOrder,
    });
  } catch (error) {
    return next(error);
  }
};

export const getDeliveryHistory = async (req, res, next) => {
  try {
    const { page, limit, skip } = validatePaginationQuery(req.query, {
      defaultLimit: 12,
      maxLimit: 50,
    });
    const partnerObjectId = toObjectId(req.userId);
    const filter = {
      deliveryPartner: partnerObjectId,
      orderStatus: "delivered",
    };

    const [orders, totalOrders] = await Promise.all([
      Order.find(filter)
        .select(DELIVERY_ORDER_PROJECTION)
        .sort({ "deliveryTiming.deliveredAt": -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Order.countDocuments(filter),
    ]);

    const totalPages = totalOrders === 0 ? 0 : Math.ceil(totalOrders / limit);

    return res.status(200).json({
      success: true,
      count: orders.length,
      orders,
      pagination: {
        currentPage: page,
        limit,
        totalOrders,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1 && totalPages > 0,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const getDeliveryEarnings = async (req, res, next) => {
  try {
    const partnerObjectId = toObjectId(req.userId);
    const earnings = await computePartnerEarningsSummary(partnerObjectId, {
      recentLimit: 10,
    });

    return res.status(200).json({
      success: true,
      earnings: {
        payoutPerDelivery: getDeliveryPartnerPayout(),
        ...earnings,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const getDeliveryProfile = async (req, res, next) => {
  try {
    const partner = await User.findById(req.userId);
    if (!partner) {
      return res.status(404).json({
        success: false,
        message: "Delivery partner not found",
      });
    }

    return res.status(200).json({
      success: true,
      user: partner,
    });
  } catch (error) {
    return next(error);
  }
};

export const updateDeliveryProfile = async (req, res, next) => {
  try {
    const updates = validateDeliveryProfilePayload(req.body);

    const updated = await User.findByIdAndUpdate(
      req.userId,
      { $set: updates },
      { returnDocument: "after", runValidators: true }
    );

    if (!updated) {
      return res.status(404).json({
        success: false,
        message: "Delivery partner not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Delivery profile updated successfully",
      user: updated,
    });
  } catch (error) {
    return next(error);
  }
};
