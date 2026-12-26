// backend/fakeTests/verifiedMark.test.js
//
// The "verified" mark: an admin puts it on a live listing, buyers filter by it
// (?verified=true), and an edit or a rejection takes it off.
// 401/403 for the admin route: adminAuth.test.js.
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from "vitest";
import request from "supertest";

const { verifyIdToken } = vi.hoisted(() => ({ verifyIdToken: vi.fn() }));
vi.mock("../config/firebaseAdmin.js", () => ({
  default: { auth: () => ({ verifyIdToken }) },
}));

const { default: app } = await import("./helpers/roleSystemApp.js");
const { startTestDb, stopTestDb, clearTestDb } = await import("./helpers/db.js");
const { CONSENT, createAdminUser, createCustomer, createProperty, signToken } = await import("./helpers/fixtures.js");
const { invalidatePropertyCaches } = await import("../utils/propertyCache.js");
const { default: Property } = await import("../models/Property.js");

verifyIdToken.mockImplementation(async (token) => ({ uid: token.slice("token-for-".length) }));

const MARK = "metadata.moderation.verifiedAt";
const marked = async (listing) => (await Property.findById(listing._id).lean()).metadata?.moderation?.verifiedAt != null;
let admin, owner, listing;
const asAdmin = (action, body, id = listing._id) =>
  request(app).put(`/api/admin/${action}/${id}`).set("Authorization", `Bearer ${signToken(admin)}`).send(body);
const edit = (body) =>
  request(app).put(`/api/customers/listings/${listing._id}`).set("Authorization", `Bearer token-for-${owner.firebaseUid}`).send({ ...CONSENT, ...body });

beforeAll(startTestDb);
afterAll(stopTestDb);
beforeEach(async () => {
  invalidatePropertyCaches();
  await clearTestDb();
  admin = await createAdminUser();
  owner = await createCustomer({ emailVerified: true });
  listing = await createProperty({
    title: "Checked", status: "approved", userId: owner._id, ownerModel: "Customer", listedBy: "owner", developerName: undefined,
  });
});

describe("the verified mark", () => {
  it("goes on and off a live listing, and buyers can filter by it", async () => {
    // Old imports carry verifiedByAdmin without anyone having checked them
    await createProperty({ title: "Imported", status: "approved", metadata: { moderation: { verifiedByAdmin: true } } });
    const found = async () =>
      (await request(app).get("/api/properties?verified=true")).body.data.map((p) => p.title);
    expect(await found()).toEqual([]);

    const res = await asAdmin("verify", { verified: true, version: 0 });
    expect(res.status).toBe(200);
    expect(new Date(res.body.property.metadata.moderation.verifiedAt).getTime()).toBeGreaterThan(Date.now() - 60_000);
    expect(await found()).toEqual(["Checked"]);

    expect((await asAdmin("verify", { verified: false, version: 0 })).status).toBe(200);
    expect(await found()).toEqual([]);
  });

  it.each([
    ["no version", { verified: true }, 400],
    ["verified isn't true or false", { verified: "yes", version: 0 }, 400],
    ["the listing changed since the admin opened it", { verified: true, version: 3 }, 409],
  ])("is refused when %s", async (_, body, status) => {
    expect((await asAdmin("verify", body)).status).toBe(status);
    expect(await marked(listing)).toBe(false);
  });

  it("is refused on a listing that isn't live, on the admin's own, and on none", async () => {
    const pending = await createProperty({ status: "pending" });
    const own = await createProperty({ status: "approved", userId: admin._id });
    const body = { verified: true, version: 0 };

    expect((await asAdmin("verify", body, pending._id)).status).toBe(409);
    expect((await asAdmin("verify", body, own._id)).status).toBe(403);
    expect((await asAdmin("verify", body, "64b000000000000000000001")).status).toBe(404);
    expect((await asAdmin("verify", body, "nope")).status).toBe(400);
    expect(await marked(pending)).toBe(false);
    expect(await marked(own)).toBe(false);
  });

  it("comes off a listing that is hidden", async () => {
    await Property.updateOne({ _id: listing._id }, { [MARK]: new Date(), status: "suspended" });
    expect((await asAdmin("verify", { verified: false, version: 0 })).status).toBe(200);
    expect(await marked(listing)).toBe(false);
  });

  it("isn't kept by an approval: verifying is a separate step", async () => {
    const old = await createProperty({ status: "pending", metadata: { moderation: { verifiedAt: new Date() } } });
    expect((await asAdmin("approve", { version: 0 }, old._id)).status).toBe(200);
    expect(await marked(old)).toBe(false);
  });

  it("comes off when the poster edits the listing, or an admin rejects it", async () => {
    await Property.updateOne({ _id: listing._id }, { [MARK]: new Date() });
    expect((await edit({ description: "A new description, long enough to be accepted by the form rules." })).status).toBe(200);
    expect(await marked(listing)).toBe(false);

    await Property.updateOne({ _id: listing._id }, { [MARK]: new Date() });
    expect((await asAdmin("reject", { version: 1 })).status).toBe(200);
    expect(await marked(listing)).toBe(false);
  });

  it("comes off even when it is put on while the poster's edit is being saved", async () => {
    const findOne = Property.findOne.bind(Property);
    vi.spyOn(Property, "findOne").mockImplementationOnce((...args) => ({
      then: (resolve, refuse) =>
        findOne(...args).exec().then(async (doc) => {
          await Property.updateOne({ _id: listing._id }, { [MARK]: new Date() });
          return doc;
        }).then(resolve, refuse),
    }));

    expect((await edit({ description: "Another description, long enough to be accepted by the form rules." })).status).toBe(200);
    expect(await marked(listing)).toBe(false);
  });
});
