import express from "express";
import { getCurrentUser, getProfile, updateProfile } from "../controllers/user.controller.js";
import isAuth from "../middlewares/isAuth.js";

const userRouter = express.Router();

userRouter.get("/current", isAuth, getCurrentUser);
userRouter.get("/profile", isAuth, getProfile);
userRouter.patch("/profile", isAuth, updateProfile);

export default userRouter;
