import { describe, it, expect } from "vitest";
import {
  broadcastMessageSchema, changePasswordSchema, customerSignupSchema, developerRequestSchema, enquirySchema, firstFormError,
  formErrors, passwordResetSchema,
} from "../formSchemas";

const signup = {
  customerName: "Asha Rao", customerEmail: "asha@example.com", customerPhone: "9876543210",
  customerPassword: "Secret12", confirmPassword: "Secret12", agencyName: "", reraAgentId: "", confirmedRole: true,
};

describe("formSchemas", () => {
  it("reports every signup problem at once, in the form's order", () => {
    const errors = formErrors(customerSignupSchema({ isAgent: true, finishing: false }), {
      ...signup, customerName: " A ", customerEmail: "a@b", customerPassword: "short", confirmPassword: "other", confirmedRole: false,
    });
    expect(Object.keys(errors)).toEqual(["customerName", "customerEmail", "customerPassword", "agencyName", "reraAgentId", "confirmedRole", "confirmPassword"]);
    expect(errors.confirmPassword).toBe("Passwords don't match");
  });

  it("asks owners for no agency, and a finished account for no password", () => {
    expect(formErrors(customerSignupSchema({ isAgent: false, finishing: false }), signup)).toEqual({});
    expect(formErrors(customerSignupSchema({ isAgent: false, finishing: true }), { ...signup, customerEmail: "", customerPassword: "", confirmPassword: "x" })).toEqual({});
  });

  it("gives the first message for one-toast forms", () => {
    const request = { developerFullName: "A", companyName: "Acme", developerEmail: "a@acme.com", developerPhone: "9876543210", developerContactConsent: true };
    expect(firstFormError(developerRequestSchema, { ...request, developerFullName: "  " })).toBe("Please fill in all fields.");
    expect(firstFormError(developerRequestSchema, request)).toBe("Please enter your full name.");
    expect(firstFormError(developerRequestSchema, { ...request, developerFullName: "Asha" })).toBe("");
    expect(firstFormError(enquirySchema, { customerName: "Asha", customerPhone: "1234567890", customerEmail: "a@acme.com", customerContactConsent: true })).toMatch(/10-digit/);
    expect(firstFormError(changePasswordSchema, { currentPassword: "x", newPassword: "longenough", confirmPassword: "no" })).toBe("Passwords do not match.");
    expect(firstFormError(passwordResetSchema, { username: "dev", phone: "12", note: "" })).toBe("Enter a valid phone number.");
  });

  it("accepts only pages on this site as a broadcast link", () => {
    const ok = (link) => broadcastMessageSchema.safeParse({ title: "Hi", body: "There", link }).success;
    expect([ok("/property/1"), ok("//evil.com"), ok("https://evil.com")]).toEqual([true, false, false]);
  });
});
