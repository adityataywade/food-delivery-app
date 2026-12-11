import apiClient from "./client";

export async function fetchUserCart() {
  const { data } = await apiClient.get("/api/cart");
  if (data?.success === false) {
    throw new Error(data.message || "Unable to fetch cart");
  }
  return data.cart;
}

export async function addCartItemRequest({
  foodId,
  restaurantId,
  quantity = 1,
  replaceCart = false,
}) {
  const { data } = await apiClient.post("/api/cart/items", {
    foodId,
    ...(restaurantId ? { restaurantId } : {}),
    quantity,
    replaceCart,
  });
  if (data?.success === false) {
    throw new Error(data.message || "Unable to add item to cart");
  }
  return data.cart;
}

export async function updateCartItemRequest(foodId, quantity) {
  const { data } = await apiClient.patch(
    `/api/cart/items/${encodeURIComponent(foodId)}`,
    { quantity }
  );
  if (data?.success === false) {
    throw new Error(data.message || "Unable to update cart item");
  }
  return data.cart;
}

export async function removeCartItemRequest(foodId) {
  const { data } = await apiClient.delete(
    `/api/cart/items/${encodeURIComponent(foodId)}`
  );
  if (data?.success === false) {
    throw new Error(data.message || "Unable to remove item from cart");
  }
  return data.cart;
}

export async function clearCartRequest() {
  const { data } = await apiClient.delete("/api/cart");
  if (data?.success === false) {
    throw new Error(data.message || "Unable to clear cart");
  }
  return data.cart;
}
