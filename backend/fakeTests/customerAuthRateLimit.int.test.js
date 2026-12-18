// backend/fakeTests/customerAuthRateLimit.int.test.js
//
// Fires real requests at the customer auth limiters. rateLimiters.js reads
// NODE_ENV once at import and skips every limiter under 'test', so this file
// switches NODE_ENV before importing the routes. It lives in its own file so
// live limiters can't leak into other suites (vitest isolates modules per file).
//
// Requests use bodies the route rejects before Firebase or Mongo (400/401), so
// no database is needed: the limiter runs first either way.
import { describe, it, expect, vi, afterAll } from "vitest";
import request from "supertest";
import express from "express";

vi.mock("../config/firebaseAdmin.js", () => ({
  default: { auth: () => ({ verifyIdToken: vi.fn() }) },
}));

const previousEnv = process.env.NODE_ENV;
process.env.NODE_ENV = "development";
const { default: customerRoutes } = await import("../routes/customerRoutes.js");
process.env.NODE_ENV = previousEnv;
afterAll(() => { process.env.NODE_ENV = previousEnv; });

function freshApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/customers", customerRoutes);
  return app;
}

// customerAuthLimiter (signup + login share one counter): 30 per 15 min per IP.
// Note: every test in this file shares that counter (same module, same IP),
// so the first test spends the 30 and the later ones start already limited.
describe("customerAuthLimiter on signup and login", () => {
  const app = freshApp();

  it("allows 30 attempts, then answers 429", async () => {
    for (let i = 0; i < 30; i++) {
      const res = await request(app).post("/api/customers/firebase-login").send({});
      expect(res.status).toBe(400);
    }
    const blocked = await request(app).post("/api/customers/firebase-login").send({});
    expect(blocked.status).toBe(429);
  });

  it("signup shares the same counter as login (still 429)", async () => {
    const res = await request(app).post("/api/customers/firebase-signup").send({});
    expect(res.status).toBe(429);
  });

  // KNOWN-BROKEN (risk #5): API_CONTRACT.md says every error, 429 included,
  // carries `message`, and the login/signup pages show `data.message`. The
  // limiter sends { error: '...' }, so users see "Login failed. Please try
  // again." and keep retrying.
  it.fails("KNOWN-BROKEN: the 429 body carries a `message` the page can show", async () => {
    const res = await request(app).post("/api/customers/firebase-login").send({});
    expect(res.status).toBe(429);
    expect(res.body.message).toEqual(expect.any(String));
  });
});
