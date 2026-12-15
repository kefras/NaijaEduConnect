
import {
  describe,
  test,
  expect,
  jest,
  beforeEach,
} from "@jest/globals";

import {
  createBooking,
  listBookings,
  getBooking,
  cancelBooking,
} from "../../src/services/booking.service.js";

describe("createBooking", () => {
  let prismaClient;
  let tx;

  const now = new Date("2026-12-02T10:00:00.000Z");

  const userId = "11111111-1111-4111-8111-111111111111";
  const slotId = "22222222-2222-4222-8222-222222222222";

  const startsAt = new Date("2026-12-03T10:00:00.000Z");

  const learner = {
    id: userId,
    accountStatus: "active",
    role: {
      name: "learner",
    },
  };

  const slot = {
    id: slotId,
    startsAt,
    isPublished: true,
    tutorProfile: {
      user: {
        accountStatus: "active",
      },
    },
  };

  const createdBooking = {
    id: "33333333-3333-4333-8333-333333333333",
    slotId,
    learnerId: userId,
    status: "confirmed",
    cancelledAt: null,
    createdAt: now,
  };

  beforeEach(() => {
    tx = {
    $queryRaw: jest.fn().mockResolvedValue([
  { id: slotId },
]),
      user: {
        findUnique: jest.fn().mockResolvedValue(learner),
      },
      slot: {
        findUnique: jest.fn().mockResolvedValue(slot),
      },
      booking: {
        create: jest.fn().mockResolvedValue(createdBooking),
      },
      notification: {
        create: jest.fn().mockResolvedValue({}),
      },
    };

    prismaClient = {
      $transaction: jest.fn(async (callback) => callback(tx)),
    };
  });

  test("creates a booking for an active learner", async () => {
    const result = await createBooking({
      userId,
      slotId,
      prismaClient,
      now,
    });

    expect(result).toEqual({
      id: createdBooking.id,
      slot_id: slotId,
      learner_id: userId,
      status: "confirmed",
      cancelled_at: null,
      created_at: now.toISOString(),
    });

    expect(tx.user.findUnique).toHaveBeenCalledWith({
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

    expect(tx.slot.findUnique).toHaveBeenCalledWith({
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

    expect(tx.booking.create).toHaveBeenCalledWith({
      data: {
        slotId,
        learnerId: userId,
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
  });

  test("creates a reminder notification in the same transaction", async () => {
    await createBooking({
      userId,
      slotId,
      prismaClient,
      now,
    });

    const reminderTime = new Date(
      startsAt.getTime() - 30 * 60 * 1000,
    );

    expect(tx.notification.create).toHaveBeenCalledWith({
      data: {
        bookingId: createdBooking.id,
        recipientId: userId,
        type: "session_reminder",
        channel: "email",
        status: "pending",
        scheduledAt: reminderTime,
        nextAttemptAt: reminderTime,
      },
    });

    expect(prismaClient.$transaction).toHaveBeenCalledTimes(1);
  });

  test("schedules the reminder immediately when booked inside the 30-minute window", async () => {
    const nearStart = new Date(
      startsAt.getTime() - 10 * 60 * 1000,
    );

    await createBooking({
      userId,
      slotId,
      prismaClient,
      now: nearStart,
    });

    expect(tx.notification.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        scheduledAt: nearStart,
        nextAttemptAt: nearStart,
      }),
    });
  });

  test("rejects a missing user ID", async () => {
    await expect(
      createBooking({
        userId: "",
        slotId,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 401,
      code: "UNAUTHENTICATED",
    });

    expect(prismaClient.$transaction).not.toHaveBeenCalled();
  });

  test("rejects an invalid user UUID", async () => {
    await expect(
      createBooking({
        userId: "invalid-user-id",
        slotId,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: "VALIDATION_ERROR",
    });

    expect(prismaClient.$transaction).not.toHaveBeenCalled();
  });

  test("rejects an invalid slot UUID", async () => {
    await expect(
      createBooking({
        userId,
        slotId: "invalid-slot-id",
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: "VALIDATION_ERROR",
    });

    expect(prismaClient.$transaction).not.toHaveBeenCalled();
  });

  test("rejects a user whose role is not learner", async () => {
    tx.user.findUnique.mockResolvedValue({
      ...learner,
      role: { name: "tutor" },
    });

    await expect(
      createBooking({
        userId,
        slotId,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 403,
      code: "LEARNER_ACCESS_REQUIRED",
    });

    expect(tx.booking.create).not.toHaveBeenCalled();
    expect(tx.notification.create).not.toHaveBeenCalled();
  });

  test("rejects a disabled learner account", async () => {
    tx.user.findUnique.mockResolvedValue({
      ...learner,
      accountStatus: "disabled",
    });

    await expect(
      createBooking({
        userId,
        slotId,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 403,
      code: "LEARNER_ACCESS_REQUIRED",
    });

    expect(tx.booking.create).not.toHaveBeenCalled();
  });

  test("rejects a user who does not exist", async () => {
    tx.user.findUnique.mockResolvedValue(null);

    await expect(
      createBooking({
        userId,
        slotId,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 403,
      code: "LEARNER_ACCESS_REQUIRED",
    });
  });

  test("rejects a slot that does not exist", async () => {
    tx.slot.findUnique.mockResolvedValue(null);

    await expect(
      createBooking({
        userId,
        slotId,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: "SLOT_NOT_FOUND",
    });

    expect(tx.booking.create).not.toHaveBeenCalled();
  });

  test("rejects an unpublished slot", async () => {
    tx.slot.findUnique.mockResolvedValue({
      ...slot,
      isPublished: false,
    });

    await expect(
      createBooking({
        userId,
        slotId,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "SLOT_UNAVAILABLE",
    });

    expect(tx.booking.create).not.toHaveBeenCalled();
  });

  test("rejects a slot that has already started", async () => {
    tx.slot.findUnique.mockResolvedValue({
      ...slot,
      startsAt: new Date("2026-12-02T09:00:00.000Z"),
    });

    await expect(
      createBooking({
        userId,
        slotId,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "SLOT_UNAVAILABLE",
    });

    expect(tx.booking.create).not.toHaveBeenCalled();
  });

  test("rejects a slot belonging to an inactive tutor", async () => {
    tx.slot.findUnique.mockResolvedValue({
      ...slot,
      tutorProfile: {
        user: {
          accountStatus: "disabled",
        },
      },
    });

    await expect(
      createBooking({
        userId,
        slotId,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "SLOT_UNAVAILABLE",
    });

    expect(tx.booking.create).not.toHaveBeenCalled();
  });

  test("maps the reserved-slot unique constraint to HTTP 409", async () => {
    tx.booking.create.mockRejectedValue({
      code: "P2002",
      meta: {
        target: ["slot_id"],
      },
    });

    await expect(
      createBooking({
        userId,
        slotId,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "SLOT_UNAVAILABLE",
    });

    expect(tx.notification.create).not.toHaveBeenCalled();
  });

  test("returns a dependency error when notification creation fails", async () => {
    tx.notification.create.mockRejectedValue(
      new Error("Notification database failure"),
    );

    await expect(
      createBooking({
        userId,
        slotId,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 503,
      code: "BOOKING_CREATION_UNAVAILABLE",
    });
  });

  test("returns a dependency error when the database transaction fails", async () => {
    prismaClient.$transaction.mockRejectedValue(
      new Error("Database connection failed"),
    );

    await expect(
      createBooking({
        userId,
        slotId,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 503,
      code: "BOOKING_CREATION_UNAVAILABLE",
    });
  });

  test("rejects an invalid current timestamp", async () => {
    await expect(
      createBooking({
        userId,
        slotId,
        prismaClient,
        now: new Date("invalid"),
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: "INVALID_TIMESTAMP",
    });

    expect(prismaClient.$transaction).not.toHaveBeenCalled();
  });
});


describe("listBookings", () => {
  const learnerId = "11111111-1111-4111-8111-111111111111";
  const tutorId = "22222222-2222-4222-8222-222222222222";
  const adminId = "33333333-3333-4333-8333-333333333333";
  const profileId = "44444444-4444-4444-8444-444444444444";

  const booking = {
    id: "55555555-5555-4555-8555-555555555555",
    slotId: "66666666-6666-4666-8666-666666666666",
    learnerId,
    status: "confirmed",
    cancelledAt: null,
    createdAt: new Date("2026-12-02T10:00:00.000Z"),
  };

  let prismaClient;
  let tx;
  let user;

  beforeEach(() => {
    user = {
      id: learnerId,
      accountStatus: "active",
      role: { name: "learner" },
    };

    tx = {
      user: {
        findUnique: jest.fn().mockImplementation(async () => user),
      },
      tutorProfile: {
        findUnique: jest.fn().mockResolvedValue({ id: profileId }),
      },
      booking: {
        count: jest.fn().mockResolvedValue(1),
        findMany: jest.fn().mockResolvedValue([booking]),
      },
    };

    prismaClient = {
      $transaction: jest.fn(async (callback) => callback(tx)),
    };
  });

  test("returns only the learner's bookings", async () => {
    const result = await listBookings({
      userId: learnerId,
      prismaClient,
    });

    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      id: booking.id,
      learner_id: learnerId,
      status: "confirmed",
    });

    expect(tx.booking.count).toHaveBeenCalledWith({
      where: { learnerId },
    });

    expect(tx.booking.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { learnerId },
        skip: 0,
        take: 20,
      }),
    );
  });

  test("filters learner bookings by confirmed status", async () => {
    await listBookings({
      userId: learnerId,
      status: "confirmed",
      prismaClient,
    });

    expect(tx.booking.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          learnerId,
          status: "confirmed",
        },
      }),
    );
  });

  test("applies pagination and returns the total count", async () => {
    const result = await listBookings({
      userId: learnerId,
      limit: 10,
      offset: 20,
      prismaClient,
    });

    expect(result).toMatchObject({
      limit: 10,
      offset: 20,
      total: 1,
    });

    expect(tx.booking.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 20,
        take: 10,
        orderBy: [
          { createdAt: "asc" },
          { id: "asc" },
        ],
      }),
    );
  });

  test("returns all bookings to an administrator", async () => {
    user = {
      id: adminId,
      accountStatus: "active",
      role: { name: "admin" },
    };

    await listBookings({
      userId: adminId,
      prismaClient,
    });

    expect(tx.booking.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {},
      }),
    );
  });

  test("restricts tutor bookings to the tutor's own slots", async () => {
    user = {
      id: tutorId,
      accountStatus: "active",
      role: { name: "tutor" },
    };

    await listBookings({
      userId: tutorId,
      prismaClient,
    });

    expect(tx.tutorProfile.findUnique).toHaveBeenCalledWith({
      where: { userId: tutorId },
      select: { id: true },
    });

    expect(tx.booking.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          slot: {
            tutorProfileId: profileId,
          },
        },
      }),
    );
  });

  test("rejects a tutor without a tutor profile", async () => {
    user = {
      id: tutorId,
      accountStatus: "active",
      role: { name: "tutor" },
    };

    tx.tutorProfile.findUnique.mockResolvedValue(null);

    await expect(
      listBookings({
        userId: tutorId,
        prismaClient,
      }),
    ).rejects.toMatchObject({
      statusCode: 403,
      code: "TUTOR_ACCESS_REQUIRED",
    });
  });

  test("rejects invalid pagination parameters", async () => {
    await expect(
      listBookings({
        userId: learnerId,
        limit: 101,
        prismaClient,
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: "VALIDATION_ERROR",
    });

    expect(prismaClient.$transaction).not.toHaveBeenCalled();
  });

  test("rejects an invalid booking status", async () => {
    await expect(
      listBookings({
        userId: learnerId,
        status: "unknown",
        prismaClient,
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: "VALIDATION_ERROR",
    });
  });

  test("rejects unsupported account roles", async () => {
    user = {
      id: learnerId,
      accountStatus: "active",
      role: { name: "unknown" },
    };

    await expect(
      listBookings({
        userId: learnerId,
        prismaClient,
      }),
    ).rejects.toMatchObject({
      statusCode: 403,
      code: "BOOKING_ACCESS_REQUIRED",
    });
  });
});

describe("getBooking", () => {
  const learnerId = "11111111-1111-4111-8111-111111111111";
  const tutorId = "22222222-2222-4222-8222-222222222222";
  const adminId = "33333333-3333-4333-8333-333333333333";
  const bookingId = "55555555-5555-4555-8555-555555555555";

  const booking = {
    id: bookingId,
    slotId: "66666666-6666-4666-8666-666666666666",
    learnerId,
    status: "confirmed",
    cancelledAt: null,
    createdAt: new Date("2026-12-02T10:00:00.000Z"),
    slot: {
      tutorProfile: {
        userId: tutorId,
      },
    },
  };

  let prismaClient;
  let tx;
  let user;

  beforeEach(() => {
    user = {
      id: learnerId,
      accountStatus: "active",
      role: { name: "learner" },
    };

    tx = {
      user: {
        findUnique: jest.fn().mockImplementation(async () => user),
      },
      booking: {
        findUnique: jest.fn().mockResolvedValue(booking),
      },
    };

    prismaClient = {
      $transaction: jest.fn(async (callback) => callback(tx)),
    };
  });

  test("allows the booking learner to retrieve their booking", async () => {
    const result = await getBooking({
      userId: learnerId,
      bookingId,
      prismaClient,
    });

    expect(result).toMatchObject({
      id: bookingId,
      learner_id: learnerId,
      status: "confirmed",
    });
  });

  test("allows the owning tutor to retrieve the booking", async () => {
    user = {
      id: tutorId,
      accountStatus: "active",
      role: { name: "tutor" },
    };

    const result = await getBooking({
      userId: tutorId,
      bookingId,
      prismaClient,
    });

    expect(result.id).toBe(bookingId);
  });

  test("allows an administrator to retrieve any booking", async () => {
    user = {
      id: adminId,
      accountStatus: "active",
      role: { name: "admin" },
    };

    const result = await getBooking({
      userId: adminId,
      bookingId,
      prismaClient,
    });

    expect(result.id).toBe(bookingId);
  });

  test("conceals another learner's booking with a 404", async () => {
    const anotherLearnerId = "77777777-7777-4777-8777-777777777777";

    await expect(
      getBooking({
        userId: anotherLearnerId,
        bookingId,
        prismaClient,
      }),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: "BOOKING_NOT_FOUND",
    });
  });

  test("returns 404 when the booking does not exist", async () => {
    tx.booking.findUnique.mockResolvedValue(null);

    await expect(
      getBooking({
        userId: learnerId,
        bookingId,
        prismaClient,
      }),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: "BOOKING_NOT_FOUND",
    });
  });
});

describe("cancelBooking", () => {
  const learnerId = "11111111-1111-4111-8111-111111111111";
  const bookingId = "55555555-5555-4555-8555-555555555555";
  const slotId = "66666666-6666-4666-8666-666666666666";

  const now = new Date("2026-12-02T10:00:00.000Z");

  const booking = {
    id: bookingId,
    slotId,
    learnerId,
    status: "confirmed",
    cancelledAt: null,
    createdAt: now,
    slot: {
      startsAt: new Date("2026-12-03T10:00:00.000Z"),
    },
  };

  let prismaClient;
  let tx;
  let currentBooking;

  beforeEach(() => {
    currentBooking = { ...booking };

    tx = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: learnerId,
          accountStatus: "active",
          role: { name: "learner" },
        }),
      },
      booking: {
        findUnique: jest.fn().mockImplementation(async () => currentBooking),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      notification: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };

    prismaClient = {
      $transaction: jest.fn(async (callback) => callback(tx)),
    };
  });

  test("cancels a confirmed booking and its pending reminders", async () => {
    tx.booking.findUnique
      .mockResolvedValueOnce(currentBooking)
      .mockResolvedValueOnce({
        ...booking,
        status: "cancelled",
        cancelledAt: now,
      });

    const result = await cancelBooking({
      userId: learnerId,
      bookingId,
      prismaClient,
      now,
    });

    expect(result).toMatchObject({
      id: bookingId,
      status: "cancelled",
      cancelled_at: now.toISOString(),
    });

    expect(tx.booking.updateMany).toHaveBeenCalledWith({
      where: {
        id: bookingId,
        status: "confirmed",
      },
      data: {
        status: "cancelled",
        cancelledAt: now,
      },
    });

    expect(tx.notification.updateMany).toHaveBeenCalledWith({
      where: {
        bookingId,
        status: "pending",
      },
      data: {
        status: "cancelled",
      },
    });
  });

  test("returns an already-cancelled booking without updating it again", async () => {
    currentBooking = {
      ...booking,
      status: "cancelled",
      cancelledAt: now,
    };

    const result = await cancelBooking({
      userId: learnerId,
      bookingId,
      prismaClient,
      now,
    });

    expect(result.status).toBe("cancelled");
    expect(tx.booking.updateMany).not.toHaveBeenCalled();
    expect(tx.notification.updateMany).not.toHaveBeenCalled();
  });

  test("rejects cancellation by a different learner with 404", async () => {
    const anotherLearnerId = "77777777-7777-4777-8777-777777777777";

    await expect(
      cancelBooking({
        userId: anotherLearnerId,
        bookingId,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: "BOOKING_NOT_FOUND",
    });
  });

  test("rejects cancellation of a completed booking", async () => {
    currentBooking = {
      ...booking,
      status: "completed",
    };

    await expect(
      cancelBooking({
        userId: learnerId,
        bookingId,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "BOOKING_CANNOT_BE_CANCELLED",
    });
  });

  test("rejects cancellation after the session has started", async () => {
    currentBooking = {
      ...booking,
      slot: { startsAt: new Date("2026-12-02T09:00:00.000Z") },
    };

    await expect(
      cancelBooking({
        userId: learnerId,
        bookingId,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "BOOKING_CANNOT_BE_CANCELLED",
    });
  });
  
    test("allows an administrator to cancel another learner's booking", async () => {
    const adminId = "88888888-8888-4888-8888-888888888888";

    tx.user.findUnique.mockResolvedValue({
      id: adminId,
      accountStatus: "active",
      role: { name: "admin" },
    });

    tx.booking.findUnique
      .mockResolvedValueOnce(currentBooking)
      .mockResolvedValueOnce({
        ...booking,
        status: "cancelled",
        cancelledAt: now,
      });

    const result = await cancelBooking({
      userId: adminId,
      bookingId,
      prismaClient,
      now,
    });

    expect(result.status).toBe("cancelled");
    expect(tx.booking.updateMany).toHaveBeenCalled();
    expect(tx.notification.updateMany).toHaveBeenCalled();
  });

  test("rejects cancellation by a disabled learner", async () => {
    tx.user.findUnique.mockResolvedValue({
      id: learnerId,
      accountStatus: "disabled",
      role: { name: "learner" },
    });

    await expect(
      cancelBooking({
        userId: learnerId,
        bookingId,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 403,
      code: "LEARNER_ACCESS_REQUIRED",
    });

    expect(tx.booking.findUnique).not.toHaveBeenCalled();
    expect(tx.booking.updateMany).not.toHaveBeenCalled();
  });

  test("rejects cancellation by a tutor", async () => {
    tx.user.findUnique.mockResolvedValue({
      id: learnerId,
      accountStatus: "active",
      role: { name: "tutor" },
    });

    await expect(
      cancelBooking({
        userId: learnerId,
        bookingId,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 403,
      code: "BOOKING_CANCELLATION_FORBIDDEN",
    });
  });
});
