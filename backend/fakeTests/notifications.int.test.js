// backend/fakeTests/notifications.int.test.js
//
// The bell: which events create a notification and for whom, and that nobody
// can read or change another person's notifications.
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from "vitest";
import request from "supertest";
import express from "express";
import cookieParser from "cookie-parser";

const { verifyIdToken } = vi.hoisted(() => ({ verifyIdToken: vi.fn() }));
vi.mock("../config/firebaseAdmin.js", () => ({
  default: { auth: () => ({ verifyIdToken }) },
}));

const { default: customerRoutes } = await import("../routes/customerRoutes.js");
const { default: authRoutes } = await import("../routes/authRoutes.js");
const { default: adminRoutes } = await import("../routes/adminRoutes.js");
const { default: errorHandler } = await import("../middleware/errorMiddleware.js");
const { startTestDb, stopTestDb, clearTestDb } = await import("./helpers/db.js");
const { createAdminUser, createCustomer, createProperty, createUser, withVersions } = await import("./helpers/fixtures.js");
const { loginAsAdmin, loginAsCustomer, loginAsDeveloper } = await import("./helpers/auth.js");
const { default: Notification } = await import("../models/Notification.js");
const { default: Property } = await import("../models/Property.js");
const { notify, notifyNewEnquiry } = await import("../services/notificationService.js");

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use("/api/customers", customerRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use(errorHandler);

const CUSTOMER_URL = "/api/customers/notifications";
const DEVELOPER_URL = "/api/auth/notifications";
const daysAgo = (days) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);

beforeAll(startTestDb);
afterAll(stopTestDb);
afterEach(async () => {
  vi.restoreAllMocks();
  await clearTestDb();
});

const make = (recipient, recipientModel, overrides = {}) =>
  Notification.create({
    recipientId: recipient._id,
    recipientModel,
    type: "listing_approved",
    title: "Listing approved",
    body: "Your listing is live.",
    link: "/dashboard?tab=properties",
    ...overrides,
  });

const sentTo = (recipient, recipientModel) =>
  Notification.find({ recipientId: recipient._id, recipientModel }).lean();

describe("listing reviews", () => {
  const review = async (path, body) =>
    request(app).put(`/api/admin/${path}`).set(loginAsAdmin(await createAdminUser())).send(body);

  it("tells the developer their listing was approved, also when it has no ownerModel", async () => {
    const developer = await createUser({ role: "developer" });
    const property = await createProperty({ userId: developer._id, title: "Sea View" });
    await Property.collection.updateOne({ _id: property._id }, { $unset: { ownerModel: "" } });

    const res = await review(`approve/${property._id}`, { version: 0 });

    expect(res.status).toBe(200);
    const [sent, ...rest] = await sentTo(developer, "User");
    expect(rest).toEqual([]);
    expect(sent).toMatchObject({
      type: "listing_approved",
      link: "/dashboard?tab=properties",
      readAt: null,
    });
    expect(sent.body).toContain("Sea View");
    // Audit: which listing, and which admin decided
    expect(sent.propertyIds.map(String)).toEqual([String(property._id)]);
    expect(String(sent.actorId)).toBe(String((await Property.findById(property._id)).reviewedBy));
  });

  it("tells a customer owner their listing was rejected", async () => {
    const owner = await createCustomer();
    const property = await createProperty({ userId: owner._id, ownerModel: "Customer", listedBy: "owner" });

    await review(`reject/${property._id}`, { version: 0, rejectionReason: "Blurry photos" });

    const [sent] = await sentTo(owner, "Customer");
    expect(sent).toMatchObject({ type: "listing_rejected", link: "/customer-profile?tab=listings" });
  });

  it("doesn't say a listing is live when a suspended agent's listing is approved but hidden", async () => {
    const agent = await createCustomer({ agent: { status: "suspended" } });
    const property = await createProperty({ userId: agent._id, ownerModel: "Customer", listedBy: "agent" });

    await review(`approve/${property._id}`, { version: 0 });

    const [sent] = await sentTo(agent, "Customer");
    expect(sent.type).toBe("listing_approved");
    expect(sent.body).not.toMatch(/is now live/);
  });

  it("sends nothing when the listing was already decided", async () => {
    const property = await createProperty({ status: "approved" });
    const res = await review(`approve/${property._id}`, { version: 0 });

    expect(res.status).toBe(409);
    expect(await Notification.countDocuments()).toBe(0);
  });

  it("bulk review sends one notification per owner, only for listings that changed", async () => {
    const developer = await createUser({ role: "developer" });
    const owner = await createCustomer();
    const listings = [
      await createProperty({ userId: developer._id }),
      await createProperty({ userId: developer._id }),
      await createProperty({ userId: developer._id, status: "approved" }), // already decided
      await createProperty({ userId: owner._id, ownerModel: "Customer", listedBy: "owner", title: "Garden Flat" }),
    ];

    const res = await review("bulk-approve", withVersions({ ids: listings.map((p) => String(p._id)) }));

    expect(res.status).toBe(200);
    const toDeveloper = await sentTo(developer, "User");
    expect(toDeveloper).toHaveLength(1);
    expect(toDeveloper[0].body).toContain("2 listings");
    expect(toDeveloper[0].propertyIds.map(String).sort()).toEqual([String(listings[0]._id), String(listings[1]._id)].sort());
    expect(toDeveloper[0].actorId).toBeTruthy();
    const toOwner = await sentTo(owner, "Customer");
    expect(toOwner).toHaveLength(1);
    expect(toOwner[0].body).toContain("Garden Flat");
  });

  it("a failed notification doesn't fail the approval", async () => {
    const property = await createProperty();
    vi.spyOn(Notification, "insertMany").mockRejectedValue(new Error("mongo down"));

    const res = await review(`approve/${property._id}`, { version: 0 });

    expect(res.status).toBe(200);
    expect((await Property.findById(property._id)).status).toBe("approved");
  });
});

describe("agent reviews", () => {
  it.each([
    ["approve", "pending", "agent_approved"],
    ["reject", "pending", "agent_rejected"],
    ["suspend", "approved", "agent_suspended"],
  ])("%s tells the agent", async (action, status, type) => {
    const agent = await createCustomer({ emailVerified: true, agent: { status } });

    const res = await request(app)
      .put(`/api/admin/agents/${agent._id}/${action}`)
      .set(loginAsAdmin(await createAdminUser()))
      .send({ rejectionReason: "RERA ID not found" });

    expect(res.status).toBe(200);
    const sent = await sentTo(agent, "Customer");
    expect(sent.map((n) => n.type)).toEqual([type]);
    expect(sent[0].actorId).toBeTruthy();
  });
});

describe("notify", () => {
  it("refuses a link that leaves the site, without throwing", async () => {
    const recipient = await createCustomer();
    const message = {
      recipientId: recipient._id, recipientModel: "Customer", type: "new_enquiry", title: "t", body: "b",
    };

    await notify(["https://evil.example", "//evil.example", "/\\evil.example"].map((link) => ({ ...message, link })));

    expect(await Notification.countDocuments()).toBe(0);
  });

  it("new enquiry goes to the listing's owner", async () => {
    const owner = await createCustomer();
    await notifyNewEnquiry({ ownerId: owner._id, ownerModel: "Customer", title: "Garden Flat" });

    const [sent] = await sentTo(owner, "Customer");
    expect(sent).toMatchObject({ type: "new_enquiry", link: "/customer-profile?tab=enquiries" });
    expect(sent.body).toContain("Garden Flat");
  });

  it("a developer gets no enquiry notification", async () => {
    const developer = await createUser({ role: "developer" });
    await notifyNewEnquiry({ ownerId: developer._id, ownerModel: "User", title: "Sea View" });

    expect(await Notification.countDocuments()).toBe(0);
  });
});

describe.each([
  ["customer", CUSTOMER_URL, "Customer", () => createCustomer(), (c) => loginAsCustomer(c, verifyIdToken)],
  ["developer", DEVELOPER_URL, "User", () => createUser({ role: "developer" }), loginAsDeveloper],
])("%s notification API", (_label, url, model, create, login) => {
  it("needs a login (401)", async () => {
    const id = "64b7f0c2a1b2c3d4e5f60718";
    const responses = await Promise.all([
      request(app).get(url),
      request(app).get(`${url}/unread-count`),
      request(app).put(`${url}/read-all`),
      request(app).put(`${url}/${id}/read`),
      request(app).put(`${url}/hide-all`),
      request(app).put(`${url}/${id}/hide`),
    ]);
    expect(responses.map((r) => r.status)).toEqual([401, 401, 401, 401, 401, 401]);
  });

  it("lists only my own, newest first, without the recipient fields", async () => {
    const me = await create();
    const other = await create();
    await make(me, model, { title: "Old", createdAt: daysAgo(60) });
    await make(me, model, { title: "New", createdAt: daysAgo(30) });
    await make(other, model, { title: "Not mine" });
    // Same id in the other collection is a different person
    await make(me, model === "User" ? "Customer" : "User", { title: "Other account type" });

    const res = await request(app).get(url).set(login(me));

    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.body.notifications.map((n) => n.title)).toEqual(["New", "Old"]);
    expect(res.body.notifications[0]).not.toHaveProperty("recipientId");
    const count = await request(app).get(`${url}/unread-count`).set(login(me));
    expect(count.body.unreadCount).toBe(2);
  });

  it("marks one, then all, as read", async () => {
    const me = await create();
    const first = await make(me, model);
    await make(me, model);
    await make(me, model);
    const unread = async () =>
      (await request(app).get(`${url}/unread-count`).set(login(me))).body.unreadCount;

    expect((await request(app).put(`${url}/${first._id}/read`).set(login(me))).status).toBe(200);
    expect(await unread()).toBe(2);
    expect((await request(app).put(`${url}/read-all`).set(login(me))).status).toBe(200);
    expect(await unread()).toBe(0);
  });

  const titles = async (me) =>
    (await request(app).get(url).set(login(me))).body.notifications.map((n) => n.title);
  const unread = async (me) =>
    (await request(app).get(`${url}/unread-count`).set(login(me))).body.unreadCount;

  it("hiding one removes it from my bell but keeps the record", async () => {
    const me = await create();
    const gone = await make(me, model, { title: "Gone" });
    await make(me, model, { title: "Kept" });

    const res = await request(app).put(`${url}/${gone._id}/hide`).set(login(me));

    expect(res.status).toBe(200);
    expect(await titles(me)).toEqual(["Kept"]);
    expect(await unread(me)).toBe(1);
    const stored = await Notification.findById(gone._id).lean();
    expect(stored.hiddenAt).toBeInstanceOf(Date);
    expect(stored.readAt).toBeNull(); // cleared without being read
  });

  it("clear all keeps the records, and a message that came in after the list was loaded", async () => {
    const me = await create();
    const shown = await make(me, model, { title: "Shown", createdAt: daysAgo(1) });
    await make(me, model, { title: "Just arrived" });

    const bad = await request(app).put(`${url}/hide-all`).set(login(me)).send({ before: { $gt: "" } });
    const res = await request(app).put(`${url}/hide-all`).set(login(me)).send({ before: shown.createdAt });

    expect(bad.status).toBe(400);
    expect(res.status).toBe(200);
    expect(await titles(me)).toEqual(["Just arrived"]);
    expect(await Notification.countDocuments()).toBe(2);
  });

  it("stops showing messages after 90 days, without deleting them", async () => {
    const me = await create();
    await make(me, model, { title: "Too old", createdAt: daysAgo(91) });
    await make(me, model, { title: "Recent", createdAt: daysAgo(89) });

    expect(await titles(me)).toEqual(["Recent"]);
    expect(await unread(me)).toBe(1);
    expect(await Notification.countDocuments()).toBe(2);
  });

  it("can't hide someone else's", async () => {
    const me = await create();
    const other = await create();
    const theirs = await make(other, model);

    const one = await request(app).put(`${url}/${theirs._id}/hide`).set(login(me));
    await request(app).put(`${url}/hide-all`).set(login(me)).send({ before: new Date() });

    expect(one.status).toBe(404);
    expect((await Notification.findById(theirs._id)).hiddenAt).toBeNull();
  });

  it("can't mark someone else's as read", async () => {
    const me = await create();
    const other = await create();
    const theirs = await make(other, model);

    const one = await request(app).put(`${url}/${theirs._id}/read`).set(login(me));
    await request(app).put(`${url}/read-all`).set(login(me));
    const bad = await request(app).put(`${url}/not-an-id/read`).set(login(me));

    expect(one.status).toBe(404);
    expect(bad.status).toBe(404);
    expect((await Notification.findById(theirs._id)).readAt).toBeNull();
  });
});
