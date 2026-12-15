
import {
  describe,
  test,
  expect,
  beforeAll,
  afterAll,
} from "@jest/globals";

import app from "../../src/app.js";
import { prisma } from "../../src/config/prisma.js";
import { env } from "../../src/config/env.js";
import { createSession } from "../../src/services/session.service.js";

describe("POST /api/bookings integration", () => {
  const learnerId = "33333333-3333-4333-8333-333333333333";
  const tutorProfileId = "44444444-4444-4444-8444-444444444444";

  let server;
  let baseUrl;
  let sessionId;
  let sessionToken;
  let csrfToken;
  let testSlotId;

  const createdBookingIds = new Set();
  const createdSlotIds = new Set();

  const authenticatedHeaders = () => ({
    "Content-Type": "application/json",
    Cookie: `booking_session=${sessionToken}`,
    Origin: env.appOrigin,
    "X-CSRF-Token": csrfToken,
  });

  beforeAll(async () => {
    // Create a real authenticated learner session.
    const result = await createSession({
      userId: learnerId,
    });

    sessionId = result.session.id;
    sessionToken = result.sessionToken;
    csrfToken = result.csrfToken;

    // Create a test slot at a time that avoids existing test data.
    const slotStart = new Date(Date.now() + 7 * 86400000);
    slotStart.setUTCHours(16, 0, 0, 0);

    const slot = await prisma.slot.create({
      data: {
        tutorProfileId,
        startsAt: slotStart,
        endsAt: new Date(slotStart.getTime() + 3600000),
        isPublished: true,
      },
    });

    testSlotId = slot.id;
    createdSlotIds.add(slot.id);

    // Start the Express application.
    server = app.listen(0, "127.0.0.1");

    await new Promise((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });

    baseUrl = `http://127.0.0.1:${server.address().port}/api/bookings`;
  });

  afterAll(async () => {
    try {
      // Delete notifications before their related bookings.
      if (createdBookingIds.size > 0) {
        await prisma.notification.deleteMany({
          where: {
            bookingId: {
              in: [...createdBookingIds],
            },
          },
        });

        await prisma.booking.deleteMany({
          where: {
            id: {
              in: [...createdBookingIds],
            },
          },
        });
      }

      // Delete the test session.
      if (sessionId) {
        await prisma.session.deleteMany({
          where: { id: sessionId },
        });
      }

      // Delete temporary test slots.
      if (createdSlotIds.size > 0) {
        await prisma.slot.deleteMany({
          where: {
            id: {
              in: [...createdSlotIds],
            },
          },
        });
      }
    } finally {
      try {
        // Close the HTTP server before disconnecting Prisma.
        if (server) {
          await new Promise((resolve, reject) => {
            server.close((error) => {
              error ? reject(error) : resolve();
            });
          });
        }
      } finally {
        await prisma.$disconnect();
      }
    }
  });

  test("rejects unauthenticated requests with 401", async () => {
    const response = await fetch(baseUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        slot_id: testSlotId,
      }),
    });

    expect(response.status).toBe(401);

    const body = await response.json();

    expect(body.error.code).toBe("UNAUTHENTICATED");
  });

  test("rejects an invalid CSRF token with 403", async () => {
    const response = await fetch(baseUrl, {
      method: "POST",
      headers: {
        ...authenticatedHeaders(),
        "X-CSRF-Token": "invalid-token",
      },
      body: JSON.stringify({
        slot_id: testSlotId,
      }),
    });

    expect(response.status).toBe(403);

    const body = await response.json();

    expect(body.error.code).toBe("CSRF_VALIDATION_FAILED");
  });

  test("rejects an untrusted Origin with 403", async () => {
    const response = await fetch(baseUrl, {
      method: "POST",
      headers: {
        ...authenticatedHeaders(),
        Origin: "https://untrusted.example",
      },
      body: JSON.stringify({
        slot_id: testSlotId,
      }),
    });

    expect(response.status).toBe(403);

    const body = await response.json();

    expect(body.error.code).toBe("CSRF_VALIDATION_FAILED");
  });

  test("rejects unexpected request properties with 400", async () => {
    const response = await fetch(baseUrl, {
      method: "POST",
      headers: authenticatedHeaders(),
      body: JSON.stringify({
        slot_id: testSlotId,
        learner_id: "99999999-9999-4999-8999-999999999999",
      }),
    });

    expect(response.status).toBe(400);

    const body = await response.json();

    expect(body.error.code).toBe("VALIDATION_ERROR");
  });

  test("creates a booking and reminder for an authenticated learner", async () => {
    const response = await fetch(baseUrl, {
      method: "POST",
      headers: authenticatedHeaders(),
      body: JSON.stringify({
        slot_id: testSlotId,
      }),
    });

    const body = await response.json();

    expect(response.status).toBe(201);

    expect(body).toMatchObject({
      slot_id: testSlotId,
      learner_id: learnerId,
      status: "confirmed",
      cancelled_at: null,
    });

    expect(body.id).toBeDefined();
    expect(body.created_at).toBeDefined();

    expect(response.headers.get("location"))
      .toBe(`/api/bookings/${body.id}`);

    expect(response.headers.get("cache-control"))
      .toBe("no-store");

    createdBookingIds.add(body.id);

    // Confirm the reminder was persisted in PostgreSQL.
    const notification = await prisma.notification.findUnique({
      where: {
        bookingId_recipientId_type_channel: {
          bookingId: body.id,
          recipientId: learnerId,
          type: "session_reminder",
          channel: "email",
        },
      },
    });

    expect(notification).not.toBeNull();
    expect(notification.status).toBe("pending");
  });

  test("rejects a second booking for the same slot with 409", async () => {
    const response = await fetch(baseUrl, {
      method: "POST",
      headers: authenticatedHeaders(),
      body: JSON.stringify({
        slot_id: testSlotId,
      }),
    });

    expect(response.status).toBe(409);

    const body = await response.json();

    expect(body.error.code).toBe("SLOT_UNAVAILABLE");
  });

  test("returns Cache-Control no-store for booking creation", async () => {
    // Create another independent slot.
    const anotherSlot = await prisma.slot.create({
      data: {
        tutorProfileId,
        startsAt: new Date(Date.now() + 9 * 86400000),
        endsAt: new Date(Date.now() + 9 * 86400000 + 3600000),
        isPublished: true,
      },
    });

    createdSlotIds.add(anotherSlot.id);

    const response = await fetch(baseUrl, {
      method: "POST",
      headers: authenticatedHeaders(),
      body: JSON.stringify({
        slot_id: anotherSlot.id,
      }),
    });

    const body = await response.json();

    expect(response.status).toBe(201);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("location"))
      .toBe(`/api/bookings/${body.id}`);

    createdBookingIds.add(body.id);
  });

  test("cancels a booking, cancels its reminder, and supports repeated cancellation", async () => {
    // Create a fresh slot.
    const slot = await prisma.slot.create({
      data: {
        tutorProfileId,
        startsAt: new Date(Date.now() + 10 * 86400000),
        endsAt: new Date(Date.now() + 10 * 86400000 + 3600000),
        isPublished: true,
      },
    });

    createdSlotIds.add(slot.id);

    // Create a booking.
    const createResponse = await fetch(baseUrl, {
      method: "POST",
      headers: authenticatedHeaders(),
      body: JSON.stringify({
        slot_id: slot.id,
      }),
    });

    expect(createResponse.status).toBe(201);

    const createdBooking = await createResponse.json();
    createdBookingIds.add(createdBooking.id);

    // Confirm the reminder exists.
    const reminder = await prisma.notification.findUnique({
      where: {
        bookingId_recipientId_type_channel: {
          bookingId: createdBooking.id,
          recipientId: learnerId,
          type: "session_reminder",
          channel: "email",
        },
      },
    });

    expect(reminder).not.toBeNull();
    expect(reminder.status).toBe("pending");

    // Cancel the booking.
    const cancelResponse = await fetch(
  `${baseUrl}/${createdBooking.id}/cancellation`,
  {
    method: "PUT",
    headers: {
      Cookie: `booking_session=${sessionToken}`,
      Origin: env.appOrigin,
      "X-CSRF-Token": csrfToken,
    },
  },
);

    expect(cancelResponse.status).toBe(200);

    const cancelledBooking = await cancelResponse.json();

    expect(cancelledBooking).toMatchObject({
      id: createdBooking.id,
      status: "cancelled",
      slot_id: slot.id,
      learner_id: learnerId,
    });

    expect(cancelledBooking.cancelled_at).not.toBeNull();

    expect(cancelResponse.headers.get("cache-control"))
      .toBe("no-store");

    // Verify that the pending reminder was cancelled.
    const cancelledReminder = await prisma.notification.findUnique({
      where: {
        bookingId_recipientId_type_channel: {
          bookingId: createdBooking.id,
          recipientId: learnerId,
          type: "session_reminder",
          channel: "email",
        },
      },
    });

    expect(cancelledReminder).not.toBeNull();
    expect(cancelledReminder.status).toBe("cancelled");

    // Repeat cancellation: it should remain idempotent.
    const repeatedResponse = await fetch(
  `${baseUrl}/${createdBooking.id}/cancellation`,
  {
    method: "PUT",
    headers: {
      Cookie: `booking_session=${sessionToken}`,
      Origin: env.appOrigin,
      "X-CSRF-Token": csrfToken,
    },
  },
);

    expect(repeatedResponse.status).toBe(200);

    const repeatedBooking = await repeatedResponse.json();

    expect(repeatedBooking).toEqual(cancelledBooking);
  });
});
