import apiClient from "./client";

function buildRestaurantParams({
  q,
  cuisine,
  minRating,
  isOpen,
  sort,
  page,
  limit,
} = {}) {
  const params = {};
  if (typeof q === "string" && q.trim()) params.q = q.trim();
  if (typeof cuisine === "string" && cuisine.trim() && cuisine !== "all") {
    params.cuisine = cuisine.trim();
  }
  if (minRating !== undefined && minRating !== "" && minRating !== null) {
    params.minRating = minRating;
  }
  if (typeof isOpen === "boolean") {
    params.isOpen = String(isOpen);
  }
  if (typeof sort === "string" && sort && sort !== "recommended") {
    params.sort = sort;
  }
  if (page !== undefined && page !== null) params.page = page;
  if (limit !== undefined && limit !== null) params.limit = limit;
  return params;
}

export async function fetchRestaurants(filters = {}, { signal } = {}) {
  const params = buildRestaurantParams(filters);
  const { data } = await apiClient.get("/api/restaurant/all", {
    params,
    signal,
  });

  if (data?.success === false) {
    throw new Error(data.message || "The restaurant request failed.");
  }
  if (!Array.isArray(data?.restaurants)) {
    throw new Error("The restaurant service returned an unexpected response.");
  }

  return {
    restaurants: data.restaurants,
    pagination: data.pagination || {
      currentPage: 1,
      limit: data.restaurants.length || 12,
      totalRestaurants: data.restaurants.length,
      totalPages: data.restaurants.length > 0 ? 1 : 0,
      hasNextPage: false,
      hasPrevPage: false,
    },
  };
}

export async function fetchRestaurantById(id, { signal } = {}) {
  const { data } = await apiClient.get(
    `/api/restaurant/${encodeURIComponent(id)}`,
    { signal }
  );

  if (data?.success === false) {
    throw new Error(data.message || "The restaurant request failed.");
  }

  return data?.restaurant || null;
}
