
/**
 * Availability API
 *
 * Centralises frontend requests related to tutor availability.
 */

const AVAILABILITY_ENDPOINT = "/api/availability";
const MY_AVAILABILITY_ENDPOINT = "/api/users/me/availability";

async function readResponse(response) {
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      data.error?.message || "The availability request failed.",
    );
  }

  return data;
}

function getCsrfToken() {
  const cookie = document.cookie
    .split("; ")
    .find((item) => item.startsWith("booking_csrf="));

  return cookie
    ? decodeURIComponent(cookie.substring("booking_csrf=".length))
    : null;
}

function getCsrfHeaders() {
  const csrfToken = getCsrfToken();

  if (!csrfToken) {
    throw new Error(
      "Your security token is missing. Please refresh and try again.",
    );
  }

  return {
    Accept: "application/json",
    "Content-Type": "application/json",
    "X-CSRF-Token": csrfToken,
  };
}

/**
 * Public availability search for learners.
 */
export async function searchAvailability({
  subject,
  courseId,
  courseType,
  signal,
} = {}) {
  const params = new URLSearchParams();

  if (subject?.trim()) {
    params.set("subject", subject.trim());
  }

  if (courseId) {
    params.set("course_id", courseId);
  }

  if (courseType) {
    params.set("course_type", courseType);
  }

  const response = await fetch(
    `${AVAILABILITY_ENDPOINT}?${params.toString()}`,
    {
      method: "GET",
      headers: {
        Accept: "application/json",
      },
      signal,
    },
  );

  return readResponse(response);
}

/**
 * Retrieve the authenticated tutor's availability slots.
 */
export async function getMyAvailability({
  limit = 100,
  offset = 0,
} = {}) {
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  });

  const response = await fetch(
    `${MY_AVAILABILITY_ENDPOINT}?${params.toString()}`,
    {
      method: "GET",
      credentials: "include",
      headers: {
        Accept: "application/json",
      },
    },
  );

  return readResponse(response);
}

/**
 * Create a tutor availability slot.
 */
export async function createAvailability({
  starts_at,
  ends_at,
  is_published = true,
}) {
  const response = await fetch(AVAILABILITY_ENDPOINT, {
    method: "POST",
    credentials: "include",
    headers: getCsrfHeaders(),
    body: JSON.stringify({
      starts_at,
      ends_at,
      is_published,
    }),
  });

  return readResponse(response);
}

/**
 * Update an existing tutor availability slot.
 */
export async function updateAvailability(
  slotId,
  {
    starts_at,
    ends_at,
    is_published,
  },
) {
  const response = await fetch(
    `${AVAILABILITY_ENDPOINT}/${encodeURIComponent(slotId)}`,
    {
      method: "PUT",
      credentials: "include",
      headers: getCsrfHeaders(),
      body: JSON.stringify({
        starts_at,
        ends_at,
        is_published,
      }),
    },
  );

  return readResponse(response);
}

/**
 * Delete an eligible tutor availability slot.
 */
export async function deleteAvailability(slotId) {
  const response = await fetch(
    `${AVAILABILITY_ENDPOINT}/${encodeURIComponent(slotId)}`,
    {
      method: "DELETE",
      credentials: "include",
      headers: getCsrfHeaders(),
    },
  );

  if (response.status === 204) {
    return null;
  }

  return readResponse(response);
}
