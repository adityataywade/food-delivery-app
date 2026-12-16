import apiClient from "./client";

const EMPTY_SUMMARY = {
  averageRating: 0,
  reviewCount: 0,
  distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
};

function normalizeSummary(summary) {
  if (!summary || typeof summary !== "object") {
    return {
      averageRating: 0,
      reviewCount: 0,
      distribution: { ...EMPTY_SUMMARY.distribution },
    };
  }
  const dist = summary.distribution || {};
  return {
    averageRating: Number(summary.averageRating) || 0,
    reviewCount: Number(summary.reviewCount) || 0,
    distribution: {
      1: Number(dist[1]) || 0,
      2: Number(dist[2]) || 0,
      3: Number(dist[3]) || 0,
      4: Number(dist[4]) || 0,
      5: Number(dist[5]) || 0,
    },
  };
}

function normalizePagination(pagination, limit = 10) {
  return {
    currentPage: Number(pagination?.currentPage) || 1,
    limit: Number(pagination?.limit) || limit,
    totalReviews: Number(pagination?.totalReviews) || 0,
    totalPages: Number(pagination?.totalPages) || 0,
    hasNextPage: Boolean(pagination?.hasNextPage),
    hasPrevPage: Boolean(pagination?.hasPrevPage),
  };
}

export async function fetchRestaurantReviews(
  restaurantId,
  { page = 1, limit = 6, rating = "all", sort = "newest" } = {},
  { signal } = {}
) {
  const params = { page, limit, sort };
  if (rating !== undefined && rating !== null && rating !== "all" && rating !== "") {
    params.rating = String(rating);
  }

  const { data } = await apiClient.get(
    `/api/reviews/restaurant/${encodeURIComponent(restaurantId)}`,
    { params, signal }
  );

  if (data?.success === false) {
    throw new Error(data.message || "Unable to load restaurant reviews");
  }

  return {
    summary: normalizeSummary(data?.summary),
    reviews: Array.isArray(data?.reviews) ? data.reviews : [],
    pagination: normalizePagination(data?.pagination, limit),
  };
}

export async function fetchRestaurantSummary(restaurantId, { signal } = {}) {
  const { data } = await apiClient.get(
    `/api/reviews/restaurant/${encodeURIComponent(restaurantId)}/summary`,
    { signal }
  );
  if (data?.success === false) {
    throw new Error(data.message || "Unable to load rating summary");
  }
  return normalizeSummary(data?.summary);
}

export async function fetchOrderReviewStatus(orderId, { signal } = {}) {
  const { data } = await apiClient.get(
    `/api/reviews/order/${encodeURIComponent(orderId)}`,
    { signal }
  );
  if (data?.success === false) {
    throw new Error(data.message || "Unable to load order review status");
  }
  return {
    eligible: Boolean(data?.eligible),
    review: data?.review || null,
  };
}

export async function createOrderReview({ orderId, rating, comment = "" }) {
  const { data } = await apiClient.post("/api/reviews", {
    orderId,
    rating: Number(rating),
    comment: typeof comment === "string" ? comment.trim() : "",
  });
  if (data?.success === false) {
    throw new Error(data.message || "Unable to submit review");
  }
  return data;
}

export async function fetchMyReviews(
  { page = 1, limit = 10 } = {},
  { signal } = {}
) {
  const { data } = await apiClient.get("/api/reviews/my", {
    params: { page, limit },
    signal,
  });
  if (data?.success === false) {
    throw new Error(data.message || "Unable to load your reviews");
  }
  return {
    reviews: Array.isArray(data?.reviews) ? data.reviews : [],
    pagination: normalizePagination(data?.pagination, limit),
  };
}

export async function updateReviewById(reviewId, { rating, comment }) {
  const payload = {};
  if (rating !== undefined) {
    payload.rating = Number(rating);
  }
  if (comment !== undefined) {
    payload.comment = typeof comment === "string" ? comment.trim() : "";
  }

  const { data } = await apiClient.patch(
    `/api/reviews/${encodeURIComponent(reviewId)}`,
    payload
  );
  if (data?.success === false) {
    throw new Error(data.message || "Unable to update review");
  }
  return data;
}

export async function deleteReviewById(reviewId) {
  const { data } = await apiClient.delete(
    `/api/reviews/${encodeURIComponent(reviewId)}`
  );
  if (data?.success === false) {
    throw new Error(data.message || "Unable to delete review");
  }
  return data;
}
