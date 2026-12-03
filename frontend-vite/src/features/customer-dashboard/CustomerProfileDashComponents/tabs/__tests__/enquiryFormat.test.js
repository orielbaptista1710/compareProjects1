import { describe, it, expect } from "vitest";
import { formatWhen, initialsOf, telHref } from "../enquiryFormat";

// 15 Dec 2026, 12:00 local
const NOW = new Date(2026, 11, 15, 12, 0, 0).getTime();
const ago = (ms) => new Date(NOW - ms).toISOString();
const MIN = 60 * 1000;
const HOUR = 60 * MIN;

describe("formatWhen", () => {
  it("says how long ago for the first day", () => {
    expect(formatWhen(ago(10 * 1000), NOW)).toBe("Just now");
    expect(formatWhen(ago(12 * MIN), NOW)).toBe("12 min ago");
    expect(formatWhen(ago(3 * HOUR), NOW)).toBe("3 h ago");
  });

  it("says Yesterday for the previous calendar day, then a short date", () => {
    expect(formatWhen(new Date(2026, 11, 14, 8, 0).toISOString(), NOW)).toBe("Yesterday");
    expect(formatWhen(new Date(2026, 11, 2, 8, 0).toISOString(), NOW)).toBe("2 Dec");
  });

  it("adds the year for an earlier year", () => {
    expect(formatWhen(new Date(2025, 10, 28, 8, 0).toISOString(), NOW)).toBe("28 Nov 2025");
  });

  it("returns nothing for a bad date", () => {
    expect(formatWhen("not a date", NOW)).toBe("");
  });
});

describe("initialsOf", () => {
  it("takes up to two initials", () => {
    expect(initialsOf("Asha Rao")).toBe("AR");
    expect(initialsOf("  priya  kumari  sharma ")).toBe("PK");
    expect(initialsOf("Meera")).toBe("M");
  });

  it("falls back to ? without a name", () => {
    expect(initialsOf(null)).toBe("?");
    expect(initialsOf("   ")).toBe("?");
  });
});

describe("telHref", () => {
  it("keeps only digits and +", () => {
    expect(telHref("+91 98765-43210\"><x")).toBe("tel:+919876543210");
  });
});
