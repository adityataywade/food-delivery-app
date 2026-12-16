// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const { mockSocket, mockSocketRegistry } = vi.hoisted(() => {
  const listeners = new Map();
  const reconnectHandlers = new Set();
  const socket = {
    connected: true,
    emit: vi.fn(),
    connect: vi.fn(() => {
      socket.connected = true;
    }),
    disconnect: vi.fn(() => {
      socket.connected = false;
    }),
    on: vi.fn((eventName, cb) => {
      if (!listeners.has(eventName)) listeners.set(eventName, new Set());
      listeners.get(eventName).add(cb);
    }),
    off: vi.fn((eventName, cb) => {
      listeners.get(eventName)?.delete(cb);
    }),
  };

  return {
    mockSocket: socket,
    mockSocketRegistry: {
      listeners,
      reconnectHandlers,
      trigger(eventName, payload) {
        for (const cb of listeners.get(eventName) || []) {
          cb(payload);
        }
      },
      triggerReconnect() {
        for (const cb of reconnectHandlers) {
          cb();
        }
      },
      listenerCount(eventName) {
        return listeners.get(eventName)?.size || 0;
      },
      clear() {
        listeners.clear();
        reconnectHandlers.clear();
        socket.emit.mockClear();
        socket.connect.mockClear();
        socket.disconnect.mockClear();
        socket.on.mockClear();
        socket.off.mockClear();
      },
    },
  };
});

vi.mock("../socket/socketClient", () => ({
  connectSocket: vi.fn(() => mockSocket.connect()),
  disconnectSocket: vi.fn(() => mockSocket.disconnect()),
  subscribeSocketEvent: vi.fn((eventName, handler) => {
    mockSocket.on(eventName, handler);
    return () => mockSocket.off(eventName, handler);
  }),
  subscribeSocketReconnect: vi.fn((cb) => {
    mockSocketRegistry.reconnectHandlers.add(cb);
    return () => mockSocketRegistry.reconnectHandlers.delete(cb);
  }),
  joinOrderRoom: vi.fn((orderId) => {
    mockSocket.emit("order:join", orderId);
    return () => mockSocket.emit("order:leave", orderId);
  }),
  joinRestaurantReviewsRoom: vi.fn((restaurantId) => {
    mockSocket.emit("restaurant:reviews:join", restaurantId);
    return () => mockSocket.emit("restaurant:reviews:leave", restaurantId);
  }),
  getSocketClientInstance: vi.fn(() => mockSocket),
}));

import apiClient from "../api/client";
import RestaurantCard from "../components/RestaurantCard";
import DeliveryRoute from "../components/DeliveryRoute";
import OwnerRoute from "../components/OwnerRoute";
import cartReducer from "../redux/cartSlice";
import userReducer from "../redux/userSlice";
import Home from "./Home";
import OrderDetails from "./OrderDetails";
import RestaurantDetails from "./RestaurantDetails";
import AvailableDeliveries from "./delivery/AvailableDeliveries";
import OwnerDashboard from "./owner/OwnerDashboard";
import OwnerOrders from "./owner/OwnerOrders";
import OwnerRestaurant from "./owner/OwnerRestaurant";
import OwnerReviews from "./owner/OwnerReviews";

const CUSTOMER_USER = {
  _id: "cust-1",
  fullName: "Alice",
  email: "alice@example.com",
  role: "user",
};

const OWNER_USER = {
  _id: "owner-1",
  fullName: "Chef Raj",
  email: "owner@example.com",
  role: "owner",
};

const RIDER_USER = {
  _id: "rider-1",
  fullName: "Vikram Rider",
  email: "rider@example.com",
  role: "deliveryPerson",
  deliveryProfile: { isAvailable: true, vehicleType: "bike" },
};

const BASE_ORDER = {
  _id: "ord-1",
  orderNumber: "ORD-2026-1001",
  user: "cust-1",
  restaurant: "rest-1",
  orderStatus: "placed",
  createdAt: "2026-12-16T10:00:00.000Z",
  restaurantSnapshot: {
    name: "Spice Garden",
    image: "spice.jpg",
    address: "MG Road",
    deliveryTime: 30,
  },
  items: [
    {
      food: "food-1",
      name: "Paneer Tikka",
      image: "p.jpg",
      quantity: 1,
      unitPrice: 250,
      lineTotal: 250,
    },
  ],
  deliveryAddress: {
    label: "Home",
    fullName: "Alice",
    mobile: "9876543210",
    houseNumber: "10",
    street: "MG Road",
    area: "Camp",
    city: "Amravati",
    state: "Maharashtra",
    pincode: "444601",
  },
  bill: {
    itemTotal: 250,
    deliveryFee: 30,
    platformFee: 5,
    tax: 13,
    discount: 0,
    grandTotal: 298,
  },
  payment: { method: "cod", status: "pending" },
};

function renderWithUser(ui, { userData = CUSTOMER_USER, initialEntries = ["/"] } = {}) {
  const store = configureStore({
    reducer: {
      user: userReducer,
      cart: cartReducer,
    },
    preloadedState: {
      user: { userData, authLoading: false },
      cart: {
        items: [],
        restaurant: null,
        loading: false,
        clearing: false,
        pendingFoodIds: [],
        error: null,
        conflict: null,
      },
    },
  });

  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </Provider>
  );
}

describe("Socket.IO Real-Time Frontend Integration & priceForTwo Removal", () => {
  let getSpy;

  beforeEach(() => {
    mockSocketRegistry.clear();
    getSpy = vi.spyOn(apiClient, "get");
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("removes 'for two' / priceForTwo UI from Home, RestaurantCard, RestaurantDetails, and OwnerRestaurant", async () => {
    getSpy.mockImplementation((url) => {
      if (url === "/api/restaurant/all") {
        return Promise.resolve({
          data: {
            success: true,
            restaurants: [
              {
                _id: "rest-1",
                name: "Spice Garden",
                image: "spice.jpg",
                cuisine: ["Indian"],
                rating: 4.5,
                deliveryTime: 25,
                priceForTwo: 400,
                address: "MG Road",
                isOpen: true,
              },
            ],
            pagination: { currentPage: 1, limit: 8, totalRestaurants: 1, totalPages: 1 },
          },
        });
      }
      if (url === "/api/restaurant/rest-1") {
        return Promise.resolve({
          data: {
            success: true,
            restaurant: {
              _id: "rest-1",
              name: "Spice Garden",
              image: "spice.jpg",
              cuisine: ["Indian"],
              rating: 4.5,
              reviewCount: 0,
              deliveryTime: 25,
              priceForTwo: 400,
              address: "MG Road",
              isOpen: true,
            },
          },
        });
      }
      if (url === "/api/food/restaurant/rest-1") {
        return Promise.resolve({
          data: {
            success: true,
            foods: [],
            categories: [],
            pagination: { currentPage: 1, limit: 12, totalFoods: 0, totalPages: 0 },
          },
        });
      }
      if (url === "/api/reviews/restaurant/rest-1") {
        return Promise.resolve({
          data: {
            success: true,
            summary: { averageRating: 0, reviewCount: 0, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } },
            reviews: [],
            pagination: { currentPage: 1, limit: 6, totalReviews: 0, totalPages: 0 },
          },
        });
      }
      if (url === "/api/owner/restaurant") {
        return Promise.resolve({
          data: {
            success: true,
            restaurant: {
              _id: "rest-1",
              name: "Spice Garden",
              image: "https://example.com/spice.jpg",
              cuisine: ["Indian"],
              deliveryTime: 25,
              address: "MG Road, Amravati",
              isOpen: true,
            },
          },
        });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    // RestaurantCard does not render "for two" even if legacy priceForTwo is present
    renderWithUser(
      <RestaurantCard
        restaurant={{
          _id: "rest-1",
          name: "Spice Garden",
          cuisine: ["Indian"],
          rating: 4.5,
          deliveryTime: 25,
          priceForTwo: 400,
          address: "MG Road",
          isOpen: true,
        }}
      />
    );
    expect(screen.queryByText(/for two/i)).toBeNull();
    cleanup();

    // Home sort select no longer offers price_asc / price_desc options
    renderWithUser(<Home />);
    await waitFor(() => expect(screen.getByText("Spice Garden")).toBeTruthy());
    const sortSelect = screen.getByLabelText("Sort restaurants");
    expect(sortSelect.innerHTML).not.toContain("price_asc");
    expect(sortSelect.innerHTML).not.toContain("price_desc");
    expect(screen.queryByText(/for two/i)).toBeNull();
    cleanup();

    // RestaurantDetails does not display Price for two
    renderWithUser(
      <Routes>
        <Route path="/restaurant/:id" element={<RestaurantDetails />} />
      </Routes>,
      { initialEntries: ["/restaurant/rest-1"] }
    );
    await waitFor(() => expect(screen.getByText("Spice Garden")).toBeTruthy());
    expect(screen.queryByText(/Price for two/i)).toBeNull();
    expect(screen.queryByText(/for two/i)).toBeNull();
    cleanup();

    // OwnerRestaurant form has no Price for Two input
    renderWithUser(<OwnerRestaurant />, { userData: OWNER_USER });
    await waitFor(() =>
      expect(screen.getByLabelText(/Restaurant Name/i)).toBeTruthy()
    );
    expect(screen.queryByLabelText(/Price for Two/i)).toBeNull();
  });

  it("updates customer OrderDetails live on status, assignment, pickup, delivery, and recovers on reconnect", async () => {
    let fetchCount = 0;
    getSpy.mockImplementation((url) => {
      if (url === "/api/orders/ord-1") {
        fetchCount += 1;
        return Promise.resolve({
          data: {
            success: true,
            order:
              fetchCount > 1
                ? { ...BASE_ORDER, orderStatus: "delivered", payment: { method: "cod", status: "paid" } }
                : BASE_ORDER,
          },
        });
      }
      if (url === "/api/reviews/order/ord-1") {
        return Promise.resolve({
          data: { success: true, eligible: true, review: null },
        });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    const { unmount } = renderWithUser(
      <Routes>
        <Route path="/orders/:orderId" element={<OrderDetails />} />
      </Routes>,
      { userData: CUSTOMER_USER, initialEntries: ["/orders/ord-1"] }
    );

    await waitFor(() => {
      expect(screen.getByText("Order Placed")).toBeTruthy();
    });
    expect(mockSocket.emit).toHaveBeenCalledWith("order:join", "ord-1");
    expect(mockSocketRegistry.listenerCount("order:statusUpdated")).toBe(1);

    act(() => {
      mockSocketRegistry.trigger("order:statusUpdated", {
        order: { ...BASE_ORDER, orderStatus: "ready" },
      });
    });
    expect(screen.getByText("Ready for Pickup")).toBeTruthy();

    act(() => {
      mockSocketRegistry.trigger("order:assigned", {
        order: {
          ...BASE_ORDER,
          orderStatus: "ready",
          deliveryPartnerSnapshot: {
            fullName: "Vikram Rider",
            mobile: "9998887776",
            vehicleType: "bike",
          },
        },
      });
    });
    expect(screen.getByText(/Vikram Rider/i)).toBeTruthy();

    act(() => {
      mockSocketRegistry.trigger("order:pickedUp", {
        order: { ...BASE_ORDER, orderStatus: "picked_up" },
      });
    });
    expect(screen.getAllByText("Out for Delivery").length).toBeGreaterThanOrEqual(1);

    // Trigger reconnect -> fetches authoritative REST state (now delivered)
    act(() => {
      mockSocketRegistry.triggerReconnect();
    });
    await waitFor(
      () => {
        expect(fetchCount).toBeGreaterThanOrEqual(2);
        expect(screen.getByRole("button", { name: "Submit Review" })).toBeTruthy();
      },
      { timeout: 3000 }
    );

    // Unmount cleans up listeners & leaves room without leaks
    unmount();
    expect(mockSocket.emit).toHaveBeenCalledWith("order:leave", "ord-1");
    expect(mockSocketRegistry.listenerCount("order:statusUpdated")).toBe(0);
    expect(mockSocketRegistry.listenerCount("order:assigned")).toBe(0);
    expect(mockSocketRegistry.listenerCount("order:pickedUp")).toBe(0);
    expect(mockSocketRegistry.listenerCount("order:delivered")).toBe(0);
  });

  it("updates OwnerDashboard and OwnerOrders immediately when new orders arrive", async () => {
    getSpy.mockImplementation((url) => {
      if (url === "/api/owner/restaurant") {
        return Promise.resolve({
          data: {
            success: true,
            restaurant: { _id: "rest-1", name: "Spice Garden", cuisine: ["Indian"], address: "Camp", isOpen: true },
          },
        });
      }
      if (url === "/api/owner/analytics") {
        return Promise.resolve({
          data: {
            success: true,
            analytics: { todayOrders: 1, activeOrders: 1, completedRevenue: 0, pendingCodRevenue: 298 },
          },
        });
      }
      if (url === "/api/owner/orders") {
        return Promise.resolve({
          data: {
            success: true,
            orders: [],
            pagination: { currentPage: 1, totalPages: 0, totalOrders: 0 },
          },
        });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    renderWithUser(
      <Routes>
        <Route path="/owner" element={<OwnerRoute />}>
          <Route index element={<OwnerDashboard />} />
          <Route path="orders" element={<OwnerOrders />} />
        </Route>
      </Routes>,
      { userData: OWNER_USER, initialEntries: ["/owner/orders"] }
    );

    await waitFor(() => {
      expect(screen.getByText("Live Updates")).toBeTruthy();
      expect(screen.getByText(/No orders in this status/i)).toBeTruthy();
    });

    act(() => {
      mockSocketRegistry.trigger("order:created", { order: BASE_ORDER });
    });

    expect(screen.getByText("ORD-2026-1001")).toBeTruthy();
  });

  it("adds ready orders to Delivery Partner AvailableDeliveries and removes them when accepted by another rider", async () => {
    getSpy.mockResolvedValueOnce({
      data: {
        success: true,
        isAvailable: true,
        orders: [],
        pagination: { currentPage: 1, totalPages: 0, totalOrders: 0 },
      },
    });

    renderWithUser(
      <Routes>
        <Route path="/delivery" element={<DeliveryRoute />}>
          <Route path="available" element={<AvailableDeliveries />} />
        </Route>
      </Routes>,
      { userData: RIDER_USER, initialEntries: ["/delivery/available"] }
    );

    await waitFor(() => {
      expect(screen.getByText("Live Queue")).toBeTruthy();
      expect(screen.getByText(/No ready orders right now/i)).toBeTruthy();
    });

    act(() => {
      mockSocketRegistry.trigger("delivery:availableOrder", {
        order: {
          _id: "ord-ready-1",
          orderNumber: "ORD-READY-99",
          orderStatus: "ready",
          createdAt: "2026-12-16T10:15:00.000Z",
          restaurantSnapshot: { name: "Spice Garden", address: "MG Road" },
          itemsCount: 2,
          deliveryArea: { label: "Home", area: "Camp", city: "Amravati", pincode: "444601" },
          bill: { grandTotal: 420 },
          payment: { method: "cod", status: "pending" },
          estimatedPayout: 30,
        },
      });
    });

    expect(screen.getByText("ORD-READY-99")).toBeTruthy();

    act(() => {
      mockSocketRegistry.trigger("delivery:orderRemoved", {
        orderId: "ord-ready-1",
        reason: "assigned",
      });
    });

    expect(screen.queryByText("ORD-READY-99")).toBeNull();
    expect(screen.getByText(/No ready orders right now/i)).toBeTruthy();
  });

  it("updates public RestaurantDetails reviews and OwnerReviews live on review events", async () => {
    getSpy.mockImplementation((url) => {
      if (url === "/api/restaurant/rest-1") {
        return Promise.resolve({
          data: {
            success: true,
            restaurant: {
              _id: "rest-1",
              name: "Spice Garden",
              cuisine: ["Indian"],
              rating: 0,
              reviewCount: 0,
              deliveryTime: 25,
              address: "MG Road",
              isOpen: true,
            },
          },
        });
      }
      if (url === "/api/food/restaurant/rest-1") {
        return Promise.resolve({
          data: {
            success: true,
            foods: [],
            categories: [],
            pagination: { currentPage: 1, limit: 12, totalFoods: 0, totalPages: 0 },
          },
        });
      }
      if (url === "/api/reviews/restaurant/rest-1") {
        return Promise.resolve({
          data: {
            success: true,
            summary: { averageRating: 0, reviewCount: 0, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } },
            reviews: [],
            pagination: { currentPage: 1, limit: 6, totalReviews: 0, totalPages: 0 },
          },
        });
      }
      if (url === "/api/owner/reviews") {
        return Promise.resolve({
          data: {
            success: true,
            summary: { averageRating: 0, reviewCount: 0, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } },
            reviews: [],
            pagination: { currentPage: 1, limit: 10, totalReviews: 0, totalPages: 0 },
          },
        });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    const { unmount } = renderWithUser(
      <Routes>
        <Route path="/restaurant/:id" element={<RestaurantDetails />} />
      </Routes>,
      { userData: CUSTOMER_USER, initialEntries: ["/restaurant/rest-1"] }
    );

    await waitFor(() => {
      expect(screen.getByText(/No customer reviews yet/i)).toBeTruthy();
    });
    expect(mockSocket.emit).toHaveBeenCalledWith("restaurant:reviews:join", "rest-1");

    act(() => {
      mockSocketRegistry.trigger("review:created", {
        restaurantId: "rest-1",
        summary: { averageRating: 5, reviewCount: 1, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 1 } },
        review: {
          _id: "rev-live-1",
          authorName: "Alice",
          rating: 5,
          comment: "Super quick live delivery!",
          ownerReply: null,
          createdAt: "2026-12-16T11:00:00.000Z",
        },
      });
    });

    expect(screen.getByText("Super quick live delivery!")).toBeTruthy();
    expect(screen.getByText("1 verified review")).toBeTruthy();

    act(() => {
      mockSocketRegistry.trigger("review:ownerReplied", {
        restaurantId: "rest-1",
        review: {
          _id: "rev-live-1",
          ownerReply: { comment: "Thanks Alice!", repliedAt: "2026-12-16T11:05:00.000Z" },
        },
      });
    });
    expect(screen.getByText("Thanks Alice!")).toBeTruthy();

    unmount();
    expect(mockSocket.emit).toHaveBeenCalledWith("restaurant:reviews:leave", "rest-1");
    cleanup();

    // OwnerReviews live updates
    renderWithUser(<OwnerReviews />, { userData: OWNER_USER });
    await waitFor(() => expect(screen.getByText(/No customer reviews yet/i)).toBeTruthy());

    act(() => {
      mockSocketRegistry.trigger("review:created", {
        restaurantId: "rest-1",
        summary: { averageRating: 4, reviewCount: 1, distribution: { 1: 0, 2: 0, 3: 0, 4: 1, 5: 0 } },
        review: {
          _id: "rev-live-2",
          authorName: "Bob",
          rating: 4,
          comment: "Fresh and hot!",
          ownerReply: null,
          createdAt: "2026-12-16T11:10:00.000Z",
        },
      });
    });
    expect(screen.getByText("Fresh and hot!")).toBeTruthy();

    act(() => {
      mockSocketRegistry.trigger("review:deleted", {
        restaurantId: "rest-1",
        reviewId: "rev-live-2",
        summary: { averageRating: 0, reviewCount: 0, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } },
      });
    });
    expect(screen.queryByText("Fresh and hot!")).toBeNull();
  });
});
