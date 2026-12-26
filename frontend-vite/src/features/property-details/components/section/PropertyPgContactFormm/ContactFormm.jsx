// src/pages/PropertyPage/PropertyPageComponents/ContactFormm.jsx
// Lead capture form — sends data to /api/leads/customer

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useForm, Controller } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  User,
  Phone,
  Mail,
  MessageSquare,
  Heart,
  CheckCircle,
} from "lucide-react";

import toast from "react-hot-toast";
import API from "../../../../../api/api";
import { normalizeIndianMobile } from "../../../../../utils/phoneInput";
import useTurnstile from "../../../../../hooks/useTurnstile";
import useSavedContact from "../../../../../hooks/useSavedContact";
import SavedContact from "../SavedContact/SavedContact";
import "../../../../../styles/roundCheck.css";
import { posterOf, POSTER, POSTER_LABELS } from "../../../../../constants/roles";
import { LISTER_CONSENT_TEXT } from "../../../../../constants/consent";
import "./ContactFormm.css";

// ─────────────────────────────────────────────────────────────
// Validation
// ─────────────────────────────────────────────────────────────

const schema = z.object({
  customerName: z
    .string()
    .trim()
    .min(2, "Enter your full name")
    .max(100, "Name is too long"),

  customerPhone: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number"),

  customerEmail: z
    .string()
    .trim()
    .email("Enter a valid email address")
    .max(254, "Email address is too long"),

  message: z
    .string()
    .trim()
    .max(1000, "Message is too long")
    .optional(),

  // zod 4 ignores `errorMap`; `error` is the option that sets the message.
  customerContactConsent: z.literal(true, {
    error: "Please agree to be contacted",
  }),

  loanInterest: z.boolean(),
});

const EMPTY_FORM = {
  customerName: "",
  customerPhone: "",
  customerEmail: "",
  message: "",
  customerContactConsent: false, // must be an explicit tick (DPDP)
  loanInterest: false,
};

// ─────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────

const getInitials = (name = "") =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() || "")
    .join("") || "D";

// One id, so a repeated failure replaces its toast instead of stacking.
const showError = (message) => toast.error(message, { id: "contact-form" });

const getApiErrorMessage = (err) =>
  err?.response?.data?.message ||
  err?.response?.data?.error ||
  "Something went wrong. Please try again.";

// ─────────────────────────────────────────────────────────────
// Field wrapper
// ─────────────────────────────────────────────────────────────

const Field = ({ label, icon: Icon, children }) => (
  <div className="cf-field">
    <label className="cf-label">
      {Icon && (
        <Icon
          size={13}
          strokeWidth={2}
          className="cf-label__icon"
          aria-hidden="true"
        />
      )}
      {label}
    </label>

    {children}
  </div>
);

// ─────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────

const ContactFormm = ({ property }) => {
  const [submitStatus, setSubmitStatus] = useState(null);
  const { token: turnstileToken, widget: turnstileWidget, reset: resetTurnstile } = useTurnstile();

  const {
    handleSubmit,
    control,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: EMPTY_FORM,
  });

  // Logged-in customers don't retype what their account already has. The
  // profile can arrive after the page, so anything typed meanwhile is kept.
  const { contact, isComplete } = useSavedContact();
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    reset({ ...EMPTY_FORM, ...contact }, { keepDirtyValues: true });
  }, [contact, reset]);

  const onSubmit = async (data) => {
    setSubmitStatus(null);

    try {
      await API.post("/api/leads/customer", {
        ...data,
        customerName: data.customerName.trim(),
        customerPhone: data.customerPhone.trim(),
        customerEmail: data.customerEmail.trim().toLowerCase(),
        message: data.message?.trim() || "",
        source: "property_page_contact",
        propertyId: property?._id || null,
        turnstileToken,
      });

      setSubmitStatus({
        type: "success",
        message: "Thanks! We'll get back to you shortly.",
      });

      reset();
      setEditing(false);
    } catch (err) {
      // Status only: the Axios error holds the request body (name, phone, email).
      console.error(
        "Contact developer form submission failed:",
        err?.response?.status ?? err?.message
      );

      showError(getApiErrorMessage(err));
    } finally {
      resetTurnstile(); // the token is single-use
    }
  };

  // react-hook-form focuses the first bad field; the toast explains the same one.
  const onInvalid = (invalid) => {
    const first = Object.keys(schema.shape).find((name) => invalid[name]);
    showError(invalid[first]?.message);
  };

  // Builder listings show the developer's name; owner/agent listings show who
  // posted them instead (their contact details stay private).
  const posterLabel = POSTER_LABELS[posterOf(property)];
  const devName =
    posterOf(property) === POSTER.BUILDER && property?.developerName ? property.developerName : posterLabel;
  const devInitial = getInitials(devName);

  return (
    <div className="cf-root">
      {/* Header */}
      <div className="cf-header">
        <p className="cf-header__label">Contact {posterLabel}</p>

        <div className="cf-developer">
          <div className="cf-developer__avatar" aria-hidden="true">
            {devInitial}
          </div>

          <div className="cf-developer__info">
            <span className="cf-developer__name">{devName}</span>

            {property?.title && (
              <span className="cf-developer__property">
                {property.title}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="cf-divider" />

      {/* Form */}
      <form
        className="cf-form"
        onSubmit={handleSubmit(onSubmit, onInvalid)}
        noValidate
        aria-label={`Contact ${posterLabel.toLowerCase()} form`}
      >
        {isComplete && !editing ? (
          <SavedContact contact={contact} onChange={() => setEditing(true)} disabled={isSubmitting} />
        ) : (
          <>
        {/* Name */}
        <Field
          label="Full Name"
          icon={User}
        >
          <Controller
            name="customerName"
            control={control}
            render={({ field }) => (
              <input
                {...field}
                type="text"
                className={`cf-input${
                  errors.customerName ? " cf-input--error" : ""
                }`}
                placeholder="Enter your name"
                autoFocus={editing} // only after "Change"
                disabled={isSubmitting}
                autoComplete="name"
                maxLength={100}
              />
            )}
          />
        </Field>

        {/* Phone */}
        <Field
          label="Phone Number"
          icon={Phone}
        >
          <div className="cf-phone-row">
            <span className="cf-phone-prefix" aria-hidden="true">
              +91
            </span>

            <Controller
              name="customerPhone"
              control={control}
              render={({ field }) => (
                <input
                  {...field}
                  type="tel"
                  className={`cf-input cf-input--phone${
                    errors.customerPhone ? " cf-input--error" : ""
                  }`}
                  placeholder="10-digit mobile number"
                  inputMode="numeric"
                  pattern="[6-9][0-9]{9}"
                  disabled={isSubmitting}
                  autoComplete="tel-national"
                  onChange={(event) => {
                    field.onChange(normalizeIndianMobile(event.target.value));
                  }}
                />
              )}
            />
          </div>
        </Field>

        {/* Email */}
        <Field
          label="Email Address"
          icon={Mail}
        >
          <Controller
            name="customerEmail"
            control={control}
            render={({ field }) => (
              <input
                {...field}
                type="email"
                className={`cf-input${
                  errors.customerEmail ? " cf-input--error" : ""
                }`}
                placeholder="your@email.com"
                disabled={isSubmitting}
                autoComplete="email"
                maxLength={254}
              />
            )}
          />
        </Field>
          </>
        )}

        {/* Message */}
        <Field
          label="Message (optional)"
          icon={MessageSquare}
        >
          <Controller
            name="message"
            control={control}
            render={({ field }) => (
              <textarea
                {...field}
                className={`cf-textarea${
                  errors.message ? " cf-input--error" : ""
                }`}
                placeholder="Any specific requirements or questions?"
                rows={3}
                disabled={isSubmitting}
                maxLength={1000}
              />
            )}
          />
        </Field>

        <div className="cf-divider" />

        {/* Checkboxes */}
        <div className="cf-checks">
          {/* Contact consent */}
          <Controller
            name="customerContactConsent"
            control={control}
            render={({ field }) => (
              <label
                className={`cf-check-label${
                  errors.customerContactConsent
                    ? " cf-check-label--error"
                    : ""
                }`}
              >
                <input
                  type="checkbox"
                  className="round-check"
                  checked={field.value}
                  onChange={field.onChange}
                  disabled={isSubmitting}
                />

                <span className="cf-check-text">
                  {LISTER_CONSENT_TEXT}
                </span>
              </label>
            )}
          />

          {/* Loan interest */}
          <Controller
            name="loanInterest"
            control={control}
            render={({ field }) => (
              <label className="cf-check-label">
                <input
                  type="checkbox"
                  className="round-check"
                  checked={field.value}
                  onChange={field.onChange}
                  disabled={isSubmitting}
                />

                <span className="cf-check-text">
                  I'm interested in{" "}
                  <Link to="/apnaloan" className="cf-loan-link">
                    Home Loans
                  </Link>
                </span>
              </label>
            )}
          />
        </div>

        {/* Submission status */}
        {submitStatus && (
          <div
            className={`cf-submit-status cf-submit-status--${submitStatus.type}`}
            role="alert"
            aria-live="polite"
          >
            <CheckCircle size={16} aria-hidden="true" />

            <span>{submitStatus.message}</span>
          </div>
        )}

        {turnstileWidget}

        {/* Submit */}
        <button
          type="submit"
          className="cf-submit"
          disabled={isSubmitting || !turnstileToken}
          aria-busy={isSubmitting}
        >
          {isSubmitting ? (
            <>
              <span
                className="cf-submit__spinner"
                aria-hidden="true"
              />
              Submitting…
            </>
          ) : (
            `Contact ${posterLabel}`
          )}
        </button>

        {/* Footer */}
        <div className="cf-footer-nudge">
          <Heart size={14} strokeWidth={2} aria-hidden="true" />
          <span>
            Still deciding? Shortlist this property to your favorites
          </span>
        </div>
      </form>
    </div>
  );
};

export default ContactFormm;