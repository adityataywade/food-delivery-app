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
import App from "../App";
import DeliveryRoute from "../components/DeliveryRoute";
import Navbar from "../components/Navbar";
import cartReducer from "../redux/cartSlice";
import userReducer from "../redux/userSlice";
import OrderDetails from "./OrderDetails";
import SignIn from "./SignIn";
import ActiveDeliveries from "./delivery/ActiveDeliveries";
import AvailableDeliveries from "./delivery/AvailableDeliveries";
import DeliveryDashboard from "./delivery/DeliveryDashboard";
import DeliveryEarnings from "./delivery/DeliveryEarnings";
import DeliveryHistory from "./delivery/DeliveryHistory";
import DeliveryOrderDetails from "./delivery/DeliveryOrderDetails";
import DeliveryProfile from "./delivery/DeliveryProfile";

vi.mock("firebase/auth", () => ({
  GoogleAuthProvider: vi.fn(function GoogleAuthProvider() {}),
  signInWithPopup: vi.fn(),
  getAuth: vi.fn(() => ({})),
}));

vi.mock("../../firebase", () => ({
  auth: {},
  app: {},
}));

const PARTNER_USER = {
  _id: "partner-1",
  fullName: "Rohan Rider",
  email: "rohan@cravecart.com",
  mobile: "9876500001",
  role: "deliveryPerson",
  deliveryProfile: {
    isAvailable: true,
    vehicleType: "bike",
    vehicleNumber: "MH27 AB 1001",
  },
};

const CUSTOMER_USER = {
  _id: "cust-1",
  fullName: "Alice",
  email: "alice@example.com",
  mobile: "9876543210",
  role: "user",
};

const OWNER_USER = {
  _id: "owner-1",
  fullName: "Raj Kitchen",
  email: "owner@example.com",
  mobile: "9876500002",
  role: "owner",
};

const AVAILABLE_ORDER = {
  _id: "ord-ready-1",
  orderNumber: "ORD-20261212-101",
  orderStatus: "ready",
  createdAt: "2026-12-12T10:00:00.000Z",
  restaurantSnapshot: {
    name: "Spice Garden",
    address: "MG Road, Amravati",
    deliveryTime: 30,
  },
  itemsCount: 2,
  deliveryArea: {
    label: "Home",
    area: "Camp",
    city: "Amravati",
    state: "Maharashtra",
    pincode: "444601",
  },
  bill: { grandTotal: 530 },
  payment: { method: "cod", status: "pending" },
  estimatedPayout: 30,
};

const ASSIGNED_COD_ORDER = {
  _id: "ord-ready-1",
  orderNumber: "ORD-20261212-101",
  orderStatus: "ready",
  createdAt: "2026-12-12T10:00:00.000Z",
  restaurantSnapshot: {
    name: "Spice Garden",
    address: "MG Road, Amravati",
  },
  items: [
    {
      food: "f1",
      name: "Paneer Tikka",
      quantity: 2,
      unitPrice: 250,
      lineTotal: 500,
    },
  ],
  deliveryAddress: {
    label: "Home",
    fullName: "Alice Customer",
    mobile: "9988776655",
    houseNumber: "Flat 402",
    street: "College Road",
    landmark: "Near Park",
    area: "Camp",
    city: "Amravati",
    state: "Maharashtra",
    pincode: "444601",
  },
  bill: {
    itemTotal: 500,
    deliveryFee: 0,
    platformFee: 5,
    tax: 25,
    discount: 0,
    grandTotal: 530,
  },
  payment: { method: "cod", status: "pending" },
  deliveryPartnerSnapshot: {
    fullName: "Rohan Rider",
    mobile: "9876500001",
    vehicleType: "bike",
  },
  deliveryTiming: {
    assignedAt: "2026-12-12T10:15:00.000Z",
  },
  deliveryFeeEarned: 30,
};

const SAMPLE_EARNINGS = {
  payoutPerDelivery: 30,
  totalDeliveries: 2,
  todayDeliveries: 1,
  totalEarnings: 60,
  todayEarnings: 30,
  recentDeliveries: [
    {
      _id: "ord-done-1",
      orderNumber: "ORD-20261212-090",
      restaurantName: "Spice Garden",
      deliveredAt: "2026-12-12T09:40:00.000Z",
      deliveryFeeEarned: 30,
      paymentMethod: "cod",
      grandTotal: 350,
    },
  ],
};

function makeAxiosError(status, message, code = "") {
  return new AxiosError(message, "ERR_BAD_REQUEST", undefined, undefined, {
    status,
    data: { success: false, message, code },
  });
}

function createTestStore({ userData = PARTNER_USER, authLoading = false } = {}) {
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

function renderWithRouter(ui, { store, initialEntries = ["/delivery"] } = {}) {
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

describe("Module 7 Frontend Delivery Partner Portal", () => {
  let getSpy;
  let postSpy;
  let patchSpy;

  beforeEach(() => {
    getSpy = vi.spyOn(apiClient, "get");
    postSpy = vi.spyOn(apiClient, "post");
    patchSpy = vi.spyOn(apiClient, "patch");
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  describe("1. DeliveryRoute authorization guard", () => {
    it("shows loading state while authLoading is true", () => {
      const store = createTestStore({ userData: null, authLoading: true });
      renderWithRouter(
        <Routes>
          <Route path="/delivery" element={<DeliveryRoute />}>
            <Route index element={<div>Protected Delivery View</div>} />
          </Route>
        </Routes>,
        { store }
      );
      expect(
        screen.getByText(/Checking delivery partner permissions/i)
      ).toBeTruthy();
    });

    it("redirects unauthenticated visitors to /signin", () => {
      const store = createTestStore({ userData: null, authLoading: false });
      renderWithRouter(
        <Routes>
          <Route path="/signin" element={<div>Sign In Screen</div>} />
          <Route path="/delivery" element={<DeliveryRoute />}>
            <Route index element={<div>Protected Delivery View</div>} />
          </Route>
        </Routes>,
        { store }
      );
      expect(screen.getByText("Sign In Screen")).toBeTruthy();
      expect(screen.queryByText("Protected Delivery View")).toBeNull();
    });

    it("denies customer and owner roles with 403 UI and allows deliveryPerson role", () => {
      for (const wrongUser of [CUSTOMER_USER, OWNER_USER]) {
        const store = createTestStore({
          userData: wrongUser,
          authLoading: false,
        });
        renderWithRouter(
          <Routes>
            <Route path="/delivery" element={<DeliveryRoute />}>
              <Route index element={<div>Protected Delivery View</div>} />
            </Route>
          </Routes>,
          { store }
        );
        expect(
          screen.getByText(/Delivery Partner Access Required/i)
        ).toBeTruthy();
        expect(screen.queryByText("Protected Delivery View")).toBeNull();
        cleanup();
      }

      const partnerStore = createTestStore({
        userData: PARTNER_USER,
        authLoading: false,
      });
      renderWithRouter(
        <Routes>
          <Route path="/delivery" element={<DeliveryRoute />}>
            <Route index element={<div>Protected Delivery View</div>} />
          </Route>
        </Routes>,
        { store: partnerStore }
      );
      expect(screen.getByText("Protected Delivery View")).toBeTruthy();
    });
  });

  describe("2. DeliveryDashboard", () => {
    it("renders loading skeleton, dashboard metrics, active delivery, and availability toggle", async () => {
      getSpy.mockImplementation((url) => {
        if (url === "/api/delivery/dashboard") {
          return Promise.resolve({
            data: {
              success: true,
              dashboard: {
                isAvailable: false,
                payoutPerDelivery: 30,
                hasActiveDelivery: true,
                activeOrder: ASSIGNED_COD_ORDER,
                availableOrdersCount: 4,
                totalDeliveries: 2,
                todayDeliveries: 1,
                totalEarnings: 60,
                todayEarnings: 30,
              },
            },
          });
        }
        if (url === "/api/delivery/earnings") {
          return Promise.resolve({
            data: { success: true, earnings: SAMPLE_EARNINGS },
          });
        }
        return Promise.reject(makeAxiosError(404, "Not found"));
      });
      patchSpy.mockResolvedValueOnce({
        data: {
          success: true,
          user: {
            ...PARTNER_USER,
            deliveryProfile: { ...PARTNER_USER.deliveryProfile, isAvailable: true },
          },
        },
      });

      renderWithRouter(<DeliveryDashboard />);

      expect(screen.getByLabelText("Loading dashboard")).toBeTruthy();

      await waitFor(() => {
        expect(screen.getByText("Spice Garden")).toBeTruthy();
      });
      expect(screen.getByText("ORD-20261212-101")).toBeTruthy();
      expect(screen.getByText("OFFLINE")).toBeTruthy();
      expect(screen.getAllByText("₹30.00").length).toBeGreaterThanOrEqual(1);

      fireEvent.click(screen.getByRole("switch"));
      await waitFor(() => {
        expect(patchSpy).toHaveBeenCalledWith("/api/delivery/profile", {
          isAvailable: true,
        });
      });
      expect(screen.getByText(/^ONLINE$/)).toBeTruthy();
    });

    it("handles dashboard API error with retry", async () => {
      getSpy.mockRejectedValueOnce(makeAxiosError(500, "Server offline"));

      renderWithRouter(<DeliveryDashboard />);

      await waitFor(() => {
        expect(screen.getByText(/Dashboard could not load/i)).toBeTruthy();
      });
      expect(screen.getByText("Server offline")).toBeTruthy();
    });
  });

  describe("3. AvailableDeliveries queue & accept conflicts", () => {
    it("renders available orders without exposing customer phone or house number and accepts an order", async () => {
      getSpy.mockResolvedValue({
        data: {
          success: true,
          isAvailable: true,
          count: 1,
          orders: [AVAILABLE_ORDER],
          pagination: { currentPage: 1, totalPages: 1, totalOrders: 1 },
        },
      });
      postSpy.mockResolvedValueOnce({
        data: {
          success: true,
          message: "Order ORD-20261212-101 assigned to you",
          order: ASSIGNED_COD_ORDER,
        },
      });

      renderWithRouter(
        <Routes>
          <Route path="/delivery/available" element={<AvailableDeliveries />} />
          <Route
            path="/delivery/active"
            element={<div>Active Delivery Screen</div>}
          />
        </Routes>,
        { initialEntries: ["/delivery/available"] }
      );

      await waitFor(() => {
        expect(screen.getByText("Spice Garden")).toBeTruthy();
      });

      // Strict privacy verification: customer phone & house number must not appear before assignment
      expect(screen.queryByText(/9988776655/)).toBeNull();
      expect(screen.queryByText(/Flat 402/i)).toBeNull();
      expect(screen.getByText(/Camp, Amravati, 444601/)).toBeTruthy();

      fireEvent.click(screen.getByRole("button", { name: /Accept Order/i }));

      await waitFor(() => {
        expect(postSpy).toHaveBeenCalledWith(
          "/api/delivery/orders/ord-ready-1/accept"
        );
      });
      await waitFor(() => {
        expect(screen.getByText("Active Delivery Screen")).toBeTruthy();
      });
    });

    it("handles 409 ORDER_ALREADY_ASSIGNED and offline partner banner cleanly", async () => {
      getSpy.mockResolvedValue({
        data: {
          success: true,
          isAvailable: false,
          count: 1,
          orders: [AVAILABLE_ORDER],
          pagination: { currentPage: 1, totalPages: 1, totalOrders: 1 },
        },
      });

      renderWithRouter(<AvailableDeliveries />, {
        initialEntries: ["/delivery/available"],
      });

      await waitFor(() => {
        expect(screen.getByText(/You are currently/i)).toBeTruthy();
      });
      const acceptBtn = screen.getByRole("button", { name: /Accept Order/i });
      expect(acceptBtn.disabled).toBe(true);
      cleanup();

      getSpy.mockResolvedValue({
        data: {
          success: true,
          isAvailable: true,
          count: 1,
          orders: [AVAILABLE_ORDER],
          pagination: { currentPage: 1, totalPages: 1, totalOrders: 1 },
        },
      });
      postSpy.mockRejectedValueOnce(
        makeAxiosError(
          409,
          "Order has already been claimed",
          "ORDER_ALREADY_ASSIGNED"
        )
      );

      renderWithRouter(<AvailableDeliveries />, {
        initialEntries: ["/delivery/available"],
      });

      await waitFor(() => {
        expect(screen.getByText("Spice Garden")).toBeTruthy();
      });

      fireEvent.click(screen.getByRole("button", { name: /Accept Order/i }));
      await waitFor(() => {
        expect(
          screen.getByText(/Another delivery partner just claimed this order/i)
        ).toBeTruthy();
      });
    });
  });

  describe("4. ActiveDeliveries & DeliveryOrderDetails workflows", () => {
    it("completes pickup and COD cash confirmation delivery workflow", async () => {
      getSpy.mockResolvedValue({
        data: {
          success: true,
          count: 1,
          orders: [ASSIGNED_COD_ORDER],
        },
      });
      patchSpy
        .mockResolvedValueOnce({
          data: {
            success: true,
            message: "Order marked as picked up",
            order: {
              ...ASSIGNED_COD_ORDER,
              orderStatus: "picked_up",
              deliveryTiming: {
                ...ASSIGNED_COD_ORDER.deliveryTiming,
                pickedUpAt: "2026-12-12T10:25:00.000Z",
              },
            },
          },
        })
        .mockResolvedValueOnce({
          data: {
            success: true,
            message: "Order marked as delivered",
            order: {
              ...ASSIGNED_COD_ORDER,
              orderStatus: "delivered",
              payment: { method: "cod", status: "paid" },
              deliveryTiming: {
                ...ASSIGNED_COD_ORDER.deliveryTiming,
                pickedUpAt: "2026-12-12T10:25:00.000Z",
                deliveredAt: "2026-12-12T10:40:00.000Z",
              },
            },
          },
        });

      renderWithRouter(<ActiveDeliveries />, {
        initialEntries: ["/delivery/active"],
      });

      await waitFor(() => {
        expect(screen.getByText("Alice Customer")).toBeTruthy();
      });
      expect(screen.getByText("9988776655")).toBeTruthy();

      fireEvent.click(
        screen.getByRole("button", { name: /Mark as Picked Up/i })
      );

      await waitFor(() => {
        expect(patchSpy).toHaveBeenCalledWith(
          "/api/delivery/orders/ord-ready-1/pickup"
        );
      });

      await waitFor(() => {
        expect(
          screen.getByRole("button", { name: /Mark as Delivered/i })
        ).toBeTruthy();
      });

      fireEvent.click(
        screen.getByRole("button", { name: /Mark as Delivered/i })
      );

      expect(screen.getByRole("dialog")).toBeTruthy();
      const confirmBtn = screen.getByRole("button", {
        name: /Confirm Cash Collected/i,
      });
      expect(confirmBtn.disabled).toBe(true);

      fireEvent.click(screen.getByRole("checkbox"));
      expect(confirmBtn.disabled).toBe(false);
      fireEvent.click(confirmBtn);

      await waitFor(() => {
        expect(patchSpy).toHaveBeenCalledWith(
          "/api/delivery/orders/ord-ready-1/deliver",
          { codCollected: true }
        );
      });

      await waitFor(() => {
        expect(screen.getByText("Delivery Completed")).toBeTruthy();
      });
      expect(screen.getByText("₹30.00")).toBeTruthy();
    });

    it("handles Razorpay paid completion without COD dialog and blocks unpaid Razorpay orders", async () => {
      const unpaidRzpOrder = {
        ...ASSIGNED_COD_ORDER,
        orderStatus: "picked_up",
        payment: { method: "razorpay", status: "pending" },
      };

      getSpy.mockResolvedValueOnce({
        data: { success: true, count: 1, orders: [unpaidRzpOrder] },
      });

      renderWithRouter(<ActiveDeliveries />, {
        initialEntries: ["/delivery/active"],
      });

      await waitFor(() => {
        expect(
          screen.getByText(/Razorpay payment is not marked as paid yet/i)
        ).toBeTruthy();
      });
      expect(
        screen.getByRole("button", { name: /Mark as Delivered/i }).disabled
      ).toBe(true);
      cleanup();

      const paidRzpOrder = {
        ...ASSIGNED_COD_ORDER,
        orderStatus: "picked_up",
        payment: { method: "razorpay", status: "paid" },
      };
      getSpy.mockResolvedValueOnce({
        data: { success: true, count: 1, orders: [paidRzpOrder] },
      });
      patchSpy.mockResolvedValueOnce({
        data: {
          success: true,
          order: { ...paidRzpOrder, orderStatus: "delivered" },
        },
      });

      renderWithRouter(<ActiveDeliveries />, {
        initialEntries: ["/delivery/active"],
      });

      await waitFor(() => {
        expect(
          screen.getByRole("button", { name: /Mark as Delivered/i })
        ).toBeTruthy();
      });

      fireEvent.click(
        screen.getByRole("button", { name: /Mark as Delivered/i })
      );

      await waitFor(() => {
        expect(patchSpy).toHaveBeenCalledWith(
          "/api/delivery/orders/ord-ready-1/deliver",
          {}
        );
      });
      expect(screen.getByText("Delivery Completed")).toBeTruthy();
    });

    it("renders DeliveryOrderDetails and handles 404 assigned check", async () => {
      getSpy
        .mockResolvedValueOnce({
          data: { success: true, order: ASSIGNED_COD_ORDER },
        })
        .mockRejectedValueOnce(makeAxiosError(404, "Assigned order not found"));

      renderWithRouter(
        <Routes>
          <Route
            path="/delivery/order/:orderId"
            element={<DeliveryOrderDetails />}
          />
        </Routes>,
        { initialEntries: ["/delivery/order/ord-ready-1"] }
      );

      await waitFor(() => {
        expect(screen.getByText("Order ORD-20261212-101")).toBeTruthy();
      });
      expect(screen.getByText("Alice Customer")).toBeTruthy();
      cleanup();

      renderWithRouter(
        <Routes>
          <Route
            path="/delivery/order/:orderId"
            element={<DeliveryOrderDetails />}
          />
        </Routes>,
        { initialEntries: ["/delivery/order/other-order"] }
      );

      await waitFor(() => {
        expect(screen.getByText(/Assigned order not found/i)).toBeTruthy();
      });
    });
  });

  describe("5. DeliveryHistory & DeliveryEarnings", () => {
    it("renders history pagination and empty/error states", async () => {
      getSpy
        .mockRejectedValueOnce(makeAxiosError(500, "History failure"))
        .mockResolvedValueOnce({
          data: {
            success: true,
            count: 0,
            orders: [],
            pagination: { currentPage: 1, totalPages: 0, totalOrders: 0 },
          },
        })
        .mockResolvedValueOnce({
          data: {
            success: true,
            count: 1,
            orders: [{ ...ASSIGNED_COD_ORDER, orderStatus: "delivered" }],
            pagination: { currentPage: 1, totalPages: 2, totalOrders: 15 },
          },
        });

      renderWithRouter(<DeliveryHistory />, {
        initialEntries: ["/delivery/history"],
      });

      await waitFor(() => {
        expect(screen.getByText(/Could not load delivery history/i)).toBeTruthy();
      });

      fireEvent.click(screen.getByRole("button", { name: /Try again/i }));
      await waitFor(() => {
        expect(screen.getByText(/No completed deliveries yet/i)).toBeTruthy();
      });
      cleanup();

      renderWithRouter(<DeliveryHistory />, {
        initialEntries: ["/delivery/history"],
      });

      await waitFor(() => {
        expect(screen.getAllByText("ORD-20261212-101").length).toBeGreaterThanOrEqual(1);
      });
      expect(
        screen.getByRole("navigation", { name: /Delivery history pagination/i })
      ).toBeTruthy();
    });

    it("renders earnings summary and payout ledger cleanly", async () => {
      getSpy.mockResolvedValueOnce({
        data: { success: true, earnings: SAMPLE_EARNINGS },
      });

      renderWithRouter(<DeliveryEarnings />, {
        initialEntries: ["/delivery/earnings"],
      });

      await waitFor(() => {
        expect(screen.getByText("₹60.00")).toBeTruthy();
      });
      expect(screen.getByText("ORD-20261212-090")).toBeTruthy();
      expect(screen.getAllByText("₹30.00").length).toBeGreaterThanOrEqual(1);
    });
  });

  describe("6. DeliveryProfile", () => {
    it("loads profile, validates inputs client-side, and saves changes", async () => {
      getSpy.mockResolvedValueOnce({
        data: { success: true, user: PARTNER_USER },
      });
      patchSpy.mockResolvedValueOnce({
        data: {
          success: true,
          message: "Delivery profile updated successfully",
          user: {
            ...PARTNER_USER,
            fullName: "Rohan Kumar",
            deliveryProfile: {
              ...PARTNER_USER.deliveryProfile,
              vehicleType: "scooter",
              vehicleNumber: "MH27 XY 8888",
            },
          },
        },
      });

      renderWithRouter(<DeliveryProfile />, {
        initialEntries: ["/delivery/profile"],
      });

      await waitFor(() => {
        expect(screen.getByDisplayValue("Rohan Rider")).toBeTruthy();
      });

      fireEvent.change(screen.getByLabelText(/Mobile Number/i), {
        target: { value: "123" },
      });
      fireEvent.click(screen.getByRole("button", { name: /Save Changes/i }));
      expect(
        screen.getByText(/Mobile number must be exactly 10 digits/i)
      ).toBeTruthy();

      fireEvent.change(screen.getByLabelText(/Full Name/i), {
        target: { value: "Rohan Kumar" },
      });
      fireEvent.change(screen.getByLabelText(/Mobile Number/i), {
        target: { value: "9876500009" },
      });
      fireEvent.change(screen.getByLabelText(/Vehicle Type/i), {
        target: { value: "scooter" },
      });
      fireEvent.change(screen.getByLabelText(/Vehicle Registration Number/i), {
        target: { value: "MH27 XY 8888" },
      });
      fireEvent.click(screen.getByRole("button", { name: /Save Changes/i }));

      await waitFor(() => {
        expect(patchSpy).toHaveBeenCalledWith("/api/delivery/profile", {
          fullName: "Rohan Kumar",
          mobile: "9876500009",
          vehicleType: "scooter",
          vehicleNumber: "MH27 XY 8888",
        });
      });
      expect(
        screen.getByText(/Delivery profile updated successfully/i)
      ).toBeTruthy();
    });
  });

  describe("7 & 8. Customer Tracking, SignIn redirect & Navbar regressions", () => {
    it("displays assigned delivery partner & timestamps on customer OrderDetails and handles null partner safely", async () => {
      const customerStore = createTestStore({ userData: CUSTOMER_USER });
      getSpy
        .mockResolvedValueOnce({
          data: {
            success: true,
            order: {
              ...ASSIGNED_COD_ORDER,
              orderStatus: "picked_up",
              deliveryTiming: {
                assignedAt: "2026-12-12T10:15:00.000Z",
                pickedUpAt: "2026-12-12T10:25:00.000Z",
              },
            },
          },
        })
        .mockResolvedValueOnce({
          data: {
            success: true,
            order: {
              ...ASSIGNED_COD_ORDER,
              orderStatus: "preparing",
              deliveryPartnerSnapshot: null,
              deliveryTiming: null,
            },
          },
        });

      renderWithRouter(
        <Routes>
          <Route path="/orders/:orderId" element={<OrderDetails />} />
        </Routes>,
        { store: customerStore, initialEntries: ["/orders/ord-ready-1"] }
      );

      await waitFor(() => {
        expect(screen.getByText(/Rohan Rider/)).toBeTruthy();
      });
      expect(screen.getByText("9876500001")).toBeTruthy();
      expect(screen.getByText(/Picked up at/i)).toBeTruthy();
      cleanup();

      renderWithRouter(
        <Routes>
          <Route path="/orders/:orderId" element={<OrderDetails />} />
        </Routes>,
        { store: customerStore, initialEntries: ["/orders/ord-ready-1"] }
      );

      await waitFor(() => {
        expect(screen.getByText(/Finding delivery partner/i)).toBeTruthy();
      });
    });

    it("redirects deliveryPerson to /delivery on SignIn and preserves customer/owner Navbar behavior", async () => {
      postSpy.mockResolvedValueOnce({
        data: PARTNER_USER,
      });

      const anonStore = createTestStore({ userData: null });
      renderWithRouter(
        <Routes>
          <Route path="/signin" element={<SignIn />} />
          <Route path="/delivery" element={<div>Delivery Portal Home</div>} />
        </Routes>,
        { store: anonStore, initialEntries: ["/signin"] }
      );

      fireEvent.change(screen.getByLabelText("E-mail"), {
        target: { value: "rohan@cravecart.com" },
      });
      fireEvent.change(screen.getByLabelText("Password"), {
        target: { value: "Password123" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

      await waitFor(() => {
        expect(screen.getByText("Delivery Portal Home")).toBeTruthy();
      });
      cleanup();

      // Delivery partner sees Delivery Portal, not Owner Portal
      renderWithRouter(<Navbar />, {
        store: createTestStore({ userData: PARTNER_USER }),
      });
      expect(screen.getByText("Delivery Portal")).toBeTruthy();
      expect(screen.queryByText("Owner Portal")).toBeNull();
      cleanup();

      // Customer sees neither Owner Portal nor Delivery Portal
      renderWithRouter(<Navbar />, {
        store: createTestStore({ userData: CUSTOMER_USER }),
      });
      expect(screen.queryByText("Delivery Portal")).toBeNull();
      expect(screen.queryByText("Owner Portal")).toBeNull();
    });

    it("resolves lazy-loaded /delivery routes through App Suspense and session restoration", async () => {
      getSpy.mockImplementation((url) => {
        if (url === "/api/user/current") {
          return Promise.resolve({ data: PARTNER_USER });
        }
        if (url === "/api/cart") {
          return Promise.resolve({ data: { success: true, cart: { items: [] } } });
        }
        if (url === "/api/delivery/dashboard") {
          return Promise.resolve({
            data: {
              success: true,
              dashboard: {
                isAvailable: true,
                payoutPerDelivery: 30,
                hasActiveDelivery: false,
                activeOrder: null,
                availableOrdersCount: 2,
                totalDeliveries: 1,
                todayDeliveries: 1,
                totalEarnings: 30,
                todayEarnings: 30,
              },
            },
          });
        }
        if (url === "/api/delivery/earnings") {
          return Promise.resolve({
            data: { success: true, earnings: SAMPLE_EARNINGS },
          });
        }
        return Promise.reject(makeAxiosError(404, "Not found"));
      });

      const store = createTestStore({ userData: null, authLoading: true });
      renderWithRouter(<App />, { store, initialEntries: ["/delivery"] });

      await waitFor(() => {
        expect(screen.getByText(/Current Active Delivery/i)).toBeTruthy();
      });
      expect(screen.getByText(/Browse Available Orders \(2\)/i)).toBeTruthy();
    });
  });
});
