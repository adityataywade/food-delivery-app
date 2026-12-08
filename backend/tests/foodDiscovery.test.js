import { afterEach, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../app.js";
import Food from "../models/food.model.js";
import Restaurant from "../models/restaurant.model.js";
import { FOOD_SORT_MAP } from "../utils/discoveryValidators.js";

const VALID_RESTAURANT_ID = "507f1f77bcf86cd799439011";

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

describe("Module 3: Food Discovery API (/api/food/restaurant/:restaurantId)", () => {
  let app;

  beforeEach(() => {
    process.env.JWT_SECRET = "module3-food-test-secret-at-least-32-chars";
    process.env.NODE_ENV = "test";
    app = createApp({ enableRateLimit: false });
  });

  afterEach(() => {
    mock.restoreAll();
  });

  it("13, 14, 15, 16 & 19. filters by category, isVeg, food name q, sort, and always enforces isAvailable=true", async () => {
    const sampleFoods = [
      {
        _id: "f1",
        name: "Margherita Pizza",
        price: 250,
        category: "Pizza",
        isVeg: true,
        isAvailable: true,
      },
    ];
    let capturedFilter = null;
    const { chain, recorded } = createQueryChain(sampleFoods);

    mock.method(Restaurant, "exists", async () => ({ _id: VALID_RESTAURANT_ID }));
    mock.method(Food, "find", (filter) => {
      capturedFilter = filter;
      return chain;
    });
    mock.method(Food, "countDocuments", async () => 1);
    mock.method(Food, "distinct", async () => ["Sides", "Pizza", ""]);

    const res = await request(app).get(
      `/api/food/restaurant/${VALID_RESTAURANT_ID}?q=margherita&category=Pizza&isVeg=true&sort=price_asc&page=1&limit=10`
    );

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.foods.length, 1);
    assert.deepEqual(res.body.categories, ["Pizza", "Sides"]);
    assert.equal(capturedFilter.restaurant, VALID_RESTAURANT_ID);
    assert.equal(capturedFilter.isAvailable, true);
    assert.equal(capturedFilter.isVeg, true);
    assert.equal(capturedFilter.name.$regex.test("Margherita Pizza"), true);
    assert.equal(capturedFilter.category.$regex.test("Pizza"), true);
    assert.deepEqual(recorded.sortArg, FOOD_SORT_MAP.price_asc);
    assert.equal(recorded.limitArg, 10);
    assert.deepEqual(res.body.pagination, {
      currentPage: 1,
      limit: 10,
      totalFoods: 1,
      totalPages: 1,
      hasNextPage: false,
      hasPrevPage: false,
    });
  });

  it("15b. supports non-vegetarian filtering (isVeg=false)", async () => {
    let capturedFilter = null;
    const { chain } = createQueryChain([]);
    mock.method(Restaurant, "exists", async () => ({ _id: VALID_RESTAURANT_ID }));
    mock.method(Food, "find", (filter) => {
      capturedFilter = filter;
      return chain;
    });
    mock.method(Food, "countDocuments", async () => 0);
    mock.method(Food, "distinct", async () => []);

    const res = await request(app).get(
      `/api/food/restaurant/${VALID_RESTAURANT_ID}?isVeg=false&sort=price_desc`
    );
    assert.equal(res.status, 200);
    assert.equal(capturedFilter.isVeg, false);
    assert.equal(capturedFilter.isAvailable, true);
  });

  it("17. returns 400 for invalid restaurant ID", async () => {
    const res = await request(app).get("/api/food/restaurant/not-an-object-id");
    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.equal(res.body.message, "Invalid restaurant ID");
  });

  it("18. returns 404 when restaurant does not exist", async () => {
    mock.method(Restaurant, "exists", async () => null);
    const res = await request(app).get(`/api/food/restaurant/${VALID_RESTAURANT_ID}`);
    assert.equal(res.status, 404);
    assert.equal(res.body.success, false);
    assert.equal(res.body.message, "Restaurant not found");
  });

  it("rejects invalid food query params and NoSQL operator injection with 400", async () => {
    const invalidUrls = [
      `/api/food/restaurant/${VALID_RESTAURANT_ID}?isVeg=yes`,
      `/api/food/restaurant/${VALID_RESTAURANT_ID}?sort=unknown`,
      `/api/food/restaurant/${VALID_RESTAURANT_ID}?page=0`,
      `/api/food/restaurant/${VALID_RESTAURANT_ID}?limit=100`,
      `/api/food/restaurant/${VALID_RESTAURANT_ID}?q[$ne]=pizza`,
    ];

    for (const url of invalidUrls) {
      const res = await request(app).get(url);
      assert.equal(res.status, 400, `Expected 400 for ${url}`);
      assert.equal(res.body.success, false);
    }
  });
});
