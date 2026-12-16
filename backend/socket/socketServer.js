import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { Server } from "socket.io";
import { getJwtSecret } from "../config/env.js";
import Order from "../models/order.model.js";
import Restaurant from "../models/restaurant.model.js";
import User from "../models/user.model.js";
import { setSocketServer } from "../utils/socketEvents.js";

export function parseCookieHeader(cookieHeader) {
  const cookies = {};
  if (typeof cookieHeader !== "string" || !cookieHeader.trim()) {
    return cookies;
  }

  for (const part of cookieHeader.split(";")) {
    const eqIndex = part.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const rawVal = part.slice(eqIndex + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(rawVal);
    } catch {
      cookies[key] = rawVal;
    }
  }
  return cookies;
}

function sendAck(ack, payload) {
  if (typeof ack === "function") {
    ack(payload);
  }
}

export function initSocketServer(
  httpServer,
  { corsOrigin = process.env.CLIENT_URL || "http://localhost:5173" } = {}
) {
  const io = new Server(httpServer, {
    cors: {
      origin: corsOrigin,
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const cookies = parseCookieHeader(socket.handshake.headers?.cookie);
      const token = cookies.token;

      if (!token || typeof token !== "string") {
        return next(new Error("Authentication required"));
      }

      let decoded;
      try {
        decoded = jwt.verify(token, getJwtSecret());
      } catch {
        return next(new Error("Invalid or expired token"));
      }

      if (!decoded?.userId) {
        return next(new Error("Invalid or expired token"));
      }

      const user = await User.findById(decoded.userId)
        .select("_id role fullName")
        .lean();

      if (!user) {
        return next(new Error("Authentication required"));
      }

      socket.userId = String(user._id);
      socket.userRole = user.role;
      socket.user = user;
      return next();
    } catch (error) {
      return next(error);
    }
  });

  io.on("connection", async (socket) => {
    await socket.join(`user:${socket.userId}`);

    if (socket.userRole === "owner") {
      try {
        const restaurant = await Restaurant.findOne({ owner: socket.userId })
          .select("_id")
          .lean();
        if (restaurant?._id) {
          await socket.join(`restaurant:${restaurant._id}`);
        }
      } catch {
        // Non-fatal; REST endpoints remain authoritative
      }
    }

    if (socket.userRole === "deliveryPerson") {
      await socket.join(`delivery:${socket.userId}`);
      await socket.join("delivery:partners");
    }

    socket.on("order:join", async (orderId, ack) => {
      try {
        if (typeof orderId !== "string" || !mongoose.isValidObjectId(orderId.trim())) {
          return sendAck(ack, { ok: false, message: "Invalid order ID" });
        }
        const normalizedId = orderId.trim();
        const order = await Order.findById(normalizedId)
          .select("_id user restaurant deliveryPartner")
          .lean();

        if (!order) {
          return sendAck(ack, { ok: false, message: "Order not found" });
        }

        const isCustomer = String(order.user) === socket.userId;
        const isAssignedRider =
          socket.userRole === "deliveryPerson" &&
          order.deliveryPartner &&
          String(order.deliveryPartner) === socket.userId;

        let isRestaurantOwner = false;
        if (socket.userRole === "owner") {
          isRestaurantOwner = Boolean(
            await Restaurant.exists({
              _id: order.restaurant,
              owner: socket.userId,
            })
          );
        }

        if (!isCustomer && !isAssignedRider && !isRestaurantOwner) {
          return sendAck(ack, {
            ok: false,
            message: "Not authorized to join this order room",
          });
        }

        const room = `order:${order._id}`;
        await socket.join(room);
        return sendAck(ack, { ok: true, room });
      } catch {
        return sendAck(ack, { ok: false, message: "Unable to join order room" });
      }
    });

    socket.on("order:leave", async (orderId, ack) => {
      if (typeof orderId === "string" && mongoose.isValidObjectId(orderId.trim())) {
        await socket.leave(`order:${orderId.trim()}`);
      }
      return sendAck(ack, { ok: true });
    });

    socket.on("restaurant:reviews:join", async (restaurantId, ack) => {
      try {
        if (
          typeof restaurantId !== "string" ||
          !mongoose.isValidObjectId(restaurantId.trim())
        ) {
          return sendAck(ack, { ok: false, message: "Invalid restaurant ID" });
        }
        const normalizedId = restaurantId.trim();
        const exists = await Restaurant.exists({ _id: normalizedId });
        if (!exists) {
          return sendAck(ack, { ok: false, message: "Restaurant not found" });
        }
        const room = `restaurant_reviews:${normalizedId}`;
        await socket.join(room);
        return sendAck(ack, { ok: true, room });
      } catch {
        return sendAck(ack, {
          ok: false,
          message: "Unable to subscribe to restaurant reviews",
        });
      }
    });

    socket.on("restaurant:reviews:leave", async (restaurantId, ack) => {
      if (
        typeof restaurantId === "string" &&
        mongoose.isValidObjectId(restaurantId.trim())
      ) {
        await socket.leave(`restaurant_reviews:${restaurantId.trim()}`);
      }
      return sendAck(ack, { ok: true });
    });

    socket.on("join", (_room, ack) => {
      return sendAck(ack, {
        ok: false,
        message: "Direct room joins are not permitted",
      });
    });

    socket.on("room:join", (_room, ack) => {
      return sendAck(ack, {
        ok: false,
        message: "Direct room joins are not permitted",
      });
    });
  });

  setSocketServer(io);
  return io;
}
