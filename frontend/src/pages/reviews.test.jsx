// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { AxiosError } from "axios";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import apiClient from "../api/client";
import Navbar from "../components/Navbar";
import OwnerRoute from "../components/OwnerRoute";
import cartReducer from "../redux/cartSlice";
import userReducer from "../redux/userSlice";
import MyReviews from "./MyReviews";
import OrderDetails from "./OrderDetails";
import RestaurantDetails from "./RestaurantDetails";
import OwnerReviews from "./owner/OwnerReviews";

const CUSTOMER_USER = {
  _id: "user-1",
  fullName: "Alice Customer",
  email: "alice@example.com",
  mobile: "9876543210",
  role: "user",
};

const OWNER_USER = {
  _id: "owner-1",
  fullName: "Chef Rajesh",
  email: "owner@example.com",
  mobile: "9876500001",
  role: "owner",
};

const SAMPLE_RESTAURANT = {
  _id: "rest-1",
  name: "Spice Garden",
  description: "Authentic homestyle curries",
  image: "https://example.com/spice.jpg",
  cuisine: ["North Indian", "Biryani"],
  rating: 4.5,
  reviewCount: 2,
  deliveryTime: 30,
  address: "MG Road, Amravati",
  isOpen: true,
};

const SAMPLE_SUMMARY = {
  averageRating: 4.5,
  reviewCount: 2,
  distribution: { 1: 0, 2: 0, 3: 0, 4: 1, 5: 1 },
};

const SAMPLE_REVIEWS = [
  {
    _id: "rev-1",
    order: { _id: "ord-1", orderNumber: "CC-2026-0101" },
    restaurant: {
      _id: "rest-1",
      name: "Spice Garden",
      image: "https://example.com/spice.jpg",
    },
    authorName: "Alice Customer",
    rating: 5,
    comment: "Hot and delicious biryani!",
    ownerReply: {
      comment: "Thank you so much for your kind words!",
      repliedAt: "2026-12-10T12:00:00.000Z",
    },
    editedAt: null,
    createdAt: "2026-12-10T10:00:00.000Z",
    updatedAt: "2026-12-10T12:00:00.000Z",
  },
  {
    _id: "rev-2",
    order: { _id: "ord-2", orderNumber: "CC-2026-0102" },
    restaurant: {
      _id: "rest-1",
      name: "Spice Garden",
      image: "https://example.com/spice.jpg",
    },
    authorName: "Rohan Verma",
    rating: 4,
    comment: "Great portions, slightly spicy.",
    ownerReply: null,
    editedAt: null,
    createdAt: "2026-12-09T14:00:00.000Z",
    updatedAt: "2026-12-09T14:00:00.000Z",
  },
];

const DELIVERED_ORDER = {
  _id: "ord-1",
  orderNumber: "CC-2026-0101",
  createdAt: "2026-12-10T08:00:00.000Z",
  orderStatus: "delivered",
  restaurantSnapshot: {
    name: "Spice Garden",
    image: "spice.jpg",
    address: "Amravati",
    deliveryTime: 30,
  },
  items: [
    {
      food: "food-1",
      name: "Veg Biryani",
      image: "b.jpg",
      quantity: 1,
      unitPrice: 250,
      lineTotal: 250,
    },
  ],
  deliveryAddress: {
    fullName: "Alice Customer",
    label: "Home",
    mobile: "9876543210",
    houseNumber: "101",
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
  payment: {
    method: "cod",
    status: "paid",
  },
  deliveryTiming: {
    deliveredAt: "2026-12-10T09:00:00.000Z",
  },
};

function makeAxiosError(status, message = "Request failed") {
  return new AxiosError(message, "ERR_BAD_REQUEST", undefined, undefined, {
    status,
    data: { success: false, message },
  });
}

function renderWithStore(ui, { userData = CUSTOMER_USER, initialEntries = ["/"] } = {}) {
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

  return {
    store,
    ...render(
      <Provider store={store}>
        <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
      </Provider>
    ),
  };
}

describe("Module 8 Phase 3 Frontend Review Workflows", () => {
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

  describe("RestaurantDetails Reviews Section", () => {
    it("displays rating summary, reviews, owner reply, filters, sorting, and error retry", async () => {
      let reviewCallCount = 0;
      getSpy.mockImplementation((url, config) => {
        if (url === "/api/restaurant/rest-1") {
          return Promise.resolve({
            data: { success: true, restaurant: SAMPLE_RESTAURANT },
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
          reviewCallCount += 1;
          if (reviewCallCount === 1) {
            return Promise.reject(makeAxiosError(500, "Failed to load reviews"));
          }
          const filtered =
            config?.params?.rating === "5" ? [SAMPLE_REVIEWS[0]] : SAMPLE_REVIEWS;
          return Promise.resolve({
            data: {
              success: true,
              summary: SAMPLE_SUMMARY,
              reviews: filtered,
              pagination: {
                currentPage: config?.params?.page || 1,
                limit: 6,
                totalReviews: filtered.length,
                totalPages: config?.params?.rating === "5" ? 1 : 2,
                hasNextPage: config?.params?.rating !== "5",
                hasPrevPage: false,
              },
            },
          });
        }
        return Promise.reject(makeAxiosError(404));
      });

      renderWithStore(
        <Routes>
          <Route path="/restaurant/:id" element={<RestaurantDetails />} />
        </Routes>,
        { initialEntries: ["/restaurant/rest-1"] }
      );

      // First load encounters error in reviews section, retry recovers cleanly
      await waitFor(
        () => {
          expect(screen.getByText(/Reviews couldn't load/i)).toBeTruthy();
        },
        { timeout: 3000 }
      );

      fireEvent.click(screen.getByRole("button", { name: /Retry reviews/i }));

      await waitFor(() => {
        expect(screen.getByText("Hot and delicious biryani!")).toBeTruthy();
        expect(screen.getByText("Thank you so much for your kind words!")).toBeTruthy();
        expect(screen.getByText("2 verified reviews")).toBeTruthy();
      });

      // Filter by 5 stars
      fireEvent.click(screen.getByRole("button", { name: "5 ★" }));
      await waitFor(() => {
        expect(getSpy).toHaveBeenLastCalledWith(
          "/api/reviews/restaurant/rest-1",
          expect.objectContaining({
            params: expect.objectContaining({ rating: "5", page: 1 }),
          })
        );
      });

      // Change sort order
      fireEvent.change(screen.getByLabelText("Sort reviews"), {
        target: { value: "highest" },
      });
      await waitFor(() => {
        expect(getSpy).toHaveBeenLastCalledWith(
          "/api/reviews/restaurant/rest-1",
          expect.objectContaining({
            params: expect.objectContaining({ sort: "highest", page: 1 }),
          })
        );
      });
    });

    it("renders empty state when a restaurant has no reviews yet", async () => {
      getSpy.mockImplementation((url) => {
        if (url === "/api/restaurant/rest-1") {
          return Promise.resolve({
            data: {
              success: true,
              restaurant: { ...SAMPLE_RESTAURANT, rating: 0, reviewCount: 0 },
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
              summary: {
                averageRating: 0,
                reviewCount: 0,
                distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
              },
              reviews: [],
              pagination: { currentPage: 1, limit: 6, totalReviews: 0, totalPages: 0 },
            },
          });
        }
        return Promise.reject(makeAxiosError(404));
      });

      renderWithStore(
        <Routes>
          <Route path="/restaurant/:id" element={<RestaurantDetails />} />
        </Routes>,
        { initialEntries: ["/restaurant/rest-1"] }
      );

      await waitFor(() => {
        expect(screen.getByText(/No customer reviews yet/i)).toBeTruthy();
      });
    });
  });

  describe("OrderDetails Review Creation, Edit & Deletion", () => {
    it("validates rating, creates a review, edits it while preserving owner reply, and deletes via confirmation", async () => {
      getSpy.mockImplementation((url) => {
        if (url === "/api/orders/ord-1") {
          return Promise.resolve({ data: { success: true, order: DELIVERED_ORDER } });
        }
        if (url === "/api/reviews/order/ord-1") {
          return Promise.resolve({
            data: { success: true, eligible: true, review: null },
          });
        }
        return Promise.reject(makeAxiosError(404));
      });

      postSpy.mockResolvedValueOnce({
        data: {
          success: true,
          message: "Review submitted successfully",
          review: SAMPLE_REVIEWS[0],
        },
      });

      patchSpy.mockResolvedValueOnce({
        data: {
          success: true,
          message: "Review updated successfully",
          review: {
            ...SAMPLE_REVIEWS[0],
            rating: 4,
            comment: "Updated feedback after second bite.",
            editedAt: "2026-12-11T10:00:00.000Z",
          },
        },
      });

      deleteSpy.mockResolvedValueOnce({
        data: {
          success: true,
          message: "Review deleted successfully",
        },
      });

      renderWithStore(
        <Routes>
          <Route path="/orders/:orderId" element={<OrderDetails />} />
        </Routes>,
        { initialEntries: ["/orders/ord-1"] }
      );

      await waitFor(() => {
        expect(screen.getByRole("button", { name: "Submit Review" })).toBeTruthy();
      });

      // Submit without selecting star rating -> client validation message
      fireEvent.click(screen.getByRole("button", { name: "Submit Review" }));
      expect(
        screen.getByText(/Please choose a star rating from 1 to 5/i)
      ).toBeTruthy();
      expect(postSpy).not.toHaveBeenCalled();

      // Choose 5 stars and write feedback
      fireEvent.click(screen.getByRole("button", { name: "Rate 5 stars" }));
      fireEvent.change(screen.getByLabelText(/Write Feedback/i), {
        target: { value: "Hot and delicious biryani!" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Submit Review" }));

      await waitFor(() => {
        expect(postSpy).toHaveBeenCalledWith("/api/reviews", {
          orderId: "ord-1",
          rating: 5,
          comment: "Hot and delicious biryani!",
        });
        expect(screen.getByText("Review submitted successfully")).toBeTruthy();
        expect(screen.getByText("Hot and delicious biryani!")).toBeTruthy();
      });

      // Edit review and ensure owner reply stays intact
      fireEvent.click(screen.getByRole("button", { name: /Edit Review/i }));
      fireEvent.click(screen.getByRole("button", { name: "Rate 4 stars" }));
      fireEvent.change(screen.getByLabelText(/Write Feedback/i), {
        target: { value: "Updated feedback after second bite." },
      });
      fireEvent.click(screen.getByRole("button", { name: /Save Review Changes/i }));

      await waitFor(() => {
        expect(patchSpy).toHaveBeenCalledWith("/api/reviews/rev-1", {
          rating: 4,
          comment: "Updated feedback after second bite.",
        });
        expect(screen.getByText("Updated feedback after second bite.")).toBeTruthy();
        expect(screen.getByText("Thank you so much for your kind words!")).toBeTruthy();
      });

      // Delete review via confirmation modal -> reverts to eligible review form
      fireEvent.click(screen.getByRole("button", { name: /Delete Review/i }));
      const confirmDialog = screen.getByRole("dialog");
      fireEvent.click(
        within(confirmDialog).getByRole("button", { name: "Delete Review" })
      );

      await waitFor(() => {
        expect(deleteSpy).toHaveBeenCalledWith("/api/reviews/rev-1");
        expect(screen.getByRole("button", { name: "Submit Review" })).toBeTruthy();
      });
    });
  });

  describe("MyReviews Page & Navbar Integration", () => {
    it("redirects unauthenticated users and guards non-customer roles", () => {
      renderWithStore(
        <Routes>
          <Route path="/reviews" element={<MyReviews />} />
          <Route path="/signin" element={<div>Sign In Redirect</div>} />
        </Routes>,
        { userData: null, initialEntries: ["/reviews"] }
      );
      expect(screen.getByText("Sign In Redirect")).toBeTruthy();

      cleanup();
      renderWithStore(
        <Routes>
          <Route path="/reviews" element={<MyReviews />} />
        </Routes>,
        { userData: OWNER_USER, initialEntries: ["/reviews"] }
      );
      expect(screen.getByText("Customer Account Required")).toBeTruthy();
      expect(getSpy).not.toHaveBeenCalled();
    });

    it("loads customer reviews, supports inline editing, deletion, and Navbar link visibility", async () => {
      let currentReviews = [...SAMPLE_REVIEWS];
      getSpy.mockImplementation((url) => {
        if (url === "/api/reviews/my") {
          return Promise.resolve({
            data: {
              success: true,
              reviews: currentReviews,
              pagination: {
                currentPage: 1,
                limit: 10,
                totalReviews: currentReviews.length,
                totalPages: 1,
              },
            },
          });
        }
        return Promise.reject(makeAxiosError(404));
      });

      patchSpy.mockResolvedValueOnce({
        data: {
          success: true,
          message: "Review updated successfully",
          review: {
            ...SAMPLE_REVIEWS[0],
            comment: "Edited from My Reviews!",
            editedAt: "2026-12-11T10:00:00.000Z",
          },
        },
      });

      deleteSpy.mockImplementationOnce(() => {
        currentReviews = currentReviews.filter((r) => r._id !== "rev-1");
        return Promise.resolve({
          data: { success: true, message: "Review deleted successfully" },
        });
      });

      renderWithStore(
        <Routes>
          <Route path="/reviews" element={<MyReviews />} />
        </Routes>,
        { userData: CUSTOMER_USER, initialEntries: ["/reviews"] }
      );

      // Navbar shows My Reviews menu item for customer accounts
      fireEvent.click(screen.getByRole("button", { name: /Alice Customer/i }));
      expect(screen.getByRole("menuitem", { name: /My Reviews/i })).toBeTruthy();

      await waitFor(() => {
        expect(screen.getByText("Hot and delicious biryani!")).toBeTruthy();
      });

      const editButtons = screen.getAllByRole("button", { name: /^Edit$/i });
      fireEvent.click(editButtons[0]);
      fireEvent.change(screen.getByLabelText(/Write Feedback/i), {
        target: { value: "Edited from My Reviews!" },
      });
      fireEvent.click(screen.getByRole("button", { name: /Save Changes/i }));

      await waitFor(() => {
        expect(screen.getByText("Edited from My Reviews!")).toBeTruthy();
      });

      const deleteButtons = screen.getAllByRole("button", { name: /^Delete$/i });
      fireEvent.click(deleteButtons[0]);
      fireEvent.click(screen.getByRole("button", { name: "Delete Review" }));

      await waitFor(() => {
        expect(deleteSpy).toHaveBeenCalledWith("/api/reviews/rev-1");
        expect(screen.getByText("Review deleted successfully")).toBeTruthy();
      });
    });

    it("hides customer-only My Reviews item in Navbar for owner accounts", () => {
      renderWithStore(<Navbar />, { userData: OWNER_USER });
      fireEvent.click(screen.getByRole("button", { name: /Chef Rajesh/i }));
      expect(screen.queryByRole("menuitem", { name: /My Reviews/i })).toBeNull();
    });
  });

  describe("OwnerReviews Portal", () => {
    it("enforces OwnerRoute and allows filtering and replying to customer reviews", async () => {
      getSpy.mockImplementation((url, config) => {
        if (url === "/api/owner/reviews") {
          const list =
            config?.params?.replied === "false"
              ? [SAMPLE_REVIEWS[1]]
              : SAMPLE_REVIEWS;
          return Promise.resolve({
            data: {
              success: true,
              summary: SAMPLE_SUMMARY,
              reviews: list,
              pagination: {
                currentPage: 1,
                limit: 10,
                totalReviews: list.length,
                totalPages: 1,
              },
            },
          });
        }
        return Promise.reject(makeAxiosError(404));
      });

      patchSpy.mockResolvedValueOnce({
        data: {
          success: true,
          message: "Review reply saved successfully",
          review: {
            ...SAMPLE_REVIEWS[1],
            ownerReply: {
              comment: "Glad you loved the portions! We can adjust spice levels.",
              repliedAt: "2026-12-11T11:00:00.000Z",
            },
          },
        },
      });

      renderWithStore(
        <Routes>
          <Route path="/owner" element={<OwnerRoute />}>
            <Route path="reviews" element={<OwnerReviews />} />
          </Route>
        </Routes>,
        { userData: OWNER_USER, initialEntries: ["/owner/reviews"] }
      );

      await waitFor(() => {
        expect(screen.getByText("Great portions, slightly spicy.")).toBeTruthy();
      });

      // Filter by Needs Reply
      fireEvent.click(screen.getByRole("button", { name: "Needs Reply" }));
      await waitFor(() => {
        expect(getSpy).toHaveBeenLastCalledWith(
          "/api/owner/reviews",
          expect.objectContaining({
            params: expect.objectContaining({ replied: "false", page: 1 }),
          })
        );
      });

      // Open reply editor and test min-length validation
      fireEvent.click(screen.getByRole("button", { name: /Reply to Review/i }));
      fireEvent.change(screen.getByLabelText(/Your Restaurant Reply/i), {
        target: { value: "a" },
      });
      fireEvent.click(screen.getByRole("button", { name: /Save Reply/i }));
      expect(
        screen.getByText(/Reply must be between 2 and 600 characters/i)
      ).toBeTruthy();
      expect(patchSpy).not.toHaveBeenCalled();

      // Submit valid reply
      fireEvent.change(screen.getByLabelText(/Your Restaurant Reply/i), {
        target: {
          value: "Glad you loved the portions! We can adjust spice levels.",
        },
      });
      fireEvent.click(screen.getByRole("button", { name: /Save Reply/i }));

      await waitFor(() => {
        expect(patchSpy).toHaveBeenCalledWith(
          "/api/owner/reviews/rev-2/reply",
          {
            comment: "Glad you loved the portions! We can adjust spice levels.",
          }
        );
        expect(
          screen.getByText(
            "Glad you loved the portions! We can adjust spice levels."
          )
        ).toBeTruthy();
      });
    });

    it("renders restaurant setup prompt when owner receives 404", async () => {
      getSpy.mockRejectedValueOnce(makeAxiosError(404, "Restaurant not found"));

      renderWithStore(
        <Routes>
          <Route path="/owner" element={<OwnerRoute />}>
            <Route path="reviews" element={<OwnerReviews />} />
          </Route>
        </Routes>,
        { userData: OWNER_USER, initialEntries: ["/owner/reviews"] }
      );

      await waitFor(() => {
        expect(screen.getByText(/No restaurant assigned yet/i)).toBeTruthy();
      });
      expect(
        screen.getByRole("link", { name: /Set up restaurant/i })
      ).toBeTruthy();
    });
  });
});
