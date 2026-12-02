
import { prisma } from "../config/prisma.js";
import AppError from "../utils/app-error.js";

/**
 * Identify PostgreSQL exclusion-constraint violations without
 * treating unrelated database errors as slot conflicts.
 */
function isSlotOverlapError(error) {
  const details = [
    error?.code,
    error?.meta?.code,
    error?.meta?.database_error,
    error?.message,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    details.includes("23P01") ||
    details.includes("slots_no_tutor_overlap")
  );
}

/**
 * Create an availability slot for the authenticated tutor.
 *
 * Ownership is always derived from the authenticated user.
 * The database exclusion constraint protects against concurrent
 * overlapping slot creation.
 */
export async function createSlot({
  userId,
  startsAt,
  endsAt,
  isPublished,
  prismaClient = prisma,
  now = new Date(),
}) {
  if (typeof userId !== "string" || !userId.trim()) {
    throw new AppError(
      401,
      "UNAUTHENTICATED",
      "Authentication is required",
    );
  }

  if (
    !(startsAt instanceof Date) ||
    !Number.isFinite(startsAt.getTime()) ||
    !(endsAt instanceof Date) ||
    !Number.isFinite(endsAt.getTime())
  ) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Valid start and end timestamps are required",
    );
  }

  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) {
    throw new AppError(
      400,
      "INVALID_TIMESTAMP",
      "A valid current timestamp is required",
    );
  }

  if (startsAt <= now) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "The slot must start in the future",
    );
  }

  if (endsAt <= startsAt) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "ends_at must be later than starts_at",
    );
  }

  if (typeof isPublished !== "boolean") {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "is_published must be a boolean",
    );
  }

  try {
    return await prismaClient.$transaction(async (tx) => {
      const tutorProfile = await tx.tutorProfile.findUnique({
        where: { userId },
        select: {
          id: true,
          user: {
            select: {
              accountStatus: true,
              role: {
                select: {
                  name: true,
                },
              },
            },
          },
        },
      });

      if (
        !tutorProfile ||
        tutorProfile.user.role.name !== "tutor" ||
        tutorProfile.user.accountStatus !== "active"
      ) {
        throw new AppError(
          403,
          "TUTOR_ACCESS_REQUIRED",
          "An active tutor account is required to create availability",
        );
      }

      const slot = await tx.slot.create({
        data: {
          tutorProfileId: tutorProfile.id,
          startsAt,
          endsAt,
          isPublished,
        },
        select: {
          id: true,
          tutorProfileId: true,
          startsAt: true,
          endsAt: true,
          isPublished: true,
        },
      });

      return {
        id: slot.id,
        tutor_profile_id: slot.tutorProfileId,
        starts_at: slot.startsAt.toISOString(),
        ends_at: slot.endsAt.toISOString(),
        is_published: slot.isPublished,
      };
    });
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    if (isSlotOverlapError(error)) {
      throw new AppError(
        409,
        "SLOT_OVERLAP",
        "This slot overlaps with an existing availability slot",
      );
    }

    throw new AppError(
      503,
      "SLOT_CREATION_UNAVAILABLE",
      "The availability slot could not be created",
    );
  }
}
