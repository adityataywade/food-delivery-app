import mongoose from "mongoose";
import Food from "../models/food.model.js";
import Restaurant from "../models/restaurant.model.js";
import { validateFoodQuery } from "../utils/discoveryValidators.js";

export const getFoodsByRestaurant = async (req, res, next) => {
  const { restaurantId } = req.params;

  if (!mongoose.isValidObjectId(restaurantId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid restaurant ID",
    });
  }

  try {
    const { filter, sort, page, limit, skip } = validateFoodQuery(req.query);

    const restaurantExists = await Restaurant.exists({ _id: restaurantId });
    if (!restaurantExists) {
      return res.status(404).json({
        success: false,
        message: "Restaurant not found",
      });
    }

    const mongoFilter = {
      ...filter,
      restaurant: restaurantId,
      isAvailable: true,
    };

    const [foods, totalFoods, rawCategories] = await Promise.all([
      Food.find(mongoFilter)
        .select("-__v")
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .lean(),
      Food.countDocuments(mongoFilter),
      Food.distinct("category", { restaurant: restaurantId, isAvailable: true }),
    ]);

    const categories = (Array.isArray(rawCategories) ? rawCategories : [])
      .filter((cat) => typeof cat === "string" && cat.trim().length > 0)
      .map((cat) => cat.trim())
      .sort((a, b) => a.localeCompare(b));

    const totalPages = totalFoods === 0 ? 0 : Math.ceil(totalFoods / limit);

    return res.status(200).json({
      success: true,
      count: foods.length,
      foods,
      categories,
      pagination: {
        currentPage: page,
        limit,
        totalFoods,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1 && totalPages > 0,
      },
    });
  } catch (error) {
    return next(error);
  }
};
