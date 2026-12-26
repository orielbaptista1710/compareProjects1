import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import Disclaimer from "../Disclaimer";
import { CONSENT_KEY, CONSENT_VERSION, hasConsent } from "../../../utils/visitorChoices";

const saved = () => JSON.parse(localStorage.getItem(CONSENT_KEY));
const popup = () => screen.queryByRole("dialog", { name: /check before you decide/i });

describe("Disclaimer cookie choice", () => {
  beforeEach(() => localStorage.clear());

  it("shows until a choice is saved", () => {
    render(<Disclaimer />);
    expect(popup()).toBeInTheDocument();
  });

  it("stays hidden when a current choice exists", () => {
    localStorage.setItem(CONSENT_KEY, JSON.stringify({ version: CONSENT_VERSION, analytics: false }));
    render(<Disclaimer />);
    expect(popup()).not.toBeInTheDocument();
  });

  it("asks again when the saved choice is from an older version", () => {
    localStorage.setItem(CONSENT_KEY, JSON.stringify({ version: CONSENT_VERSION - 1, analytics: true }));
    render(<Disclaimer />);
    expect(popup()).toBeInTheDocument();
  });

  it("Allow all saves analytics on and closes after the exit animation", () => {
    render(<Disclaimer />);
    fireEvent.click(screen.getByRole("button", { name: "Allow all cookies" }));
    expect(saved().analytics).toBe(true);
    expect(hasConsent("analytics")).toBe(true);
    fireEvent.animationEnd(popup());
    expect(popup()).not.toBeInTheDocument();
  });

  it("Reject optional saves analytics off", () => {
    render(<Disclaimer />);
    fireEvent.click(screen.getByRole("button", { name: "Reject optional" }));
    expect(saved().analytics).toBe(false);
    expect(hasConsent("analytics")).toBe(false);
    expect(hasConsent("essential")).toBe(true);
  });

  it("Manage cookies saves the switch state", () => {
    render(<Disclaimer />);
    fireEvent.click(screen.getByRole("button", { name: "Manage cookies" }));
    const analytics = screen.getByRole("switch", { name: /analytics/i });
    expect(analytics).not.toBeChecked();
    fireEvent.click(analytics);
    fireEvent.click(screen.getByRole("button", { name: "Save choices" }));
    expect(saved().analytics).toBe(true);
  });
});
