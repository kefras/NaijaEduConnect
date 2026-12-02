
import {
  describe,
  test,
  expect,
  jest,
  beforeEach,
} from "@jest/globals";

import { createSlot } from "../../src/services/slot.service.js";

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
