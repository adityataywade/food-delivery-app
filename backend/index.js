import http from "node:http";
import dotenv from "dotenv";
dotenv.config();

import { validateEnv } from "./config/env.js";
import connectDb from "./config/db.js";
import { createApp } from "./app.js";
import { initSocketServer } from "./socket/socketServer.js";

async function startServer() {
  try {
    const env = validateEnv();
    await connectDb(env.mongodbUrl);

    const app = createApp({ corsOrigin: env.corsOrigin });
    const httpServer = http.createServer(app);
    initSocketServer(httpServer, { corsOrigin: env.corsOrigin });

    httpServer.listen(env.port, () => {
      console.log(`server started on port ${env.port}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error.message);
    process.exit(1);
  }
}

startServer();
