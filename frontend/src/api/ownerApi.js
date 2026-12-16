import apiClient from "./client";

export async function fetchOwnerRestaurant({ signal } = {}) {
  const { data } = await apiClient.get("/api/owner/restaurant", { signal });
  if (data?.success === false) {
    throw new Error(data.message || "Unable to load restaurant");
  }
  return data.restaurant;
}

export async function createOwnerRestaurant(payload) {
  const { data } = await apiClient.post("/api/owner/restaurant", payload);
  if (data?.success === false) {
    throw new Error(data.message || "Unable to create restaurant");
  }
  return data;
}

export async function updateOwnerRestaurant(payload) {
  const { data } = await apiClient.patch("/api/owner/restaurant", payload);
  if (data?.success === false) {
    throw new Error(data.message || "Unable to update restaurant");
  }
  return data;
}

export async function toggleOwnerRestaurantStatus(isOpen) {
  const { data } = await apiClient.patch("/api/owner/restaurant/status", {
    isOpen,
  });
  if (data?.success === false) {
    throw new Error(data.message || "Unable to update restaurant status");
  }
  return data;
}

export async function fetchOwnerFoods(
  { q, category, isVeg, isAvailable, page = 1, limit = 20 } = {},
  { signal } = {}
) {
  const params = { page, limit };
  if (typeof q === "string" && q.trim()) params.q = q.trim();
  if (category && category !== "all") params.category = category;
  if (isVeg === "true" || isVeg === "false") params.isVeg = isVeg;
  if (isAvailable === "true" || isAvailable === "false") {
    params.isAvailable = isAvailable;
  }

  const { data } = await apiClient.get("/api/owner/foods", { params, signal });
  if (data?.success === false) {
    throw new Error(data.message || "Unable to load menu items");
  }
  return {
    foods: Array.isArray(data?.foods) ? data.foods : [],
    categories: Array.isArray(data?.categories) ? data.categories : [],
    pagination: data?.pagination || {
      currentPage: 1,
      limit,
      totalFoods: 0,
      totalPages: 0,
      hasNextPage: false,
      hasPrevPage: false,
    },
  };
}

export async function createOwnerFood(payload) {
  const { data } = await apiClient.post("/api/owner/foods", payload);
  if (data?.success === false) {
    throw new Error(data.message || "Unable to add food item");
  }
  return data;
}

export async function updateOwnerFood(foodId, payload) {
  const { data } = await apiClient.patch(
    `/api/owner/foods/${encodeURIComponent(foodId)}`,
    payload
  );
  if (data?.success === false) {
    throw new Error(data.message || "Unable to update food item");
  }
  return data;
}

export async function toggleOwnerFoodAvailability(foodId, isAvailable) {
  const { data } = await apiClient.patch(
    `/api/owner/foods/${encodeURIComponent(foodId)}/availability`,
    { isAvailable }
  );
  if (data?.success === false) {
    throw new Error(data.message || "Unable to update availability");
  }
  return data;
}

export async function deleteOwnerFood(foodId) {
  const { data } = await apiClient.delete(
    `/api/owner/foods/${encodeURIComponent(foodId)}`
  );
  if (data?.success === false) {
    throw new Error(data.message || "Unable to delete food item");
  }
  return data;
}

export async function fetchOwnerOrders(
  { status = "all", page = 1, limit = 12 } = {},
  { signal } = {}
) {
  const params = { page, limit };
  if (status && status !== "all") params.status = status;

  const { data } = await apiClient.get("/api/owner/orders", { params, signal });
  if (data?.success === false) {
    throw new Error(data.message || "Unable to load orders");
  }
  return {
    orders: Array.isArray(data?.orders) ? data.orders : [],
    pagination: data?.pagination || {
      currentPage: 1,
      limit,
      totalOrders: 0,
      totalPages: 0,
      hasNextPage: false,
      hasPrevPage: false,
    },
  };
}

export async function fetchOwnerOrderById(orderId, { signal } = {}) {
  const { data } = await apiClient.get(
    `/api/owner/orders/${encodeURIComponent(orderId)}`,
    { signal }
  );
  if (data?.success === false) {
    throw new Error(data.message || "Unable to load order");
  }
  return data.order;
}

export async function updateOwnerOrderStatus(orderId, { status, reason }) {
  const { data } = await apiClient.patch(
    `/api/owner/orders/${encodeURIComponent(orderId)}/status`,
    { status, ...(reason ? { reason } : {}) }
  );
  if (data?.success === false) {
    throw new Error(data.message || "Unable to update order status");
  }
  return data;
}

export async function fetchOwnerAnalytics({ signal } = {}) {
  const { data } = await apiClient.get("/api/owner/analytics", { signal });
  if (data?.success === false) {
    throw new Error(data.message || "Unable to load analytics");
  }
  return data.analytics;
}

export async function fetchOwnerReviews(
  { page = 1, limit = 10, rating = "all", replied = "all" } = {},
  { signal } = {}
) {
  const params = { page, limit };
  if (rating !== undefined && rating !== null && rating !== "all" && rating !== "") {
    params.rating = String(rating);
  }
  if (replied === "true" || replied === "false") {
    params.replied = replied;
  }

  const { data } = await apiClient.get("/api/owner/reviews", {
    params,
    signal,
  });
  if (data?.success === false) {
    throw new Error(data.message || "Unable to load customer reviews");
  }

  const dist = data?.summary?.distribution || {};
  return {
    summary: {
      averageRating: Number(data?.summary?.averageRating) || 0,
      reviewCount: Number(data?.summary?.reviewCount) || 0,
      distribution: {
        1: Number(dist[1]) || 0,
        2: Number(dist[2]) || 0,
        3: Number(dist[3]) || 0,
        4: Number(dist[4]) || 0,
        5: Number(dist[5]) || 0,
      },
    },
    reviews: Array.isArray(data?.reviews) ? data.reviews : [],
    pagination: data?.pagination || {
      currentPage: 1,
      limit,
      totalReviews: 0,
      totalPages: 0,
      hasNextPage: false,
      hasPrevPage: false,
    },
  };
}

export async function replyToOwnerReview(reviewId, comment) {
  const { data } = await apiClient.patch(
    `/api/owner/reviews/${encodeURIComponent(reviewId)}/reply`,
    { comment: typeof comment === "string" ? comment.trim() : "" }
  );
  if (data?.success === false) {
    throw new Error(data.message || "Unable to save review reply");
  }
  return data;
}
