import apiClient from "./client";

export async function fetchUserAddresses() {
  const { data } = await apiClient.get("/api/user/addresses");
  if (data?.success === false) {
    throw new Error(data.message || "Unable to load saved addresses");
  }
  return Array.isArray(data?.addresses) ? data.addresses : [];
}

export async function createUserAddress(payload) {
  const { data } = await apiClient.post("/api/user/addresses", payload);
  if (data?.success === false) {
    throw new Error(data.message || "Unable to save address");
  }
  return data;
}

export async function updateUserAddress(addressId, payload) {
  const { data } = await apiClient.patch(
    `/api/user/addresses/${encodeURIComponent(addressId)}`,
    payload
  );
  if (data?.success === false) {
    throw new Error(data.message || "Unable to update address");
  }
  return data;
}

export async function deleteUserAddress(addressId) {
  const { data } = await apiClient.delete(
    `/api/user/addresses/${encodeURIComponent(addressId)}`
  );
  if (data?.success === false) {
    throw new Error(data.message || "Unable to delete address");
  }
  return data;
}

export async function setDefaultUserAddress(addressId) {
  const { data } = await apiClient.patch(
    `/api/user/addresses/${encodeURIComponent(addressId)}/default`
  );
  if (data?.success === false) {
    throw new Error(data.message || "Unable to set default address");
  }
  return data;
}
