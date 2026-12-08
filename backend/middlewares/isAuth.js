import jwt from "jsonwebtoken";
import { getJwtSecret } from "../config/env.js";
import User from "../models/user.model.js";

const JWT_ERROR_NAMES = new Set([
  "JsonWebTokenError",
  "TokenExpiredError",
  "NotBeforeError",
]);

const isAuth = async (req, res, next) => {
  try {
    const token = req.cookies?.token;
    if (!token || typeof token !== "string") {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const secret = getJwtSecret();
    let decoded;
    try {
      decoded = jwt.verify(token, secret);
    } catch (error) {
      if (JWT_ERROR_NAMES.has(error.name)) {
        return res.status(401).json({
          success: false,
          message: "Invalid or expired token",
        });
      }
      throw error;
    }

    if (!decoded?.userId) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired token",
      });
    }

    const user = await User.findById(decoded.userId).select("_id role email fullName");
    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    req.userId = String(user._id);
    req.user = user;
    return next();
  } catch (error) {
    return next(error);
  }
};

export default isAuth;
