import User from "../models/user.model.js";
import bcrypt from "bcryptjs";
import genToken from "../utils/token.js";
import { sendOtpMail } from "../utils/mail.js";
import { getAuthCookieOptions, getClearCookieOptions } from "../utils/cookies.js";

export const signUp = async (req, res, next) => {
  try {
    const { fullName, email, password, mobile, role } = req.body ?? {};
    if (!fullName || !email || typeof password !== "string" || typeof mobile !== "string" || !role) {
      return res.status(400).json({ success: false, message: "All fields are required" });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(400).json({ success: false, message: "User Already Exist" });
    }
    if (password.length < 6) {
      return res.status(400).json({ success: false, message: "Password must be atleast 6 characters" });
    }
    if (mobile.trim().length !== 10) {
      return res.status(400).json({ success: false, message: "Mobile number must be 10 digits" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({
      fullName: String(fullName).trim(),
      email: normalizedEmail,
      role,
      mobile: mobile.trim(),
      password: hashedPassword,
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
    const { email, password } = req.body ?? {};
    if (!email || typeof password !== "string" || !password) {
      return res.status(400).json({ success: false, message: "Email and password are required" });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      return res.status(400).json({ success: false, message: "User Not Exist" });
    }

    if (!user.password) {
      return res.status(400).json({ success: false, message: "Please sign in with Google for this account" });
    }

    const passwordMatches = await bcrypt.compare(password, user.password);
    if (!passwordMatches) {
      return res.status(400).json({ success: false, message: "Incorrect Password." });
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
    const { email } = req.body ?? {};
    if (!email) {
      return res.status(400).json({ success: false, message: "Email is required" });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      return res.status(400).json({ success: false, message: "User Not Exist" });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    user.resetOtp = otp;
    user.otpExpires = Date.now() + 5 * 60 * 1000;
    user.isOtpVerified = false;
    await user.save();
    await sendOtpMail(normalizedEmail, otp);

    return res.status(200).json({ success: true, message: "Otp sent Successfully" });
  } catch (error) {
    return next(error);
  }
};

export const verifyOtp = async (req, res, next) => {
  try {
    const { email, otp } = req.body ?? {};
    if (!email || !otp) {
      return res.status(400).json({ success: false, message: "Email and OTP are required" });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });

    if (!user || user.resetOtp !== otp || user.otpExpires < Date.now()) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired OTP",
      });
    }

    user.resetOtp = undefined;
    user.otpExpires = undefined;
    user.isOtpVerified = true;

    await user.save();

    return res.status(200).json({
      success: true,
      message: "OTP verified successfully",
    });
  } catch (error) {
    return next(error);
  }
};

export const resetPassword = async (req, res, next) => {
  try {
    const { email, newPassword } = req.body ?? {};
    if (!email || typeof newPassword !== "string" || newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Valid email and password (at least 6 characters) are required",
      });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });
    if (!user || !user.isOtpVerified) {
      return res.status(400).json({ success: false, message: "Otp verification required" });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    user.password = hashedPassword;
    user.isOtpVerified = false;
    await user.save();

    return res.status(200).json({ success: true, message: "Reset Password Successfully" });
  } catch (error) {
    return next(error);
  }
};

export const googleAuth = async (req, res, next) => {
  try {
    const { fullName, email, mobile, role } = req.body ?? {};
    if (!email) {
      return res.status(400).json({ success: false, message: "Email is required" });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    let user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      user = await User.create({
        fullName,
        email: normalizedEmail,
        mobile,
        role,
      });
    }

    const token = await genToken(user._id);
    res.cookie("token", token, getAuthCookieOptions());

    return res.status(200).json(user);
  } catch (error) {
    return next(error);
  }
};
