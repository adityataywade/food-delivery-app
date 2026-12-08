import rateLimit from "express-rate-limit";

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

export function createRateLimiter({
  windowMs = FIFTEEN_MINUTES_MS,
  limit = 100,
  message = "Too many requests, please try again later.",
} = {}) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => Boolean(req.app?.locals?.disableRateLimit),
    message: {
      success: false,
      message,
    },
  });
}

export const apiLimiter = createRateLimiter({
  windowMs: FIFTEEN_MINUTES_MS,
  limit: 200,
  message: "Too many requests from this IP, please try again later.",
});

export const authLimiter = createRateLimiter({
  windowMs: FIFTEEN_MINUTES_MS,
  limit: 20,
  message: "Too many authentication attempts, please try again later.",
});

export const otpLimiter = createRateLimiter({
  windowMs: FIFTEEN_MINUTES_MS,
  limit: 5,
  message: "Too many OTP requests, please try again after 15 minutes.",
});
