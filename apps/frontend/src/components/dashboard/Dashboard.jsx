
import { useState } from "react";
import Icon from "../common/Icon";
import "./Dashboard.css";
import TutorExpertise from "./TutorExpertise";
import LearningSupport from "./LearningSupport";
import TutorAvailability from "./TutorAvailability";

const learnerNavigation = [
  { id: "overview", label: "Overview", icon: "cap" },
  { id: "support", label: "Find learning support", icon: "search" },
  { id: "bookings", label: "My bookings", icon: "calendar" },
];

const tutorNavigation = [
  { id: "overview", label: "Overview", icon: "cap" },
  { id: "profile", label: "My profile", icon: "user" },
  { id: "expertise", label: "My expertise", icon: "book-open" },
  { id: "availability", label: "Manage availability", icon: "clock" },
  { id: "bookings", label: "Learner bookings", icon: "users" },
];

export default function Dashboard({ user, onLogout, error }) {
  const [activeSection, setActiveSection] = useState("overview");

  const role = user?.role || "learner";

const learnerNavigation = [
  { id: "overview", label: "Overview", icon: "cap" },
  { id: "support", label: "Find learning support", icon: "search" },
  { id: "bookings", label: "My bookings", icon: "calendar" },
];

const tutorNavigation = [
  { id: "overview", label: "Overview", icon: "cap" },
  { id: "profile", label: "My profile", icon: "user" },
  { id: "expertise", label: "My expertise", icon: "book-open" },
  { id: "availability", label: "Manage availability", icon: "clock" },
  { id: "bookings", label: "Learner bookings", icon: "users" },
];

const visibleNavigation =
  role === "tutor" ? tutorNavigation : learnerNavigation;

  const displayName =
    user?.fullName?.trim() ||
    user?.full_name?.trim() ||
    user?.name?.trim() ||
    user?.email?.split("@")[0] ||
    "there";

  const firstName = displayName.split(" ")[0];

  const handleNavigation = (section) => {
    setActiveSection(section);
  };

  return (
    <div className="sc-dashboard">
      <aside className="sc-sidebar">
        <a className="sc-brand" href="#dashboard" aria-label="SIWES Connect">
          <span className="sc-brand-mark">
            <Icon name="cap" size={23} />
          </span>
          <span className="sc-brand-name">
            SIWES<span>Connect</span>
          </span>
        </a>

        <div className="sc-sidebar-section">
          <span className="sc-sidebar-label">WORKSPACE</span>

          <nav className="sc-navigation" aria-label="Dashboard navigation">
            {visibleNavigation.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`sc-nav-item ${
                  activeSection === item.id ? "is-active" : ""
                }`}
                onClick={() => handleNavigation(item.id)}
                aria-current={
                  activeSection === item.id ? "page" : undefined
                }
              >
                <Icon name={item.icon} size={19} />
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        </div>

        <div className="sc-sidebar-bottom">
          <div className="sc-sidebar-help">
            <span className="sc-help-icon">
              <Icon name="shield" size={19} />
            </span>
            <strong>Need a hand?</strong>
            <p>We're here to help you get the most out of your learning journey.</p>
            <a href="mailto:kefras.dev@gmail.com">Contact support</a>
          </div>

          <div className="sc-sidebar-footer">
            <span className="sc-avatar">
              {firstName.charAt(0).toUpperCase()}
            </span>
            <div className="sc-user-summary">
              <strong>{displayName}</strong>
              <span>{role}</span>
            </div>
          </div>
        </div>
      </aside>

      <div className="sc-dashboard-content">
        <header className="sc-topbar">
          <div>
            <span className="sc-topbar-label">YOUR LEARNING SPACE</span>
            <h2>Dashboard</h2>
          </div>

          <div className="sc-topbar-account">
            <div className="sc-account-details">
              <span className="sc-account-name">{displayName}</span>
              <span className="sc-account-email">{user?.email}</span>
            </div>

            <span className="sc-avatar sc-avatar-top">
              {firstName.charAt(0).toUpperCase()}
            </span>

            <button
              className="sc-logout-button"
              type="button"
              onClick={onLogout}
            >
              <Icon name="arrow" size={16} />
              <span>Log out</span>
            </button>
          </div>
        </header>

        <main className="sc-main">
          {error && (
            <div className="sc-error" role="alert">
              {error}
            </div>
          )}

          {activeSection === "overview" && (
            <>
              <section className="sc-welcome">
                <div>
                  <span className="sc-eyebrow">
                    {role.toUpperCase()} WORKSPACE
                  </span>
                  <h1>Welcome back, {firstName}.</h1>
                  <p>
                    Your learning journey deserves a clear plan.
                    Let's make your next step count.
                  </p>
                </div>

                <div className="sc-welcome-decoration">
                  <span className="sc-decoration-circle">
                    <Icon name="cap" size={34} />
                  </span>
                </div>
              </section>

              <section className="sc-section-heading">
                <div>
                  <span className="sc-eyebrow">YOUR WORKSPACE</span>
                  <h2>Everything starts here</h2>
                  <p>
                    Find support, organise your sessions and keep moving forward.
                  </p>
                </div>
              </section>

              <section className="sc-action-grid">
                <article className="sc-action-card sc-action-primary">
                  <div className="sc-action-icon">
                    <Icon name="users" size={23} />
                  </div>
                  <span className="sc-card-tag">DISCOVER</span>
                  <h3>Find learning support</h3>
                  <p>
                    Explore tutors and find academic support that matches
                    your learning goals.
                  </p>
                  <button
                    type="button"
                    className="sc-card-link"
                    onClick={() => handleNavigation("support")}
                  >
                    Explore support <Icon name="arrow" size={16} />
                  </button>
                </article>

                <article className="sc-action-card">
                  <div className="sc-action-icon sc-icon-gold">
                    <Icon name="calendar" size={23} />
                  </div>
                  <span className="sc-card-tag">STAY ORGANISED</span>
                  <h3>Manage your bookings</h3>
                  <p>
                    Keep track of your learning sessions and manage your
                    booking activity in one place.
                  </p>
                  <button
                    type="button"
                    className="sc-card-link"
                    onClick={() => handleNavigation("bookings")}
                  >
                    View bookings <Icon name="arrow" size={16} />
                  </button>
                </article>

                <article className="sc-action-card">
                  <div className="sc-action-icon sc-icon-blue">
                    <Icon name="clock" size={23} />
                  </div>
                  <span className="sc-card-tag">YOUR TIME</span>
                  <h3>Plan your learning</h3>
                  <p>
                    Make time for learning and build a routine that works
                    around your schedule.
                  </p>
                  <button
                    type="button"
                    className="sc-card-link"
                    onClick={() => handleNavigation("bookings")}
                  >
                    View my sessions <Icon name="arrow" size={16} />
                  </button>
                </article>
              </section>

              <section className="sc-bottom-grid">
                <article className="sc-panel sc-next-step">
                  <div className="sc-panel-heading">
                    <div>
                      <span className="sc-eyebrow">GET STARTED</span>
                      <h2>Your next step</h2>
                    </div>
                    <span className="sc-panel-icon">
                      <Icon name="check" size={20} />
                    </span>
                  </div>

                  <p>
                    Start by exploring available learning support. Find a
                    tutor whose expertise matches what you want to learn.
                  </p>

                  <button
                    type="button"
                    className="sc-primary-button"
                    onClick={() => handleNavigation("support")}
                  >
                    Find learning support
                    <Icon name="arrow" size={17} />
                  </button>
                </article>

                <article className="sc-panel sc-account-panel">
                  <span className="sc-eyebrow">ACCOUNT INFORMATION</span>
                  <h2>Your account</h2>

                  <div className="sc-account-row">
                    <span>Email address</span>
                    <strong>{user?.email || "Not available"}</strong>
                  </div>

                  <div className="sc-account-row">
                    <span>Account role</span>
                    <strong className="sc-role-badge">{role}</strong>
                  </div>

                  <div className="sc-account-row">
                    <span>Account status</span>
                    <strong className="sc-status">
                      <span /> Signed in
                    </strong>
                  </div>
                </article>
              </section>
            </>
          )}

         {activeSection === "expertise" && role === "tutor" && (
  <TutorExpertise />
)}

{activeSection === "availability" && role === "tutor" && (
  <TutorAvailability />
)}

{activeSection === "support" && (
  <LearningSupport />
)}

{activeSection === "bookings" && (
  <section className="sc-empty-page">
    <div className="sc-empty-icon">
                <Icon name="calendar" size={30} />
              </div>
              <span className="sc-eyebrow">YOUR SESSIONS</span>
              <h1>Your bookings, in one place.</h1>
              <p>
                Once booking management is connected, your upcoming and
                previous learning sessions will appear here.
              </p>
              <div className="sc-coming-note">
                <Icon name="clock" size={18} />
                <span>
                  Booking history and session management are the next
                  features to connect.
                </span>
              </div>
              <button
                type="button"
                className="sc-secondary-button"
                onClick={() => handleNavigation("overview")}
              >
                Back to overview
              </button>
            </section>
          )}

          <footer className="sc-dashboard-footer">
            <span>© {new Date().getFullYear()} SIWES Connect</span>
            <span>Built for learning. Designed for progress.</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
