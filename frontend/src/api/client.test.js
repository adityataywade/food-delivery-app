import { describe, expect, it, vi } from "vitest";

describe("apiClient configuration", () => {
  it("enables withCredentials and defaults baseURL when VITE_API_URL is unset", async () => {
    vi.unstubAllEnvs();
    vi.resetModules();

    const { default: apiClient, API_BASE_URL } = await import("./client.js");
    expect(apiClient.defaults.withCredentials).toBe(true);
    expect(API_BASE_URL).toBe("http://localhost:8000");
    expect(apiClient.defaults.baseURL).toBe("http://localhost:8000");
  });

  it("uses VITE_API_URL when configured", async () => {
    vi.stubEnv("VITE_API_URL", "https://api.example.com");
    vi.resetModules();

    const { default: apiClient, API_BASE_URL } = await import("./client.js");
    expect(API_BASE_URL).toBe("https://api.example.com");
    expect(apiClient.defaults.baseURL).toBe("https://api.example.com");
    expect(apiClient.defaults.withCredentials).toBe(true);

    vi.unstubAllEnvs();
  });
});
