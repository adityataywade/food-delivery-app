import User from "../models/user.model.js";
import { validateFullName, validateMobile } from "../utils/validators.js";

const ALLOWED_PROFILE_FIELDS = new Set(["fullName", "mobile"]);

export const getCurrentUser = async (req, res, next) => {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({ success: false, message: "Authentication required" });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    return res.status(200).json(user);
  } catch (error) {
    return next(error);
  }
};

export const getProfile = async (req, res, next) => {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({ success: false, message: "Authentication required" });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    return res.status(200).json({
      success: true,
      user,
    });
  } catch (error) {
    return next(error);
  }
};

export const updateProfile = async (req, res, next) => {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({ success: false, message: "Authentication required" });
    }

    const body = req.body ?? {};
    const keys = Object.keys(body);

    if (keys.includes("role")) {
      return res.status(403).json({
        success: false,
        message: "Role cannot be modified",
      });
    }

    const invalidKeys = keys.filter((key) => !ALLOWED_PROFILE_FIELDS.has(key));
    if (invalidKeys.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Only fullName and mobile can be updated",
      });
    }

    if (keys.length === 0) {
      return res.status(400).json({
        success: false,
        message: "At least one profile field (fullName or mobile) is required",
      });
    }

    const updates = {};

    if (body.fullName !== undefined) {
      const validName = validateFullName(body.fullName);
      if (!validName) {
        return res.status(400).json({
          success: false,
          message: "Full name must be between 2 and 80 characters",
        });
      }
      updates.fullName = validName;
    }

    if (body.mobile !== undefined) {
      const validMobile = validateMobile(body.mobile);
      if (!validMobile) {
        return res.status(400).json({
          success: false,
          message: "Mobile number must be exactly 10 digits",
        });
      }
      updates.mobile = validMobile;
    }

    const updatedUser = await User.findByIdAndUpdate(
      userId,
      { $set: updates },
      { returnDocument: "after", runValidators: true }
    );

    if (!updatedUser) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      user: updatedUser,
    });
  } catch (error) {
    return next(error);
  }
};
