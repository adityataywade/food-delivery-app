import { afterEach, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import request from "supertest";
import { createApp } from "../app.js";
import User from "../models/user.model.js";
import AppError from "../utils/AppError.js";
import { firebaseVerifier } from "../utils/firebaseAdmin.js";
import { mailService } from "../utils/mail.js";
import {
  MAX_OTP_ATTEMPTS,
  generateNumericOtp,
  hashOtp,
  hashResetToken,
} from "../utils/otp.js";

const TEST_SECRET = "module2-security-test-jwt-secret-at-least-32-chars";

function createFakeUserDoc(overrides = {}) {
  const doc = new User({
    _id: "507f1f77bcf86cd799439011",
    fullName: "Customer One",
    email: "customer@example.com",
    mobile: "9876543210",
    role: "user",
    authProvider: "local",
    ...overrides,
  });
  doc.save = async () => doc;
  return doc;
}

describe("Module 2: Authentication, OTP, Google OAuth & Profile Security", () => {
  let prevSecret;
  let prevNodeEnv;
  let app;

  beforeEach(() => {
    prevSecret = process.env.JWT_SECRET;
    prevNodeEnv = process.env.NODE_ENV;
    process.env.JWT_SECRET = TEST_SECRET;
    process.env.NODE_ENV = "test";
    app = createApp({ enableRateLimit: false });
  });

  afterEach(() => {
    if (prevSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevSecret;

    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;

    mock.restoreAll();
  });

  describe("Public signup & role escalation protection", () => {
    it("rejects owner and deliveryPerson roles on /api/auth/signup with 403", async () => {
      for (const attemptedRole of ["owner", "deliveryPerson", "admin"]) {
        const res = await request(app).post("/api/auth/signup").send({
          fullName: "Attacker",
          email: "attacker@example.com",
          password: "Password123",
          mobile: "9876543210",
          role: attemptedRole,
        });
        assert.equal(res.status, 403);
        assert.equal(res.body.success, false);
      }
    });

    it("creates only customer ('user') accounts and strips password in response", async () => {
      mock.method(User, "findOne", async () => null);
      let createdPayload = null;
      mock.method(User, "create", async (payload) => {
        createdPayload = payload;
        return createFakeUserDoc({
          fullName: payload.fullName,
          email: payload.email,
          mobile: payload.mobile,
          role: payload.role,
          password: payload.password,
        });
      });

      const res = await request(app).post("/api/auth/signup").send({
        fullName: "Jane Doe",
        email: "Jane@Example.com",
        password: "Password123",
        mobile: "9876543210",
      });

      assert.equal(res.status, 201);
      assert.equal(createdPayload.role, "user");
      assert.equal(createdPayload.email, "jane@example.com");
      assert.equal(res.body.role, "user");
      assert.equal("password" in res.body, false);
      assert.ok(res.headers["set-cookie"]?.[0]?.includes("HttpOnly"));
    });
  });

  describe("Firebase Google OAuth verification", () => {
    it("rejects missing or invalid Firebase ID tokens", async () => {
      const missingRes = await request(app).post("/api/auth/google-auth").send({
        email: "spoofed@example.com",
        role: "owner",
      });
      assert.equal(missingRes.status, 400);

      mock.method(firebaseVerifier, "verifyIdToken", async () => {
        throw new AppError("Invalid or expired Firebase ID token", 401);
      });

      const invalidRes = await request(app).post("/api/auth/google-auth").send({
        idToken: "forged-token",
        email: "spoofed@example.com",
        role: "owner",
      });
      assert.equal(invalidRes.status, 401);
      assert.equal(invalidRes.body.success, false);
    });

    it("ignores client-supplied email/role and creates user strictly from verified token claims", async () => {
      mock.method(firebaseVerifier, "verifyIdToken", async () => ({
        uid: "firebase-uid-999",
        email: "verified.user@gmail.com",
        email_verified: true,
        name: "Verified User",
      }));
      mock.method(User, "findOne", async () => null);
      let createdPayload = null;
      mock.method(User, "create", async (payload) => {
        createdPayload = payload;
        return createFakeUserDoc({
          fullName: payload.fullName,
          email: payload.email,
          role: payload.role,
          authProvider: payload.authProvider,
          firebaseUid: payload.firebaseUid,
        });
      });

      const res = await request(app).post("/api/auth/google-auth").send({
        idToken: "valid-firebase-id-token",
        email: "victim@example.com",
        role: "owner",
        fullName: "Fake Name",
      });

      assert.equal(res.status, 200);
      assert.equal(createdPayload.email, "verified.user@gmail.com");
      assert.equal(createdPayload.role, "user");
      assert.equal(createdPayload.authProvider, "google");
      assert.equal(createdPayload.firebaseUid, "firebase-uid-999");
      assert.equal(res.body.email, "verified.user@gmail.com");
      assert.equal(res.body.role, "user");
      assert.equal("firebaseUid" in res.body, false);
    });
  });

  describe("OTP generation, hashing, expiry, brute-force, and single-use reset", () => {
    it("generates 6-digit OTPs and stores only hashed OTPs (never plaintext)", async () => {
      const otp = generateNumericOtp();
      assert.match(otp, /^\d{6}$/);

      const user = createFakeUserDoc({ email: "otp@example.com" });
      mock.method(User, "findOne", async () => user);
      let mailedOtp = null;
      mock.method(mailService, "sendOtpMail", async (_to, sentOtp) => {
        mailedOtp = sentOtp;
      });

      const res = await request(app)
        .post("/api/auth/send-otp")
        .send({ email: "otp@example.com" });

      assert.equal(res.status, 200);
      assert.ok(mailedOtp);
      assert.notEqual(user.resetOtpHash, mailedOtp);
      assert.equal(user.resetOtpHash, hashOtp(user._id, mailedOtp));
    });

    it("prevents email enumeration on /api/auth/send-otp", async () => {
      mock.method(User, "findOne", async () => null);
      const mailSpy = mock.method(mailService, "sendOtpMail", async () => {});

      const res = await request(app)
        .post("/api/auth/send-otp")
        .send({ email: "nonexistent@example.com" });

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.equal(mailSpy.mock.callCount(), 0);
    });

    it("rejects expired OTPs and clears expired OTP state", async () => {
      const otp = "123456";
      const user = createFakeUserDoc({
        resetOtpHash: hashOtp("507f1f77bcf86cd799439011", otp),
        otpExpires: new Date(Date.now() - 10_000),
      });
      mock.method(User, "findOne", async () => user);

      const res = await request(app)
        .post("/api/auth/verify-otp")
        .send({ email: user.email, otp });

      assert.equal(res.status, 400);
      assert.equal(user.resetOtpHash, undefined);
      assert.equal(user.otpExpires, undefined);
    });

    it("locks out after MAX_OTP_ATTEMPTS invalid attempts and invalidates OTP", async () => {
      const user = createFakeUserDoc({
        resetOtpHash: hashOtp("507f1f77bcf86cd799439011", "654321"),
        otpExpires: new Date(Date.now() + 300_000),
        otpAttempts: 0,
      });
      mock.method(User, "findOne", async () => user);

      for (let i = 1; i < MAX_OTP_ATTEMPTS; i += 1) {
        const res = await request(app)
          .post("/api/auth/verify-otp")
          .send({ email: user.email, otp: "000000" });
        assert.equal(res.status, 400);
      }

      const lockoutRes = await request(app)
        .post("/api/auth/verify-otp")
        .send({ email: user.email, otp: "000000" });
      assert.equal(lockoutRes.status, 429);
      assert.equal(user.resetOtpHash, undefined);

      // Even the previously correct OTP can no longer be used after lockout
      const afterLockout = await request(app)
        .post("/api/auth/verify-otp")
        .send({ email: user.email, otp: "654321" });
      assert.equal(afterLockout.status, 400);
    });

    it("issues a single-use reset token on OTP verify and blocks token reuse", async () => {
      const otp = "482913";
      const user = createFakeUserDoc({
        resetOtpHash: hashOtp("507f1f77bcf86cd799439011", otp),
        otpExpires: new Date(Date.now() + 300_000),
      });
      mock.method(User, "findOne", async () => user);

      const verifyRes = await request(app)
        .post("/api/auth/verify-otp")
        .send({ email: user.email, otp });

      assert.equal(verifyRes.status, 200);
      assert.ok(verifyRes.body.resetToken);
      assert.equal(user.resetTokenHash, hashResetToken(verifyRes.body.resetToken));
      assert.equal(user.resetOtpHash, undefined);

      // First reset succeeds
      const resetRes1 = await request(app).post("/api/auth/reset-password").send({
        email: user.email,
        resetToken: verifyRes.body.resetToken,
        newPassword: "NewStrongPassword123",
      });
      assert.equal(resetRes1.status, 200);
      assert.equal(user.resetTokenHash, undefined);

      // Second reset attempt reusing same token fails
      const resetRes2 = await request(app).post("/api/auth/reset-password").send({
        email: user.email,
        resetToken: verifyRes.body.resetToken,
        newPassword: "AnotherPassword123",
      });
      assert.equal(resetRes2.status, 400);
      assert.equal(resetRes2.body.success, false);
    });
  });

  describe("User profile endpoints (GET/PATCH /api/user/profile)", () => {
    function issueCookieFor(userId) {
      const token = jwt.sign({ userId }, TEST_SECRET, { expiresIn: "1h" });
      return `token=${token}`;
    }

    it("rejects unauthorized access to /api/user/profile with 401", async () => {
      const getRes = await request(app).get("/api/user/profile");
      assert.equal(getRes.status, 401);

      const patchRes = await request(app)
        .patch("/api/user/profile")
        .send({ fullName: "Hacked" });
      assert.equal(patchRes.status, 401);
    });

    it("returns sanitized profile and blocks role escalation on PATCH", async () => {
      const user = createFakeUserDoc({
        password: "secret-password-hash",
        resetOtpHash: "otp-hash",
        resetTokenHash: "reset-hash",
      });

      mock.method(User, "findById", () => ({
        select: async () => user,
        then: (resolve, reject) => Promise.resolve(user).then(resolve, reject),
      }));

      const cookie = issueCookieFor(user._id);

      const getRes = await request(app)
        .get("/api/user/profile")
        .set("Cookie", [cookie]);
      assert.equal(getRes.status, 200);
      assert.equal(getRes.body.success, true);
      assert.equal(getRes.body.user.email, user.email);
      assert.equal("password" in getRes.body.user, false);
      assert.equal("resetOtpHash" in getRes.body.user, false);
      assert.equal("resetTokenHash" in getRes.body.user, false);

      // Attempt role escalation
      const escalateRes = await request(app)
        .patch("/api/user/profile")
        .set("Cookie", [cookie])
        .send({ role: "owner", fullName: "Valid Name" });
      assert.equal(escalateRes.status, 403);

      // Attempt immutable field modification
      const emailRes = await request(app)
        .patch("/api/user/profile")
        .set("Cookie", [cookie])
        .send({ email: "other@example.com" });
      assert.equal(emailRes.status, 400);

      // Invalid mobile validation
      const badMobileRes = await request(app)
        .patch("/api/user/profile")
        .set("Cookie", [cookie])
        .send({ mobile: "123" });
      assert.equal(badMobileRes.status, 400);

      // Valid update
      const updatedDoc = createFakeUserDoc({
        fullName: "Updated Name",
        mobile: "9988776655",
      });
      mock.method(User, "findByIdAndUpdate", async () => updatedDoc);

      const okRes = await request(app)
        .patch("/api/user/profile")
        .set("Cookie", [cookie])
        .send({ fullName: "Updated Name", mobile: "9988776655" });
      assert.equal(okRes.status, 200);
      assert.equal(okRes.body.user.fullName, "Updated Name");
      assert.equal(okRes.body.user.mobile, "9988776655");
      assert.equal("password" in okRes.body.user, false);
    });
  });
});
