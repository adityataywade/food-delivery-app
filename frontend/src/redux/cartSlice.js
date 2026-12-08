
import { createSlice } from "@reduxjs/toolkit";

const initialState = {
    items: []
};

const cartSlice = createSlice({
    name: "cart",
    initialState,

    reducers: {
        addToCart: (state, action) => {
            const {
                food,
                restaurant
            } = action.payload;

            if (!food?._id || !restaurant?._id || !food.isAvailable) {
                return;
            }

            const existingItem = state.items.find(
                item => item.foodId === food._id
            );

            if (existingItem) {
                existingItem.quantity += 1;
            } else {
                state.items.push({
                    foodId: food._id,
                    name: food.name,
                    image: food.image,
                    price: Number(food.price),
                    quantity: 1,
                    isVeg: food.isVeg,
                    restaurantId: restaurant._id,
                    restaurantName: restaurant.name
                });
            }
        },

        increaseQuantity: (state, action) => {
            const item = state.items.find(
                item => item.foodId === action.payload
            );

            if (item) {
                item.quantity += 1;
            }
        },

        decreaseQuantity: (state, action) => {
            const item = state.items.find(
                item => item.foodId === action.payload
            );

            if (item) {
                if (item.quantity > 1) {
                    item.quantity -= 1;
                } else {
                    state.items = state.items.filter(
                        item => item.foodId !== action.payload
                    );
                }
            }
        },

        removeFromCart: (state, action) => {
            state.items = state.items.filter(
                item => item.foodId !== action.payload
            );
        },

        clearCart: (state) => {
            state.items = [];
        }
    }
});

export const {
    addToCart,
    increaseQuantity,
    decreaseQuantity,
    removeFromCart,
    clearCart
} = cartSlice.actions;

// Total number of food units
export const selectCartCount = (state) =>
    state.cart.items.reduce(
        (total, item) => total + item.quantity,
        0
    );

// Total cart price
export const selectCartSubtotal = (state) =>
    state.cart.items.reduce(
        (total, item) => total + item.price * item.quantity,
        0
    );

export default cartSlice.reducer;
