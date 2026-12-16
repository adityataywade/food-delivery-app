import mongoose from "mongoose";
import Cart from "../models/cart.model.js";
import Food from "../models/food.model.js";
import Restaurant from "../models/restaurant.model.js";
import {
  MAX_ITEM_QUANTITY,
  formatPopulatedCart,
  parseCartQuantity,
} from "../utils/cartHelpers.js";

async function loadAndCleanCart(userId) {
  const cartDoc = await Cart.findOne({ user: userId })
    .populate("restaurant", "_id name image address deliveryTime isOpen")
    .populate("items.food", "_id name image price isVeg isAvailable category restaurant");

  if (!cartDoc) {
    return {
      restaurant: null,
      items: [],
      subtotal: 0,
      itemCount: 0,
      updatedAt: null,
    };
  }

  const { staleDetected, cart } = formatPopulatedCart(cartDoc);

  if (staleDetected) {
    const validIds = new Set(cart.items.map((item) => item.foodId));
    cartDoc.items = cartDoc.items.filter((entry) => {
      const id = entry?.food?._id ? String(entry.food._id) : String(entry?.food);
      return validIds.has(id);
    });
    if (cartDoc.items.length === 0) {
      cartDoc.restaurant = null;
    }
    await cartDoc.save();
  }

  return cart;
}

export const getCart = async (req, res, next) => {
  try {
    const cart = await loadAndCleanCart(req.userId);
    return res.status(200).json({
      success: true,
      cart,
    });
  } catch (error) {
    return next(error);
  }
};

export const addCartItem = async (req, res, next) => {
  try {
    const body = req.body ?? {};
    const { foodId, restaurantId, replaceCart = false } = body;

    if (!mongoose.isValidObjectId(foodId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid food ID",
      });
    }

    if (restaurantId !== undefined && !mongoose.isValidObjectId(restaurantId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid restaurant ID",
      });
    }

    if (typeof replaceCart !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "replaceCart must be a boolean",
      });
    }

    const quantity = parseCartQuantity(body.quantity, { required: false });

    const food = await Food.findById(foodId).lean();
    if (!food) {
      return res.status(404).json({
        success: false,
        message: "Food item not found",
      });
    }

    if (!food.isAvailable) {
      return res.status(400).json({
        success: false,
        message: "Food item is currently unavailable",
      });
    }

    if (restaurantId !== undefined && String(food.restaurant) !== String(restaurantId)) {
      return res.status(400).json({
        success: false,
        message: "Food item does not belong to the selected restaurant",
      });
    }

    const restaurant = await Restaurant.findById(food.restaurant).lean();
    if (!restaurant) {
      return res.status(404).json({
        success: false,
        message: "Restaurant not found",
      });
    }

    if (restaurant.isOpen === false) {
      return res.status(400).json({
        success: false,
        message: "Restaurant is currently closed",
      });
    }

    const userId = req.userId;
    const foodObjectId = food._id;
    const restaurantObjectId = restaurant._id;

    if (replaceCart) {
      await Cart.findOneAndUpdate(
        { user: userId },
        {
          $set: {
            restaurant: restaurantObjectId,
            items: [{ food: foodObjectId, quantity }],
          },
        },
        { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
      );

      const cart = await loadAndCleanCart(userId);
      return res.status(200).json({
        success: true,
        message: "Cart updated successfully",
        cart,
      });
    }

    // Attempt atomic increment if item already exists for the same restaurant
    const incremented = await Cart.findOneAndUpdate(
      {
        user: userId,
        restaurant: restaurantObjectId,
        items: {
          $elemMatch: {
            food: foodObjectId,
            quantity: { $lte: MAX_ITEM_QUANTITY - quantity },
          },
        },
      },
      { $inc: { "items.$.quantity": quantity } },
      { returnDocument: "after" }
    );

    if (incremented) {
      const cart = await loadAndCleanCart(userId);
      return res.status(200).json({
        success: true,
        message: "Cart updated successfully",
        cart,
      });
    }

    // Attempt atomic push if cart belongs to same restaurant (or empty) without this item
    const pushed = await Cart.findOneAndUpdate(
      {
        user: userId,
        $or: [{ restaurant: restaurantObjectId }, { restaurant: null }, { items: { $size: 0 } }],
        "items.food": { $ne: foodObjectId },
      },
      {
        $set: { restaurant: restaurantObjectId },
        $push: { items: { food: foodObjectId, quantity } },
      },
      { returnDocument: "after" }
    );

    if (pushed) {
      const cart = await loadAndCleanCart(userId);
      return res.status(200).json({
        success: true,
        message: "Item added to cart",
        cart,
      });
    }

    // Check existing cart state to distinguish new cart, max quantity, or different restaurant
    const existingCart = await Cart.findOne({ user: userId }).lean();
    if (!existingCart) {
      try {
        await Cart.create({
          user: userId,
          restaurant: restaurantObjectId,
          items: [{ food: foodObjectId, quantity }],
        });
      } catch (err) {
        if (err?.code !== 11000) {
          throw err;
        }
        // Concurrent create happened: retry via update path once
        const retried = await Cart.findOne({ user: userId }).lean();
        if (
          retried &&
          retried.items?.length > 0 &&
          retried.restaurant &&
          String(retried.restaurant) !== String(restaurantObjectId)
        ) {
          return res.status(409).json({
            success: false,
            code: "DIFFERENT_RESTAURANT",
            message:
              "Your cart contains items from another restaurant. Do you want to clear your cart and add this item?",
            currentRestaurantId: String(retried.restaurant),
            newRestaurantId: String(restaurantObjectId),
          });
        }
        return res.status(409).json({
          success: false,
          message: "Cart update conflict, please try again",
        });
      }

      const cart = await loadAndCleanCart(userId);
      return res.status(201).json({
        success: true,
        message: "Item added to cart",
        cart,
      });
    }

    if (
      existingCart.items?.length > 0 &&
      existingCart.restaurant &&
      String(existingCart.restaurant) !== String(restaurantObjectId)
    ) {
      return res.status(409).json({
        success: false,
        code: "DIFFERENT_RESTAURANT",
        message:
          "Your cart contains items from another restaurant. Do you want to clear your cart and add this item?",
        currentRestaurantId: String(existingCart.restaurant),
        newRestaurantId: String(restaurantObjectId),
      });
    }

    return res.status(400).json({
      success: false,
      message: `Maximum quantity per item is ${MAX_ITEM_QUANTITY}`,
    });
  } catch (error) {
    return next(error);
  }
};

export const updateCartItem = async (req, res, next) => {
  try {
    const { foodId } = req.params;
    if (!mongoose.isValidObjectId(foodId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid food ID",
      });
    }

    const quantity = parseCartQuantity(req.body?.quantity, { required: true });

    const food = await Food.findById(foodId).lean();
    if (!food) {
      return res.status(404).json({
        success: false,
        message: "Food item not found",
      });
    }

    if (!food.isAvailable) {
      return res.status(400).json({
        success: false,
        message: "Food item is currently unavailable",
      });
    }

    const updated = await Cart.findOneAndUpdate(
      { user: req.userId, "items.food": foodId },
      { $set: { "items.$.quantity": quantity } },
      { returnDocument: "after" }
    );

    if (!updated) {
      return res.status(404).json({
        success: false,
        message: "Item not found in cart",
      });
    }

    const cart = await loadAndCleanCart(req.userId);
    return res.status(200).json({
      success: true,
      message: "Cart item updated",
      cart,
    });
  } catch (error) {
    return next(error);
  }
};

export const removeCartItem = async (req, res, next) => {
  try {
    const { foodId } = req.params;
    if (!mongoose.isValidObjectId(foodId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid food ID",
      });
    }

    const updated = await Cart.findOneAndUpdate(
      { user: req.userId, "items.food": foodId },
      { $pull: { items: { food: foodId } } },
      { returnDocument: "after" }
    );

    if (!updated) {
      return res.status(404).json({
        success: false,
        message: "Item not found in cart",
      });
    }

    if (updated.items.length === 0) {
      updated.restaurant = null;
      await updated.save();
    }

    const cart = await loadAndCleanCart(req.userId);
    return res.status(200).json({
      success: true,
      message: "Item removed from cart",
      cart,
    });
  } catch (error) {
    return next(error);
  }
};

export const clearUserCart = async (req, res, next) => {
  try {
    await Cart.findOneAndUpdate(
      { user: req.userId },
      { $set: { restaurant: null, items: [] } },
      { returnDocument: "after" }
    );

    return res.status(200).json({
      success: true,
      message: "Cart cleared",
      cart: {
        restaurant: null,
        items: [],
        subtotal: 0,
        itemCount: 0,
        updatedAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    return next(error);
  }
};
