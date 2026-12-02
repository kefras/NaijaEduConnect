import express from "express";
import pino from "pino";
import pinoHttp from "pino-http";

import authRoutes from "./routes/auth.routes.js";

import cookieParser from "cookie-parser";

import healthRoutes from "./routes/health.routes.js";
import availabilityRoutes from "./routes/availability.routes.js";
import { env } from "./config/env.js";
import AppError from "./utils/app-error.js";

const app = express();

export const logger = pino({
  level: env.nodeEnv === "production" ? "info" : "debug",
  base: {
    service: "booking-platform-api",
    environment: env.nodeEnv,
  },
  timestamp: pino.stdTimeFunctions.isoTime,

  redact: {
    paths: [
      'req.headers.cookie',
      'req.headers["x-csrf-token"]',
      'req.headers.authorization',
    ],
    censor: "[REDACTED]",
  },
});

app.use(pinoHttp({ logger }));

app.use(express.json());
app.use(cookieParser());

app.get("/", (req, res) => {
  res.status(200).json({
    message: "Welcome to the Booking Platform API",
  });
});

app.use("/api/health", healthRoutes);
app.use("/api/availability", availabilityRoutes);
app.use("/api/auth", authRoutes);

// Standardized 404 response
app.use((req, res, next) => {
  next(new AppError(404, "NOT_FOUND", "Route not found"));
});

// Centralized error handler
app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  const statusCode = err.statusCode || 500;
  const isOperationalError = err instanceof AppError;

  logger.error(
    { err, requestId: req.id },
    "Request failed"
  );

  res.status(statusCode).json({
    error: {
      code: isOperationalError ? err.code : "INTERNAL_SERVER_ERROR",
      message:
        isOperationalError
          ? err.message
          : "Internal server error",
      request_id: String(req.id),
    },
  });
});

export default app;