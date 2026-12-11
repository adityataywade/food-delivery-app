import { afterEach, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import request from "supertest";
import { createApp } from "../app.js";
import Cart from "../models/cart.model.js";
import Food from "../models/food.model.js";
import Restaurant from "../models/restaurant.model.js";
import User from "../models/user.model.js";

const TEST_SECRET = "module4-cart-test-jwt-secret-at-least-32-chars";
const USER_1_ID = "507f1f77bcf86cd799439001";
const USER_2_ID = "507f1f77bcf86cd799439002";
const REST_A_ID = "507f1f77bcf86cd799439011";
const REST_B_ID = "507f1f77bcf86cd799439012";
const FOOD_A1_ID = "507f1f77bcf86cd799439021";
const FOOD_A2_ID = "507f1f77bcf86cd799439022";
const FOOD_B1_ID = "507f1f77bcf86cd799439023";
const FOOD_UNAVAIL_ID = "507f1f77bcf86cd799439024";

function makeCookie(userId = USER_1_ID) {
  return `token=${jwt.sign({ userId }, TEST_SECRET, { expiresIn: "1h" })}`;
}

function setupInMemoryCartStore() {
  const restaurants = new Map([
    [
      REST_A_ID,
      {
        _id: REST_A_ID,
        name: "Spice Garden",
        image: "spice.jpg",
        address: "Amravati",
        deliveryTime: 30,
        isOpen: true,
      },
    ],
    [
      REST_B_ID,
      {
        _id: REST_B_ID,
        name: "Pizza Corner",
        image: "pizza.jpg",
        address: "Amravati",
        deliveryTime: 35,
        isOpen: true,
      },
    ],
  ]);

  const foods = new Map([
    [
      FOOD_A1_ID,
      {
        _id: FOOD_A1_ID,
        name: "Paneer Tikka",
        image: "paneer.jpg",
        price: 280,
        isVeg: true,
        isAvailable: true,
        category: "Starters",
        restaurant: REST_A_ID,
      },
    ],
    [
      FOOD_A2_ID,
      {
        _id: FOOD_A2_ID,
        name: "Dal Tadka",
        image: "dal.jpg",
        price: 220,
        isVeg: true,
        isAvailable: true,
        category: "Mains",
        restaurant: REST_A_ID,
      },
    ],
    [
      FOOD_B1_ID,
      {
        _id: FOOD_B1_ID,
        name: "Margherita Pizza",
        image: "pizza.jpg",
        price: 250,
        isVeg: true,
        isAvailable: true,
        category: "Pizza",
        restaurant: REST_B_ID,
      },
    ],
    [
      FOOD_UNAVAIL_ID,
      {
        _id: FOOD_UNAVAIL_ID,
        name: "Sold Out Dish",
        image: "sold.jpg",
        price: 150,
        isVeg: true,
        isAvailable: false,
        category: "Mains",
        restaurant: REST_A_ID,
      },
    ],
  ]);

  // Map userId -> { user, restaurant, items: [{ food, quantity }], updatedAt }
  const carts = new Map();

  function buildCartDoc(rawCart) {
    if (!rawCart) return null;
    const populatedState = {
      user: rawCart.user,
      restaurant: rawCart.restaurant
        ? restaurants.get(String(rawCart.restaurant)) || null
        : null,
      items: rawCart.items.map((item) => ({
        food: foods.get(String(item.food)) || null,
        quantity: item.quantity,
      })),
      updatedAt: rawCart.updatedAt,
      async save() {
        rawCart.restaurant = populatedState.restaurant
          ? String(populatedState.restaurant._id || populatedState.restaurant)
          : null;
        rawCart.items = populatedState.items.map((entry) => ({
          food: entry.food?._id ? String(entry.food._id) : String(entry.food),
          quantity: entry.quantity,
        }));
        rawCart.updatedAt = new Date();
        return populatedState;
      },
    };
    return populatedState;
  }

  function matchesElemMatch(entry, matcher) {
    if (String(entry.food) !== String(matcher.food)) return false;
    if (matcher.quantity?.$lte !== undefined && !(entry.quantity <= matcher.quantity.$lte)) {
      return false;
    }
    return true;
  }

  mock.method(User, "findById", (id) => ({
    select: async () =>
      id === USER_1_ID || id === USER_2_ID
        ? { _id: id, role: "user", email: `${id}@example.com`, fullName: "Test" }
        : null,
  }));

  mock.method(Food, "findById", (id) => ({
    lean: async () => foods.get(String(id)) || null,
  }));

  mock.method(Restaurant, "findById", (id) => ({
    lean: async () => restaurants.get(String(id)) || null,
  }));

  mock.method(Cart, "findOne", (query) => {
    const raw = carts.get(String(query.user)) || null;
    const chain = {
      populate() {
        return chain;
      },
      async lean() {
        return raw ? structuredClone(raw) : null;
      },
      then(resolve, reject) {
        return Promise.resolve(buildCartDoc(raw)).then(resolve, reject);
      },
    };
    return chain;
  });

  mock.method(Cart, "create", async (payload) => {
    const userKey = String(payload.user);
    if (carts.has(userKey)) {
      const err = new Error("Duplicate");
      err.code = 11000;
      throw err;
    }
    const raw = {
      user: userKey,
      restaurant: payload.restaurant ? String(payload.restaurant) : null,
      items: (payload.items || []).map((i) => ({
        food: String(i.food),
        quantity: i.quantity,
      })),
      updatedAt: new Date(),
    };
    carts.set(userKey, raw);
    return buildCartDoc(raw);
  });

  mock.method(Cart, "findOneAndUpdate", async (query, update, options = {}) => {
    const userKey = String(query.user);
    let raw = carts.get(userKey);

    if (!raw) {
      if (!options.upsert) return null;
      raw = { user: userKey, restaurant: null, items: [], updatedAt: new Date() };
      carts.set(userKey, raw);
    }

    // Match query conditions
    if (query.restaurant && String(raw.restaurant) !== String(query.restaurant)) {
      return null;
    }
    if (query.$or) {
      const matchesOr = query.$or.some((cond) => {
        if (cond.restaurant === null) return raw.restaurant === null;
        if (cond.restaurant) return String(raw.restaurant) === String(cond.restaurant);
        if (cond.items?.$size === 0) return raw.items.length === 0;
        return false;
      });
      if (!matchesOr) return null;
    }
    if (query["items.food"]) {
      const cond = query["items.food"];
      if (typeof cond === "object" && cond.$ne) {
        if (raw.items.some((i) => String(i.food) === String(cond.$ne))) return null;
      } else {
        if (!raw.items.some((i) => String(i.food) === String(cond))) return null;
      }
    }
    if (query.items?.$elemMatch) {
      const idx = raw.items.findIndex((i) => matchesElemMatch(i, query.items.$elemMatch));
      if (idx === -1) return null;
      if (update.$inc?.["items.$.quantity"]) {
        raw.items[idx].quantity += update.$inc["items.$.quantity"];
        raw.updatedAt = new Date();
        return buildCartDoc(raw);
      }
    }

    if (update.$set) {
      if ("restaurant" in update.$set) {
        raw.restaurant = update.$set.restaurant ? String(update.$set.restaurant) : null;
      }
      if ("items" in update.$set) {
        raw.items = update.$set.items.map((i) => ({
          food: String(i.food),
          quantity: i.quantity,
        }));
      }
      if ("items.$.quantity" in update.$set) {
        const targetId = String(query["items.food"]);
        const item = raw.items.find((i) => String(i.food) === targetId);
        if (!item) return null;
        item.quantity = update.$set["items.$.quantity"];
      }
    }
    if (update.$push?.items) {
      raw.items.push({
        food: String(update.$push.items.food),
        quantity: update.$push.items.quantity,
      });
    }
    if (update.$pull?.items?.food) {
      const removeId = String(update.$pull.items.food);
      raw.items = raw.items.filter((i) => String(i.food) !== removeId);
    }

    raw.updatedAt = new Date();
    return buildCartDoc(raw);
  });

  return { carts, foods, restaurants };
}

describe("Module 4: Cart Persistence API (/api/cart)", () => {
  let app;

  beforeEach(() => {
    process.env.JWT_SECRET = TEST_SECRET;
    process.env.NODE_ENV = "test";
    app = createApp({ enableRateLimit: false });
  });

  afterEach(() => {
    mock.restoreAll();
  });

  it("7. rejects unauthenticated requests across all /api/cart endpoints", async () => {
    const checks = [
      request(app).get("/api/cart"),
      request(app).post("/api/cart/items").send({ foodId: FOOD_A1_ID }),
      request(app).patch(`/api/cart/items/${FOOD_A1_ID}`).send({ quantity: 2 }),
      request(app).delete(`/api/cart/items/${FOOD_A1_ID}`),
      request(app).delete("/api/cart"),
    ];

    for (const reqPromise of checks) {
      const res = await reqPromise;
      assert.equal(res.status, 401);
    }
  });

  it("1, 2, 3, 4, 5, 6 & 14. supports full cart lifecycle, server-trusted prices, and fresh persistence", async () => {
    setupInMemoryCartStore();
    const cookie = makeCookie(USER_1_ID);

    // 1. Empty cart initially
    const emptyRes = await request(app).get("/api/cart").set("Cookie", [cookie]);
    assert.equal(emptyRes.status, 200);
    assert.deepEqual(emptyRes.body.cart.items, []);
    assert.equal(emptyRes.body.cart.subtotal, 0);

    // 2. Add valid item (client-supplied fake price is ignored)
    const add1 = await request(app)
      .post("/api/cart/items")
      .set("Cookie", [cookie])
      .send({ foodId: FOOD_A1_ID, quantity: 1, price: 1 });
    assert.equal(add1.status, 201);
    assert.equal(add1.body.cart.items.length, 1);
    assert.equal(add1.body.cart.items[0].price, 280);
    assert.equal(add1.body.cart.subtotal, 280);

    // 3. Add same item again -> increments quantity instead of duplicating
    const addAgain = await request(app)
      .post("/api/cart/items")
      .set("Cookie", [cookie])
      .send({ foodId: FOOD_A1_ID, quantity: 2 });
    assert.equal(addAgain.status, 200);
    assert.equal(addAgain.body.cart.items.length, 1);
    assert.equal(addAgain.body.cart.items[0].quantity, 3);
    assert.equal(addAgain.body.cart.subtotal, 840);

    // 4. Update quantity
    const patchRes = await request(app)
      .patch(`/api/cart/items/${FOOD_A1_ID}`)
      .set("Cookie", [cookie])
      .send({ quantity: 5 });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.body.cart.items[0].quantity, 5);
    assert.equal(patchRes.body.cart.subtotal, 1400);

    // 14. Fresh GET persists state
    const freshGet = await request(app).get("/api/cart").set("Cookie", [cookie]);
    assert.equal(freshGet.status, 200);
    assert.equal(freshGet.body.cart.items[0].quantity, 5);
    assert.equal(freshGet.body.cart.restaurant.name, "Spice Garden");

    // 5. Remove item
    const delItem = await request(app)
      .delete(`/api/cart/items/${FOOD_A1_ID}`)
      .set("Cookie", [cookie]);
    assert.equal(delItem.status, 200);
    assert.equal(delItem.body.cart.items.length, 0);
    assert.equal(delItem.body.cart.restaurant, null);

    // 6. Add another item then clear cart
    await request(app)
      .post("/api/cart/items")
      .set("Cookie", [cookie])
      .send({ foodId: FOOD_A2_ID, quantity: 2 });
    const clearRes = await request(app).delete("/api/cart").set("Cookie", [cookie]);
    assert.equal(clearRes.status, 200);
    assert.deepEqual(clearRes.body.cart.items, []);
    assert.equal(clearRes.body.cart.subtotal, 0);
  });

  it("8. isolates carts per authenticated user", async () => {
    setupInMemoryCartStore();
    const cookie1 = makeCookie(USER_1_ID);
    const cookie2 = makeCookie(USER_2_ID);

    await request(app)
      .post("/api/cart/items")
      .set("Cookie", [cookie1])
      .send({ foodId: FOOD_A1_ID, quantity: 2 });

    // User 2 has empty cart and cannot modify/remove User 1's item
    const user2Cart = await request(app).get("/api/cart").set("Cookie", [cookie2]);
    assert.equal(user2Cart.status, 200);
    assert.equal(user2Cart.body.cart.items.length, 0);

    const user2Patch = await request(app)
      .patch(`/api/cart/items/${FOOD_A1_ID}`)
      .set("Cookie", [cookie2])
      .send({ quantity: 10 });
    assert.equal(user2Patch.status, 404);

    // User 1's cart remains intact
    const user1Cart = await request(app).get("/api/cart").set("Cookie", [cookie1]);
    assert.equal(user1Cart.body.cart.items[0].quantity, 2);
  });

  it("9, 10, 11 & 12. rejects invalid food IDs, unavailable food, mismatched restaurant, and invalid quantities", async () => {
    setupInMemoryCartStore();
    const cookie = makeCookie(USER_1_ID);

    // 9. Invalid foodId
    const badId = await request(app)
      .post("/api/cart/items")
      .set("Cookie", [cookie])
      .send({ foodId: "not-an-objectid", quantity: 1 });
    assert.equal(badId.status, 400);

    // 10. Unavailable food
    const unavail = await request(app)
      .post("/api/cart/items")
      .set("Cookie", [cookie])
      .send({ foodId: FOOD_UNAVAIL_ID, quantity: 1 });
    assert.equal(unavail.status, 400);

    // 11. Food belonging to another restaurant
    const wrongRest = await request(app)
      .post("/api/cart/items")
      .set("Cookie", [cookie])
      .send({ foodId: FOOD_B1_ID, restaurantId: REST_A_ID, quantity: 1 });
    assert.equal(wrongRest.status, 400);

    // 12. Invalid quantities
    for (const qty of [0, -2, 1.5, 100, "abc"]) {
      const badQty = await request(app)
        .post("/api/cart/items")
        .set("Cookie", [cookie])
        .send({ foodId: FOOD_A1_ID, quantity: qty });
      assert.equal(badQty.status, 400, `Expected 400 for quantity=${qty}`);
    }
  });

  it("13. enforces single-restaurant cart rule with 409 conflict and explicit replaceCart", async () => {
    setupInMemoryCartStore();
    const cookie = makeCookie(USER_1_ID);

    await request(app)
      .post("/api/cart/items")
      .set("Cookie", [cookie])
      .send({ foodId: FOOD_A1_ID, quantity: 2 });

    // Adding from Restaurant B without replaceCart -> 409 conflict, cart unchanged
    const conflictRes = await request(app)
      .post("/api/cart/items")
      .set("Cookie", [cookie])
      .send({ foodId: FOOD_B1_ID, quantity: 1 });
    assert.equal(conflictRes.status, 409);
    assert.equal(conflictRes.body.code, "DIFFERENT_RESTAURANT");

    const unchangedCart = await request(app).get("/api/cart").set("Cookie", [cookie]);
    assert.equal(unchangedCart.body.cart.items[0].foodId, FOOD_A1_ID);
    assert.equal(unchangedCart.body.cart.items[0].quantity, 2);

    // Confirming with replaceCart: true replaces cart atomically
    const replacedRes = await request(app)
      .post("/api/cart/items")
      .set("Cookie", [cookie])
      .send({ foodId: FOOD_B1_ID, quantity: 1, replaceCart: true });
    assert.equal(replacedRes.status, 200);
    assert.equal(replacedRes.body.cart.restaurant._id, REST_B_ID);
    assert.equal(replacedRes.body.cart.items.length, 1);
    assert.equal(replacedRes.body.cart.items[0].foodId, FOOD_B1_ID);
    assert.equal(replacedRes.body.cart.subtotal, 250);
  });
});
