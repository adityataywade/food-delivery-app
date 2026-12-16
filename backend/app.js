import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import authRouter from "./routes/auth.routes.js";
import userRouter from "./routes/user.routes.js";
import restaurantRouter from "./routes/restaurant.routes.js";
import foodRouter from "./routes/food.routes.js";
import cartRouter from "./routes/cart.routes.js";
import orderRouter from "./routes/order.routes.js";
import ownerRouter from "./routes/owner.routes.js";
import deliveryRouter from "./routes/delivery.routes.js";
import reviewRouter from "./routes/review.routes.js";
import { apiLimiter } from "./middlewares/rateLimiter.js";
import { errorHandler, notFoundHandler } from "./middlewares/errorHandler.js";

export function createApp({
  corsOrigin = process.env.CLIENT_URL || "http://localhost:5173",
  enableRateLimit = true,
} = {}) {
  const app = express();

  app.set("trust proxy", 1);
  app.locals.disableRateLimit = !enableRateLimit;

  app.use(helmet());
  app.use(
    cors({
      origin: corsOrigin,
      credentials: true,
    })
  );
  app.use(
    express.json({
      limit: "100kb",
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );
  app.use(cookieParser());

  app.get("/api/health", (_req, res) => {
    return res.status(200).json({
      success: true,
      status: "ok",
    });
  });

  if (enableRateLimit) {
    app.use("/api", apiLimiter);
  }

  app.use("/api/auth", authRouter);
  app.use("/api/user", userRouter);
  app.use("/api/restaurant", restaurantRouter);
  app.use("/api/food", foodRouter);
  app.use("/api/cart", cartRouter);
  app.use("/api/orders", orderRouter);
  app.use("/api/owner", ownerRouter);
  app.use("/api/delivery", deliveryRouter);
  app.use("/api/reviews", reviewRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
