import AppError from "./app-error.js";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const RFC3339_REGEX =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

export function parsePagination(query) {
  const limit = parseInteger(query.limit, 20, 1, 100, "limit");
  const offset = parseInteger(query.offset, 0, 0, Number.MAX_SAFE_INTEGER, "offset");

  return { limit, offset };
}

function parseInteger(value, defaultValue, minimum, maximum, field) {
  if (value === undefined) {
    return defaultValue;
  }

  if (
    typeof value !== "string" ||
    !/^\d+$/.test(value)
  ) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      `${field} must be a valid integer`
    );
  }

  const parsed = Number(value);

  if (
    !Number.isSafeInteger(parsed) ||
    parsed < minimum ||
    parsed > maximum
  ) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      `${field} must be between ${minimum} and ${maximum}`
    );
  }

  return parsed;
}

export function validateUuid(value, field) {
  if (value === undefined) {
    return undefined;
  }

  if (typeof value !== "string" || !UUID_REGEX.test(value)) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      `${field} must be a valid UUID`
    );
  }

  return value;
}

export function parseRfc3339(value, field) {
  if (value === undefined) {
    return undefined;
  }

  if (
    typeof value !== "string" ||
    !RFC3339_REGEX.test(value) ||
    Number.isNaN(Date.parse(value))
  ) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      `${field} must be a valid RFC3339 date-time`
    );
  }

  // Reject impossible calendar dates that JavaScript may normalize.
  const [datePart, timePart] = value.split("T");
  const [year, month, day] = datePart.split("-").map(Number);
  const [hour, minute, second] = timePart
    .replace(/(?:Z|[+-]\d{2}:\d{2})$/, "")
    .split(":")
    .map((part) => Number.parseInt(part, 10));

  const calendarDate = new Date(Date.UTC(year, month - 1, day));

  if (
    calendarDate.getUTCFullYear() !== year ||
    calendarDate.getUTCMonth() !== month - 1 ||
    calendarDate.getUTCDate() !== day ||
    hour > 23 ||
    minute > 59 ||
    second > 59
  ) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      `${field} must be a valid RFC3339 date-time`
    );
  }

  return new Date(value);
}