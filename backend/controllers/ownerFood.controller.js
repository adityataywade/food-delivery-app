import mongoose from "mongoose";
import Food from "../models/food.model.js";
import AppError from "../utils/AppError.js";
import { escapeRegex } from "../utils/discoveryValidators.js";
import { validateFoodPayload } from "../utils/ownerValidators.js";

export const getOwnerFoods = async (req, res, next) => {
  try {
    const restaurantId = req.ownerRestaurant._id;
    const filter = { restaurant: restaurantId };

    if (typeof req.query.q === "string" && req.query.q.trim()) {
      const q = req.query.q.trim().slice(0, 100);
      filter.name = { $regex: new RegExp(escapeRegex(q), "i") };
    }

    if (
      typeof req.query.category === "string" &&
      req.query.category.trim() &&
      req.query.category.trim().toLowerCase() !== "all"
    ) {
      filter.category = {
        $regex: new RegExp(`^${escapeRegex(req.query.category.trim())}$`, "i"),
      };
    }

    if (req.query.isVeg === "true") filter.isVeg = true;
    else if (req.query.isVeg === "false") filter.isVeg = false;

    if (req.query.isAvailable === "true") filter.isAvailable = true;
    else if (req.query.isAvailable === "false") filter.isAvailable = false;

    const rawPage = req.query.page ? Number(req.query.page) : 1;
    const rawLimit = req.query.limit ? Number(req.query.limit) : 20;
    if (!Number.isInteger(rawPage) || rawPage < 1) {
      throw new AppError("page must be a positive integer", 400);
    }
    if (!Number.isInteger(rawLimit) || rawLimit < 1 || rawLimit > 50) {
      throw new AppError("limit must be an integer between 1 and 50", 400);
    }

    const skip = (rawPage - 1) * rawLimit;

    const [foods, totalFoods, rawCategories] = await Promise.all([
      Food.find(filter)
        .select("-__v")
        .sort({ createdAt: -1, _id: 1 })
        .skip(skip)
        .limit(rawLimit)
        .lean(),
      Food.countDocuments(filter),
      Food.distinct("category", { restaurant: restaurantId }),
    ]);

    const categories = (Array.isArray(rawCategories) ? rawCategories : [])
      .filter((c) => typeof c === "string" && c.trim().length > 0)
      .map((c) => c.trim())
      .sort((a, b) => a.localeCompare(b));

    const totalPages = totalFoods === 0 ? 0 : Math.ceil(totalFoods / rawLimit);

    return res.status(200).json({
      success: true,
      count: foods.length,
      foods,
      categories,
      pagination: {
        currentPage: rawPage,
        limit: rawLimit,
        totalFoods,
        totalPages,
        hasNextPage: rawPage < totalPages,
        hasPrevPage: rawPage > 1 && totalPages > 0,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const createOwnerFood = async (req, res, next) => {
  try {
    const payload = validateFoodPayload(req.body, { partial: false });

    const food = await Food.create({
      ...payload,
      restaurant: req.ownerRestaurant._id,
    });

    return res.status(201).json({
      success: true,
      message: "Food item created successfully",
      food,
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "A food item with this name already exists in your menu",
      });
    }
    return next(error);
  }
};

export const updateOwnerFood = async (req, res, next) => {
  try {
    const { foodId } = req.params;
    if (!mongoose.isValidObjectId(foodId)) {
      return res.status(400).json({ success: false, message: "Invalid food ID" });
    }

    const updates = validateFoodPayload(req.body, { partial: true });

    const updated = await Food.findOneAndUpdate(
      { _id: foodId, restaurant: req.ownerRestaurant._id },
      { $set: updates },
      { returnDocument: "after", runValidators: true }
    );

    if (!updated) {
      return res.status(404).json({
        success: false,
        message: "Food item not found in your restaurant menu",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Food item updated successfully",
      food: updated,
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Another food item with this name already exists in your menu",
      });
    }
    return next(error);
  }
};

export const toggleOwnerFoodAvailability = async (req, res, next) => {
  try {
    const { foodId } = req.params;
    if (!mongoose.isValidObjectId(foodId)) {
      return res.status(400).json({ success: false, message: "Invalid food ID" });
    }

    if (typeof req.body?.isAvailable !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "isAvailable must be a boolean",
      });
    }

    const updated = await Food.findOneAndUpdate(
      { _id: foodId, restaurant: req.ownerRestaurant._id },
      { $set: { isAvailable: req.body.isAvailable } },
      { returnDocument: "after" }
    );

    if (!updated) {
      return res.status(404).json({
        success: false,
        message: "Food item not found in your restaurant menu",
      });
    }

    return res.status(200).json({
      success: true,
      message: updated.isAvailable
        ? "Food item marked as available"
        : "Food item marked as unavailable",
      food: updated,
    });
  } catch (error) {
    return next(error);
  }
};

export const deleteOwnerFood = async (req, res, next) => {
  try {
    const { foodId } = req.params;
    if (!mongoose.isValidObjectId(foodId)) {
      return res.status(400).json({ success: false, message: "Invalid food ID" });
    }

    const deleted = await Food.findOneAndDelete({
      _id: foodId,
      restaurant: req.ownerRestaurant._id,
    });

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Food item not found in your restaurant menu",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Food item deleted successfully",
    });
  } catch (error) {
    return next(error);
  }
};
