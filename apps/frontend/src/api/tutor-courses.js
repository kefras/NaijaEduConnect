const TUTOR_COURSES_ENDPOINT = "/api/tutors/me/courses";

async function readResponse(response) {
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      data.error?.message || "Unable to process your expertise request.",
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

export async function getTutorCourses() {
  const response = await fetch(TUTOR_COURSES_ENDPOINT, {
    method: "GET",
    credentials: "include",
    headers: {
      Accept: "application/json",
    },
  });

  return readResponse(response);
}

export async function saveTutorCourses(courseIds) {
  const csrfToken = getCsrfToken();

  if (!csrfToken) {
    throw new Error(
      "Your security token is missing. Please refresh and try again.",
    );
  }

  const response = await fetch(TUTOR_COURSES_ENDPOINT, {
    method: "PUT",
    credentials: "include",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "X-CSRF-Token": csrfToken,
    },
    body: JSON.stringify({
      course_ids: courseIds,
    }),
  });

  return readResponse(response);
}