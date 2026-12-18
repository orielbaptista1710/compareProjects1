// backend/fakeTests/customerSignupValidator.test.js
// Unit tests for the zod schema behind POST /api/customers/firebase-signup.
import { describe, it, expect } from "vitest";
import { customerSignupSchema } from "../validators/customerSignupValidator.js";

const parse = (body) => customerSignupSchema.safeParse(body);

describe("customerSignupSchema", () => {
  it("trims the name and stores it as plain text", () => {
    const r = parse({ customerName: "  <b>Asha</b> Rao  " });
    expect(r.success).toBe(true);
    expect(r.data.customerName).toBe("Asha Rao");
  });

  it("drops fields it doesn't know (role, isActive, agent…) instead of passing them on", () => {
    const r = parse({ customerName: "Asha", role: "admin", isActive: false, agent: { status: "approved" }, firebaseUid: "x" });
    expect(r.success).toBe(true);
    expect(r.data).toEqual({ customerName: "Asha" });
  });

  it.each([
    ["missing", {}],
    ["empty", { customerName: "" }],
    ["only spaces", { customerName: "   " }],
    ["over 100 chars", { customerName: "a".repeat(101) }],
    ["a number", { customerName: 42 }],
    ["an object", { customerName: { $gt: "" } }],
  ])("rejects a name that is %s", (_label, body) => {
    expect(parse(body).success).toBe(false);
  });

  it("accepts exactly 100 chars", () => {
    expect(parse({ customerName: "a".repeat(100) }).success).toBe(true);
  });

  it("phone is optional, trimmed, and capped at 20 chars", () => {
    expect(parse({ customerName: "Asha" }).data.customerPhone).toBeUndefined();
    expect(parse({ customerName: "Asha", customerPhone: " +919800000000 " }).data.customerPhone).toBe("+919800000000");
    expect(parse({ customerName: "Asha", customerPhone: "9".repeat(21) }).success).toBe(false);
    expect(parse({ customerName: "Asha", customerPhone: 9800000000 }).success).toBe(false);
  });

  // min(1) runs before the plain-text transform, so markup-only input passes the
  // schema as "". The Customer model's `required` rule is what rejects it
  // (covered in customerAuth.int.test.js).
  it("a name made only of markup comes out empty (the model must reject it)", () => {
    const r = parse({ customerName: "<script>alert(1)</script>" });
    expect(r.success).toBe(true);
    expect(r.data.customerName).toBe("");
  });
});
