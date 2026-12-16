import express from "express";
import isAuth from "../middlewares/isAuth.js";
import requireRole from "../middlewares/requireRole.js";
import {
  createReview,
  deleteReview,
  getMyReviews,
  getOrderReview,
  getRestaurantReviews,
  getRestaurantSummary,
  updateReview,
} from "../controllers/review.controller.js";

const reviewRouter = express.Router();

// Customer-only endpoints (strictly role === "user")
reviewRouter.post("/", isAuth, requireRole("user"), createReview);
reviewRouter.get("/my", isAuth, requireRole("user"), getMyReviews);
reviewRouter.get("/order/:orderId", isAuth, requireRole("user"), getOrderReview);

// Public restaurant reviews and rating summary (static prefix before /:reviewId)
reviewRouter.get("/restaurant/:restaurantId/summary", getRestaurantSummary);
reviewRouter.get("/restaurant/:restaurantId", getRestaurantReviews);

// Customer edit / delete own review
reviewRouter.patch("/:reviewId", isAuth, requireRole("user"), updateReview);
reviewRouter.delete("/:reviewId", isAuth, requireRole("user"), deleteReview);

export default reviewRouter;
