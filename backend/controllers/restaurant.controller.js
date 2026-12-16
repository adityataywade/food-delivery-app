import mongoose from "mongoose";
import Restaurant from "../models/restaurant.model.js";
import { validateRestaurantQuery } from "../utils/discoveryValidators.js";

// Get all restaurants with server-side search, filtering, sorting, and pagination
export const getAllRestaurants = async (req, res, next) => {
  try {
    const { filter, sort, page, limit, skip } = validateRestaurantQuery(req.query);

    const [restaurants, totalRestaurants] = await Promise.all([
      Restaurant.find(filter)
        .select("-__v -priceForTwo")
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .lean(),
      Restaurant.countDocuments(filter),
    ]);

    const totalPages = totalRestaurants === 0 ? 0 : Math.ceil(totalRestaurants / limit);

    return res.status(200).json({
      success: true,
      count: restaurants.length,
      restaurants,
      pagination: {
        currentPage: page,
        limit,
        totalRestaurants,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1 && totalPages > 0,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const getRestaurantById = async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid restaurant ID",
    });
  }

  try {
    const restaurant = await Restaurant.findById(id).select("-__v -priceForTwo").lean();

    if (!restaurant) {
      return res.status(404).json({
        success: false,
        message: "Restaurant not found",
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
