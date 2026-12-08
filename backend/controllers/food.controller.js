import mongoose from "mongoose";
import Food from "../models/food.model.js";
import Restaurant from "../models/restaurant.model.js";

export const getFoodsByRestaurant = async (req, res) => {
    const { restaurantId } = req.params;

    if (!mongoose.isObjectIdOrHexString(restaurantId)) {
        return res.status(400).json({
            success: false,
            message: "Invalid restaurant ID"
        });
    }

    try {
        const restaurantExists = await Restaurant.exists({ _id: restaurantId });

        if (!restaurantExists) {
            return res.status(404).json({
                success: false,
                message: "Restaurant not found"
            });
        }

        const foods = await Food.find({
            restaurant: restaurantId,
            isAvailable: true
        }).sort({ createdAt: 1, _id: 1 });

        return res.status(200).json({
            success: true,
            count: foods.length,
            foods
        });
    } catch (error) {
        console.error("Get foods by restaurant error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch restaurant menu"
        });
    }
};
