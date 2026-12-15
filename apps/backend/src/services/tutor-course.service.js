
import { prisma } from "../config/prisma.js";
import AppError from "../utils/app-error.js";

/**
 * Retrieve and validate the authenticated tutor's profile.
 */
async function getActiveTutorProfile(tx, userId) {
  const user = await tx.user.findUnique({
    where: { id: userId },
    select: {
      accountStatus: true,
      tutorProfile: {
        select: {
          id: true,
        },
      },
    },
  });

  if (
    !user ||
    user.accountStatus !== "active" ||
    !user.tutorProfile
  ) {
    throw new AppError(
      403,
      "TUTOR_PROFILE_REQUIRED",
      "An active tutor profile is required",
    );
  }

  return user.tutorProfile;
}

/**
 * Return the tutor's selected courses.
 */
async function getTutorCourses(tx, tutorProfileId) {
  const records = await tx.tutorCourse.findMany({
    where: {
      tutorProfileId,
      course: {
        isActive: true,
        category: {
          isActive: true,
        },
      },
    },
    orderBy: [
      { course: { category: { sortOrder: "asc" } } },
      { course: { sortOrder: "asc" } },
      { course: { name: "asc" } },
    ],
    select: {
      createdAt: true,
      course: {
        select: {
          id: true,
          name: true,
          slug: true,
          description: true,
          category: {
            select: {
              id: true,
              name: true,
              slug: true,
              courseType: true,
            },
          },
        },
      },
    },
  });

  return records.map((record) => ({
    id: record.course.id,
    name: record.course.name,
    slug: record.course.slug,
    description: record.course.description,
    course_type: record.course.category.courseType,
    category: {
      id: record.course.category.id,
      name: record.course.category.name,
      slug: record.course.category.slug,
    },
    added_at: record.createdAt.toISOString(),
  }));
}

/**
 * List expertise courses belonging to the authenticated tutor.
 */
export async function listTutorCourses({
  userId,
  prismaClient = prisma,
}) {
  try {
    return await prismaClient.$transaction(async (tx) => {
      const tutorProfile = await getActiveTutorProfile(tx, userId);

      const items = await getTutorCourses(tx, tutorProfile.id);

      return {
        items,
        total: items.length,
      };
    });
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError(
      503,
      "TUTOR_COURSES_UNAVAILABLE",
      "Tutor expertise information is temporarily unavailable",
    );
  }
}

/**
 * Replace the authenticated tutor's complete course selection.
 *
 * The operation is atomic: either all selected courses are saved,
 * or the existing selection remains unchanged.
 */
export async function replaceTutorCourses({
  userId,
  courseIds,
  prismaClient = prisma,
}) {
  if (!Array.isArray(courseIds)) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "courseIds must be an array",
    );
  }

  if (courseIds.length > 30) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "A tutor cannot select more than 30 courses",
    );
  }

  if (new Set(courseIds).size !== courseIds.length) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Duplicate course IDs are not allowed",
    );
  }

  try {
    return await prismaClient.$transaction(async (tx) => {
      const tutorProfile = await getActiveTutorProfile(tx, userId);

      // Verify that every requested course is active and available.
      const validCourses = await tx.course.findMany({
        where: {
          id: {
            in: courseIds,
          },
          isActive: true,
          category: {
            isActive: true,
          },
        },
        select: {
          id: true,
        },
      });

      if (validCourses.length !== courseIds.length) {
        throw new AppError(
          400,
          "INVALID_COURSE_SELECTION",
          "One or more selected courses do not exist or are inactive",
        );
      }

      // Remove the previous selection.
      await tx.tutorCourse.deleteMany({
        where: {
          tutorProfileId: tutorProfile.id,
        },
      });

      // Save the new selection.
      if (courseIds.length > 0) {
        await tx.tutorCourse.createMany({
          data: courseIds.map((courseId) => ({
            tutorProfileId: tutorProfile.id,
            courseId,
          })),
        });
      }

      const items = await getTutorCourses(tx, tutorProfile.id);

      return {
        message: "Tutor expertise updated successfully",
        items,
        total: items.length,
      };
    });
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError(
      503,
      "TUTOR_COURSES_UPDATE_FAILED",
      "Tutor expertise could not be updated",
    );
  }
}

/**
 * Remove one course from the authenticated tutor's expertise.
 */
export async function removeTutorCourse({
  userId,
  courseId,
  prismaClient = prisma,
}) {
  try {
    return await prismaClient.$transaction(async (tx) => {
      const tutorProfile = await getActiveTutorProfile(tx, userId);

      const result = await tx.tutorCourse.deleteMany({
        where: {
          tutorProfileId: tutorProfile.id,
          courseId,
        },
      });

      if (result.count === 0) {
        throw new AppError(
          404,
          "TUTOR_COURSE_NOT_FOUND",
          "This course is not in your selected expertise",
        );
      }

      return {
        message: "Course removed from your expertise",
        course_id: courseId,
      };
    });
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError(
      503,
      "TUTOR_COURSE_REMOVE_FAILED",
      "The course could not be removed from your expertise",
    );
  }
}
