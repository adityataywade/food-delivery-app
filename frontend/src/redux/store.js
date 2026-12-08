
import { configureStore } from "@reduxjs/toolkit";

import userSlice from "./userSlice.js";
import cartSlice from "./cartSlice.js";

export const store = configureStore({
    reducer: {
        user: userSlice,
        cart: cartSlice
    }
});
