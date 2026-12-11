import apiClient from "./client";

export async function fetchCheckoutSummary({ signal } = {}) {
  const { data } = await apiClient.get("/api/orders/checkout-summary", {
    signal,
  });
  if (data?.success === false) {
    throw new Error(data.message || "Unable to load checkout summary");
  }
  return data.summary;
}

export async function submitCheckoutOrder({
  addressId,
  paymentMethod,
  idempotencyKey,
}) {
  const { data } = await apiClient.post("/api/orders/checkout", {
    addressId,
    paymentMethod,
    idempotencyKey,
  });
  if (data?.success === false) {
    throw new Error(data.message || "Unable to place order");
  }
  return data;
}

export async function verifyRazorpayPayment(orderId, payload) {
  const { data } = await apiClient.post(
    `/api/orders/${encodeURIComponent(orderId)}/verify-payment`,
    payload
  );
  if (data?.success === false) {
    throw new Error(data.message || "Payment verification failed");
  }
  return data;
}

export async function reportRazorpayPaymentFailed(orderId, reason) {
  const { data } = await apiClient.post(
    `/api/orders/${encodeURIComponent(orderId)}/payment-failed`,
    { reason }
  );
  return data;
}

export async function fetchMyOrders({ page = 1, limit = 10 } = {}, { signal } = {}) {
  const { data } = await apiClient.get("/api/orders", {
    params: { page, limit },
    signal,
  });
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

export async function fetchOrderById(orderId, { signal } = {}) {
  const { data } = await apiClient.get(
    `/api/orders/${encodeURIComponent(orderId)}`,
    { signal }
  );
  if (data?.success === false) {
    throw new Error(data.message || "Unable to load order details");
  }
  return data.order;
}

export async function cancelOrderById(orderId, reason = "") {
  const { data } = await apiClient.post(
    `/api/orders/${encodeURIComponent(orderId)}/cancel`,
    { reason }
  );
  if (data?.success === false) {
    throw new Error(data.message || "Unable to cancel order");
  }
  return data;
}
