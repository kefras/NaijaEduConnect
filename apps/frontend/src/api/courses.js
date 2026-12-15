
/**
 * Courses API
 *
 * Retrieves the live course catalogue from the backend.
 * Uses the Vite proxy configured in vite.config.js.
 */

export async function fetchCourses({ search, limit = 50, signal } = {}) {
  const params = new URLSearchParams();

  params.set("limit", String(limit));

  if (search?.trim()) {
    params.set("search", search.trim());
  }

  const response = await fetch(`/api/courses?${params.toString()}`, {
    method: "GET",
    headers: {
      Accept: "application/json",
    },
    signal,
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.error?.message || "Unable to retrieve the course catalogue.",
    );
  }

  return data;
}
