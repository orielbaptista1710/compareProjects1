// backend/fakeTests/appCustomerLead.test.js
//
// POST /api/customers/leads: the mobile app's enquiry form. Same lead as the
// website's form, with a Firebase sign-in instead of the Turnstile check.
import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";

const { verifyIdToken, exists, ingestEnquiry } = vi.hoisted(() => ({
  verifyIdToken: vi.fn(),
  exists: vi.fn(),
  ingestEnquiry: vi.fn(),
}));
vi.mock("../config/firebaseAdmin.js", () => ({ default: { auth: () => ({ verifyIdToken }) } }));
vi.mock("../models/Customer.js", () => ({ default: { exists } }));
vi.mock("../config/prisma.js", () => ({ default: {} }));
vi.mock("../services/leadIngestService.js", () => ({ ingestEnquiry, CONSENT_VERSION_BUYER: "v" }));
vi.mock("../services/notificationService.js", () => ({ notifyNewEnquiry: vi.fn() }));
// Would refuse every request if the route used it.
vi.mock("../middleware/verifyTurnstile.js", () => ({ default: (req, res) => res.status(403).end() }));

const { default: customerRoutes } = await import("../routes/customerRoutes.js");
const app = express();
app.use(express.json());
app.use("/api/customers", customerRoutes);

const LEAD = {
  customerName: "Asha Rao",
  customerEmail: "asha@example.com",
  customerPhone: "9876543210",
  source: "property_page_contact",
  propertyId: "64b7f0c2a1b2c3d4e5f60718",
  customerContactConsent: true,
};
const send = (body = LEAD, token = "good") => {
  const req = request(app).post("/api/customers/leads");
  return (token ? req.set("Authorization", `Bearer ${token}`) : req).send(body);
};

beforeEach(() => {
  verifyIdToken.mockReset().mockImplementation(async (t) => {
    if (t !== "good") throw Object.assign(new Error("bad"), { code: "auth/argument-error" });
    return { uid: "u1" };
  });
  exists.mockReset().mockResolvedValue(null);
  ingestEnquiry.mockReset().mockResolvedValue({ status: "created", id: "e1", listing: null });
});

describe("POST /api/customers/leads", () => {
  it("stores the enquiry on the app channel, without needing a customer profile", async () => {
    const res = await send();
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ success: true, id: "e1" });
    expect(ingestEnquiry.mock.calls[0][0]).toMatchObject({ channel: "app", category: "buyer", propertyId: LEAD.propertyId });
  });

  it("refuses a missing or invalid sign-in", async () => {
    expect((await send(LEAD, null)).status).toBe(401);
    expect((await send(LEAD, "forged")).status).toBe(401);
    expect(ingestEnquiry).not.toHaveBeenCalled();
  });

  it("refuses a suspended customer", async () => {
    exists.mockResolvedValue({ _id: "c1" });
    expect((await send()).status).toBe(403);
    expect(ingestEnquiry).not.toHaveBeenCalled();
  });

  it("needs the consent tick, like the website's form", async () => {
    expect((await send({ ...LEAD, customerContactConsent: false })).status).toBe(400);
    expect(ingestEnquiry).not.toHaveBeenCalled();
  });
});
