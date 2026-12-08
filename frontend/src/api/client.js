import axios from "axios";

export const API_BASE_URL =
  import.meta.env.VITE_API_URL?.trim() || "http://localhost:8000";

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 15000,
  headers: {
    "Content-Type": "application/json",
  },
});

export default apiClient;
