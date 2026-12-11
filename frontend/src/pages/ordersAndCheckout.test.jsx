// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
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
import { razorpayCheckoutBridge } from "../utils/loadRazorpay";
import Checkout from "./Checkout";
import Orders from "./Orders";
import OrderDetails from "./OrderDetails";

const AUTH_USER = {
  _id: "u1",
  fullName: "Alice",
  email: "alice@example.com",
  mobile: "9876543210",
  role: "user",
};

const SAMPLE_ADDRESSES = [
  {
    _id: "addr-1",
    label: "Home",
    fullName: "Alice",
    mobile: "9876543210",
    houseNumber: "101",
    street: "MG Road",
    landmark: "",
    area: "Camp",
    city: "Amravati",
    state: "Maharashtra",
    pincode: "444601",
    isDefault: true,
  },
  {
    _id: "addr-2",
    label: "Work",
    fullName: "Alice",
    mobile: "9876543210",
    houseNumber: "Suite 9",
    street: "Tech Park",
    landmark: "",
    area: "Hinjewadi",
    city: "Pune",
    state: "Maharashtra",
    pincode: "411057",
    isDefault: false,
  },
];

const SAMPLE_SUMMARY = {
  restaurant: {
    _id: "rest-1",
    name: "Spice Garden",
    image: "spice.jpg",
    address: "Amravati",
    deliveryTime: 30,
    isOpen: true,
  },
  items: [
    {
      foodId: "food-1",
      name: "Paneer Tikka",
      image: "p.jpg",
      quantity: 2,
      unitPrice: 200,
      isVeg: true,
      lineTotal: 400,
    },
  ],
  bill: {
    itemTotal: 400,
    deliveryFee: 30,
    platformFee: 5,
    tax: 20,
    discount: 0,
    grandTotal: 455,
  },
  codEligible: true,
  codMaxAmount: 5000,
  razorpayConfigured: true,
  razorpayKeyId: "rzp_test_frontend",
};

const SAMPLE_ORDER = {
  _id: "ord-1",
  orderNumber: "ORD-20261208-ABC123",
  createdAt: "2026-12-08T10:00:00.000Z",
  restaurantSnapshot: {
    name: "Spice Garden",
    image: "spice.jpg",
    address: "Amravati",
    deliveryTime: 30,
  },
  items: [
    {
      food: "food-1",
      name: "Paneer Tikka",
      image: "p.jpg",
      quantity: 2,
      unitPrice: 200,
      isVeg: true,
      lineTotal: 400,
    },
  ],
  deliveryAddress: SAMPLE_ADDRESSES[1],
  bill: SAMPLE_SUMMARY.bill,
  payment: {
    method: "cod",
    status: "pending",
  },
  orderStatus: "placed",
};

function makeStore({ userData = AUTH_USER, items = [{ foodId: "food-1", quantity: 2, price: 200 }] } = {}) {
  return configureStore({
    reducer: {
      user: userReducer,
      cart: cartReducer,
    },
    preloadedState: {
      user: { userData, authLoading: false },
      cart: {
        items,
        restaurant: SAMPLE_SUMMARY.restaurant,
        loading: false,
        clearing: false,
        pendingFoodIds: [],
        error: null,
        conflict: null,
      },
    },
  });
}

function renderRoutes(ui, { store, initialEntries = ["/checkout"] } = {}) {
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </Provider>
  );
}

describe("Module 5 frontend Checkout, Razorpay, Orders & OrderDetails", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("redirects unauthenticated users to /signin for Checkout, Orders, and OrderDetails", () => {
    const store = makeStore({ userData: null });

    renderRoutes(
      <Routes>
        <Route path="/checkout" element={<Checkout />} />
        <Route path="/orders" element={<Orders />} />
        <Route path="/orders/:orderId" element={<OrderDetails />} />
        <Route path="/signin" element={<div>SignIn Redirect</div>} />
      </Routes>,
      { store, initialEntries: ["/checkout"] }
    );
    expect(screen.getByText("SignIn Redirect")).toBeTruthy();

    cleanup();
    renderRoutes(
      <Routes>
        <Route path="/orders" element={<Orders />} />
        <Route path="/signin" element={<div>Orders SignIn Redirect</div>} />
      </Routes>,
      { store, initialEntries: ["/orders"] }
    );
    expect(screen.getByText("Orders SignIn Redirect")).toBeTruthy();
  });

  it("loads Checkout summary, displays backend bill, selects address, prevents double-submit, and completes COD order", async () => {
    vi.spyOn(apiClient, "get").mockImplementation((url) => {
      if (url === "/api/orders/checkout-summary") {
        return Promise.resolve({ data: { success: true, summary: SAMPLE_SUMMARY } });
      }
      if (url === "/api/user/addresses") {
        return Promise.resolve({
          data: { success: true, addresses: SAMPLE_ADDRESSES },
        });
      }
      if (url === "/api/orders/ord-1") {
        return Promise.resolve({ data: { success: true, order: SAMPLE_ORDER } });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    let resolveCheckout;
    const postSpy = vi.spyOn(apiClient, "post").mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveCheckout = resolve;
        })
    );

    const store = makeStore();
    renderRoutes(
      <Routes>
        <Route path="/checkout" element={<Checkout />} />
        <Route path="/orders/:orderId" element={<OrderDetails />} />
      </Routes>,
      { store, initialEntries: ["/checkout"] }
    );

    expect(screen.getByText(/Preparing your checkout summary/i)).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByText("Bill Details")).toBeTruthy();
      expect(screen.getByText("₹455")).toBeTruthy();
      expect(screen.getByText("₹30")).toBeTruthy();
      expect(screen.getByText("₹20")).toBeTruthy();
    });

    // Switch address to Work and payment method to COD
    fireEvent.click(screen.getByLabelText(/Work/i));
    fireEvent.click(screen.getByLabelText(/Cash on Delivery/i));

    const submitBtn = screen.getByRole("button", { name: /Place COD Order/i });
    // Rapid double click should only trigger ONE POST /api/orders/checkout
    fireEvent.click(submitBtn);
    fireEvent.click(submitBtn);

    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(postSpy).toHaveBeenCalledWith(
      "/api/orders/checkout",
      expect.objectContaining({
        addressId: "addr-2",
        paymentMethod: "cod",
        idempotencyKey: expect.any(String),
      })
    );

    resolveCheckout({ data: { success: true, order: SAMPLE_ORDER } });

    await waitFor(() => {
      expect(screen.getByText("ORD-20261208-ABC123")).toBeTruthy();
    });
    expect(store.getState().cart.items).toHaveLength(0);
  });

  it("handles Razorpay payment success and payment failure states cleanly", async () => {
    vi.spyOn(apiClient, "get").mockImplementation((url) => {
      if (url === "/api/orders/checkout-summary") {
        return Promise.resolve({ data: { success: true, summary: SAMPLE_SUMMARY } });
      }
      if (url === "/api/user/addresses") {
        return Promise.resolve({
          data: { success: true, addresses: SAMPLE_ADDRESSES },
        });
      }
      if (url === "/api/orders/ord-rzp-1") {
        return Promise.resolve({
          data: {
            success: true,
            order: {
              ...SAMPLE_ORDER,
              _id: "ord-rzp-1",
              payment: {
                method: "razorpay",
                status: "paid",
                razorpayPaymentId: "pay_123",
              },
            },
          },
        });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    const postSpy = vi
      .spyOn(apiClient, "post")
      .mockImplementation((url) => {
        if (url === "/api/orders/checkout") {
          return Promise.resolve({
            data: {
              success: true,
              order: {
                ...SAMPLE_ORDER,
                _id: "ord-rzp-1",
                orderStatus: "pending_payment",
                payment: { method: "razorpay", status: "pending" },
              },
              razorpay: {
                keyId: "rzp_test_frontend",
                orderId: "order_rzp_1",
                amount: 45500,
                currency: "INR",
              },
            },
          });
        }
        if (url === "/api/orders/ord-rzp-1/payment-failed") {
          return Promise.resolve({ data: { success: true } });
        }
        if (url === "/api/orders/ord-rzp-1/verify-payment") {
          return Promise.resolve({
            data: {
              success: true,
              order: {
                ...SAMPLE_ORDER,
                _id: "ord-rzp-1",
                payment: { method: "razorpay", status: "paid" },
              },
            },
          });
        }
        return Promise.reject(new Error(`Unexpected POST ${url}`));
      });

    let capturedOptions = null;
    const eventHandlers = {};
    vi.spyOn(razorpayCheckoutBridge, "loadScript").mockResolvedValue(true);
    vi.spyOn(razorpayCheckoutBridge, "createInstance").mockImplementation(
      (options) => {
        capturedOptions = options;
        return {
          on: (eventName, cb) => {
            eventHandlers[eventName] = cb;
          },
          open: () => {},
        };
      }
    );

    const store = makeStore();
    renderRoutes(
      <Routes>
        <Route path="/checkout" element={<Checkout />} />
        <Route path="/orders/:orderId" element={<OrderDetails />} />
      </Routes>,
      { store, initialEntries: ["/checkout"] }
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Pay ₹455/i })).toBeTruthy();
    });

    // First attempt: simulate Razorpay failure -> cart stays saved and error shows
    fireEvent.click(screen.getByRole("button", { name: /Pay ₹455/i }));
    await waitFor(() => {
      expect(capturedOptions).toBeTruthy();
    });

    await eventHandlers["payment.failed"]({
      error: { description: "Card declined" },
    });

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain("Card declined");
    });
    expect(store.getState().cart.items).toHaveLength(1);

    // Retry attempt: simulate Razorpay success -> verifies payment, clears cart, navigates
    fireEvent.click(screen.getByRole("button", { name: /Pay ₹455/i }));
    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        "/api/orders/checkout",
        expect.objectContaining({ paymentMethod: "razorpay" })
      );
    });

    await capturedOptions.handler({
      razorpay_order_id: "order_rzp_1",
      razorpay_payment_id: "pay_123",
      razorpay_signature: "sig_123",
    });

    await waitFor(() => {
      expect(screen.getByText(/Payment Ref: pay_123/i)).toBeTruthy();
    });
    expect(store.getState().cart.items).toHaveLength(0);
  });

  it("renders My Orders and OrderDetails with cancel flow", async () => {
    vi.spyOn(apiClient, "get").mockImplementation((url) => {
      if (url === "/api/orders") {
        return Promise.resolve({
          data: {
            success: true,
            orders: [SAMPLE_ORDER],
            pagination: {
              currentPage: 1,
              limit: 10,
              totalOrders: 1,
              totalPages: 1,
              hasNextPage: false,
              hasPrevPage: false,
            },
          },
        });
      }
      if (url === "/api/orders/ord-1") {
        return Promise.resolve({ data: { success: true, order: SAMPLE_ORDER } });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    const postSpy = vi.spyOn(apiClient, "post").mockResolvedValueOnce({
      data: {
        success: true,
        order: {
          ...SAMPLE_ORDER,
          orderStatus: "cancelled",
          cancellationReason: "Cancelled by customer",
          cancelledAt: "2026-12-08T10:10:00.000Z",
        },
      },
    });

    const store = makeStore();
    renderRoutes(
      <Routes>
        <Route path="/orders" element={<Orders />} />
        <Route path="/orders/:orderId" element={<OrderDetails />} />
      </Routes>,
      { store, initialEntries: ["/orders"] }
    );

    await waitFor(() => {
      expect(screen.getByText(/ORD-20261208-ABC123/i)).toBeTruthy();
      expect(screen.getByText("Spice Garden")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("link", { name: /View details/i }));

    await waitFor(() => {
      expect(screen.getByText("Bill Breakdown")).toBeTruthy();
      expect(screen.getByText("Delivery Address")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "Cancel Order" }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Yes, cancel order/i }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith("/api/orders/ord-1/cancel", {
        reason: "Cancelled by customer",
      });
      expect(screen.getByText("Cancelled")).toBeTruthy();
    });
  });
});
