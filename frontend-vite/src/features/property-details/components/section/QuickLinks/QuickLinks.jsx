// src/pages/PropertyPage/PropertyPageComponents/QuickLinks.jsx

import { useState, useRef, useEffect } from "react";
import {
  Phone,
  Mail,
  Download,
  Heart,
  X,
  AlertCircle,
  Check,
} from "lucide-react";

import API from "../../../../../api/api";
import useHeartProperty from "../../../../../hooks/useHeartProperty";
import { useEscapeKey } from "../../../../../hooks/useEscapeKey";
import useTurnstile from "../../../../../hooks/useTurnstile";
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

const getApiErrorMessage = (error) =>
  error?.response?.data?.message ||
  error?.response?.data?.error ||
  "Something went wrong. Please try again.";

function QuickLinks({ property }) {
  const [showModal, setShowModal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState(null);
  const [formData, setFormData] = useState(INITIAL_FORM_DATA);

  const modalRef = useRef(null);
  const closeTimeoutRef = useRef(null);

  const { isSaved, handleToggleHeart } = useHeartProperty(property?._id);
  const { token: turnstileToken, widget: turnstileWidget, reset: resetTurnstile } = useTurnstile();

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
  }, [showModal]);

  const handleCall = () => {
    window.location.href = "tel:+911234567890";
  };

  const handleEnquiry = () => {
    setStatus(null);
    setShowModal(true);
  };

  const handleBrochure = () => {
    const brochureUrl = property?.brochure;

    if (!brochureUrl || typeof brochureUrl !== "string") {
      setStatus({
        type: "error",
        message: "Brochure is currently unavailable.",
      });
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

    // Clear an existing error once the user starts correcting the form.
    if (status?.type === "error") {
      setStatus(null);
    }
  };

  const validateForm = () => {
    const name = formData.customerName.trim();
    const email = formData.customerEmail.trim();
    const phone = formData.customerPhone.trim();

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
      setStatus({
        type: "error",
        message: validationError,
      });
      return;
    }

    try {
      setLoading(true);
      setStatus(null);

      await API.post("/api/leads/customer", {
        customerName: formData.customerName.trim(),
        customerPhone: formData.customerPhone.trim(),
        customerEmail: formData.customerEmail.trim().toLowerCase(),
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

      setStatus({
        type: "error",
        message: getApiErrorMessage(error),
      });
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
            color={isSaved ? "var(--color-like)" : "var(--color-ink)"}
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

                  if (status?.type === "error") {
                    setStatus(null);
                  }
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

              <label className="quick-consent">
                <input
                  type="checkbox"
                  name="customerContactConsent"
                  checked={formData.customerContactConsent}
                  onChange={(event) => {
                    const { checked } = event.target;

                    setFormData((previous) => ({
                      ...previous,
                      customerContactConsent: checked,
                    }));

                    if (status?.type === "error") {
                      setStatus(null);
                    }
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
                  {status.type === "success" ? (
                    <Check size={16} aria-hidden="true" />
                  ) : (
                    <AlertCircle
                      size={16}
                      aria-hidden="true"
                    />
                  )}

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