
import express from "express";
import pino from "pino";
import pinoHttp from "pino-http";

import healthRoutes from "./routes/health.routes.js";
import { env } from "./config/env.js";

// Create the Express application
const app = express();

// Create the application logger
export const logger = pino({
  level: env.nodeEnv === "production" ? "info" : "debug",
  base: {
    service: "booking-platform-api",
    environment: env.nodeEnv,
  },
  timestamp: pino.stdTimeFunctions.isoTime,
});

// Log incoming HTTP requests and outgoing responses
app.use(pinoHttp({ logger }));

// Parse incoming JSON request bodies
app.use(express.json());

// Root endpoint
app.get("/", (req, res) => {
  res.status(200).json({
    message: "Welcome to the Booking Platform API",
  });
});

// Health-check endpoint
app.use("/api/health", healthRoutes);

// Handle requests to unknown routes
app.use((req, res) => {
  res.status(404).json({
    error: {
      message: "Route not found",
      statusCode: 404,
    },
  });
});

// Centralised error-handling middleware
app.use((err, req, res, next) => {
  logger.error({ err }, "Request failed");

  res.status(err.status || 500).json({
    error: {
      message:
        env.nodeEnv === "production"
          ? "Internal server error"
          : err.message,
      statusCode: err.status || 500,
    },
  });
});

export default app;
