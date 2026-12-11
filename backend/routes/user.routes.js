import express from "express";
import {
  getCurrentUser,
  getProfile,
  updateProfile,
} from "../controllers/user.controller.js";
import {
  addAddress,
  deleteAddress,
  getAddresses,
  setDefaultAddress,
  updateAddress,
} from "../controllers/address.controller.js";
import isAuth from "../middlewares/isAuth.js";

const userRouter = express.Router();

userRouter.get("/current", isAuth, getCurrentUser);
userRouter.get("/profile", isAuth, getProfile);
userRouter.patch("/profile", isAuth, updateProfile);

userRouter.get("/addresses", isAuth, getAddresses);
userRouter.post("/addresses", isAuth, addAddress);
userRouter.patch("/addresses/:addressId", isAuth, updateAddress);
userRouter.delete("/addresses/:addressId", isAuth, deleteAddress);
userRouter.patch("/addresses/:addressId/default", isAuth, setDefaultAddress);

export default userRouter;
