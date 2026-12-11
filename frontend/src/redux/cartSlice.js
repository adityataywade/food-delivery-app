import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import {
  addCartItemRequest,
  clearCartRequest,
  fetchUserCart,
  removeCartItemRequest,
  updateCartItemRequest,
} from "../api/cartApi";

const GUEST_CART_KEY = "cravecart_guest_cart";
const DIFFERENT_RESTAURANT_MSG =
  "Your cart contains items from another restaurant. Do you want to clear your cart and add this item?";

function canUseStorage() {
  return typeof window !== "undefined" && Boolean(window.localStorage);
}

function loadGuestCart() {
  if (!canUseStorage()) {
    return { items: [], restaurant: null };
  }
  try {
    const raw = window.localStorage.getItem(GUEST_CART_KEY);
    if (!raw) return { items: [], restaurant: null };
    const parsed = JSON.parse(raw);
    const items = Array.isArray(parsed?.items) ? parsed.items : [];
    const restaurant = parsed?.restaurant || null;
    return { items, restaurant };
  } catch {
    return { items: [], restaurant: null };
  }
}

function saveGuestCart(items, restaurant) {
  if (!canUseStorage()) return;
  try {
    if (!items || items.length === 0) {
      window.localStorage.removeItem(GUEST_CART_KEY);
    } else {
      window.localStorage.setItem(
        GUEST_CART_KEY,
        JSON.stringify({ items, restaurant })
      );
    }
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

function clearGuestCartStorage() {
  if (!canUseStorage()) return;
  try {
    window.localStorage.removeItem(GUEST_CART_KEY);
  } catch {
    // Ignore storage errors
  }
}

function formatCartItem(food, restaurant, quantity = 1) {
  return {
    foodId: food._id,
    name: food.name,
    image: food.image,
    price: Number(food.price),
    quantity,
    isVeg: food.isVeg,
    isAvailable: food.isAvailable,
    category: food.category || "",
    restaurantId: restaurant._id,
    restaurantName: restaurant.name,
  };
}

function formatRestaurantSummary(restaurant) {
  if (!restaurant?._id) return null;
  return {
    _id: restaurant._id,
    name: restaurant.name,
    image: restaurant.image || "",
    address: restaurant.address || "",
    deliveryTime: restaurant.deliveryTime,
    isOpen: restaurant.isOpen !== false,
  };
}

export const fetchCart = createAsyncThunk(
  "cart/fetchCart",
  async (_, { rejectWithValue }) => {
    try {
      return await fetchUserCart();
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || error.message || "Unable to load cart"
      );
    }
  }
);

export const addItemToCart = createAsyncThunk(
  "cart/addItemToCart",
  async (
    { food, restaurant, quantity = 1, replaceCart = false },
    { getState, rejectWithValue }
  ) => {
    if (!food?._id || !restaurant?._id || !food.isAvailable || restaurant.isOpen === false) {
      return rejectWithValue("Item cannot be added to cart");
    }

    const state = getState();
    const isAuthenticated = Boolean(state.user?.userData);

    if (!isAuthenticated) {
      const existingItems = state.cart.items || [];
      const currentRestaurantId =
        state.cart.restaurant?._id || existingItems[0]?.restaurantId || null;

      if (
        existingItems.length > 0 &&
        currentRestaurantId &&
        currentRestaurantId !== restaurant._id &&
        !replaceCart
      ) {
        return rejectWithValue({
          code: "DIFFERENT_RESTAURANT",
          message: DIFFERENT_RESTAURANT_MSG,
          food,
          restaurant,
          quantity,
        });
      }

      const baseItems = replaceCart ? [] : existingItems.map((i) => ({ ...i }));
      const idx = baseItems.findIndex((i) => i.foodId === food._id);
      if (idx >= 0) {
        baseItems[idx].quantity = Math.min(99, baseItems[idx].quantity + quantity);
      } else {
        baseItems.push(formatCartItem(food, restaurant, quantity));
      }
      const nextRestaurant = formatRestaurantSummary(restaurant);
      saveGuestCart(baseItems, nextRestaurant);
      return {
        items: baseItems,
        restaurant: nextRestaurant,
      };
    }

    try {
      const cart = await addCartItemRequest({
        foodId: food._id,
        restaurantId: restaurant._id,
        quantity,
        replaceCart,
      });
      return cart;
    } catch (error) {
      if (
        error.response?.status === 409 &&
        error.response?.data?.code === "DIFFERENT_RESTAURANT"
      ) {
        return rejectWithValue({
          code: "DIFFERENT_RESTAURANT",
          message: error.response.data.message || DIFFERENT_RESTAURANT_MSG,
          food,
          restaurant,
          quantity,
        });
      }
      return rejectWithValue(
        error.response?.data?.message ||
          error.message ||
          "Unable to add item to cart"
      );
    }
  },
  {
    condition: ({ food }, { getState }) => {
      if (!food?._id) return false;
      const pending = getState().cart?.pendingFoodIds || [];
      return !pending.includes(food._id);
    },
  }
);

export const updateCartItemQuantity = createAsyncThunk(
  "cart/updateCartItemQuantity",
  async ({ foodId, quantity }, { getState, rejectWithValue }) => {
    const state = getState();
    const isAuthenticated = Boolean(state.user?.userData);

    if (!isAuthenticated) {
      const nextItems = (state.cart.items || [])
        .map((item) =>
          item.foodId === foodId ? { ...item, quantity } : item
        )
        .filter((item) => item.quantity > 0);
      const nextRestaurant = nextItems.length > 0 ? state.cart.restaurant : null;
      saveGuestCart(nextItems, nextRestaurant);
      return { items: nextItems, restaurant: nextRestaurant };
    }

    try {
      const cart =
        quantity <= 0
          ? await removeCartItemRequest(foodId)
          : await updateCartItemRequest(foodId, quantity);
      return cart;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message ||
          error.message ||
          "Unable to update item quantity"
      );
    }
  },
  {
    condition: ({ foodId, quantity }, { getState }) => {
      const cart = getState().cart;
      const pending = cart?.pendingFoodIds || [];
      if (!foodId || pending.includes(foodId)) {
        return false;
      }
      const existing = (cart?.items || []).find((item) => item.foodId === foodId);
      if (existing && existing.quantity === quantity) {
        return false;
      }
      return true;
    },
  }
);

export const removeCartItemById = createAsyncThunk(
  "cart/removeCartItemById",
  async (foodId, { getState, rejectWithValue }) => {
    const state = getState();
    const isAuthenticated = Boolean(state.user?.userData);

    if (!isAuthenticated) {
      const nextItems = (state.cart.items || []).filter(
        (item) => item.foodId !== foodId
      );
      const nextRestaurant = nextItems.length > 0 ? state.cart.restaurant : null;
      saveGuestCart(nextItems, nextRestaurant);
      return { items: nextItems, restaurant: nextRestaurant };
    }

    try {
      return await removeCartItemRequest(foodId);
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message ||
          error.message ||
          "Unable to remove item from cart"
      );
    }
  },
  {
    condition: (foodId, { getState }) => {
      if (!foodId) return false;
      const pending = getState().cart?.pendingFoodIds || [];
      return !pending.includes(foodId);
    },
  }
);

export const clearCartAll = createAsyncThunk(
  "cart/clearCartAll",
  async (_, { getState, rejectWithValue }) => {
    const isAuthenticated = Boolean(getState().user?.userData);
    if (!isAuthenticated) {
      clearGuestCartStorage();
      return { items: [], restaurant: null };
    }

    try {
      return await clearCartRequest();
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || error.message || "Unable to clear cart"
      );
    }
  }
);

const guestInitial = loadGuestCart();

const initialState = {
  items: guestInitial.items,
  restaurant: guestInitial.restaurant,
  loading: false,
  clearing: false,
  pendingFoodIds: [],
  error: null,
  conflict: null,
};

const cartSlice = createSlice({
  name: "cart",
  initialState,

  reducers: {
    addToCart: (state, action) => {
      const { food, restaurant } = action.payload;

      if (!food?._id || !restaurant?._id || !food.isAvailable) {
        return;
      }

      const existingItem = state.items.find((item) => item.foodId === food._id);

      if (existingItem) {
        existingItem.quantity += 1;
      } else {
        state.items.push(formatCartItem(food, restaurant, 1));
      }
      if (!state.restaurant) {
        state.restaurant = formatRestaurantSummary(restaurant);
      }
      saveGuestCart(state.items, state.restaurant);
    },

    increaseQuantity: (state, action) => {
      const item = state.items.find((entry) => entry.foodId === action.payload);

      if (item) {
        item.quantity += 1;
        saveGuestCart(state.items, state.restaurant);
      }
    },

    decreaseQuantity: (state, action) => {
      const item = state.items.find((entry) => entry.foodId === action.payload);

      if (item) {
        if (item.quantity > 1) {
          item.quantity -= 1;
        } else {
          state.items = state.items.filter(
            (entry) => entry.foodId !== action.payload
          );
          if (state.items.length === 0) {
            state.restaurant = null;
          }
        }
        saveGuestCart(state.items, state.restaurant);
      }
    },

    removeFromCart: (state, action) => {
      state.items = state.items.filter((item) => item.foodId !== action.payload);
      if (state.items.length === 0) {
        state.restaurant = null;
      }
      saveGuestCart(state.items, state.restaurant);
    },

    clearCart: (state) => {
      state.items = [];
      state.restaurant = null;
      state.conflict = null;
      clearGuestCartStorage();
    },

    clearCartConflict: (state) => {
      state.conflict = null;
    },

    clearCartError: (state) => {
      state.error = null;
    },

    resetCartOnLogout: (state) => {
      state.items = [];
      state.restaurant = null;
      state.loading = false;
      state.clearing = false;
      state.pendingFoodIds = [];
      state.error = null;
      state.conflict = null;
      clearGuestCartStorage();
    },
  },

  extraReducers: (builder) => {
    const addPending = (state, foodId) => {
      if (!Array.isArray(state.pendingFoodIds)) state.pendingFoodIds = [];
      if (foodId && !state.pendingFoodIds.includes(foodId)) {
        state.pendingFoodIds.push(foodId);
      }
    };
    const removePending = (state, foodId) => {
      state.pendingFoodIds = (state.pendingFoodIds || []).filter(
        (id) => id !== foodId
      );
    };

    builder
      .addCase(fetchCart.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchCart.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload?.items || [];
        state.restaurant = action.payload?.restaurant || null;
        state.conflict = null;
      })
      .addCase(fetchCart.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || "Unable to load cart";
      })

      .addCase(addItemToCart.pending, (state, action) => {
        state.error = null;
        addPending(state, action.meta.arg?.food?._id);
      })
      .addCase(addItemToCart.fulfilled, (state, action) => {
        removePending(state, action.meta.arg?.food?._id);
        state.items = action.payload?.items || [];
        state.restaurant = action.payload?.restaurant || null;
        state.conflict = null;
      })
      .addCase(addItemToCart.rejected, (state, action) => {
        removePending(state, action.meta.arg?.food?._id);
        if (action.payload?.code === "DIFFERENT_RESTAURANT") {
          state.conflict = action.payload;
        } else {
          state.error =
            typeof action.payload === "string"
              ? action.payload
              : "Unable to add item to cart";
        }
      })

      .addCase(updateCartItemQuantity.pending, (state, action) => {
        state.error = null;
        addPending(state, action.meta.arg?.foodId);
      })
      .addCase(updateCartItemQuantity.fulfilled, (state, action) => {
        removePending(state, action.meta.arg?.foodId);
        state.items = action.payload?.items || [];
        state.restaurant = action.payload?.restaurant || null;
      })
      .addCase(updateCartItemQuantity.rejected, (state, action) => {
        removePending(state, action.meta.arg?.foodId);
        state.error =
          typeof action.payload === "string"
            ? action.payload
            : "Unable to update cart item";
      })

      .addCase(removeCartItemById.pending, (state, action) => {
        state.error = null;
        addPending(state, action.meta.arg);
      })
      .addCase(removeCartItemById.fulfilled, (state, action) => {
        removePending(state, action.meta.arg);
        state.items = action.payload?.items || [];
        state.restaurant = action.payload?.restaurant || null;
      })
      .addCase(removeCartItemById.rejected, (state, action) => {
        removePending(state, action.meta.arg);
        state.error =
          typeof action.payload === "string"
            ? action.payload
            : "Unable to remove item from cart";
      })

      .addCase(clearCartAll.pending, (state) => {
        state.clearing = true;
        state.error = null;
      })
      .addCase(clearCartAll.fulfilled, (state) => {
        state.clearing = false;
        state.items = [];
        state.restaurant = null;
        state.conflict = null;
      })
      .addCase(clearCartAll.rejected, (state, action) => {
        state.clearing = false;
        state.error =
          typeof action.payload === "string"
            ? action.payload
            : "Unable to clear cart";
      });
  },
});

export const {
  addToCart,
  increaseQuantity,
  decreaseQuantity,
  removeFromCart,
  clearCart,
  clearCartConflict,
  clearCartError,
  resetCartOnLogout,
} = cartSlice.actions;

// Total number of food units
export const selectCartCount = (state) =>
  state.cart.items.reduce((total, item) => total + item.quantity, 0);

// Total cart price
export const selectCartSubtotal = (state) =>
  state.cart.items.reduce((total, item) => total + item.price * item.quantity, 0);

export default cartSlice.reducer;
