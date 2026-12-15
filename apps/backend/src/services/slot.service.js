
import { prisma } from "../config/prisma.js";
import AppError from "../utils/app-error.js";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MAX_SLOT_DURATION_MS = 4 * 60 * 60 * 1000;

const SLOT_SELECT = {
  id: true,
  tutorProfileId: true,
  startsAt: true,
  endsAt: true,
  isPublished: true,
};

/**
 * Identify PostgreSQL exclusion-constraint violations.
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

function validateUserId(userId) {
  if (typeof userId !== "string" || !UUID_REGEX.test(userId)) {
    throw new AppError(
      401,
      "UNAUTHENTICATED",
      "Authentication is required",
    );
  }
}

function validateSlotId(slotId) {
  if (typeof slotId !== "string" || !UUID_REGEX.test(slotId)) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "A valid slot ID is required",
    );
  }
}

function validateTimestamp(value, fieldName) {
  if (
    !(value instanceof Date) ||
    !Number.isFinite(value.getTime())
  ) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      `A valid ${fieldName} timestamp is required`,
    );
  }
}

function validateNow(now) {
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) {
    throw new AppError(
      400,
      "INVALID_TIMESTAMP",
      "A valid current timestamp is required",
    );
  }
}

function validateSlotTimes({ startsAt, endsAt, now }) {
  validateTimestamp(startsAt, "starts_at");
  validateTimestamp(endsAt, "ends_at");
  validateNow(now);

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
}

function validateSlotDuration({ startsAt, endsAt }) {
  const duration = endsAt.getTime() - startsAt.getTime();

  if (duration > MAX_SLOT_DURATION_MS) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "A teaching session cannot exceed 4 hours",
    );
  }
}

function validatePublication(isPublished) {
  if (typeof isPublished !== "boolean") {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "is_published must be a boolean",
    );
  }
}

function serializeSlot(slot) {
  return {
    id: slot.id,
    tutor_profile_id: slot.tutorProfileId,
    starts_at: slot.startsAt.toISOString(),
    ends_at: slot.endsAt.toISOString(),
    is_published: slot.isPublished,
  };
}

/**
 * Verify the authenticated user is an active tutor.
 */
async function getActiveTutor(tx, userId) {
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
      "An active tutor account is required",
    );
  }

  return tutorProfile;
}

/**
 * Lock an existing slot before reading or changing it.
 *
 * Booking creation and slot mutations must acquire this
 * same row lock to coordinate concurrent operations.
 */
async function lockSlot(tx, slotId) {
  const rows = await tx.$queryRaw`
    SELECT id
    FROM slots
    WHERE id = ${slotId}::uuid
    FOR UPDATE
  `;

  if (rows.length === 0) {
    throw new AppError(
      404,
      "SLOT_NOT_FOUND",
      "The requested availability slot was not found",
    );
  }
}

/**
 * Create an availability slot for an authenticated tutor.
 */
export async function createSlot({
  userId,
  startsAt,
  endsAt,
  isPublished,
  prismaClient = prisma,
  now = new Date(),
}) {
  validateUserId(userId);
  validateSlotTimes({ startsAt, endsAt, now });
  validateSlotDuration({ startsAt, endsAt });
  validatePublication(isPublished);

  try {
    return await prismaClient.$transaction(async (tx) => {
      const tutorProfile = await getActiveTutor(tx, userId);

      const slot = await tx.slot.create({
        data: {
          tutorProfileId: tutorProfile.id,
          startsAt,
          endsAt,
          isPublished,
        },
        select: SLOT_SELECT,
      });

      return serializeSlot(slot);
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

/**
 * Replace an existing slot belonging to the authenticated tutor.
 *
 * Slots with confirmed or completed bookings cannot be changed.
 */
export async function updateSlot({
  userId,
  slotId,
  startsAt,
  endsAt,
  isPublished,
  prismaClient = prisma,
  now = new Date(),
}) {
  validateUserId(userId);
  validateSlotId(slotId);
  validateSlotTimes({ startsAt, endsAt, now });
  validateSlotDuration({ startsAt, endsAt });
  validatePublication(isPublished);

  try {
    return await prismaClient.$transaction(async (tx) => {
      await lockSlot(tx, slotId);

      const tutorProfile = await getActiveTutor(tx, userId);

      const existingSlot = await tx.slot.findUnique({
        where: { id: slotId },
        select: SLOT_SELECT,
      });

      if (
        !existingSlot ||
        existingSlot.tutorProfileId !== tutorProfile.id
      ) {
        throw new AppError(
          404,
          "SLOT_NOT_FOUND",
          "The requested availability slot was not found",
        );
      }

      const activeBookings = await tx.booking.count({
        where: {
          slotId,
          status: {
            in: ["confirmed", "completed"],
          },
        },
      });

      if (activeBookings > 0) {
        throw new AppError(
          409,
          "SLOT_HAS_BOOKINGS",
          "A slot with confirmed or completed bookings cannot be changed",
        );
      }

      const updatedSlot = await tx.slot.update({
        where: { id: slotId },
        data: {
          startsAt,
          endsAt,
          isPublished,
        },
        select: SLOT_SELECT,
      });

      return serializeSlot(updatedSlot);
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
      "SLOT_UPDATE_UNAVAILABLE",
      "The availability slot could not be updated",
    );
  }
}

/**
 * Delete an unused future slot belonging to the authenticated tutor.
 *
 * Any booking history prevents deletion.
 */
export async function deleteSlot({
  userId,
  slotId,
  prismaClient = prisma,
  now = new Date(),
}) {
  validateUserId(userId);
  validateSlotId(slotId);
  validateNow(now);

  try {
    return await prismaClient.$transaction(async (tx) => {
      await lockSlot(tx, slotId);

      const tutorProfile = await getActiveTutor(tx, userId);

      const existingSlot = await tx.slot.findUnique({
        where: { id: slotId },
        select: SLOT_SELECT,
      });

      if (
        !existingSlot ||
        existingSlot.tutorProfileId !== tutorProfile.id
      ) {
        throw new AppError(
          404,
          "SLOT_NOT_FOUND",
          "The requested availability slot was not found",
        );
      }

      if (existingSlot.startsAt <= now) {
        throw new AppError(
          409,
          "SLOT_CANNOT_BE_DELETED",
          "Only future availability slots can be deleted",
        );
      }

      const bookingHistory = await tx.booking.findFirst({
        where: { slotId },
        select: { id: true },
      });

      if (bookingHistory) {
        throw new AppError(
          409,
          "SLOT_HAS_BOOKING_HISTORY",
          "A slot with booking history cannot be deleted",
        );
      }

      await tx.slot.delete({
        where: { id: slotId },
      });

      return;
    });
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError(
      503,
      "SLOT_DELETION_UNAVAILABLE",
      "The availability slot could not be deleted",
    );
  }
}

/**
 * List all availability slots belonging to the authenticated tutor.
 * Includes unpublished slots and slots with existing bookings.
 */
export async function listOwnAvailability({
  userId,
  limit = 20,
  offset = 0,
  prismaClient = prisma,
}) {
  validateUserId(userId);

  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    !Number.isSafeInteger(offset) ||
    offset < 0
  ) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Invalid pagination parameters",
    );
  }

  try {
    return await prismaClient.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: {
          accountStatus: true,
          role: {
            select: { name: true },
          },
          tutorProfile: {
            select: { id: true },
          },
        },
      });

      if (
        !user ||
        user.accountStatus !== "active" ||
        user.role.name !== "tutor" ||
        !user.tutorProfile
      ) {
        throw new AppError(
          403,
          "TUTOR_ACCESS_REQUIRED",
          "An active tutor account is required",
        );
      }

      const where = {
        tutorProfileId: user.tutorProfile.id,
      };

      const [total, slots] = await Promise.all([
        tx.slot.count({ where }),
        tx.slot.findMany({
          where,
          orderBy: [
            { startsAt: "asc" },
            { id: "asc" },
          ],
          skip: offset,
          take: limit,
          select: SLOT_SELECT,
        }),
      ]);

      return {
        items: slots.map(serializeSlot),
        limit,
        offset,
        total,
      };
    });
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError(
      503,
      "OWN_AVAILABILITY_UNAVAILABLE",
      "Your availability slots could not be retrieved",
    );
  }
}

/**
 * Retrieve one slot for its owning tutor or an administrator.
 * Conceals missing and unauthorized slots with the same 404 response.
 */
export async function getSlot({
  userId,
  slotId,
  prismaClient = prisma,
}) {
  validateUserId(userId);
  validateSlotId(slotId);

  try {
    return await prismaClient.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: {
          accountStatus: true,
          role: {
            select: { name: true },
          },
        },
      });

      if (!user || user.accountStatus !== "active") {
        throw new AppError(
          403,
          "ACCOUNT_ACCESS_REQUIRED",
          "An active account is required",
        );
      }

      const slot = await tx.slot.findUnique({
        where: { id: slotId },
        select: {
          ...SLOT_SELECT,
          tutorProfile: {
            select: { userId: true },
          },
        },
      });

      if (!slot) {
        throw new AppError(
          404,
          "SLOT_NOT_FOUND",
          "The requested availability slot was not found",
        );
      }

      const isOwner =
        user.role.name === "tutor" &&
        slot.tutorProfile.userId === userId;

      const isAdmin = user.role.name === "admin";

      if (!isOwner && !isAdmin) {
        throw new AppError(
          404,
          "SLOT_NOT_FOUND",
          "The requested availability slot was not found",
        );
      }

      return serializeSlot(slot);
    });
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError(
      503,
      "SLOT_RETRIEVAL_UNAVAILABLE",
      "The availability slot could not be retrieved",
    );
  }
}
