import express from "express";
import isAuth from "../middlewares/isAuth.js";
import {
  cancelOrder,
  checkoutOrder,
  getCheckoutSummary,
  getMyOrders,
  getOrderById,
  handleRazorpayWebhook,
  markOrderPaymentFailed,
  verifyOrderPayment,
} from "../controllers/order.controller.js";

const orderRouter = express.Router();

// Razorpay webhook uses signature verification over raw request body (unauthenticated)
orderRouter.post("/webhook/razorpay", handleRazorpayWebhook);

orderRouter.use(isAuth);

orderRouter.get("/checkout-summary", getCheckoutSummary);
orderRouter.post("/checkout", checkoutOrder);
orderRouter.get("/", getMyOrders);
orderRouter.get("/:orderId", getOrderById);
orderRouter.post("/:orderId/verify-payment", verifyOrderPayment);
orderRouter.post("/:orderId/payment-failed", markOrderPaymentFailed);
orderRouter.post("/:orderId/cancel", cancelOrder);

export default orderRouter;
