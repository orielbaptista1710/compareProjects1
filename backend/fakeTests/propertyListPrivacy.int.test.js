// backend/fakeTests/propertyListPrivacy.int.test.js
//
// Decision 2026-12-17: an owner's or agent's listing is often a private home,
// so public lists show its city, locality and pincode but never its address,
// landmarks, map link or pin. Developer listings keep the full location.
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from "vitest";
import request from "supertest";
import app from "./helpers/testApp.js";
import { startTestDb, stopTestDb, clearTestDb } from "./helpers/db.js";
import { createProperty, createCustomer } from "./helpers/fixtures.js";
import { invalidatePropertyCaches } from "../utils/propertyCache.js";
import { LISTED_BY, OWNER_MODEL } from "../constants/roles.js";
import Property from "../models/Property.js";

const EXACT_SPOT = {
  address: "Flat 4B, 12 Private Lane",
  landmarks: [{ name: "Opposite my house" }],
  mapLink: "https://maps.google.com/?q=19.1,72.8",
  coordinates: { lat: 19.1136, lng: 72.8697 },
};
const EXACT_SPOT_FIELDS = Object.keys(EXACT_SPOT);

let customer;

beforeAll(async () => {
  await startTestDb();
  await Property.createIndexes(); // /search uses $text, which needs the text index built first
});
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
    developerName: undefined,
    ...EXACT_SPOT,
    ...overrides,
  });

describe("GET /api/properties", () => {
  it.each([LISTED_BY.OWNER, LISTED_BY.AGENT])("%s listing card hides the exact spot", async (listedBy) => {
    await individualListing(listedBy, { title: `Home of ${listedBy}` });

    const res = await request(app).get("/api/properties");
    const card = res.body.data.find((c) => c.title === `Home of ${listedBy}`);

    expect(res.status).toBe(200);
    expect(card).toMatchObject({ city: "Mumbai", locality: "Andheri", pincode: "400001" });
    for (const field of EXACT_SPOT_FIELDS) {
      expect(card, `${field} must be hidden`).not.toHaveProperty(field);
    }
  });

  it.each([LISTED_BY.OWNER, LISTED_BY.AGENT])("%s who opted in (showExactLocation) keeps the full location", async (listedBy) => {
    await individualListing(listedBy, { title: `Open home of ${listedBy}`, showExactLocation: true });

    const res = await request(app).get("/api/properties");
    const card = res.body.data.find((c) => c.title === `Open home of ${listedBy}`);

    expect(card).toMatchObject({
      address: EXACT_SPOT.address,
      mapLink: EXACT_SPOT.mapLink,
      coordinates: EXACT_SPOT.coordinates,
      showExactLocation: true,
    });
  });

  it("developer listing card keeps its full location", async () => {
    await createProperty({ status: "approved", listedBy: LISTED_BY.DEVELOPER, title: "Dev Project", ...EXACT_SPOT });

    const res = await request(app).get("/api/properties");
    const card = res.body.data.find((c) => c.title === "Dev Project");

    expect(card).toMatchObject({ address: EXACT_SPOT.address, coordinates: EXACT_SPOT.coordinates });
  });
});

// These endpoints don't select the exact-spot fields at all. This guards
// against one being added to their field lists without the redaction.
describe("featured, recent and search never return the exact spot", () => {
  it.each([
    ["/api/properties/featured", (body) => body],
    ["/api/properties/recent", (body) => body],
    ["/api/properties/search?query=Andheri", (body) => body.properties],
  ])("%s", async (url, cards) => {
    await individualListing(LISTED_BY.OWNER, { featured: true });

    const res = await request(app).get(url);
    const list = cards(res.body);

    expect(res.status).toBe(200);
    expect(list.length).toBeGreaterThan(0);
    for (const card of list) {
      for (const field of EXACT_SPOT_FIELDS) expect(card).not.toHaveProperty(field);
    }
  });
});
