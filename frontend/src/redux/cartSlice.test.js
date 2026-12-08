import { describe, expect, it } from "vitest";
import cartReducer, {
  addToCart,
  clearCart,
  decreaseQuantity,
  increaseQuantity,
  selectCartCount,
  selectCartSubtotal,
} from "./cartSlice.js";

describe("cartSlice", () => {
  const sampleRestaurant = { _id: "rest-1", name: "Spice Garden" };
  const sampleFood = {
    _id: "food-1",
    name: "Paneer Tikka",
    image: "img.jpg",
    price: 250,
    isVeg: true,
    isAvailable: true,
  };

  it("adds items, updates quantities, and computes selectors", () => {
    let state = cartReducer(undefined, addToCart({ food: sampleFood, restaurant: sampleRestaurant }));
    expect(state.items).toHaveLength(1);
    expect(state.items[0].quantity).toBe(1);

    state = cartReducer(state, increaseQuantity("food-1"));
    expect(selectCartCount({ cart: state })).toBe(2);
    expect(selectCartSubtotal({ cart: state })).toBe(500);

    state = cartReducer(state, decreaseQuantity("food-1"));
    expect(selectCartCount({ cart: state })).toBe(1);

    state = cartReducer(state, clearCart());
    expect(state.items).toHaveLength(0);
  });
});
