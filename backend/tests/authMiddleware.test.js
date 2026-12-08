import { afterEach, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import isAuth from "../middlewares/isAuth.js";
import requireRole from "../middlewares/requireRole.js";
import User from "../models/user.model.js";

const TEST_SECRET = "unit-test-jwt-secret-at-least-32-chars-long";

function createMockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe("isAuth and requireRole middlewares", () => {
  let prevSecret;

  beforeEach(() => {
    prevSecret = process.env.JWT_SECRET;
    process.env.JWT_SECRET = TEST_SECRET;
  });

  afterEach(() => {
    if (prevSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = prevSecret;
    }
    mock.restoreAll();
  });

  it("returns 401 when token cookie is missing", async () => {
    const req = { cookies: {} };
    const res = createMockRes();
    let nextCalled = false;

    await isAuth(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 401);
    assert.equal(res.body.success, false);
  });

  it("returns 401 when token is malformed", async () => {
    const req = { cookies: { token: "not.a.valid.jwt" } };
    const res = createMockRes();
    let nextCalled = false;

    await isAuth(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 401);
    assert.equal(res.body.message, "Invalid or expired token");
  });

  it("returns 401 when token is expired", async () => {
    const expiredToken = jwt.sign({ userId: "507f1f77bcf86cd799439011" }, TEST_SECRET, {
      expiresIn: "-10s",
    });
    const req = { cookies: { token: expiredToken } };
    const res = createMockRes();

    await isAuth(req, res, () => {});

    assert.equal(res.statusCode, 401);
    assert.equal(res.body.message, "Invalid or expired token");
  });

  it("returns 401 when authenticated user no longer exists in DB", async () => {
    const token = jwt.sign({ userId: "507f1f77bcf86cd799439011" }, TEST_SECRET, {
      expiresIn: "1h",
    });
    mock.method(User, "findById", () => ({
      select: async () => null,
    }));

    const req = { cookies: { token } };
    const res = createMockRes();

    await isAuth(req, res, () => {});

    assert.equal(res.statusCode, 401);
  });

  it("attaches req.userId and req.user for valid token and existing user", async () => {
    const fakeUser = {
      _id: "507f1f77bcf86cd799439011",
      role: "owner",
      email: "owner@example.com",
      fullName: "Owner User",
    };
    const token = jwt.sign({ userId: fakeUser._id }, TEST_SECRET, {
      expiresIn: "1h",
    });
    mock.method(User, "findById", () => ({
      select: async () => fakeUser,
    }));

    const req = { cookies: { token } };
    const res = createMockRes();
    let nextCalled = false;

    await isAuth(req, res, (err) => {
      assert.equal(err, undefined);
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.equal(req.userId, fakeUser._id);
    assert.deepEqual(req.user, fakeUser);
  });

  it("requireRole enforces allowed roles with 401/403", () => {
    const guard = requireRole("owner", "admin");

    const unauthRes = createMockRes();
    guard({}, unauthRes, () => {});
    assert.equal(unauthRes.statusCode, 401);

    const forbiddenRes = createMockRes();
    guard({ user: { role: "user" } }, forbiddenRes, () => {});
    assert.equal(forbiddenRes.statusCode, 403);

    const allowedRes = createMockRes();
    let allowedNext = false;
    guard({ user: { role: "owner" } }, allowedRes, () => {
      allowedNext = true;
    });
    assert.equal(allowedNext, true);
  });
});
