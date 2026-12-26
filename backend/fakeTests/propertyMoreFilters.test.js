// backend/fakeTests/propertyMoreFilters.test.js
//
// The extra filter-panel params of GET /api/properties and GET /api/properties/developers.
// All public, so there is no 401/403 case.
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import app from "./helpers/testApp.js";
import { startTestDb, stopTestDb, clearTestDb } from "./helpers/db.js";
import { createProperty } from "./helpers/fixtures.js";
import { invalidatePropertyCaches } from "../utils/propertyCache.js";
import Property from "../models/Property.js";

beforeAll(startTestDb);
afterAll(stopTestDb);

const daysAgo = (n) => new Date(Date.now() - n * 24 * 60 * 60 * 1000);
const titles = async (query) => {
  const res = await request(app).get(`/api/properties?${query}`);
  expect(res.status).toBe(200);
  return res.body.data.map((p) => p.title).sort();
};

describe("GET /api/properties — extra filters", () => {
  beforeEach(async () => {
    invalidatePropertyCaches();
    await clearTestDb();
    const base = { status: "approved" };
    await createProperty({
      ...base, title: "A", bathrooms: 2, ageOfProperty: "New Property", developerName: "Lodha Group", listingType: "sale",
      reraApproved: true, featured: true, coverImage: { url: "https://x.test/a.jpg" }, floor: 3, amenities: ["Gymnasium"], area: { value: 1000, unit: "sqft" },
    });
    await createProperty({
      ...base, title: "B", bathrooms: 5, ageOfProperty: "5-10 Years Old", developerName: "Godrej Properties", listingType: "resale",
      floor: 12, security: ["Intercom Facility"], area: { value: 100, unit: "sqmts" },
    });
    await createProperty({ ...base, title: "C", ageOfProperty: "15+ Years", area: { value: 5000, unit: "sqft" } });
    await createProperty({ title: "Pending", status: "pending", bathrooms: 2, reraApproved: true });
    // Mongoose sets createdAt itself, so older dates are written directly.
    await Property.collection.updateOne({ title: "B" }, { $set: { createdAt: daysAgo(20) } });
    await Property.collection.updateOne({ title: "C" }, { $set: { createdAt: daysAgo(200) } });
  });

  it.each([
    ["bathrooms=2", ["A"]],
    ["bathrooms=2&bathrooms=4%2B", ["A", "B"]],
    ["age=new", ["A"]],
    ["age=5-10&age=10%2B", ["B", "C"]],
    ["developer=Lodha%20Group", ["A"]],
    ["developer=Lodha%20Group&developer=Godrej%20Properties", ["A", "B"]],
    ["saleType=resale", ["B"]],
    ["saleType=new", ["A", "C"]],
    ["reraApproved=true", ["A"]],
    ["featured=true", ["A"]],
    ["hasPhotos=true", ["A"]],
    ["postedWithin=7", ["A"]],
    ["postedWithin=30", ["A", "B"]],
    ["floorMin=2&floorMax=5", ["A"]],
    ["floorMin=10", ["B"]],
    ["amenities=Gym", ["A"]],
    ["amenities=Intercom", ["B"]],
    // 100 sq m is 1,076 sq ft, about 120 sq yd
    ["areaMin=900&areaMax=1100&areaUnit=sqft", ["A", "B"]],
    ["areaMin=90&areaMax=110&areaUnit=sqm", ["A", "B"]],
    ["areaMin=115&areaMax=125&areaUnit=sqyd", ["B"]],
    ["reraApproved=true&bathrooms=5", []],
    ["bathrooms=2&bhk=1&bhk=5%2B", []],
    ["reraApproved=true&search=A&amenities=Gym", ["A"]],
  ])("%s", async (query, expected) => {
    expect(await titles(query)).toEqual(expected);
  });

  it.each([
    "bathrooms=abc", "bathrooms[$gt]=0", "age=constructor", "developer[$ne]=x", "saleType=other", "reraApproved=yes",
    "featured[$ne]=true", "hasPhotos=1", "postedWithin=9999", "postedWithin[$gt]=1", "floorMin=x", "areaMin[$gt]=1", "amenities=",
  ])("ignores a bad value: %s", async (query) => {
    expect(await titles(query)).toEqual(["A", "B", "C"]);
  });
});

describe("GET /api/properties/developers", () => {
  beforeEach(async () => {
    invalidatePropertyCaches();
    await clearTestDb();
    await createProperty({ status: "approved", developerName: "Godrej Properties" });
    await createProperty({ status: "approved", developerName: "Lodha Group" });
    await createProperty({ status: "approved", developerName: "Lodha Group" });
    await createProperty({ status: "pending", developerName: "Hidden Builders" });
  });

  it("lists developers of approved listings, most listings first", async () => {
    const res = await request(app).get("/api/properties/developers");
    expect(res.status).toBe(200);
    expect(res.body.developers).toEqual(["Lodha Group", "Godrej Properties"]);
  });

  it("finds a name by any part of it and treats symbols as text", async () => {
    expect((await request(app).get("/api/properties/developers?q=PROP")).body.developers).toEqual(["Godrej Properties"]);
    expect((await request(app).get("/api/properties/developers?q=.*")).body.developers).toEqual([]);
    expect((await request(app).get("/api/properties/developers?q[$ne]=x")).body.developers).toHaveLength(2);
  });
});
