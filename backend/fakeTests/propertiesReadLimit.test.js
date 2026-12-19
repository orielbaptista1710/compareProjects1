// backend/fakeTests/propertiesReadLimit.test.js
//
// GET /api/properties (the /properties page) is behind readLimiter. Limiters
// are switched off under NODE_ENV=test (rateLimiters.js `skip`), so this file
// loads a fresh copy of rateLimiters.js with NODE_ENV=production and drives
// the real limiter on a tiny app.
//
// Many Indian mobile users share one carrier IP (CGNAT), and every filter
// click on the page is a request, so 120/min per IP is too tight.
import { describe, it, expect, vi, afterEach } from "vitest";
import express from "express";
import request from "supertest";
import propertyRoutes from "../routes/propertyRoutes.js";
import { readLimiter } from "../middleware/rateLimiters.js";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

const findRouteLayer = (router, path, method) =>
  router.stack.find((layer) => layer.route?.path === path && layer.route?.methods?.[method]);

async function liveLimiterApp() {
  vi.stubEnv("NODE_ENV", "production");
  vi.resetModules();
  const { readLimiter: liveReadLimiter } = await import("../middleware/rateLimiters.js");
  const app = express();
  app.get("/list", liveReadLimiter, (_req, res) => res.json({ ok: true }));
  return app;
}

async function statusesFor(app, count) {
  const statuses = [];
  for (let i = 0; i < count; i += 1) {
    statuses.push((await request(app).get("/list")).status);
  }
  return statuses;
}

describe("GET /api/properties rate limit", () => {
  it("is wired to readLimiter", () => {
    const layer = findRouteLayer(propertyRoutes, "/", "get");
    expect(layer.route.stack.map((l) => l.handle)).toContain(readLimiter);
  });

  it("allows 300 requests a minute from one IP", async () => {
    const statuses = await statusesFor(await liveLimiterApp(), 300);
    expect(statuses.filter((s) => s !== 200)).toEqual([]);
  });

  it("still blocks a flood: request 301 in the same minute gets 429", async () => {
    const statuses = await statusesFor(await liveLimiterApp(), 301);
    expect(statuses.at(-1)).toBe(429);
  });
});
