// Zod rules for the website's forms: one place for the shared fields, so every
// form asks for the same thing in the same words. The listing form has its own
// (propertySchema.js), as does the property contact form (ContactFormm.jsx).
import { z } from "zod";
import { isValidEmail } from "./emailValidation";

const email = (message) => z.string().trim().refine(isValidEmail, message);
const mobile = (message) => z.string().trim().regex(/^[6-9]\d{9}$/, message);
const agreed = (message) => z.literal(true, { error: message });

/** { field: first message }, in the form's order. {} when everything is valid. */
export const formErrors = (schema, values) => {
  const errors = {};
  for (const { path, message } of schema.safeParse(values).error?.issues ?? []) errors[path[0]] ??= message;
  return errors;
};
/** The first message only, for forms that show one toast. "" when valid. */
export const firstFormError = (schema, values) => Object.values(formErrors(schema, values))[0] ?? "";

export const PASSWORD_RULES = [
  { test: (pw) => pw.length >= 8, label: "At least 8 characters" },
  { test: (pw) => /[A-Z]/.test(pw), label: "One uppercase letter" },
  { test: (pw) => /[0-9]/.test(pw), label: "One number" },
  { test: (pw) => /[^A-Za-z0-9]/.test(pw), label: "One special character" },
];
export const passwordScore = (pw) => PASSWORD_RULES.filter((rule) => rule.test(pw)).length;

const bothFields = "Please fill in both fields.";
export const customerLoginSchema = z.object({
  emailOrPhone: z.string().trim().min(1, bothFields),
  customerPassword: z.string().min(1, bothFields),
});
export const resetEmailSchema = z.object({
  emailOrPhone: email("Enter your email address above, then click Forgot Password."),
});

/** finishing: the Firebase account exists already, so no email or password is asked for. */
export const customerSignupSchema = ({ isAgent, finishing }) =>
  z.object({
    customerName: z.string().trim().min(2, "Enter your full name (at least 2 characters)").max(100, "Name is too long"),
    ...(!finishing && { customerEmail: email("Enter a valid email address") }),
    customerPhone: z.string().trim().regex(/^\d{10}$/, "Enter a 10-digit WhatsApp number"),
    ...(!finishing && {
      customerPassword: z.string().refine((pw) => passwordScore(pw) >= 3, "Password is too weak. Follow the rules under the password."),
      confirmPassword: z.string(),
    }),
    ...(isAgent && {
      agencyName: z.string().trim().min(2, "Enter your agency name").max(150, "Agency name is too long"),
      reraAgentId: z.string().trim().min(3, "Enter your RERA agent registration number").max(100, "Registration number is too long"),
    }),
    confirmedRole: agreed(isAgent ? "Please confirm you're a RERA-registered agent" : "Please confirm you're the owner"),
  }).refine((form) => finishing || form.customerPassword === form.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords don't match",
    when: () => true, // shown together with the other problems, not after them
  });

// Settings page; the backend has the same rules (customerProfileSchema)
export const customerProfileSchema = z.object({
  customerName: z.string().trim().min(2, "Enter your full name (at least 2 characters)").max(100, "Name is too long"),
  customerPhone: z.string().transform((value) => value.replace(/[\s-]/g, "")).pipe(z.string().regex(/^(\+?91|0)?[6-9]\d{9}$/, "Enter a valid 10-digit mobile number")),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password."),
  newPassword: z.string().min(8, "Password must be at least 8 characters."),
  confirmPassword: z.string(),
}).refine((form) => form.newPassword === form.confirmPassword, { path: ["confirmPassword"], message: "Passwords do not match." });

const bothLogin = "Please enter both username and password";
export const developerLoginSchema = z.object({
  username: z.string().trim().min(1, bothLogin),
  password: z.string().min(1, bothLogin),
});

// Admin's Developers tab. The backend has the same rules (requestValidators.js).
export const newDeveloperSchema = z.object({
  displayName: z.string().trim().min(2, "Enter a name of 2 to 100 characters").max(100, "Enter a name of 2 to 100 characters"),
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,50}$/, "Use 3 to 50 letters, numbers, dots, dashes or underscores"),
  companyName: z.string().trim().max(200, "Company name is too long"),
  email: z.string().trim().refine((value) => !value || isValidEmail(value), "Enter a valid email address"),
  phone: z.string().trim().regex(/^([6-9]\d{9})?$/, "Enter a 10-digit mobile number"),
});

const nameAndPhone = "Please enter your username and phone number.";
export const passwordResetSchema = z.object({
  username: z.string().trim().min(1, nameAndPhone).max(50, "Username is too long"),
  phone: z.string().trim().min(1, nameAndPhone).min(7, "Enter a valid phone number.").max(20, "Enter a valid phone number."),
  note: z.string().trim().max(500, "Note is too long"),
});

const allFields = "Please fill in all fields.";
export const developerRequestSchema = z.object({
  developerFullName: z.string().trim().min(1, allFields).min(2, "Please enter your full name.").max(100, "Name is too long"),
  companyName: z.string().trim().min(1, allFields).max(200, "Company name is too long"),
  developerEmail: z.string().trim().min(1, allFields).refine(isValidEmail, "Enter a valid email address."),
  developerPhone: z.string().trim().min(1, allFields).regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number."),
  developerContactConsent: agreed("Please agree to be contacted so our team can call you."),
});

export const enquirySchema = z.object({
  customerName: z.string().trim().min(2, "Enter your full name").max(100, "Name is too long"),
  customerPhone: mobile("Enter a valid 10-digit mobile number"),
  customerEmail: email("Enter a valid email address"),
  customerContactConsent: agreed("Please agree to be contacted"),
});

export const supportSchema = z.object({
  name: z.string().trim().min(1, "Enter your full name"),
  email: z.string().trim().min(1, "Enter your email address").refine(isValidEmail, "Enter a valid email address"),
  message: z.string().trim().min(1, "Enter a message"),
});

// Limits follow what a phone shows; the backend has the same (broadcastValidator.js)
export const TITLE_MAX = 65;
export const BODY_MAX = 240;
export const broadcastMessageSchema = z.object({
  title: z.string().trim().min(1).max(TITLE_MAX),
  body: z.string().trim().min(1).max(BODY_MAX),
  link: z.string().max(300).regex(/^\/(?![/\\])\S*$/),
});

// Shown to the poster or agent as the reason
export const reasonSchema = z.string().trim().min(1).max(500);
