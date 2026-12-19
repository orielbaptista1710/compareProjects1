// backend/fakeTests/customerComparePrivacy.int.test.js
//
// Decision 2026-12-17: an owner's or agent's listing is often someone's home,
// so no public or customer-facing response shows its exact spot (address,
// landmarks, map link). The compare endpoints select their own field list, so
// they need the same redaction as GET /api/properties, /:id and /related/:id
// (propertiesPage.int.test.js, propertyDetailPrivacy.int.test.js).
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from "vitest";
import request from "supertest";

const { verifyIdToken } = vi.hoisted(() => ({ verifyIdToken: vi.fn() }));
vi.mock("../config/firebaseAdmin.js", () => ({
  default: { auth: () => ({ verifyIdToken }) },
}));

const { default: app } = await import("./helpers/customerActivityApp.js");
const { startTestDb, stopTestDb, clearTestDb } = await import("./helpers/db.js");
const { createCustomer, createProperty } = await import("./helpers/fixtures.js");
const { loginAsCustomer } = await import("./helpers/auth.js");
const { LISTED_BY, OWNER_MODEL } = await import("../constants/roles.js");

const EXACT_SPOT = {
  address: "Flat 4B, 12 Private Lane",
  landmarks: [{ name: "Opposite my house" }],
  mapLink: "https://maps.google.com/?q=19.1,72.8",
};

let shopper;
let poster;

beforeAll(startTestDb);
afterAll(stopTestDb);
beforeEach(async () => {
  shopper = await createCustomer();
  poster = await createCustomer();
});
afterEach(async () => {
  await clearTestDb();
  vi.clearAllMocks();
});

const individualListing = (listedBy) =>
  createProperty({
    status: "approved",
    listedBy,
    ownerModel: OWNER_MODEL.CUSTOMER,
    userId: poster._id,
    ...EXACT_SPOT,
  });

const compare = (ids) =>
  request(app)
    .put("/api/customerActivity/compare")
    .set(loginAsCustomer(shopper, verifyIdToken))
    .send({ propertyIds: ids.map(String) });

const expectNoExactSpot = (property) => {
  expect(property).toMatchObject({ city: "Mumbai", locality: "Andheri", pincode: "400001" });
  for (const field of Object.keys(EXACT_SPOT)) {
    expect(property, `${field} must be hidden`).not.toHaveProperty(field);
  }
};

describe.each([LISTED_BY.OWNER, LISTED_BY.AGENT])("%s listing in a customer's compare list", (listedBy) => {
  it("PUT /api/customerActivity/compare hides the exact spot", async () => {
    const listing = await individualListing(listedBy);

    const res = await compare([listing._id]);

    expect(res.status).toBe(200);
    expect(res.body.compareProperties).toHaveLength(1);
    expectNoExactSpot(res.body.compareProperties[0]);
  });

  it("GET /api/customerActivity/my-activity hides the exact spot", async () => {
    const listing = await individualListing(listedBy);
    await compare([listing._id]);

    const res = await request(app)
      .get("/api/customerActivity/my-activity")
      .set(loginAsCustomer(shopper, verifyIdToken));

    expect(res.status).toBe(200);
    expect(res.body.compareProperties).toHaveLength(1);
    expectNoExactSpot(res.body.compareProperties[0]);
  });
});

describe("owner listing that opted in (showExactLocation)", () => {
  it("keeps the full location on both compare endpoints", async () => {
    const listing = await createProperty({
      status: "approved",
      listedBy: LISTED_BY.OWNER,
      ownerModel: OWNER_MODEL.CUSTOMER,
      userId: poster._id,
      showExactLocation: true,
      ...EXACT_SPOT,
    });

    const put = await compare([listing._id]);
    const get = await request(app)
      .get("/api/customerActivity/my-activity")
      .set(loginAsCustomer(shopper, verifyIdToken));

    expect(put.body.compareProperties[0]).toMatchObject({ address: EXACT_SPOT.address, mapLink: EXACT_SPOT.mapLink });
    expect(get.body.compareProperties[0]).toMatchObject({ address: EXACT_SPOT.address, mapLink: EXACT_SPOT.mapLink });
  });
});

describe("developer listing in a customer's compare list", () => {
  it("keeps the full location on both compare endpoints", async () => {
    const listing = await createProperty({ status: "approved", listedBy: LISTED_BY.DEVELOPER, ...EXACT_SPOT });

    const put = await compare([listing._id]);
    const get = await request(app)
      .get("/api/customerActivity/my-activity")
      .set(loginAsCustomer(shopper, verifyIdToken));

    expect(put.body.compareProperties[0]).toMatchObject({ address: EXACT_SPOT.address, mapLink: EXACT_SPOT.mapLink });
    expect(get.body.compareProperties[0]).toMatchObject({ address: EXACT_SPOT.address, mapLink: EXACT_SPOT.mapLink });
  });
});

describe("mixed compare list", () => {
  it("redacts only the owner listing and keeps the requested order", async () => {
    const dev = await createProperty({ status: "approved", listedBy: LISTED_BY.DEVELOPER, title: "Dev", ...EXACT_SPOT });
    const own = await individualListing(LISTED_BY.OWNER);

    const res = await compare([own._id, dev._id]);

    expect(res.body.compareProperties.map((p) => String(p._id))).toEqual([String(own._id), String(dev._id)]);
    expectNoExactSpot(res.body.compareProperties[0]);
    expect(res.body.compareProperties[1]).toMatchObject({ address: EXACT_SPOT.address });
  });
});
