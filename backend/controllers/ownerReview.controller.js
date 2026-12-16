import Review from "../models/review.model.js";
import { computeRestaurantRatingSummary } from "../utils/reviewAggregation.js";
import {
  validateObjectId,
  validateOwnerReplyPayload,
  validateOwnerReviewsQuery,
} from "../utils/reviewValidators.js";
import { emitReviewOwnerReplied } from "../utils/socketEvents.js";

function toOwnerReview(review) {
  return {
    _id: review._id,
    restaurant: review.restaurant,
    order: review.order,
    authorName: review.authorName,
    rating: review.rating,
    comment: review.comment || "",
    ownerReply:
      review.ownerReply && review.ownerReply.repliedAt
        ? {
            comment: review.ownerReply.comment || "",
            repliedBy: review.ownerReply.repliedBy,
            repliedAt: review.ownerReply.repliedAt,
          }
        : null,
    editedAt: review.editedAt || null,
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
  };
}

export const getOwnerReviews = async (req, res, next) => {
  try {
    const restaurantId = req.ownerRestaurant._id;
    const { page, limit, skip, rating, replied } = validateOwnerReviewsQuery(
      req.query
    );

    const filter = { restaurant: restaurantId };
    if (rating !== null) {
      filter.rating = rating;
    }
    if (replied === "true") {
      filter["ownerReply.repliedAt"] = { $ne: null };
    } else if (replied === "false") {
      filter["ownerReply.repliedAt"] = null;
    }

    const [summary, reviews, totalReviews] = await Promise.all([
      computeRestaurantRatingSummary(restaurantId),
      Review.find(filter)
        .select(
          "_id restaurant order authorName rating comment ownerReply editedAt createdAt updatedAt"
        )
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
      summary,
      count: reviews.length,
      reviews: reviews.map(toOwnerReview),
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

export const replyToOwnerReview = async (req, res, next) => {
  try {
    const reviewId = validateObjectId(req.params.reviewId, "review ID");
    const { comment } = validateOwnerReplyPayload(req.body);

    const updated = await Review.findOneAndUpdate(
      { _id: reviewId, restaurant: req.ownerRestaurant._id },
      {
        $set: {
          "ownerReply.comment": comment,
          "ownerReply.repliedBy": req.userId,
          "ownerReply.repliedAt": new Date(),
        },
      },
      { returnDocument: "after", runValidators: true }
    )
      .select(
        "_id user restaurant order authorName rating comment ownerReply editedAt createdAt updatedAt"
      )
      .lean();

    if (!updated) {
      return res.status(404).json({
        success: false,
        message: "Review not found for your restaurant",
      });
    }

    emitReviewOwnerReplied({
      restaurantId: updated.restaurant,
      userId: updated.user,
      review: updated,
    });

    return res.status(200).json({
      success: true,
      message: "Review reply saved successfully",
      review: toOwnerReview(updated),
    });
  } catch (error) {
    return next(error);
  }
};
