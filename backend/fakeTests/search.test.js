// backend/fakeTests/search.test.js
import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import express from "express";
import mongoose from "mongoose";
import request from "supertest";
import { startTestDb, stopTestDb, clearTestDb } from "./helpers/db.js";
import { createProperty } from "./helpers/fixtures.js";
import Property from "../models/Property.js";
import { searchProperties } from "../controllers/searchController.js";
import { buildSearchIntent, sanitiseQuery, searchCache } from "../services/searchService.js";
import errorHandler from "../middleware/errorMiddleware.js";
import propertyRoutes from "../routes/propertyRoutes.js";
import { searchLimiter } from "../middleware/rateLimiters.js";

// Only the search handler is mounted — this endpoint is public, so the test
// app doesn't need (and doesn't load) any auth routes.
const app = express();
app.get("/api/properties/search", searchProperties);
app.use(errorHandler);

const search = (query, extra = "") =>
  request(app).get(`/api/properties/search?query=${encodeURIComponent(query)}${extra}`);

const ownerId = new mongoose.Types.ObjectId();
const listing = (overrides = {}) =>
  createProperty({ userId: ownerId, status: "approved", ...overrides });

beforeAll(async () => {
  await startTestDb();
  await Property.createIndexes(); // $text needs PropertyTextIndex to exist
});

afterAll(async () => {
  await stopTestDb();
});

afterEach(async () => {
  searchCache.flushAll();
  await clearTestDb();
});

describe("GET /api/properties/search", () => {
  it("returns an empty result for missing, too-short or non-string queries", async () => {
    for (const path of ["", "?query=a", "?query[$ne]=x", "?query=a&query=b"]) {
      const res = await request(app).get(`/api/properties/search${path}`);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ properties: [], fuzzy: false });
    }
  });

  it("finds a listing by project name", async () => {
    await listing({ title: "Lodha Skyline Towers" });

    const res = await search("skyline");

    expect(res.body.fuzzy).toBe(false);
    expect(res.body.properties.map((p) => p.title)).toEqual(["Lodha Skyline Towers"]);
  });

  it("never returns pending, rejected or suspended listings", async () => {
    await listing({ title: "Hidden Orchid Pending", status: "pending" });
    await listing({ title: "Hidden Orchid Rejected", status: "rejected" });
    await listing({ title: "Hidden Orchid Suspended", status: "suspended" });

    for (const q of ["orchid", "orchd", "hidden"]) {
      const res = await search(q);
      expect(res.body.properties).toEqual([]);
    }
  });

  it("does not return arbitrary listings for a query that matches nothing", async () => {
    await listing({ title: "Prestige Lakeside" });

    const res = await search("xq");

    expect(res.body.properties).toEqual([]);
  });

  it("falls back to a fuzzy match for typos and flags it", async () => {
    await listing({ title: "Prestige Lakeside" });

    const res = await search("prestge");

    expect(res.body.fuzzy).toBe(true);
    expect(res.body.properties[0].title).toBe("Prestige Lakeside");
  });

  it("finds project names that contain digits", async () => {
    await listing({ title: "M3M Golf Estate" });

    const res = await search("m3m");

    expect(res.body.fuzzy).toBe(false);
    expect(res.body.properties.map((p) => p.title)).toEqual(["M3M Golf Estate"]);
  });

  it("keeps parsed filters on fuzzy matches", async () => {
    // Title is almost the query itself, so Fuse would match it if the
    // price filter weren't applied — the listing costs ₹2 crore.
    await listing({ title: "Prestige 2 BHK under 50 lakh", bhk: 2, price: 20_000_000 });

    const res = await search("prestge 2 bhk under 50 lakh");

    expect(res.body.properties).toEqual([]);
  });

  it("clamps limit to 1–10 and defaults to 5", async () => {
    for (let i = 0; i < 12; i++) {
      await listing({ title: `Godrej Meadows Wing ${i}` });
    }

    expect((await search("godrej", "&limit=50")).body.properties).toHaveLength(10);
    expect((await search("godrej", "&limit=abc")).body.properties).toHaveLength(5);
    expect((await search("godrej", "&limit=0")).body.properties).toHaveLength(1);
  });

  it("shows identical duplicate listings only once", async () => {
    for (let i = 0; i < 3; i++) {
      await listing({ title: "Hiranandani Gardens", locality: "Powai", price: 9000000 });
    }
    await listing({ title: "Hiranandani Gardens", locality: "Powai", price: 12000000 });

    const res = await search("hiranandani", "&limit=5");

    expect(res.body.properties).toHaveLength(2);
  });

  it("returns only card fields and at most one gallery image", async () => {
    await listing({
      title: "Kalpataru Vista",
      projectName: "Vista",
      galleryImages: [{ url: "a.jpg" }, { url: "b.jpg" }, { url: "c.jpg" }],
    });

    const [result] = (await search("kalpataru")).body.properties;

    expect(result.projectName).toBe("Vista"); // the dropdown's short name
    expect(result.galleryImages).toHaveLength(1);
    expect(result).not.toHaveProperty("userId");
    expect(result).not.toHaveProperty("address");
    expect(result).not.toHaveProperty("description");
  });

  it("filters by bhk and price when the query has no name words", async () => {
    await listing({ title: "Match", bhk: 2, price: 4_000_000 });
    await listing({ title: "Too Pricey", bhk: 2, price: 6_000_000 });
    await listing({ title: "Wrong Bhk", bhk: 3, price: 3_000_000 });

    const res = await search("2 bhk under 50 lakh");

    expect(res.body.properties.map((p) => p.title)).toEqual(["Match"]);
  });

  it("filters by property type and location", async () => {
    await listing({ title: "Pune Flat", city: "Pune", locality: "Baner", propertyType: "Flats/Apartments" });
    await listing({ title: "Pune Villa", city: "Pune", locality: "Baner", propertyType: "Villa" });
    await listing({ title: "Mumbai Flat", city: "Mumbai", propertyType: "Flats/Apartments" });

    const res = await search("flats in pune");

    expect(res.body.properties.map((p) => p.title)).toEqual(["Pune Flat"]);
  });

  it("serves repeat queries from cache until the cache is flushed", async () => {
    await listing({ title: "Oberoi Esquire" });
    await search("oberoi");

    await listing({ title: "Oberoi Splendor" });
    expect((await search("oberoi")).body.properties).toHaveLength(1);

    searchCache.flushAll();
    expect((await search("oberoi")).body.properties).toHaveLength(2);
  });
});

// The dropdown sits under the home page's Projects / Buy / Rent tabs and sends
// the same params the tab sends to /properties (listedBy=developer, intent=buy,
// intent=rent). A rental's price is per month, so it must never show up as a
// sale.
describe("search follows the Projects / Buy / Rent tab", () => {
  const seed = async () => {
    await listing({ title: "Skyline Sale Flat", listedBy: "owner" });
    await listing({ title: "Skyline Rental Flat", listedBy: "owner", listingType: "rent", price: 30_000 });
    await listing({ title: "Skyline Developer Project", listedBy: "developer" });
  };
  const titles = (res) => res.body.properties.map((p) => p.title).sort();

  it("leaves rentals out when no tab is sent", async () => {
    await seed();
    expect(titles(await search("skyline"))).toEqual(["Skyline Developer Project", "Skyline Sale Flat"]);
  });

  it("Buy leaves rentals out", async () => {
    await seed();
    expect(titles(await search("skyline", "&intent=buy"))).toEqual([
      "Skyline Developer Project",
      "Skyline Sale Flat",
    ]);
  });

  it("Rent returns only rentals, marked so the card can say per month", async () => {
    await seed();
    const res = await search("skyline", "&intent=rent");
    expect(titles(res)).toEqual(["Skyline Rental Flat"]);
    expect(res.body.properties[0].listingType).toBe("rent");
  });

  it("Projects returns only developer listings", async () => {
    await seed();
    expect(titles(await search("skyline", "&listedBy=developer"))).toEqual(["Skyline Developer Project"]);
  });

  it("caches each tab separately", async () => {
    await seed();
    await search("skyline", "&intent=rent");
    expect(titles(await search("skyline", "&intent=buy"))).not.toContain("Skyline Rental Flat");
  });

  it("treats unknown or object-shaped tab values as no tab", async () => {
    await seed();
    const noTab = titles(await search("skyline"));
    for (const extra of ["&intent=lease", "&intent[$ne]=x", "&listedBy=admin", "&listedBy[$ne]=x"]) {
      searchCache.flushAll();
      const res = await search("skyline", extra);
      expect(res.status, extra).toBe(200);
      expect(titles(res), extra).toEqual(noTab);
    }
  });
});

describe("search routes", () => {
  const routePaths = () => propertyRoutes.stack.map((l) => l.route?.path).filter(Boolean);

  it("rate-limits the dropdown search", () => {
    const layer = propertyRoutes.stack.find((l) => l.route?.path === "/search");
    expect(layer.route.stack.map((l) => l.handle)).toContain(searchLimiter);
  });

  // Unused by the frontend, and it returned owner/agent pincodes.
  it("no longer serves /location-options", () => {
    expect(routePaths()).not.toContain("/location-options");
  });
});

describe("buildSearchIntent", () => {
  it("reads 1 RK as 0 bedrooms, but not the place RK Puram", () => {
    expect(buildSearchIntent("1 rk in thane").filters.bhk).toBe(0);
    expect(buildSearchIntent("flats in rk puram").filters.bhk).toBeUndefined();
    expect(buildSearchIntent("flats in sector 1 rk puram").filters.bhk).toBeUndefined();
  });

  it("parses prices with and without units", () => {
    expect(buildSearchIntent("under 50").filters.price).toEqual({ $lte: 5_000_000 });
    expect(buildSearchIntent("under 1.5 cr").filters.price).toEqual({ $lte: 15_000_000 });
    expect(buildSearchIntent("above 50 lakh under 1 crore").filters.price)
      .toEqual({ $gte: 5_000_000, $lte: 10_000_000 });
    expect(buildSearchIntent("between 50 and 80 lakh").filters.price)
      .toEqual({ $gte: 5_000_000, $lte: 8_000_000 });
    expect(buildSearchIntent("between 50 and 1 cr").filters.price)
      .toEqual({ $gte: 5_000_000, $lte: 10_000_000 });
  });

  it("doesn't read an area as a price", () => {
    expect(buildSearchIntent("above 500 sqft").filters.price).toBeUndefined();
    expect(buildSearchIntent("under 1000 sq ft").filters.price).toBeUndefined();
  });

  it("maps keywords to the stored property type and furnishing values", () => {
    expect(buildSearchIntent("3 bhk flats").filters.propertyType).toBe("Flats/Apartments");
    expect(buildSearchIntent("godown in bhiwandi").filters.propertyType).toBe("Industrial Warehouse/Godown");
    expect(buildSearchIntent("unfurnished villa").filters.furnishing).toEqual({ $in: ["Unfurnished"] });
    expect(buildSearchIntent("semi-furnished").filters.furnishing).toEqual({ $in: ["Semi Furnished"] });
  });

  it("only treats a standalone 'in' as a location marker", () => {
    expect(buildSearchIntent("mountain view").locationTerms).toEqual(["mountain"]);
    expect(buildSearchIntent("villa in goa under 2 cr").locationTerms).toEqual(["goa"]);
  });

  it("keeps filter words out of the text query", () => {
    expect(buildSearchIntent("2 bhk under 50 lakh").textQuery).toBe("");
    expect(buildSearchIntent("lodha flats in thane").textQuery).toBe("lodha thane");
  });
});

describe("sanitiseQuery", () => {
  it("strips symbols, $text negation and caps length", () => {
    expect(sanitiseQuery("flat -pune")).toBe("flat pune");
    expect(sanitiseQuery("semi-furnished")).toBe("semi-furnished");
    expect(sanitiseQuery('{"$gt":""}')).toBe("gt");
    expect(sanitiseQuery("x".repeat(500))).toHaveLength(100);
  });
});
