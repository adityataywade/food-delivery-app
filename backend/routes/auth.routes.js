import express from "express";
import {
  googleAuth,
  resetPassword,
  sendOtp,
  signIn,
  signOut,
  signUp,
  verifyOtp,
} from "../controllers/auth.controller.js";
import { authLimiter, otpLimiter } from "../middlewares/rateLimiter.js";

const authRouter = express.Router();

authRouter.post("/signup", authLimiter, signUp);
authRouter.post("/signin", authLimiter, signIn);
authRouter.get("/signout", signOut);
authRouter.post("/send-otp", otpLimiter, sendOtp);
authRouter.post("/verify-otp", otpLimiter, verifyOtp);
authRouter.post("/reset-password", otpLimiter, resetPassword);
authRouter.post("/google-auth", authLimiter, googleAuth);

export default authRouter;
