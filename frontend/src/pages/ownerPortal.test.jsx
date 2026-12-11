// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { AxiosError } from "axios";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import apiClient from "../api/client";
import OwnerRoute from "../components/OwnerRoute";
import cartReducer from "../redux/cartSlice";
import userReducer from "../redux/userSlice";
import OwnerAnalytics from "./owner/OwnerAnalytics";
import OwnerDashboard from "./owner/OwnerDashboard";
import OwnerMenu from "./owner/OwnerMenu";
import OwnerOrderDetails from "./owner/OwnerOrderDetails";
import OwnerOrders from "./owner/OwnerOrders";
import OwnerRestaurant from "./owner/OwnerRestaurant";

const OWNER_USER = {
  _id: "owner-1",
  fullName: "Rajeshwari Kitchen",
  email: "owner@example.com",
  mobile: "9876500001",
  role: "owner",
};

const CUSTOMER_USER = {
  _id: "user-1",
  fullName: "Alice",
  email: "alice@example.com",
  mobile: "9876543210",
  role: "user",
};

const SAMPLE_RESTAURANT = {
  _id: "rest-1",
  name: "Spice Garden",
  description: "Authentic homestyle curries",
  image: "https://example.com/spice.jpg",
  cuisine: ["North Indian", "Biryani"],
  address: "MG Road, Amravati",
  deliveryTime: 30,
  priceForTwo: 450,
  isOpen: true,
};

const SAMPLE_FOODS = [
  {
    _id: "food-1",
    name: "Paneer Tikka",
    description: "Smoky grilled cottage cheese",
    price: 220,
    category: "Starters",
    image: "https://example.com/paneer.jpg",
    isVeg: true,
    isAvailable: true,
  },
];

const SAMPLE_ORDERS = [
  {
    _id: "ord-1",
    orderNumber: "CC-2026-0001",
    orderStatus: "placed",
    createdAt: "2026-12-09T10:00:00.000Z",
    deliveryAddress: {
      fullName: "Alice",
      mobile: "9876543210",
      houseNumber: "101",
      street: "MG Road",
      area: "Camp",
      city: "Amravati",
      state: "Maharashtra",
      pincode: "444601",
    },
    items: [
      {
        food: "food-1",
        name: "Paneer Tikka",
        image: "https://example.com/paneer.jpg",
        quantity: 2,
        unitPrice: 220,
        lineTotal: 440,
      },
    ],
    bill: {
      itemTotal: 440,
      deliveryFee: 30,
      platformFee: 5,
      tax: 22,
      discount: 0,
      grandTotal: 497,
    },
    payment: {
      method: "cod",
      status: "pending",
    },
  },
];

const SAMPLE_ANALYTICS = {
  totalOrders: 12,
  todayOrders: 3,
  activeOrders: 2,
  completedOrders: 9,
  cancelledOrders: 1,
  completedRevenue: 4200,
  pendingCodRevenue: 850,
  totalSales: 5050,
  averageOrderValue: 459.09,
  popularItems: [
    {
      foodId: "food-1",
      name: "Paneer Tikka",
      totalQuantity: 18,
      totalRevenue: 3960,
      orderCount: 10,
    },
  ],
};

function makeAxiosError(status, message = "Request failed") {
  return new AxiosError(message, "ERR_BAD_REQUEST", undefined, undefined, {
    status,
    data: { success: false, message },
  });
}

function createTestStore({ userData = OWNER_USER, authLoading = false } = {}) {
  return configureStore({
    reducer: {
      user: userReducer,
      cart: cartReducer,
    },
    preloadedState: {
      user: {
        userData,
        authLoading,
      },
    },
  });
}

function renderWithRouter(ui, { store, initialEntries = ["/owner"] } = {}) {
  const testStore = store || createTestStore();
  return {
    store: testStore,
    ...render(
      <Provider store={testStore}>
        <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
      </Provider>
    ),
  };
}

describe("Module 6 Frontend Owner Portal", () => {
  let getSpy;
  let postSpy;
  let patchSpy;
  let deleteSpy;

  beforeEach(() => {
    getSpy = vi.spyOn(apiClient, "get");
    postSpy = vi.spyOn(apiClient, "post");
    patchSpy = vi.spyOn(apiClient, "patch");
    deleteSpy = vi.spyOn(apiClient, "delete");
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  describe("OwnerRoute authorization guard", () => {
    it("redirects unauthenticated users to /signin", async () => {
      const store = createTestStore({ userData: null, authLoading: false });
      renderWithRouter(
        <Routes>
          <Route path="/signin" element={<div>Sign In Page</div>} />
          <Route path="/owner" element={<OwnerRoute />}>
            <Route index element={<div>Protected Owner Area</div>} />
          </Route>
        </Routes>,
        { store, initialEntries: ["/owner"] }
      );

      expect(screen.getByText("Sign In Page")).toBeTruthy();
      expect(screen.queryByText("Protected Owner Area")).toBeNull();
    });

    it("renders 403 access denied UI for customer accounts", () => {
      const store = createTestStore({
        userData: CUSTOMER_USER,
        authLoading: false,
      });
      renderWithRouter(
        <Routes>
          <Route path="/owner" element={<OwnerRoute />}>
            <Route index element={<div>Protected Owner Area</div>} />
          </Route>
        </Routes>,
        { store, initialEntries: ["/owner"] }
      );

      expect(
        screen.getByText(/Restaurant Owner Access Required/i)
      ).toBeTruthy();
      expect(screen.queryByText("Protected Owner Area")).toBeNull();
    });

    it("renders nested owner routes when authenticated user has role owner", () => {
      const store = createTestStore({
        userData: OWNER_USER,
        authLoading: false,
      });
      renderWithRouter(
        <Routes>
          <Route path="/owner" element={<OwnerRoute />}>
            <Route index element={<div>Protected Owner Area</div>} />
          </Route>
        </Routes>,
        { store, initialEntries: ["/owner"] }
      );

      expect(screen.getByText("Protected Owner Area")).toBeTruthy();
    });
  });

  describe("OwnerDashboard & OwnerRestaurant", () => {
    it("shows loading state then renders dashboard summary and open/close toggle", async () => {
      getSpy.mockImplementation((url) => {
        if (url === "/api/owner/restaurant") {
          return Promise.resolve({
            data: { success: true, restaurant: SAMPLE_RESTAURANT },
          });
        }
        if (url === "/api/owner/analytics") {
          return Promise.resolve({
            data: { success: true, analytics: SAMPLE_ANALYTICS },
          });
        }
        if (url === "/api/owner/orders") {
          return Promise.resolve({
            data: { success: true, orders: SAMPLE_ORDERS, pagination: {} },
          });
        }
        return Promise.reject(makeAxiosError(404));
      });
      patchSpy.mockResolvedValueOnce({
        data: {
          success: true,
          message: "Restaurant closed",
          restaurant: { ...SAMPLE_RESTAURANT, isOpen: false },
        },
      });

      renderWithRouter(<OwnerDashboard />);

      expect(
        screen.getByText(/Loading your restaurant dashboard/i)
      ).toBeTruthy();

      await waitFor(() => {
        expect(screen.getByText("Spice Garden")).toBeTruthy();
      });
      expect(screen.getByText("CC-2026-0001")).toBeTruthy();

      fireEvent.click(
        screen.getByRole("button", { name: /Close restaurant/i })
      );

      await waitFor(() => {
        expect(patchSpy).toHaveBeenCalledWith("/api/owner/restaurant/status", {
          isOpen: false,
        });
      });
      expect(screen.getByText("Closed")).toBeTruthy();
    });

    it("renders empty setup prompt on dashboard when restaurant is not yet created", async () => {
      getSpy.mockRejectedValue(makeAxiosError(404, "Restaurant not found"));

      renderWithRouter(<OwnerDashboard />);

      await waitFor(() => {
        expect(screen.getByText(/No restaurant assigned yet/i)).toBeTruthy();
      });
      expect(
        screen.getByRole("link", { name: /Set up restaurant/i })
      ).toBeTruthy();
    });

    it("allows owner without a restaurant to create one in OwnerRestaurant", async () => {
      getSpy.mockRejectedValueOnce(makeAxiosError(404, "Restaurant not found"));
      postSpy.mockResolvedValueOnce({
        data: {
          success: true,
          message: "Restaurant created",
          restaurant: SAMPLE_RESTAURANT,
        },
      });

      renderWithRouter(<OwnerRestaurant />);

      await waitFor(() => {
        expect(screen.getByLabelText(/Restaurant Name/i)).toBeTruthy();
      });

      fireEvent.change(screen.getByLabelText(/Restaurant Name/i), {
        target: { value: "Spice Garden" },
      });
      fireEvent.change(screen.getByLabelText(/Cuisines/i), {
        target: { value: "North Indian, Biryani" },
      });
      fireEvent.change(screen.getByLabelText(/Address/i), {
        target: { value: "MG Road, Amravati" },
      });
      fireEvent.change(screen.getByLabelText(/Image URL/i), {
        target: { value: "https://example.com/spice.jpg" },
      });

      fireEvent.click(
        screen.getByRole("button", { name: /Create Restaurant/i })
      );

      await waitFor(() => {
        expect(postSpy).toHaveBeenCalledWith(
          "/api/owner/restaurant",
          expect.objectContaining({
            name: "Spice Garden",
            cuisine: ["North Indian", "Biryani"],
            address: "MG Road, Amravati",
          })
        );
      });
    });
  });

  describe("OwnerMenu CRUD", () => {
    it("renders menu items, creates a dish, toggles availability, and deletes with confirmation", async () => {
      let currentFoods = [...SAMPLE_FOODS];
      getSpy.mockImplementation(() =>
        Promise.resolve({
          data: {
            success: true,
            foods: currentFoods,
            categories: ["Starters", "Main Course"],
            pagination: {
              currentPage: 1,
              totalPages: 1,
              totalFoods: currentFoods.length,
            },
          },
        })
      );
      postSpy.mockImplementation((_url, body) => {
        const created = { _id: "food-2", ...body };
        currentFoods = [created, ...currentFoods];
        return Promise.resolve({
          data: {
            success: true,
            message: "Food item created",
            food: created,
          },
        });
      });
      patchSpy.mockResolvedValueOnce({
        data: {
          success: true,
          message: "Availability updated",
          food: { ...SAMPLE_FOODS[0], isAvailable: false },
        },
      });
      deleteSpy.mockImplementation(() => {
        currentFoods = currentFoods.filter((f) => f._id !== "food-1");
        return Promise.resolve({
          data: { success: true, message: "Food item deleted" },
        });
      });

      renderWithRouter(<OwnerMenu />);

      await waitFor(() => {
        expect(screen.getByText("Paneer Tikka")).toBeTruthy();
      });

      // Create food
      fireEvent.click(screen.getByRole("button", { name: /\+ Add dish/i }));
      fireEvent.change(screen.getByLabelText(/Dish Name/i), {
        target: { value: "Masala Chai" },
      });
      fireEvent.change(screen.getByLabelText(/Price/i), {
        target: { value: "40" },
      });
      fireEvent.change(screen.getByPlaceholderText(/e\.g\. Main Course/i), {
        target: { value: "Beverages" },
      });
      fireEvent.change(screen.getByLabelText(/Image URL/i), {
        target: { value: "https://example.com/chai.jpg" },
      });
      fireEvent.click(screen.getByRole("button", { name: /Create dish/i }));

      await waitFor(() => {
        expect(postSpy).toHaveBeenCalledWith(
          "/api/owner/foods",
          expect.objectContaining({
            name: "Masala Chai",
            price: 40,
            category: "Beverages",
          })
        );
      });

      await waitFor(() => {
        expect(screen.getByText("Masala Chai")).toBeTruthy();
      });

      // Toggle availability on Paneer Tikka
      const unavailableBtns = screen.getAllByRole("button", {
        name: /Mark Unavailable/i,
      });
      fireEvent.click(unavailableBtns[unavailableBtns.length - 1]);

      await waitFor(() => {
        expect(patchSpy).toHaveBeenCalledWith(
          "/api/owner/foods/food-1/availability",
          { isAvailable: false }
        );
      });

      // Delete with confirmation
      const deleteBtns = screen.getAllByRole("button", { name: /^Delete$/i });
      fireEvent.click(deleteBtns[deleteBtns.length - 1]);

      expect(screen.getByRole("dialog")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: /Delete dish/i }));

      await waitFor(() => {
        expect(deleteSpy).toHaveBeenCalledWith("/api/owner/foods/food-1");
      });
    });
  });

  describe("OwnerOrders & OwnerOrderDetails", () => {
    it("advances order status and handles rejection with reason modal", async () => {
      getSpy.mockResolvedValue({
        data: {
          success: true,
          orders: SAMPLE_ORDERS,
          pagination: { currentPage: 1, totalPages: 1, totalOrders: 1 },
        },
      });
      patchSpy
        .mockResolvedValueOnce({
          data: {
            success: true,
            message: "Order updated",
            order: { ...SAMPLE_ORDERS[0], orderStatus: "confirmed" },
          },
        })
        .mockResolvedValueOnce({
          data: {
            success: true,
            message: "Order rejected",
            order: {
              ...SAMPLE_ORDERS[0],
              orderStatus: "cancelled",
              cancellationReason: "Out of Paneer",
            },
          },
        });

      renderWithRouter(<OwnerOrders />);

      await waitFor(() => {
        expect(screen.getByText("CC-2026-0001")).toBeTruthy();
      });

      fireEvent.click(screen.getByRole("button", { name: /Accept Order/i }));

      await waitFor(() => {
        expect(patchSpy).toHaveBeenCalledWith("/api/owner/orders/ord-1/status", {
          status: "confirmed",
        });
      });

      await waitFor(() => {
        expect(
          screen.getByRole("button", { name: /Start Preparing/i })
        ).toBeTruthy();
      });

      // Reject confirmed order with reason modal
      fireEvent.click(screen.getByRole("button", { name: /^Reject$/i }));
      fireEvent.change(screen.getByLabelText(/Rejection reason/i), {
        target: { value: "Out of Paneer" },
      });
      fireEvent.click(
        screen.getByRole("button", { name: /Confirm Rejection/i })
      );

      await waitFor(() => {
        expect(patchSpy).toHaveBeenCalledWith("/api/owner/orders/ord-1/status", {
          status: "cancelled",
          reason: "Out of Paneer",
        });
      });
      expect(screen.getByText(/Reason: Out of Paneer/i)).toBeTruthy();
    });

    it("renders single order detail view", async () => {
      getSpy.mockResolvedValueOnce({
        data: { success: true, order: SAMPLE_ORDERS[0] },
      });

      renderWithRouter(
        <Routes>
          <Route
            path="/owner/orders/:orderId"
            element={<OwnerOrderDetails />}
          />
        </Routes>,
        { initialEntries: ["/owner/orders/ord-1"] }
      );

      await waitFor(() => {
        expect(screen.getByText(/Order #CC-2026-0001/i)).toBeTruthy();
      });
      expect(screen.getAllByText("Alice").length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText(/Paneer Tikka/i)).toBeTruthy();
    });
  });

  describe("OwnerAnalytics", () => {
    it("displays revenue breakdown, popular items, and handles error states", async () => {
      getSpy
        .mockRejectedValueOnce(makeAxiosError(500, "Aggregation timeout"))
        .mockResolvedValueOnce({
          data: {
            success: true,
            analytics: { ...SAMPLE_ANALYTICS, popularItems: [] },
          },
        });

      renderWithRouter(<OwnerAnalytics />);

      await waitFor(() => {
        expect(screen.getByText(/Could not load analytics/i)).toBeTruthy();
      });

      fireEvent.click(screen.getByRole("button", { name: /Try again/i }));

      await waitFor(() => {
        expect(screen.getByText(/Completed Paid Revenue/i)).toBeTruthy();
      });
      expect(screen.getByText(/Pending COD Revenue/i)).toBeTruthy();
      expect(
        screen.getByText(/No eligible order data yet to rank popular dishes/i)
      ).toBeTruthy();
    });
  });
});
