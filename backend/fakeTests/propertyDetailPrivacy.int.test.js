// backend/fakeTests/propertyDetailPrivacy.int.test.js
//
// The property detail page calls GET /api/properties/:id and /related/:id.
// Decision 2026-12-17: an owner's or agent's listing is often someone's home,
// so public endpoints show its city, locality and pincode but never the exact
// spot (address, landmarks, map link, map pin). Developer projects keep theirs.
// The /properties list has the same rule (propertiesPage.int.test.js).
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from "vitest";
import request from "supertest";
import app from "./helpers/testApp.js";
import { startTestDb, stopTestDb, clearTestDb } from "./helpers/db.js";
import { createProperty, createCustomer } from "./helpers/fixtures.js";
import { invalidatePropertyCaches } from "../utils/propertyCache.js";
import { LISTED_BY, OWNER_MODEL } from "../constants/roles.js";

const EXACT_SPOT = {
  address: "Flat 4B, 12 Private Lane",
  landmarks: [{ name: "Opposite my house" }],
  mapLink: "https://maps.google.com/?q=19.1,72.8",
  coordinates: { lat: 19.1136, lng: 72.8697 },
};
const EXACT_SPOT_FIELDS = Object.keys(EXACT_SPOT);

let customer;

beforeAll(startTestDb);
afterAll(stopTestDb);
beforeEach(async () => {
  customer = await createCustomer();
});
afterEach(async () => {
  invalidatePropertyCaches();
  await clearTestDb();
});

const individualListing = (listedBy, overrides = {}) =>
  createProperty({
    status: "approved",
    listedBy,
    ownerModel: OWNER_MODEL.CUSTOMER,
    userId: customer._id,
    ...EXACT_SPOT,
    ...overrides,
  });

const expectNoExactSpot = (property) => {
  expect(property).toMatchObject({ city: "Mumbai", locality: "Andheri", pincode: "400001" });
  for (const field of EXACT_SPOT_FIELDS) {
    expect(property, `${field} must be hidden`).not.toHaveProperty(field);
  }
};

describe.each([LISTED_BY.OWNER, LISTED_BY.AGENT])("%s listing", (listedBy) => {
  it("GET /api/properties/:id hides the exact spot", async () => {
    const listing = await individualListing(listedBy);

    const res = await request(app).get(`/api/properties/${listing._id}`);

    expect(res.status).toBe(200);
    expectNoExactSpot(res.body);
  });

  it("GET /api/properties/related/:id hides the exact spot on every related card", async () => {
    const viewed = await createProperty({ status: "approved", listedBy: LISTED_BY.DEVELOPER });
    await individualListing(listedBy, { title: "Neighbour Home" });

    const res = await request(app).get(`/api/properties/related/${viewed._id}`);

    expect(res.status).toBe(200);
    const neighbour = res.body.find((p) => p.title === "Neighbour Home");
    expect(neighbour).toBeTruthy();
    expectNoExactSpot(neighbour);
  });

  it("opted in (showExactLocation): /:id and /related/:id keep the exact spot", async () => {
    const viewed = await createProperty({ status: "approved", listedBy: LISTED_BY.DEVELOPER });
    const listing = await individualListing(listedBy, { title: "Open Home", showExactLocation: true });

    const detail = await request(app).get(`/api/properties/${listing._id}`);
    const related = await request(app).get(`/api/properties/related/${viewed._id}`);

    expect(detail.body).toMatchObject({ address: EXACT_SPOT.address, coordinates: EXACT_SPOT.coordinates });
    expect(related.body.find((p) => p.title === "Open Home")).toMatchObject({ address: EXACT_SPOT.address });
  });
});

describe("developer listing (a project is a public place)", () => {
  it("GET /api/properties/:id keeps the exact spot", async () => {
    const listing = await createProperty({ status: "approved", listedBy: LISTED_BY.DEVELOPER, ...EXACT_SPOT });

    const res = await request(app).get(`/api/properties/${listing._id}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ address: EXACT_SPOT.address, coordinates: EXACT_SPOT.coordinates });
  });

  it("an old listing with no listedBy counts as a developer listing", async () => {
    const listing = await createProperty({ status: "approved", ...EXACT_SPOT });

    const res = await request(app).get(`/api/properties/${listing._id}`);

    expect(res.body).toMatchObject({ address: EXACT_SPOT.address });
  });
});
