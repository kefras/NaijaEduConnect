
import { prisma } from "../config/prisma.js";
import AppError from "../utils/app-error.js";

/**
 * Browse published tutor availability.
 *
 * Supports:
 * - Pagination
 * - Tutor profile filtering
 * - Text search across subject, headline and bio
 * - Filtering by course ID
 * - Filtering by course type
 * - Date range filtering
 *
 * Only active tutors and genuinely available slots are returned.
 */
export async function browseAvailability({
  limit,
  offset,
  tutorProfileId,
  subject,
  courseId,
  courseType,
  startAt,
  endBefore,
}) {
  const now = new Date();

  // Only return future availability.
  const startsAtFilter = {
    gt: now,
  };

  if (startAt) {
    startsAtFilter.gte = startAt;
  }

  if (endBefore) {
    startsAtFilter.lt = endBefore;
  }

  // Build the base database query.
  const where = {
    isPublished: true,
    startsAt: startsAtFilter,

    tutorProfile: {
      user: {
        accountStatus: "active",
      },
    },

    // Exclude slots already booked or completed.
    bookings: {
      none: {
        status: {
          in: ["confirmed", "completed"],
        },
      },
    },
  };

  // Filter by tutor profile when requested.
  if (tutorProfileId) {
    where.tutorProfileId = tutorProfileId;
  }

  // Filter tutors by their selected course and/or course category.
  if (courseId || courseType) {
    where.tutorProfile.courses = {
      some: {
        course: {
          isActive: true,

          ...(courseId && {
            id: courseId,
          }),

          ...(courseType && {
            category: {
              courseType,
              isActive: true,
            },
          }),
        },
      },
    };
  }

  // Search across the tutor's subject, headline and biography.
  const searchTerm = subject?.trim();

  if (searchTerm) {
    where.tutorProfile.OR = [
      {
        subject: {
          contains: searchTerm,
          mode: "insensitive",
        },
      },
      {
        headline: {
          contains: searchTerm,
          mode: "insensitive",
        },
      },
      {
        bio: {
          contains: searchTerm,
          mode: "insensitive",
        },
      },
    ];
  }

  try {
    const [total, slots] = await prisma.$transaction([
      // Count all matching availability records.
      prisma.slot.count({ where }),

      // Retrieve the requested page of availability records.
      prisma.slot.findMany({
        where,
        skip: offset,
        take: limit,

        orderBy: [
          { startsAt: "asc" },
          { id: "asc" },
        ],

        select: {
          id: true,
          tutorProfileId: true,
          startsAt: true,
          endsAt: true,
          isPublished: true,

          // Return public tutor information with each slot.
          tutorProfile: {
            select: {
              subject: true,
              headline: true,
              bio: true,

              user: {
                select: {
                  fullName: true,
                },
              },
            },
          },
        },
      }),
    ]);

    return {
      items: slots.map((slot) => ({
        id: slot.id,
        tutor_profile_id: slot.tutorProfileId,
        starts_at: slot.startsAt.toISOString(),
        ends_at: slot.endsAt.toISOString(),
        is_published: slot.isPublished,

        tutor: {
          full_name: slot.tutorProfile.user.fullName,
          subject: slot.tutorProfile.subject,
          headline: slot.tutorProfile.headline,
          bio: slot.tutorProfile.bio,
        },
      })),

      limit,
      offset,
      total,
    };
  } catch (error) {
    // Preserve application errors; wrap unexpected database failures.
    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError(
      503,
      "SERVICE_UNAVAILABLE",
      "Availability information is temporarily unavailable",
    );
  }
}
