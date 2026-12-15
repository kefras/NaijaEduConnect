
import { Router } from "express";

import { browseAvailability } from "../services/availability.service.js";
import { createRequireRole } from "../middleware/role.middleware.js";

import {
  createSlot,
  updateSlot,
  deleteSlot,
  getSlot,
} from "../services/slot.service.js";

import { requireAuth } from "../middleware/auth.middleware.js";
import { requireCsrf } from "../middleware/csrf.middleware.js";

import {
  parsePagination,
  validateUuid,
  parseRfc3339,
} from "../utils/validation.js";

import AppError from "../utils/app-error.js";

const router = Router();

const tutorOnly = createRequireRole({
  allowedRoles: ["tutor"],
});

const allowedCourseTypes = [
  "tertiary_subject",
  "ondemand_course",
];

/**
 * Validate an optional string query parameter.
 */
function parseOptionalText(value, fieldName, maxLength) {
  if (value === undefined) {
    return undefined;
  }

  if (typeof value !== "string") {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      `${fieldName} must be a string`,
    );
  }

  const normalisedValue = value.trim();

  if (normalisedValue.length > maxLength) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      `${fieldName} must not exceed ${maxLength} characters`,
    );
  }

  return normalisedValue || undefined;
}

// Public: Browse available slots with optional course filters.
router.get("/", async (req, res) => {
  const { limit, offset } = parsePagination(req.query);

  const tutorProfileId = validateUuid(
    req.query.tutor_profile_id,
    "tutor_profile_id",
  );

  // Validate and normalise the optional subject search.
  const subject = parseOptionalText(
    req.query.subject,
    "subject",
    120,
  );

  // Validate the selected course UUID.
  const courseId = validateUuid(
    req.query.course_id,
    "course_id",
  );

  // Validate the selected course category type.
  const courseType = parseOptionalText(
    req.query.course_type,
    "course_type",
    40,
  );

  if (
    courseType &&
    !allowedCourseTypes.includes(courseType)
  ) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "course_type must be tertiary_subject or ondemand_course",
    );
  }

  // Parse optional date range filters.
  const startAt = parseRfc3339(
    req.query.start_at,
    "start_at",
  );

  const endBefore = parseRfc3339(
    req.query.end_before,
    "end_before",
  );

  if (
    startAt &&
    endBefore &&
    startAt.getTime() >= endBefore.getTime()
  ) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "start_at must be earlier than end_before",
    );
  }

  // Retrieve matching availability.
  const result = await browseAvailability({
    limit,
    offset,
    tutorProfileId,
    subject,
    courseId,
    courseType,
    startAt,
    endBefore,
  });

  res
    .status(200)
    .set("Cache-Control", "no-store")
    .json(result);
});

// Protected: Read a slot using service-level ownership and admin checks.
router.get("/:slot_id", requireAuth, async (req, res) => {
  const slotId = validateUuid(req.params.slot_id, "slot_id");

  const slot = await getSlot({
    userId: req.auth.userId,
    slotId,
  });

  res
    .status(200)
    .set("Cache-Control", "no-store")
    .json(slot);
});

// Protected: Create own availability slot.
router.post("/", requireAuth, tutorOnly, requireCsrf, async (req, res) => {
  const allowedFields = ["starts_at", "ends_at", "is_published"];

  if (
    !req.body ||
    typeof req.body !== "object" ||
    Array.isArray(req.body) ||
    Object.keys(req.body).some(
      (key) => !allowedFields.includes(key),
    )
  ) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Request body contains invalid properties",
    );
  }

  const { starts_at, ends_at, is_published } = req.body;

  const startsAt = parseRfc3339(starts_at, "starts_at");
  const endsAt = parseRfc3339(ends_at, "ends_at");

  if (typeof is_published !== "boolean") {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "is_published must be a boolean",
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

// Protected: Replace an existing availability slot.
router.put(
  "/:slot_id",
  requireAuth,
  tutorOnly,
  requireCsrf,
  async (req, res) => {
    const slotId = validateUuid(req.params.slot_id, "slot_id");

    const allowedFields = ["starts_at", "ends_at", "is_published"];

    if (
      !req.body ||
      typeof req.body !== "object" ||
      Array.isArray(req.body) ||
      Object.keys(req.body).length !== allowedFields.length ||
      Object.keys(req.body).some(
        (key) => !allowedFields.includes(key),
      )
    ) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "Request body must contain starts_at, ends_at and is_published only",
      );
    }

    const { starts_at, ends_at, is_published } = req.body;

    const startsAt = parseRfc3339(starts_at, "starts_at");
    const endsAt = parseRfc3339(ends_at, "ends_at");

    if (typeof is_published !== "boolean") {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "is_published must be a boolean",
      );
    }

    const slot = await updateSlot({
      userId: req.auth.userId,
      slotId,
      startsAt,
      endsAt,
      isPublished: is_published,
    });

    res
      .status(200)
      .set("Cache-Control", "no-store")
      .json(slot);
  },
);

// Protected: Delete an unused future availability slot.
router.delete(
  "/:slot_id",
  requireAuth,
  tutorOnly,
  requireCsrf,
  async (req, res) => {
    const slotId = validateUuid(req.params.slot_id, "slot_id");

    // Accept an absent or empty JSON body, but reject actual content.
    if (
      req.body !== undefined &&
      (
        typeof req.body !== "object" ||
        req.body === null ||
        Array.isArray(req.body) ||
        Object.keys(req.body).length > 0
      )
    ) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "DELETE requests must not contain a request body",
      );
    }

    await deleteSlot({
      userId: req.auth.userId,
      slotId,
    });

    res
      .status(204)
      .set("Cache-Control", "no-store")
      .end();
  },
);

export default router;
