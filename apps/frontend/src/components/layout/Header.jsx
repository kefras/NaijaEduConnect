
import { useState } from "react";
import Icon from "../common/Icon";

// Reusable responsive navigation header.
export default function Header({ onSignInClick }) {
  const [menuOpen, setMenuOpen] = useState(false);

  // Close the mobile menu after navigation.
  const closeMenu = () => setMenuOpen(false);

  // Delegate sign-in handling to the parent component.
  const handleSignInClick = (event) => {
    onSignInClick?.(event);
    closeMenu();
  };

  return (
    <header className="site-header">
      <div className="container header-inner">
        {/* Brand identity */}
        <a
          className="brand"
          href="#home"
          aria-label="SIWES Connect home"
          onClick={closeMenu}
        >
          <span className="brand-mark">
            <Icon name="cap" size={23} />
          </span>

          <span className="brand-copy">
            SIWES<span>Connect</span>
          </span>
        </a>

        {/* Mobile navigation toggle */}
        <button
          className="mobile-menu-toggle"
          type="button"
          aria-label={
            menuOpen ? "Close navigation menu" : "Open navigation menu"
          }
          aria-expanded={menuOpen}
          aria-controls="primary-navigation"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <Icon name={menuOpen ? "close" : "menu"} size={23} />
        </button>

        {/* Primary navigation links */}
        <nav
          id="primary-navigation"
          className={`primary-nav ${menuOpen ? "is-open" : ""}`}
          aria-label="Main navigation"
        >
          <a href="#how-it-works" onClick={closeMenu}>
            How it works
          </a>

          <a href="#why-us" onClick={closeMenu}>
            Why SIWES Connect
          </a>

          <a href="#support" onClick={closeMenu}>
            Get support
          </a>

          {/* Account actions */}
          <div className="nav-actions">
            <a
              className="nav-login"
              href="#sign-in"
              onClick={handleSignInClick}
            >
              Log in
            </a>

            <a
              className="button button-small button-primary"
              href="#get-started"
              onClick={closeMenu}
            >
              Get started <Icon name="arrow" size={16} />
            </a>
          </div>
        </nav>
      </div>
    </header>
  );
}
