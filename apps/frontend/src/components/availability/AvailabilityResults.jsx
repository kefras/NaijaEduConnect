
import TutorCard from "./TutorCard";

/**
 * Displays tutor availability search results.
 *
 * This component does not make API requests.
 * It receives its data and state through props.
 */
export default function AvailabilityResults({
  results = [],
  isSearching = false,
  error = "",
  hasSearched = false,
  searchTerm = "",
}) {
  // Don't display the results section before a search is submitted.
  if (!hasSearched) {
    return null;
  }

  return (
    <section
      className="availability-results"
      aria-live="polite"
      aria-busy={isSearching}
    >
      {/* Results heading and result count */}
      <div className="results-heading">
        <div>
          <span className="section-kicker">SEARCH RESULTS</span>
          <h2>Available learning support</h2>
        </div>

        {!isSearching && !error && (
          <span className="results-count">
            {results.length}{" "}
            {results.length === 1 ? "result" : "results"}
          </span>
        )}
      </div>

      {/* Loading feedback */}
      {isSearching && (
        <p className="results-message" role="status">
          Finding available tutors...
        </p>
      )}

      {/* API or network error */}
      {!isSearching && error && (
        <p className="results-error" role="alert">
          {error}
        </p>
      )}

      {/* Empty search results */}
      {!isSearching && !error && results.length === 0 && (
        <div className="results-empty">
          <h3>No available sessions found</h3>

          <p>
            We couldn't find available tutors for "{searchTerm}".
            Try another subject or search term.
          </p>
        </div>
      )}

      {/* Successful search results */}
      {!isSearching && !error && results.length > 0 && (
        <div className="tutor-results-grid">
          {results.map((slot) => (
            <TutorCard key={slot.id} slot={slot} />
          ))}
        </div>
      )}
    </section>
  );
}
