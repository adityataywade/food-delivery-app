import { afterEach, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import request from "supertest";
import { createApp } from "../app.js";
import Order from "../models/order.model.js";
import Restaurant from "../models/restaurant.model.js";
import User from "../models/user.model.js";

const TEST_SECRET = "module7-delivery-portal-jwt-secret-32-chars";
const CUSTOMER_ID = "507f1f77bcf86cd799439101";
const OWNER_ID = "507f1f77bcf86cd799439102";
const PARTNER_1_ID = "507f1f77bcf86cd799439103";
const PARTNER_2_ID = "507f1f77bcf86cd799439104";
const REST_ID = "507f1f77bcf86cd799439111";

const ORDER_READY_COD_ID = "507f1f77bcf86cd799439121";
const ORDER_READY_RZP_ID = "507f1f77bcf86cd799439122";
const ORDER_PREPARING_ID = "507f1f77bcf86cd799439123";
const ORDER_OWNED_BY_PARTNER_ID = "507f1f77bcf86cd799439124";
const ORDER_UNPAID_RZP_PICKED_ID = "507f1f77bcf86cd799439125";
const ORDER_DELIVERED_P1_ID = "507f1f77bcf86cd799439126";
const ORDER_DELIVERED_P2_ID = "507f1f77bcf86cd799439127";

function makeCookie(userId) {
  return `token=${jwt.sign({ userId }, TEST_SECRET, { expiresIn: "1h" })}`;
}

function makeChain(resultPromiseOrValue, stripSensitive = false) {
  const resolveValue = () => {
    const val = resultPromiseOrValue;
    if (!val || !stripSensitive) return structuredClone(val);
    const applyStrip = (doc) => {
      if (!doc || typeof doc !== "object") return doc;
      const copy = structuredClone(doc);
      delete copy.processedWebhookEventIds;
      delete copy.__v;
      if (copy.payment) delete copy.payment.razorpaySignature;
      return copy;
    };
    return Array.isArray(val) ? val.map(applyStrip) : applyStrip(val);
  };

  let selectArg = "";
  let sortSpec = null;
  let skipCount = 0;
  let limitCount = null;

  const chain = {
    select(arg) {
      selectArg = String(arg || "");
      return chain;
    },
    sort(spec) {
      sortSpec = spec;
      return chain;
    },
    skip(n) {
      skipCount = Number(n) || 0;
      return chain;
    },
    limit(n) {
      limitCount = Number(n);
      return chain;
    },
    async lean() {
      return materialize();
    },
    then(resolve, reject) {
      return Promise.resolve(materialize()).then(resolve, reject);
    },
  };

  function materialize() {
    let val = resolveValue();
    if (Array.isArray(val)) {
      if (sortSpec?.createdAt === 1) {
        val.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
      } else if (sortSpec) {
        val.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      }
      if (skipCount > 0) val = val.slice(skipCount);
      if (limitCount !== null) val = val.slice(0, limitCount);
      if (selectArg.includes("-payment.razorpayOrderId")) {
        val = val.map((d) => {
          if (d.payment) {
            delete d.payment.razorpayOrderId;
            delete d.payment.razorpayPaymentId;
            delete d.payment.razorpaySignature;
          }
          delete d.processedWebhookEventIds;
          delete d.__v;
          return d;
        });
      }
    } else if (val && typeof val === "object") {
      if (selectArg.includes("-payment.razorpayOrderId") && val.payment) {
        delete val.payment.razorpayOrderId;
        delete val.payment.razorpayPaymentId;
        delete val.payment.razorpaySignature;
      }
      if (selectArg.includes("-processedWebhookEventIds")) {
        delete val.processedWebhookEventIds;
      }
      if (selectArg.includes("-__v")) {
        delete val.__v;
      }
    }
    return val;
  }

  return chain;
}

function matchesOrderFilter(order, filter = {}) {
  for (const [key, cond] of Object.entries(filter)) {
    if (key === "deliveryPartner") {
      if (cond === null) {
        if (order.deliveryPartner !== null && order.deliveryPartner !== undefined) {
          return false;
        }
      } else if (String(order.deliveryPartner || "") !== String(cond)) {
        return false;
      }
      continue;
    }

    if (key === "user") {
      if (cond && typeof cond === "object" && "$ne" in cond) {
        if (String(order.user) === String(cond.$ne)) return false;
      } else if (String(order.user || "") !== String(cond)) {
        return false;
      }
      continue;
    }

    if (key === "orderStatus") {
      if (cond && typeof cond === "object" && Array.isArray(cond.$in)) {
        if (!cond.$in.includes(order.orderStatus)) return false;
      } else if (order.orderStatus !== cond) {
        return false;
      }
      continue;
    }

    if (key === "_id") {
      if (String(order._id) !== String(cond)) return false;
      continue;
    }

    if (key === "payment.status") {
      if (order.payment?.status !== cond) return false;
    }
  }
  return true;
}

function setupDeliveryStore({ partner1Available = false, partner2Available = true } = {}) {
  const users = new Map([
    [
      CUSTOMER_ID,
      {
        _id: CUSTOMER_ID,
        fullName: "Alice Customer",
        email: "cust@example.com",
        mobile: "9876543210",
        role: "user",
      },
    ],
    [
      OWNER_ID,
      {
        _id: OWNER_ID,
        fullName: "Owner Raj",
        email: "owner@example.com",
        mobile: "9876543211",
        role: "owner",
      },
    ],
    [
      PARTNER_1_ID,
      {
        _id: PARTNER_1_ID,
        fullName: "Rohan Rider",
        email: "rider1@example.com",
        mobile: "9876500001",
        role: "deliveryPerson",
        deliveryProfile: {
          isAvailable: partner1Available,
          vehicleType: "bike",
          vehicleNumber: "MH27AB1001",
        },
      },
    ],
    [
      PARTNER_2_ID,
      {
        _id: PARTNER_2_ID,
        fullName: "Vikram Rider",
        email: "rider2@example.com",
        mobile: "9876500002",
        role: "deliveryPerson",
        deliveryProfile: {
          isAvailable: partner2Available,
          vehicleType: "scooter",
          vehicleNumber: "MH27CD2002",
        },
      },
    ],
  ]);

  const baseAddress = {
    label: "Home",
    fullName: "Alice Customer",
    mobile: "9988776655",
    houseNumber: "Flat 402",
    street: "College Road",
    landmark: "Near Park",
    area: "Camp",
    city: "Amravati",
    state: "Maharashtra",
    pincode: "444601",
  };

  const orders = new Map([
    [
      ORDER_READY_COD_ID,
      {
        _id: ORDER_READY_COD_ID,
        orderNumber: "ORD-20261212-101",
        user: CUSTOMER_ID,
        restaurant: REST_ID,
        restaurantSnapshot: { name: "Spice Garden", address: "MG Road", deliveryTime: 30 },
        items: [{ food: "507f1f77bcf86cd799439191", name: "Paneer Tikka", quantity: 2, unitPrice: 250, lineTotal: 500 }],
        deliveryAddress: { ...baseAddress },
        bill: { itemTotal: 500, deliveryFee: 0, platformFee: 5, tax: 25, discount: 0, grandTotal: 530 },
        payment: { method: "cod", status: "pending" },
        orderStatus: "ready",
        deliveryPartner: null,
        deliveryFeeEarned: 0,
        createdAt: new Date("2026-12-12T10:00:00Z"),
        updatedAt: new Date("2026-12-12T10:15:00Z"),
      },
    ],
    [
      ORDER_READY_RZP_ID,
      {
        _id: ORDER_READY_RZP_ID,
        orderNumber: "ORD-20261212-102",
        user: CUSTOMER_ID,
        restaurant: REST_ID,
        restaurantSnapshot: { name: "Pizza Corner", address: "Main Street", deliveryTime: 25 },
        items: [{ food: "507f1f77bcf86cd799439192", name: "Margherita", quantity: 1, unitPrice: 200, lineTotal: 200 }],
        deliveryAddress: { ...baseAddress },
        bill: { itemTotal: 200, deliveryFee: 30, platformFee: 5, tax: 10, discount: 0, grandTotal: 245 },
        payment: {
          method: "razorpay",
          status: "paid",
          razorpayOrderId: "rzp_secret_order_102",
          razorpayPaymentId: "pay_secret_102",
          razorpaySignature: "sig_secret_102",
        },
        processedWebhookEventIds: ["evt_secret_102"],
        orderStatus: "ready",
        deliveryPartner: null,
        deliveryFeeEarned: 0,
        createdAt: new Date("2026-12-12T10:05:00Z"),
        updatedAt: new Date("2026-12-12T10:20:00Z"),
      },
    ],
    [
      ORDER_PREPARING_ID,
      {
        _id: ORDER_PREPARING_ID,
        orderNumber: "ORD-20261212-103",
        user: CUSTOMER_ID,
        restaurant: REST_ID,
        restaurantSnapshot: { name: "Spice Garden", address: "MG Road" },
        items: [{ food: "507f1f77bcf86cd799439191", name: "Dal Tadka", quantity: 1, unitPrice: 180, lineTotal: 180 }],
        deliveryAddress: { ...baseAddress },
        bill: { itemTotal: 180, deliveryFee: 30, platformFee: 5, tax: 9, discount: 0, grandTotal: 224 },
        payment: { method: "cod", status: "pending" },
        orderStatus: "preparing",
        deliveryPartner: null,
        deliveryFeeEarned: 0,
        createdAt: new Date("2026-12-12T10:10:00Z"),
        updatedAt: new Date("2026-12-12T10:12:00Z"),
      },
    ],
    [
      ORDER_OWNED_BY_PARTNER_ID,
      {
        _id: ORDER_OWNED_BY_PARTNER_ID,
        orderNumber: "ORD-20261212-104",
        user: PARTNER_1_ID,
        restaurant: REST_ID,
        restaurantSnapshot: { name: "Spice Garden", address: "MG Road" },
        items: [{ food: "507f1f77bcf86cd799439191", name: "Biryani", quantity: 1, unitPrice: 220, lineTotal: 220 }],
        deliveryAddress: { ...baseAddress },
        bill: { itemTotal: 220, deliveryFee: 30, platformFee: 5, tax: 11, discount: 0, grandTotal: 266 },
        payment: { method: "cod", status: "pending" },
        orderStatus: "ready",
        deliveryPartner: null,
        deliveryFeeEarned: 0,
        createdAt: new Date("2026-12-12T10:15:00Z"),
        updatedAt: new Date("2026-12-12T10:18:00Z"),
      },
    ],
    [
      ORDER_UNPAID_RZP_PICKED_ID,
      {
        _id: ORDER_UNPAID_RZP_PICKED_ID,
        orderNumber: "ORD-20261212-105",
        user: CUSTOMER_ID,
        restaurant: REST_ID,
        restaurantSnapshot: { name: "Spice Garden", address: "MG Road" },
        items: [{ food: "507f1f77bcf86cd799439191", name: "Naan", quantity: 2, unitPrice: 50, lineTotal: 100 }],
        deliveryAddress: { ...baseAddress },
        bill: { itemTotal: 100, deliveryFee: 30, platformFee: 5, tax: 5, discount: 0, grandTotal: 140 },
        payment: { method: "razorpay", status: "pending" },
        orderStatus: "picked_up",
        deliveryPartner: PARTNER_2_ID,
        deliveryPartnerSnapshot: { fullName: "Vikram Rider", mobile: "9876500002", vehicleType: "scooter" },
        deliveryTiming: { assignedAt: new Date(), pickedUpAt: new Date() },
        deliveryFeeEarned: 30,
        createdAt: new Date("2026-12-12T09:00:00Z"),
        updatedAt: new Date("2026-12-12T09:30:00Z"),
      },
    ],
    [
      ORDER_DELIVERED_P1_ID,
      {
        _id: ORDER_DELIVERED_P1_ID,
        orderNumber: "ORD-20261212-106",
        user: CUSTOMER_ID,
        restaurant: REST_ID,
        restaurantSnapshot: { name: "Spice Garden", address: "MG Road" },
        items: [{ food: "507f1f77bcf86cd799439191", name: "Thali", quantity: 1, unitPrice: 300, lineTotal: 300 }],
        deliveryAddress: { ...baseAddress },
        bill: { itemTotal: 300, deliveryFee: 30, platformFee: 5, tax: 15, discount: 0, grandTotal: 350 },
        payment: { method: "cod", status: "paid", paidAt: new Date() },
        orderStatus: "delivered",
        deliveryPartner: PARTNER_1_ID,
        deliveryTiming: {
          assignedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
          pickedUpAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
          deliveredAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
        },
        deliveryFeeEarned: 30,
        createdAt: new Date("2026-12-12T08:00:00Z"),
        updatedAt: new Date("2026-12-12T08:40:00Z"),
      },
    ],
    [
      ORDER_DELIVERED_P2_ID,
      {
        _id: ORDER_DELIVERED_P2_ID,
        orderNumber: "ORD-20261212-107",
        user: CUSTOMER_ID,
        restaurant: REST_ID,
        restaurantSnapshot: { name: "Pizza Corner", address: "Main Street" },
        items: [{ food: "507f1f77bcf86cd799439192", name: "Pasta", quantity: 1, unitPrice: 280, lineTotal: 280 }],
        deliveryAddress: { ...baseAddress },
        bill: { itemTotal: 280, deliveryFee: 30, platformFee: 5, tax: 14, discount: 0, grandTotal: 329 },
        payment: { method: "razorpay", status: "paid", paidAt: new Date() },
        orderStatus: "delivered",
        deliveryPartner: PARTNER_2_ID,
        deliveryTiming: {
          assignedAt: new Date(),
          pickedUpAt: new Date(),
          deliveredAt: new Date(),
        },
        deliveryFeeEarned: 30,
        createdAt: new Date("2026-12-12T07:00:00Z"),
        updatedAt: new Date("2026-12-12T07:45:00Z"),
      },
    ],
  ]);

  mock.method(User, "findById", (id) => makeChain(users.get(String(id)) || null));

  mock.method(User, "findByIdAndUpdate", (id, update) => {
    const existing = users.get(String(id));
    if (!existing) return makeChain(null);
    const sets = update?.$set || {};
    for (const [path, val] of Object.entries(sets)) {
      if (path.startsWith("deliveryProfile.")) {
        const subKey = path.slice("deliveryProfile.".length);
        existing.deliveryProfile = { ...(existing.deliveryProfile || {}), [subKey]: val };
      } else {
        existing[path] = val;
      }
    }
    return makeChain(existing);
  });

  mock.method(Order, "countDocuments", async (filter = {}) => {
    return [...orders.values()].filter((o) => matchesOrderFilter(o, filter)).length;
  });

  mock.method(Order, "find", (filter = {}) => {
    const matched = [...orders.values()].filter((o) => matchesOrderFilter(o, filter));
    return makeChain(matched, true);
  });

  mock.method(Order, "findOne", (filter = {}) => {
    const found = [...orders.values()].find((o) => matchesOrderFilter(o, filter)) || null;
    return makeChain(found, true);
  });

  mock.method(Order, "findById", (id) => {
    const found = orders.get(String(id)) || null;
    return makeChain(found, true);
  });

  mock.method(Order, "findOneAndUpdate", (filter = {}, update = {}) => {
    const found = [...orders.values()].find((o) => matchesOrderFilter(o, filter));
    if (!found) {
      return makeChain(null, true);
    }

    const sets = update?.$set || {};
    // Enforce partial unique index unique_active_delivery_per_partner when assigning
    if ("deliveryPartner" in sets && sets.deliveryPartner) {
      const targetPartner = String(sets.deliveryPartner);
      const nextStatus = sets.orderStatus || found.orderStatus;
      if (["ready", "picked_up"].includes(nextStatus)) {
        const alreadyActive = [...orders.values()].find(
          (o) =>
            String(o._id) !== String(found._id) &&
            String(o.deliveryPartner || "") === targetPartner &&
            ["ready", "picked_up"].includes(o.orderStatus)
        );
        if (alreadyActive) {
          const dupErr = new Error(
            "E11000 duplicate key error index: unique_active_delivery_per_partner"
          );
          dupErr.code = 11000;
          return {
            select() {
              return this;
            },
            lean() {
              return Promise.reject(dupErr);
            },
            then(_resolve, reject) {
              return Promise.reject(dupErr).catch(reject);
            },
          };
        }
      }
    }

    for (const [path, rawVal] of Object.entries(sets)) {
      const val = rawVal instanceof mongoose.Types.ObjectId ? String(rawVal) : rawVal;
      if (path.startsWith("deliveryTiming.")) {
        const key = path.slice("deliveryTiming.".length);
        found.deliveryTiming = { ...(found.deliveryTiming || {}), [key]: val };
      } else if (path.startsWith("payment.")) {
        const key = path.slice("payment.".length);
        found.payment = { ...(found.payment || {}), [key]: val };
      } else {
        found[path] = val;
      }
    }
    found.updatedAt = new Date();
    return makeChain(found, true);
  });

  mock.method(Order, "aggregate", async (pipeline = []) => {
    const matchStage = pipeline.find((s) => s.$match)?.$match || {};
    const partnerId = String(matchStage.deliveryPartner || "");
    const targetStatus = matchStage.orderStatus || "delivered";
    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);

    const matched = [...orders.values()].filter(
      (o) => String(o.deliveryPartner || "") === partnerId && o.orderStatus === targetStatus
    );

    const totalDeliveries = matched.length;
    const totalEarnings = matched.reduce((s, o) => s + Number(o.deliveryFeeEarned || 0), 0);
    let todayDeliveries = 0;
    let todayEarnings = 0;

    for (const o of matched) {
      const dt = o.deliveryTiming?.deliveredAt || o.updatedAt;
      if (new Date(dt) >= startOfToday) {
        todayDeliveries += 1;
        todayEarnings += Number(o.deliveryFeeEarned || 0);
      }
    }

    const recentDeliveries = [...matched]
      .sort(
        (a, b) =>
          new Date(b.deliveryTiming?.deliveredAt || b.updatedAt) -
          new Date(a.deliveryTiming?.deliveredAt || a.updatedAt)
      )
      .slice(0, 10)
      .map((o) => ({
        _id: o._id,
        orderNumber: o.orderNumber,
        restaurantName: o.restaurantSnapshot?.name || "",
        deliveredAt: o.deliveryTiming?.deliveredAt || o.updatedAt,
        deliveryFeeEarned: o.deliveryFeeEarned || 0,
        paymentMethod: o.payment?.method,
        grandTotal: o.bill?.grandTotal || 0,
      }));

    return [
      {
        summary: [
          {
            _id: null,
            totalDeliveries,
            totalEarnings,
            todayDeliveries,
            todayEarnings,
          },
        ],
        recentDeliveries,
      },
    ];
  });

  return { users, orders };
}

describe("Module 7: Delivery Partner Portal (/api/delivery)", () => {
  const originalJwtSecret = process.env.JWT_SECRET;
  const originalPayout = process.env.DELIVERY_PARTNER_PAYOUT;

  beforeEach(() => {
    process.env.JWT_SECRET = TEST_SECRET;
    delete process.env.DELIVERY_PARTNER_PAYOUT;
  });

  afterEach(() => {
    mock.restoreAll();
    process.env.JWT_SECRET = originalJwtSecret;
    if (originalPayout === undefined) {
      delete process.env.DELIVERY_PARTNER_PAYOUT;
    } else {
      process.env.DELIVERY_PARTNER_PAYOUT = originalPayout;
    }
  });

  it("enforces authentication (401) and RBAC (403) across ALL 11 delivery routes plus cross-portal role locks", async () => {
    setupDeliveryStore();
    const app = createApp({ enableRateLimit: false });
    const customerCookie = makeCookie(CUSTOMER_ID);
    const ownerCookie = makeCookie(OWNER_ID);
    const partnerCookie = makeCookie(PARTNER_1_ID);

    const deliveryRoutes = [
      ["get", "/api/delivery/dashboard"],
      ["get", "/api/delivery/orders/available"],
      ["post", `/api/delivery/orders/${ORDER_READY_COD_ID}/accept`],
      ["get", "/api/delivery/orders/assigned"],
      ["get", `/api/delivery/orders/${ORDER_READY_COD_ID}`],
      ["patch", `/api/delivery/orders/${ORDER_READY_COD_ID}/pickup`],
      ["patch", `/api/delivery/orders/${ORDER_READY_COD_ID}/deliver`],
      ["get", "/api/delivery/history"],
      ["get", "/api/delivery/earnings"],
      ["get", "/api/delivery/profile"],
      ["patch", "/api/delivery/profile"],
    ];

    for (const [method, path] of deliveryRoutes) {
      const unauth = await request(app)[method](path);
      assert.equal(unauth.status, 401, `Expected 401 for unauthenticated ${method.toUpperCase()} ${path}`);

      const custRes = await request(app)[method](path).set("Cookie", customerCookie);
      assert.equal(custRes.status, 403, `Expected 403 for customer on ${method.toUpperCase()} ${path}`);

      const ownerRes = await request(app)[method](path).set("Cookie", ownerCookie);
      assert.equal(ownerRes.status, 403, `Expected 403 for owner on ${method.toUpperCase()} ${path}`);
    }

    // Delivery partner cannot access Owner Portal routes
    const ownerPortalCheck = await request(app)
      .get("/api/owner/restaurant")
      .set("Cookie", partnerCookie);
    assert.equal(ownerPortalCheck.status, 403);

    // Public signup blocks deliveryPerson role
    const signupRes = await request(app).post("/api/auth/signup").send({
      fullName: "Attacker Rider",
      email: "attack@example.com",
      password: "Password#123",
      mobile: "9876543210",
      role: "deliveryPerson",
    });
    assert.equal(signupRes.status, 403);
  });

  it("requires isAvailable=true to accept, allows profile availability updates, and masks customer PII in queue", async () => {
    setupDeliveryStore({ partner1Available: false });
    const app = createApp({ enableRateLimit: false });
    const p1Cookie = makeCookie(PARTNER_1_ID);

    // Offline partner rejected on accept
    const offlineAccept = await request(app)
      .post(`/api/delivery/orders/${ORDER_READY_COD_ID}/accept`)
      .set("Cookie", p1Cookie);
    assert.equal(offlineAccept.status, 400);
    assert.equal(offlineAccept.body.code, "PARTNER_OFFLINE");

    // Available queue excludes own order & preparing order, masks phone/house, strips Razorpay secrets
    const queueRes = await request(app)
      .get("/api/delivery/orders/available")
      .set("Cookie", p1Cookie);
    assert.equal(queueRes.status, 200);
    assert.equal(queueRes.body.isAvailable, false);
    const ids = queueRes.body.orders.map((o) => String(o._id));
    assert.deepEqual(ids, [ORDER_READY_COD_ID, ORDER_READY_RZP_ID]);

    for (const qOrder of queueRes.body.orders) {
      assert.equal("mobile" in (qOrder.deliveryArea || {}), false);
      assert.equal("houseNumber" in (qOrder.deliveryArea || {}), false);
      assert.equal("deliveryAddress" in qOrder, false);
      assert.equal("razorpayOrderId" in (qOrder.payment || {}), false);
      assert.equal("razorpaySignature" in (qOrder.payment || {}), false);
      assert.equal(qOrder.estimatedPayout, 30);
    }

    // Profile update blocks role escalation & sets isAvailable=true
    const roleEscalation = await request(app)
      .patch("/api/delivery/profile")
      .set("Cookie", p1Cookie)
      .send({ role: "owner", isAvailable: true });
    assert.equal(roleEscalation.status, 403);

    const goOnline = await request(app)
      .patch("/api/delivery/profile")
      .set("Cookie", p1Cookie)
      .send({ isAvailable: true, vehicleType: "scooter", vehicleNumber: "MH27ZZ9999" });
    assert.equal(goOnline.status, 200);
    assert.equal(goOnline.body.user.deliveryProfile.isAvailable, true);
    assert.equal(goOnline.body.user.deliveryProfile.vehicleType, "scooter");

    // Self-order forbidden even when online
    const selfOrder = await request(app)
      .post(`/api/delivery/orders/${ORDER_OWNED_BY_PARTNER_ID}/accept`)
      .set("Cookie", p1Cookie);
    assert.equal(selfOrder.status, 403);
    assert.equal(selfOrder.body.code, "SELF_DELIVERY_FORBIDDEN");
  });

  it("handles simultaneous claim attempts by two partners and simultaneous claims by the same partner", async () => {
    const store = setupDeliveryStore({ partner1Available: true, partner2Available: true });
    // Clear Partner 2's pre-seeded active order so both partners compete cleanly
    store.orders.delete(ORDER_UNPAID_RZP_PICKED_ID);
    const app = createApp({ enableRateLimit: false });
    const p1Cookie = makeCookie(PARTNER_1_ID);
    const p2Cookie = makeCookie(PARTNER_2_ID);

    // 1. Two partners attempt to claim the exact same ready order concurrently
    const [r1, r2] = await Promise.all([
      request(app).post(`/api/delivery/orders/${ORDER_READY_COD_ID}/accept`).set("Cookie", p1Cookie),
      request(app).post(`/api/delivery/orders/${ORDER_READY_COD_ID}/accept`).set("Cookie", p2Cookie),
    ]);
    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [200, 409]);

    const loser = r1.status === 409 ? r1 : r2;
    assert.equal(loser.body.code, "ORDER_ALREADY_ASSIGNED");

    // Winner cannot accept a second active delivery
    const winnerCookie = r1.status === 200 ? p1Cookie : p2Cookie;
    const secondAccept = await request(app)
      .post(`/api/delivery/orders/${ORDER_READY_RZP_ID}/accept`)
      .set("Cookie", winnerCookie);
    assert.equal(secondAccept.status, 409);
    assert.equal(secondAccept.body.code, "ACTIVE_DELIVERY_EXISTS");

    // 2. Database partial unique index catches simultaneous claims for TWO different orders by same partner
    // Reset orders and bypass pre-check race via staggered Order.findOne
    const orderCod = store.orders.get(ORDER_READY_COD_ID);
    orderCod.deliveryPartner = null;
    orderCod.deliveryTiming = undefined;

    const realFindOne = Order.findOne;
    let activeChecks = 0;
    mock.method(Order, "findOne", (filter) => {
      if (filter?.deliveryPartner && Array.isArray(filter?.orderStatus?.$in)) {
        activeChecks += 1;
        // Force both concurrent requests to pass the pre-check simultaneously before hitting findOneAndUpdate
        if (activeChecks <= 2) {
          return makeChain(null, true);
        }
      }
      return realFindOne.call(Order, filter);
    });

    const loserPartnerCookie = winnerCookie === p1Cookie ? p2Cookie : p1Cookie;
    const [sameA, sameB] = await Promise.all([
      request(app)
        .post(`/api/delivery/orders/${ORDER_READY_COD_ID}/accept`)
        .set("Cookie", loserPartnerCookie),
      request(app)
        .post(`/api/delivery/orders/${ORDER_READY_RZP_ID}/accept`)
        .set("Cookie", loserPartnerCookie),
    ]);
    assert.deepEqual([sameA.status, sameB.status].sort((a, b) => a - b), [200, 409]);
    const raceRejected = sameA.status === 409 ? sameA : sameB;
    assert.equal(raceRejected.body.code, "ACTIVE_DELIVERY_EXISTS");
  });

  it("enforces IDOR protection, ready->picked_up->delivered workflow, COD confirmation, Razorpay verification, and payout integrity", async () => {
    process.env.DELIVERY_PARTNER_PAYOUT = "45";
    const store = setupDeliveryStore({ partner1Available: true, partner2Available: true });
    const app = createApp({ enableRateLimit: false });
    const p1Cookie = makeCookie(PARTNER_1_ID);
    const p2Cookie = makeCookie(PARTNER_2_ID);

    // Reject client-tampered payout/partner fields
    const tampered = await request(app)
      .post(`/api/delivery/orders/${ORDER_READY_COD_ID}/accept`)
      .set("Cookie", p1Cookie)
      .send({ deliveryFeeEarned: 999, deliveryPartner: PARTNER_2_ID });
    assert.equal(tampered.status, 403);

    // Partner 1 accepts free-delivery COD order -> server sets flat configured payout (45)
    const acceptCod = await request(app)
      .post(`/api/delivery/orders/${ORDER_READY_COD_ID}/accept`)
      .set("Cookie", p1Cookie);
    assert.equal(acceptCod.status, 200);
    assert.equal(acceptCod.body.order.deliveryFeeEarned, 45);
    assert.equal(acceptCod.body.order.deliveryAddress.mobile, "9988776655");

    // Cross-partner IDOR rejected with 404 across GET, pickup, deliver, and assigned list
    const p2ReadP1 = await request(app)
      .get(`/api/delivery/orders/${ORDER_READY_COD_ID}`)
      .set("Cookie", p2Cookie);
    assert.equal(p2ReadP1.status, 404);

    const p2PickupP1 = await request(app)
      .patch(`/api/delivery/orders/${ORDER_READY_COD_ID}/pickup`)
      .set("Cookie", p2Cookie);
    assert.equal(p2PickupP1.status, 404);

    const p2AssignedList = await request(app)
      .get("/api/delivery/orders/assigned")
      .set("Cookie", p2Cookie);
    assert.equal(p2AssignedList.status, 200);
    assert.ok(
      p2AssignedList.body.orders.every((o) => String(o._id) !== ORDER_READY_COD_ID)
    );

    // Cannot mark delivered before picked_up
    const skipPickup = await request(app)
      .patch(`/api/delivery/orders/${ORDER_READY_COD_ID}/deliver`)
      .set("Cookie", p1Cookie)
      .send({ codCollected: true });
    assert.equal(skipPickup.status, 400);

    // Pickup transition ready -> picked_up
    const pickupRes = await request(app)
      .patch(`/api/delivery/orders/${ORDER_READY_COD_ID}/pickup`)
      .set("Cookie", p1Cookie);
    assert.equal(pickupRes.status, 200);
    assert.equal(pickupRes.body.order.orderStatus, "picked_up");
    assert.ok(pickupRes.body.order.deliveryTiming.pickedUpAt);

    // Cross-partner deliver IDOR attempt on picked_up order rejected (404) without mutating state
    const p2DeliverP1 = await request(app)
      .patch(`/api/delivery/orders/${ORDER_READY_COD_ID}/deliver`)
      .set("Cookie", p2Cookie)
      .send({ codCollected: true });
    assert.equal(p2DeliverP1.status, 404);
    assert.equal(store.orders.get(ORDER_READY_COD_ID).orderStatus, "picked_up");

    // Client payload tampering on pickup/deliver rejected (403)
    const tamperedDeliver = await request(app)
      .patch(`/api/delivery/orders/${ORDER_READY_COD_ID}/deliver`)
      .set("Cookie", p1Cookie)
      .send({ codCollected: true, deliveryFeeEarned: 5000, paymentStatus: "paid" });
    assert.equal(tamperedDeliver.status, 403);

    // Partner toggling offline mid-delivery can still finish active delivery
    await request(app)
      .patch("/api/delivery/profile")
      .set("Cookie", p1Cookie)
      .send({ isAvailable: false });

    // Duplicate pickup returns 409
    const dupPickup = await request(app)
      .patch(`/api/delivery/orders/${ORDER_READY_COD_ID}/pickup`)
      .set("Cookie", p1Cookie);
    assert.equal(dupPickup.status, 409);

    // COD delivery requires explicit codCollected: true confirmation (also rejects codCollected: false)
    const codUnconfirmed = await request(app)
      .patch(`/api/delivery/orders/${ORDER_READY_COD_ID}/deliver`)
      .set("Cookie", p1Cookie)
      .send({ codCollected: false });
    assert.equal(codUnconfirmed.status, 400);
    assert.equal(codUnconfirmed.body.code, "COD_CONFIRMATION_REQUIRED");

    // Confirmed COD delivery settles payment status to paid + records deliveredAt
    const codDelivered = await request(app)
      .patch(`/api/delivery/orders/${ORDER_READY_COD_ID}/deliver`)
      .set("Cookie", p1Cookie)
      .send({ codCollected: true });
    assert.equal(codDelivered.status, 200);
    assert.equal(codDelivered.body.order.orderStatus, "delivered");
    assert.equal(codDelivered.body.order.payment.status, "paid");
    assert.ok(codDelivered.body.order.payment.paidAt);
    assert.ok(codDelivered.body.order.deliveryTiming.deliveredAt);

    // Re-delivering already delivered order returns 409
    const redeliverRes = await request(app)
      .patch(`/api/delivery/orders/${ORDER_READY_COD_ID}/deliver`)
      .set("Cookie", p1Cookie)
      .send({ codCollected: true });
    assert.equal(redeliverRes.status, 409);

    // Cannot pick up an already delivered order
    const repickupDelivered = await request(app)
      .patch(`/api/delivery/orders/${ORDER_READY_COD_ID}/pickup`)
      .set("Cookie", p1Cookie);
    assert.equal(repickupDelivered.status, 400);

    // Re-enable availability -> completing COD lifted active lock so Partner 1 can accept Razorpay order
    await request(app)
      .patch("/api/delivery/profile")
      .set("Cookie", p1Cookie)
      .send({ isAvailable: true });

    // Unpaid Razorpay order cannot be delivered (Partner 2 owns ORDER_UNPAID_RZP_PICKED_ID)
    const unpaidRzpDeliver = await request(app)
      .patch(`/api/delivery/orders/${ORDER_UNPAID_RZP_PICKED_ID}/deliver`)
      .set("Cookie", p2Cookie)
      .send({});
    assert.equal(unpaidRzpDeliver.status, 400);
    assert.equal(unpaidRzpDeliver.body.code, "RAZORPAY_PAYMENT_UNVERIFIED");

    // Paid Razorpay order can be delivered cleanly after Partner 1 accepts & picks up
    const acceptRzp = await request(app)
      .post(`/api/delivery/orders/${ORDER_READY_RZP_ID}/accept`)
      .set("Cookie", p1Cookie);
    assert.equal(acceptRzp.status, 200);
    assert.equal("razorpayOrderId" in acceptRzp.body.order.payment, false);
    assert.equal("razorpaySignature" in acceptRzp.body.order.payment, false);
    assert.equal("processedWebhookEventIds" in acceptRzp.body.order, false);

    // Dashboard shows active delivery while in flight
    const midDash = await request(app)
      .get("/api/delivery/dashboard")
      .set("Cookie", p1Cookie);
    assert.equal(midDash.status, 200);
    assert.equal(midDash.body.dashboard.hasActiveDelivery, true);
    assert.equal(String(midDash.body.dashboard.activeOrder._id), ORDER_READY_RZP_ID);

    await request(app)
      .patch(`/api/delivery/orders/${ORDER_READY_RZP_ID}/pickup`)
      .set("Cookie", p1Cookie);
    const deliverRzp = await request(app)
      .patch(`/api/delivery/orders/${ORDER_READY_RZP_ID}/deliver`)
      .set("Cookie", p1Cookie)
      .send({});
    assert.equal(deliverRzp.status, 200);
    assert.equal(deliverRzp.body.order.orderStatus, "delivered");
    assert.equal(store.orders.get(ORDER_READY_RZP_ID).payment.status, "paid");

    // Earnings & dashboard distinguish today vs historical deliveries and ignore other partners
    const earningsRes = await request(app)
      .get("/api/delivery/earnings")
      .set("Cookie", p1Cookie);
    assert.equal(earningsRes.status, 200);
    assert.equal(earningsRes.body.earnings.totalDeliveries, 3); // 1 past-day (30) + 2 today (45 + 45)
    assert.equal(earningsRes.body.earnings.totalEarnings, 120);
    assert.equal(earningsRes.body.earnings.todayDeliveries, 2);
    assert.equal(earningsRes.body.earnings.todayEarnings, 90);

    const endDash = await request(app)
      .get("/api/delivery/dashboard")
      .set("Cookie", p1Cookie);
    assert.equal(endDash.status, 200);
    assert.equal(endDash.body.dashboard.hasActiveDelivery, false);
    assert.equal(endDash.body.dashboard.activeOrder, null);
    assert.equal(endDash.body.dashboard.todayEarnings, 90);

    const historyRes = await request(app)
      .get("/api/delivery/history")
      .set("Cookie", p1Cookie);
    assert.equal(historyRes.status, 200);
    assert.equal(historyRes.body.orders.length, 3);
    assert.ok(
      historyRes.body.orders.every((o) => String(o.deliveryPartner) === PARTNER_1_ID)
    );
  });

  it("validates query params, ObjectIds, profile fields, and preserves customer & owner workflows", async () => {
    setupDeliveryStore({ partner1Available: true });
    mock.method(Restaurant, "findOne", () =>
      makeChain({ _id: REST_ID, name: "Spice Garden", owner: OWNER_ID })
    );
    const app = createApp({ enableRateLimit: false });
    const p1Cookie = makeCookie(PARTNER_1_ID);
    const custCookie = makeCookie(CUSTOMER_ID);
    const ownerCookie = makeCookie(OWNER_ID);

    // Invalid pagination, ObjectId, and unacceptable order states
    assert.equal((await request(app).get("/api/delivery/orders/available?page=0").set("Cookie", p1Cookie)).status, 400);
    assert.equal((await request(app).get("/api/delivery/history?limit=100").set("Cookie", p1Cookie)).status, 400);
    assert.equal((await request(app).get("/api/delivery/orders/not-an-id").set("Cookie", p1Cookie)).status, 400);
    assert.equal((await request(app).post("/api/delivery/orders/507f1f77bcf86cd799439999/accept").set("Cookie", p1Cookie)).status, 404);
    assert.equal((await request(app).post(`/api/delivery/orders/${ORDER_PREPARING_ID}/accept`).set("Cookie", p1Cookie)).status, 400);

    // Delivery profile validation errors
    assert.equal((await request(app).patch("/api/delivery/profile").set("Cookie", p1Cookie).send({})).status, 400);
    assert.equal((await request(app).patch("/api/delivery/profile").set("Cookie", p1Cookie).send({ vehicleType: "helicopter" })).status, 400);
    assert.equal((await request(app).patch("/api/delivery/profile").set("Cookie", p1Cookie).send({ isAvailable: "yes" })).status, 400);
    assert.equal((await request(app).patch("/api/delivery/profile").set("Cookie", p1Cookie).send({ addresses: [] })).status, 403);

    // Partner claims & picks up order -> customer sees partner snapshot, cannot cancel once ready/picked_up, owner cannot mark delivered
    await request(app).post(`/api/delivery/orders/${ORDER_READY_COD_ID}/accept`).set("Cookie", p1Cookie);
    await request(app).patch(`/api/delivery/orders/${ORDER_READY_COD_ID}/pickup`).set("Cookie", p1Cookie);

    const custOrder = await request(app)
      .get(`/api/orders/${ORDER_READY_COD_ID}`)
      .set("Cookie", custCookie);
    assert.equal(custOrder.status, 200);
    assert.equal(custOrder.body.order.orderStatus, "picked_up");
    assert.equal(custOrder.body.order.deliveryPartnerSnapshot.fullName, "Rohan Rider");
    assert.ok(custOrder.body.order.deliveryTiming.pickedUpAt);

    const custCancelPickedUp = await request(app)
      .post(`/api/orders/${ORDER_READY_COD_ID}/cancel`)
      .set("Cookie", custCookie)
      .send({});
    assert.equal(custCancelPickedUp.status, 400);

    const ownerDeliveredBlock = await request(app)
      .patch(`/api/owner/orders/${ORDER_READY_COD_ID}/status`)
      .set("Cookie", ownerCookie)
      .send({ status: "delivered" });
    assert.equal(ownerDeliveredBlock.status, 403);

    // Customer & owner user profiles remain free of deliveryProfile
    const custUserRes = await request(app).get("/api/user/profile").set("Cookie", custCookie);
    assert.equal(custUserRes.status, 200);
    assert.equal("deliveryProfile" in custUserRes.body.user, false);
  });
});
