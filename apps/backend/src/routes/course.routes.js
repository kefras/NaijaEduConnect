
import { Router } from "express";

import {
  browseCourses,
  getCourse,
} from "../services/course.service.js";

import {
  parsePagination,
  validateUuid,
} from "../utils/validation.js";

import AppError from "../utils/app-error.js";

const router = Router();

const allowedCourseTypes = [
  "tertiary_subject",
  "ondemand_course",
];

/**
 * Validate an optional text query parameter.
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

// Public: Browse and search the course catalogue.
router.get("/", async (req, res) => {
  const { limit, offset } = parsePagination(req.query);

  const search = parseOptionalText(
    req.query.search,
    "search",
    160,
  );

  const courseType = parseOptionalText(
    req.query.type,
    "type",
    40,
  );

  const categorySlug = parseOptionalText(
    req.query.category,
    "category",
    140,
  );

  if (
    courseType &&
    !allowedCourseTypes.includes(courseType)
  ) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "type must be tertiary_subject or ondemand_course",
    );
  }

  if (
    categorySlug &&
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(categorySlug)
  ) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "category must be a valid category slug",
    );
  }

  const result = await browseCourses({
    limit,
    offset,
    search,
    courseType,
    categorySlug,
  });

  res
    .status(200)
    .set("Cache-Control", "public, max-age=60")
    .json(result);
});

// Public: Retrieve an individual course.
router.get("/:course_id", async (req, res) => {
  const courseId = validateUuid(
    req.params.course_id,
    "course_id",
  );

  const course = await getCourse(courseId);

  res
    .status(200)
    .set("Cache-Control", "public, max-age=60")
    .json(course);
});

export default router;
