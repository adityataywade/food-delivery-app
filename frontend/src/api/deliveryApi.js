import { isAxiosError } from "axios";
import apiClient from "./client";

export function getDeliveryErrorInfo(error, fallbackMessage) {
  if (isAxiosError(error)) {
    return {
      status: error.response?.status || 0,
      code: error.response?.data?.code || "",
      message:
        error.response?.data?.message ||
        error.message ||
        fallbackMessage,
    };
  }
  return {
    status: 0,
    code: "",
    message: error?.message || fallbackMessage,
  };
}

export function formatInr(amount) {
  const num = Number(amount);
  const safe = Number.isFinite(num) ? num : 0;
  return `₹${safe.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export async function fetchDeliveryDashboard({ signal } = {}) {
  const { data } = await apiClient.get("/api/delivery/dashboard", { signal });
  if (data?.success === false) {
    throw new Error(data.message || "Unable to load delivery dashboard");
  }
  return data.dashboard;
}

export async function fetchAvailableDeliveries(
  { page = 1, limit = 12 } = {},
  { signal } = {}
) {
  const { data } = await apiClient.get("/api/delivery/orders/available", {
    params: { page, limit },
    signal,
  });
  if (data?.success === false) {
    throw new Error(data.message || "Unable to load available deliveries");
  }
  return {
    isAvailable: Boolean(data?.isAvailable),
    count: Number(data?.count || 0),
    orders: Array.isArray(data?.orders) ? data.orders : [],
    pagination: data?.pagination || {
      currentPage: page,
      limit,
      totalOrders: 0,
      totalPages: 0,
      hasNextPage: false,
      hasPrevPage: false,
    },
  };
}

export async function acceptDeliveryOrder(orderId) {
  const { data } = await apiClient.post(
    `/api/delivery/orders/${encodeURIComponent(orderId)}/accept`
  );
  if (data?.success === false) {
    throw new Error(data.message || "Unable to accept delivery order");
  }
  return data;
}

export async function fetchAssignedDeliveries({ signal } = {}) {
  const { data } = await apiClient.get("/api/delivery/orders/assigned", {
    signal,
  });
  if (data?.success === false) {
    throw new Error(data.message || "Unable to load assigned deliveries");
  }
  return {
    count: Number(data?.count || 0),
    orders: Array.isArray(data?.orders) ? data.orders : [],
  };
}

export async function fetchDeliveryOrderById(orderId, { signal } = {}) {
  const { data } = await apiClient.get(
    `/api/delivery/orders/${encodeURIComponent(orderId)}`,
    { signal }
  );
  if (data?.success === false) {
    throw new Error(data.message || "Unable to load order details");
  }
  return data.order;
}

export async function markOrderPickedUp(orderId) {
  const { data } = await apiClient.patch(
    `/api/delivery/orders/${encodeURIComponent(orderId)}/pickup`
  );
  if (data?.success === false) {
    throw new Error(data.message || "Unable to mark order as picked up");
  }
  return data;
}

export async function markOrderDelivered(orderId, { codCollected } = {}) {
  const payload = codCollected === true ? { codCollected: true } : {};
  const { data } = await apiClient.patch(
    `/api/delivery/orders/${encodeURIComponent(orderId)}/deliver`,
    payload
  );
  if (data?.success === false) {
    throw new Error(data.message || "Unable to complete delivery");
  }
  return data;
}

export async function fetchDeliveryHistory(
  { page = 1, limit = 12 } = {},
  { signal } = {}
) {
  const { data } = await apiClient.get("/api/delivery/history", {
    params: { page, limit },
    signal,
  });
  if (data?.success === false) {
    throw new Error(data.message || "Unable to load delivery history");
  }
  return {
    count: Number(data?.count || 0),
    orders: Array.isArray(data?.orders) ? data.orders : [],
    pagination: data?.pagination || {
      currentPage: page,
      limit,
      totalOrders: 0,
      totalPages: 0,
      hasNextPage: false,
      hasPrevPage: false,
    },
  };
}

export async function fetchDeliveryEarnings({ signal } = {}) {
  const { data } = await apiClient.get("/api/delivery/earnings", { signal });
  if (data?.success === false) {
    throw new Error(data.message || "Unable to load delivery earnings");
  }
  return data.earnings;
}

export async function fetchDeliveryProfile({ signal } = {}) {
  const { data } = await apiClient.get("/api/delivery/profile", { signal });
  if (data?.success === false) {
    throw new Error(data.message || "Unable to load delivery profile");
  }
  return data.user;
}

export async function updateDeliveryProfile(payload) {
  const { data } = await apiClient.patch("/api/delivery/profile", payload);
  if (data?.success === false) {
    throw new Error(data.message || "Unable to update delivery profile");
  }
  return data;
}
