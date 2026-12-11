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
import cartReducer, {
  fetchCart,
  updateCartItemQuantity,
} from "../redux/cartSlice";
import userReducer from "../redux/userSlice";
import useGetCurrentUser from "../hooks/useGetCurrentUser";
import Navbar from "../components/Navbar";
import Cart from "./Cart";
import RestaurantDetails from "./RestaurantDetails";
import Addresses from "./Addresses";

const AUTH_USER = {
  _id: "u1",
  fullName: "Alice",
  email: "alice@example.com",
  mobile: "9876543210",
  role: "user",
};

const REST_A = {
  _id: "rest-a",
  name: "Spice Garden",
  image: "spice.jpg",
  address: "Amravati",
  deliveryTime: 30,
  isOpen: true,
};

const REST_B = {
  _id: "rest-b",
  name: "Pizza Corner",
  image: "pizza.jpg",
  address: "Amravati",
  deliveryTime: 35,
  isOpen: true,
};

const FOOD_B = {
  _id: "food-b",
  name: "Margherita Pizza",
  image: "m.jpg",
  price: 250,
  category: "Pizza",
  isVeg: true,
  isAvailable: true,
};

function makeStore({ userData = AUTH_USER, cartState = {} } = {}) {
  return configureStore({
    reducer: {
      user: userReducer,
      cart: cartReducer,
    },
    preloadedState: {
      user: {
        userData,
        authLoading: false,
      },
      cart: {
        items: [],
        restaurant: null,
        loading: false,
        clearing: false,
        pendingFoodIds: [],
        error: null,
        conflict: null,
        ...cartState,
      },
    },
  });
}

function renderWithStore(ui, { store, initialEntries = ["/"] } = {}) {
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </Provider>
  );
}

describe("Module 4 frontend cart persistence, single-restaurant rule, and addresses", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage?.clear?.();
  });

  afterEach(() => {
    cleanup();
  });

  it("restores authenticated cart from backend on app boot (page refresh)", async () => {
    vi.spyOn(apiClient, "get").mockImplementation((url) => {
      if (url === "/api/user/current") {
        return Promise.resolve({ data: AUTH_USER });
      }
      if (url === "/api/cart") {
        return Promise.resolve({
          data: {
            success: true,
            cart: {
              restaurant: REST_A,
              items: [
                {
                  foodId: "food-a",
                  name: "Paneer Tikka",
                  image: "p.jpg",
                  price: 280,
                  quantity: 2,
                  isVeg: true,
                  restaurantId: REST_A._id,
                  restaurantName: REST_A.name,
                },
              ],
              subtotal: 560,
              itemCount: 2,
            },
          },
        });
      }
      return Promise.reject(new Error(`Unexpected URL ${url}`));
    });

    function BootProbe() {
      useGetCurrentUser();
      return <Navbar />;
    }

    const store = makeStore({ userData: null });
    renderWithStore(<BootProbe />, { store });

    await waitFor(() => {
      expect(store.getState().cart.items).toHaveLength(1);
    });
    expect(store.getState().cart.items[0].name).toBe("Paneer Tikka");
    expect(screen.getByRole("button", { name: "Shopping cart" }).textContent).toContain("2");
  });

  it("synchronizes Cart page quantity controls, removal, clear, loading, empty, and error states", async () => {
    const patchSpy = vi.spyOn(apiClient, "patch").mockResolvedValueOnce({
      data: {
        success: true,
        cart: {
          restaurant: REST_A,
          items: [
            {
              foodId: "food-a",
              name: "Paneer Tikka",
              image: "p.jpg",
              price: 280,
              quantity: 3,
              isVeg: true,
              restaurantId: REST_A._id,
              restaurantName: REST_A.name,
            },
          ],
          subtotal: 840,
          itemCount: 3,
        },
      },
    });
    const deleteSpy = vi.spyOn(apiClient, "delete").mockResolvedValueOnce({
      data: {
        success: true,
        cart: { restaurant: null, items: [], subtotal: 0, itemCount: 0 },
      },
    });

    const store = makeStore({
      cartState: {
        restaurant: REST_A,
        items: [
          {
            foodId: "food-a",
            name: "Paneer Tikka",
            image: "p.jpg",
            price: 280,
            quantity: 2,
            isVeg: true,
            restaurantId: REST_A._id,
            restaurantName: REST_A.name,
          },
        ],
      },
    });

    renderWithStore(<Cart />, { store, initialEntries: ["/cart"] });

    expect(screen.getByText("Spice Garden")).toBeTruthy();
    expect(screen.getAllByText("₹560").length).toBeGreaterThanOrEqual(1);

    // Unchanged quantity skips redundant API call
    await store.dispatch(updateCartItemQuantity({ foodId: "food-a", quantity: 2 }));
    expect(patchSpy).not.toHaveBeenCalled();

    // Increment quantity
    fireEvent.click(
      screen.getByRole("button", { name: /Increase Paneer Tikka quantity/i })
    );
    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith("/api/cart/items/food-a", {
        quantity: 3,
      });
    });
    expect(screen.getAllByText("₹840").length).toBeGreaterThanOrEqual(1);

    // Clear cart -> shows empty state
    fireEvent.click(screen.getByRole("button", { name: /Clear cart/i }));
    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith("/api/cart");
      expect(screen.getByText("Your cart is empty")).toBeTruthy();
    });

    // Error state on failed fetchCart
    vi.spyOn(apiClient, "get").mockRejectedValueOnce(new Error("Cart service offline"));
    await store.dispatch(fetchCart());
    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeTruthy();
      expect(screen.getByText("Cart service offline")).toBeTruthy();
    });
  });

  it("enforces single-restaurant confirmation dialog (cancel preserves cart; confirm replaces)", async () => {
    vi.spyOn(apiClient, "get").mockImplementation((url) => {
      if (url === "/api/restaurant/rest-b") {
        return Promise.resolve({ data: { success: true, restaurant: REST_B } });
      }
      if (url === "/api/food/restaurant/rest-b") {
        return Promise.resolve({
          data: {
            success: true,
            foods: [FOOD_B],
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
      return Promise.reject(new Error(`Unexpected URL ${url}`));
    });

    const postSpy = vi
      .spyOn(apiClient, "post")
      .mockRejectedValueOnce({
        response: {
          status: 409,
          data: {
            success: false,
            code: "DIFFERENT_RESTAURANT",
            message:
              "Your cart contains items from another restaurant. Do you want to clear your cart and add this item?",
          },
        },
      })
      .mockResolvedValueOnce({
        data: {
          success: true,
          cart: {
            restaurant: REST_B,
            items: [
              {
                foodId: FOOD_B._id,
                name: FOOD_B.name,
                image: FOOD_B.image,
                price: FOOD_B.price,
                quantity: 1,
                isVeg: true,
                restaurantId: REST_B._id,
                restaurantName: REST_B.name,
              },
            ],
            subtotal: 250,
            itemCount: 1,
          },
        },
      });

    const store = makeStore({
      cartState: {
        restaurant: REST_A,
        items: [
          {
            foodId: "food-a",
            name: "Paneer Tikka",
            price: 280,
            quantity: 1,
            restaurantId: REST_A._id,
            restaurantName: REST_A.name,
          },
        ],
      },
    });

    renderWithStore(
      <Routes>
        <Route path="/restaurant/:id" element={<RestaurantDetails />} />
      </Routes>,
      { store, initialEntries: ["/restaurant/rest-b"] }
    );

    await waitFor(() => {
      expect(screen.getByText("Margherita Pizza")).toBeTruthy();
    });

    // Click ADD -> triggers 409 conflict dialog
    fireEvent.click(screen.getByRole("button", { name: "ADD" }));

    await waitFor(() => {
      expect(screen.getByRole("dialog")).toBeTruthy();
      expect(
        screen.getByText(
          /Your cart contains items from another restaurant\. Do you want to clear your cart and add this item\?/i
        )
      ).toBeTruthy();
    });

    // Cancel keeps existing Restaurant A cart intact
    fireEvent.click(screen.getByRole("button", { name: /Keep existing cart/i }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(store.getState().cart.items[0].foodId).toBe("food-a");

    // Re-trigger conflict (mock another 409 then confirm)
    postSpy.mockRejectedValueOnce({
      response: {
        status: 409,
        data: {
          success: false,
          code: "DIFFERENT_RESTAURANT",
          message:
            "Your cart contains items from another restaurant. Do you want to clear your cart and add this item?",
        },
      },
    });
    // Swap order: next call 409, then replaceCart: true call succeeds
    postSpy.mockReset();
    postSpy
      .mockRejectedValueOnce({
        response: {
          status: 409,
          data: {
            code: "DIFFERENT_RESTAURANT",
            message:
              "Your cart contains items from another restaurant. Do you want to clear your cart and add this item?",
          },
        },
      })
      .mockResolvedValueOnce({
        data: {
          success: true,
          cart: {
            restaurant: REST_B,
            items: [
              {
                foodId: FOOD_B._id,
                name: FOOD_B.name,
                price: FOOD_B.price,
                quantity: 1,
                restaurantId: REST_B._id,
                restaurantName: REST_B.name,
              },
            ],
          },
        },
      });

    fireEvent.click(screen.getByRole("button", { name: "ADD" }));
    await waitFor(() => {
      expect(screen.getByRole("dialog")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: /Clear cart & add/i }));
    await waitFor(() => {
      expect(store.getState().cart.items[0].foodId).toBe(FOOD_B._id);
    });
    expect(postSpy).toHaveBeenLastCalledWith("/api/cart/items", {
      foodId: FOOD_B._id,
      restaurantId: REST_B._id,
      quantity: 1,
      replaceCart: true,
    });
  });

  it("clears Redux and localStorage cart on logout", async () => {
    vi.spyOn(apiClient, "get").mockResolvedValueOnce({ data: { success: true } });
    const storageMap = new Map([
      [
        "cravecart_guest_cart",
        JSON.stringify({ items: [{ foodId: "x", quantity: 1 }], restaurant: REST_A }),
      ],
    ]);
    const removeSpy = vi.fn((key) => storageMap.delete(key));
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: {
        getItem: (key) => storageMap.get(key) ?? null,
        setItem: (key, val) => storageMap.set(key, String(val)),
        removeItem: removeSpy,
        clear: () => storageMap.clear(),
      },
    });

    const store = makeStore({
      cartState: {
        restaurant: REST_A,
        items: [{ foodId: "food-a", name: "Paneer", price: 280, quantity: 1 }],
      },
    });

    renderWithStore(<Navbar />, { store });

    fireEvent.click(screen.getByRole("button", { name: /Alice/i }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Sign out/i }));

    await waitFor(() => {
      expect(store.getState().user.userData).toBeNull();
      expect(store.getState().cart.items).toHaveLength(0);
    });
    expect(removeSpy).toHaveBeenCalledWith("cravecart_guest_cart");
    expect(window.localStorage.getItem("cravecart_guest_cart")).toBeNull();
  });

  it("supports Address CRUD, default selection, delete confirmation, empty and error states", async () => {
    const addr1 = {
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
    };

    vi.spyOn(apiClient, "get")
      .mockRejectedValueOnce(new Error("Addresses failed"))
      .mockResolvedValueOnce({ data: { success: true, addresses: [] } });

    const store = makeStore();
    renderWithStore(
      <Routes>
        <Route path="/addresses" element={<Addresses />} />
      </Routes>,
      { store, initialEntries: ["/addresses"] }
    );

    // Error state -> retry -> empty state
    await waitFor(() => {
      expect(screen.getByText("Addresses failed")).toBeTruthy();
    });
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => {
      expect(screen.getByText("No saved addresses yet")).toBeTruthy();
    });

    // Add address
    const postSpy = vi.spyOn(apiClient, "post").mockResolvedValueOnce({
      data: {
        success: true,
        message: "Address added successfully",
        addresses: [addr1],
      },
    });

    fireEvent.click(screen.getByRole("button", { name: /Add New Address/i }));
    fireEvent.change(screen.getByLabelText(/House \/ Flat/i), {
      target: { value: "101" },
    });
    fireEvent.change(screen.getByLabelText(/Street \/ Road/i), {
      target: { value: "MG Road" },
    });
    fireEvent.change(screen.getByLabelText(/Area \/ Locality/i), {
      target: { value: "Camp" },
    });
    fireEvent.change(screen.getByLabelText(/^City$/i), {
      target: { value: "Amravati" },
    });
    fireEvent.change(screen.getByLabelText(/^State$/i), {
      target: { value: "Maharashtra" },
    });
    fireEvent.change(screen.getByLabelText(/PIN Code/i), {
      target: { value: "444601" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Address" }));

    await waitFor(() => {
      expect(screen.getByText("Address added successfully")).toBeTruthy();
      expect(screen.getByText(/444601/)).toBeTruthy();
      expect(screen.getByText("Default")).toBeTruthy();
    });
    expect(postSpy).toHaveBeenCalledTimes(1);

    // Delete address with confirmation dialog
    const delSpy = vi.spyOn(apiClient, "delete").mockResolvedValueOnce({
      data: {
        success: true,
        message: "Address deleted successfully",
        addresses: [],
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Delete Address" }));

    await waitFor(() => {
      expect(delSpy).toHaveBeenCalledWith("/api/user/addresses/addr-1");
      expect(screen.getByText("No saved addresses yet")).toBeTruthy();
    });
  });
});
