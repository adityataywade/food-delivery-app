
import mongoose from "mongoose";
import Restaurant from "../models/restaurant.model.js";

// Get all restaurants
export const getAllRestaurants = async (req, res) => {
    try {
        const restaurants = await Restaurant.find().sort({ createdAt: -1 });

        return res.status(200).json({
            success: true,
            count: restaurants.length,
            restaurants
        });

    } catch (error) {
        console.error("Get all restaurants error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch restaurants"
        });
    }
};

export const getRestaurantById = async (req, res) => {
    const { id } = req.params;

    if (!mongoose.isObjectIdOrHexString(id)) {
        return res.status(400).json({
            success: false,
            message: "Invalid restaurant ID"
        });
    }

    try {
        const restaurant = await Restaurant.findById(id);

        if (!restaurant) {
            return res.status(404).json({
                success: false,
                message: "Restaurant not found"
            });
        }

        return res.status(200).json({
            success: true,
            restaurant
        });
    } catch (error) {
        console.error("Get restaurant by ID error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch restaurant"
        });
    }
};
