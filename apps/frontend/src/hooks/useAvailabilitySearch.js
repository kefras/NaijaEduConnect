
import { useState } from "react";
import { searchAvailability } from "../api/availability";

/**
 * Custom hook for searching tutor availability.
 *
 * Manages:
 * - Search results
 * - Loading state
 * - Error messages
 * - Whether a search has been performed
 */
export default function useAvailabilitySearch() {
  const [results, setResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState("");
  const [hasSearched, setHasSearched] = useState(false);

  /**
   * Execute an availability search.
   *
   * @param {Object} options
   * @param {string} options.subject
   * @param {string} options.courseId
   * @param {string} options.courseType
   */
  const search = async ({
    subject,
    courseId,
    courseType,
  } = {}) => {
    const trimmedSubject = subject?.trim() || "";

    if (!trimmedSubject && !courseId) {
      setError("Select a course or enter a subject to begin.");
      setResults([]);
      setHasSearched(false);
      return;
    }

    setIsSearching(true);
    setError("");
    setResults([]);
    setHasSearched(true);

    try {
      const data = await searchAvailability({
        // Avoid applying a text filter to a selected catalogue course.
        subject: courseId ? undefined : trimmedSubject,
        courseId,
        courseType,
      });

      setResults(data.items || []);
    } catch (err) {
      setError(
        err.message || "Something went wrong. Please try again.",
      );
    } finally {
      setIsSearching(false);
    }
  };

  /**
   * Clear previous search results and feedback.
   */
  const resetSearch = () => {
    setResults([]);
    setError("");
    setHasSearched(false);
    setIsSearching(false);
  };

  return {
    results,
    isSearching,
    error,
    hasSearched,
    search,
    resetSearch,
  };
}
