import { afterEach, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../app.js";
import Restaurant from "../models/restaurant.model.js";
import { RESTAURANT_SORT_MAP } from "../utils/discoveryValidators.js";

function createQueryChain(resolvedRows) {
  const recorded = {
    selectArg: null,
    sortArg: null,
    skipArg: null,
    limitArg: null,
    leanCalled: false,
  };

  const chain = {
    select(arg) {
      recorded.selectArg = arg;
      return chain;
    },
    sort(arg) {
      recorded.sortArg = arg;
      return chain;
    },
    skip(arg) {
      recorded.skipArg = arg;
      return chain;
    },
    limit(arg) {
      recorded.limitArg = arg;
      return chain;
    },
    async lean() {
      recorded.leanCalled = true;
      return resolvedRows;
    },
  };

  return { chain, recorded };
}

describe("Module 3: Restaurant Discovery API (/api/restaurant)", () => {
  let app;

  beforeEach(() => {
    process.env.JWT_SECRET = "module3-restaurant-test-secret-32-chars";
    process.env.NODE_ENV = "test";
    app = createApp({ enableRateLimit: false });
  });

  afterEach(() => {
    mock.restoreAll();
  });

  it("1. gets all restaurants with default pagination metadata", async () => {
    const sample = [
      { _id: "r1", name: "Spice Garden", cuisine: ["Indian"], rating: 4.5 },
      { _id: "r2", name: "Pizza Corner", cuisine: ["Italian"], rating: 4.3 },
    ];
    const { chain, recorded } = createQueryChain(sample);

    mock.method(Restaurant, "find", (filter) => {
      assert.deepEqual(filter, {});
      return chain;
    });
    mock.method(Restaurant, "countDocuments", async () => 2);

    const res = await request(app).get("/api/restaurant/all");
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.count, 2);
    assert.equal(res.body.restaurants.length, 2);
    assert.deepEqual(res.body.pagination, {
      currentPage: 1,
      limit: 12,
      totalRestaurants: 2,
      totalPages: 1,
      hasNextPage: false,
      hasPrevPage: false,
    });
    assert.deepEqual(recorded.sortArg, RESTAURANT_SORT_MAP.recommended);
    assert.equal(recorded.skipArg, 0);
    assert.equal(recorded.limitArg, 12);
    assert.equal(recorded.leanCalled, true);
  });

  it("2 & 3. searches by restaurant name and cuisine safely with escaped regex", async () => {
    let capturedFilter = null;
    const { chain } = createQueryChain([]);
    mock.method(Restaurant, "find", (filter) => {
      capturedFilter = filter;
      return chain;
    });
    mock.method(Restaurant, "countDocuments", async () => 0);

    const res = await request(app).get(
      `/api/restaurant/all?q=${encodeURIComponent("pizza+(hot)")}`
    );
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(capturedFilter.$or));
    assert.equal(capturedFilter.$or.length, 2);
    assert.equal(capturedFilter.$or[0].name.test("Pizza+(Hot) House"), true);
    assert.equal(capturedFilter.$or[1].cuisine.test("Pizza+(Hot)"), true);
  });

  it("3b. filters by cuisine including slugged multi-word cuisines", async () => {
    let capturedFilter = null;
    const { chain } = createQueryChain([]);
    mock.method(Restaurant, "find", (filter) => {
      capturedFilter = filter;
      return chain;
    });
    mock.method(Restaurant, "countDocuments", async () => 0);

    const res = await request(app).get("/api/restaurant/all?cuisine=north-indian");
    assert.equal(res.status, 200);
    assert.equal(capturedFilter.cuisine.$regex.test("North Indian"), true);
    assert.equal(capturedFilter.cuisine.$regex.test("South Indian"), false);
  });

  it("4 & 5. filters by minRating and isOpen", async () => {
    let capturedFilter = null;
    const { chain } = createQueryChain([]);
    mock.method(Restaurant, "find", (filter) => {
      capturedFilter = filter;
      return chain;
    });
    mock.method(Restaurant, "countDocuments", async () => 0);

    const res = await request(app).get("/api/restaurant/all?minRating=4.2&isOpen=true");
    assert.equal(res.status, 200);
    assert.deepEqual(capturedFilter.rating, { $gte: 4.2 });
    assert.equal(capturedFilter.isOpen, true);
  });

  it("6 & 7. sorts by rating and deliveryTime (and price)", async () => {
    for (const [sortParam, expectedSort] of [
      ["rating_desc", RESTAURANT_SORT_MAP.rating_desc],
      ["rating_asc", RESTAURANT_SORT_MAP.rating_asc],
      ["deliveryTime_asc", RESTAURANT_SORT_MAP.deliveryTime_asc],
      ["deliveryTime_desc", RESTAURANT_SORT_MAP.deliveryTime_desc],
      ["price_asc", RESTAURANT_SORT_MAP.price_asc],
      ["price_desc", RESTAURANT_SORT_MAP.price_desc],
    ]) {
      const { chain, recorded } = createQueryChain([]);
      mock.method(Restaurant, "find", () => chain);
      mock.method(Restaurant, "countDocuments", async () => 0);

      const res = await request(app).get(`/api/restaurant/all?sort=${sortParam}`);
      assert.equal(res.status, 200);
      assert.deepEqual(recorded.sortArg, expectedSort);
      mock.restoreAll();
    }
  });

  it("8. computes skip, limit, totalPages, hasNextPage, and hasPrevPage for pagination", async () => {
    const { chain, recorded } = createQueryChain([{ _id: "r3", name: "Page 2 Item" }]);
    mock.method(Restaurant, "find", () => chain);
    mock.method(Restaurant, "countDocuments", async () => 5);

    const res = await request(app).get("/api/restaurant/all?page=2&limit=2");
    assert.equal(res.status, 200);
    assert.equal(recorded.skipArg, 2);
    assert.equal(recorded.limitArg, 2);
    assert.deepEqual(res.body.pagination, {
      currentPage: 2,
      limit: 2,
      totalRestaurants: 5,
      totalPages: 3,
      hasNextPage: true,
      hasPrevPage: true,
    });
  });

  it("9, 10 & 11. rejects invalid page, limit, minRating, isOpen, sort, and NoSQL operator objects", async () => {
    const invalidQueries = [
      "/api/restaurant/all?page=0",
      "/api/restaurant/all?page=abc",
      "/api/restaurant/all?limit=0",
      "/api/restaurant/all?limit=100",
      "/api/restaurant/all?minRating=-1",
      "/api/restaurant/all?minRating=5.5",
      "/api/restaurant/all?minRating=high",
      "/api/restaurant/all?isOpen=maybe",
      "/api/restaurant/all?sort=invalid_sort",
      "/api/restaurant/all?q[$ne]=pizza",
    ];

    for (const url of invalidQueries) {
      const res = await request(app).get(url);
      assert.equal(res.status, 400, `Expected 400 for ${url}, got ${res.status}`);
      assert.equal(res.body.success, false);
    }
  });

  it("12. returns empty array and zero totalPages when search has no results", async () => {
    const { chain } = createQueryChain([]);
    mock.method(Restaurant, "find", () => chain);
    mock.method(Restaurant, "countDocuments", async () => 0);

    const res = await request(app).get("/api/restaurant/all?q=nonexistentdish");
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.restaurants, []);
    assert.equal(res.body.count, 0);
    assert.deepEqual(res.body.pagination, {
      currentPage: 1,
      limit: 12,
      totalRestaurants: 0,
      totalPages: 0,
      hasNextPage: false,
      hasPrevPage: false,
    });
  });
});
