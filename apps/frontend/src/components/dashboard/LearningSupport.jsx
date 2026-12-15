
import { useState } from "react";
import Icon from "../common/Icon";
import CourseSearchInput from "../availability/CourseSearchInput";
import AvailabilityResults from "../availability/AvailabilityResults";
import useAvailabilitySearch from "../../hooks/useAvailabilitySearch";

export default function LearningSupport() {
  const [query, setQuery] = useState("");
  const [selectedCourse, setSelectedCourse] = useState(null);

  const {
    results,
    isSearching,
    error,
    hasSearched,
    search,
  } = useAvailabilitySearch();

  const handleSubmit = async (event) => {
    event.preventDefault();

    await search({
      subject: query,
      courseId: selectedCourse?.id,
      courseType: selectedCourse?.course_type,
    });
  };

  return (
    <div className="sc-support-page">
      <section className="sc-support-intro">
        <span className="sc-eyebrow">LEARNING SUPPORT</span>
        <h1>Find the right learning support.</h1>
        <p>
          Search academic subjects and professional courses.
          Discover tutors with available learning sessions.
        </p>
      </section>

      <section className="sc-support-search">
        <div className="sc-support-search-heading">
          <span className="sc-eyebrow">COURSE CATALOGUE</span>
          <h2>What would you like to learn?</h2>
          <p>
            Select a course from the catalogue or enter a subject
            to find available tutors.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="sc-support-form">
          <label className="sc-support-field">
            <span>Subject or professional course</span>

            <CourseSearchInput
              value={query}
              selectedCourse={selectedCourse}
              onChange={(value) => {
                setQuery(value);
                setSelectedCourse(null);
              }}
              onSelect={(course) => {
                setSelectedCourse(course);
                setQuery(course.name);
              }}
            />
          </label>

          <button
            className="sc-primary-button"
            type="submit"
            disabled={isSearching || (!query.trim() && !selectedCourse)}
          >
            {isSearching ? (
              "Searching..."
            ) : (
              <>
                Find available tutors
                <Icon name="arrow" size={17} />
              </>
            )}
          </button>
        </form>

        {selectedCourse && (
          <div className="sc-selected-course">
            <Icon name="check" size={16} />
            <span>
              Selected: <strong>{selectedCourse.name}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                setSelectedCourse(null);
                setQuery("");
              }}
            >
              Clear
            </button>
          </div>
        )}
      </section>

      <AvailabilityResults
        results={results}
        isSearching={isSearching}
        error={error}
        hasSearched={hasSearched}
        searchTerm={query}
      />

      {!hasSearched && (
        <section className="sc-support-guidance">
          <div className="sc-support-guidance-icon">
            <Icon name="search" size={23} />
          </div>
          <h3>Start with what you want to learn</h3>
          <p>
            Choose a course or enter a subject above. We'll
            check the available tutor sessions for you.
          </p>
        </section>
      )}
    </div>
  );
}
