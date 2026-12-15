
import { prisma } from "../config/prisma.js";
import AppError from "../utils/app-error.js";

/**
 * Browse the public course catalogue.
 *
 * Supports:
 * - Pagination
 * - Search by course name
 * - Search by course description
 * - Search by category name
 * - Course type filtering
 * - Category slug filtering
 *
 * Only active courses in active categories are returned.
 */
export async function browseCourses({
  limit,
  offset,
  search,
  courseType,
  categorySlug,
}) {
  const where = {
    isActive: true,
    category: {
      isActive: true,
    },
  };

  if (search) {
    where.OR = [
      {
        name: {
          contains: search,
          mode: "insensitive",
        },
      },
      {
        description: {
          contains: search,
          mode: "insensitive",
        },
      },
      {
        category: {
          name: {
            contains: search,
            mode: "insensitive",
          },
        },
      },
    ];
  }

  if (courseType) {
    where.category = {
      ...where.category,
      courseType,
    };
  }

  if (categorySlug) {
    where.category = {
      ...where.category,
      slug: categorySlug,
    };
  }

  try {
    const [total, courses] = await prisma.$transaction([
      prisma.course.count({ where }),

      prisma.course.findMany({
        where,
        skip: offset,
        take: limit,

        orderBy: [
          { category: { sortOrder: "asc" } },
          { sortOrder: "asc" },
          { name: "asc" },
          { id: "asc" },
        ],

        select: {
          id: true,
          name: true,
          slug: true,
          description: true,
          isActive: true,

          category: {
            select: {
              id: true,
              name: true,
              slug: true,
              courseType: true,
            },
          },
        },
      }),
    ]);

    return {
      items: courses.map((course) => ({
        id: course.id,
        name: course.name,
        slug: course.slug,
        description: course.description,
        course_type: course.category.courseType,
        category: {
          id: course.category.id,
          name: course.category.name,
          slug: course.category.slug,
        },
      })),
      limit,
      offset,
      total,
    };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError(
      503,
      "SERVICE_UNAVAILABLE",
      "Course catalogue is temporarily unavailable",
    );
  }
}

/**
 * Retrieve one active course by its UUID.
 */
export async function getCourse(courseId) {
  try {
    const course = await prisma.course.findFirst({
      where: {
        id: courseId,
        isActive: true,
        category: {
          isActive: true,
        },
      },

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
            description: true,
          },
        },
      },
    });

    if (!course) {
      throw new AppError(
        404,
        "COURSE_NOT_FOUND",
        "Course not found",
      );
    }

    return {
      id: course.id,
      name: course.name,
      slug: course.slug,
      description: course.description,
      course_type: course.category.courseType,
      category: {
        id: course.category.id,
        name: course.category.name,
        slug: course.category.slug,
        course_type: course.category.courseType,
        description: course.category.description,
      },
    };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError(
      503,
      "SERVICE_UNAVAILABLE",
      "Course information is temporarily unavailable",
    );
  }
}
