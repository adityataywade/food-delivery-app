import { afterEach, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import request from "supertest";
import { createApp } from "../app.js";
import Order from "../models/order.model.js";
import Restaurant from "../models/restaurant.model.js";
import Review from "../models/review.model.js";
import User from "../models/user.model.js";

const TEST_SECRET = "module8-reviews-test-jwt-secret-32-chars!!";
const CUST_1_ID = "507f1f77bcf86cd799439201";
const CUST_2_ID = "507f1f77bcf86cd799439202";
const OWNER_1_ID = "507f1f77bcf86cd799439203";
const OWNER_2_ID = "507f1f77bcf86cd799439204";
const RIDER_1_ID = "507f1f77bcf86cd799439205";

const REST_1_ID = "507f1f77bcf86cd799439211";
const REST_2_ID = "507f1f77bcf86cd799439212";

const ORD_DELIVERED_1_ID = "507f1f77bcf86cd799439221";
const ORD_DELIVERED_2_ID = "507f1f77bcf86cd799439222";
const ORD_CUST2_DELIVERED_ID = "507f1f77bcf86cd799439223";
const ORD_PLACED_ID = "507f1f77bcf86cd799439224";
const ORD_CONFIRMED_ID = "507f1f77bcf86cd799439225";
const ORD_PREPARING_ID = "507f1f77bcf86cd799439226";
const ORD_READY_ID = "507f1f77bcf86cd799439227";
const ORD_PICKED_UP_ID = "507f1f77bcf86cd799439228";
const ORD_CANCELLED_ID = "507f1f77bcf86cd799439229";

function makeCookie(userId) {
  return `token=${jwt.sign({ userId }, TEST_SECRET, { expiresIn: "1h" })}`;
}

function makeChain(value, { extraTransform } = {}) {
  let sortSpec = null;
  let skipCount = 0;
  let limitCount = null;
  let populatedPaths = [];

  const chain = {
    select() {
      return chain;
    },
    populate(path) {
      populatedPaths.push(path);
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
    session() {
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
    let val = value === null || value === undefined ? value : structuredClone(value);
    if (Array.isArray(val)) {
      if (sortSpec?.rating === -1) {
        val.sort(
          (a, b) =>
            b.rating - a.rating ||
            new Date(b.createdAt) - new Date(a.createdAt)
        );
      } else if (sortSpec?.rating === 1) {
        val.sort(
          (a, b) =>
            a.rating - b.rating ||
            new Date(b.createdAt) - new Date(a.createdAt)
        );
      } else if (sortSpec) {
        val.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      }
      if (skipCount > 0) val = val.slice(skipCount);
      if (limitCount !== null) val = val.slice(0, limitCount);
      if (extraTransform) val = val.map((item) => extraTransform(item, populatedPaths));
    } else if (val && extraTransform) {
      val = extraTransform(val, populatedPaths);
    }
    return val;
  }

  return chain;
}

function matchesReviewFilter(review, filter = {}) {
  for (const [key, cond] of Object.entries(filter)) {
    if (key === "ownerReply.repliedAt") {
      const repliedAt = review.ownerReply?.repliedAt ?? null;
      if (cond && typeof cond === "object" && "$ne" in cond && cond.$ne === null) {
        if (repliedAt === null || repliedAt === undefined) return false;
      } else if (cond === null) {
        if (repliedAt !== null && repliedAt !== undefined) return false;
      }
      continue;
    }

    if (String(review[key] ?? "") !== String(cond ?? "")) {
      return false;
    }
  }
  return true;
}

function setupReviewStore() {
  const users = new Map([
    [
      CUST_1_ID,
      {
        _id: CUST_1_ID,
        fullName: "Alice Customer",
        email: "alice@example.com",
        mobile: "9876543210",
        role: "user",
        addresses: [{ city: "Amravati" }],
      },
    ],
    [
      CUST_2_ID,
      {
        _id: CUST_2_ID,
        fullName: "Bob Customer",
        email: "bob@example.com",
        mobile: "9876543219",
        role: "user",
      },
    ],
    [
      OWNER_1_ID,
      {
        _id: OWNER_1_ID,
        fullName: "Raj Kitchen",
        email: "owner1@example.com",
        mobile: "9876500001",
        role: "owner",
      },
    ],
    [
      OWNER_2_ID,
      {
        _id: OWNER_2_ID,
        fullName: "Bella Italia",
        email: "owner2@example.com",
        mobile: "9876500002",
        role: "owner",
      },
    ],
    [
      RIDER_1_ID,
      {
        _id: RIDER_1_ID,
        fullName: "Rohan Rider",
        email: "rider@example.com",
        mobile: "9876500003",
        role: "deliveryPerson",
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
        address: "MG Road, Amravati",
        isOpen: true,
        rating: 0,
        reviewCount: 0,
        owner: OWNER_1_ID,
      },
    ],
    [
      REST_2_ID,
      {
        _id: REST_2_ID,
        name: "Pizza Corner",
        image: "https://example.com/pizza.jpg",
        address: "FC Road, Pune",
        isOpen: true,
        rating: 0,
        reviewCount: 0,
        owner: OWNER_2_ID,
      },
    ],
  ]);

  const orders = new Map([
    [ORD_DELIVERED_1_ID, { _id: ORD_DELIVERED_1_ID, orderNumber: "ORD-101", user: CUST_1_ID, restaurant: REST_1_ID, orderStatus: "delivered", createdAt: new Date("2026-12-10T10:00:00Z") }],
    [ORD_DELIVERED_2_ID, { _id: ORD_DELIVERED_2_ID, orderNumber: "ORD-102", user: CUST_1_ID, restaurant: REST_1_ID, orderStatus: "delivered", createdAt: new Date("2026-12-11T10:00:00Z") }],
    [ORD_CUST2_DELIVERED_ID, { _id: ORD_CUST2_DELIVERED_ID, orderNumber: "ORD-103", user: CUST_2_ID, restaurant: REST_1_ID, orderStatus: "delivered", createdAt: new Date("2026-12-12T10:00:00Z") }],
    [ORD_PLACED_ID, { _id: ORD_PLACED_ID, orderNumber: "ORD-104", user: CUST_1_ID, restaurant: REST_1_ID, orderStatus: "placed" }],
    [ORD_CONFIRMED_ID, { _id: ORD_CONFIRMED_ID, orderNumber: "ORD-105", user: CUST_1_ID, restaurant: REST_1_ID, orderStatus: "confirmed" }],
    [ORD_PREPARING_ID, { _id: ORD_PREPARING_ID, orderNumber: "ORD-106", user: CUST_1_ID, restaurant: REST_1_ID, orderStatus: "preparing" }],
    [ORD_READY_ID, { _id: ORD_READY_ID, orderNumber: "ORD-107", user: CUST_1_ID, restaurant: REST_1_ID, orderStatus: "ready" }],
    [ORD_PICKED_UP_ID, { _id: ORD_PICKED_UP_ID, orderNumber: "ORD-108", user: CUST_1_ID, restaurant: REST_1_ID, orderStatus: "picked_up" }],
    [ORD_CANCELLED_ID, { _id: ORD_CANCELLED_ID, orderNumber: "ORD-109", user: CUST_1_ID, restaurant: REST_1_ID, orderStatus: "cancelled" }],
  ]);

  const reviews = new Map();
  let seq = 500;

  mock.method(User, "findById", (id) => makeChain(users.get(String(id)) || null));

  mock.method(Order, "findById", (id) => makeChain(orders.get(String(id)) || null));

  mock.method(Restaurant, "findOne", (filter = {}) => {
    const found =
      [...restaurants.values()].find(
        (r) => String(r.owner) === String(filter.owner)
      ) || null;
    return makeChain(found);
  });

  mock.method(Restaurant, "findById", (id) =>
    makeChain(restaurants.get(String(id)) || null)
  );

  mock.method(Restaurant, "findByIdAndUpdate", (id, update = {}) => {
    const rest = restaurants.get(String(id));
    if (!rest) return makeChain(null);
    Object.assign(rest, update.$set || {});
    return makeChain(rest);
  });

  mock.method(Review, "findOne", (filter = {}) => {
    const found =
      [...reviews.values()].find((r) => matchesReviewFilter(r, filter)) || null;
    return makeChain(found);
  });

  mock.method(Review, "countDocuments", async (filter = {}) => {
    return [...reviews.values()].filter((r) => matchesReviewFilter(r, filter)).length;
  });

  mock.method(Review, "find", (filter = {}) => {
    const matched = [...reviews.values()].filter((r) =>
      matchesReviewFilter(r, filter)
    );
    return makeChain(matched, {
      extraTransform(item, populatedPaths) {
        const copy = structuredClone(item);
        if (populatedPaths.includes("restaurant")) {
          const rest = restaurants.get(String(copy.restaurant));
          if (rest) {
            copy.restaurant = {
              _id: rest._id,
              name: rest.name,
              image: rest.image,
              address: rest.address,
              isOpen: rest.isOpen,
              rating: rest.rating,
              reviewCount: rest.reviewCount,
            };
          }
        }
        if (populatedPaths.includes("order")) {
          const ord = orders.get(String(copy.order));
          if (ord) {
            copy.order = {
              _id: ord._id,
              orderNumber: ord.orderNumber,
              createdAt: ord.createdAt,
            };
          }
        }
        return copy;
      },
    });
  });

  mock.method(Review, "create", async (input) => {
    const doc = Array.isArray(input) ? input[0] : input;
    const duplicate = [...reviews.values()].find(
      (r) => String(r.order) === String(doc.order)
    );
    if (duplicate) {
      const err = new Error("E11000 duplicate key error collection: reviews index: order_1");
      err.code = 11000;
      throw err;
    }

    seq += 1;
    const id = `507f1f77bcf86cd799439${seq}`;
    const now = new Date(Date.now() + seq);
    const created = {
      _id: id,
      user: String(doc.user),
      restaurant: String(doc.restaurant),
      order: String(doc.order),
      authorName: doc.authorName,
      rating: doc.rating,
      comment: doc.comment || "",
      ownerReply: { comment: "", repliedBy: null, repliedAt: null },
      editedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    reviews.set(id, created);
    return structuredClone(created);
  });

  mock.method(Review, "findOneAndUpdate", (filter = {}, update = {}) => {
    const found = [...reviews.values()].find((r) => matchesReviewFilter(r, filter));
    if (!found) return makeChain(null);

    const sets = update.$set || {};
    for (const [k, rawV] of Object.entries(sets)) {
      const v = rawV instanceof mongoose.Types.ObjectId ? String(rawV) : rawV;
      if (k.startsWith("ownerReply.")) {
        const subKey = k.slice("ownerReply.".length);
        found.ownerReply = { ...(found.ownerReply || {}), [subKey]: v };
      } else {
        found[k] = v;
      }
    }
    found.updatedAt = new Date();
    return makeChain(found);
  });

  mock.method(Review, "findOneAndDelete", (filter = {}) => {
    const found = [...reviews.values()].find((r) => matchesReviewFilter(r, filter));
    if (!found) return makeChain(null);
    reviews.delete(String(found._id));
    return makeChain(found);
  });

  mock.method(Review, "aggregate", (pipeline = []) => {
    const match = pipeline.find((s) => s.$match)?.$match || {};
    const restId = String(match.restaurant || "");
    const matched = [...reviews.values()].filter(
      (r) => String(r.restaurant) === restId
    );

    const reviewCount = matched.length;
    const avgRating =
      reviewCount > 0
        ? matched.reduce((sum, r) => sum + r.rating, 0) / reviewCount
        : 0;

    const counts = new Map();
    for (const r of matched) {
      counts.set(r.rating, (counts.get(r.rating) || 0) + 1);
    }

    const res = [
      {
        stats: reviewCount > 0 ? [{ _id: null, avgRating, reviewCount }] : [],
        breakdown: [...counts.entries()].map(([k, count]) => ({ _id: k, count })),
      },
    ];

    const aggChain = {
      session() {
        return aggChain;
      },
      then(resolve, reject) {
        return Promise.resolve(res).then(resolve, reject);
      },
    };
    return aggChain;
  });

  return { users, restaurants, orders, reviews };
}

describe("Module 8: Backend Restaurant Review System (/api/reviews & /api/owner/reviews)", () => {
  const originalJwtSecret = process.env.JWT_SECRET;

  beforeEach(() => {
    process.env.JWT_SECRET = TEST_SECRET;
  });

  afterEach(() => {
    mock.restoreAll();
    process.env.JWT_SECRET = originalJwtSecret;
  });

  describe("1. Authentication, RBAC & Public Signup Isolation", () => {
    it("enforces 401/403 across customer and owner review endpoints and blocks privileged signup", async () => {
      setupReviewStore();
      const app = createApp({ enableRateLimit: false });
      const cust1Cookie = makeCookie(CUST_1_ID);
      const owner1Cookie = makeCookie(OWNER_1_ID);
      const riderCookie = makeCookie(RIDER_1_ID);

      // Unauthenticated -> 401
      assert.equal((await request(app).post("/api/reviews").send({ orderId: ORD_DELIVERED_1_ID, rating: 5 })).status, 401);
      assert.equal((await request(app).get("/api/reviews/my")).status, 401);
      assert.equal((await request(app).get(`/api/reviews/order/${ORD_DELIVERED_1_ID}`)).status, 401);
      assert.equal((await request(app).patch("/api/reviews/507f1f77bcf86cd799439501").send({ rating: 4 })).status, 401);
      assert.equal((await request(app).delete("/api/reviews/507f1f77bcf86cd799439501")).status, 401);
      assert.equal((await request(app).get("/api/owner/reviews")).status, 401);
      assert.equal((await request(app).patch("/api/owner/reviews/507f1f77bcf86cd799439501/reply").send({ comment: "Thanks" })).status, 401);

      // Owner and delivery partner cannot create or access customer review endpoints (403)
      for (const badCookie of [owner1Cookie, riderCookie]) {
        assert.equal(
          (await request(app).post("/api/reviews").set("Cookie", badCookie).send({ orderId: ORD_DELIVERED_1_ID, rating: 5 })).status,
          403
        );
        assert.equal((await request(app).get("/api/reviews/my").set("Cookie", badCookie)).status, 403);
      }

      // Customer and delivery partner cannot access owner review endpoints (403)
      for (const badCookie of [cust1Cookie, riderCookie]) {
        assert.equal((await request(app).get("/api/owner/reviews").set("Cookie", badCookie)).status, 403);
        assert.equal(
          (await request(app).patch("/api/owner/reviews/507f1f77bcf86cd799439501/reply").set("Cookie", badCookie).send({ comment: "Thanks!" })).status,
          403
        );
      }

      // Public signup cannot assign owner or deliveryPerson roles
      for (const role of ["owner", "deliveryPerson"]) {
        const res = await request(app).post("/api/auth/signup").send({
          fullName: "Escalation User",
          email: `${role}@example.com`,
          password: "Password#123",
          mobile: "9876543210",
          role,
        });
        assert.equal(res.status, 403);
      }

      // Eligible customer creates review cleanly
      const createRes = await request(app)
        .post("/api/reviews")
        .set("Cookie", cust1Cookie)
        .send({ orderId: ORD_DELIVERED_1_ID, rating: 5, comment: "Amazing taste!" });
      assert.equal(createRes.status, 201);
      assert.equal(createRes.body.review.rating, 5);
    });
  });

  describe("2. Review Eligibility & Order Ownership", () => {
    it("allows delivered orders only and rejects non-delivered statuses and foreign orders", async () => {
      setupReviewStore();
      const app = createApp({ enableRateLimit: false });
      const cust1Cookie = makeCookie(CUST_1_ID);

      for (const ineligibleOrderId of [
        ORD_PLACED_ID,
        ORD_CONFIRMED_ID,
        ORD_PREPARING_ID,
        ORD_READY_ID,
        ORD_PICKED_UP_ID,
        ORD_CANCELLED_ID,
      ]) {
        const res = await request(app)
          .post("/api/reviews")
          .set("Cookie", cust1Cookie)
          .send({ orderId: ineligibleOrderId, rating: 4 });
        assert.equal(res.status, 400);

        const checkRes = await request(app)
          .get(`/api/reviews/order/${ineligibleOrderId}`)
          .set("Cookie", cust1Cookie);
        assert.equal(checkRes.status, 200);
        assert.equal(checkRes.body.eligible, false);
        assert.equal(checkRes.body.review, null);
      }

      // Another customer's delivered order is rejected with 403
      const foreignRes = await request(app)
        .post("/api/reviews")
        .set("Cookie", cust1Cookie)
        .send({ orderId: ORD_CUST2_DELIVERED_ID, rating: 5 });
      assert.equal(foreignRes.status, 403);

      const foreignOrderCheck = await request(app)
        .get(`/api/reviews/order/${ORD_CUST2_DELIVERED_ID}`)
        .set("Cookie", cust1Cookie);
      assert.equal(foreignOrderCheck.status, 403);

      // Valid delivered order reports eligible: true before review
      const eligibleRes = await request(app)
        .get(`/api/reviews/order/${ORD_DELIVERED_1_ID}`)
        .set("Cookie", cust1Cookie);
      assert.equal(eligibleRes.status, 200);
      assert.equal(eligibleRes.body.eligible, true);
    });
  });

  describe("3. Duplicate Review Prevention & Multi-Order Reviews", () => {
    it("blocks duplicate reviews on same order (including concurrent races) while allowing multiple delivered orders at same restaurant", async () => {
      const store = setupReviewStore();
      const app = createApp({ enableRateLimit: false });
      const cust1Cookie = makeCookie(CUST_1_ID);

      // 1. Sequential duplicate attempt
      const first = await request(app)
        .post("/api/reviews")
        .set("Cookie", cust1Cookie)
        .send({ orderId: ORD_DELIVERED_1_ID, rating: 5, comment: "Great!" });
      assert.equal(first.status, 201);

      const second = await request(app)
        .post("/api/reviews")
        .set("Cookie", cust1Cookie)
        .send({ orderId: ORD_DELIVERED_1_ID, rating: 4 });
      assert.equal(second.status, 409);
      assert.equal(second.body.code, "REVIEW_ALREADY_EXISTS");

      // 2. Concurrent race simulation on ORD_DELIVERED_2_ID bypassing pre-check
      const origFindOne = Review.findOne;
      let preChecks = 0;
      mock.method(Review, "findOne", (filter) => {
        if (String(filter?.order || "") === ORD_DELIVERED_2_ID && preChecks < 2) {
          preChecks += 1;
          return makeChain(null);
        }
        return origFindOne.call(Review, filter);
      });

      const [r1, r2] = await Promise.all([
        request(app)
          .post("/api/reviews")
          .set("Cookie", cust1Cookie)
          .send({ orderId: ORD_DELIVERED_2_ID, rating: 4, comment: "Order 2 good" }),
        request(app)
          .post("/api/reviews")
          .set("Cookie", cust1Cookie)
          .send({ orderId: ORD_DELIVERED_2_ID, rating: 3, comment: "Duplicate race" }),
      ]);
      assert.deepEqual([r1.status, r2.status].sort((a, b) => a - b), [201, 409]);
      const conflictRes = r1.status === 409 ? r1 : r2;
      assert.equal(conflictRes.body.code, "REVIEW_ALREADY_EXISTS");

      // Both delivered orders by same customer at REST_1_ID now exist (avg: (5+4)/2 = 4.5, count: 2)
      assert.equal(store.restaurants.get(REST_1_ID).rating, 4.5);
      assert.equal(store.restaurants.get(REST_1_ID).reviewCount, 2);
    });
  });

  describe("4. Input Validation, Forbidden Fields & NoSQL Injection Protection", () => {
    it("rejects invalid ratings, oversized comments, invalid IDs, forbidden fields, and NoSQL query operators", async () => {
      setupReviewStore();
      const app = createApp({ enableRateLimit: false });
      const cust1Cookie = makeCookie(CUST_1_ID);

      for (const badRating of [0, 6, 4.5, "5", null, undefined, []]) {
        const res = await request(app)
          .post("/api/reviews")
          .set("Cookie", cust1Cookie)
          .send({ orderId: ORD_DELIVERED_1_ID, rating: badRating });
        assert.equal(res.status, 400, `Expected 400 for rating ${JSON.stringify(badRating)}`);
      }

      // Comment over 1000 characters rejected
      const longComment = "a".repeat(1001);
      assert.equal(
        (await request(app).post("/api/reviews").set("Cookie", cust1Cookie).send({ orderId: ORD_DELIVERED_1_ID, rating: 5, comment: longComment })).status,
        400
      );

      // Invalid IDs rejected
      assert.equal(
        (await request(app).post("/api/reviews").set("Cookie", cust1Cookie).send({ orderId: "bad-id", rating: 5 })).status,
        400
      );
      assert.equal((await request(app).get("/api/reviews/restaurant/bad-id")).status, 400);

      // Forbidden & unknown fields rejected
      for (const forbidden of [
        { user: CUST_2_ID },
        { restaurant: REST_2_ID },
        { authorName: "Spoofed" },
        { ownerReply: { comment: "Fake reply" } },
      ]) {
        assert.equal(
          (await request(app).post("/api/reviews").set("Cookie", cust1Cookie).send({ orderId: ORD_DELIVERED_1_ID, rating: 5, ...forbidden })).status,
          403
        );
      }

      assert.equal(
        (await request(app).post("/api/reviews").set("Cookie", cust1Cookie).send({ orderId: ORD_DELIVERED_1_ID, rating: 5, unknownKey: 123 })).status,
        400
      );

      // NoSQL injection query parameters rejected
      assert.equal((await request(app).get(`/api/reviews/restaurant/${REST_1_ID}?rating[$gt]=1`)).status, 400);
      assert.equal((await request(app).get(`/api/reviews/restaurant/${REST_1_ID}?sort[$ne]=newest`)).status, 400);

      // Empty/omitted optional comment accepted
      const emptyCommentRes = await request(app)
        .post("/api/reviews")
        .set("Cookie", cust1Cookie)
        .send({ orderId: ORD_DELIVERED_1_ID, rating: 4 });
      assert.equal(emptyCommentRes.status, 201);
      assert.equal(emptyCommentRes.body.review.comment, "");
    });
  });

  describe("5 & 6. Updates, Deletion, Owner Replies & Rating Recalculation", () => {
    it("supports author edit/delete preserving ownerReply, isolates owner replies, and recalculates averages to zero on last deletion", async () => {
      const store = setupReviewStore();
      const app = createApp({ enableRateLimit: false });
      const cust1Cookie = makeCookie(CUST_1_ID);
      const cust2Cookie = makeCookie(CUST_2_ID);
      const owner1Cookie = makeCookie(OWNER_1_ID);
      const owner2Cookie = makeCookie(OWNER_2_ID);

      // Create two reviews on REST_1_ID: CUST_1 gives 5, CUST_2 gives 3 -> avg 4.0, count 2
      const rev1 = await request(app)
        .post("/api/reviews")
        .set("Cookie", cust1Cookie)
        .send({ orderId: ORD_DELIVERED_1_ID, rating: 5, comment: "Hot and fresh!" });
      assert.equal(rev1.status, 201);
      const rev1Id = rev1.body.review._id;

      const rev2 = await request(app)
        .post("/api/reviews")
        .set("Cookie", cust2Cookie)
        .send({ orderId: ORD_CUST2_DELIVERED_ID, rating: 3, comment: "Average" });
      assert.equal(rev2.status, 201);
      const rev2Id = rev2.body.review._id;

      assert.equal(store.restaurants.get(REST_1_ID).rating, 4);
      assert.equal(store.restaurants.get(REST_1_ID).reviewCount, 2);

      // Owner 2 cannot reply to REST_1 review; Owner 1 cannot alter rating/comment
      assert.equal(
        (await request(app).patch(`/api/owner/reviews/${rev1Id}/reply`).set("Cookie", owner2Cookie).send({ comment: "Wrong owner" })).status,
        404
      );
      assert.equal(
        (await request(app).patch(`/api/owner/reviews/${rev1Id}/reply`).set("Cookie", owner1Cookie).send({ comment: "Thanks!", rating: 5 })).status,
        403
      );

      // Owner 1 replies & edits reply cleanly
      const reply1 = await request(app)
        .patch(`/api/owner/reviews/${rev1Id}/reply`)
        .set("Cookie", owner1Cookie)
        .send({ comment: "Thank you Alice!" });
      assert.equal(reply1.status, 200);
      assert.equal(reply1.body.review.ownerReply.comment, "Thank you Alice!");

      const replyEdit = await request(app)
        .patch(`/api/owner/reviews/${rev1Id}/reply`)
        .set("Cookie", owner1Cookie)
        .send({ comment: "Thank you so much for ordering!" });
      assert.equal(replyEdit.status, 200);
      assert.equal(replyEdit.body.review.ownerReply.comment, "Thank you so much for ordering!");

      // Another customer cannot edit or delete rev1
      assert.equal(
        (await request(app).patch(`/api/reviews/${rev1Id}`).set("Cookie", cust2Cookie).send({ rating: 1 })).status,
        404
      );
      assert.equal(
        (await request(app).delete(`/api/reviews/${rev1Id}`).set("Cookie", cust2Cookie)).status,
        404
      );

      // Author CUST_1 edits rev1 rating 5 -> 2: ownerReply must survive, avg (2+3)/2 = 2.5
      const editRes = await request(app)
        .patch(`/api/reviews/${rev1Id}`)
        .set("Cookie", cust1Cookie)
        .send({ rating: 2, comment: "Edited feedback" });
      assert.equal(editRes.status, 200);
      assert.equal(editRes.body.review.comment, "Edited feedback");
      assert.ok(editRes.body.review.editedAt);
      assert.equal(editRes.body.review.ownerReply.comment, "Thank you so much for ordering!");
      assert.equal(editRes.body.restaurantRating.rating, 2.5);
      assert.equal(store.restaurants.get(REST_1_ID).rating, 2.5);

      // Delete rev1 -> avg = 3.0, count = 1
      const del1 = await request(app).delete(`/api/reviews/${rev1Id}`).set("Cookie", cust1Cookie);
      assert.equal(del1.status, 200);
      assert.equal(del1.body.restaurantRating.rating, 3);
      assert.equal(del1.body.restaurantRating.reviewCount, 1);

      // Delete final review rev2 -> resets both rating and reviewCount to 0
      const del2 = await request(app).delete(`/api/reviews/${rev2Id}`).set("Cookie", cust2Cookie);
      assert.equal(del2.status, 200);
      assert.equal(del2.body.restaurantRating.rating, 0);
      assert.equal(del2.body.restaurantRating.reviewCount, 0);
      assert.equal(store.restaurants.get(REST_1_ID).rating, 0);
      assert.equal(store.restaurants.get(REST_1_ID).reviewCount, 0);
    });
  });

  describe("7. Public Restaurant Reviews, Summary, Filtering, Sorting & PII Safety", () => {
    it("serves paginated/sorted/filtered public reviews, owner filters, customer /my reviews, and never leaks PII", async () => {
      setupReviewStore();
      const app = createApp({ enableRateLimit: false });
      const cust1Cookie = makeCookie(CUST_1_ID);
      const cust2Cookie = makeCookie(CUST_2_ID);
      const owner1Cookie = makeCookie(OWNER_1_ID);

      const r1 = await request(app).post("/api/reviews").set("Cookie", cust1Cookie).send({ orderId: ORD_DELIVERED_1_ID, rating: 5, comment: "Five stars" });
      await request(app).post("/api/reviews").set("Cookie", cust1Cookie).send({ orderId: ORD_DELIVERED_2_ID, rating: 4, comment: "Four stars" });
      await request(app).post("/api/reviews").set("Cookie", cust2Cookie).send({ orderId: ORD_CUST2_DELIVERED_ID, rating: 2, comment: "Two stars" });
      await request(app).patch(`/api/owner/reviews/${r1.body.review._id}/reply`).set("Cookie", owner1Cookie).send({ comment: "Appreciated!" });

      // Public summary endpoint without auth
      const sumRes = await request(app).get(`/api/reviews/restaurant/${REST_1_ID}/summary`);
      assert.equal(sumRes.status, 200);
      assert.equal(sumRes.body.summary.averageRating, 3.7); // (5+4+2)/3 = 3.666 -> 3.7
      assert.equal(sumRes.body.summary.reviewCount, 3);
      assert.deepEqual(sumRes.body.summary.distribution, { 1: 0, 2: 1, 3: 0, 4: 1, 5: 1 });

      // Public paginated & sorted highest -> lowest
      const page1 = await request(app).get(`/api/reviews/restaurant/${REST_1_ID}?page=1&limit=2&sort=highest`);
      assert.equal(page1.status, 200);
      assert.equal(page1.body.reviews.length, 2);
      assert.equal(page1.body.reviews[0].rating, 5);
      assert.equal(page1.body.reviews[1].rating, 4);
      assert.equal(page1.body.pagination.totalReviews, 3);
      assert.equal(page1.body.pagination.totalPages, 2);
      assert.equal(page1.body.pagination.hasNextPage, true);

      // No PII exposed in public response
      const rawJson = JSON.stringify(page1.body.reviews);
      assert.equal(rawJson.includes("alice@example.com"), false);
      assert.equal(rawJson.includes("9876543210"), false);
      for (const rev of page1.body.reviews) {
        assert.equal("user" in rev, false);
        assert.equal("order" in rev, false);
      }

      // Rating filter
      const filterRes = await request(app).get(`/api/reviews/restaurant/${REST_1_ID}?rating=2`);
      assert.equal(filterRes.status, 200);
      assert.equal(filterRes.body.reviews.length, 1);
      assert.equal(filterRes.body.reviews[0].rating, 2);

      // Sort lowest first
      const lowestRes = await request(app).get(`/api/reviews/restaurant/${REST_1_ID}?sort=lowest`);
      assert.equal(lowestRes.status, 200);
      assert.equal(lowestRes.body.reviews[0].rating, 2);

      // Customer /my returns only CUST_1's 2 reviews
      const myRes = await request(app).get("/api/reviews/my").set("Cookie", cust1Cookie);
      assert.equal(myRes.status, 200);
      assert.equal(myRes.body.reviews.length, 2);
      assert.equal(myRes.body.reviews[0].restaurant.name, "Spice Garden");

      // Owner reviews filter (replied=true / replied=false) & protected reviewCount block
      const ownerReplied = await request(app).get("/api/owner/reviews?replied=true").set("Cookie", owner1Cookie);
      assert.equal(ownerReplied.status, 200);
      assert.equal(ownerReplied.body.reviews.length, 1);

      const ownerUnreplied = await request(app).get("/api/owner/reviews?replied=false").set("Cookie", owner1Cookie);
      assert.equal(ownerUnreplied.status, 200);
      assert.equal(ownerUnreplied.body.reviews.length, 2);

      const ownerTamper = await request(app).patch("/api/owner/restaurant").set("Cookie", owner1Cookie).send({ reviewCount: 999 });
      assert.equal(ownerTamper.status, 403);
    });
  });
});
