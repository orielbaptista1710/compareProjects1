// backend/fakeTests/listingType.test.js
//
// Sale, resale or rent follows who posts the listing (LISTING_TYPES_FOR in
// constants/listingRules.js): developers sell new homes (sale), owners sell
// their own home (resale) or rent it out, agents may post any. A type the
// poster may not choose is refused, never quietly swapped; the price range and
// EMI follow the type.
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from "vitest";
import request from "supertest";

const { verifyIdToken } = vi.hoisted(() => ({ verifyIdToken: vi.fn() }));
vi.mock("../config/firebaseAdmin.js", () => ({
  default: { auth: () => ({ verifyIdToken }) },
}));

const { default: app } = await import("./helpers/roleSystemApp.js");
const { startTestDb, stopTestDb, clearTestDb } = await import("./helpers/db.js");
const { CONSENT, createCustomer, createUser, createProperty, signToken } = await import("./helpers/fixtures.js");
const { default: Property } = await import("../models/Property.js");

verifyIdToken.mockImplementation(async (token) => ({ uid: token.slice("token-for-".length) }));

beforeAll(startTestDb);
afterAll(stopTestDb);
afterEach(clearTestDb);

const LISTING = {
  ...CONSENT,
  title: "2 BHK Flat in Andheri West, Mumbai",
  propertyType: "Flats/Apartments",
  description: "Sunny two bedroom flat near the station.",
  state: "Maharashtra",
  city: "Mumbai",
  locality: "Andheri West",
  address: "12 Test Road",
  pincode: "400053",
  price: 9500000,
  furnishing: "Unfurnished",
  possessionStatus: "Ready to Move",
};
const DEVELOPER_LISTING = { ...LISTING, developerName: "Dev Co", unitsAvailable: 4 };
const RENTAL = { ...LISTING, listingType: "rent", price: 30000 };

const bearer = (customer) => `Bearer token-for-${customer.firebaseUid}`;
const owner = () => createCustomer({ emailVerified: true });
const agent = () => createCustomer({ emailVerified: true, agent: { status: "approved" } });

const postAsCustomer = (customer, body) =>
  request(app).post("/api/customers/listings").set("Authorization", bearer(customer)).send(body);
const postAsDeveloper = (developer, body) =>
  request(app).post("/api/properties/add").set("Authorization", `Bearer ${signToken(developer)}`).send(body);
const editAsDeveloper = (developer, listing, body) =>
  request(app)
    .put(`/api/properties/update/${listing._id}`)
    .set("Authorization", `Bearer ${signToken(developer)}`)
    .send({ ...CONSENT, ...body });
const saved = (id) => Property.findById(id).lean();

describe("posting a new listing", () => {
  it.each([
    ["an owner", owner, "resale"],
    ["an agent", agent, "resale"],
  ])("defaults %s's listing to %s", async (_, poster, type) => {
    const res = await postAsCustomer(await poster(), LISTING);

    expect(res.status).toBe(201);
    expect(res.body.property.listingType).toBe(type);
  });

  it.each([
    ["an owner", owner],
    ["an agent", agent],
  ])("lets %s rent out at a monthly rent, without an EMI", async (_, poster) => {
    const res = await postAsCustomer(await poster(), { ...RENTAL, emiStarts: 25000 });

    expect(res.status).toBe(201);
    const listing = await saved(res.body.property._id);
    expect(listing.listingType).toBe("rent");
    expect(listing.price).toBe(30000);
    expect(listing.emiStarts).toBeUndefined();
  });

  it("keeps a 1 RK and the move-in date of a rental, and shows the date publicly", async () => {
    const res = await postAsCustomer(await owner(), { ...RENTAL, bhk: 0, availableFrom: "2026-01-15T10:30:00.000Z" });

    expect(res.status).toBe(201);
    const listing = await saved(res.body.property._id);
    expect(listing.bhk).toBe(0);
    expect(listing.availableFrom).toEqual(new Date("2026-01-15"));
    await Property.updateOne({ _id: listing._id }, { status: "approved" });
    const page = await request(app).get(`/api/properties/${listing._id}`);
    expect(page.body.availableFrom).toBe("2026-01-15T00:00:00.000Z");
  });

  it("clears a move-in date sent as null, and drops it from a sale", async () => {
    const customer = await owner();
    const { body } = await postAsCustomer(customer, { ...RENTAL, availableFrom: "2026-01-15" });
    const edit = (change) =>
      request(app).put(`/api/customers/listings/${body.property._id}`).set("Authorization", bearer(customer)).send({ ...CONSENT, ...change });

    expect((await edit({ availableFrom: null })).status).toBe(200);
    expect((await saved(body.property._id)).availableFrom ?? null).toBeNull();

    expect((await edit({ availableFrom: "2026-02-01" })).status).toBe(200);
    expect((await edit({ listingType: "resale", price: 5000000, availableFrom: "2026-03-01" })).status).toBe(200);
    expect((await saved(body.property._id)).availableFrom).toBeUndefined();
  });

  it.each(["2206-01-15", "0027-01-15", "soon", { $gt: "" }])("refuses a bad move-in date: %j", async (availableFrom) => {
    const res = await postAsCustomer(await owner(), { ...RENTAL, availableFrom });

    expect(res.status).toBe(400);
    expect(res.body.errors).toHaveProperty("availableFrom");
  });

  it("refuses 'sale' from an owner, naming the choices", async () => {
    const res = await postAsCustomer(await owner(), { ...LISTING, listingType: "sale" });

    expect(res.status).toBe(400);
    expect(res.body.errors).toEqual({ listingType: "Choose one of: resale, rent" });
    expect(await Property.countDocuments()).toBe(0);
  });

  it("refuses a type that doesn't exist", async () => {
    const res = await postAsCustomer(await agent(), { ...LISTING, listingType: "lease" });

    expect(res.status).toBe(400);
    expect(res.body.errors).toHaveProperty("listingType");
  });

  it("still holds a sale to the ₹1 lakh minimum", async () => {
    const res = await postAsCustomer(await owner(), { ...LISTING, price: 30000 });

    expect(res.status).toBe(400);
    expect(res.body.errors).toEqual({ price: "Price must be at least ₹1,00,000" });
  });

  it("saves a developer's listing as a sale", async () => {
    const res = await postAsDeveloper(await createUser(), DEVELOPER_LISTING);

    expect(res.status).toBe(201);
    expect(res.body.property.listingType).toBe("sale");
  });

  it.each(["rent", "resale"])("refuses %s from a developer", async (type) => {
    const res = await postAsDeveloper(await createUser(), { ...DEVELOPER_LISTING, listingType: type });

    expect(res.status).toBe(400);
    expect(res.body.errors).toEqual({ listingType: "Choose one of: sale" });
  });
});

describe("editing a listing", () => {
  it("makes an older developer listing without a type a sale on its next edit", async () => {
    const developer = await createUser();
    const listing = await createProperty({ userId: developer._id, listedBy: "developer" });

    const res = await editAsDeveloper(developer, listing, { price: 6000000 });

    expect(res.status).toBe(200);
    expect((await saved(listing._id)).listingType).toBe("sale");
  });

  it("keeps a resale-flagged developer listing as it is when the form sends it back", async () => {
    const developer = await createUser();
    const listing = await createProperty({ userId: developer._id, listedBy: "developer", listingType: "resale" });

    const res = await editAsDeveloper(developer, listing, { listingType: "resale", price: 6000000 });

    expect(res.status).toBe(200);
    expect((await saved(listing._id)).listingType).toBe("resale");
  });

  it("checks the rent range when a pending listing becomes a rental", async () => {
    const customer = await owner();
    const listing = await createProperty({
      userId: customer._id, ownerModel: "Customer", listedBy: "owner", developerName: undefined, listingType: "resale",
    });

    const res = await request(app)
      .put(`/api/customers/listings/${listing._id}`)
      .set("Authorization", bearer(customer))
      .send({ ...CONSENT, listingType: "rent" }); // the saved ₹50 lakh price stays

    expect(res.status).toBe(400);
    expect(res.body.errors).toEqual({ price: "Monthly rent must be at most ₹10,00,000" });
    expect((await saved(listing._id)).listingType).toBe("resale");
  });

  it("clears the EMI when a pending listing becomes a rental", async () => {
    const customer = await owner();
    const listing = await createProperty({
      userId: customer._id, ownerModel: "Customer", listedBy: "owner", developerName: undefined,
      listingType: "resale", emiStarts: 40000,
    });

    const res = await request(app)
      .put(`/api/customers/listings/${listing._id}`)
      .set("Authorization", bearer(customer))
      .send({ ...CONSENT, listingType: "rent", price: 30000 });

    expect(res.status).toBe(200);
    const after = await saved(listing._id);
    expect(after.listingType).toBe("rent");
    expect(after.emiStarts).toBeUndefined();
  });

  it("refuses a type the poster may not choose", async () => {
    const developer = await createUser();
    const listing = await createProperty({ userId: developer._id, listedBy: "developer", listingType: "sale" });

    const res = await editAsDeveloper(developer, listing, { listingType: "rent" });

    expect(res.status).toBe(400);
    expect((await saved(listing._id)).listingType).toBe("sale");
  });
});
