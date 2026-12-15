
import express from "express";
import helmet from "helmet";
import pino from "pino";
import pinoHttp from "pino-http";
import cookieParser from "cookie-parser";

import authRoutes from "./routes/auth.routes.js";
import healthRoutes from "./routes/health.routes.js";
import availabilityRoutes from "./routes/availability.routes.js";
import bookingRoutes from "./routes/booking.routes.js";
import userAvailabilityRoutes from "./routes/user-availability.routes.js";
import courseRoutes from "./routes/course.routes.js";
import tutorCourseRoutes from "./routes/tutor-course.routes.js";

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
      "req.headers.cookie",
      'req.headers["x-csrf-token"]',
      "req.headers.authorization",
    ],
    censor: "[REDACTED]",
  },
});

// Security headers.
app.use(helmet());

// HTTP request logging.
app.use(pinoHttp({ logger }));

// Limit incoming JSON payloads to 1 MB.
app.use(express.json({ limit: "1mb" }));

// Parse cookies.
app.use(cookieParser());

// API welcome endpoint.
app.get("/", (req, res) => {
  res.status(200).json({
    message: "Welcome to the Booking Platform API",
  });
});

// API routes.
app.use("/api/health", healthRoutes);
app.use("/api/availability", availabilityRoutes);
app.use("/api/courses", courseRoutes);
app.use("/api/tutors/me/courses", tutorCourseRoutes);
app.use("/api/users/me/availability", userAvailabilityRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/bookings", bookingRoutes);

// Standardized 404 response.
app.use((req, res, next) => {
  next(new AppError(404, "NOT_FOUND", "Route not found"));
});

// Centralized error handler.
app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  const isOperationalError = err instanceof AppError;

  const statusCode = isOperationalError
    ? err.statusCode
    : Number.isInteger(err.status) &&
        err.status >= 400 &&
        err.status < 500
      ? err.status
      : 500;

  let errorCode = "INTERNAL_SERVER_ERROR";
  let message = "Internal server error";

  if (isOperationalError) {
    errorCode = err.code;
    message = err.message;
  } else if (statusCode === 413) {
    errorCode = "PAYLOAD_TOO_LARGE";
    message = "Request payload exceeds the allowed size";
  } else if (statusCode === 400) {
    errorCode = "INVALID_REQUEST";
    message = "Request body is invalid";
  }

  logger.error(
    { err, requestId: req.id },
    "Request failed",
  );

  res.status(statusCode).json({
    error: {
      code: errorCode,
      message,
      request_id: String(req.id),
    },
  });
});

export default app;
