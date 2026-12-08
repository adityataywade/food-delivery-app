import apiClient from "./client";

function buildFoodParams({ q, category, isVeg, sort, page, limit } = {}) {
  const params = {};
  if (typeof q === "string" && q.trim()) params.q = q.trim();
  if (typeof category === "string" && category.trim() && category !== "all") {
    params.category = category.trim();
  }
  if (isVeg === true || isVeg === "true") {
    params.isVeg = "true";
  } else if (isVeg === false || isVeg === "false") {
    params.isVeg = "false";
  }
  if (typeof sort === "string" && sort && sort !== "recommended") {
    params.sort = sort;
  }
  if (page !== undefined && page !== null) params.page = page;
  if (limit !== undefined && limit !== null) params.limit = limit;
  return params;
}

export async function fetchFoodsByRestaurant(
  restaurantId,
  filters = {},
  { signal } = {}
) {
  const params = buildFoodParams(filters);
  const { data } = await apiClient.get(
    `/api/food/restaurant/${encodeURIComponent(restaurantId)}`,
    { params, signal }
  );

  if (data?.success === false) {
    throw new Error(data.message || "The menu request failed.");
  }
  if (!Array.isArray(data?.foods)) {
    throw new Error("The menu service returned an unexpected response.");
  }

  return {
    foods: data.foods,
    categories: Array.isArray(data.categories) ? data.categories : [],
    pagination: data.pagination || {
      currentPage: 1,
      limit: data.foods.length || 20,
      totalFoods: data.foods.length,
      totalPages: data.foods.length > 0 ? 1 : 0,
      hasNextPage: false,
      hasPrevPage: false,
    },
  };
}
