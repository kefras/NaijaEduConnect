
import {
  describe,
  test,
  expect,
  jest,
  beforeEach,
} from "@jest/globals";

import {
  createSlot,
  updateSlot,
  deleteSlot,
} from "../../src/services/slot.service.js";

describe("createSlot", () => {
  let prismaClient;
  let tx;

  const now = new Date("2026-12-02T10:00:00.000Z");

  const userId = "11111111-1111-4111-8111-111111111111";

  const tutorProfile = {
    id: "44444444-4444-4444-8444-444444444444",
    user: {
      accountStatus: "active",
      role: {
        name: "tutor",
      },
    },
  };

  const startsAt = new Date("2026-12-03T10:00:00.000Z");
  const endsAt = new Date("2026-12-03T11:00:00.000Z");

  const createdSlot = {
    id: "66666666-6666-4666-8666-666666666666",
    tutorProfileId: tutorProfile.id,
    startsAt,
    endsAt,
    isPublished: true,
  };

  beforeEach(() => {
    tx = {
      tutorProfile: {
        findUnique: jest.fn().mockResolvedValue(tutorProfile),
      },
      slot: {
        create: jest.fn().mockResolvedValue(createdSlot),
      },
    };

    prismaClient = {
      $transaction: jest.fn(async (callback) => callback(tx)),
    };
  });

  test("creates a slot for an active tutor", async () => {
    const result = await createSlot({
      userId,
      startsAt,
      endsAt,
      isPublished: true,
      prismaClient,
      now,
    });

    expect(result).toEqual({
      id: createdSlot.id,
      tutor_profile_id: tutorProfile.id,
      starts_at: startsAt.toISOString(),
      ends_at: endsAt.toISOString(),
      is_published: true,
    });

    expect(tx.tutorProfile.findUnique).toHaveBeenCalledWith({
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

    expect(tx.slot.create).toHaveBeenCalledWith({
      data: {
        tutorProfileId: tutorProfile.id,
        startsAt,
        endsAt,
        isPublished: true,
      },
      select: {
        id: true,
        tutorProfileId: true,
        startsAt: true,
        endsAt: true,
        isPublished: true,
      },
    });
  });

  test("creates an unpublished slot when isPublished is false", async () => {
    tx.slot.create.mockResolvedValue({
      ...createdSlot,
      isPublished: false,
    });

    const result = await createSlot({
      userId,
      startsAt,
      endsAt,
      isPublished: false,
      prismaClient,
      now,
    });

    expect(result.is_published).toBe(false);
  });

  test("rejects a missing user ID", async () => {
    await expect(
      createSlot({
        userId: "",
        startsAt,
        endsAt,
        isPublished: true,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 401,
      code: "UNAUTHENTICATED",
    });

    expect(prismaClient.$transaction).not.toHaveBeenCalled();
  });

  test("rejects a user without a tutor profile", async () => {
    tx.tutorProfile.findUnique.mockResolvedValue(null);

    await expect(
      createSlot({
        userId,
        startsAt,
        endsAt,
        isPublished: true,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 403,
      code: "TUTOR_ACCESS_REQUIRED",
    });

    expect(tx.slot.create).not.toHaveBeenCalled();
  });

  test("rejects a user whose role is not tutor", async () => {
    tx.tutorProfile.findUnique.mockResolvedValue({
      ...tutorProfile,
      user: {
        ...tutorProfile.user,
        role: { name: "learner" },
      },
    });

    await expect(
      createSlot({
        userId,
        startsAt,
        endsAt,
        isPublished: true,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 403,
      code: "TUTOR_ACCESS_REQUIRED",
    });

    expect(tx.slot.create).not.toHaveBeenCalled();
  });

  test("rejects a disabled tutor account", async () => {
    tx.tutorProfile.findUnique.mockResolvedValue({
      ...tutorProfile,
      user: {
        ...tutorProfile.user,
        accountStatus: "disabled",
      },
    });

    await expect(
      createSlot({
        userId,
        startsAt,
        endsAt,
        isPublished: true,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 403,
      code: "TUTOR_ACCESS_REQUIRED",
    });
  });

  test("rejects a slot that starts in the past", async () => {
    await expect(
      createSlot({
        userId,
        startsAt: new Date("2026-12-02T09:00:00.000Z"),
        endsAt,
        isPublished: true,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: "VALIDATION_ERROR",
    });

    expect(prismaClient.$transaction).not.toHaveBeenCalled();
  });

  test("rejects an end time earlier than the start time", async () => {
    await expect(
      createSlot({
        userId,
        startsAt,
        endsAt: new Date("2026-12-03T09:00:00.000Z"),
        isPublished: true,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: "VALIDATION_ERROR",
    });

    expect(prismaClient.$transaction).not.toHaveBeenCalled();
  });

  test("rejects equal start and end times", async () => {
    await expect(
      createSlot({
        userId,
        startsAt,
        endsAt: startsAt,
        isPublished: true,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: "VALIDATION_ERROR",
    });
  });

  test("rejects an invalid publication value", async () => {
    await expect(
      createSlot({
        userId,
        startsAt,
        endsAt,
        isPublished: "true",
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: "VALIDATION_ERROR",
    });
  });

  test("rejects an invalid current timestamp", async () => {
    await expect(
      createSlot({
        userId,
        startsAt,
        endsAt,
        isPublished: true,
        prismaClient,
        now: new Date("invalid"),
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: "INVALID_TIMESTAMP",
    });
  });

  test("maps PostgreSQL overlap errors to HTTP 409", async () => {
    tx.slot.create.mockRejectedValue({
      code: "23P01",
    });

    await expect(
      createSlot({
        userId,
        startsAt,
        endsAt,
        isPublished: true,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "SLOT_OVERLAP",
    });
  });

  test("returns a dependency error when the database fails", async () => {
    prismaClient.$transaction.mockRejectedValue(
      new Error("Database connection failed"),
    );

    await expect(
      createSlot({
        userId,
        startsAt,
        endsAt,
        isPublished: true,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 503,
      code: "SLOT_CREATION_UNAVAILABLE",
    });
  });
});


describe("updateSlot", () => {
  let prismaClient;
  let tx;

  const now = new Date("2026-12-02T10:00:00.000Z");
  const userId = "11111111-1111-4111-8111-111111111111";
  const slotId = "66666666-6666-4666-8666-666666666666";

  const tutorProfile = {
    id: "44444444-4444-4444-8444-444444444444",
    user: {
      accountStatus: "active",
      role: { name: "tutor" },
    },
  };

  const startsAt = new Date("2026-12-04T10:00:00.000Z");
  const endsAt = new Date("2026-12-04T11:00:00.000Z");

  const existingSlot = {
    id: slotId,
    tutorProfileId: tutorProfile.id,
    startsAt: new Date("2026-12-03T10:00:00.000Z"),
    endsAt: new Date("2026-12-03T11:00:00.000Z"),
    isPublished: true,
  };

  const updatedSlot = {
    ...existingSlot,
    startsAt,
    endsAt,
    isPublished: false,
  };

  beforeEach(() => {
    tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ id: slotId }]),
      tutorProfile: {
        findUnique: jest.fn().mockResolvedValue(tutorProfile),
      },
      slot: {
        findUnique: jest.fn().mockResolvedValue(existingSlot),
        update: jest.fn().mockResolvedValue(updatedSlot),
      },
      booking: {
        count: jest.fn().mockResolvedValue(0),
      },
    };

    prismaClient = {
      $transaction: jest.fn(async (callback) => callback(tx)),
    };
  });

  test("updates an unused slot belonging to the tutor", async () => {
    const result = await updateSlot({
      userId,
      slotId,
      startsAt,
      endsAt,
      isPublished: false,
      prismaClient,
      now,
    });

    expect(result).toEqual({
      id: slotId,
      tutor_profile_id: tutorProfile.id,
      starts_at: startsAt.toISOString(),
      ends_at: endsAt.toISOString(),
      is_published: false,
    });

    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);

    expect(tx.booking.count).toHaveBeenCalledWith({
      where: {
        slotId,
        status: { in: ["confirmed", "completed"] },
      },
    });

    expect(tx.slot.update).toHaveBeenCalledWith({
      where: { id: slotId },
      data: {
        startsAt,
        endsAt,
        isPublished: false,
      },
      select: {
        id: true,
        tutorProfileId: true,
        startsAt: true,
        endsAt: true,
        isPublished: true,
      },
    });
  });

  test("rejects a slot belonging to another tutor", async () => {
    tx.slot.findUnique.mockResolvedValue({
      ...existingSlot,
      tutorProfileId: "55555555-5555-4555-8555-555555555555",
    });

    await expect(
      updateSlot({
        userId,
        slotId,
        startsAt,
        endsAt,
        isPublished: true,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: "SLOT_NOT_FOUND",
    });

    expect(tx.slot.update).not.toHaveBeenCalled();
  });

  test("rejects a slot with confirmed or completed bookings", async () => {
    tx.booking.count.mockResolvedValue(1);

    await expect(
      updateSlot({
        userId,
        slotId,
        startsAt,
        endsAt,
        isPublished: true,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "SLOT_HAS_BOOKINGS",
    });

    expect(tx.slot.update).not.toHaveBeenCalled();
  });

  test("maps overlapping slot updates to HTTP 409", async () => {
    tx.slot.update.mockRejectedValue({ code: "23P01" });

    await expect(
      updateSlot({
        userId,
        slotId,
        startsAt,
        endsAt,
        isPublished: true,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "SLOT_OVERLAP",
    });
  });

  test("rejects invalid slot timestamps", async () => {
    await expect(
      updateSlot({
        userId,
        slotId,
        startsAt: new Date("invalid"),
        endsAt,
        isPublished: true,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: "VALIDATION_ERROR",
    });

    expect(prismaClient.$transaction).not.toHaveBeenCalled();
  });


test("rejects updating a slot when the tutor account is disabled", async () => {
  tx.tutorProfile.findUnique.mockResolvedValue({
    ...tutorProfile,
    user: {
      ...tutorProfile.user,
      accountStatus: "disabled",
    },
  });

  await expect(
    updateSlot({
      userId,
      slotId,
      startsAt,
      endsAt,
      isPublished: true,
      prismaClient,
      now,
    }),
  ).rejects.toMatchObject({
    statusCode: 403,
    code: "TUTOR_ACCESS_REQUIRED",
  });

  expect(tx.slot.update).not.toHaveBeenCalled();
});

});

describe("deleteSlot", () => {
  let prismaClient;
  let tx;

  const now = new Date("2026-12-02T10:00:00.000Z");
  const userId = "11111111-1111-4111-8111-111111111111";
  const slotId = "66666666-6666-4666-8666-666666666666";

  const tutorProfile = {
    id: "44444444-4444-4444-8444-444444444444",
    user: {
      accountStatus: "active",
      role: { name: "tutor" },
    },
  };

  const existingSlot = {
    id: slotId,
    tutorProfileId: tutorProfile.id,
    startsAt: new Date("2026-12-03T10:00:00.000Z"),
    endsAt: new Date("2026-12-03T11:00:00.000Z"),
    isPublished: true,
  };

  beforeEach(() => {
    tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ id: slotId }]),
      tutorProfile: {
        findUnique: jest.fn().mockResolvedValue(tutorProfile),
      },
      slot: {
        findUnique: jest.fn().mockResolvedValue(existingSlot),
        delete: jest.fn().mockResolvedValue(existingSlot),
      },
      booking: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
    };

    prismaClient = {
      $transaction: jest.fn(async (callback) => callback(tx)),
    };
  });

  test("deletes an unused future slot belonging to the tutor", async () => {
    const result = await deleteSlot({
      userId,
      slotId,
      prismaClient,
      now,
    });

    expect(result).toBeUndefined();
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);

    expect(tx.booking.findFirst).toHaveBeenCalledWith({
      where: { slotId },
      select: { id: true },
    });

    expect(tx.slot.delete).toHaveBeenCalledWith({
      where: { id: slotId },
    });
  });

  test("rejects a slot belonging to another tutor", async () => {
    tx.slot.findUnique.mockResolvedValue({
      ...existingSlot,
      tutorProfileId: "55555555-5555-4555-8555-555555555555",
    });

    await expect(
      deleteSlot({
        userId,
        slotId,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: "SLOT_NOT_FOUND",
    });

    expect(tx.slot.delete).not.toHaveBeenCalled();
  });

  test("rejects deletion of a slot that has already started", async () => {
    tx.slot.findUnique.mockResolvedValue({
      ...existingSlot,
      startsAt: new Date("2026-12-02T09:00:00.000Z"),
    });

    await expect(
      deleteSlot({
        userId,
        slotId,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "SLOT_CANNOT_BE_DELETED",
    });

    expect(tx.slot.delete).not.toHaveBeenCalled();
  });

  test("rejects deletion when booking history exists", async () => {
    tx.booking.findFirst.mockResolvedValue({
      id: "77777777-7777-4777-8777-777777777777",
    });

    await expect(
      deleteSlot({
        userId,
        slotId,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "SLOT_HAS_BOOKING_HISTORY",
    });

    expect(tx.slot.delete).not.toHaveBeenCalled();
  });

  test("returns a dependency error when deletion fails", async () => {
    prismaClient.$transaction.mockRejectedValue(
      new Error("Database connection failed"),
    );

    await expect(
      deleteSlot({
        userId,
        slotId,
        prismaClient,
        now,
      }),
    ).rejects.toMatchObject({
      statusCode: 503,
      code: "SLOT_DELETION_UNAVAILABLE",
    });
  });


test("rejects deleting a slot when the tutor account is disabled", async () => {
  tx.tutorProfile.findUnique.mockResolvedValue({
    ...tutorProfile,
    user: {
      ...tutorProfile.user,
      accountStatus: "disabled",
    },
  });

  await expect(
    deleteSlot({
      userId,
      slotId,
      prismaClient,
      now,
    }),
  ).rejects.toMatchObject({
    statusCode: 403,
    code: "TUTOR_ACCESS_REQUIRED",
  });

  expect(tx.slot.delete).not.toHaveBeenCalled();
});

});
