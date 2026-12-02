
import { Router } from "express";

import { browseAvailability } from "../services/availability.service.js";
import { createSlot } from "../services/slot.service.js";

import { requireAuth } from "../middleware/auth.middleware.js";
import { requireCsrf } from "../middleware/csrf.middleware.js";

import {
  parsePagination,
  validateUuid,
  parseRfc3339,
} from "../utils/validation.js";

import AppError from "../utils/app-error.js";

const router = Router();

// Public: Browse available slots
router.get("/", async (req, res) => {
  const { limit, offset } = parsePagination(req.query);

  const tutorProfileId = validateUuid(
    req.query.tutor_profile_id,
    "tutor_profile_id"
  );

  const startAt = parseRfc3339(
    req.query.start_at,
    "start_at"
  );

  const endBefore = parseRfc3339(
    req.query.end_before,
    "end_before"
  );

  if (
    startAt &&
    endBefore &&
    startAt.getTime() >= endBefore.getTime()
  ) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "start_at must be earlier than end_before"
    );
  }

  const result = await browseAvailability({
    limit,
    offset,
    tutorProfileId,
    startAt,
    endBefore,
  });

  res.status(200).json(result);
});

// Protected: Create own availability slot
router.post("/", requireAuth, requireCsrf, async (req, res) => {
  const allowedFields = ["starts_at", "ends_at", "is_published"];

  if (
    !req.body ||
    typeof req.body !== "object" ||
    Array.isArray(req.body) ||
    Object.keys(req.body).some(
      (key) => !allowedFields.includes(key)
    )
  ) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Request body contains invalid properties"
    );
  }

  const { starts_at, ends_at, is_published } = req.body;

  const startsAt = parseRfc3339(starts_at, "starts_at");
  const endsAt = parseRfc3339(ends_at, "ends_at");

  if (typeof is_published !== "boolean") {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "is_published must be a boolean"
    );
  }

  const slot = await createSlot({
    userId: req.auth.userId,
    startsAt,
    endsAt,
    isPublished: is_published,
  });

  res
    .status(201)
    .location(`/api/availability/${slot.id}`)
    .set("Cache-Control", "no-store")
    .json(slot);
});

export default router;
