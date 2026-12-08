import express from "express";
import { getFoodsByRestaurant } from "../controllers/food.controller.js";

const foodRouter = express.Router();

foodRouter.get("/restaurant/:restaurantId", getFoodsByRestaurant);

export default foodRouter;
