// backend/fakeTests/turnstile.test.js
//
// Bot check on the public lead routes: a lead is only processed after
// Cloudflare confirms the one-time token, and every failure path refuses it.
// Cloudflare is mocked (global fetch); the controller is a stub.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express from "express";
import request from "supertest";

const controllerMock = vi.hoisted(() => ({
  createCustomerLead: vi.fn((req, res) => res.status(201).json({ success: true })),
  createDeveloperLead: vi.fn((req, res) => res.status(201).json({ success: true })),
}));
vi.mock("../controllers/leadController.js", () => controllerMock);

const { default: leadRoutes } = await import("../routes/leadRoutes.js");

const app = express();
app.use(express.json());
app.use("/api/leads", leadRoutes);

const cloudflareSays = (body) =>
  vi.fn().mockResolvedValue({ json: () => Promise.resolve(body) });

beforeEach(() => {
  process.env.TURNSTILE_SECRET_KEY = "test-secret";
  controllerMock.createCustomerLead.mockClear();
  controllerMock.createDeveloperLead.mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.TURNSTILE_SECRET_KEY;
});

describe.each([
  ["/api/leads/customer", "createCustomerLead"],
  ["/api/leads/developer", "createDeveloperLead"],
])("POST %s bot check", (url, handler) => {
  it("lets the lead through when Cloudflare confirms the token", async () => {
    const fetchMock = cloudflareSays({ success: true });
    vi.stubGlobal("fetch", fetchMock);

    const res = await request(app).post(url).send({ turnstileToken: "good-token" });

    expect(res.status).toBe(201);
    expect(controllerMock[handler]).toHaveBeenCalledOnce();
    const sent = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(sent).toEqual({ secret: "test-secret", response: "good-token" });
  });

  it("refuses a missing token without calling Cloudflare", async () => {
    const fetchMock = cloudflareSays({ success: true });
    vi.stubGlobal("fetch", fetchMock);

    const res = await request(app).post(url).send({});

    expect(res.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(controllerMock[handler]).not.toHaveBeenCalled();
  });

  it.each([123, { a: 1 }, "", "x".repeat(2049)])("refuses a malformed token (%j)", async (token) => {
    vi.stubGlobal("fetch", cloudflareSays({ success: true }));

    const res = await request(app).post(url).send({ turnstileToken: token });

    expect(res.status).toBe(403);
    expect(controllerMock[handler]).not.toHaveBeenCalled();
  });

  it("refuses a token Cloudflare rejects", async () => {
    vi.stubGlobal("fetch", cloudflareSays({ success: false, "error-codes": ["timeout-or-duplicate"] }));

    const res = await request(app).post(url).send({ turnstileToken: "used-token" });

    expect(res.status).toBe(403);
    expect(controllerMock[handler]).not.toHaveBeenCalled();
  });

  it("refuses the lead when Cloudflare cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network down")));

    const res = await request(app).post(url).send({ turnstileToken: "good-token" });

    expect(res.status).toBe(503);
    expect(controllerMock[handler]).not.toHaveBeenCalled();
  });

  it("refuses the lead when the secret is not configured", async () => {
    delete process.env.TURNSTILE_SECRET_KEY;
    const fetchMock = cloudflareSays({ success: true });
    vi.stubGlobal("fetch", fetchMock);

    const res = await request(app).post(url).send({ turnstileToken: "good-token" });

    expect(res.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(controllerMock[handler]).not.toHaveBeenCalled();
  });
});
