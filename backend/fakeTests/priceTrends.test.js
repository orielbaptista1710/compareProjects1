// backend/fakeTests/priceTrends.test.js
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from "vitest";
import request from "supertest";
import app from "./helpers/testApp.js";
import { startTestDb, stopTestDb, clearTestDb } from "./helpers/db.js";
import { clearCache } from "../utils/withCache.js";
import PriceTrend, { TREND_YEARS } from "../models/PriceTrend.js";

beforeAll(startTestDb);
afterAll(stopTestDb);
afterEach(async () => {
  clearCache();
  await clearTestDb();
  vi.restoreAllMocks();
});

const project = (city, i, price, overrides = {}) => ({
  city,
  sourceUrl: `https://example.com/${city}/${i}`,
  ...Object.fromEntries(TREND_YEARS.map((y, n) => [`ppsqft_${y}`, price + n * 100])),
  ...overrides,
});
const projects = (city, count, price) => Array.from({ length: count }, (_, i) => project(city, i, price));
const getTrends = () => request(app).get("/api/price-trends");

describe("GET /api/price-trends", () => {
  it("is public and returns the yearly median per city, without project details", async () => {
    await PriceTrend.insertMany(projects("Pune", 20, 1000));

    const res = await getTrends();

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([
      {
        city: "Pune",
        projects: 20,
        series: TREND_YEARS.map((year, n) => ({ year, pricePerSqft: 1000 + n * 100 })),
      },
    ]);
  });

  it("ignores broken rows, extreme outliers and repeated flat sizes", async () => {
    await PriceTrend.insertMany([
      ...projects("Pune", 20, 1000),
      project("Pune", 0, 1000), // same project, another flat size
      project("Pune", "text", 1000, { ppsqft_2021: "#DIV/0!" }),
      project("Pune", "zero", 1000, { ppsqft_2026: 0 }),
      project("Pune", "typo", 1000000),
    ]);

    const [pune] = (await getTrends()).body.data;

    expect(pune.projects).toBe(21); // 20 + the outlier
    expect(pune.series[0].pricePerSqft).toBe(1000);
  });

  it("leaves out cities with too few projects and lists the biggest city first", async () => {
    await PriceTrend.insertMany([
      ...projects("Tiny", 19, 1000),
      ...projects("Pune", 20, 1000),
      ...projects("Mumbai", 25, 3000),
    ]);

    const { body } = await getTrends();

    expect(body.data.map((c) => c.city)).toEqual(["Mumbai", "Pune"]);
  });

  it("returns an empty list when there is no data", async () => {
    expect((await getTrends()).body).toEqual({ success: true, data: [] });
  });

  it("does not leak database errors", async () => {
    vi.spyOn(PriceTrend, "aggregate").mockRejectedValue(new Error("secret db detail"));

    const res = await getTrends();

    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain("secret db detail");
  });
});
