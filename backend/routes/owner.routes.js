import express from "express";
import attachOwnerRestaurant from "../middlewares/attachOwnerRestaurant.js";
import isAuth from "../middlewares/isAuth.js";
import requireRole from "../middlewares/requireRole.js";
import {
  createOwnerFood,
  deleteOwnerFood,
  getOwnerFoods,
  toggleOwnerFoodAvailability,
  updateOwnerFood,
} from "../controllers/ownerFood.controller.js";
import {
  getOwnerAnalytics,
  getOwnerOrderById,
  getOwnerOrders,
  updateOwnerOrderStatus,
} from "../controllers/ownerOrder.controller.js";
import {
  createOwnerRestaurant,
  getOwnerRestaurant,
  updateOwnerRestaurant,
  updateOwnerRestaurantStatus,
} from "../controllers/ownerRestaurant.controller.js";
import {
  getOwnerReviews,
  replyToOwnerReview,
} from "../controllers/ownerReview.controller.js";

const ownerRouter = express.Router();

// Every owner route requires authenticated session with role "owner"
ownerRouter.use(isAuth, requireRole("owner"));

// Restaurant management
ownerRouter.get("/restaurant", getOwnerRestaurant);
ownerRouter.post("/restaurant", createOwnerRestaurant);
ownerRouter.patch("/restaurant", attachOwnerRestaurant, updateOwnerRestaurant);
ownerRouter.patch(
  "/restaurant/status",
  attachOwnerRestaurant,
  updateOwnerRestaurantStatus
);

// Menu (Food CRUD) scoped to authenticated owner's restaurant
ownerRouter.get("/foods", attachOwnerRestaurant, getOwnerFoods);
ownerRouter.post("/foods", attachOwnerRestaurant, createOwnerFood);
ownerRouter.patch("/foods/:foodId", attachOwnerRestaurant, updateOwnerFood);
ownerRouter.patch(
  "/foods/:foodId/availability",
  attachOwnerRestaurant,
  toggleOwnerFoodAvailability
);
ownerRouter.delete("/foods/:foodId", attachOwnerRestaurant, deleteOwnerFood);

// Orders & Analytics scoped to authenticated owner's restaurant
ownerRouter.get("/orders", attachOwnerRestaurant, getOwnerOrders);
ownerRouter.get("/orders/:orderId", attachOwnerRestaurant, getOwnerOrderById);
ownerRouter.patch(
  "/orders/:orderId/status",
  attachOwnerRestaurant,
  updateOwnerOrderStatus
);
ownerRouter.get("/analytics", attachOwnerRestaurant, getOwnerAnalytics);

// Review management scoped to authenticated owner's restaurant
ownerRouter.get("/reviews", attachOwnerRestaurant, getOwnerReviews);
ownerRouter.patch(
  "/reviews/:reviewId/reply",
  attachOwnerRestaurant,
  replyToOwnerReview
);

export default ownerRouter;
