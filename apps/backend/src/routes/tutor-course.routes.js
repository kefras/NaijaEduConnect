
import { Router } from "express";

import { requireAuth } from "../middleware/auth.middleware.js";
import { requireCsrf } from "../middleware/csrf.middleware.js";
import { createRequireRole } from "../middleware/role.middleware.js";

import {
  listTutorCourses,
  replaceTutorCourses,
  removeTutorCourse,
} from "../services/tutor-course.service.js";

import { validateUuid } from "../utils/validation.js";
import AppError from "../utils/app-error.js";

const router = Router();

const tutorOnly = createRequireRole({
  allowedRoles: ["tutor"],
});

// All endpoints require an authenticated tutor.
router.use(requireAuth, tutorOnly);

/**
 * GET /api/tutors/me/courses
 *
 * Retrieve the authenticated tutor's expertise.
 */
router.get("/", async (req, res) => {
  const result = await listTutorCourses({
    userId: req.auth.userId,
  });

  res
    .status(200)
    .set("Cache-Control", "no-store")
    .json(result);
});

/**
 * PUT /api/tutors/me/courses
 *
 * Replace the authenticated tutor's selected expertise.
 *
 * Expected body:
 * {
 *   "course_ids": ["uuid-1", "uuid-2"]
 * }
 */
router.put("/", requireCsrf, async (req, res) => {
  const allowedFields = ["course_ids"];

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
      "Request body must contain course_ids only",
    );
  }

  const { course_ids } = req.body;

  if (!Array.isArray(course_ids)) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "course_ids must be an array",
    );
  }

  if (course_ids.length > 30) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "A tutor cannot select more than 30 courses",
    );
  }

  const courseIds = course_ids.map((id) =>
    validateUuid(id, "course_id"),
  );

  const result = await replaceTutorCourses({
    userId: req.auth.userId,
    courseIds,
  });

  res
    .status(200)
    .set("Cache-Control", "no-store")
    .json(result);
});

/**
 * DELETE /api/tutors/me/courses/:course_id
 *
 * Remove one selected course.
 */
router.delete("/:course_id", requireCsrf, async (req, res) => {
  const courseId = validateUuid(
    req.params.course_id,
    "course_id",
  );

  const result = await removeTutorCourse({
    userId: req.auth.userId,
    courseId,
  });

  res
    .status(200)
    .set("Cache-Control", "no-store")
    .json(result);
});

export default router;
