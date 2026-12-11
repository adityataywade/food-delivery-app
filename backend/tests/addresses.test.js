import { afterEach, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import request from "supertest";
import { createApp } from "../app.js";
import User from "../models/user.model.js";

const TEST_SECRET = "module4-address-test-jwt-secret-at-least-32-chars";
const USER_1_ID = "507f1f77bcf86cd799439001";
const USER_2_ID = "507f1f77bcf86cd799439002";

function makeCookie(userId = USER_1_ID) {
  return `token=${jwt.sign({ userId }, TEST_SECRET, { expiresIn: "1h" })}`;
}

function setupInMemoryUserAddresses() {
  const users = new Map([
    [
      USER_1_ID,
      new User({
        _id: USER_1_ID,
        fullName: "Alice",
        email: "alice@example.com",
        mobile: "9876543210",
        role: "user",
        addresses: [],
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
        addresses: [],
      }),
    ],
  ]);

  for (const userDoc of users.values()) {
    userDoc.save = async () => userDoc;
  }

  mock.method(User, "findById", (id) => {
    const found = users.get(String(id)) || null;
    return {
      select: async () => found,
      then: (resolve, reject) => Promise.resolve(found).then(resolve, reject),
    };
  });

  return users;
}

const VALID_ADDRESS = {
  label: "Home",
  fullName: "Alice Sharma",
  mobile: "9876543210",
  houseNumber: "102-B",
  street: "MG Road",
  landmark: "Near City Mall",
  area: "Camp",
  city: "Amravati",
  state: "Maharashtra",
  pincode: "444601",
};

describe("Module 4: Saved Delivery Addresses API (/api/user/addresses)", () => {
  let app;

  beforeEach(() => {
    process.env.JWT_SECRET = TEST_SECRET;
    process.env.NODE_ENV = "test";
    app = createApp({ enableRateLimit: false });
  });

  afterEach(() => {
    mock.restoreAll();
  });

  it("requires authentication on all address endpoints", async () => {
    const checks = [
      request(app).get("/api/user/addresses"),
      request(app).post("/api/user/addresses").send(VALID_ADDRESS),
      request(app).patch("/api/user/addresses/507f1f77bcf86cd799439099").send({ city: "Pune" }),
      request(app).delete("/api/user/addresses/507f1f77bcf86cd799439099"),
      request(app).patch("/api/user/addresses/507f1f77bcf86cd799439099/default"),
    ];

    for (const reqPromise of checks) {
      const res = await reqPromise;
      assert.equal(res.status, 401);
    }
  });

  it("15 & 16. adds, updates, deletes, retrieves addresses, and maintains default address invariants", async () => {
    setupInMemoryUserAddresses();
    const cookie = makeCookie(USER_1_ID);

    // 1. Add first address -> becomes default automatically
    const add1 = await request(app)
      .post("/api/user/addresses")
      .set("Cookie", [cookie])
      .send(VALID_ADDRESS);
    assert.equal(add1.status, 201);
    assert.equal(add1.body.address.isDefault, true);
    assert.equal(add1.body.addresses.length, 1);
    const addr1Id = String(add1.body.address._id);

    // 2. Add second address with isDefault: false -> keeps first as default
    const add2 = await request(app)
      .post("/api/user/addresses")
      .set("Cookie", [cookie])
      .send({
        ...VALID_ADDRESS,
        label: "Work",
        houseNumber: "Suite 400",
        pincode: "411001",
        city: "Pune",
        isDefault: false,
      });
    assert.equal(add2.status, 201);
    assert.equal(add2.body.address.isDefault, false);
    assert.equal(add2.body.addresses.filter((a) => a.isDefault).length, 1);
    const addr2Id = String(add2.body.address._id);

    // 3. Switch default to second address
    const setDef = await request(app)
      .patch(`/api/user/addresses/${addr2Id}/default`)
      .set("Cookie", [cookie]);
    assert.equal(setDef.status, 200);
    assert.equal(
      setDef.body.addresses.find((a) => String(a._id) === addr2Id).isDefault,
      true
    );
    assert.equal(
      setDef.body.addresses.find((a) => String(a._id) === addr1Id).isDefault,
      false
    );

    // 4. Update first address
    const upd = await request(app)
      .patch(`/api/user/addresses/${addr1Id}`)
      .set("Cookie", [cookie])
      .send({ landmark: "Opposite Central Park", city: "Nagpur" });
    assert.equal(upd.status, 200);
    assert.equal(upd.body.address.city, "Nagpur");

    // 5. Delete current default address (addr2Id) -> addr1Id automatically becomes default
    const del = await request(app)
      .delete(`/api/user/addresses/${addr2Id}`)
      .set("Cookie", [cookie]);
    assert.equal(del.status, 200);
    assert.equal(del.body.addresses.length, 1);
    assert.equal(String(del.body.addresses[0]._id), addr1Id);
    assert.equal(del.body.addresses[0].isDefault, true);

    // 6. Retrieve addresses
    const listRes = await request(app).get("/api/user/addresses").set("Cookie", [cookie]);
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.addresses.length, 1);
    assert.equal("password" in listRes.body, false);
  });

  it("validates Indian PIN code, mobile, required fields, and blocks role escalation", async () => {
    setupInMemoryUserAddresses();
    const cookie = makeCookie(USER_1_ID);

    const badPin = await request(app)
      .post("/api/user/addresses")
      .set("Cookie", [cookie])
      .send({ ...VALID_ADDRESS, pincode: "012345" });
    assert.equal(badPin.status, 400);

    const badMobile = await request(app)
      .post("/api/user/addresses")
      .set("Cookie", [cookie])
      .send({ ...VALID_ADDRESS, mobile: "12345" });
    assert.equal(badMobile.status, 400);

    const roleEscalation = await request(app)
      .post("/api/user/addresses")
      .set("Cookie", [cookie])
      .send({ ...VALID_ADDRESS, role: "owner" });
    assert.equal(roleEscalation.status, 403);
  });

  it("17. prevents users from reading, modifying, or deleting another user's address", async () => {
    setupInMemoryUserAddresses();
    const cookie1 = makeCookie(USER_1_ID);
    const cookie2 = makeCookie(USER_2_ID);

    const add1 = await request(app)
      .post("/api/user/addresses")
      .set("Cookie", [cookie1])
      .send(VALID_ADDRESS);
    const user1AddrId = String(add1.body.address._id);

    const user2List = await request(app).get("/api/user/addresses").set("Cookie", [cookie2]);
    assert.equal(user2List.body.addresses.length, 0);

    const user2Patch = await request(app)
      .patch(`/api/user/addresses/${user1AddrId}`)
      .set("Cookie", [cookie2])
      .send({ city: "Hacked" });
    assert.equal(user2Patch.status, 404);

    const user2Delete = await request(app)
      .delete(`/api/user/addresses/${user1AddrId}`)
      .set("Cookie", [cookie2]);
    assert.equal(user2Delete.status, 404);

    const user2Default = await request(app)
      .patch(`/api/user/addresses/${user1AddrId}/default`)
      .set("Cookie", [cookie2]);
    assert.equal(user2Default.status, 404);
  });
});
