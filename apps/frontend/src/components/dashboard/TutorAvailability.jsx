
import { useCallback, useEffect, useState } from "react";
import Icon from "../common/Icon";
import {
  getMyAvailability,
  createAvailability,
  updateAvailability,
  deleteAvailability,
} from "../../api/availability";
import "./TutorAvailability.css";

const EMPTY_FORM = {
  starts_at: "",
  ends_at: "",
  is_published: true,
};

const MAX_SESSION_DURATION_MS = 4 * 60 * 60 * 1000;

function toLocalDateTime(value) {
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function formatDate(value) {
  return new Date(value).toLocaleDateString("en-NG", {
    timeZone: "Africa/Lagos",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatTime(value) {
  return new Date(value).toLocaleTimeString("en-NG", {
    timeZone: "Africa/Lagos",
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatSlotDateRange(slot) {
  const startDate = formatDate(slot.starts_at);
  const endDate = formatDate(slot.ends_at);

  return startDate === endDate
    ? startDate
    : `${startDate} – ${endDate}`;
}

function isPast(slot) {
  return new Date(slot.starts_at) <= new Date();
}

export default function TutorAvailability() {
  const [slots, setSlots] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingSlot, setEditingSlot] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadAvailability = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const data = await getMyAvailability({ limit: 100, offset: 0 });
      setSlots(data.items || []);
    } catch (err) {
      setError(err.message || "Unable to load your availability.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAvailability();
  }, [loadAvailability]);

  function updateField(event) {
    const { name, value, checked, type } = event.target;

    setForm((current) => ({
      ...current,
      [name]: type === "checkbox" ? checked : value,
    }));
  }

  function resetForm() {
    setForm(EMPTY_FORM);
    setEditingSlot(null);
  }

  function startEditing(slot) {
    setEditingSlot(slot);
    setForm({
      starts_at: toLocalDateTime(slot.starts_at),
      ends_at: toLocalDateTime(slot.ends_at),
      is_published: slot.is_published,
    });
    setError("");
    setSuccess("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");

    const startsAt = new Date(form.starts_at);
    const endsAt = new Date(form.ends_at);

    if (
      !form.starts_at ||
      !form.ends_at ||
      !Number.isFinite(startsAt.getTime()) ||
      !Number.isFinite(endsAt.getTime())
    ) {
      setError("Please provide valid start and end dates.");
      return;
    }

    if (startsAt <= new Date()) {
      setError("Your availability must start in the future.");
      return;
    }

    if (endsAt <= startsAt) {
      setError("The end time must be later than the start time.");
      return;
    }

    if (endsAt.getTime() - startsAt.getTime() > MAX_SESSION_DURATION_MS) {
  setError("A teaching session cannot exceed 4 hours.");
  return;
}

    setSaving(true);

    try {
      const payload = {
        starts_at: startsAt.toISOString(),
        ends_at: endsAt.toISOString(),
        is_published: form.is_published,
      };

      if (editingSlot) {
        await updateAvailability(editingSlot.id, payload);
        setSuccess("Your availability has been updated.");
      } else {
        await createAvailability(payload);
        setSuccess("Your availability has been created.");
      }

      resetForm();
      await loadAvailability();
    } catch (err) {
      setError(err.message || "Unable to save your availability.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(slot) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this availability slot?",
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");
    setDeletingId(slot.id);

    try {
      await deleteAvailability(slot.id);
      setSuccess("Availability slot deleted.");
      if (editingSlot?.id === slot.id) resetForm();
      await loadAvailability();
    } catch (err) {
      setError(err.message || "Unable to delete this slot.");
    } finally {
      setDeletingId(null);
    }
  }

  async function togglePublication(slot) {
    setError("");
    setSuccess("");

    try {
      await updateAvailability(slot.id, {
        starts_at: slot.starts_at,
        ends_at: slot.ends_at,
        is_published: !slot.is_published,
      });

      setSuccess(
        slot.is_published
          ? "Your slot is now unpublished."
          : "Your slot is now published.",
      );

      await loadAvailability();
    } catch (err) {
      setError(err.message || "Unable to update publication status.");
    }
  }

  const upcomingSlots = slots.filter((slot) => !isPast(slot));
  const publishedCount = upcomingSlots.filter(
    (slot) => slot.is_published,
  ).length;

  return (
    <section className="ta-page">
      <div className="ta-heading">
        <span className="ta-eyebrow">TUTOR WORKSPACE</span>
        <h1>Manage your availability</h1>
        <p>
          Set the dates and times when learners can book sessions with you.
        </p>
      </div>

      <div className="ta-stats">
        <article className="ta-stat-card">
          <span className="ta-stat-icon">
            <Icon name="calendar" size={20} />
          </span>
          <div>
            <strong>{slots.length}</strong>
            <span>Total slots</span>
          </div>
        </article>

        <article className="ta-stat-card">
          <span className="ta-stat-icon ta-stat-green">
            <Icon name="check" size={20} />
          </span>
          <div>
            <strong>{publishedCount}</strong>
            <span>Published upcoming slots</span>
          </div>
        </article>

        <article className="ta-stat-card">
          <span className="ta-stat-icon ta-stat-blue">
            <Icon name="clock" size={20} />
          </span>
          <div>
            <strong>{upcomingSlots.length}</strong>
            <span>Upcoming slots</span>
          </div>
        </article>
      </div>

      <div className="ta-layout">
        <section className="ta-form-card">
          <div className="ta-card-heading">
            <div>
              <span className="ta-eyebrow">
                {editingSlot ? "UPDATE SLOT" : "NEW SESSION"}
              </span>
              <h2>
                {editingSlot ? "Edit availability" : "Add availability"}
              </h2>
            </div>
            <span className="ta-heading-icon">
              <Icon name="calendar" size={22} />
            </span>
          </div>

          <form onSubmit={handleSubmit} className="ta-form">
            <label htmlFor="ta-start">Start date and time</label>
            <input
              id="ta-start"
              type="datetime-local"
              name="starts_at"
              value={form.starts_at}
              onChange={updateField}
              required
            />

            <label htmlFor="ta-end">End date and time</label>
            <input
              id="ta-end"
              type="datetime-local"
              name="ends_at"
              value={form.ends_at}
              onChange={updateField}
              required
            />

            <label className="ta-publish-option">
              <input
                type="checkbox"
                name="is_published"
                checked={form.is_published}
                onChange={updateField}
              />
              <span>
                <strong>Publish this availability</strong>
                <small>
                  Published slots can appear in learner searches.
                </small>
              </span>
            </label>

            <div className="ta-form-actions">
              <button
                type="submit"
                className="ta-primary-button"
                disabled={saving}
              >
                {saving
                  ? "Saving..."
                  : editingSlot
                    ? "Save changes"
                    : "Create availability"}
              </button>

              {editingSlot && (
                <button
                  type="button"
                  className="ta-cancel-button"
                  onClick={resetForm}
                  disabled={saving}
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </section>

        <section className="ta-list-card">
          <div className="ta-card-heading">
            <div>
              <span className="ta-eyebrow">YOUR SCHEDULE</span>
              <h2>Availability slots</h2>
            </div>
            <button
              type="button"
              className="ta-refresh-button"
              onClick={loadAvailability}
              disabled={loading}
              aria-label="Refresh availability"
            >
              <Icon name="refresh-cw" size={18} />
            </button>
          </div>

          {error && (
            <div className="ta-message ta-error" role="alert">
              {error}
            </div>
          )}

          {success && (
            <div className="ta-message ta-success" role="status">
              {success}
            </div>
          )}

          {loading ? (
            <div className="ta-empty-state">
              Loading your availability...
            </div>
          ) : slots.length === 0 ? (
            <div className="ta-empty-state">
              <span className="ta-empty-icon">
                <Icon name="calendar" size={28} />
              </span>
              <h3>No availability yet</h3>
              <p>
                Create your first teaching slot so learners can find a
                suitable session time.
              </p>
            </div>
          ) : (
            <div className="ta-slot-list">
              {slots.map((slot) => (
                <article className="ta-slot" key={slot.id}>
                  <div className="ta-slot-main">
                    <div className="ta-slot-date">
                      <Icon name="calendar" size={17} />
                      <strong>{formatSlotDateRange(slot)}</strong>
                    </div>

                    <p className="ta-slot-time">
                      {formatTime(slot.starts_at)} –{" "}
                      {formatTime(slot.ends_at)}
                    </p>

                    <span
                      className={`ta-status ${
                        slot.is_published
                          ? "ta-status-published"
                          : "ta-status-draft"
                      }`}
                    >
                      {slot.is_published ? "Published" : "Unpublished"}
                    </span>

                    {isPast(slot) && (
                      <span className="ta-past-label">Past slot</span>
                    )}
                  </div>

                  <div className="ta-slot-actions">
                    {!isPast(slot) && (
                      <>
                        <button
                          type="button"
                          className="ta-text-button"
                          onClick={() => startEditing(slot)}
                          title="Edit slot"
                        >
                          <Icon name="edit-2" size={16} />
                          Edit
                        </button>

                        <button
                          type="button"
                          className="ta-text-button"
                          onClick={() => togglePublication(slot)}
                          title={
                            slot.is_published ? "Unpublish slot" : "Publish slot"
                          }
                        >
                          <Icon
                            name={slot.is_published ? "eye-off" : "eye"}
                            size={16}
                          />
                          {slot.is_published ? "Unpublish" : "Publish"}
                        </button>

                        <button
                          type="button"
                          className="ta-text-button ta-delete-button"
                          onClick={() => handleDelete(slot)}
                          disabled={deletingId === slot.id}
                          title="Delete slot"
                        >
                          <Icon name="trash-2" size={16} />
                          {deletingId === slot.id ? "Deleting..." : "Delete"}
                        </button>
                      </>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </section>
  );
}
