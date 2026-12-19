// backend/fakeTests/locationOptIn.test.js
//
// Decision 2026-12-19: an owner or agent can opt in to showing the exact
// location (showExactLocation, default false). Changing only that choice is the
// poster's privacy setting, not listing content, so it applies at once and
// never sends a reviewed listing back to pending. Any other change still does.
// What each public endpoint shows is covered by the *Privacy.int.test.js files.
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from "vitest";
import request from "supertest";

const { verifyIdToken } = vi.hoisted(() => ({ verifyIdToken: vi.fn() }));
vi.mock("../config/firebaseAdmin.js", () => ({
  default: { auth: () => ({ verifyIdToken }) },
}));

const { default: app } = await import("./helpers/roleSystemApp.js");
const { startTestDb, stopTestDb, clearTestDb } = await import("./helpers/db.js");
const { CONSENT, createCustomer, createProperty, createUser, signToken } = await import("./helpers/fixtures.js");
const { invalidatePropertyCaches } = await import("../utils/propertyCache.js");
const { default: Property } = await import("../models/Property.js");

const acceptTestTokens = () =>
  verifyIdToken.mockImplementation(async (token) => {
    if (!token.startsWith("token-for-")) throw new Error("bad token");
    return { uid: token.slice("token-for-".length) };
  });

beforeAll(startTestDb);
afterAll(stopTestDb);
afterEach(async () => {
  invalidatePropertyCaches();
  await clearTestDb();
  vi.clearAllMocks();
  acceptTestTokens();
});
acceptTestTokens();

const ADDRESS = "Flat 4B, 12 Private Lane";
const bearer = (customer) => `Bearer token-for-${customer.firebaseUid}`;
const verifiedCustomer = () => createCustomer({ emailVerified: true });

const ownerListing = (customer, overrides = {}) =>
  createProperty({
    userId: customer._id,
    ownerModel: "Customer",
    listedBy: "owner",
    developerName: undefined,
    address: ADDRESS,
    ...overrides,
  });

const edit = (customer, listing, body) =>
  request(app).put(`/api/customers/listings/${listing._id}`).set("Authorization", bearer(customer)).send(body);

const publicCard = async (title) => {
  const res = await request(app).get("/api/properties");
  return res.body.data.find((c) => c.title === title);
};

describe("showExactLocation on create", () => {
  it("is off unless the owner turns it on", async () => {
    const customer = await verifiedCustomer();
    const body = {
      ...CONSENT,
      title: "2BHK in Andheri",
      description: "Sunny flat, close to the station.",
      state: "Maharashtra",
      city: "Mumbai",
      locality: "Andheri",
      address: "12 Test Road",
      pincode: "400053",
      price: 9500000,
      propertyType: "Villa",
      furnishing: "Unfurnished",
    };

    const off = await request(app).post("/api/customers/listings").set("Authorization", bearer(customer)).send(body);
    const on = await request(app)
      .post("/api/customers/listings")
      .set("Authorization", bearer(customer))
      .send({ ...body, title: "2BHK open", showExactLocation: true });

    expect(off.status).toBe(201);
    expect(off.body.property.showExactLocation).toBe(false);
    expect(on.status).toBe(201);
    expect(on.body.property.showExactLocation).toBe(true);
  });

  it("refuses a value that isn't true or false (400)", async () => {
    const customer = await verifiedCustomer();
    const listing = await ownerListing(customer, { status: "approved" });

    const res = await edit(customer, listing, { showExactLocation: "true" });

    expect(res.status).toBe(400);
    expect(res.body.errors).toHaveProperty("showExactLocation");
  });
});

describe("changing only showExactLocation", () => {
  it("applies at once on an approved listing: stays approved, no ticks needed, not a resubmission", async () => {
    const customer = await verifiedCustomer();
    const listing = await ownerListing(customer, { status: "approved", title: "Toggle Home" });
    expect(await publicCard("Toggle Home")).not.toHaveProperty("address"); // also warms the list cache

    const res = await edit(customer, listing, { showExactLocation: true });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: "approved", showExactLocation: true, contentVersion: 1 });
    const saved = await Property.findById(listing._id).lean();
    expect(saved.changedFields ?? []).toEqual([]);
    expect(saved.lastEditedAt).toBeUndefined();
    // The public list shows it straight away (cache cleared)
    expect(await publicCard("Toggle Home")).toMatchObject({ address: ADDRESS });
  });

  it("turning it off hides the location again at once", async () => {
    const customer = await verifiedCustomer();
    const listing = await ownerListing(customer, { status: "approved", title: "Closed Home", showExactLocation: true });
    expect(await publicCard("Closed Home")).toMatchObject({ address: ADDRESS });

    const res = await edit(customer, listing, { showExactLocation: false });

    expect(res.body.status).toBe("approved");
    expect(await publicCard("Closed Home")).not.toHaveProperty("address");
  });

  it("isn't held back by the 10-pending limit (it doesn't go back to review)", async () => {
    const customer = await verifiedCustomer();
    for (let i = 0; i < 10; i += 1) await ownerListing(customer, { status: "pending" });
    const listing = await ownerListing(customer, { status: "approved" });

    const res = await edit(customer, listing, { showExactLocation: true });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("approved");
  });

  it("raises the version, so a tab opened before the change can't save over it (409)", async () => {
    const customer = await verifiedCustomer();
    const listing = await ownerListing(customer, { status: "approved", showExactLocation: true });
    await edit(customer, listing, { showExactLocation: false });

    const stale = await edit(customer, listing, { ...CONSENT, expectedVersion: 0, showExactLocation: true, price: 9000000 });

    expect(stale.status).toBe(409);
    expect((await Property.findById(listing._id).lean()).showExactLocation).toBe(false);
  });

  it("an older listing saved before the field existed: sending false is no change", async () => {
    const customer = await verifiedCustomer();
    const listing = await ownerListing(customer, { status: "approved" });
    await Property.collection.updateOne({ _id: listing._id }, { $unset: { showExactLocation: "" } });

    const res = await edit(customer, listing, { showExactLocation: false });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ unchanged: true, status: "approved" });
  });

  it("needs a login (401)", async () => {
    const customer = await verifiedCustomer();
    const listing = await ownerListing(customer, { status: "approved" });

    const res = await request(app).put(`/api/customers/listings/${listing._id}`).send({ showExactLocation: true });

    expect(res.status).toBe(401);
  });
});

describe("showExactLocation together with another change", () => {
  it("goes back to review like any other edit", async () => {
    const customer = await verifiedCustomer();
    const listing = await ownerListing(customer, { status: "approved" });

    const res = await edit(customer, listing, { ...CONSENT, showExactLocation: true, price: 9000000 });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("pending");
    expect(res.body.changedFields).toEqual(expect.arrayContaining(["showExactLocation", "price"]));
  });

  it("still needs the ticks", async () => {
    const customer = await verifiedCustomer();
    const listing = await ownerListing(customer, { status: "approved" });

    const res = await edit(customer, listing, { showExactLocation: true, price: 9000000 });

    expect(res.status).toBe(400);
    expect((await Property.findById(listing._id).lean()).showExactLocation).toBe(false);
  });
});

describe("developer listings", () => {
  it("ignore showExactLocation: an edit sending only it changes nothing", async () => {
    const developer = await createUser({ role: "developer" });
    const listing = await createProperty({ userId: developer._id, listedBy: "developer", status: "approved" });

    const res = await request(app)
      .put(`/api/properties/update/${listing._id}`)
      .set("Authorization", `Bearer ${signToken(developer)}`)
      .send({ showExactLocation: true });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ unchanged: true, status: "approved", showExactLocation: false });
  });
});
