import mongoose from "mongoose";
import Order from "../models/order.model.js";
import Restaurant from "../models/restaurant.model.js";
import Review from "../models/review.model.js";
import User from "../models/user.model.js";
import AppError from "../utils/AppError.js";
import { runWithOptionalTransaction } from "../utils/dbTransaction.js";
import {
  computeRestaurantRatingSummary,
  syncRestaurantRating,
} from "../utils/reviewAggregation.js";
import {
  validateCreateReviewPayload,
  validateObjectId,
  validatePaginationQuery,
  validatePublicReviewsQuery,
  validateUpdateReviewPayload,
} from "../utils/reviewValidators.js";
import {
  emitReviewCreated,
  emitReviewDeleted,
  emitReviewUpdated,
} from "../utils/socketEvents.js";

function toPublicReview(review) {
  return {
    _id: review._id,
    authorName: review.authorName,
    rating: review.rating,
    comment: review.comment || "",
    ownerReply:
      review.ownerReply && review.ownerReply.repliedAt
        ? {
            comment: review.ownerReply.comment || "",
            repliedAt: review.ownerReply.repliedAt,
          }
        : null,
    editedAt: review.editedAt || null,
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
  };
}

function toCustomerReview(review) {
  return {
    _id: review._id,
    order: review.order,
    restaurant: review.restaurant,
    authorName: review.authorName,
    rating: review.rating,
    comment: review.comment || "",
    ownerReply:
      review.ownerReply && review.ownerReply.repliedAt
        ? {
            comment: review.ownerReply.comment || "",
            repliedAt: review.ownerReply.repliedAt,
          }
        : null,
    editedAt: review.editedAt || null,
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
  };
}

export const createReview = async (req, res, next) => {
  try {
    const { orderId, rating, comment } = validateCreateReviewPayload(req.body);

    const order = await Order.findById(orderId)
      .select("_id user restaurant orderStatus")
      .lean();

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found",
      });
    }

    if (String(order.user) !== req.userId) {
      return res.status(403).json({
        success: false,
        message: "You can only review your own delivered orders",
      });
    }

    if (order.orderStatus !== "delivered") {
      return res.status(400).json({
        success: false,
        message: "Only delivered orders can be reviewed",
      });
    }

    const existing = await Review.findOne({ order: order._id })
      .select("_id")
      .lean();
    if (existing) {
      return res.status(409).json({
        success: false,
        code: "REVIEW_ALREADY_EXISTS",
        message: "You have already reviewed this order",
      });
    }

    const author = await User.findById(req.userId).select("fullName").lean();
    const authorName =
      typeof author?.fullName === "string" && author.fullName.trim()
        ? author.fullName.trim()
        : typeof req.user?.fullName === "string" && req.user.fullName.trim()
          ? req.user.fullName.trim()
          : "Customer";

    const reviewPayload = {
      user: req.userId,
      restaurant: order.restaurant,
      order: order._id,
      authorName,
      rating,
      comment,
    };

    let createdReview;
    let restaurantRating;

    try {
      const outcome = await runWithOptionalTransaction(async (session) => {
        const doc = session
          ? (await Review.create([reviewPayload], { session }))[0]
          : await Review.create(reviewPayload);

        let summary;
        try {
          summary = await syncRestaurantRating(order.restaurant, { session });
        } catch (aggErr) {
          // If running without transactions and aggregate update failed temporarily,
          // re-attempt reconciliation before propagating
          if (!session) {
            summary = await syncRestaurantRating(order.restaurant).catch(() => {
              throw aggErr;
            });
          } else {
            throw aggErr;
          }
        }

        return { doc, summary };
      });

      createdReview = outcome.doc;
      restaurantRating = outcome.summary;
    } catch (err) {
      if (err?.code === 11000) {
        return next(
          new AppError(
            "You have already reviewed this order",
            409,
            "REVIEW_ALREADY_EXISTS"
          )
        );
      }
      throw err;
    }

    emitReviewCreated({
      restaurantId: order.restaurant,
      userId: req.userId,
      review: createdReview,
      restaurantRating,
    });

    return res.status(201).json({
      success: true,
      message: "Review submitted successfully",
      review: toCustomerReview(
        createdReview?.toJSON ? createdReview.toJSON() : createdReview
      ),
      restaurantRating: {
        rating: restaurantRating.averageRating,
        reviewCount: restaurantRating.reviewCount,
        distribution: restaurantRating.distribution,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const getMyReviews = async (req, res, next) => {
  try {
    const { page, limit, skip } = validatePaginationQuery(req.query, {
      defaultLimit: 10,
      maxLimit: 50,
    });

    const filter = { user: req.userId };

    const [reviews, totalReviews] = await Promise.all([
      Review.find(filter)
        .select("-__v")
        .populate("restaurant", "_id name image address isOpen rating reviewCount")
        .populate("order", "_id orderNumber createdAt")
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Review.countDocuments(filter),
    ]);

    const totalPages =
      totalReviews === 0 ? 0 : Math.ceil(totalReviews / limit);

    return res.status(200).json({
      success: true,
      count: reviews.length,
      reviews: reviews.map(toCustomerReview),
      pagination: {
        currentPage: page,
        limit,
        totalReviews,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1 && totalPages > 0,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const getOrderReview = async (req, res, next) => {
  try {
    const orderId = validateObjectId(req.params.orderId, "order ID");

    const order = await Order.findById(orderId)
      .select("_id user orderStatus restaurant")
      .lean();

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found",
      });
    }

    if (String(order.user) !== req.userId) {
      return res.status(403).json({
        success: false,
        message: "You can only check review eligibility for your own orders",
      });
    }

    const existing = await Review.findOne({ order: order._id })
      .select("-__v")
      .lean();

    const eligible = order.orderStatus === "delivered" && !existing;

    return res.status(200).json({
      success: true,
      eligible,
      review: existing ? toCustomerReview(existing) : null,
    });
  } catch (error) {
    return next(error);
  }
};

export const updateReview = async (req, res, next) => {
  try {
    const reviewId = validateObjectId(req.params.reviewId, "review ID");
    const updates = validateUpdateReviewPayload(req.body);

    const { updatedReview, restaurantRating } = await runWithOptionalTransaction(
      async (session) => {
        const setFields = {
          ...updates,
          editedAt: new Date(),
        };

        const findOpts = {
          returnDocument: "after",
          runValidators: true,
        };
        if (session) {
          findOpts.session = session;
        }

        const updated = await Review.findOneAndUpdate(
          { _id: reviewId, user: req.userId },
          { $set: setFields },
          findOpts
        )
          .select("-__v")
          .lean();

        if (!updated) {
          return { updatedReview: null, restaurantRating: null };
        }

        const summary = await syncRestaurantRating(updated.restaurant, {
          session,
        });

        return { updatedReview: updated, restaurantRating: summary };
      }
    );

    if (!updatedReview) {
      return res.status(404).json({
        success: false,
        message: "Review not found",
      });
    }

    emitReviewUpdated({
      restaurantId: updatedReview.restaurant,
      userId: req.userId,
      review: updatedReview,
      restaurantRating,
    });

    return res.status(200).json({
      success: true,
      message: "Review updated successfully",
      review: toCustomerReview(updatedReview),
      restaurantRating: {
        rating: restaurantRating.averageRating,
        reviewCount: restaurantRating.reviewCount,
        distribution: restaurantRating.distribution,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const deleteReview = async (req, res, next) => {
  try {
    const reviewId = validateObjectId(req.params.reviewId, "review ID");

    const { deleted, restaurantRating } = await runWithOptionalTransaction(
      async (session) => {
        const delOpts = session ? { session } : {};
        const removed = await Review.findOneAndDelete(
          { _id: reviewId, user: req.userId },
          delOpts
        ).lean();

        if (!removed) {
          return { deleted: null, restaurantRating: null };
        }

        const summary = await syncRestaurantRating(removed.restaurant, {
          session,
        });

        return { deleted: removed, restaurantRating: summary };
      }
    );

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Review not found",
      });
    }

    emitReviewDeleted({
      restaurantId: deleted.restaurant,
      userId: req.userId,
      reviewId: deleted._id,
      restaurantRating,
    });

    return res.status(200).json({
      success: true,
      message: "Review deleted successfully",
      restaurantRating: {
        rating: restaurantRating.averageRating,
        reviewCount: restaurantRating.reviewCount,
        distribution: restaurantRating.distribution,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const getRestaurantReviews = async (req, res, next) => {
  try {
    const restaurantId = validateObjectId(
      req.params.restaurantId,
      "restaurant ID"
    );
    const { page, limit, skip, rating, sort } = validatePublicReviewsQuery(
      req.query
    );

    const restaurant = await Restaurant.findById(restaurantId)
      .select("_id rating reviewCount")
      .lean();
    if (!restaurant) {
      return res.status(404).json({
        success: false,
        message: "Restaurant not found",
      });
    }

    const filter = {
      restaurant: new mongoose.Types.ObjectId(restaurantId),
      ...(rating !== null ? { rating } : {}),
    };

    const sortSpec =
      sort === "highest"
        ? { rating: -1, createdAt: -1, _id: -1 }
        : sort === "lowest"
          ? { rating: 1, createdAt: -1, _id: -1 }
          : { createdAt: -1, _id: -1 };

    const [summary, reviews, totalReviews] = await Promise.all([
      computeRestaurantRatingSummary(restaurantId),
      Review.find(filter)
        .select(
          "_id authorName rating comment ownerReply editedAt createdAt updatedAt"
        )
        .sort(sortSpec)
        .skip(skip)
        .limit(limit)
        .lean(),
      Review.countDocuments(filter),
    ]);

    // Reconcile Restaurant aggregate if stale (non-blocking recovery safeguard)
    if (
      restaurant.rating !== summary.averageRating ||
      restaurant.reviewCount !== summary.reviewCount
    ) {
      Restaurant.findByIdAndUpdate(restaurantId, {
        $set: { rating: summary.averageRating, reviewCount: summary.reviewCount },
      }).catch(() => {});
    }

    const totalPages =
      totalReviews === 0 ? 0 : Math.ceil(totalReviews / limit);

    return res.status(200).json({
      success: true,
      summary,
      reviews: reviews.map(toPublicReview),
      pagination: {
        currentPage: page,
        limit,
        totalReviews,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1 && totalPages > 0,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const getRestaurantSummary = async (req, res, next) => {
  try {
    const restaurantId = validateObjectId(
      req.params.restaurantId,
      "restaurant ID"
    );

    const restaurant = await Restaurant.findById(restaurantId)
      .select("_id rating reviewCount")
      .lean();
    if (!restaurant) {
      return res.status(404).json({
        success: false,
        message: "Restaurant not found",
      });
    }

    const summary = await computeRestaurantRatingSummary(restaurantId);

    if (
      restaurant.rating !== summary.averageRating ||
      restaurant.reviewCount !== summary.reviewCount
    ) {
      Restaurant.findByIdAndUpdate(restaurantId, {
        $set: { rating: summary.averageRating, reviewCount: summary.reviewCount },
      }).catch(() => {});
    }

    return res.status(200).json({
      success: true,
      summary,
    });
  } catch (error) {
    return next(error);
  }
};
