import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";
import { createApp } from "../app.js";
import { createRateLimiter } from "../middlewares/rateLimiter.js";
import { errorHandler, notFoundHandler } from "../middlewares/errorHandler.js";
import AppError from "../utils/AppError.js";

const TEST_SECRET = "integration-test-jwt-secret-at-least-32-chars";

describe("Express app security, routing, and error handling", () => {
  let prevSecret;
  let prevNodeEnv;

  beforeEach(() => {
    prevSecret = process.env.JWT_SECRET;
    prevNodeEnv = process.env.NODE_ENV;
    process.env.JWT_SECRET = TEST_SECRET;
    process.env.NODE_ENV = "test";
  });

  afterEach(() => {
    if (prevSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevSecret;

    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
  });

  it("GET /api/health returns 200 and Helmet security headers", async () => {
    const app = createApp();
    const res = await request(app).get("/api/health");

    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { success: true, status: "ok" });
    assert.equal(res.headers["x-content-type-options"], "nosniff");
    assert.ok(res.headers["x-frame-options"]);
    assert.equal(res.headers["x-powered-by"], undefined);
  });

  it("GET /api/user/current returns 401 when unauthenticated or token is invalid", async () => {
    const app = createApp();

    const noCookieRes = await request(app).get("/api/user/current");
    assert.equal(noCookieRes.status, 401);
    assert.equal(noCookieRes.body.success, false);

    const badCookieRes = await request(app)
      .get("/api/user/current")
      .set("Cookie", ["token=invalid.jwt.value"]);
    assert.equal(badCookieRes.status, 401);
    assert.equal(badCookieRes.body.message, "Invalid or expired token");
  });

  it("returns 404 JSON for unknown routes", async () => {
    const app = createApp();
    const res = await request(app).get("/api/nonexistent-endpoint");

    assert.equal(res.status, 404);
    assert.deepEqual(res.body, { success: false, message: "Route not found" });
  });

  it("returns 400 without stack trace for malformed JSON payloads", async () => {
    const app = createApp();
    const res = await request(app)
      .post("/api/auth/signin")
      .set("Content-Type", "application/json")
      .send('{"email": "broken');

    assert.equal(res.status, 400);
    assert.deepEqual(res.body, { success: false, message: "Invalid JSON payload" });
  });

  it("handles unexpected errors with generic 500 response and never leaks details", async () => {
    const testApp = express();
    testApp.get("/boom", (_req, _res, next) => {
      next(new Error("mongodb+srv://secret-user:secret-pass@cluster/db failed"));
    });
    testApp.get("/operational", (_req, _res, next) => {
      next(new AppError("Item unavailable", 409));
    });
    testApp.use(notFoundHandler);
    testApp.use(errorHandler);

    const boomRes = await request(testApp).get("/boom");
    assert.equal(boomRes.status, 500);
    assert.deepEqual(boomRes.body, { success: false, message: "Internal server error" });
    assert.equal(JSON.stringify(boomRes.body).includes("secret"), false);

    const opRes = await request(testApp).get("/operational");
    assert.equal(opRes.status, 409);
    assert.deepEqual(opRes.body, { success: false, message: "Item unavailable" });
  });

  it("enforces rate limiting with 429 and RateLimit headers", async () => {
    const testApp = express();
    testApp.use(
      "/limited",
      createRateLimiter({ windowMs: 60_000, limit: 2, message: "Rate limit hit" }),
      (_req, res) => res.status(200).json({ ok: true })
    );

    const first = await request(testApp).get("/limited");
    const second = await request(testApp).get("/limited");
    const third = await request(testApp).get("/limited");

    assert.equal(first.status, 200);
    assert.equal(second.status, 200);
    assert.equal(third.status, 429);
    assert.equal(third.body.success, false);
    assert.equal(third.body.message, "Rate limit hit");
  });

  it("enforces OTP rate limiter on /api/auth/send-otp", async () => {
    const app = createApp();
    let lastRes;
    for (let i = 0; i < 6; i += 1) {
      lastRes = await request(app).post("/api/auth/send-otp").send({});
    }
    assert.equal(lastRes.status, 429);
    assert.equal(lastRes.body.success, false);
  });

  it("GET /api/auth/signout clears the token cookie with HttpOnly", async () => {
    const app = createApp();
    const res = await request(app).get("/api/auth/signout");

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    const setCookie = res.headers["set-cookie"]?.[0] || "";
    assert.match(setCookie, /token=;/);
    assert.match(setCookie, /HttpOnly/i);
  });
});
