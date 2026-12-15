
import { Router } from "express";

import {
  createBooking,
  listBookings,
  getBooking,
  cancelBooking,
} from "../services/booking.service.js";

import { requireAuth } from "../middleware/auth.middleware.js";
import { requireCsrf } from "../middleware/csrf.middleware.js";
import { createRequireRole } from "../middleware/role.middleware.js";

import {
  parsePagination,
  validateUuid,
} from "../utils/validation.js";

import AppError from "../utils/app-error.js";

const router = Router();

const learnerOnly = createRequireRole({
  allowedRoles: ["learner"],
});

const bookingReaders = createRequireRole({
  allowedRoles: ["learner", "tutor", "admin"],
});

const learnerOrAdmin = createRequireRole({
  allowedRoles: ["learner", "admin"],
});

// Protected: Create a booking as the authenticated learner.
router.post(
  "/",
  requireAuth,
  learnerOnly,
  requireCsrf,
  async (req, res) => {
    const allowedFields = ["slot_id"];

    if (
      !req.body ||
      typeof req.body !== "object" ||
      Array.isArray(req.body) ||
      Object.keys(req.body).length !== 1 ||
      Object.keys(req.body).some(
        (key) => !allowedFields.includes(key),
      )
    ) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "Request body must contain only slot_id",
      );
    }

    const slotId = validateUuid(req.body.slot_id, "slot_id");

    const booking = await createBooking({
      userId: req.auth.userId,
      slotId,
    });

    res
      .status(201)
      .location(`/api/bookings/${booking.id}`)
      .set("Cache-Control", "no-store")
      .json(booking);
  },
);

// Protected: List bookings accessible to the authenticated user.
router.get(
  "/",
  requireAuth,
  bookingReaders,
  async (req, res) => {
    const { limit, offset } = parsePagination(req.query);

    const status = req.query.status;

    if (
      status !== undefined &&
      !["confirmed", "cancelled", "completed"].includes(status)
    ) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "status must be confirmed, cancelled, or completed",
      );
    }

    const result = await listBookings({
      userId: req.auth.userId,
      limit,
      offset,
      status,
    });

    res
      .status(200)
      .set("Cache-Control", "no-store")
      .json(result);
  },
);

// Protected: Retrieve one booking accessible to the user.
router.get(
  "/:booking_id",
  requireAuth,
  bookingReaders,
  async (req, res) => {
    const bookingId = validateUuid(
      req.params.booking_id,
      "booking_id",
    );

    const booking = await getBooking({
      userId: req.auth.userId,
      bookingId,
    });

    res
      .status(200)
      .set("Cache-Control", "no-store")
      .json(booking);
  },
);

// Protected: Cancel a booking. Only learners and admins may cancel.
router.put(
  "/:booking_id/cancellation",
  requireAuth,
  learnerOrAdmin,
  requireCsrf,
  async (req, res) => {
    if (req.body !== undefined) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "Cancellation does not accept a request body",
      );
    }

    const bookingId = validateUuid(
      req.params.booking_id,
      "booking_id",
    );

    const booking = await cancelBooking({
      userId: req.auth.userId,
      bookingId,
    });

    res
      .status(200)
      .set("Cache-Control", "no-store")
      .json(booking);
  },
);

export default router;
