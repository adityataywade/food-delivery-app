import express from "express";
import isAuth from "../middlewares/isAuth.js";
import {
  addCartItem,
  clearUserCart,
  getCart,
  removeCartItem,
  updateCartItem,
} from "../controllers/cart.controller.js";

const cartRouter = express.Router();

cartRouter.use(isAuth);

cartRouter.get("/", getCart);
cartRouter.post("/items", addCartItem);
cartRouter.patch("/items/:foodId", updateCartItem);
cartRouter.delete("/items/:foodId", removeCartItem);
cartRouter.delete("/", clearUserCart);

export default cartRouter;
