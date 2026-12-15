import { useEffect, useMemo, useState } from "react";
import Icon from "../common/Icon";
import { fetchCourses } from "../../api/courses";
import {
  getTutorCourses,
  saveTutorCourses,
} from "../../api/tutor-courses";
import "./TutorExpertise.css";

export default function TutorExpertise() {
  const [courses, setCourses] = useState([]);
  const [selectedCourses, setSelectedCourses] = useState([]);
  const [search, setSearch] = useState("");
  const [searchResults, setSearchResults] = useState([]);

  const [isLoading, setIsLoading] = useState(true);
  const [isSearching, setIsSearching] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Load the tutor's saved expertise.
  useEffect(() => {
    let active = true;

    async function loadExpertise() {
      setIsLoading(true);
      setError("");

      try {
        const data = await getTutorCourses();

        if (!active) return;

        const items = data.items || [];

        setCourses(items);
        setSelectedCourses(items);
      } catch (err) {
        if (active) {
          setError(err.message || "Unable to load your expertise.");
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    loadExpertise();

    return () => {
      active = false;
    };
  }, []);

// Search the live course catalogue.
useEffect(() => {
  if (!search.trim()) {
    return undefined;
  }

  const controller = new AbortController();

  const timer = setTimeout(async () => {
    setIsSearching(true);
    setError("");

    try {
      const data = await fetchCourses({
        search,
        limit: 30,
        signal: controller.signal,
      });

      if (!controller.signal.aborted) {
        setSearchResults(data.items || []);
      }
    } catch (err) {
      if (!controller.signal.aborted && err.name !== "AbortError") {
        setError(err.message || "Unable to search courses.");
      }
    } finally {
      if (!controller.signal.aborted) {
        setIsSearching(false);
      }
    }
  }, 250);

  return () => {
    clearTimeout(timer);
    controller.abort();
  };
}, [search]);

  const selectedIds = useMemo(
    () => new Set(selectedCourses.map((course) => course.id)),
    [selectedCourses],
  );

  function addCourse(course) {
    if (selectedIds.has(course.id)) {
      setNotice("This course is already in your expertise list.");
      return;
    }

    if (selectedCourses.length >= 30) {
      setNotice("You can add a maximum of 30 courses.");
      return;
    }

    setSelectedCourses((current) => [...current, course]);
    setSearch("");
    setSearchResults([]);
    setNotice("");
  }

  function removeCourse(courseId) {
    setSelectedCourses((current) =>
      current.filter((course) => course.id !== courseId),
    );
    setNotice("");
  }

  async function handleSave() {
    setIsSaving(true);
    setError("");
    setNotice("");

    try {
      const data = await saveTutorCourses(
        selectedCourses.map((course) => course.id),
      );

      const items = data.items || [];

      setCourses(items);
      setSelectedCourses(items);
      setNotice("Your expertise has been saved successfully.");
    } catch (err) {
      setError(err.message || "Unable to save your expertise.");
    } finally {
      setIsSaving(false);
    }
  }

  const hasChanges =
    JSON.stringify(selectedCourses.map((course) => course.id).sort()) !==
    JSON.stringify(courses.map((course) => course.id).sort());

  return (
    <section className="tutor-expertise">
      <div className="te-heading">
        <span className="te-eyebrow">TUTOR PROFILE</span>
        <h1>Manage your expertise</h1>
        <p>
          Select the academic subjects and professional courses you can
          confidently teach. Learners will use this information to find
          relevant tutors.
        </p>
      </div>

      {error && (
        <div className="te-message te-error" role="alert">
          <Icon name="alert-circle" size={18} />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="te-message te-success" role="status">
          <Icon name="check" size={18} />
          <span>{notice}</span>
        </div>
      )}

      <div className="te-panel">
        <div className="te-panel-heading">
          <div>
            <span className="te-eyebrow">COURSE CATALOGUE</span>
            <h2>Add your areas of expertise</h2>
            <p>Search and select the courses you are qualified to teach.</p>
          </div>

          <span className="te-count">
            {selectedCourses.length}/30 selected
          </span>
        </div>

        <div className="te-search">
          <Icon name="search" size={19} />

          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search Mathematics, Computer Science, AWS, Python..."
            aria-label="Search courses"
          />

          {search && (
            <button
              type="button"
              className="te-clear-search"
              onClick={() => setSearch("")}
              aria-label="Clear course search"
            >
              <Icon name="close" size={17} />
            </button>
          )}
        </div>

        {search.trim() && (
          <div className="te-search-results">
            {isSearching ? (
              <p className="te-muted">Searching courses...</p>
            ) : searchResults.length > 0 ? (
              searchResults.map((course) => {
                const alreadyAdded = selectedIds.has(course.id);

                return (
                  <button
                    type="button"
                    className="te-result"
                    key={course.id}
                    disabled={alreadyAdded}
                    onClick={() => addCourse(course)}
                  >
                    <span>
                      <strong>{course.name}</strong>
                      <small>
                        {course.category?.name || "Other courses"}
                        {" · "}
                        {course.course_type === "tertiary_subject"
                          ? "Academic subject"
                          : "Professional course"}
                      </small>
                    </span>

                    {alreadyAdded ? (
                      <span className="te-added">Added</span>
                    ) : (
                      <Icon name="plus" size={19} />
                    )}
                  </button>
                );
              })
            ) : (
              <p className="te-muted">
                No matching courses found. Try another search term.
              </p>
            )}
          </div>
        )}
      </div>

      <div className="te-panel te-selected-panel">
        <div className="te-panel-heading">
          <div>
            <span className="te-eyebrow">YOUR EXPERTISE</span>
            <h2>Selected courses</h2>
            <p>These are the courses displayed in your tutor expertise.</p>
          </div>
        </div>

        {isLoading ? (
          <p className="te-muted">Loading your saved expertise...</p>
        ) : selectedCourses.length > 0 ? (
          <div className="te-selected-list">
            {selectedCourses.map((course) => (
              <div className="te-selected-item" key={course.id}>
                <div className="te-course-icon">
                  <Icon name="book-open" size={19} />
                </div>

                <div className="te-course-details">
                  <strong>{course.name}</strong>
                  <span>
                    {course.category?.name || "Other courses"}
                  </span>
                </div>

                <button
                  type="button"
                  className="te-remove"
                  onClick={() => removeCourse(course.id)}
                  aria-label={`Remove ${course.name}`}
                  title="Remove course"
                >
                  <Icon name="trash" size={17} />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="te-empty">
            <span className="te-empty-icon">
              <Icon name="book-open" size={25} />
            </span>
            <strong>No expertise added yet</strong>
            <p>
              Search the course catalogue above and add the subjects or
              professional courses you can teach.
            </p>
          </div>
        )}

        <div className="te-actions">
          <span>
            {selectedCourses.length}{" "}
            {selectedCourses.length === 1 ? "course" : "courses"} selected
          </span>

          <button
            type="button"
            className="te-save-button"
            onClick={handleSave}
            disabled={isLoading || isSaving || !hasChanges}
          >
            {isSaving ? "Saving..." : "Save expertise"}
            {!isSaving && <Icon name="arrow" size={17} />}
          </button>
        </div>
      </div>
    </section>
  );
}