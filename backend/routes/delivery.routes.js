import express from "express";
import isAuth from "../middlewares/isAuth.js";
import requireRole from "../middlewares/requireRole.js";
import {
  acceptOrder,
  deliverOrder,
  getAssignedOrders,
  getAvailableOrders,
  getDeliveryDashboard,
  getDeliveryEarnings,
  getDeliveryHistory,
  getDeliveryOrderById,
  getDeliveryProfile,
  pickupOrder,
  updateDeliveryProfile,
} from "../controllers/delivery.controller.js";

const deliveryRouter = express.Router();

// Every delivery route requires authenticated session with role "deliveryPerson"
deliveryRouter.use(isAuth, requireRole("deliveryPerson"));

deliveryRouter.get("/dashboard", getDeliveryDashboard);

deliveryRouter.get("/orders/available", getAvailableOrders);
deliveryRouter.get("/orders/assigned", getAssignedOrders);
deliveryRouter.get("/orders/:orderId", getDeliveryOrderById);
deliveryRouter.post("/orders/:orderId/accept", acceptOrder);
deliveryRouter.patch("/orders/:orderId/pickup", pickupOrder);
deliveryRouter.patch("/orders/:orderId/deliver", deliverOrder);

deliveryRouter.get("/history", getDeliveryHistory);
deliveryRouter.get("/earnings", getDeliveryEarnings);
deliveryRouter.get("/profile", getDeliveryProfile);
deliveryRouter.patch("/profile", updateDeliveryProfile);

export default deliveryRouter;
