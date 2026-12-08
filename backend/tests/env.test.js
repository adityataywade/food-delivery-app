import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getJwtSecret, validateEnv } from "../config/env.js";

describe("validateEnv", () => {
  const baseEnv = {
    MONGODB_URL: "mongodb://localhost:27017/zomato_test",
    JWT_SECRET: "test-secret-with-more-than-thirty-two-chars",
    NODE_ENV: "test",
    PORT: "8000",
  };

  it("returns frozen config when required variables are valid", () => {
    const config = validateEnv(baseEnv);
    assert.equal(Object.isFrozen(config), true);
    assert.equal(config.port, 8000);
    assert.equal(config.nodeEnv, "test");
    assert.equal(config.isProduction, false);
    assert.equal(config.corsOrigin, "http://localhost:5173");
  });

  it("throws without leaking secret values when required variables are missing", () => {
    assert.throws(
      () => validateEnv({ NODE_ENV: "test" }),
      /Missing required environment variables: MONGODB_URL, JWT_SECRET/
    );
  });

  it("rejects weak JWT_SECRET in production", () => {
    assert.throws(
      () =>
        validateEnv({
          ...baseEnv,
          NODE_ENV: "production",
          JWT_SECRET: "short-secret",
        }),
      /JWT_SECRET must be at least 32 characters in production/
    );
  });

  it("rejects invalid PORT values", () => {
    assert.throws(
      () => validateEnv({ ...baseEnv, PORT: "99999" }),
      /PORT must be an integer between 1 and 65535/
    );
  });

  it("supports PASS and PASSWORD fallback while requiring EMAIL pairing", () => {
    const withPass = validateEnv({
      ...baseEnv,
      EMAIL: "app@example.com",
      PASS: "app-pass",
    });
    assert.equal(withPass.emailPass, "app-pass");

    const withPasswordFallback = validateEnv({
      ...baseEnv,
      EMAIL: "app@example.com",
      PASSWORD: "fallback-pass",
    });
    assert.equal(withPasswordFallback.emailPass, "fallback-pass");

    assert.throws(
      () => validateEnv({ ...baseEnv, EMAIL: "app@example.com" }),
      /EMAIL and PASS must both be set/
    );
  });

  it("getJwtSecret throws when JWT_SECRET is absent", () => {
    assert.throws(() => getJwtSecret({}), /JWT_SECRET is not configured/);
  });
});
