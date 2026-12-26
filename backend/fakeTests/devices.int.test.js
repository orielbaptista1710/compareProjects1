// backend/fakeTests/devices.int.test.js
//
// Browser push: who a device belongs to, and which devices a notification
// reaches. Firebase is mocked; nothing is really sent.
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from "vitest";
import request from "supertest";
import express from "express";
import cookieParser from "cookie-parser";

const { verifyIdToken, sendEach } = vi.hoisted(() => ({ verifyIdToken: vi.fn(), sendEach: vi.fn() }));
vi.mock("../config/firebaseAdmin.js", () => ({
  default: { auth: () => ({ verifyIdToken }), messaging: () => ({ sendEach }) },
}));

const expo = vi.hoisted(() => ({ send: vi.fn(), receipts: vi.fn() }));
vi.mock("expo-server-sdk", () => ({
  Expo: class {
    sendPushNotificationsAsync = expo.send;
    getPushNotificationReceiptsAsync = expo.receipts;
  },
}));

const { default: customerRoutes } = await import("../routes/customerRoutes.js");
const { default: authRoutes } = await import("../routes/authRoutes.js");
const { default: deviceRoutes } = await import("../routes/deviceRoutes.js");
const { default: errorHandler } = await import("../middleware/errorMiddleware.js");
const { startTestDb, stopTestDb, clearTestDb } = await import("./helpers/db.js");
const { createCustomer, createUser } = await import("./helpers/fixtures.js");
const { loginAsCustomer, loginAsDeveloper } = await import("./helpers/auth.js");
const { default: Device } = await import("../models/Device.js");
const { default: ExpoTicket } = await import("../models/ExpoTicket.js");
const { default: Notification } = await import("../models/Notification.js");
const { notify } = await import("../services/notificationService.js");

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use("/api/customers", customerRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/devices", deviceRoutes);
app.use(errorHandler);

const TOKEN = `browser-token-${"a".repeat(60)}`;
const register = (url, token = TOKEN, headers = {}, extra = {}) =>
  request(app).post(url).set(headers).send({ token, platform: "web", ...extra });

beforeAll(async () => {
  await startTestDb();
  await Device.init(); // the unique token index
});
afterAll(stopTestDb);
beforeEach(() => {
  sendEach.mockReset().mockImplementation(async (messages) => ({
    responses: messages.map(() => ({ success: true })),
  }));
});
afterEach(clearTestDb);

const PHONE = "ExponentPushToken[abcdefghij1234567890]";

describe("the app's devices", () => {
  const phone = (overrides) => ({ token: PHONE, platform: "android", offers: false, ...overrides });
  const post = (url, body, headers = {}) => request(app).post(url).set(headers).send(body);

  it("registers a phone, links it at login, and follows the offers switch", async () => {
    const customer = await createCustomer();
    await post("/api/devices", phone());
    expect(await Device.findOne().lean()).toMatchObject({ type: "expo", platform: "android", offers: false, recipientId: null });

    await post("/api/customers/devices", phone({ offers: true }), loginAsCustomer(customer, verifyIdToken));
    expect(await Device.find().lean()).toMatchObject([{ offers: true, recipientId: customer._id, recipientModel: "Customer" }]);

    expect((await request(app).delete("/api/devices").send({ token: PHONE })).status).toBe(200);
    expect(await Device.countDocuments()).toBe(0);
  });

  it.each([
    ["no answer about offers", { offers: undefined }],
    ["a browser token", { token: "a".repeat(60) }],
    ["an unknown platform", { platform: "windows" }],
  ])("refuses %s (400)", async (_label, overrides) => {
    expect((await post("/api/devices", phone(overrides))).status).toBe(400);
  });

  const message = (recipient) => ({
    recipientId: recipient._id, recipientModel: "Customer", type: "new_enquiry",
    title: "New enquiry", body: "Someone enquired.", link: "/customer-profile?tab=enquiries",
  });
  const own = (recipient, token, type = "expo", platform = "ios") =>
    Device.create({ token, type, platform, recipientId: recipient._id, recipientModel: "Customer", offers: false });

  it("a personal message reaches phone and browser, also with offers off and Firebase down", async () => {
    const me = await createCustomer();
    await own(me, PHONE);
    await own(me, "browser", "web", "web");
    sendEach.mockRejectedValue(new Error("firebase down"));
    expo.send.mockReset().mockResolvedValue([{ status: "ok", id: "ticket-1" }]);

    await notify([message(me)]);

    await vi.waitFor(async () => expect(await ExpoTicket.countDocuments()).toBe(1));
    expect(sendEach).toHaveBeenCalled();
    expect(expo.send.mock.calls[0][0]).toEqual([
      expect.objectContaining({ to: PHONE, title: "New enquiry", data: { link: "/customer-profile?tab=enquiries" } }),
    ]);
  });

  it("deletes a phone that is gone, whether Expo says so at once or in a later receipt", async () => {
    const me = await createCustomer();
    await own(me, "gone-now");
    await own(me, "gone-later");
    await own(me, "fine");
    const old = new Date(Date.now() - 20 * 60 * 1000);
    await ExpoTicket.create([
      { ticketId: "t-later", token: "gone-later", createdAt: old },
      { ticketId: "t-fine", token: "fine", createdAt: old },
    ]);
    expo.send.mockReset().mockImplementation(async (messages) =>
      messages.map((m) => (m.to === "gone-now"
        ? { status: "error", details: { error: "DeviceNotRegistered" } }
        : { status: "ok", id: `new-${m.to}` })));
    expo.receipts.mockReset().mockResolvedValue({
      "t-later": { status: "error", details: { error: "DeviceNotRegistered" } }, "t-fine": { status: "ok" },
    });

    await notify([message(me)]);

    await vi.waitFor(async () => {
      expect((await Device.find().lean()).map((d) => d.token)).toEqual(["fine"]);
      expect((await ExpoTicket.find().lean()).map((t) => t.ticketId).sort()).toEqual(["new-fine", "new-gone-later"]);
    });
  });
});

describe("registering a device", () => {
  it("logged out: stored without a person, whatever the body claims", async () => {
    const customer = await createCustomer();
    const res = await register("/api/devices", TOKEN, {}, {
      recipientId: String(customer._id), recipientModel: "Customer", offers: false,
    });

    expect(res.status).toBe(200);
    expect(await Device.findOne().lean()).toMatchObject({
      token: TOKEN, type: "web", platform: "web", offers: true, recipientId: null, recipientModel: null,
    });
  });

  it("logged in: linked to that account; logged out again: unlinked", async () => {
    const customer = await createCustomer();
    const developer = await createUser({ role: "developer" });

    await register("/api/customers/devices", TOKEN, loginAsCustomer(customer, verifyIdToken));
    expect(await Device.findOne().lean()).toMatchObject({ recipientId: customer._id, recipientModel: "Customer" });

    await register("/api/auth/devices", TOKEN, loginAsDeveloper(developer));
    expect(await Device.findOne().lean()).toMatchObject({ recipientId: developer._id, recipientModel: "User" });

    await register("/api/devices");
    expect(await Device.find().lean()).toMatchObject([{ recipientId: null, recipientModel: null }]);
  });

  it("needs a login on the linking routes (401)", async () => {
    expect((await register("/api/customers/devices")).status).toBe(401);
    expect((await register("/api/auth/devices")).status).toBe(401);
    expect(await Device.countDocuments()).toBe(0);
  });

  it.each([
    ["missing", undefined],
    ["an object", { $gt: "" }],
    ["too short", "abc"],
    ["too long", "a".repeat(5000)],
    ["with odd characters", `${"a".repeat(60)} <script>`],
  ])("refuses a token that is %s (400)", async (_label, token) => {
    const res = await request(app).post("/api/devices").send({ token, platform: "web" });
    expect(res.status).toBe(400);
  });

  it("removes a device", async () => {
    await register("/api/devices");
    const res = await request(app).delete("/api/devices").send({ token: TOKEN });

    expect(res.status).toBe(200);
    expect(await Device.countDocuments()).toBe(0);
  });
});

describe("sending", () => {
  const device = (recipient, recipientModel, token) =>
    Device.create({ token, type: "web", platform: "web", recipientId: recipient?._id ?? null, recipientModel });
  const message = (recipient) => ({
    recipientId: recipient._id, recipientModel: "Customer", type: "new_enquiry",
    title: "New enquiry", body: "Someone enquired.", link: "/customer-profile?tab=enquiries",
  });

  it("reaches every device of that person and nobody else's", async () => {
    const me = await createCustomer();
    const other = await createCustomer();
    await device(me, "Customer", "mine-1");
    await device(me, "Customer", "mine-2");
    await device(other, "Customer", "theirs");
    await device(me, "User", "same-id-other-account-type");
    await device(null, null, "logged-out");

    await notify([message(me)]);
    await vi.waitFor(() => expect(sendEach).toHaveBeenCalled());

    const sent = sendEach.mock.calls[0][0];
    expect(sent.map((m) => m.token).sort()).toEqual(["mine-1", "mine-2"]);
    expect(sent[0].data).toEqual({
      title: "New enquiry", body: "Someone enquired.", link: "/customer-profile?tab=enquiries",
    });
  });

  it("deletes tokens Firebase no longer knows, and keeps those that failed for another reason", async () => {
    const me = await createCustomer();
    await device(me, "Customer", "dead");
    await device(me, "Customer", "busy");
    sendEach.mockImplementation(async (messages) => ({
      responses: messages.map((m) => ({
        success: false,
        error: { code: m.token === "dead" ? "messaging/registration-token-not-registered" : "messaging/server-unavailable" },
      })),
    }));

    await notify([message(me)]);

    await vi.waitFor(async () => expect((await Device.find().lean()).map((d) => d.token)).toEqual(["busy"]));
  });

  it("a failing push still leaves the message in the bell", async () => {
    const me = await createCustomer();
    await device(me, "Customer", "mine");
    sendEach.mockRejectedValue(new Error("firebase down"));

    await expect(notify([message(me)])).resolves.toBeUndefined();
    await vi.waitFor(() => expect(sendEach).toHaveBeenCalled());

    expect(await Notification.countDocuments()).toBe(1);
  });
});
