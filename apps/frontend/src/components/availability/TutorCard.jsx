
import Icon from "../common/Icon";

/**
 * Format an ISO date string into a readable local date and time.
 *
 * @param {string} dateString - ISO date returned by the backend.
 * @param {Intl.DateTimeFormatOptions} options - Date formatting options.
 */
function formatDate(dateString, options) {
  const date = new Date(dateString);

  // Avoid displaying invalid dates.
  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }

  return new Intl.DateTimeFormat("en", options).format(date);
}

/**
 * Displays one tutor and one available session.
 *
 * @param {Object} props
 * @param {Object} props.slot - Availability record from the API.
 */
export default function TutorCard({ slot }) {
  const tutor = slot.tutor || {};

  // Use the tutor's first initial as a simple avatar.
  const initial = tutor.full_name?.charAt(0).toUpperCase() || "T";

  return (
    <article className="tutor-card">
      {/* Tutor identity and availability status */}
      <div className="tutor-card-top">
        <span className="tutor-avatar" aria-hidden="true">
          {initial}
        </span>

        <span className="tutor-availability">
          <span />
          Available
        </span>
      </div>

      {/* Tutor profile information */}
      <h3>{tutor.full_name || "Tutor"}</h3>

      {tutor.subject && (
        <span className="tutor-subject">{tutor.subject}</span>
      )}

      {tutor.headline && <h4>{tutor.headline}</h4>}

      {tutor.bio && <p className="tutor-bio">{tutor.bio}</p>}

      {/* Available session date and time */}
      <div className="tutor-session">
        <Icon name="calendar" size={17} />

        <div>
          <strong>Available session</strong>

          <span>
            {formatDate(slot.starts_at, {
              dateStyle: "medium",
              timeStyle: "short",
            })}
          </span>

          <span>
            Until{" "}
            {formatDate(slot.ends_at, {
              timeStyle: "short",
            })}
          </span>
        </div>
      </div>
    </article>
  );
}
