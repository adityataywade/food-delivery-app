import Restaurant from "../models/restaurant.model.js";
import { validateRestaurantPayload } from "../utils/ownerValidators.js";
import { joinOwnerSocketsToRestaurant } from "../utils/socketEvents.js";

export const getOwnerRestaurant = async (req, res, next) => {
  try {
    const restaurant = await Restaurant.findOne({ owner: req.userId })
      .select("-__v -priceForTwo")
      .lean();

    if (!restaurant) {
      return res.status(404).json({
        success: false,
        code: "OWNER_RESTAURANT_NOT_FOUND",
        message: "No restaurant is assigned to your owner account",
      });
    }

    return res.status(200).json({
      success: true,
      restaurant,
    });
  } catch (error) {
    return next(error);
  }
};

export const createOwnerRestaurant = async (req, res, next) => {
  try {
    const existing = await Restaurant.findOne({ owner: req.userId }).lean();
    if (existing) {
      return res.status(409).json({
        success: false,
        message: "Your account already manages a restaurant",
      });
    }

    const payload = validateRestaurantPayload(req.body, { partial: false });

    const restaurant = await Restaurant.create({
      ...payload,
      owner: req.userId,
    });

    joinOwnerSocketsToRestaurant(req.userId, restaurant._id);

    return res.status(201).json({
      success: true,
      message: "Restaurant created successfully",
      restaurant,
    });
  } catch (error) {
    return next(error);
  }
};

export const updateOwnerRestaurant = async (req, res, next) => {
  try {
    const updates = validateRestaurantPayload(req.body, { partial: true });

    const updated = await Restaurant.findOneAndUpdate(
      { _id: req.ownerRestaurant._id, owner: req.userId },
      { $set: updates },
      { returnDocument: "after", runValidators: true }
    );

    if (!updated) {
      return res.status(404).json({
        success: false,
        message: "Restaurant not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Restaurant profile updated successfully",
      restaurant: updated,
    });
  } catch (error) {
    return next(error);
  }
};

export const updateOwnerRestaurantStatus = async (req, res, next) => {
  try {
    if (typeof req.body?.isOpen !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "isOpen must be a boolean",
      });
    }

    const updated = await Restaurant.findOneAndUpdate(
      { _id: req.ownerRestaurant._id, owner: req.userId },
      { $set: { isOpen: req.body.isOpen } },
      { returnDocument: "after" }
    );

    if (!updated) {
      return res.status(404).json({
        success: false,
        message: "Restaurant not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: updated.isOpen
        ? "Restaurant is now open for orders"
        : "Restaurant is now closed",
      restaurant: updated,
    });
  } catch (error) {
    return next(error);
  }
};
