import mongoose from "mongoose";
import Restaurant from "../models/restaurant.model.js";
import Review from "../models/review.model.js";

function toObjectId(id) {
  return new mongoose.Types.ObjectId(String(id));
}

function emptyDistribution() {
  return { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
}

/**
 * Computes authoritative restaurant rating, count, and 1..5 breakdown directly
 * from the Review collection using MongoDB aggregation.
 */
export async function computeRestaurantRatingSummary(
  restaurantId,
  { session = null } = {}
) {
  const agg = Review.aggregate([
    {
      $match: {
        restaurant: toObjectId(restaurantId),
      },
    },
    {
      $facet: {
        stats: [
          {
            $group: {
              _id: null,
              avgRating: { $avg: "$rating" },
              reviewCount: { $sum: 1 },
            },
          },
        ],
        breakdown: [
          {
            $group: {
              _id: "$rating",
              count: { $sum: 1 },
            },
          },
        ],
      },
    },
  ]);

  if (session && typeof agg.session === "function") {
    agg.session(session);
  }

  const [result] = await agg;
  const stats = result?.stats?.[0] || null;
  const reviewCount = Number(stats?.reviewCount || 0);
  const averageRating =
    reviewCount > 0 ? Math.round(Number(stats.avgRating || 0) * 10) / 10 : 0;

  const distribution = emptyDistribution();
  for (const bucket of result?.breakdown || []) {
    const key = Number(bucket._id);
    if (key >= 1 && key <= 5) {
      distribution[key] = Number(bucket.count || 0);
    }
  }

  return {
    averageRating,
    reviewCount,
    distribution,
  };
}

/**
 * Recomputes restaurant aggregate rating and reviewCount from Review documents
 * and persists both on the Restaurant record. Avoids naive +1/-1 counters.
 */
export async function syncRestaurantRating(
  restaurantId,
  { session = null } = {}
) {
  const summary = await computeRestaurantRatingSummary(restaurantId, {
    session,
  });

  const updateOpts = { returnDocument: "after" };
  if (session) {
    updateOpts.session = session;
  }

  await Restaurant.findByIdAndUpdate(
    restaurantId,
    {
      $set: {
        rating: summary.averageRating,
        reviewCount: summary.reviewCount,
      },
    },
    updateOpts
  );

  return summary;
}
