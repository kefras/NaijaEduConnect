
const AUTH_ENDPOINT = "/api/auth";

async function readResponse(response) {
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      data.error?.message || "The authentication request failed.",
    );
  }

  return data;
}

export async function getCurrentUser() {
  const response = await fetch(`${AUTH_ENDPOINT}/me`, {
    method: "GET",
    credentials: "include",
    headers: {
      Accept: "application/json",
    },
  });

  if (response.status === 401 || response.status === 403) {
    return null;
  }

  const data = await readResponse(response);
  return data.user ?? null;
}

function getCsrfToken() {
  const cookie = document.cookie
    .split("; ")
    .find((item) => item.startsWith("booking_csrf="));

  return cookie
    ? decodeURIComponent(
        cookie.substring("booking_csrf=".length),
      )
    : null;
}

export async function logout() {
  const csrfToken = getCsrfToken();

  if (!csrfToken) {
    throw new Error(
      "Your security token is missing. Please refresh and try again.",
    );
  }

  const response = await fetch(`${AUTH_ENDPOINT}/logout`, {
    method: "POST",
    credentials: "include",
    headers: {
      Accept: "application/json",
      "X-CSRF-Token": csrfToken,
    },
  });

  return readResponse(response);
}
