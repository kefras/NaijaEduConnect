
import { useEffect, useMemo, useRef, useState } from "react";
import Icon from "../common/Icon";
import { fetchCourses } from "../../api/courses";

/**
 * Searchable, database-backed course selector.
 *
 * Features:
 * - Retrieves courses from the backend API.
 * - Searches the live course catalogue.
 * - Groups courses by category.
 * - Preserves the selected course ID and type.
 * - Supports custom search terms.
 * - Closes on outside click or Escape.
 */
export default function CourseSearchInput({
  value,
  onChange,
  selectedCourse,
  onSelect,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [courses, setCourses] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [fetchError, setFetchError] = useState("");

  const coursePickerRef = useRef(null);

  // Retrieve matching courses whenever the dropdown is open
  // and the learner changes the search text.
  useEffect(() => {
    if (!isOpen) return;

    const controller = new AbortController();

    const loadCourses = async () => {
      setIsLoading(true);
      setFetchError("");

      try {
        const data = await fetchCourses({
          search: value,
          limit: 50,
          signal: controller.signal,
        });

        setCourses(data.items || []);
      } catch (error) {
        if (error.name !== "AbortError") {
          setFetchError(
            error.message || "Unable to load courses. Please try again.",
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    };

    // Debounce requests while the learner is typing.
    const timer = setTimeout(loadCourses, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [value, isOpen]);

  // Group the returned courses by their database category.
  const filteredGroups = useMemo(() => {
    const groups = new Map();

    courses.forEach((course) => {
      const category = course.category?.name || "Other courses";
      const type =
        course.course_type === "tertiary_subject"
          ? "Academic subject"
          : "Professional course";

      if (!groups.has(category)) {
        groups.set(category, {
          category,
          type,
          courses: [],
        });
      }

      groups.get(category).courses.push(course);
    });

    return Array.from(groups.values());
  }, [courses]);

  const totalMatches = courses.length;

  // Select a course and retain its complete database record.
  const handleSelect = (course) => {
    onSelect(course);
    setIsOpen(false);
  };

  // Close the dropdown when the user clicks outside.
  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (
        coursePickerRef.current &&
        !coursePickerRef.current.contains(event.target)
      ) {
        setIsOpen(false);
      }
    };

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    document.addEventListener("pointerdown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("pointerdown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  return (
    <div className="course-picker" ref={coursePickerRef}>
      <div className="input-wrap">
        <Icon name="search" size={19} />

        <input
          type="text"
          role="combobox"
          aria-label="Search academic subjects and professional courses"
          aria-expanded={isOpen}
          aria-controls="course-catalogue-list"
          aria-autocomplete="list"
          autoComplete="off"
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          placeholder="Search e.g. Mathematics, AWS, Python..."
        />

        <button
          className="course-picker-toggle"
          type="button"
          aria-label={
            isOpen ? "Close course catalogue" : "Open course catalogue"
          }
          aria-expanded={isOpen}
          onClick={() => setIsOpen((open) => !open)}
        >
          <span aria-hidden="true">⌄</span>
        </button>
      </div>

      {isOpen && (
        <div
          className="course-dropdown"
          id="course-catalogue-list"
          role="listbox"
          aria-label="Available courses"
        >
          <div className="course-dropdown-heading">
            <strong>Course catalogue</strong>

            <span>
              {isLoading
                ? "Loading..."
                : `${totalMatches} ${
                    totalMatches === 1 ? "match" : "matches"
                  }`}
            </span>
          </div>

          {fetchError ? (
            <p className="course-no-results" role="alert">
              {fetchError}
            </p>
          ) : isLoading && courses.length === 0 ? (
            <p className="course-no-results">Loading courses...</p>
          ) : filteredGroups.length > 0 ? (
            filteredGroups.map((group) => (
              <section
                className="course-group"
                key={group.category}
                role="group"
                aria-label={group.category}
              >
                <div className="course-group-heading">
                  <span>{group.category}</span>
                  <small>{group.type}</small>
                </div>

                {group.courses.map((course) => (
                  <button
                    className={`course-option${
                      selectedCourse?.id === course.id ? " is-selected" : ""
                    }`}
                    type="button"
                    key={course.id}
                    role="option"
                    aria-selected={selectedCourse?.id === course.id}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => handleSelect(course)}
                  >
                    <span>{course.name}</span>

                    {selectedCourse?.id === course.id && (
                      <Icon name="check" size={15} />
                    )}
                  </button>
                ))}
              </section>
            ))
          ) : (
            <p className="course-no-results">
              No catalogue match. You can still search using "{value}".
            </p>
          )}

          <div className="course-dropdown-footer">
            Choose a course or keep typing your own search term.
          </div>
        </div>
      )}
    </div>
  );
}
