import bcrypt from "bcryptjs";
import User from "../models/user.model.js";
import genToken from "../utils/token.js";
import { mailService } from "../utils/mail.js";
import { firebaseVerifier } from "../utils/firebaseAdmin.js";
import { getAuthCookieOptions, getClearCookieOptions } from "../utils/cookies.js";
import {
  MAX_OTP_ATTEMPTS,
  OTP_RESEND_COOLDOWN_MS,
  OTP_TTL_MS,
  RESET_TOKEN_TTL_MS,
  generateNumericOtp,
  generateResetToken,
  hashOtp,
  hashResetToken,
  safeEqualHex,
} from "../utils/otp.js";
import {
  isValidEmail,
  isValidOtpFormat,
  isValidPassword,
  normalizeEmail,
  validateFullName,
  validateMobile,
} from "../utils/validators.js";

const GENERIC_OTP_SENT_MESSAGE =
  "If an account exists for this email, an OTP has been sent.";

export const signUp = async (req, res, next) => {
  try {
    const body = req.body ?? {};

    if (body.role !== undefined && body.role !== "user") {
      return res.status(403).json({
        success: false,
        message: "Only customer accounts can be created via public signup",
      });
    }

    const fullName = validateFullName(body.fullName);
    if (!fullName) {
      return res.status(400).json({
        success: false,
        message: "Full name must be between 2 and 80 characters",
      });
    }

    if (!isValidEmail(body.email)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email address",
      });
    }
    const email = normalizeEmail(body.email);

    if (!isValidPassword(body.password)) {
      return res.status(400).json({
        success: false,
        message: "Password must be between 6 and 128 characters",
      });
    }

    const mobile = validateMobile(body.mobile);
    if (!mobile) {
      return res.status(400).json({
        success: false,
        message: "Mobile number must be exactly 10 digits",
      });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists",
      });
    }

    const hashedPassword = await bcrypt.hash(body.password, 10);
    const user = await User.create({
      fullName,
      email,
      mobile,
      password: hashedPassword,
      role: "user",
      authProvider: "local",
    });

    const token = await genToken(user._id);
    res.cookie("token", token, getAuthCookieOptions());

    return res.status(201).json(user);
  } catch (error) {
    return next(error);
  }
};

export const signIn = async (req, res, next) => {
  try {
    const body = req.body ?? {};
    if (!isValidEmail(body.email) || typeof body.password !== "string" || !body.password) {
      return res.status(400).json({
        success: false,
        message: "Valid email and password are required",
      });
    }

    const email = normalizeEmail(body.email);
    const user = await User.findOne({ email });
    if (!user || !user.password) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    const passwordMatches = await bcrypt.compare(body.password, user.password);
    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    const token = await genToken(user._id);
    res.cookie("token", token, getAuthCookieOptions());

    return res.status(200).json(user);
  } catch (error) {
    return next(error);
  }
};

export const signOut = async (_req, res, next) => {
  try {
    res.clearCookie("token", getClearCookieOptions());
    return res.status(200).json({ success: true, message: "Log Out Successfully" });
  } catch (error) {
    return next(error);
  }
};

export const sendOtp = async (req, res, next) => {
  try {
    const body = req.body ?? {};
    if (!isValidEmail(body.email)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email address",
      });
    }

    const email = normalizeEmail(body.email);
    const user = await User.findOne({ email });

    if (user) {
      const activeOtpRemainingMs = user.otpExpires
        ? user.otpExpires.getTime() - Date.now()
        : 0;
      const issuedWithinCooldown =
        user.resetOtpHash && activeOtpRemainingMs > OTP_TTL_MS - OTP_RESEND_COOLDOWN_MS;

      if (!issuedWithinCooldown) {
        const otp = generateNumericOtp();
        user.resetOtpHash = hashOtp(user._id, otp);
        user.otpExpires = new Date(Date.now() + OTP_TTL_MS);
        user.otpAttempts = 0;
        user.resetTokenHash = undefined;
        user.resetTokenExpires = undefined;
        user.isOtpVerified = false;
        await user.save();
        await mailService.sendOtpMail(email, otp);
      }
    }

    return res.status(200).json({
      success: true,
      message: GENERIC_OTP_SENT_MESSAGE,
    });
  } catch (error) {
    return next(error);
  }
};

export const verifyOtp = async (req, res, next) => {
  try {
    const body = req.body ?? {};
    if (!isValidEmail(body.email) || !isValidOtpFormat(body.otp)) {
      return res.status(400).json({
        success: false,
        message: "Valid email and 6-digit OTP are required",
      });
    }

    const email = normalizeEmail(body.email);
    const otp = body.otp.trim();
    const user = await User.findOne({ email });

    if (!user || !user.resetOtpHash || !user.otpExpires) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired OTP",
      });
    }

    if (user.otpExpires.getTime() < Date.now()) {
      user.resetOtpHash = undefined;
      user.otpExpires = undefined;
      user.otpAttempts = 0;
      await user.save();

      return res.status(400).json({
        success: false,
        message: "Invalid or expired OTP",
      });
    }

    if ((user.otpAttempts || 0) >= MAX_OTP_ATTEMPTS) {
      user.resetOtpHash = undefined;
      user.otpExpires = undefined;
      await user.save();

      return res.status(429).json({
        success: false,
        message: "Too many invalid OTP attempts. Please request a new OTP.",
      });
    }

    const expectedHash = hashOtp(user._id, otp);
    const matches = safeEqualHex(user.resetOtpHash, expectedHash);

    if (!matches) {
      user.otpAttempts = (user.otpAttempts || 0) + 1;
      const exhausted = user.otpAttempts >= MAX_OTP_ATTEMPTS;
      if (exhausted) {
        user.resetOtpHash = undefined;
        user.otpExpires = undefined;
      }
      await user.save();

      if (exhausted) {
        return res.status(429).json({
          success: false,
          message: "Too many invalid OTP attempts. Please request a new OTP.",
        });
      }

      return res.status(400).json({
        success: false,
        message: "Invalid or expired OTP",
      });
    }

    const resetToken = generateResetToken();
    user.resetOtpHash = undefined;
    user.otpExpires = undefined;
    user.otpAttempts = 0;
    user.isOtpVerified = false;
    user.resetTokenHash = hashResetToken(resetToken);
    user.resetTokenExpires = new Date(Date.now() + RESET_TOKEN_TTL_MS);
    await user.save();

    return res.status(200).json({
      success: true,
      message: "OTP verified successfully",
      resetToken,
    });
  } catch (error) {
    return next(error);
  }
};

export const resetPassword = async (req, res, next) => {
  try {
    const body = req.body ?? {};
    if (
      !isValidEmail(body.email) ||
      typeof body.resetToken !== "string" ||
      !body.resetToken.trim() ||
      !isValidPassword(body.newPassword)
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid email, reset token, and password (6-128 characters) are required",
      });
    }

    const email = normalizeEmail(body.email);
    const resetToken = body.resetToken.trim();
    const user = await User.findOne({ email });

    const isTokenValid =
      user &&
      user.resetTokenHash &&
      user.resetTokenExpires &&
      user.resetTokenExpires.getTime() >= Date.now() &&
      safeEqualHex(user.resetTokenHash, hashResetToken(resetToken));

    if (!isTokenValid) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired password reset token",
      });
    }

    user.password = await bcrypt.hash(body.newPassword, 10);
    user.resetTokenHash = undefined;
    user.resetTokenExpires = undefined;
    user.isOtpVerified = false;
    await user.save();

    return res.status(200).json({
      success: true,
      message: "Password reset successfully",
    });
  } catch (error) {
    return next(error);
  }
};

export const googleAuth = async (req, res, next) => {
  try {
    const body = req.body ?? {};
    const decodedToken = await firebaseVerifier.verifyIdToken(body.idToken);

    const email = normalizeEmail(decodedToken.email);
    const firebaseUid = decodedToken.uid;
    const tokenName = validateFullName(decodedToken.name) || email.split("@")[0].slice(0, 80);

    let optionalMobile = "";
    if (body.mobile !== undefined && String(body.mobile).trim() !== "") {
      optionalMobile = validateMobile(String(body.mobile));
      if (!optionalMobile) {
        return res.status(400).json({
          success: false,
          message: "Mobile number must be exactly 10 digits",
        });
      }
    }

    let user = await User.findOne({ email });
    if (!user) {
      user = await User.create({
        fullName: tokenName,
        email,
        mobile: optionalMobile,
        role: "user",
        authProvider: "google",
        firebaseUid,
      });
    } else if (!user.firebaseUid && firebaseUid) {
      user.firebaseUid = firebaseUid;
      await user.save();
    }

    const token = await genToken(user._id);
    res.cookie("token", token, getAuthCookieOptions());

    return res.status(200).json(user);
  } catch (error) {
    return next(error);
  }
};
