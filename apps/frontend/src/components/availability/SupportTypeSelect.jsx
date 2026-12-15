
import { useEffect, useRef, useState } from "react";
import Icon from "../common/Icon";

const SUPPORT_TYPES = [
  "Any subject",
  "Academic tutoring",
  "Technical skills",
  "Project guidance",
  "Study support",
];

/**
 * Custom support-type dropdown.
 * Provides consistent styling and accessible keyboard interaction.
 */
export default function SupportTypeSelect({ value, onChange }) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  // Close the dropdown when clicking outside or pressing Escape.
  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target)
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

  const handleSelect = (option) => {
    onChange(option);
    setIsOpen(false);
  };

  return (
    <div className="support-type-select" ref={dropdownRef}>
      <button
        type="button"
        className={`support-type-trigger${isOpen ? " is-open" : ""}`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
      >
        <span>{value}</span>

        <Icon
          name="chevron-down"
          size={18}
        />
      </button>

      {isOpen && (
        <div
          className="support-type-menu"
          role="listbox"
          aria-label="Select the type of support"
        >
          {SUPPORT_TYPES.map((option) => (
            <button
              type="button"
              key={option}
              role="option"
              aria-selected={value === option}
              className={`support-type-option${
                value === option ? " is-selected" : ""
              }`}
              onClick={() => handleSelect(option)}
            >
              <span>{option}</span>

              {value === option && (
                <Icon name="check" size={16} />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
