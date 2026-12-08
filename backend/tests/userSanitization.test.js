import { describe, it } from "node:test";
import assert from "node:assert/strict";
import User from "../models/user.model.js";

describe("User model serialization", () => {
  it("removes password and OTP fields from toJSON and toObject", () => {
    const userDoc = new User({
      fullName: "Test User",
      email: "Test@Example.com",
      password: "hashed-password-value",
      mobile: "9876543210",
      role: "user",
      resetOtp: "123456",
      isOtpVerified: true,
      otpExpires: new Date(Date.now() + 60_000),
    });

    const json = userDoc.toJSON();
    assert.equal(json.fullName, "Test User");
    assert.equal(json.email, "test@example.com");
    assert.equal("password" in json, false);
    assert.equal("resetOtp" in json, false);
    assert.equal("otpExpires" in json, false);
    assert.equal("isOtpVerified" in json, false);
    assert.equal("__v" in json, false);

    const obj = userDoc.toObject();
    assert.equal("password" in obj, false);
    assert.equal("resetOtp" in obj, false);
    assert.equal("otpExpires" in obj, false);
    assert.equal("isOtpVerified" in obj, false);
  });
});
