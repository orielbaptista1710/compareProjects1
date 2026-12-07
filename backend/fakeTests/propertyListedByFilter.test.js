// backend/fakeTests/propertyListedByFilter.test.js
//
// GET /api/properties?listedBy=...&intent=... scopes the Properties page:
// "Projects" shows developer listings only, "Buy" shows everything but rentals,
// intent=rent shows only rentals. A rental's price is per month, so rentals are
// kept out of every other public list (featured, recent, related) too.
// The endpoints are public (readLimiter), so there is no 401/403 case.
import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import request from "supertest";
import app from "./helpers/testApp.js";
import { startTestDb, stopTestDb, clearTestDb } from "./helpers/db.js";
import { createProperty, createUser } from "./helpers/fixtures.js";
import { invalidatePropertyCaches } from "../utils/propertyCache.js";

beforeAll(async () => {
  await startTestDb();
});

afterAll(async () => {
  await stopTestDb();
});

afterEach(async () => {
  invalidatePropertyCaches();
  await clearTestDb();
});

const titlesOf = (res) => res.body.data.map((card) => card.title).sort();

// One approved listing from each poster, plus an older listing with no
// listedBy (a developer listing), a rental and a pending listing.
async function seed() {
  // One shared poster account keeps this fast (each createProperty would otherwise make a user).
  const { _id: userId } = await createUser();
  const add = (fields) => createProperty({ userId, ...fields });

  await add({ status: "approved", title: "Dev", listedBy: "developer", listingType: "sale" });
  await add({ status: "approved", title: "Legacy" });
  await add({ status: "approved", title: "Agent", listedBy: "agent", listingType: "resale" });
  await add({ status: "approved", title: "Owner", listedBy: "owner", listingType: "resale" });
  await add({ status: "approved", title: "Rental", listedBy: "agent", listingType: "rent" });
  await add({ status: "pending", title: "Pending", listedBy: "developer" });
}

describe("GET /api/properties — listedBy", () => {
  it("developer returns developer listings, including older ones with no listedBy", async () => {
    await seed();

    const res = await request(app).get("/api/properties?listedBy=developer");

    expect(res.status).toBe(200);
    expect(titlesOf(res)).toEqual(["Dev", "Legacy"]);
    expect(res.body.totalProperties).toBe(2);
  });

  it.each([["agent", ["Agent"]], ["owner", ["Owner"]]])(
    "%s returns only that poster's listings",
    async (poster, titles) => {
      await seed();

      const res = await request(app).get(`/api/properties?listedBy=${poster}`);

      expect(titlesOf(res)).toEqual(titles);
    }
  );

  it.each(["hacker", "listedBy[$ne]=x", ""])(
    "ignores an unknown value (%j) instead of filtering or failing",
    async (bad) => {
      await seed();

      const qs = bad.includes("=") ? bad : `listedBy=${bad}`;
      const res = await request(app).get(`/api/properties?${qs}`);

      expect(res.status).toBe(200);
      expect(res.body.totalProperties).toBe(4); // every sale listing; the rental is left out
    }
  );

  it("ignores a repeated listedBy", async () => {
    await seed();

    const res = await request(app).get("/api/properties?listedBy=owner&listedBy=agent");

    expect(res.status).toBe(200);
    expect(res.body.totalProperties).toBe(4);
  });
});

describe("GET /api/properties — intent=buy", () => {
  it("returns every approved listing except rentals", async () => {
    await seed();

    const res = await request(app).get("/api/properties?intent=buy");

    expect(titlesOf(res)).toEqual(["Agent", "Dev", "Legacy", "Owner"]);
    expect(res.body.totalProperties).toBe(4);
  });

  it.each(["intent=sale", "intent=buy&intent=buy", "intent[$ne]=buy", "intent[$eq]=rent", "intent=rent&intent=rent"])(
    "treats any other intent (%s) as sale, never as rent",
    async (qs) => {
      await seed();

      const res = await request(app).get(`/api/properties?${qs}`);

      expect(res.status).toBe(200);
      expect(titlesOf(res)).toEqual(["Agent", "Dev", "Legacy", "Owner"]);
    }
  );

  it("combines with listedBy", async () => {
    await seed();

    const agent = await request(app).get("/api/properties?intent=buy&listedBy=agent");
    const developer = await request(app).get("/api/properties?intent=buy&listedBy=developer");

    expect(titlesOf(agent)).toEqual(["Agent"]);
    expect(titlesOf(developer)).toEqual(["Dev", "Legacy"]);
  });
});

describe("GET /api/properties — intent=rent", () => {
  it("returns only approved rentals", async () => {
    await seed();

    const res = await request(app).get("/api/properties?intent=rent");

    expect(titlesOf(res)).toEqual(["Rental"]);
    expect(res.body.totalProperties).toBe(1);
  });

  it("combines with listedBy and with typed search", async () => {
    await seed();

    const agent = await request(app).get("/api/properties?intent=rent&listedBy=agent");
    const owner = await request(app).get("/api/properties?intent=rent&listedBy=owner");
    const typed = await request(app).get("/api/properties?search=rental");

    expect(titlesOf(agent)).toEqual(["Rental"]);
    expect(titlesOf(owner)).toEqual([]);
    expect(titlesOf(typed)).toEqual([]); // searching without intent=rent never finds a rental
  });
});

describe("rentals stay out of the other public sale lists", () => {
  it("featured and recent skip a rental", async () => {
    const { _id: userId } = await createUser();
    const live = { userId, status: "approved", featured: true };
    await createProperty({ ...live, title: "Sale one", listingType: "resale" });
    await createProperty({ ...live, title: "Rental one", listingType: "rent", price: 30000 });

    const featured = await request(app).get("/api/properties/featured");
    const recent = await request(app).get("/api/properties/recent");

    expect(featured.body.map((p) => p.title)).toEqual(["Sale one"]);
    expect((recent.body.data ?? recent.body).map((p) => p.title)).toEqual(["Sale one"]);
  });

  it("related listings skip a rental, but a rental's own page still opens", async () => {
    const { _id: userId } = await createUser();
    const live = { userId, status: "approved" }; // the same default locality, so all are candidates
    const sale = await createProperty({ ...live, title: "Sale one", listingType: "resale" });
    await createProperty({ ...live, title: "Sale two", listingType: "resale" });
    const rental = await createProperty({ ...live, title: "Rental one", listingType: "rent", price: 30000 });

    const related = await request(app).get(`/api/properties/related/${sale._id}`);
    const page = await request(app).get(`/api/properties/${rental._id}`);

    expect((related.body.data ?? related.body).map((p) => p.title)).toEqual(["Sale two"]);
    expect(page.status).toBe(200);
    expect(page.body.title).toBe("Rental one");
  });
});
