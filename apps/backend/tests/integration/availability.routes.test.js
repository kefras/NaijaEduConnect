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

describe("Availability routes integration", () => {
  const userId = "11111111-1111-4111-8111-111111111111";
  const learnerUserId = "33333333-3333-4333-8333-333333333333";

  let server;
  let baseUrl;
  let sessionId;
  let sessionToken;
  let csrfToken;
  let learnerSessionId;
  let learnerSessionToken;
  let learnerCsrfToken;
  let createdLocation;

  const createdSlotIds = new Set();

  const validBody = {
    starts_at: new Date(Date.now() + 14 * 86400000).toISOString(),
    ends_at: new Date(Date.now() + 14 * 86400000 + 3600000).toISOString(),
    is_published: true,
  };

  const authenticatedHeaders = () => ({
    "Content-Type": "application/json",
    Cookie: `booking_session=${sessionToken}`,
    Origin: env.appOrigin,
    "X-CSRF-Token": csrfToken,
  });

  const learnerHeaders = () => ({
    "Content-Type": "application/json",
    Cookie: `booking_session=${learnerSessionToken}`,
    Origin: env.appOrigin,
    "X-CSRF-Token": learnerCsrfToken,
  });

  const createTestSlot = async (daysAhead = 20) => {
    const startsAt = new Date(Date.now() + daysAhead * 86400000);

    const response = await fetch(baseUrl, {
      method: "POST",
      headers: authenticatedHeaders(),
      body: JSON.stringify({
        starts_at: startsAt.toISOString(),
        ends_at: new Date(startsAt.getTime() + 3600000).toISOString(),
        is_published: true,
      }),
    });

    expect(response.status).toBe(201);

    const slot = await response.json();
    createdSlotIds.add(slot.id);

    return slot;
  };

  const ownAvailabilityUrl = () =>
    baseUrl.replace("/api/availability", "/api/users/me/availability");

  beforeAll(async () => {
    const result = await createSession({ userId });

    sessionId = result.session.id;
    sessionToken = result.sessionToken;
    csrfToken = result.csrfToken;

    const learnerResult = await createSession({
      userId: learnerUserId,
    });

    learnerSessionId = learnerResult.session.id;
    learnerSessionToken = learnerResult.sessionToken;
    learnerCsrfToken = learnerResult.csrfToken;

    server = app.listen(0, "127.0.0.1");

    await new Promise((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });

    baseUrl = `http://127.0.0.1:${server.address().port}/api/availability`;
  });

  afterAll(async () => {
    try {
      if (createdSlotIds.size > 0) {
        await prisma.slot.deleteMany({
          where: {
            id: { in: [...createdSlotIds] },
          },
        });
      }

      if (sessionId) {
        await prisma.session.deleteMany({
          where: { id: sessionId },
        });
      }

      if (learnerSessionId) {
        await prisma.session.deleteMany({
          where: { id: learnerSessionId },
        });
      }
    } finally {
      try {
        if (server) {
          await new Promise((resolve, reject) => {
            server.close((error) =>
              error ? reject(error) : resolve(),
            );
          });
        }
      } finally {
        await prisma.$disconnect();
      }
    }
  });

  // ==========================================
  // POST /api/availability
  // ==========================================

  test("rejects unauthenticated requests with 401", async () => {
    const response = await fetch(baseUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(validBody),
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
      body: JSON.stringify(validBody),
    });

    expect(response.status).toBe(403);
    expect((await response.json()).error.code)
      .toBe("CSRF_VALIDATION_FAILED");
  });

  test("rejects an untrusted Origin with 403", async () => {
    const response = await fetch(baseUrl, {
      method: "POST",
      headers: {
        ...authenticatedHeaders(),
        Origin: "https://untrusted.example",
      },
      body: JSON.stringify(validBody),
    });

    expect(response.status).toBe(403);
    expect((await response.json()).error.code)
      .toBe("CSRF_VALIDATION_FAILED");
  });

  test("rejects unexpected request properties with 400", async () => {
    const response = await fetch(baseUrl, {
      method: "POST",
      headers: authenticatedHeaders(),
      body: JSON.stringify({
        ...validBody,
        unexpected_field: "not allowed",
      }),
    });

    expect(response.status).toBe(400);
    expect((await response.json()).error.code)
      .toBe("VALIDATION_ERROR");
  });

  test("creates a slot for an authenticated tutor with 201", async () => {
    const response = await fetch(baseUrl, {
      method: "POST",
      headers: authenticatedHeaders(),
      body: JSON.stringify(validBody),
    });

    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.id).toBeDefined();
    expect(body.tutor_profile_id)
      .toBe("44444444-4444-4444-8444-444444444444");

    createdSlotIds.add(body.id);
    createdLocation = response.headers.get("location");
  });

  test("returns the correct Location header", async () => {
    expect(createdLocation).toBe(
      `/api/availability/${[...createdSlotIds][0]}`,
    );
  });

  test("returns Cache-Control no-store for slot creation", async () => {
    const body = {
      starts_at: new Date(Date.now() + 15 * 86400000).toISOString(),
      ends_at: new Date(Date.now() + 15 * 86400000 + 3600000).toISOString(),
      is_published: false,
    };

    const response = await fetch(baseUrl, {
      method: "POST",
      headers: authenticatedHeaders(),
      body: JSON.stringify(body),
    });

    const result = await response.json();

    expect(response.status).toBe(201);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("location"))
      .toBe(`/api/availability/${result.id}`);

    createdSlotIds.add(result.id);
  });

  // ==========================================
  // PUT /api/availability/:slot_id
  // ==========================================

  describe("PUT /api/availability/:slot_id", () => {
    test("updates a slot for its authenticated tutor with 200", async () => {
      const slot = await createTestSlot(20);

      const newStart = new Date(Date.now() + 25 * 86400000);

      const response = await fetch(`${baseUrl}/${slot.id}`, {
        method: "PUT",
        headers: authenticatedHeaders(),
        body: JSON.stringify({
          starts_at: newStart.toISOString(),
          ends_at: new Date(newStart.getTime() + 7200000).toISOString(),
          is_published: false,
        }),
      });

      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.id).toBe(slot.id);
      expect(body.is_published).toBe(false);
      expect(new Date(body.starts_at).toISOString())
        .toBe(newStart.toISOString());
    });

    test("rejects unauthenticated update requests with 401", async () => {
      const response = await fetch(
        `${baseUrl}/11111111-1111-4111-8111-111111111111`,
        { method: "PUT" },
      );

      expect(response.status).toBe(401);
    });

    test("rejects an invalid CSRF token with 403", async () => {
      const slot = await createTestSlot(21);

      const response = await fetch(`${baseUrl}/${slot.id}`, {
        method: "PUT",
        headers: {
          ...authenticatedHeaders(),
          "X-CSRF-Token": "invalid-token",
        },
        body: JSON.stringify({
          starts_at: new Date(Date.now() + 30 * 86400000).toISOString(),
          ends_at: new Date(Date.now() + 30 * 86400000 + 3600000).toISOString(),
          is_published: true,
        }),
      });

      expect(response.status).toBe(403);
    });

    test("rejects unexpected properties with 400", async () => {
      const slot = await createTestSlot(22);

      const response = await fetch(`${baseUrl}/${slot.id}`, {
        method: "PUT",
        headers: authenticatedHeaders(),
        body: JSON.stringify({
          starts_at: new Date(Date.now() + 31 * 86400000).toISOString(),
          ends_at: new Date(Date.now() + 31 * 86400000 + 3600000).toISOString(),
          is_published: true,
          unexpected_field: "not allowed",
        }),
      });

      expect(response.status).toBe(400);
      expect((await response.json()).error.code)
        .toBe("VALIDATION_ERROR");
    });
  });

  // ==========================================
  // DELETE /api/availability/:slot_id
  // ==========================================

  describe("DELETE /api/availability/:slot_id", () => {
    test("deletes an unused future slot with 204", async () => {
      const slot = await createTestSlot(23);

      const response = await fetch(`${baseUrl}/${slot.id}`, {
        method: "DELETE",
        headers: authenticatedHeaders(),
      });

      expect(response.status).toBe(204);

      const deletedSlot = await prisma.slot.findUnique({
        where: { id: slot.id },
      });

      expect(deletedSlot).toBeNull();
      createdSlotIds.delete(slot.id);
    });

    test("rejects unauthenticated deletion requests with 401", async () => {
      const response = await fetch(
        `${baseUrl}/11111111-1111-4111-8111-111111111111`,
        { method: "DELETE" },
      );

      expect(response.status).toBe(401);
    });

    test("rejects an invalid CSRF token with 403", async () => {
      const slot = await createTestSlot(24);

      const response = await fetch(`${baseUrl}/${slot.id}`, {
        method: "DELETE",
        headers: {
          Cookie: `booking_session=${sessionToken}`,
          Origin: env.appOrigin,
          "X-CSRF-Token": "invalid-token",
        },
      });

      expect(response.status).toBe(403);
    });

    test("rejects a DELETE request containing a body with 400", async () => {
      const slot = await createTestSlot(27);

      const response = await fetch(`${baseUrl}/${slot.id}`, {
        method: "DELETE",
        headers: authenticatedHeaders(),
        body: JSON.stringify({
          unexpected_field: true,
        }),
      });

      expect(response.status).toBe(400);
    });
  });

  // ==========================================
  // GET /api/users/me/availability
  // ==========================================

  describe("GET /api/users/me/availability", () => {
    test("returns the authenticated tutor's own availability", async () => {
      const slot = await createTestSlot(30);

      const response = await fetch(ownAvailabilityUrl(), {
        headers: authenticatedHeaders(),
      });

      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store");

      const body = await response.json();

      expect(body).toMatchObject({ limit: 20, offset: 0 });
      expect(body.items).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: slot.id,
            tutor_profile_id: "44444444-4444-4444-8444-444444444444",
          }),
        ]),
      );

      expect(body.total).toBeGreaterThanOrEqual(1);
    });

    test("rejects an unauthenticated request with 401", async () => {
      const response = await fetch(ownAvailabilityUrl());
      expect(response.status).toBe(401);
    });

    test("rejects a learner account with 403", async () => {
      const response = await fetch(ownAvailabilityUrl(), {
        headers: learnerHeaders(),
      });

      expect(response.status).toBe(403);
      expect((await response.json()).error.code)
        .toBe("ROLE_ACCESS_DENIED");
    });
  });

  // ==========================================
  // GET /api/availability/:slot_id
  // ==========================================

  describe("GET /api/availability/:slot_id", () => {
    test("allows the owning tutor to retrieve their slot", async () => {
      const slot = await createTestSlot(31);

      const response = await fetch(`${baseUrl}/${slot.id}`, {
        headers: authenticatedHeaders(),
      });

      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store");

      const body = await response.json();

      expect(body).toMatchObject({
        id: slot.id,
        tutor_profile_id: "44444444-4444-4444-8444-444444444444",
        is_published: true,
      });
    });

    test("returns 404 when a learner tries to retrieve a tutor's slot", async () => {
      const slot = await createTestSlot(32);

      const response = await fetch(`${baseUrl}/${slot.id}`, {
        headers: learnerHeaders(),
      });

      expect(response.status).toBe(404);
      expect((await response.json()).error.code).toBe("SLOT_NOT_FOUND");
    });

    test("returns 404 for a slot that does not exist", async () => {
      const response = await fetch(
        `${baseUrl}/99999999-9999-4999-8999-999999999999`,
        { headers: authenticatedHeaders() },
      );

      expect(response.status).toBe(404);
    });

    test("rejects an unauthenticated request with 401", async () => {
      const response = await fetch(
        `${baseUrl}/99999999-9999-4999-8999-999999999999`,
      );

      expect(response.status).toBe(401);
    });
  });

  // ==========================================
  // GET /api/availability?subject=
  // ==========================================

  describe("GET /api/availability subject search", () => {
    test("finds available slots using a partial, case-insensitive subject", async () => {
      const slot = await createTestSlot(35);

      // Read the actual subject assigned to the test tutor.
      const tutorProfile = await prisma.tutorProfile.findUnique({
        where: {
          id: "44444444-4444-4444-8444-444444444444",
        },
        select: {
          subject: true,
        },
      });

      expect(tutorProfile).not.toBeNull();
      expect(tutorProfile.subject).toBeTruthy();

      const subject = tutorProfile.subject.trim();
      const searchTerm = subject
        .slice(0, Math.min(4, subject.length))
        .toLowerCase();

      const response = await fetch(
        `${baseUrl}?subject=${encodeURIComponent(searchTerm)}`,
      );

      expect(response.status).toBe(200);

      const body = await response.json();

      expect(body.items).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: slot.id,
          }),
        ]),
      );

      expect(body.total).toBeGreaterThanOrEqual(1);

      const matchingSlot = body.items.find(
        (item) => item.id === slot.id,
      );

      expect(matchingSlot.tutor.subject).toBe(tutorProfile.subject);
    });

    test("returns no results when no tutor subject matches", async () => {
      const response = await fetch(
        `${baseUrl}?subject=zzznomatchsubject999`,
      );

      expect(response.status).toBe(200);

      const body = await response.json();

      expect(body.items).toHaveLength(0);
      expect(body.total).toBe(0);
    });
  });
});