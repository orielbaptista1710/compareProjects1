// src/pages/PropertyPage/PropertyPageComponents/QuickLinks.jsx

import { useState, useRef, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Phone,
  Mail,
  Download,
  Heart,
  X,
  Check,
} from "lucide-react";

import toast from "react-hot-toast";
import API from "../../../../../api/api";
import useHeartProperty from "../../../../../hooks/useHeartProperty";
import { useEscapeKey } from "../../../../../hooks/useEscapeKey";
import useTurnstile from "../../../../../hooks/useTurnstile";
import useSavedContact from "../../../../../hooks/useSavedContact";
import SavedContact from "../SavedContact/SavedContact";
import "../../../../../styles/roundCheck.css";
import { isValidEmail } from "../../../../../utils/emailValidation";
import { normalizeIndianMobile } from "../../../../../utils/phoneInput";
import { LISTER_CONSENT_TEXT } from "../../../../../constants/consent";

import "./QuickLinks.css";

const INITIAL_FORM_DATA = {
  customerName: "",
  customerPhone: "",
  customerEmail: "",
  customerContactConsent: false, // must be an explicit tick (DPDP)
};

// One id, so a repeated failure replaces its toast instead of stacking.
const showError = (message) => toast.error(message, { id: "quick-enquiry" });

const getApiErrorMessage = (error) =>
  error?.response?.data?.message ||
  error?.response?.data?.error ||
  "Something went wrong. Please try again.";

function QuickLinks({ property }) {
  // An "Enquire" button on another page (Home shortlist) links here with this
  // state: start with the pop-up open.
  const location = useLocation();
  const navigate = useNavigate();
  const openOnArrival = Boolean(location.state?.enquire);
  const { contact, isComplete } = useSavedContact();

  const [showModal, setShowModal] = useState(openOnArrival);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState(null);
  const [formData, setFormData] = useState(() =>
    openOnArrival ? { ...INITIAL_FORM_DATA, ...contact } : INITIAL_FORM_DATA
  );

  // Logged-in customers send with their account details unless they press Change
  const [editing, setEditing] = useState(false);
  const showFields = !isComplete || editing;
  const enquiry = showFields ? formData : { ...formData, ...contact };

  const modalRef = useRef(null);
  const closeTimeoutRef = useRef(null);

  const { isSaved, handleToggleHeart } = useHeartProperty(property?._id);
  const { token: turnstileToken, widget: turnstileWidget, reset: resetTurnstile } = useTurnstile();

  // Clear the state, so refresh or Back doesn't open the pop-up again.
  useEffect(() => {
    if (openOnArrival) navigate(location.pathname + location.search, { replace: true, state: null });
  }, [openOnArrival, navigate, location.pathname, location.search]);

  // Close modal on Escape.
  useEscapeKey(showModal, () => setShowModal(false));

  // Lock body scroll while modal is open.
  useEffect(() => {
    if (!showModal) {
      document.body.style.overflow = "";
      return undefined;
    }

    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = "";
    };
  }, [showModal]);

  // Clean up delayed modal close.
  useEffect(() => {
    return () => {
      if (closeTimeoutRef.current) {
        window.clearTimeout(closeTimeoutRef.current);
      }
    };
  }, []);

  // Focus trap.
  useEffect(() => {
    if (!showModal || !modalRef.current) return undefined;

    const modal = modalRef.current;

    const focusableElements = modal.querySelectorAll(
      'a[href], button:not([disabled]), textarea, input, select'
    );

    const firstElement = focusableElements[0];
    const lastElement =
      focusableElements[focusableElements.length - 1];

    const handleTab = (event) => {
      if (event.key !== "Tab" || focusableElements.length === 0) {
        return;
      }

      if (
        event.shiftKey &&
        document.activeElement === firstElement
      ) {
        event.preventDefault();
        lastElement.focus();
      } else if (
        !event.shiftKey &&
        document.activeElement === lastElement
      ) {
        event.preventDefault();
        firstElement.focus();
      }
    };

    window.addEventListener("keydown", handleTab);

    firstElement?.focus();

    return () => {
      window.removeEventListener("keydown", handleTab);
    };
  }, [showModal, showFields]);

  const handleCall = () => {
    window.location.href = "tel:+911234567890";
  };

  const handleEnquiry = () => {
    setStatus(null);
    // Fill in what the account has; the rest (often the phone) is left to type
    setFormData((previous) => ({
      ...previous,
      customerName: previous.customerName || contact.customerName,
      customerPhone: previous.customerPhone || contact.customerPhone,
      customerEmail: previous.customerEmail || contact.customerEmail,
    }));
    setShowModal(true);
  };


  const handleBrochure = () => {
    const brochureUrl = property?.brochure;

    if (!brochureUrl || typeof brochureUrl !== "string") {
      showError("Brochure is currently unavailable.");
      return;
    }

    window.open(
      brochureUrl,
      "_blank",
      "noopener,noreferrer"
    );
  };

  const handleFormChange = (event) => {
    const { name, value } = event.target;

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const validateForm = () => {
    const name = enquiry.customerName.trim();
    const email = enquiry.customerEmail.trim();
    const phone = enquiry.customerPhone.trim();

    if (name.length < 2) {
      return "Enter your full name";
    }

    if (name.length > 100) {
      return "Name is too long";
    }

    if (!/^[6-9]\d{9}$/.test(phone)) {
      return "Enter a valid 10-digit mobile number";
    }

    // Same rule and 254 cap as the backend, so what passes here is accepted there.
    if (!isValidEmail(email)) {
      return "Enter a valid email address";
    }

    if (!formData.customerContactConsent) {
      return "Please agree to be contacted";
    }

    return null;
  };

  const handleFormSubmit = async (event) => {
    event.preventDefault();

    if (loading) return;

    const validationError = validateForm();

    if (validationError) {
      showError(validationError);
      return;
    }

    try {
      setLoading(true);
      setStatus(null);

      await API.post("/api/leads/customer", {
        customerName: enquiry.customerName.trim(),
        customerPhone: enquiry.customerPhone.trim(),
        customerEmail: enquiry.customerEmail.trim().toLowerCase(),
        customerContactConsent: formData.customerContactConsent,
        propertyId: property?._id || null,
        propertyTitle: property?.title || "",
        source: "quick_links_property_page_form",
        pageUrl: window.location.href,
        turnstileToken,
      });

      setStatus({
        type: "success",
        message: "Enquiry sent! We'll reach out shortly.",
      });

      setFormData({ ...INITIAL_FORM_DATA });
      setEditing(false);

      closeTimeoutRef.current = window.setTimeout(() => {
        setShowModal(false);
        setStatus(null);
      }, 1500);
    } catch (error) {
      // Log the status only: the Axios error object carries the request body
      // (name, phone, email) and would put it in the console.
      console.error(
        "Quick Links enquiry submission failed:",
        error?.response?.status ?? error?.message
      );

      showError(getApiErrorMessage(error));
    } finally {
      setLoading(false);
      resetTurnstile(); // the token is single-use
    }
  };

  return (
    <>
      <div className="quick-action-bar">
        <button
          type="button"
          className="quick-action-btn"
          onClick={handleCall}
          aria-label="Call developer"
        >
          <Phone size={18} strokeWidth={1.5} aria-hidden="true" />
          <span>Call Now</span>
        </button>

        <button
          type="button"
          className="quick-action-btn"
          onClick={handleEnquiry}
          aria-label="Send property enquiry"
        >
          <Mail size={18} strokeWidth={1.5} aria-hidden="true" />
          <span>Enquiry</span>
        </button>

        <button
          type="button"
          className="quick-action-btn"
          onClick={handleBrochure}
          aria-label="Download property brochure"
          disabled={!property?.brochure}
        >
          <Download size={18} strokeWidth={1.5} aria-hidden="true" />
          <span>Brochure</span>
        </button>

        <button
          type="button"
          className="quick-action-btn"
          onClick={handleToggleHeart}
          aria-label={
            isSaved
              ? "Remove property from favorites"
              : "Save property to favorites"
          }
          aria-pressed={isSaved}
        >
          <Heart
            size={18}
            strokeWidth={1.5}
            color="currentColor"
            fill={isSaved ? "var(--color-like)" : "none"}
            aria-hidden="true"
          />
          <span>{isSaved ? "Saved" : "Save"}</span>
        </button>
      </div>

      {showModal && (
        <div
          className="quick-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-enquiry-modal-title"
          onClick={() => setShowModal(false)}
        >
          <div
            className="quick-modal-content"
            ref={modalRef}
            onClick={(event) => event.stopPropagation()}
          >
            <h3
              id="quick-enquiry-modal-title"
              className="quick-modal-title"
            >
              Enquiry Form
            </h3>

            <form
              className="quick-enquiry-modal-form"
              onSubmit={handleFormSubmit}
              noValidate
            >
              {!showFields ? (
                <SavedContact
                  contact={contact}
                  onChange={() => {
                    setFormData((previous) => ({ ...previous, ...contact }));
                    setEditing(true);
                  }}
                  disabled={loading}
                />
              ) : (
              <>
              <label
                className="sr-only"
                htmlFor="quick-name"
              >
                Full name
              </label>

              <input
                id="quick-name"
                type="text"
                name="customerName"
                placeholder="Your Name"
                value={formData.customerName}
                onChange={handleFormChange}
                maxLength={100}
                autoComplete="name"
                disabled={loading}
                required
              />

              <label
                className="sr-only"
                htmlFor="quick-phone"
              >
                Phone number
              </label>

              <input
                id="quick-phone"
                type="tel"
                name="customerPhone"
                placeholder="Your Phone"
                value={formData.customerPhone}
                onChange={(event) => {
                  const value = normalizeIndianMobile(event.target.value);

                  setFormData((previous) => ({
                    ...previous,
                    customerPhone: value,
                  }));
                }}
                inputMode="numeric"
                pattern="[6-9][0-9]{9}"
                autoComplete="tel-national"
                disabled={loading}
                required
              />

              <label
                className="sr-only"
                htmlFor="quick-email"
              >
                Email address
              </label>

              <input
                id="quick-email"
                type="email"
                name="customerEmail"
                placeholder="Your Email"
                value={formData.customerEmail}
                onChange={handleFormChange}
                maxLength={254}
                autoComplete="email"
                disabled={loading}
                required
              />
              </>
              )}

              <label className="quick-consent">
                <input
                  type="checkbox"
                  className="round-check"
                  name="customerContactConsent"
                  checked={formData.customerContactConsent}
                  onChange={(event) => {
                    const { checked } = event.target;

                    setFormData((previous) => ({
                      ...previous,
                      customerContactConsent: checked,
                    }));
                  }}
                  disabled={loading}
                />
                {LISTER_CONSENT_TEXT}
              </label>

              {status && (
                <div
                  className={`quick-form-status quick-form-status--${status.type}`}
                  role="alert"
                  aria-live="polite"
                >
                  <Check size={16} aria-hidden="true" />

                  <span>{status.message}</span>
                </div>
              )}

              {turnstileWidget}

              <button
                className="quick-enquiry-modal-form-submit-btn"
                type="submit"
                disabled={loading || !turnstileToken}
                aria-busy={loading}
              >
                {loading ? "Submitting..." : "Submit"}
              </button>
            </form>

            <button
              type="button"
              className="quick-modal-close-btn"
              onClick={() => setShowModal(false)}
              aria-label="Close enquiry form"
              disabled={loading}
            >
              <X size={18} strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export default QuickLinks;