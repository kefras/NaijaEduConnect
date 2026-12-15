
import { useEffect, useState } from "react";
import "./App.css";

import Icon from "./components/common/Icon";
import Header from "./components/layout/Header";
import AvailabilityResults from "./components/availability/AvailabilityResults";
import useAvailabilitySearch from "./hooks/useAvailabilitySearch";
import CourseSearchInput from "./components/availability/CourseSearchInput";
import SupportTypeSelect from "./components/availability/SupportTypeSelect";
import { getCurrentUser, logout } from "./api/auth";
import Dashboard from "./components/dashboard/Dashboard";

// Content for the landing page sections.
const steps = [
  [
    "01",
    "Create your account",
    "Set up your profile and tell us what you are studying and where you need support.",
    "users",
  ],
  [
    "02",
    "Find the right support",
    "Explore available tutors and learning support that match your goals and schedule.",
    "search",
  ],
  [
    "03",
    "Book with confidence",
    "Choose an available time, confirm your booking and keep everything organised.",
    "calendar",
  ],
];

const benefits = [
  [
    "shield",
    "A more confident process",
    "Clear information and organised bookings help you make informed decisions.",
  ],
  [
    "calendar",
    "Your schedule, your way",
    "See availability and choose a time that works around your commitments.",
  ],
  [
    "users",
    "Support that fits",
    "Connect with learning support relevant to your course and development goals.",
  ],
];

export default function App() {
  // Search form inputs.
  const [query, setQuery] = useState("");
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [supportType, setSupportType] = useState("Any subject");

  // Authentication state.
  const [currentUser, setCurrentUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [authError, setAuthError] = useState("");

  // Restore an existing authenticated session after login or refresh.
  useEffect(() => {
    let isMounted = true;

    async function checkSession() {
      try {
        const user = await getCurrentUser();

        if (isMounted) {
          setCurrentUser(user);
          setAuthError("");
        }
      } catch (error) {
        if (isMounted) {
          setAuthError(
            error.message || "Unable to verify your session.",
          );
        }
      } finally {
        if (isMounted) {
          setAuthChecking(false);
        }
      }
    }

    checkSession();

    return () => {
      isMounted = false;
    };
  }, []);

  // Sign out the authenticated user.
  const handleLogout = async () => {
    try {
      await logout();
      setCurrentUser(null);
      setAuthError("");
    } catch (error) {
      setAuthError(
        error.message || "Unable to log out. Please try again.",
      );
    }
  };

  // Availability search state and actions.
  const {
    results,
    isSearching,
    error,
    hasSearched,
    search,
  } = useAvailabilitySearch();

  // Feedback for form actions.
  const [notice, setNotice] = useState("");

  // Start Cognito sign-in.
  const handleSignIn = (event) => {
    event.preventDefault();
    window.location.assign("/api/auth/login");
  };

  // Search for available learning support.
  const handleSupportDiscovery = async (event) => {
    event.preventDefault();
    setNotice("");

    await search({
      subject: query,
      courseId: selectedCourse?.id,
      courseType: selectedCourse?.course_type,
    });
  };

  // Show a loading screen while checking the session.
  if (authChecking) {
    return (
      <div className="auth-loading">
        <span className="auth-loading-spinner" />
        <p>Checking your session...</p>
      </div>
    );
  }

  // Display the authenticated user's dashboard.
  if (currentUser) {
    return (
      <Dashboard
        user={currentUser}
        onLogout={handleLogout}
        error={authError}
      />
    );
  }

  // Display the public landing page.
  return (
    <div className="site-shell">
      {/* Accessibility shortcut */}
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      {/* Site navigation */}
      <Header onSignInClick={handleSignIn} />

      <main id="main">
        {/* Hero section */}
        <section className="hero-section" id="home">
          <div
            className="hero-glow hero-glow-one"
            aria-hidden="true"
          />

          <div
            className="hero-glow hero-glow-two"
            aria-hidden="true"
          />

          <div className="container hero-grid">
            <div className="hero-copy">
              <div className="eyebrow">
                <span className="eyebrow-dot" />
                A smarter way to find learning support
              </div>

              <h1>
                Make your next learning step <span>count.</span>
              </h1>

              <p className="hero-description">
                Find the right academic support, book sessions around your
                schedule and keep your learning journey moving forward.
              </p>

              <div className="hero-actions">
                <a
                  className="button button-primary"
                  href="#get-started"
                >
                  Find your support
                  <Icon name="arrow" size={18} />
                </a>

                <a className="text-link" href="#how-it-works">
                  See how it works <span aria-hidden="true">↗</span>
                </a>
              </div>

              <div className="hero-proof">
                <div className="proof-icon">
                  <Icon name="check" size={17} />
                </div>

                <p>
                  <strong>
                    Simple. Structured. Student-focused.
                  </strong>
                  <br />
                  <span>
                    Everything you need to organise your next step.
                  </span>
                </p>
              </div>
            </div>

            {/* Decorative learning-plan illustration */}
            <div
              className="hero-visual"
              aria-label="Illustration of a student planning a learning session"
            >
              <div className="visual-orbit orbit-one" />
              <div className="visual-orbit orbit-two" />

              <div className="visual-card main-visual-card">
                <div className="visual-card-top">
                  <span className="visual-label">
                    YOUR LEARNING PLAN
                  </span>

                  <span className="status-pill">
                    <span /> On track
                  </span>
                </div>

                <div className="visual-heading">
                  A little progress
                  <br />
                  every day.
                </div>

                <div className="progress-meta">
                  <span>Weekly goal</span>
                  <strong>3 of 4 sessions</strong>
                </div>

                <div className="progress-track">
                  <span />
                </div>

                <div className="visual-divider" />

                <div className="session-row">
                  <div className="session-icon">
                    <Icon name="calendar" size={19} />
                  </div>

                  <div>
                    <strong>Next session</strong>
                    <span>Plan your learning time</span>
                  </div>

                  <Icon name="arrow" size={17} />
                </div>
              </div>

              <div className="floating-note note-top">
                <span className="note-icon">
                  <Icon name="clock" size={17} />
                </span>

                <span>
                  <strong>Flexible scheduling</strong>
                  <small>Choose a time that works</small>
                </span>
              </div>

              <div className="floating-note note-bottom">
                <span className="note-icon note-icon-green">
                  <Icon name="shield" size={17} />
                </span>

                <span>
                  <strong>Stay organised</strong>
                  <small>Your bookings in one place</small>
                </span>
              </div>

              <div className="visual-decoration decoration-a" />
              <div className="visual-decoration decoration-b" />
            </div>
          </div>

          <div className="container hero-bottom">
            <span>BUILT AROUND YOUR JOURNEY</span>
            <div className="hero-bottom-line" />
            <span>LEARN WITH PURPOSE</span>
          </div>
        </section>

        {/* Support discovery section */}
        <section className="search-section" id="get-started">
          <div className="container">
            <div className="search-panel">
              <div className="search-intro">
                <span className="section-kicker">START HERE</span>

                <h2>What would you like help with?</h2>

                <p>
                  Tell us what you are looking for and take the first step.
                </p>
              </div>

              {/* Availability search form */}
              <form
                className="discovery-form"
                onSubmit={handleSupportDiscovery}
              >
                <label className="field-group">
                  <span>Subject or area</span>

                  <CourseSearchInput
                    value={query}
                    onChange={(value) => {
                      setQuery(value);
                      setSelectedCourse(null);
                    }}
                    selectedCourse={selectedCourse}
                    onSelect={(course) => {
                      setSelectedCourse(course);
                      setQuery(course.name);
                    }}
                  />
                </label>

                {/* Support type dropdown */}
                <div className="field-group field-select">
                  <span>I'm looking for</span>

                  <SupportTypeSelect
                    value={supportType}
                    onChange={setSupportType}
                  />
                </div>

                <button
                  className="button button-primary search-button"
                  type="submit"
                  disabled={isSearching}
                >
                  {isSearching ? (
                    "Searching..."
                  ) : (
                    <>
                      Explore support
                      <Icon name="arrow" size={17} />
                    </>
                  )}
                </button>
              </form>

              {/* Authentication error */}
              {authError && (
                <p className="form-notice" role="alert">
                  {authError}
                </p>
              )}

              {/* Form feedback */}
              {notice && (
                <p className="form-notice" role="status">
                  {notice}
                </p>
              )}
            </div>

            {/* Availability search results */}
            <AvailabilityResults
              results={results}
              isSearching={isSearching}
              error={error}
              hasSearched={hasSearched}
              searchTerm={query}
            />
          </div>
        </section>

        {/* How it works section */}
        <section
          className="steps-section section-space"
          id="how-it-works"
        >
          <div className="container">
            <div className="section-heading">
              <div>
                <span className="section-kicker">
                  A CLEARER WAY FORWARD
                </span>

                <h2>
                  Getting started is <span>simple.</span>
                </h2>
              </div>

              <p>
                Less time figuring things out. More time focused on what
                matters: your progress.
              </p>
            </div>

            <div className="steps-grid">
              {steps.map(([number, title, text, icon]) => (
                <article className="step-card" key={number}>
                  <div className="step-card-top">
                    <span className="step-number">{number}</span>

                    <span className="step-icon">
                      <Icon name={icon} size={21} />
                    </span>
                  </div>

                  <h3>{title}</h3>
                  <p>{text}</p>
                  <span className="step-accent" />
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Benefits section */}
        <section
          className="why-section section-space"
          id="why-us"
        >
          <div className="container why-grid">
            <div className="why-copy">
              <span className="section-kicker">
                DESIGNED AROUND YOU
              </span>

              <h2>
                Learning support should feel{" "}
                <span>straightforward.</span>
              </h2>

              <p>
                Finding support shouldn't add more complexity to your day.
                SIWES Connect is designed to make discovering, scheduling and
                managing learning sessions feel clear from the start.
              </p>

              <a
                className="button button-dark"
                href="#get-started"
              >
                Take the first step
                <Icon name="arrow" size={17} />
              </a>
            </div>

            <div className="benefit-list">
              {benefits.map(([icon, title, text], index) => (
                <article className="benefit-item" key={title}>
                  <div className="benefit-icon">
                    <Icon name={icon} size={21} />
                  </div>

                  <div>
                    <span className="benefit-index">
                      0{index + 1}
                    </span>

                    <h3>{title}</h3>
                    <p>{text}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Final call-to-action section */}
        <section className="cta-section" id="support">
          <div className="container">
            <div className="cta-panel">
              <div className="cta-pattern" aria-hidden="true" />

              <div className="cta-content">
                <span className="section-kicker section-kicker-light">
                  YOUR NEXT STEP STARTS HERE
                </span>

                <h2>
                  Make room for
                  <br />
                  your potential.
                </h2>

                <p>
                  Build a learning routine that works for you. Start exploring
                  the support available.
                </p>

                <a
                  className="button button-light"
                  href="#get-started"
                >
                  Get started today
                  <Icon name="arrow" size={17} />
                </a>
              </div>

              <div className="cta-side-note">
                <span className="cta-note-mark">
                  <Icon name="cap" size={24} />
                </span>

                <span>
                  Learn with intention.
                  <br />
                  <strong>Move with confidence.</strong>
                </span>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Site footer */}
      <footer className="site-footer">
        <div className="container footer-main">
          <div className="footer-brand-block">
            <a className="brand brand-footer" href="#home">
              <span className="brand-mark">
                <Icon name="cap" size={23} />
              </span>

              <span className="brand-copy">
                siwes<span>connect</span>
              </span>
            </a>

            <p>
              A clearer way to discover learning support and organise your
              next step.
            </p>
          </div>

          <div className="footer-links">
            <span>EXPLORE</span>
            <a href="#how-it-works">How it works</a>
            <a href="#why-us">Why SIWES Connect</a>
            <a href="#get-started">Get started</a>
          </div>

          <div className="footer-links">
            <span>ACCOUNT</span>

            <a href="#sign-in" onClick={handleSignIn}>
              Log in
            </a>

            <a href="#support">Get support</a>
          </div>

          <div className="footer-contact">
            <span>HAVE A QUESTION?</span>

            <p>
              We're building a better way to organise learning support.
            </p>

            <a href="mailto:kefras.dev@gmail.com">
              Contact support
              <Icon name="arrow" size={14} />
            </a>
          </div>
        </div>

        <div className="container footer-bottom">
          <span>
            © {new Date().getFullYear()} SIWES Connect. All rights reserved.
          </span>

          <span>Built for learning. Designed for progress.</span>
        </div>
      </footer>
    </div>
  );
}
