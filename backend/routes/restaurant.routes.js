
import express from "express";
import {
    getAllRestaurants,
    getRestaurantById
} from "../controllers/restaurant.controller.js";

const restaurantRouter = express.Router();

restaurantRouter.get("/all", getAllRestaurants);
restaurantRouter.get("/:id", getRestaurantById);

export default restaurantRouter;
