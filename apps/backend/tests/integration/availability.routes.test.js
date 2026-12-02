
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

describe("POST /api/availability integration", () => {
  const userId = "11111111-1111-4111-8111-111111111111";

  let server;
  let baseUrl;
  let sessionId;
  let sessionToken;
  let csrfToken;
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

  beforeAll(async () => {
    const result = await createSession({ userId });

    sessionId = result.session.id;
    sessionToken = result.sessionToken;
    csrfToken = result.csrfToken;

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
    } finally {
      try {
        if (server) {
          await new Promise((resolve, reject) => {
            server.close((error) => error ? reject(error) : resolve());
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
      `/api/availability/${[...createdSlotIds][0]}`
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
});
