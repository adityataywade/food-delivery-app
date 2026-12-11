// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import apiClient from "../api/client";
import cartReducer from "../redux/cartSlice";
import userReducer from "../redux/userSlice";
import Home from "./Home";
import RestaurantDetails from "./RestaurantDetails";

const SAMPLE_RESTAURANTS = [
  {
    _id: "rest-1",
    name: "Spice Garden",
    image: "https://example.com/spice.jpg",
    cuisine: ["Indian", "North Indian"],
    rating: 4.5,
    deliveryTime: 30,
    priceForTwo: 400,
    address: "Amravati, Maharashtra",
    isOpen: true,
  },
  {
    _id: "rest-2",
    name: "Pizza Corner",
    image: "https://example.com/pizza.jpg",
    cuisine: ["Italian", "Pizza"],
    rating: 4.3,
    deliveryTime: 35,
    priceForTwo: 500,
    address: "Amravati, Maharashtra",
    isOpen: false,
  },
];

const SAMPLE_FOODS = [
  {
    _id: "food-1",
    name: "Margherita Pizza",
    image: "https://example.com/m.jpg",
    description: "Tomato and mozzarella",
    price: 250,
    category: "Pizza",
    isVeg: true,
    isAvailable: true,
  },
  {
    _id: "food-2",
    name: "Chicken Pepperoni Pizza",
    image: "https://example.com/p.jpg",
    description: "Pepperoni and chicken",
    price: 420,
    category: "Pizza",
    isVeg: false,
    isAvailable: true,
  },
];

function renderApp(ui, { initialEntries = ["/"] } = {}) {
  const store = configureStore({
    reducer: {
      user: userReducer,
      cart: cartReducer,
    },
    preloadedState: {
      user: { userData: null, authLoading: false },
      cart: { items: [] },
    },
  });

  return {
    store,
    ...render(
      <Provider store={store}>
        <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
      </Provider>
    ),
  };
}

describe("Module 3 frontend discovery, menu filtering, and cart integration", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
  });

  it("1 & 7. renders loading skeleton first, then restaurant cards with open/closed badges", async () => {
    let resolveRequest;
    vi.spyOn(apiClient, "get").mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRequest = resolve;
        })
    );

    renderApp(<Home />);

    expect(screen.getByRole("status", { name: "Loading restaurants" })).toBeTruthy();

    resolveRequest({
      data: {
        success: true,
        restaurants: SAMPLE_RESTAURANTS,
        pagination: {
          currentPage: 1,
          limit: 8,
          totalRestaurants: 2,
          totalPages: 1,
          hasNextPage: false,
          hasPrevPage: false,
        },
      },
    });

    await waitFor(() => {
      expect(screen.getByText("Spice Garden")).toBeTruthy();
      expect(screen.getByText("Pizza Corner")).toBeTruthy();
    });
    expect(screen.getByText("Open")).toBeTruthy();
    expect(screen.getByText("Closed")).toBeTruthy();
  });

  it("2 & 3. debounces search input before calling backend API", async () => {
    vi.useFakeTimers();

    const getSpy = vi.spyOn(apiClient, "get").mockResolvedValue({
      data: {
        success: true,
        restaurants: SAMPLE_RESTAURANTS,
        pagination: {
          currentPage: 1,
          limit: 8,
          totalRestaurants: 2,
          totalPages: 1,
          hasNextPage: false,
          hasPrevPage: false,
        },
      },
    });

    renderApp(<Home />);

    await act(async () => {
      await Promise.resolve();
    });
    expect(getSpy).toHaveBeenCalledTimes(1);

    const searchInput = screen.getByLabelText("Search restaurants or cuisines");
    fireEvent.change(searchInput, { target: { value: "p" } });
    fireEvent.change(searchInput, { target: { value: "pi" } });
    fireEvent.change(searchInput, { target: { value: "pizza" } });

    await act(async () => {
      vi.advanceTimersByTime(200);
    });
    expect(getSpy).toHaveBeenCalledTimes(1);

    await act(async () => {
      vi.advanceTimersByTime(200);
      await Promise.resolve();
    });

    expect(getSpy).toHaveBeenCalledTimes(2);
    expect(getSpy).toHaveBeenLastCalledWith(
      "/api/restaurant/all",
      expect.objectContaining({
        params: expect.objectContaining({ q: "pizza", page: 1 }),
      })
    );
  });

  it("4, 5 & 6. filters, sorts, and paginates via backend query params and resets page on filter change", async () => {
    const getSpy = vi.spyOn(apiClient, "get").mockResolvedValue({
      data: {
        success: true,
        restaurants: SAMPLE_RESTAURANTS,
        pagination: {
          currentPage: 1,
          limit: 8,
          totalRestaurants: 16,
          totalPages: 2,
          hasNextPage: true,
          hasPrevPage: false,
        },
      },
    });

    renderApp(<Home />);
    await waitFor(() => {
      expect(screen.getByText("Spice Garden")).toBeTruthy();
    });

    // Next page
    getSpy.mockResolvedValueOnce({
      data: {
        success: true,
        restaurants: [SAMPLE_RESTAURANTS[1]],
        pagination: {
          currentPage: 2,
          limit: 8,
          totalRestaurants: 16,
          totalPages: 2,
          hasNextPage: false,
          hasPrevPage: true,
        },
      },
    });

    fireEvent.click(screen.getByRole("button", { name: /Next/i }));
    await waitFor(() => {
      expect(getSpy).toHaveBeenLastCalledWith(
        "/api/restaurant/all",
        expect.objectContaining({
          params: expect.objectContaining({ page: 2, limit: 8 }),
        })
      );
    });

    // Apply Open Now filter -> resets page to 1
    fireEvent.click(screen.getByRole("button", { name: /Open Now/i }));
    await waitFor(() => {
      expect(getSpy).toHaveBeenLastCalledWith(
        "/api/restaurant/all",
        expect.objectContaining({
          params: expect.objectContaining({ isOpen: "true", page: 1 }),
        })
      );
    });

    // Apply Rating 4.0+ filter
    fireEvent.click(screen.getByRole("button", { name: /Rating 4\.0\+/i }));
    await waitFor(() => {
      expect(getSpy).toHaveBeenLastCalledWith(
        "/api/restaurant/all",
        expect.objectContaining({
          params: expect.objectContaining({ minRating: "4", page: 1 }),
        })
      );
    });

    // Change sort option
    fireEvent.change(screen.getByLabelText("Sort restaurants"), {
      target: { value: "rating_desc" },
    });
    await waitFor(() => {
      expect(getSpy).toHaveBeenLastCalledWith(
        "/api/restaurant/all",
        expect.objectContaining({
          params: expect.objectContaining({ sort: "rating_desc", page: 1 }),
        })
      );
    });

    // Click cuisine card
    fireEvent.click(
      screen.getByRole("button", { name: /Pizza/i, pressed: false })
    );
    await waitFor(() => {
      expect(getSpy).toHaveBeenLastCalledWith(
        "/api/restaurant/all",
        expect.objectContaining({
          params: expect.objectContaining({ cuisine: "Pizza", page: 1 }),
        })
      );
    });
  });

  it("8 & 9. renders empty state with filter reset and handles error with retry", async () => {
    const getSpy = vi
      .spyOn(apiClient, "get")
      .mockRejectedValueOnce(new Error("Network down"))
      .mockResolvedValueOnce({
        data: {
          success: true,
          restaurants: [],
          pagination: {
            currentPage: 1,
            limit: 8,
            totalRestaurants: 0,
            totalPages: 0,
            hasNextPage: false,
            hasPrevPage: false,
          },
        },
      });

    renderApp(<Home />);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeTruthy();
      expect(screen.getByText(/Restaurants couldn't load/i)).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    await waitFor(() => {
      expect(screen.getByText("No restaurants available yet")).toBeTruthy();
    });
    expect(getSpy).toHaveBeenCalledTimes(2);
  });

  it("10, 11, 12 & 13. navigates to RestaurantDetails, filters menu, adds to Redux cart, and updates Navbar count", async () => {
    const getSpy = vi.spyOn(apiClient, "get").mockImplementation((url) => {
      if (url === "/api/restaurant/all") {
        return Promise.resolve({
          data: {
            success: true,
            restaurants: [SAMPLE_RESTAURANTS[0]],
            pagination: {
              currentPage: 1,
              limit: 8,
              totalRestaurants: 1,
              totalPages: 1,
              hasNextPage: false,
              hasPrevPage: false,
            },
          },
        });
      }
      if (url === "/api/restaurant/rest-1") {
        return Promise.resolve({
          data: {
            success: true,
            restaurant: SAMPLE_RESTAURANTS[0],
          },
        });
      }
      if (url === "/api/food/restaurant/rest-1") {
        return Promise.resolve({
          data: {
            success: true,
            foods: SAMPLE_FOODS,
            categories: ["Pizza"],
            pagination: {
              currentPage: 1,
              limit: 12,
              totalFoods: 2,
              totalPages: 1,
              hasNextPage: false,
              hasPrevPage: false,
            },
          },
        });
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });

    renderApp(
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/restaurant/:id" element={<RestaurantDetails />} />
      </Routes>
    );

    await waitFor(() => {
      expect(screen.getByText("Spice Garden")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("link", { name: /View Spice Garden details/i }));

    await waitFor(() => {
      expect(screen.getByText("Margherita Pizza")).toBeTruthy();
      expect(screen.getByText("Chicken Pepperoni Pizza")).toBeTruthy();
    });

    // Navbar cart count initially 0
    const cartButton = screen.getByRole("button", { name: "Shopping cart" });
    expect(cartButton.textContent).toContain("0");

    // Add first item to cart -> updates Navbar cart badge to 1 and shows stepper
    const addButtons = screen.getAllByRole("button", { name: "ADD" });
    fireEvent.click(addButtons[0]);

    await waitFor(() => {
      expect(cartButton.textContent).toContain("1");
    });

    // Increase quantity -> badge becomes 2
    fireEvent.click(
      screen.getByRole("button", { name: /Increase Margherita Pizza quantity/i })
    );
    await waitFor(() => {
      expect(cartButton.textContent).toContain("2");
    });

    // Decrease quantity -> badge becomes 1
    fireEvent.click(
      screen.getByRole("button", { name: /Decrease Margherita Pizza quantity/i })
    );
    await waitFor(() => {
      expect(cartButton.textContent).toContain("1");
    });

    // Menu Veg filter calls backend with isVeg=true
    fireEvent.click(screen.getByRole("button", { name: "Veg" }));
    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith(
        "/api/food/restaurant/rest-1",
        expect.objectContaining({
          params: expect.objectContaining({ isVeg: "true", page: 1 }),
        })
      );
    });

    // Menu category filter calls backend with category=Pizza
    fireEvent.click(screen.getByRole("button", { name: "Pizza" }));
    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith(
        "/api/food/restaurant/rest-1",
        expect.objectContaining({
          params: expect.objectContaining({ category: "Pizza", page: 1 }),
        })
      );
    });
  });

  it("12b. prevents adding food from a closed restaurant", async () => {
    vi.spyOn(apiClient, "get").mockImplementation((url) => {
      if (url === "/api/restaurant/rest-2") {
        return Promise.resolve({
          data: {
            success: true,
            restaurant: SAMPLE_RESTAURANTS[1],
          },
        });
      }
      if (url === "/api/food/restaurant/rest-2") {
        return Promise.resolve({
          data: {
            success: true,
            foods: [SAMPLE_FOODS[0]],
            categories: ["Pizza"],
            pagination: {
              currentPage: 1,
              limit: 12,
              totalFoods: 1,
              totalPages: 1,
              hasNextPage: false,
              hasPrevPage: false,
            },
          },
        });
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });

    const { store } = renderApp(
      <Routes>
        <Route path="/restaurant/:id" element={<RestaurantDetails />} />
      </Routes>,
      { initialEntries: ["/restaurant/rest-2"] }
    );

    await waitFor(() => {
      expect(screen.getByText(/currently closed/i)).toBeTruthy();
    });

    const closedBtn = screen.getByRole("button", { name: "CLOSED" });
    expect(closedBtn.disabled).toBe(true);
    fireEvent.click(closedBtn);
    expect(store.getState().cart.items).toHaveLength(0);
  });
});
