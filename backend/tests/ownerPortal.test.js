import { afterEach, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import request from "supertest";
import { createApp } from "../app.js";
import Food from "../models/food.model.js";
import Order from "../models/order.model.js";
import Restaurant from "../models/restaurant.model.js";
import User from "../models/user.model.js";

const TEST_SECRET = "module6-owner-portal-jwt-secret-at-least-32-chars";
const CUSTOMER_ID = "507f1f77bcf86cd799439001";
const OWNER_1_ID = "507f1f77bcf86cd799439002";
const OWNER_2_ID = "507f1f77bcf86cd799439003";
const OWNER_NEW_ID = "507f1f77bcf86cd799439004";
const REST_1_ID = "507f1f77bcf86cd799439011";
const REST_2_ID = "507f1f77bcf86cd799439012";
const FOOD_1_ID = "507f1f77bcf86cd799439021";
const FOOD_2_ID = "507f1f77bcf86cd799439022";
const ORDER_1_ID = "507f1f77bcf86cd799439031";
const ORDER_2_ID = "507f1f77bcf86cd799439032";
const ORDER_PENDING_PAY_ID = "507f1f77bcf86cd799439033";

function makeCookie(userId) {
  return `token=${jwt.sign({ userId }, TEST_SECRET, { expiresIn: "1h" })}`;
}

function setupOwnerStore() {
  const users = new Map([
    [CUSTOMER_ID, { _id: CUSTOMER_ID, role: "user", email: "cust@example.com", fullName: "Cust" }],
    [OWNER_1_ID, { _id: OWNER_1_ID, role: "owner", email: "o1@example.com", fullName: "Owner 1" }],
    [OWNER_2_ID, { _id: OWNER_2_ID, role: "owner", email: "o2@example.com", fullName: "Owner 2" }],
    [OWNER_NEW_ID, { _id: OWNER_NEW_ID, role: "owner", email: "onew@example.com", fullName: "New Owner" }],
  ]);

  const restaurants = new Map([
    [
      REST_1_ID,
      {
        _id: REST_1_ID,
        name: "Spice Garden",
        image: "https://example.com/spice.jpg",
        description: "Authentic Indian food",
        cuisine: ["Indian", "North Indian"],
        rating: 4.5,
        deliveryTime: 30,
        priceForTwo: 400,
        address: "Amravati, Maharashtra",
        isOpen: true,
        owner: OWNER_1_ID,
      },
    ],
    [
      REST_2_ID,
      {
        _id: REST_2_ID,
        name: "Pizza Corner",
        image: "https://example.com/pizza.jpg",
        description: "Wood fired pizza",
        cuisine: ["Italian", "Pizza"],
        rating: 4.3,
        deliveryTime: 35,
        priceForTwo: 500,
        address: "Pune, Maharashtra",
        isOpen: true,
        owner: OWNER_2_ID,
      },
    ],
  ]);

  const foods = new Map([
    [
      FOOD_1_ID,
      {
        _id: FOOD_1_ID,
        name: "Paneer Tikka",
        image: "https://example.com/paneer.jpg",
        description: "Chargrilled paneer",
        price: 280,
        category: "Starters",
        isVeg: true,
        isAvailable: true,
        restaurant: REST_1_ID,
      },
    ],
    [
      FOOD_2_ID,
      {
        _id: FOOD_2_ID,
        name: "Margherita Pizza",
        image: "https://example.com/pizza.jpg",
        description: "Classic mozzarella",
        price: 250,
        category: "Pizza",
        isVeg: true,
        isAvailable: true,
        restaurant: REST_2_ID,
      },
    ],
  ]);

  const orders = new Map([
    [
      ORDER_1_ID,
      {
        _id: ORDER_1_ID,
        orderNumber: "ORD-20261209-001",
        user: CUSTOMER_ID,
        restaurant: REST_1_ID,
        restaurantSnapshot: { name: "Spice Garden" },
        items: [{ food: FOOD_1_ID, name: "Paneer Tikka", quantity: 2, unitPrice: 280, lineTotal: 560 }],
        deliveryAddress: {
          label: "Home",
          fullName: "Cust",
          mobile: "9876543210",
          houseNumber: "101",
          street: "MG Road",
          area: "Camp",
          city: "Amravati",
          state: "MH",
          pincode: "444601",
        },
        bill: { itemTotal: 560, deliveryFee: 0, platformFee: 5, tax: 28, discount: 0, grandTotal: 593 },
        payment: {
          method: "razorpay",
          status: "paid",
          razorpayOrderId: "order_secret_rzp_id",
          razorpayPaymentId: "pay_secret_rzp_id",
          razorpaySignature: "secret_sig",
        },
        orderStatus: "placed",
        createdAt: new Date(),
      },
    ],
    [
      ORDER_2_ID,
      {
        _id: ORDER_2_ID,
        orderNumber: "ORD-20261209-002",
        user: CUSTOMER_ID,
        restaurant: REST_2_ID,
        restaurantSnapshot: { name: "Pizza Corner" },
        items: [{ food: FOOD_2_ID, name: "Margherita Pizza", quantity: 1, unitPrice: 250, lineTotal: 250 }],
        deliveryAddress: {
          label: "Home",
          fullName: "Cust",
          mobile: "9876543210",
          houseNumber: "101",
          street: "MG Road",
          area: "Camp",
          city: "Pune",
          state: "MH",
          pincode: "411001",
        },
        bill: { itemTotal: 250, deliveryFee: 30, platformFee: 5, tax: 12.5, discount: 0, grandTotal: 297.5 },
        payment: { method: "cod", status: "pending" },
        orderStatus: "placed",
        createdAt: new Date(),
      },
    ],
    [
      ORDER_PENDING_PAY_ID,
      {
        _id: ORDER_PENDING_PAY_ID,
        orderNumber: "ORD-20261209-003",
        user: CUSTOMER_ID,
        restaurant: REST_1_ID,
        restaurantSnapshot: { name: "Spice Garden" },
        items: [{ food: FOOD_1_ID, name: "Paneer Tikka", quantity: 1, unitPrice: 280, lineTotal: 280 }],
        deliveryAddress: {
          label: "Home",
          fullName: "Cust",
          mobile: "9876543210",
          houseNumber: "101",
          street: "MG Road",
          area: "Camp",
          city: "Amravati",
          state: "MH",
          pincode: "444601",
        },
        bill: { itemTotal: 280, deliveryFee: 30, platformFee: 5, tax: 14, discount: 0, grandTotal: 329 },
        payment: { method: "razorpay", status: "pending" },
        orderStatus: "pending_payment",
        createdAt: new Date(),
      },
    ],
  ]);

  let foodSeq = 30;
  let restSeq = 20;

  mock.method(User, "findById", (id) => ({
    select: async () => users.get(String(id)) || null,
  }));

  mock.method(Restaurant, "findOne", (query) => {
    const found =
      [...restaurants.values()].find((r) => String(r.owner) === String(query.owner)) || null;
    const chain = {
      select() {
        return chain;
      },
      async lean() {
        return found ? structuredClone(found) : null;
      },
      then(resolve, reject) {
        return Promise.resolve(found ? structuredClone(found) : null).then(resolve, reject);
      },
    };
    return chain;
  });

  mock.method(Restaurant, "create", async (payload) => {
    const id = `507f1f77bcf86cd7994390${restSeq++}`;
    const doc = { _id: id, rating: 0, isOpen: true, ...structuredClone(payload) };
    restaurants.set(id, doc);
    return doc;
  });

  mock.method(Restaurant, "findOneAndUpdate", async (query, update) => {
    const found = [...restaurants.values()].find(
      (r) => String(r._id) === String(query._id) && String(r.owner) === String(query.owner)
    );
    if (!found) return null;
    Object.assign(found, update.$set);
    return structuredClone(found);
  });

  function matchFood(food, filter = {}) {
    if (filter.restaurant && String(food.restaurant) !== String(filter.restaurant)) return false;
    if (filter.name?.$regex && !filter.name.$regex.test(food.name)) return false;
    if (filter.category?.$regex && !filter.category.$regex.test(food.category)) return false;
    if (filter.isVeg !== undefined && food.isVeg !== filter.isVeg) return false;
    if (filter.isAvailable !== undefined && food.isAvailable !== filter.isAvailable) return false;
    return true;
  }

  mock.method(Food, "find", (filter) => {
    const matched = [...foods.values()].filter((f) => matchFood(f, filter)).map((f) => structuredClone(f));
    let skipVal = 0;
    let limitVal = matched.length || 20;
    const chain = {
      select() { return chain; },
      sort() { return chain; },
      skip(n) { skipVal = n; return chain; },
      limit(n) { limitVal = n; return chain; },
      async lean() { return matched.slice(skipVal, skipVal + limitVal); },
    };
    return chain;
  });

  mock.method(Food, "countDocuments", async (filter) => {
    return [...foods.values()].filter((f) => matchFood(f, filter)).length;
  });

  mock.method(Food, "distinct", async (field, filter) => {
    const vals = [...foods.values()].filter((f) => matchFood(f, filter)).map((f) => f[field]);
    return [...new Set(vals)];
  });

  mock.method(Food, "create", async (payload) => {
    const dup = [...foods.values()].find(
      (f) => String(f.restaurant) === String(payload.restaurant) && f.name === payload.name
    );
    if (dup) {
      const err = new Error("Duplicate food name");
      err.code = 11000;
      throw err;
    }
    const id = `507f1f77bcf86cd7994390${foodSeq++}`;
    const doc = { _id: id, ...structuredClone(payload) };
    foods.set(id, doc);
    return doc;
  });

  mock.method(Food, "findOneAndUpdate", async (query, update) => {
    const found = [...foods.values()].find(
      (f) => String(f._id) === String(query._id) && String(f.restaurant) === String(query.restaurant)
    );
    if (!found) return null;
    Object.assign(found, update.$set);
    return structuredClone(found);
  });

  mock.method(Food, "findOneAndDelete", async (query) => {
    const found = [...foods.values()].find(
      (f) => String(f._id) === String(query._id) && String(f.restaurant) === String(query.restaurant)
    );
    if (!found) return null;
    foods.delete(String(found._id));
    return structuredClone(found);
  });

  function matchOrder(order, filter = {}) {
    if (filter._id && String(order._id) !== String(filter._id)) return false;
    if (filter.restaurant && String(order.restaurant) !== String(filter.restaurant)) return false;
    if (filter.orderStatus) {
      if (typeof filter.orderStatus === "object" && filter.orderStatus.$ne) {
        if (order.orderStatus === filter.orderStatus.$ne) return false;
      } else if (order.orderStatus !== filter.orderStatus) {
        return false;
      }
    }
    return true;
  }

  function sanitizeOwnerProjection(order) {
    const copy = structuredClone(order);
    delete copy.processedWebhookEventIds;
    if (copy.payment) {
      delete copy.payment.razorpaySignature;
      delete copy.payment.razorpayOrderId;
      delete copy.payment.razorpayPaymentId;
    }
    return copy;
  }

  mock.method(Order, "find", (filter) => {
    const matched = [...orders.values()]
      .filter((o) => matchOrder(o, filter))
      .map(sanitizeOwnerProjection);
    let skipVal = 0;
    let limitVal = matched.length || 12;
    const chain = {
      select() { return chain; },
      sort() { return chain; },
      skip(n) { skipVal = n; return chain; },
      limit(n) { limitVal = n; return chain; },
      async lean() { return matched.slice(skipVal, skipVal + limitVal); },
    };
    return chain;
  });

  mock.method(Order, "countDocuments", async (filter) => {
    return [...orders.values()].filter((o) => matchOrder(o, filter)).length;
  });

  mock.method(Order, "findOne", (filter) => {
    const found = [...orders.values()].find((o) => matchOrder(o, filter)) || null;
    const chain = {
      select() { return chain; },
      async lean() { return found ? sanitizeOwnerProjection(found) : null; },
    };
    return chain;
  });

  mock.method(Order, "findOneAndUpdate", (query, update) => {
    const found = [...orders.values()].find((o) => matchOrder(o, query));
    let updatedCopy = null;
    if (found) {
      for (const [k, v] of Object.entries(update.$set || {})) {
        if (k.startsWith("payment.")) {
          found.payment = found.payment || {};
          found.payment[k.slice("payment.".length)] = v;
        } else {
          found[k] = v;
        }
      }
      updatedCopy = sanitizeOwnerProjection(found);
    }
    const chain = {
      select() { return chain; },
      async lean() { return updatedCopy; },
    };
    return chain;
  });

  return { users, restaurants, foods, orders };
}

describe("Module 6: Restaurant Owner Portal (/api/owner)", () => {
  let app;

  beforeEach(() => {
    process.env.JWT_SECRET = TEST_SECRET;
    process.env.NODE_ENV = "test";
    app = createApp({ enableRateLimit: false });
  });

  afterEach(() => {
    mock.restoreAll();
  });

  it("denies unauthenticated (401) and customer role (403) access to all owner routes", async () => {
    setupOwnerStore();
    const customerCookie = makeCookie(CUSTOMER_ID);

    const endpoints = [
      request(app).get("/api/owner/restaurant"),
      request(app).patch("/api/owner/restaurant").send({ name: "Hack" }),
      request(app).get("/api/owner/foods"),
      request(app).post("/api/owner/foods").send({ name: "X" }),
      request(app).get("/api/owner/orders"),
      request(app).get("/api/owner/analytics"),
    ];

    for (const reqPromise of endpoints) {
      const unauth = await reqPromise;
      assert.equal(unauth.status, 401);
    }

    for (const reqPromise of [
      request(app).get("/api/owner/restaurant").set("Cookie", [customerCookie]),
      request(app).get("/api/owner/foods").set("Cookie", [customerCookie]),
      request(app).get("/api/owner/orders").set("Cookie", [customerCookie]),
      request(app).get("/api/owner/analytics").set("Cookie", [customerCookie]),
    ]) {
      const forbidden = await reqPromise;
      assert.equal(forbidden.status, 403);
    }
  });

  it("manages only the authenticated owner's restaurant and blocks protected fields", async () => {
    setupOwnerStore();
    const o1Cookie = makeCookie(OWNER_1_ID);
    const newOwnerCookie = makeCookie(OWNER_NEW_ID);

    const getRes = await request(app)
      .get("/api/owner/restaurant")
      .set("Cookie", [o1Cookie]);
    assert.equal(getRes.status, 200);
    assert.equal(getRes.body.restaurant.name, "Spice Garden");

    // Owner 1 cannot create a second restaurant
    const dupRes = await request(app)
      .post("/api/owner/restaurant")
      .set("Cookie", [o1Cookie])
      .send({
        name: "Another",
        image: "https://example.com/a.jpg",
        cuisine: ["Indian"],
        address: "Amravati Center",
        deliveryTime: 25,
        priceForTwo: 300,
      });
    assert.equal(dupRes.status, 409);

    // Owner 1 cannot overwrite protected owner/rating fields
    const protectedRes = await request(app)
      .patch("/api/owner/restaurant")
      .set("Cookie", [o1Cookie])
      .send({ owner: OWNER_2_ID });
    assert.equal(protectedRes.status, 403);

    // Valid update and status toggle
    const updRes = await request(app)
      .patch("/api/owner/restaurant")
      .set("Cookie", [o1Cookie])
      .send({ name: "Spice Garden Deluxe", deliveryTime: 25, cuisine: ["Indian", "Mughlai"] });
    assert.equal(updRes.status, 200);
    assert.equal(updRes.body.restaurant.name, "Spice Garden Deluxe");

    const toggleRes = await request(app)
      .patch("/api/owner/restaurant/status")
      .set("Cookie", [o1Cookie])
      .send({ isOpen: false });
    assert.equal(toggleRes.status, 200);
    assert.equal(toggleRes.body.restaurant.isOpen, false);

    // New owner without a restaurant gets 404 on GET, can create one via POST
    const missingRes = await request(app)
      .get("/api/owner/restaurant")
      .set("Cookie", [newOwnerCookie]);
    assert.equal(missingRes.status, 404);

    const createRes = await request(app)
      .post("/api/owner/restaurant")
      .set("Cookie", [newOwnerCookie])
      .send({
        name: "Biryani Hub",
        image: "https://example.com/b.jpg",
        cuisine: ["Biryani"],
        address: "Nagpur Road",
        deliveryTime: 30,
        priceForTwo: 450,
      });
    assert.equal(createRes.status, 201);
    assert.equal(createRes.body.restaurant.owner, OWNER_NEW_ID);
  });

  it("enforces owner food CRUD, validation, and cross-restaurant food isolation", async () => {
    setupOwnerStore();
    const o1Cookie = makeCookie(OWNER_1_ID);

    // List includes only Owner 1's foods
    const listRes = await request(app)
      .get("/api/owner/foods")
      .set("Cookie", [o1Cookie]);
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.foods.length, 1);
    assert.equal(listRes.body.foods[0].name, "Paneer Tikka");

    // Cannot modify or delete Owner 2's food (FOOD_2_ID)
    const crossPatch = await request(app)
      .patch(`/api/owner/foods/${FOOD_2_ID}`)
      .set("Cookie", [o1Cookie])
      .send({ price: 1 });
    assert.equal(crossPatch.status, 404);

    const crossDelete = await request(app)
      .delete(`/api/owner/foods/${FOOD_2_ID}`)
      .set("Cookie", [o1Cookie]);
    assert.equal(crossDelete.status, 404);

    // Rejects invalid price and javascript: XSS image URL
    const badPrice = await request(app)
      .post("/api/owner/foods")
      .set("Cookie", [o1Cookie])
      .send({
        name: "Dal Fry",
        price: 0,
        category: "Mains",
        image: "https://example.com/dal.jpg",
      });
    assert.equal(badPrice.status, 400);

    const badImg = await request(app)
      .post("/api/owner/foods")
      .set("Cookie", [o1Cookie])
      .send({
        name: "Dal Fry",
        price: 180,
        category: "Mains",
        image: "javascript:alert(1)",
      });
    assert.equal(badImg.status, 400);

    // Valid Food CRUD: create -> update -> toggle availability -> delete
    const createRes = await request(app)
      .post("/api/owner/foods")
      .set("Cookie", [o1Cookie])
      .send({
        name: "Dal Fry",
        description: "Tempered yellow lentils",
        price: 180,
        category: "Mains",
        image: "https://example.com/dal.jpg",
        isVeg: true,
      });
    assert.equal(createRes.status, 201);
    const createdId = createRes.body.food._id;

    const editRes = await request(app)
      .patch(`/api/owner/foods/${createdId}`)
      .set("Cookie", [o1Cookie])
      .send({ price: 195 });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.body.food.price, 195);

    const availRes = await request(app)
      .patch(`/api/owner/foods/${createdId}/availability`)
      .set("Cookie", [o1Cookie])
      .send({ isAvailable: false });
    assert.equal(availRes.status, 200);
    assert.equal(availRes.body.food.isAvailable, false);

    const delRes = await request(app)
      .delete(`/api/owner/foods/${createdId}`)
      .set("Cookie", [o1Cookie]);
    assert.equal(delRes.status, 200);
  });

  it("enforces owner order isolation, valid transitions, blocks delivered/payment edits, and handles concurrency", async () => {
    const { orders } = setupOwnerStore();
    const o1Cookie = makeCookie(OWNER_1_ID);

    // Owner 1 order list excludes ORDER_2_ID (REST_2) and ORDER_PENDING_PAY_ID (pending_payment), and strips Razorpay IDs/signatures
    const listRes = await request(app)
      .get("/api/owner/orders")
      .set("Cookie", [o1Cookie]);
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.orders.length, 1);
    assert.equal(listRes.body.orders[0]._id, ORDER_1_ID);
    assert.equal("razorpayOrderId" in listRes.body.orders[0].payment, false);
    assert.equal("razorpayPaymentId" in listRes.body.orders[0].payment, false);
    assert.equal("razorpaySignature" in listRes.body.orders[0].payment, false);

    // Cross-restaurant order access rejected
    const crossGet = await request(app)
      .get(`/api/owner/orders/${ORDER_2_ID}`)
      .set("Cookie", [o1Cookie]);
    assert.equal(crossGet.status, 404);

    const crossPatch = await request(app)
      .patch(`/api/owner/orders/${ORDER_2_ID}/status`)
      .set("Cookie", [o1Cookie])
      .send({ status: "confirmed" });
    assert.equal(crossPatch.status, 404);

    // Cannot process pending_payment order
    const pendingPayRes = await request(app)
      .patch(`/api/owner/orders/${ORDER_PENDING_PAY_ID}/status`)
      .set("Cookie", [o1Cookie])
      .send({ status: "confirmed" });
    assert.equal(pendingPayRes.status, 400);

    // Cannot mark order delivered or picked_up, or modify payment
    const deliveredRes = await request(app)
      .patch(`/api/owner/orders/${ORDER_1_ID}/status`)
      .set("Cookie", [o1Cookie])
      .send({ status: "delivered" });
    assert.equal(deliveredRes.status, 403);

    const payTamperRes = await request(app)
      .patch(`/api/owner/orders/${ORDER_1_ID}/status`)
      .set("Cookie", [o1Cookie])
      .send({ status: "confirmed", payment: { status: "paid" } });
    assert.equal(payTamperRes.status, 403);

    // Invalid jump: placed -> ready (skipping confirmed/preparing)
    const jumpRes = await request(app)
      .patch(`/api/owner/orders/${ORDER_1_ID}/status`)
      .set("Cookie", [o1Cookie])
      .send({ status: "ready" });
    assert.equal(jumpRes.status, 400);

    // Valid chain: placed -> confirmed -> preparing -> ready
    for (const nextStatus of ["confirmed", "preparing", "ready"]) {
      const ok = await request(app)
        .patch(`/api/owner/orders/${ORDER_1_ID}/status`)
        .set("Cookie", [o1Cookie])
        .send({ status: nextStatus });
      assert.equal(ok.status, 200);
      assert.equal(ok.body.order.orderStatus, nextStatus);
    }

    // Reject requires a reason
    orders.get(ORDER_1_ID).orderStatus = "placed";
    const noReason = await request(app)
      .patch(`/api/owner/orders/${ORDER_1_ID}/status`)
      .set("Cookie", [o1Cookie])
      .send({ status: "cancelled" });
    assert.equal(noReason.status, 400);

    // Concurrent status conflict simulation -> 409
    mock.method(Order, "findOneAndUpdate", () => ({
      select: () => ({ lean: async () => null }),
    }));
    const conflictRes = await request(app)
      .patch(`/api/owner/orders/${ORDER_1_ID}/status`)
      .set("Cookie", [o1Cookie])
      .send({ status: "confirmed" });
    assert.equal(conflictRes.status, 409);
  });

  it("computes restaurant-scoped analytics distinguishing paid vs pending COD revenue", async () => {
    setupOwnerStore();
    const o1Cookie = makeCookie(OWNER_1_ID);

    let capturedPipeline = null;
    mock.method(Order, "aggregate", async (pipeline) => {
      capturedPipeline = pipeline;
      return [
        {
          summary: [
            {
              totalOrders: 4,
              todayOrders: 2,
              activeOrders: 2,
              completedOrders: 1,
              cancelledOrders: 1,
              completedRevenue: 593,
              pendingCodRevenue: 400,
              eligibleOrdersCount: 3,
            },
          ],
          popularItems: [
            {
              _id: FOOD_1_ID,
              name: "Paneer Tikka",
              totalQuantity: 5,
              totalRevenue: 1400,
              orderCount: 3,
            },
          ],
        },
      ];
    });

    const res = await request(app)
      .get("/api/owner/analytics")
      .set("Cookie", [o1Cookie]);

    assert.equal(res.status, 200);
    assert.equal(String(capturedPipeline[0].$match.restaurant), REST_1_ID);
    assert.deepEqual(capturedPipeline[0].$match.orderStatus, { $ne: "pending_payment" });
    assert.deepEqual(res.body.analytics, {
      totalOrders: 4,
      todayOrders: 2,
      activeOrders: 2,
      completedOrders: 1,
      cancelledOrders: 1,
      completedRevenue: 593,
      pendingCodRevenue: 400,
      totalSales: 993,
      averageOrderValue: 331,
      popularItems: [
        {
          foodId: FOOD_1_ID,
          name: "Paneer Tikka",
          totalQuantity: 5,
          totalRevenue: 1400,
          orderCount: 3,
        },
      ],
    });
  });
});
