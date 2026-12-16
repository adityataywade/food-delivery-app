import { afterEach, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import request from "supertest";
import { createApp } from "../app.js";
import Cart from "../models/cart.model.js";
import Order from "../models/order.model.js";
import User from "../models/user.model.js";
import { razorpayService } from "../utils/razorpayClient.js";

const TEST_SECRET = "module5-orders-test-jwt-secret-at-least-32-chars";
const RZP_KEY_ID = "rzp_test_module5_key";
const RZP_KEY_SECRET = "rzp_test_module5_secret_123456";
const RZP_WEBHOOK_SECRET = "rzp_test_webhook_secret_123456";

const USER_1_ID = "507f1f77bcf86cd799439001";
const USER_2_ID = "507f1f77bcf86cd799439002";
const ADDR_1_ID = "507f1f77bcf86cd799439031";
const ADDR_2_ID = "507f1f77bcf86cd799439032";
const REST_ID = "507f1f77bcf86cd799439011";
const FOOD_1_ID = "507f1f77bcf86cd799439021";
const FOOD_2_ID = "507f1f77bcf86cd799439022";

function makeCookie(userId = USER_1_ID) {
  return `token=${jwt.sign({ userId }, TEST_SECRET, { expiresIn: "1h" })}`;
}

function signRazorpayPayment(orderId, paymentId) {
  return crypto
    .createHmac("sha256", RZP_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
}

function signWebhookPayload(rawBody) {
  return crypto
    .createHmac("sha256", RZP_WEBHOOK_SECRET)
    .update(rawBody)
    .digest("hex");
}

function setupInMemoryOrderEnv({
  restaurantOpen = true,
  foodAvailable = true,
  foodPrice = 200,
  quantity = 2,
  emptyCart = false,
} = {}) {
  const users = new Map([
    [
      USER_1_ID,
      new User({
        _id: USER_1_ID,
        fullName: "Alice",
        email: "alice@example.com",
        mobile: "9876543210",
        role: "user",
        addresses: [
          {
            _id: ADDR_1_ID,
            label: "Home",
            fullName: "Alice",
            mobile: "9876543210",
            houseNumber: "101",
            street: "MG Road",
            landmark: "Near Park",
            area: "Camp",
            city: "Amravati",
            state: "Maharashtra",
            pincode: "444601",
            isDefault: true,
          },
        ],
      }),
    ],
    [
      USER_2_ID,
      new User({
        _id: USER_2_ID,
        fullName: "Bob",
        email: "bob@example.com",
        mobile: "9123456789",
        role: "user",
        addresses: [
          {
            _id: ADDR_2_ID,
            label: "Work",
            fullName: "Bob",
            mobile: "9123456789",
            houseNumber: "202",
            street: "Station Road",
            area: "Civil Lines",
            city: "Pune",
            state: "Maharashtra",
            pincode: "411001",
            isDefault: true,
          },
        ],
      }),
    ],
  ]);

  const restaurant = {
    _id: REST_ID,
    name: "Spice Garden",
    image: "spice.jpg",
    address: "Amravati",
    deliveryTime: 30,
    isOpen: restaurantOpen,
  };

  const foods = new Map([
    [
      FOOD_1_ID,
      {
        _id: FOOD_1_ID,
        name: "Paneer Butter Masala",
        image: "paneer.jpg",
        price: foodPrice,
        isVeg: true,
        isAvailable: foodAvailable,
        category: "Mains",
        restaurant: REST_ID,
      },
    ],
    [
      FOOD_2_ID,
      {
        _id: FOOD_2_ID,
        name: "Garlic Naan",
        image: "naan.jpg",
        price: 60,
        isVeg: true,
        isAvailable: true,
        category: "Breads",
        restaurant: REST_ID,
      },
    ],
  ]);

  const carts = new Map([
    [
      USER_1_ID,
      emptyCart
        ? { user: USER_1_ID, restaurant: null, items: [] }
        : {
            user: USER_1_ID,
            restaurant: REST_ID,
            items: [{ food: FOOD_1_ID, quantity }],
          },
    ],
  ]);

  const orders = new Map();
  let orderCounter = 1;

  function hydrateOrder(raw) {
    if (!raw) return null;
    const doc = new Order(raw);
    doc._id = raw._id;
    doc.createdAt = raw.createdAt;
    doc.updatedAt = raw.updatedAt;
    doc.save = async () => {
      const updated = {
        ...raw,
        ...doc.toObject({ transform: false }),
        _id: raw._id,
        updatedAt: new Date(),
      };
      orders.set(String(raw._id), updated);
      return doc;
    };
    return doc;
  }

  mock.method(User, "findById", (id) => {
    const u = users.get(String(id)) || null;
    return {
      select: async () => u,
      then: (resolve, reject) => Promise.resolve(u).then(resolve, reject),
    };
  });

  mock.method(Cart, "findOne", (query) => {
    const raw = carts.get(String(query.user)) || null;
    const chain = {
      populate() {
        return chain;
      },
      then(resolve, reject) {
        if (!raw) return Promise.resolve(null).then(resolve, reject);
        const populated = {
          user: raw.user,
          restaurant: raw.restaurant ? { ...restaurant } : null,
          items: (raw.items || []).map((entry) => ({
            food: foods.get(String(entry.food))
              ? { ...foods.get(String(entry.food)) }
              : null,
            quantity: entry.quantity,
          })),
        };
        return Promise.resolve(populated).then(resolve, reject);
      },
    };
    return chain;
  });

  mock.method(Cart, "findOneAndUpdate", async (query, update) => {
    const raw = carts.get(String(query.user));
    if (!raw) return null;
    if (query.restaurant && String(raw.restaurant) !== String(query.restaurant)) {
      return null;
    }
    if (update.$set) {
      if ("restaurant" in update.$set) raw.restaurant = update.$set.restaurant;
      if ("items" in update.$set) raw.items = update.$set.items;
    }
    return raw;
  });

  function matchOrderQuery(raw, query = {}) {
    if (query._id) {
      if (typeof query._id === "object" && query._id.$ne) {
        if (String(raw._id) === String(query._id.$ne)) return false;
      } else if (String(raw._id) !== String(query._id)) {
        return false;
      }
    }
    if (query.user && String(raw.user) !== String(query.user)) return false;
    if (query.idempotencyKey && raw.idempotencyKey !== query.idempotencyKey) {
      return false;
    }
    if (
      query["payment.razorpayOrderId"] &&
      raw.payment?.razorpayOrderId !== query["payment.razorpayOrderId"]
    ) {
      return false;
    }
    if (
      query["payment.razorpayPaymentId"] &&
      raw.payment?.razorpayPaymentId !== query["payment.razorpayPaymentId"]
    ) {
      return false;
    }
    if (
      query["payment.status"] &&
      typeof query["payment.status"] === "object" &&
      query["payment.status"].$ne
    ) {
      if (raw.payment?.status === query["payment.status"].$ne) return false;
    } else if (
      typeof query["payment.status"] === "string" &&
      raw.payment?.status !== query["payment.status"]
    ) {
      return false;
    }
    if (query.orderStatus) {
      if (typeof query.orderStatus === "object" && Array.isArray(query.orderStatus.$in)) {
        if (!query.orderStatus.$in.includes(raw.orderStatus)) return false;
      } else if (raw.orderStatus !== query.orderStatus) {
        return false;
      }
    }
    return true;
  }

  mock.method(Order, "findOne", (query) => {
    const found = [...orders.values()].find((o) => matchOrderQuery(o, query)) || null;
    return {
      async lean() {
        return found ? structuredClone(found) : null;
      },
      then(resolve, reject) {
        return Promise.resolve(hydrateOrder(found)).then(resolve, reject);
      },
    };
  });

  mock.method(Order, "find", (query) => {
    const matched = [...orders.values()]
      .filter((o) => matchOrderQuery(o, query))
      .map((o) => structuredClone(o));
    let skipVal = 0;
    let limitVal = matched.length || 10;
    const chain = {
      select() {
        return chain;
      },
      sort() {
        matched.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        return chain;
      },
      skip(n) {
        skipVal = n;
        return chain;
      },
      limit(n) {
        limitVal = n;
        return chain;
      },
      async lean() {
        return matched.slice(skipVal, skipVal + limitVal);
      },
    };
    return chain;
  });

  mock.method(Order, "countDocuments", async (query) => {
    return [...orders.values()].filter((o) => matchOrderQuery(o, query)).length;
  });

  mock.method(Order, "create", async (payload) => {
    const item = Array.isArray(payload) ? payload[0] : payload;
    // Enforce unique (user, idempotencyKey)
    const dup = [...orders.values()].find(
      (o) =>
        String(o.user) === String(item.user) &&
        o.idempotencyKey === item.idempotencyKey
    );
    if (dup) {
      const err = new Error("Duplicate idempotencyKey");
      err.code = 11000;
      throw err;
    }
    const id = `507f1f77bcf86cd7994391${String(orderCounter++).padStart(2, "0")}`;
    const now = new Date();
    const raw = {
      _id: id,
      ...structuredClone(item),
      processedWebhookEventIds: item.processedWebhookEventIds || [],
      createdAt: now,
      updatedAt: now,
    };
    orders.set(id, raw);
    const hydrated = hydrateOrder(raw);
    return Array.isArray(payload) ? [hydrated] : hydrated;
  });

  mock.method(Order, "findOneAndUpdate", async (query, update) => {
    const found = [...orders.values()].find((o) => matchOrderQuery(o, query));
    if (!found) return null;

    if (update.$set) {
      for (const [path, val] of Object.entries(update.$set)) {
        if (path.startsWith("payment.")) {
          const subKey = path.slice("payment.".length);
          found.payment = found.payment || {};
          found.payment[subKey] = val;
        } else {
          found[path] = val;
        }
      }
    }
    if (update.$addToSet?.processedWebhookEventIds) {
      found.processedWebhookEventIds = found.processedWebhookEventIds || [];
      const ev = update.$addToSet.processedWebhookEventIds;
      if (!found.processedWebhookEventIds.includes(ev)) {
        found.processedWebhookEventIds.push(ev);
      }
    }
    found.updatedAt = new Date();
    return hydrateOrder(found);
  });

  return { users, foods, carts, orders };
}

describe("Module 5: Orders, Checkout & Razorpay Test Integration", () => {
  let app;

  beforeEach(() => {
    process.env.JWT_SECRET = TEST_SECRET;
    process.env.NODE_ENV = "test";
    process.env.RAZORPAY_KEY_ID = RZP_KEY_ID;
    process.env.RAZORPAY_KEY_SECRET = RZP_KEY_SECRET;
    process.env.RAZORPAY_WEBHOOK_SECRET = RZP_WEBHOOK_SECRET;
    app = createApp({ enableRateLimit: false });
  });

  afterEach(() => {
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
    mock.restoreAll();
  });

  it("1 & 2. rejects unauthenticated checkout (401) and empty cart checkout (400)", async () => {
    const unauthRes = await request(app)
      .post("/api/orders/checkout")
      .send({ addressId: ADDR_1_ID, paymentMethod: "cod", idempotencyKey: "key-12345678" });
    assert.equal(unauthRes.status, 401);

    setupInMemoryOrderEnv({ emptyCart: true });
    const emptyRes = await request(app)
      .post("/api/orders/checkout")
      .set("Cookie", [makeCookie()])
      .send({ addressId: ADDR_1_ID, paymentMethod: "cod", idempotencyKey: "key-12345678" });
    assert.equal(emptyRes.status, 400);
    assert.match(emptyRes.body.message, /empty/i);
  });

  it("3 & 4. rejects invalid address ID and enforces address ownership", async () => {
    setupInMemoryOrderEnv();
    const cookie = makeCookie(USER_1_ID);

    const invalidAddr = await request(app)
      .post("/api/orders/checkout")
      .set("Cookie", [cookie])
      .send({ addressId: "bad-id", paymentMethod: "cod", idempotencyKey: "key-12345678" });
    assert.equal(invalidAddr.status, 400);

    // ADDR_2_ID belongs to USER_2_ID
    const foreignAddr = await request(app)
      .post("/api/orders/checkout")
      .set("Cookie", [cookie])
      .send({ addressId: ADDR_2_ID, paymentMethod: "cod", idempotencyKey: "key-12345678" });
    assert.equal(foreignAddr.status, 404);
  });

  it("5 & 6. rejects unavailable food and closed restaurant", async () => {
    setupInMemoryOrderEnv({ foodAvailable: false });
    const unavailRes = await request(app)
      .post("/api/orders/checkout")
      .set("Cookie", [makeCookie()])
      .send({ addressId: ADDR_1_ID, paymentMethod: "cod", idempotencyKey: "key-12345678" });
    assert.equal(unavailRes.status, 400);
    assert.match(unavailRes.body.message, /unavailable/i);

    mock.restoreAll();
    setupInMemoryOrderEnv({ restaurantOpen: false });
    const closedRes = await request(app)
      .post("/api/orders/checkout")
      .set("Cookie", [makeCookie()])
      .send({ addressId: ADDR_1_ID, paymentMethod: "cod", idempotencyKey: "key-12345678" });
    assert.equal(closedRes.status, 400);
    assert.match(closedRes.body.message, /closed/i);
  });

  it("7, 8, 9, 17 & 20. computes bill server-side, ignores client prices, snapshots order, creates COD order with pending payment, and clears cart", async () => {
    const { carts, foods } = setupInMemoryOrderEnv({ foodPrice: 200, quantity: 2 });
    const cookie = makeCookie(USER_1_ID);

    // Item total = 400 (< 499 threshold -> deliveryFee 30, platformFee 5, tax 5% of 400 = 20 -> grandTotal = 455)
    const res = await request(app)
      .post("/api/orders/checkout")
      .set("Cookie", [cookie])
      .send({
        addressId: ADDR_1_ID,
        paymentMethod: "cod",
        idempotencyKey: "cod-order-key-0001",
        bill: { grandTotal: 1, itemTotal: 1 },
        items: [{ unitPrice: 1 }],
      });

    assert.equal(res.status, 201);
    const order = res.body.order;
    assert.deepEqual(order.bill, {
      itemTotal: 400,
      deliveryFee: 30,
      platformFee: 5,
      tax: 20,
      discount: 0,
      grandTotal: 455,
    });
    assert.equal(order.payment.method, "cod");
    assert.equal(order.payment.status, "pending");
    assert.equal(order.orderStatus, "placed");
    assert.equal(order.items[0].name, "Paneer Butter Masala");
    assert.equal(order.items[0].unitPrice, 200);
    assert.equal(order.deliveryAddress.pincode, "444601");

    // Cart cleared on COD placement
    assert.equal(carts.get(USER_1_ID).items.length, 0);

    // Mutate live food price afterward -> order snapshot remains unchanged
    foods.get(FOOD_1_ID).price = 999;
    const fetched = await request(app)
      .get(`/api/orders/${order._id}`)
      .set("Cookie", [cookie]);
    assert.equal(fetched.status, 200);
    assert.equal(fetched.body.order.items[0].unitPrice, 200);
    assert.equal(fetched.body.order.bill.grandTotal, 455);
  });

  it("10. handles duplicate idempotencyKey without creating duplicate orders", async () => {
    const { orders } = setupInMemoryOrderEnv({ foodPrice: 300, quantity: 2 });
    const cookie = makeCookie(USER_1_ID);

    const first = await request(app)
      .post("/api/orders/checkout")
      .set("Cookie", [cookie])
      .send({
        addressId: ADDR_1_ID,
        paymentMethod: "cod",
        idempotencyKey: "dup-idem-key-1234",
      });
    assert.equal(first.status, 201);

    const second = await request(app)
      .post("/api/orders/checkout")
      .set("Cookie", [cookie])
      .send({
        addressId: ADDR_1_ID,
        paymentMethod: "cod",
        idempotencyKey: "dup-idem-key-1234",
      });
    assert.equal(second.status, 200);
    assert.equal(second.body.duplicate, true);
    assert.equal(second.body.order._id, first.body.order._id);
    assert.equal(orders.size, 1);
  });

  it("11, 12, 13, 14 & 20. handles Razorpay order creation, invalid signature, valid HMAC-SHA256 verification, replay protection, and cart clearing", async () => {
    const { carts } = setupInMemoryOrderEnv({ foodPrice: 250, quantity: 2 });
    const cookie = makeCookie(USER_1_ID);
    // itemTotal = 500 (>= 499 free delivery -> deliveryFee 0, platformFee 5, tax 25 -> grandTotal 530 -> 53000 paise)
    let createdAmountPaise = null;
    mock.method(razorpayService, "createOrder", async ({ amount }) => {
      createdAmountPaise = amount;
      return { id: "order_rzp_12345", amount, currency: "INR" };
    });

    const checkoutRes = await request(app)
      .post("/api/orders/checkout")
      .set("Cookie", [cookie])
      .send({
        addressId: ADDR_1_ID,
        paymentMethod: "razorpay",
        idempotencyKey: "rzp-checkout-key-01",
      });

    assert.equal(checkoutRes.status, 201);
    assert.equal(createdAmountPaise, 53000);
    assert.equal(checkoutRes.body.order.orderStatus, "pending_payment");
    assert.equal(checkoutRes.body.order.payment.status, "pending");
    assert.equal(checkoutRes.body.razorpay.orderId, "order_rzp_12345");
    assert.equal(checkoutRes.body.razorpay.keyId, RZP_KEY_ID);
    // Cart preserved while payment is pending
    assert.equal(carts.get(USER_1_ID).items.length, 1);

    const orderId = checkoutRes.body.order._id;

    // 12. Invalid payment signature -> 400, order marked failed, cart still preserved
    const badVerify = await request(app)
      .post(`/api/orders/${orderId}/verify-payment`)
      .set("Cookie", [cookie])
      .send({
        razorpay_order_id: "order_rzp_12345",
        razorpay_payment_id: "pay_rzp_bad_1",
        razorpay_signature: "0000deadbeef",
      });
    assert.equal(badVerify.status, 400);
    assert.equal(carts.get(USER_1_ID).items.length, 1);

    // 13. Valid HMAC-SHA256 payment signature -> 200, paid + placed + cart cleared
    const validPaymentId = "pay_rzp_valid_999";
    const validSignature = signRazorpayPayment("order_rzp_12345", validPaymentId);
    const goodVerify = await request(app)
      .post(`/api/orders/${orderId}/verify-payment`)
      .set("Cookie", [cookie])
      .send({
        razorpay_order_id: "order_rzp_12345",
        razorpay_payment_id: validPaymentId,
        razorpay_signature: validSignature,
      });

    assert.equal(goodVerify.status, 200);
    assert.equal(goodVerify.body.order.payment.status, "paid");
    assert.equal(goodVerify.body.order.orderStatus, "placed");
    assert.equal("razorpaySignature" in goodVerify.body.order.payment, false);
    assert.equal(carts.get(USER_1_ID).items.length, 0);

    // 14. Replay with same paymentId returns idempotently; different paymentId returns 409
    const replaySame = await request(app)
      .post(`/api/orders/${orderId}/verify-payment`)
      .set("Cookie", [cookie])
      .send({
        razorpay_order_id: "order_rzp_12345",
        razorpay_payment_id: validPaymentId,
        razorpay_signature: validSignature,
      });
    assert.equal(replaySame.status, 200);
    assert.equal(replaySame.body.alreadyVerified, true);

    const replayDifferent = await request(app)
      .post(`/api/orders/${orderId}/verify-payment`)
      .set("Cookie", [cookie])
      .send({
        razorpay_order_id: "order_rzp_12345",
        razorpay_payment_id: "pay_rzp_other",
        razorpay_signature: signRazorpayPayment("order_rzp_12345", "pay_rzp_other"),
      });
    assert.equal(replayDifferent.status, 409);
  });

  it("11b & 16. compensates on Razorpay gateway failure and records client payment failure without clearing cart", async () => {
    const { carts } = setupInMemoryOrderEnv({ foodPrice: 200, quantity: 1 });
    const cookie = makeCookie(USER_1_ID);

    // Gateway failure compensation
    mock.method(razorpayService, "createOrder", async () => {
      throw new Error("Razorpay timeout");
    });

    const failInit = await request(app)
      .post("/api/orders/checkout")
      .set("Cookie", [cookie])
      .send({
        addressId: ADDR_1_ID,
        paymentMethod: "razorpay",
        idempotencyKey: "rzp-fail-init-001",
      });
    assert.equal(failInit.status, 502);
    assert.equal(carts.get(USER_1_ID).items.length, 1);

    // Succeed init, then mark payment failed
    mock.restoreAll();
    setupInMemoryOrderEnv({ foodPrice: 200, quantity: 1 });
    mock.method(razorpayService, "createOrder", async ({ amount }) => ({
      id: "order_rzp_fail_2",
      amount,
      currency: "INR",
    }));

    const initOk = await request(app)
      .post("/api/orders/checkout")
      .set("Cookie", [cookie])
      .send({
        addressId: ADDR_1_ID,
        paymentMethod: "razorpay",
        idempotencyKey: "rzp-fail-pay-002",
      });
    const orderId = initOk.body.order._id;

    const failPay = await request(app)
      .post(`/api/orders/${orderId}/payment-failed`)
      .set("Cookie", [cookie])
      .send({ reason: "User dismissed payment modal" });
    assert.equal(failPay.status, 200);
    assert.equal(failPay.body.order.payment.status, "failed");
  });

  it("15. verifies webhook raw-body signature and handles duplicate webhook deliveries idempotently", async () => {
    const { carts } = setupInMemoryOrderEnv({ foodPrice: 250, quantity: 2 });
    mock.method(razorpayService, "createOrder", async ({ amount }) => ({
      id: "order_rzp_wh_1",
      amount,
      currency: "INR",
    }));

    const initRes = await request(app)
      .post("/api/orders/checkout")
      .set("Cookie", [makeCookie(USER_1_ID)])
      .send({
        addressId: ADDR_1_ID,
        paymentMethod: "razorpay",
        idempotencyKey: "rzp-wh-key-0001",
      });
    const orderId = initRes.body.order._id;

    const webhookBody = JSON.stringify({
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_wh_001",
            order_id: "order_rzp_wh_1",
            amount: 53000,
          },
        },
      },
    });

    // Reject forged signature
    const badWh = await request(app)
      .post("/api/orders/webhook/razorpay")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", "bad-sig")
      .send(webhookBody);
    assert.equal(badWh.status, 400);

    // Valid webhook marks order paid + clears cart
    const validSig = signWebhookPayload(webhookBody);
    const wh1 = await request(app)
      .post("/api/orders/webhook/razorpay")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", validSig)
      .set("x-razorpay-event-id", "evt_unique_1")
      .send(webhookBody);
    assert.equal(wh1.status, 200);
    assert.equal(carts.get(USER_1_ID).items.length, 0);

    const updatedOrder = await request(app)
      .get(`/api/orders/${orderId}`)
      .set("Cookie", [makeCookie(USER_1_ID)]);
    assert.equal(updatedOrder.body.order.payment.status, "paid");
    assert.equal(updatedOrder.body.order.orderStatus, "placed");

    // Duplicate delivery is acknowledged idempotently
    const wh2 = await request(app)
      .post("/api/orders/webhook/razorpay")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", validSig)
      .set("x-razorpay-event-id", "evt_unique_1")
      .send(webhookBody);
    assert.equal(wh2.status, 200);
    assert.equal(wh2.body.duplicate, true);
  });

  it("18 & 19. enforces order ownership and cancellation eligibility", async () => {
    const { orders } = setupInMemoryOrderEnv();
    const cookie1 = makeCookie(USER_1_ID);
    const cookie2 = makeCookie(USER_2_ID);

    const createRes = await request(app)
      .post("/api/orders/checkout")
      .set("Cookie", [cookie1])
      .send({
        addressId: ADDR_1_ID,
        paymentMethod: "cod",
        idempotencyKey: "own-cancel-key-01",
      });
    const orderId = createRes.body.order._id;

    // User 2 cannot view or cancel User 1's order
    const u2Get = await request(app)
      .get(`/api/orders/${orderId}`)
      .set("Cookie", [cookie2]);
    assert.equal(u2Get.status, 404);

    const u2Cancel = await request(app)
      .post(`/api/orders/${orderId}/cancel`)
      .set("Cookie", [cookie2]);
    assert.equal(u2Cancel.status, 404);

    // User 1 can cancel while status is 'placed'
    const cancelOk = await request(app)
      .post(`/api/orders/${orderId}/cancel`)
      .set("Cookie", [cookie1])
      .send({ reason: "Ordered by mistake" });
    assert.equal(cancelOk.status, 200);
    assert.equal(cancelOk.body.order.orderStatus, "cancelled");

    // Cannot cancel an already cancelled or preparing order
    const cancelAgain = await request(app)
      .post(`/api/orders/${orderId}/cancel`)
      .set("Cookie", [cookie1]);
    assert.equal(cancelAgain.status, 400);

    orders.get(orderId).orderStatus = "preparing";
    const cancelPreparing = await request(app)
      .post(`/api/orders/${orderId}/cancel`)
      .set("Cookie", [cookie1]);
    assert.equal(cancelPreparing.status, 400);
  });
});
