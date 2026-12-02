import { prisma } from "../config/prisma.js";
import AppError from "../utils/app-error.js";

export async function browseAvailability({
  limit,
  offset,
  tutorProfileId,
  startAt,
  endBefore,
}) {
  const now = new Date();

  const startsAtFilter = {
    gt: now,
  };

  if (startAt) {
    startsAtFilter.gte = startAt;
  }

  if (endBefore) {
    startsAtFilter.lt = endBefore;
  }

  const where = {
    isPublished: true,

    startsAt: startsAtFilter,

    tutorProfile: {
      user: {
        accountStatus: "active",
      },
    },

    bookings: {
      none: {
        status: {
          in: ["confirmed", "completed"],
        },
      },
    },
  };

  if (tutorProfileId) {
    where.tutorProfileId = tutorProfileId;
  }

  try {
    const [total, slots] = await prisma.$transaction([
      prisma.slot.count({ where }),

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
      })),

      limit,
      offset,
      total,
    };
  } catch (error) {
    throw new AppError(
      503,
      "SERVICE_UNAVAILABLE",
      "Availability information is temporarily unavailable"
    );
  }
}