// backend/fakeTests/propertiesListPerf.int.test.js
//
// Performance guards for GET /api/properties (the /properties page):
// - the unfiltered first page is cached briefly and cleared on approve/edit,
// - page size is capped server-side,
// - the list query's status + listingType filter has an index.
// Privacy and response-shape tests live in propertyListPrivacy.int.test.js.
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from "vitest";
import request from "supertest";
import app from "./helpers/testApp.js";
import { startTestDb, stopTestDb, clearTestDb } from "./helpers/db.js";
import { seedBasics } from "./helpers/seed.js";
import { createProperty } from "./helpers/fixtures.js";
import { loginAsAdmin, loginAsDeveloper } from "./helpers/auth.js";
import { invalidatePropertyCaches } from "../utils/propertyCache.js";
import Property from "../models/Property.js";

let cast;

beforeAll(startTestDb);
afterAll(stopTestDb);
beforeEach(async () => {
  cast = await seedBasics();
});
afterEach(async () => {
  vi.restoreAllMocks();
  invalidatePropertyCaches();
  await clearTestDb();
});

const LIST_URL = "/api/properties";

describe("GET /api/properties — default page 1 is cached", () => {
  // The unfiltered first page is the most common request; it must not re-run
  // the full $group aggregation every time.
  it("a second identical default request does not hit Mongo again", async () => {
    const spy = vi.spyOn(Property, "aggregate");

    await request(app).get(`${LIST_URL}?page=1&limit=12&sortBy=relevance`);
    await request(app).get(`${LIST_URL}?page=1&limit=12&sortBy=relevance`);

    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("a newly approved listing shows once caches are invalidated (as approve does)", async () => {
    await request(app).get(LIST_URL);
    await createProperty({ status: "approved", title: "Just Approved" });
    invalidatePropertyCaches();

    const res = await request(app).get(LIST_URL);
    expect(res.body.data.map((c) => c.title)).toContain("Just Approved");
  });

  it("filtered requests are never served from the default-page cache", async () => {
    await request(app).get(LIST_URL);
    const res = await request(app).get(`${LIST_URL}?city=Pune`);
    expect(res.body.totalProperties).toBe(0);
  });
});

describe("GET /api/properties — real writes clear the cached default page", () => {
  // Through the real endpoints, so removing invalidatePropertyCaches() from
  // approve or delete makes these fail.
  const titles = async () => (await request(app).get(LIST_URL)).body.data.map((c) => c.title);

  it("admin approve: the listing shows on the very next request", async () => {
    const pending = await createProperty({ status: "pending", title: "Awaiting Review" });
    expect(await titles()).not.toContain("Awaiting Review"); // now cached

    const approve = await request(app)
      .put(`/api/admin/approve/${pending._id}`)
      .send({ version: 0 })
      .set(loginAsAdmin(cast.admin));
    expect(approve.status).toBe(200);

    expect(await titles()).toContain("Awaiting Review");
  });

  it("developer delete: the listing is gone on the very next request", async () => {
    expect(await titles()).toContain(cast.propertyA.title); // now cached

    const del = await request(app)
      .delete(`/api/properties/delete/${cast.propertyA._id}`)
      .set(loginAsDeveloper(cast.developerA));
    expect(del.status).toBe(200);

    expect(await titles()).not.toContain(cast.propertyA.title);
  });

  it("a clear that lands mid-query stops that (maybe stale) result being cached", async () => {
    const original = Property.aggregate;
    const spy = vi.spyOn(Property, "aggregate").mockImplementationOnce(function (...args) {
      const pipeline = original.apply(this, args); // starts the query
      invalidatePropertyCaches(); // an approve/delete lands before it finishes
      return pipeline;
    });

    await request(app).get(LIST_URL);
    await request(app).get(LIST_URL);

    expect(spy).toHaveBeenCalledTimes(2); // second request re-queried, not served the old page
  });
});

describe("GET /api/properties — cached views never mix", () => {
  it("sale and rent have separate cache entries", async () => {
    await createProperty({ status: "approved", listingType: "rent", title: "Monthly Rental" });

    const sale = await request(app).get(LIST_URL);
    const rent = await request(app).get(`${LIST_URL}?intent=rent`);
    const saleAgain = await request(app).get(LIST_URL);

    expect(sale.body.data.map((c) => c.title)).not.toContain("Monthly Rental");
    expect(rent.body.data.map((c) => c.title)).toEqual(["Monthly Rental"]);
    expect(saleAgain.body).toEqual(sale.body);
  });

  it("each sort order has its own cache entry", async () => {
    const newest = await request(app).get(`${LIST_URL}?sortBy=newest`);
    const oldest = await request(app).get(`${LIST_URL}?sortBy=oldest`);

    const first = (res) => res.body.data.map((c) => String(c._id));
    expect(first(newest)).toEqual([String(cast.propertyB._id), String(cast.propertyA._id)]);
    expect(first(oldest)).toEqual([String(cast.propertyA._id), String(cast.propertyB._id)]);
  });
});

describe("GET /api/properties — page size is bounded", () => {
  it("caps limit at 100 cards per page", async () => {
    const spy = vi.spyOn(Property, "aggregate");

    const res = await request(app).get(`${LIST_URL}?limit=100000`);

    expect(res.status).toBe(200);
    const facet = spy.mock.calls[0][0].find((stage) => stage.$facet).$facet.data;
    expect(facet).toContainEqual({ $limit: 100 });
  });
});

describe("Property indexes for the listing query", () => {
  // Every list query filters on status + listingType.
  it("has an index on { status, listingType }", () => {
    const keys = Property.schema.indexes().map(([fields]) => JSON.stringify(fields));
    expect(keys).toContain(JSON.stringify({ status: 1, listingType: 1 }));
  });
});
