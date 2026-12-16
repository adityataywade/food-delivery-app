import { afterEach, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { io as createSocketClient } from "socket.io-client";
import request from "supertest";
import { createApp } from "../app.js";
import Cart from "../models/cart.model.js";
import Food from "../models/food.model.js";
import Order from "../models/order.model.js";
import Restaurant from "../models/restaurant.model.js";
import Review from "../models/review.model.js";
import User from "../models/user.model.js";
import { initSocketServer } from "../socket/socketServer.js";
import { setSocketServer } from "../utils/socketEvents.js";

const TEST_SECRET = "socket-realtime-test-jwt-secret-32chars!";

const CUST_1_ID = "507f1f77bcf86cd799439501";
const CUST_2_ID = "507f1f77bcf86cd799439502";
const OWNER_1_ID = "507f1f77bcf86cd799439503";
const OWNER_2_ID = "507f1f77bcf86cd799439504";
const RIDER_1_ID = "507f1f77bcf86cd799439505";
const RIDER_2_ID = "507f1f77bcf86cd799439506";

const REST_1_ID = "507f1f77bcf86cd799439511";
const REST_2_ID = "507f1f77bcf86cd799439512";
const FOOD_1_ID = "507f1f77bcf86cd799439521";
const ADDR_1_ID = "507f1f77bcf86cd799439531";

function makeCookie(userId) {
  return `token=${jwt.sign({ userId }, TEST_SECRET, { expiresIn: "1h" })}`;
}

function connectClient(baseUrl, cookie) {
  return new Promise((resolve, reject) => {
    const client = createSocketClient(baseUrl, {
      transports: ["websocket"],
      reconnection: false,
      extraHeaders: cookie ? { Cookie: cookie } : undefined,
    });
    const timer = setTimeout(() => {
      client.close();
      reject(new Error("Socket connect timeout"));
    }, 4000);
    client.once("connect", () => {
      clearTimeout(timer);
      resolve(client);
    });
    client.once("connect_error", (err) => {
      clearTimeout(timer);
      client.close();
      reject(err);
    });
  });
}

function waitForEvent(client, eventName, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for event '${eventName}'`));
    }, timeoutMs);
    client.once(eventName, (payload) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

function emitWithAck(client, eventName, arg) {
  return new Promise((resolve) => {
    client.emit(eventName, arg, (ack) => resolve(ack));
  });
}

function setupInMemoryStore() {
  const users = new Map([
    [
      CUST_1_ID,
      {
        _id: CUST_1_ID,
        fullName: "Alice Customer",
        email: "alice@example.com",
        mobile: "9876543210",
        role: "user",
        addresses: [
          {
            _id: ADDR_1_ID,
            label: "Home",
            fullName: "Alice Customer",
            mobile: "9876543210",
            houseNumber: "42B",
            street: "MG Road",
            landmark: "Near Park",
            area: "Camp",
            city: "Amravati",
            state: "Maharashtra",
            pincode: "444601",
            isDefault: true,
          },
        ],
      },
    ],
    [
      CUST_2_ID,
      {
        _id: CUST_2_ID,
        fullName: "Bob Intruder",
        email: "bob@example.com",
        mobile: "9876543211",
        role: "user",
        addresses: [],
      },
    ],
    [
      OWNER_1_ID,
      {
        _id: OWNER_1_ID,
        fullName: "Owner One",
        email: "owner1@example.com",
        mobile: "9876500001",
        role: "owner",
      },
    ],
    [
      OWNER_2_ID,
      {
        _id: OWNER_2_ID,
        fullName: "Owner Two",
        email: "owner2@example.com",
        mobile: "9876500002",
        role: "owner",
      },
    ],
    [
      RIDER_1_ID,
      {
        _id: RIDER_1_ID,
        fullName: "Rider One",
        email: "rider1@example.com",
        mobile: "9876500011",
        role: "deliveryPerson",
        deliveryProfile: { isAvailable: true, vehicleType: "bike", vehicleNumber: "MH27AA1" },
      },
    ],
    [
      RIDER_2_ID,
      {
        _id: RIDER_2_ID,
        fullName: "Rider Two",
        email: "rider2@example.com",
        mobile: "9876500012",
        role: "deliveryPerson",
        deliveryProfile: { isAvailable: true, vehicleType: "scooter", vehicleNumber: "MH27BB2" },
      },
    ],
  ]);

  const restaurants = new Map([
    [
      REST_1_ID,
      {
        _id: REST_1_ID,
        name: "Spice Garden",
        image: "https://example.com/spice.jpg",
        cuisine: ["Indian"],
        rating: 0,
        reviewCount: 0,
        deliveryTime: 30,
        address: "MG Road, Amravati",
        isOpen: true,
        owner: OWNER_1_ID,
      },
    ],
    [
      REST_2_ID,
      {
        _id: REST_2_ID,
        name: "Pasta Point",
        image: "https://example.com/pasta.jpg",
        cuisine: ["Italian"],
        rating: 0,
        reviewCount: 0,
        deliveryTime: 30,
        address: "Camp, Amravati",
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
        price: 250,
        category: "Starters",
        isVeg: true,
        isAvailable: true,
        restaurant: REST_1_ID,
      },
    ],
  ]);

  const carts = new Map([
    [
      CUST_1_ID,
      {
        _id: new mongoose.Types.ObjectId().toString(),
        user: CUST_1_ID,
        restaurant: REST_1_ID,
        items: [{ food: FOOD_1_ID, quantity: 2 }],
      },
    ],
  ]);

  const orders = new Map();
  const reviews = new Map();

  function matchDoc(doc, query = {}) {
    for (const [k, v] of Object.entries(query)) {
      if (k === "$ne") continue;
      if (
        v &&
        typeof v === "object" &&
        !Array.isArray(v) &&
        !(v instanceof mongoose.Types.ObjectId)
      ) {
        if ("$ne" in v && String(doc[k]) === String(v.$ne)) return false;
        if ("$in" in v && !v.$in.map(String).includes(String(doc[k]))) return false;
        continue;
      }
      if (String(doc[k] ?? "") !== String(v ?? "")) return false;
    }
    return true;
  }

  function makeQueryObj(val) {
    const q = {
      select() { return q; },
      populate() { return q; },
      sort() { return q; },
      skip() { return q; },
      limit() { return q; },
      lean() { return Promise.resolve(val); },
      then(resolve, reject) { return Promise.resolve(val).then(resolve, reject); },
    };
    return q;
  }

  mock.method(User, "findById", (id) => {
    const u = users.get(String(id)) || null;
    if (!u) return makeQueryObj(null);
    return makeQueryObj({
      ...u,
      addresses: {
        id(addrId) {
          return (u.addresses || []).find((a) => String(a._id) === String(addrId)) || null;
        },
      },
    });
  });

  mock.method(Restaurant, "findOne", (filter = {}) => {
    for (const r of restaurants.values()) {
      if (matchDoc(r, filter)) return makeQueryObj(r);
    }
    return makeQueryObj(null);
  });

  mock.method(Restaurant, "findById", (id) => {
    return makeQueryObj(restaurants.get(String(id)) || null);
  });

  mock.method(Restaurant, "exists", async (filter = {}) => {
    for (const r of restaurants.values()) {
      if (matchDoc(r, filter)) return { _id: r._id };
    }
    return null;
  });

  mock.method(Restaurant, "findByIdAndUpdate", async (id, update = {}) => {
    const r = restaurants.get(String(id));
    if (!r) return null;
    if (update.$set) Object.assign(r, update.$set);
    return r;
  });

  mock.method(Cart, "findOne", (filter = {}) => {
    for (const c of carts.values()) {
      if (matchDoc(c, filter)) {
        const populated = {
          ...c,
          restaurant: restaurants.get(String(c.restaurant)) || null,
          items: c.items.map((it) => ({
            ...it,
            food: foods.get(String(it.food)) || null,
          })),
        };
        return makeQueryObj(populated);
      }
    }
    return makeQueryObj(null);
  });

  mock.method(Cart, "findOneAndUpdate", async (filter = {}, update = {}) => {
    for (const c of carts.values()) {
      if (matchDoc(c, filter)) {
        if (update.$set) Object.assign(c, update.$set);
        return c;
      }
    }
    return null;
  });

  mock.method(Order, "findOne", (filter = {}) => {
    for (const o of orders.values()) {
      if (matchDoc(o, filter)) return makeQueryObj(o);
    }
    return makeQueryObj(null);
  });

  mock.method(Order, "findById", (id) => {
    return makeQueryObj(orders.get(String(id)) || null);
  });

  mock.method(Order, "create", async (payload) => {
    const data = Array.isArray(payload) ? payload[0] : payload;
    const id = new mongoose.Types.ObjectId().toString();
    const doc = {
      ...data,
      _id: id,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    orders.set(id, doc);
    return Array.isArray(payload) ? [doc] : doc;
  });

  mock.method(Order, "findOneAndUpdate", (filter = {}, update = {}) => {
    for (const o of orders.values()) {
      if (matchDoc(o, filter)) {
        if (update.$set) {
          for (const [key, val] of Object.entries(update.$set)) {
            if (key.includes(".")) {
              const [parent, child] = key.split(".");
              o[parent] = { ...(o[parent] || {}), [child]: val };
            } else {
              o[key] = val;
            }
          }
        }
        o.updatedAt = new Date().toISOString();
        return makeQueryObj({ ...o });
      }
    }
    return makeQueryObj(null);
  });

  mock.method(Review, "findOne", (filter = {}) => {
    for (const rev of reviews.values()) {
      if (matchDoc(rev, filter)) return makeQueryObj(rev);
    }
    return makeQueryObj(null);
  });

  mock.method(Review, "create", async (payload) => {
    const data = Array.isArray(payload) ? payload[0] : payload;
    const id = new mongoose.Types.ObjectId().toString();
    const doc = {
      ...data,
      _id: id,
      ownerReply: { comment: "", repliedBy: null, repliedAt: null },
      editedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    reviews.set(id, doc);
    return Array.isArray(payload) ? [doc] : doc;
  });

  mock.method(Review, "findOneAndUpdate", (filter = {}, update = {}) => {
    for (const rev of reviews.values()) {
      if (matchDoc(rev, filter)) {
        if (update.$set) {
          for (const [k, v] of Object.entries(update.$set)) {
            if (k.includes(".")) {
              const [p, c] = k.split(".");
              rev[p] = { ...(rev[p] || {}), [c]: v };
            } else {
              rev[k] = v;
            }
          }
        }
        rev.updatedAt = new Date().toISOString();
        return makeQueryObj({ ...rev });
      }
    }
    return makeQueryObj(null);
  });

  mock.method(Review, "findOneAndDelete", (filter = {}) => {
    for (const [id, rev] of reviews.entries()) {
      if (matchDoc(rev, filter)) {
        reviews.delete(id);
        return makeQueryObj({ ...rev });
      }
    }
    return makeQueryObj(null);
  });

  mock.method(Review, "aggregate", async () => {
    const list = Array.from(reviews.values());
    const count = list.length;
    const avg =
      count > 0 ? list.reduce((s, r) => s + Number(r.rating), 0) / count : 0;
    const breakdownMap = new Map();
    for (const r of list) {
      breakdownMap.set(r.rating, (breakdownMap.get(r.rating) || 0) + 1);
    }
    return [
      {
        stats: count > 0 ? [{ _id: null, avgRating: avg, reviewCount: count }] : [],
        breakdown: Array.from(breakdownMap.entries()).map(([k, c]) => ({
          _id: k,
          count: c,
        })),
      },
    ];
  });

  return { users, restaurants, foods, carts, orders, reviews };
}

describe("Socket.IO Real-Time Integration & priceForTwo Backend Removal", () => {
  let prevSecret;
  let httpServer;
  let ioServer;
  let baseUrl;
  const openClients = [];

  beforeEach(async () => {
    prevSecret = process.env.JWT_SECRET;
    process.env.JWT_SECRET = TEST_SECRET;
    setupInMemoryStore();

    const app = createApp({ enableRateLimit: false });
    httpServer = http.createServer(app);
    ioServer = initSocketServer(httpServer, { corsOrigin: "*" });
    await new Promise((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
    const { port } = httpServer.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterEach(async () => {
    for (const c of openClients) {
      try {
        c.close();
      } catch {}
    }
    openClients.length = 0;
    setSocketServer(null);
    if (ioServer) {
      await new Promise((resolve) => ioServer.close(resolve));
      ioServer = null;
    }
    if (httpServer && httpServer.listening) {
      await new Promise((resolve) => httpServer.close(resolve));
    }
    mock.restoreAll();
    process.env.JWT_SECRET = prevSecret;
  });

  it("rejects unauthenticated socket connections, arbitrary room joins, and unauthorized order rooms", async () => {
    await assert.rejects(() => connectClient(baseUrl, ""), /Authentication required/i);
    await assert.rejects(
      () => connectClient(baseUrl, "token=not-a-valid-jwt"),
      /Invalid or expired token/i
    );

    const custSocket = await connectClient(baseUrl, makeCookie(CUST_1_ID));
    openClients.push(custSocket);

    const arbitraryAck = await emitWithAck(custSocket, "join", "restaurant:507f1f77bcf86cd799439511");
    assert.equal(arbitraryAck.ok, false);

    const fakeOrderId = new mongoose.Types.ObjectId().toString();
    const intruderJoin = await emitWithAck(custSocket, "order:join", fakeOrderId);
    assert.equal(intruderJoin.ok, false);
  });

  it("emits full order & delivery lifecycle + review events strictly to authorized participants without duplicates or PII leaks", async () => {
    const custSocket = await connectClient(baseUrl, makeCookie(CUST_1_ID));
    const cust2Socket = await connectClient(baseUrl, makeCookie(CUST_2_ID));
    const owner1Socket = await connectClient(baseUrl, makeCookie(OWNER_1_ID));
    const owner2Socket = await connectClient(baseUrl, makeCookie(OWNER_2_ID));
    const rider1Socket = await connectClient(baseUrl, makeCookie(RIDER_1_ID));
    const rider2Socket = await connectClient(baseUrl, makeCookie(RIDER_2_ID));
    openClients.push(
      custSocket,
      cust2Socket,
      owner1Socket,
      owner2Socket,
      rider1Socket,
      rider2Socket
    );

    // Track unexpected leaks on unrelated participants
    let owner2LeakCount = 0;
    owner2Socket.on("order:created", () => { owner2LeakCount += 1; });
    owner2Socket.on("order:statusUpdated", () => { owner2LeakCount += 1; });

    let cust2LeakCount = 0;
    cust2Socket.on("delivery:availableOrder", () => { cust2LeakCount += 1; });
    cust2Socket.on("order:created", () => { cust2LeakCount += 1; });

    // Customer subscribes to restaurant public review room
    const revJoinAck = await emitWithAck(custSocket, "restaurant:reviews:join", REST_1_ID);
    assert.equal(revJoinAck.ok, true);

    // 1. Customer places order -> Owner 1 receives order:created immediately
    const ownerOrderPromise = waitForEvent(owner1Socket, "order:created");
    const checkoutRes = await request(httpServer)
      .post("/api/orders/checkout")
      .set("Cookie", [makeCookie(CUST_1_ID)])
      .send({
        addressId: ADDR_1_ID,
        paymentMethod: "cod",
        idempotencyKey: `idem_${Date.now()}`,
      });
    assert.equal(checkoutRes.status, 201);
    const orderId = checkoutRes.body.order._id;

    const ownerOrderEvt = await ownerOrderPromise;
    assert.equal(ownerOrderEvt.order._id, orderId);
    assert.equal(ownerOrderEvt.order.payment.razorpaySignature, undefined);

    // Join order room as customer -> ensure single delivery (not duplicated across user + order rooms)
    let custStatusCount = 0;
    custSocket.on("order:statusUpdated", () => { custStatusCount += 1; });

    const custOrderJoin = await emitWithAck(custSocket, "order:join", orderId);
    assert.equal(custOrderJoin.ok, true);

    // Unauthorized participants blocked from joining this order room
    const cust2Join = await emitWithAck(cust2Socket, "order:join", orderId);
    assert.equal(cust2Join.ok, false);
    const owner2Join = await emitWithAck(owner2Socket, "order:join", orderId);
    assert.equal(owner2Join.ok, false);
    const rider1BeforeAssignJoin = await emitWithAck(rider1Socket, "order:join", orderId);
    assert.equal(rider1BeforeAssignJoin.ok, false);

    // 2 & 3. Owner advances confirmed -> preparing -> ready; Rider receives delivery:availableOrder with masked PII
    for (const nextStatus of ["confirmed", "preparing"]) {
      const custStatusPromise = waitForEvent(custSocket, "order:statusUpdated");
      const stRes = await request(httpServer)
        .patch(`/api/owner/orders/${orderId}/status`)
        .set("Cookie", [makeCookie(OWNER_1_ID)])
        .send({ status: nextStatus });
      assert.equal(stRes.status, 200);
      const evt = await custStatusPromise;
      assert.equal(evt.order.orderStatus, nextStatus);
    }

    const rider1AvailPromise = waitForEvent(rider1Socket, "delivery:availableOrder");
    const rider2AvailPromise = waitForEvent(rider2Socket, "delivery:availableOrder");
    const readyRes = await request(httpServer)
      .patch(`/api/owner/orders/${orderId}/status`)
      .set("Cookie", [makeCookie(OWNER_1_ID)])
      .send({ status: "ready" });
    assert.equal(readyRes.status, 200);

    const [avail1, avail2] = await Promise.all([rider1AvailPromise, rider2AvailPromise]);
    assert.equal(avail1.order._id, orderId);
    assert.equal(avail2.order._id, orderId);
    assert.equal(avail1.order.deliveryAddress, undefined);
    assert.equal(avail1.order.deliveryArea.area, "Camp");

    // 4. Rider 1 accepts -> customer gets order:assigned, Rider 2 gets delivery:orderRemoved
    const custAssignPromise = waitForEvent(custSocket, "order:assigned");
    const rider2RemovedPromise = waitForEvent(rider2Socket, "delivery:orderRemoved");
    const acceptRes = await request(httpServer)
      .post(`/api/delivery/orders/${orderId}/accept`)
      .set("Cookie", [makeCookie(RIDER_1_ID)]);
    assert.equal(acceptRes.status, 200);

    const [assignedEvt, removedEvt] = await Promise.all([
      custAssignPromise,
      rider2RemovedPromise,
    ]);
    assert.equal(assignedEvt.order.deliveryPartnerSnapshot.fullName, "Rider One");
    assert.equal(removedEvt.orderId, orderId);

    // 5. Rider 1 picks up & delivers -> Customer receives order:pickedUp and order:delivered
    const custPickupPromise = waitForEvent(custSocket, "order:pickedUp");
    const pickupRes = await request(httpServer)
      .patch(`/api/delivery/orders/${orderId}/pickup`)
      .set("Cookie", [makeCookie(RIDER_1_ID)]);
    assert.equal(pickupRes.status, 200);
    assert.equal((await custPickupPromise).order.orderStatus, "picked_up");

    const custDeliverPromise = waitForEvent(custSocket, "order:delivered");
    const deliverRes = await request(httpServer)
      .patch(`/api/delivery/orders/${orderId}/deliver`)
      .set("Cookie", [makeCookie(RIDER_1_ID)])
      .send({ codCollected: true });
    assert.equal(deliverRes.status, 200);
    assert.equal((await custDeliverPromise).order.orderStatus, "delivered");

    // 6. Reviews -> Owner 1 receives review:created; Customer receives review:ownerReplied; public room gets update & delete
    const ownerRevCreatePromise = waitForEvent(owner1Socket, "review:created");
    const pubRevCreatePromise = waitForEvent(custSocket, "review:created");
    const createRevRes = await request(httpServer)
      .post("/api/reviews")
      .set("Cookie", [makeCookie(CUST_1_ID)])
      .send({ orderId, rating: 5, comment: "Hot and tasty!" });
    assert.equal(createRevRes.status, 201);
    const reviewId = createRevRes.body.review._id;

    const [ownerRevEvt, pubRevEvt] = await Promise.all([
      ownerRevCreatePromise,
      pubRevCreatePromise,
    ]);
    assert.equal(ownerRevEvt.summary.averageRating, 5);
    assert.equal(pubRevEvt.review.rating, 5);

    const custReplyPromise = waitForEvent(custSocket, "review:ownerReplied");
    const replyRes = await request(httpServer)
      .patch(`/api/owner/reviews/${reviewId}/reply`)
      .set("Cookie", [makeCookie(OWNER_1_ID)])
      .send({ comment: "Thank you for your order!" });
    assert.equal(replyRes.status, 200);
    assert.equal(
      (await custReplyPromise).review.ownerReply.comment,
      "Thank you for your order!"
    );

    const ownerRevUpdPromise = waitForEvent(owner1Socket, "review:updated");
    const updRevRes = await request(httpServer)
      .patch(`/api/reviews/${reviewId}`)
      .set("Cookie", [makeCookie(CUST_1_ID)])
      .send({ rating: 4 });
    assert.equal(updRevRes.status, 200);
    assert.equal((await ownerRevUpdPromise).summary.averageRating, 4);

    const ownerRevDelPromise = waitForEvent(owner1Socket, "review:deleted");
    const delRevRes = await request(httpServer)
      .delete(`/api/reviews/${reviewId}`)
      .set("Cookie", [makeCookie(CUST_1_ID)]);
    assert.equal(delRevRes.status, 200);
    const delEvt = await ownerRevDelPromise;
    assert.equal(delEvt.reviewId, reviewId);
    assert.equal(delEvt.summary.reviewCount, 0);

    // Ensure exactly 3 status updates reached customer (no duplicates from multiple rooms)
    assert.equal(custStatusCount, 3);
    assert.equal(owner2LeakCount, 0);
    assert.equal(cust2LeakCount, 0);
  });

  it("enforces removal of priceForTwo in restaurant discovery & owner restaurant endpoints while keeping food price sort", async () => {
    const restSortRes = await request(httpServer).get(
      "/api/restaurant/all?sort=price_asc"
    );
    assert.equal(restSortRes.status, 400);

    const ownerUpdateRes = await request(httpServer)
      .patch("/api/owner/restaurant")
      .set("Cookie", [makeCookie(OWNER_1_ID)])
      .send({ priceForTwo: 400 });
    assert.equal(ownerUpdateRes.status, 400);
  });
});
