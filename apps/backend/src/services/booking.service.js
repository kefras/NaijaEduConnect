
import { prisma } from "../config/prisma.js";
import AppError from "../utils/app-error.js";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const BOOKING_STATUSES = ["confirmed", "cancelled", "completed"];


function validateUserId(userId) {
  if (userId === undefined || userId === null || userId === "") {
    throw new AppError(
      401,
      "UNAUTHENTICATED",
      "Authentication is required",
    );
  }

  if (typeof userId !== "string" || !UUID_REGEX.test(userId)) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "A valid user ID is required",
    );
  }
}


function validateBookingId(bookingId) {
  if (typeof bookingId !== "string" || !UUID_REGEX.test(bookingId)) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "A valid booking ID is required",
    );
  }
}

function serializeBooking(booking) {
  return {
    id: booking.id,
    slot_id: booking.slotId,
    learner_id: booking.learnerId,
    status: booking.status,
    cancelled_at: booking.cancelledAt?.toISOString() ?? null,
    created_at: booking.createdAt.toISOString(),
  };
}

function isReservedSlotConflict(error) {
  const target = error?.meta?.target;

  const details = [
    error?.code,
    error?.constraint,
    error?.meta?.constraint,
    error?.meta?.database_error,
    error?.message,
    ...(Array.isArray(target) ? target : [target]),
  ]
    .filter(Boolean)
    .join(" ");

  return (
    details.includes("uq_bookings_reserved_slot") ||
    (error?.code === "P2002" &&
      (target === "slot_id" ||
        (Array.isArray(target) && target.includes("slot_id")))) ||
    (details.includes("23505") && details.includes("slot_id"))
  );
}

async function getActiveUser(tx, userId) {
  const user = await tx.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      accountStatus: true,
      role: {
        select: {
          name: true,
        },
      },
    },
  });

  if (!user || user.accountStatus !== "active") {
    throw new AppError(
      403,
      "LEARNER_ACCESS_REQUIRED",
      "An active learner account is required",
    );
  }

  return user;
}

/**
 * Create a booking for an authenticated learner.
 * Booking and reminder creation are atomic.
 */
export async function createBooking({
  userId,
  slotId,
  prismaClient = prisma,
  now = new Date(),
}) {
  validateUserId(userId);

  if (typeof slotId !== "string" || !UUID_REGEX.test(slotId)) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "A valid slot ID is required",
    );
  }

  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) {
    throw new AppError(
      400,
      "INVALID_TIMESTAMP",
      "A valid current timestamp is required",
    );
  }

  try {
    return await prismaClient.$transaction(async (tx) => {
  // Lock the slot before checking availability.
  // Slot updates and deletions will acquire this same lock.
  const lockedSlots = await tx.$queryRaw`
    SELECT id
    FROM slots
    WHERE id = ${slotId}::uuid
    FOR UPDATE
  `;

  if (lockedSlots.length === 0) {
    throw new AppError(
      404,
      "SLOT_NOT_FOUND",
      "The requested availability slot was not found",
    );
  }

  const learner = await getActiveUser(tx, userId);

      if (learner.role.name !== "learner") {
        throw new AppError(
          403,
          "LEARNER_ACCESS_REQUIRED",
          "An active learner account is required to create a booking",
        );
      }

      const slot = await tx.slot.findUnique({
        where: { id: slotId },
        select: {
          id: true,
          startsAt: true,
          isPublished: true,
          tutorProfile: {
            select: {
              user: {
                select: {
                  accountStatus: true,
                },
              },
            },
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

      if (
        !slot.isPublished ||
        slot.startsAt <= now ||
        slot.tutorProfile.user.accountStatus !== "active"
      ) {
        throw new AppError(
          409,
          "SLOT_UNAVAILABLE",
          "This slot is no longer available",
        );
      }

      const booking = await tx.booking.create({
        data: {
          slotId,
          learnerId: learner.id,
          status: "confirmed",
        },
        select: {
          id: true,
          slotId: true,
          learnerId: true,
          status: true,
          cancelledAt: true,
          createdAt: true,
        },
      });

      const reminderTime = new Date(
        Math.max(
          now.getTime(),
          slot.startsAt.getTime() - 30 * 60 * 1000,
        ),
      );

      await tx.notification.create({
        data: {
          bookingId: booking.id,
          recipientId: learner.id,
          type: "session_reminder",
          channel: "email",
          status: "pending",
          scheduledAt: reminderTime,
          nextAttemptAt: reminderTime,
        },
      });

      return serializeBooking(booking);
    });
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    if (isReservedSlotConflict(error)) {
      throw new AppError(
        409,
        "SLOT_UNAVAILABLE",
        "This slot is no longer available",
      );
    }

    throw new AppError(
      503,
      "BOOKING_CREATION_UNAVAILABLE",
      "The booking could not be created at this time",
    );
  }
}

/**
 * List bookings accessible to the authenticated user.
 * Learners see their bookings, tutors see their slots' bookings,
 * and admins see all bookings.
 */
export async function listBookings({
  userId,
  limit = 20,
  offset = 0,
  status,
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

  if (status !== undefined && !BOOKING_STATUSES.includes(status)) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Invalid booking status",
    );
  }

  try {
    return await prismaClient.$transaction(async (tx) => {
      const user = await getActiveUser(tx, userId);

      const where = {};

      if (status) {
        where.status = status;
      }

      if (user.role.name === "learner") {
        where.learnerId = userId;
      } else if (user.role.name === "tutor") {
        const tutorProfile = await tx.tutorProfile.findUnique({
          where: { userId },
          select: { id: true },
        });

        if (!tutorProfile) {
          throw new AppError(
            403,
            "TUTOR_ACCESS_REQUIRED",
            "An active tutor profile is required",
          );
        }

        where.slot = {
          tutorProfileId: tutorProfile.id,
        };
      } else if (user.role.name !== "admin") {
        throw new AppError(
          403,
          "BOOKING_ACCESS_REQUIRED",
          "Your account cannot access bookings",
        );
      }

      const total = await tx.booking.count({ where });

      const bookings = await tx.booking.findMany({
        where,
        orderBy: [
          { createdAt: "asc" },
          { id: "asc" },
        ],
        skip: offset,
        take: limit,
        select: {
          id: true,
          slotId: true,
          learnerId: true,
          status: true,
          cancelledAt: true,
          createdAt: true,
        },
      });

      return {
        items: bookings.map(serializeBooking),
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
      "BOOKING_LIST_UNAVAILABLE",
      "Bookings could not be retrieved at this time",
    );
  }
}

/**
 * Retrieve a booking only if the authenticated user is its learner,
 * its owning tutor, or an administrator.
 */
export async function getBooking({
  userId,
  bookingId,
  prismaClient = prisma,
}) {
  validateUserId(userId);
  validateBookingId(bookingId);

  try {
    return await prismaClient.$transaction(async (tx) => {
      const user = await getActiveUser(tx, userId);

      const booking = await tx.booking.findUnique({
        where: { id: bookingId },
        select: {
          id: true,
          slotId: true,
          learnerId: true,
          status: true,
          cancelledAt: true,
          createdAt: true,
          slot: {
            select: {
              tutorProfile: {
                select: {
                  userId: true,
                },
              },
            },
          },
        },
      });

      if (!booking) {
        throw new AppError(
          404,
          "BOOKING_NOT_FOUND",
          "Booking not found",
        );
      }

      const isLearner = booking.learnerId === userId;
      const isTutor =
        booking.slot.tutorProfile.userId === userId;
      const isAdmin = user.role.name === "admin";

      if (!isLearner && !isTutor && !isAdmin) {
        throw new AppError(
          404,
          "BOOKING_NOT_FOUND",
          "Booking not found",
        );
      }

      return serializeBooking(booking);
    });
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError(
      503,
      "BOOKING_RETRIEVAL_UNAVAILABLE",
      "The booking could not be retrieved at this time",
    );
  }
}

/**
 * Cancel a future booking.
 *
 * Cancellation and suppression of pending reminders happen in
 * one transaction. Repeated cancellation returns the same record.
 */
export async function cancelBooking({
  userId,
  bookingId,
  prismaClient = prisma,
  now = new Date(),
}) {
  validateUserId(userId);
  validateBookingId(bookingId);

  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) {
    throw new AppError(
      400,
      "INVALID_TIMESTAMP",
      "A valid current timestamp is required",
    );
  }

  try {
    return await prismaClient.$transaction(async (tx) => {
      const user = await getActiveUser(tx, userId);

      if (!["learner", "admin"].includes(user.role.name)) {
        throw new AppError(
          403,
          "BOOKING_CANCELLATION_FORBIDDEN",
          "Only the booking learner or an administrator can cancel this booking",
        );
      }

      const booking = await tx.booking.findUnique({
        where: { id: bookingId },
        select: {
          id: true,
          slotId: true,
          learnerId: true,
          status: true,
          cancelledAt: true,
          createdAt: true,
          slot: {
            select: {
              startsAt: true,
            },
          },
        },
      });

      if (
        !booking ||
        (user.role.name === "learner" &&
          booking.learnerId !== userId)
      ) {
        throw new AppError(
          404,
          "BOOKING_NOT_FOUND",
          "Booking not found",
        );
      }

      // Repeated cancellation is idempotent.
      if (booking.status === "cancelled") {
        return serializeBooking(booking);
      }

      if (
        booking.status === "completed" ||
        booking.slot.startsAt <= now
      ) {
        throw new AppError(
          409,
          "BOOKING_CANNOT_BE_CANCELLED",
          "Completed or already-started bookings cannot be cancelled",
        );
      }

      // Conditional update protects against concurrent cancellation.
      const updated = await tx.booking.updateMany({
        where: {
          id: bookingId,
          status: "confirmed",
        },
        data: {
          status: "cancelled",
          cancelledAt: now,
        },
      });

      if (updated.count === 0) {
        const current = await tx.booking.findUnique({
          where: { id: bookingId },
          select: {
            id: true,
            slotId: true,
            learnerId: true,
            status: true,
            cancelledAt: true,
            createdAt: true,
          },
        });

        if (current?.status === "cancelled") {
          return serializeBooking(current);
        }

        throw new AppError(
          409,
          "BOOKING_CANNOT_BE_CANCELLED",
          "The booking can no longer be cancelled",
        );
      }

      // Suppress pending reminders in the same transaction.
      await tx.notification.updateMany({
        where: {
          bookingId,
          status: "pending",
        },
        data: {
          status: "cancelled",
        },
      });

      const cancelledBooking = await tx.booking.findUnique({
        where: { id: bookingId },
        select: {
          id: true,
          slotId: true,
          learnerId: true,
          status: true,
          cancelledAt: true,
          createdAt: true,
        },
      });

      return serializeBooking(cancelledBooking);
    });
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError(
      503,
      "BOOKING_CANCELLATION_UNAVAILABLE",
      "The booking could not be cancelled at this time",
    );
  }
}
