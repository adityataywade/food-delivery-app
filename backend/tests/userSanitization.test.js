import { describe, it } from "node:test";
import assert from "node:assert/strict";
import User from "../models/user.model.js";

describe("User model serialization", () => {
  it("removes password, OTP, reset token, and internal auth fields from toJSON and toObject", () => {
    const userDoc = new User({
      fullName: "Test User",
      email: "Test@Example.com",
      password: "hashed-password-value",
      mobile: "9876543210",
      role: "user",
      authProvider: "google",
      firebaseUid: "firebase-uid-123",
      resetOtpHash: "hashed-otp-value",
      otpExpires: new Date(Date.now() + 60_000),
      otpAttempts: 2,
      resetTokenHash: "hashed-reset-token",
      resetTokenExpires: new Date(Date.now() + 60_000),
      isOtpVerified: true,
    });

    for (const serialized of [userDoc.toJSON(), userDoc.toObject()]) {
      assert.equal(serialized.fullName, "Test User");
      assert.equal(serialized.email, "test@example.com");
      assert.equal("password" in serialized, false);
      assert.equal("resetOtp" in serialized, false);
      assert.equal("resetOtpHash" in serialized, false);
      assert.equal("otpExpires" in serialized, false);
      assert.equal("otpAttempts" in serialized, false);
      assert.equal("isOtpVerified" in serialized, false);
      assert.equal("resetTokenHash" in serialized, false);
      assert.equal("resetTokenExpires" in serialized, false);
      assert.equal("firebaseUid" in serialized, false);
      assert.equal("__v" in serialized, false);
    }
  });
});
