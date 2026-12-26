import { describe, it, expect } from "vitest";
import { monthlyEmi, yearlySchedule } from "../emi";

describe("monthlyEmi", () => {
  it("matches bank calculators for ₹50 lakh, 8.5%, 20 years", () => {
    expect(Math.round(monthlyEmi(5000000, 8.5, 240))).toBe(43391);
  });

  it("splits the loan evenly at 0% interest", () => {
    expect(monthlyEmi(120000, 0, 12)).toBe(10000);
  });

  it("returns 0 for an empty loan or tenure", () => {
    expect(monthlyEmi(0, 8.5, 240)).toBe(0);
    expect(monthlyEmi(5000000, 8.5, 0)).toBe(0);
  });
});

describe("yearlySchedule", () => {
  it("repays the whole principal and ends at a zero balance", () => {
    const rows = yearlySchedule(5000000, 8.5, 240);
    expect(rows).toHaveLength(20);
    const paid = rows.reduce((s, r) => s + r.principal, 0);
    expect(paid).toBeCloseTo(5000000, 0);
    expect(rows.at(-1).balance).toBeCloseTo(0, 0);
  });

  it("adds a part year for tenures that are not whole years", () => {
    expect(yearlySchedule(100000, 10, 18)).toHaveLength(2);
  });
});
