// backend/fakeTests/propertyListedByFilter.test.js
//
// GET /api/properties?listedBy=...&intent=buy scopes the Properties page:
// "Projects" shows developer listings only, "Buy" shows everything but rentals.
// The endpoint is public (readLimiter), so there is no 401/403 case.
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

  it.each([["agent", ["Agent", "Rental"]], ["owner", ["Owner"]]])(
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
      expect(res.body.totalProperties).toBe(5);
    }
  );

  it("ignores a repeated listedBy", async () => {
    await seed();

    const res = await request(app).get("/api/properties?listedBy=owner&listedBy=agent");

    expect(res.status).toBe(200);
    expect(res.body.totalProperties).toBe(5);
  });
});

describe("GET /api/properties — intent=buy", () => {
  it("returns every approved listing except rentals", async () => {
    await seed();

    const res = await request(app).get("/api/properties?intent=buy");

    expect(titlesOf(res)).toEqual(["Agent", "Dev", "Legacy", "Owner"]);
    expect(res.body.totalProperties).toBe(4);
  });

  it.each(["intent=rent", "intent=buy&intent=buy", "intent[$ne]=buy"])(
    "ignores any other intent (%s)",
    async (qs) => {
      await seed();

      const res = await request(app).get(`/api/properties?${qs}`);

      expect(res.status).toBe(200);
      expect(res.body.totalProperties).toBe(5);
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
