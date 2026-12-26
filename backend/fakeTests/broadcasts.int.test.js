// backend/fakeTests/broadcasts.int.test.js
//
// Admin messages to everyone: who may send, which devices get them, that a
// restart or a double click never sends twice, and how they show in the bell.
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from "vitest";
import request from "supertest";
import express from "express";
import cookieParser from "cookie-parser";

const { verifyIdToken, sendEach } = vi.hoisted(() => ({ verifyIdToken: vi.fn(), sendEach: vi.fn() }));
vi.mock("../config/firebaseAdmin.js", () => ({
  default: { auth: () => ({ verifyIdToken }), messaging: () => ({ sendEach }) },
}));

const expoSend = vi.hoisted(() => vi.fn(async (messages) => messages.map((m) => ({ status: "ok", id: `t-${m.to}` }))));
vi.mock("expo-server-sdk", () => ({
  Expo: class { sendPushNotificationsAsync = expoSend; getPushNotificationReceiptsAsync = async () => ({}); },
}));

const { default: customerRoutes } = await import("../routes/customerRoutes.js");
const { default: adminRoutes } = await import("../routes/adminRoutes.js");
const { default: errorHandler } = await import("../middleware/errorMiddleware.js");
const { startTestDb, stopTestDb, clearTestDb } = await import("./helpers/db.js");
const { createAdminUser, createCustomer, createUser } = await import("./helpers/fixtures.js");
const { loginAsAdmin, loginAsCustomer, loginAsDeveloper } = await import("./helpers/auth.js");
const { default: Broadcast } = await import("../models/Broadcast.js");
const { default: BroadcastOpen } = await import("../models/BroadcastOpen.js");
const { default: Property } = await import("../models/Property.js");
const { default: deviceRoutes } = await import("../routes/deviceRoutes.js");
const { runDueBroadcasts } = await import("../services/broadcastSchedule.js");
const { default: Device } = await import("../models/Device.js");
const { default: Notification } = await import("../models/Notification.js");
const { resumeBroadcasts, runBroadcast } = await import("../services/broadcastService.js");

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use("/api/customers", customerRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/devices", deviceRoutes);
app.use(errorHandler);

const URL = "/api/admin/broadcasts";
const MESSAGE = { title: "Diwali offers", body: "New 2 & 3 BHK prices.", link: "/properties" };
let requestNo = 0;
const body = (overrides) => ({ ...MESSAGE, audience: "all", requestId: `request-id-${++requestNo}`, ...overrides });

const addDevices = (count, overrides = {}) =>
  Device.insertMany(Array.from({ length: count }, (_, i) => ({
    token: `token-${overrides.platform ?? "web"}-${i}-${Math.random()}`, type: "web", platform: "web", ...overrides,
  })));
const sentTokens = () => sendEach.mock.calls.flatMap(([messages]) => messages.map((m) => m.token));
const finished = () => vi.waitFor(async () => {
  const b = await Broadcast.findOne().lean();
  expect(b.status).toBe("sent");
  return b;
}, { timeout: 4000 });

let admin, asAdmin;
beforeAll(async () => {
  await startTestDb();
  await Promise.all([Broadcast.init(), BroadcastOpen.init()]); // the unique indexes
});
afterAll(stopTestDb);
beforeEach(async () => {
  sendEach.mockReset().mockImplementation(async (messages) => ({ responses: messages.map(() => ({ success: true })) }));
  admin = await createAdminUser();
  asAdmin = loginAsAdmin(admin);
});
afterEach(clearTestDb);

describe("who may send", () => {
  it.each([
    ["get", URL], ["get", `${URL}/audience`], ["post", URL], ["post", `${URL}/test`], ["put", `${URL}/64b000000000000000000001/cancel`], ["get", "/api/admin/notifications"],
  ])("%s %s is admin only", async (method, url) => {
    const developer = loginAsDeveloper(await createUser({ role: "developer" }));
    expect((await request(app)[method](url)).status).toBe(401);
    expect((await request(app)[method](url).set(developer).send(method === "get" ? undefined : body())).status).toBe(403);
    expect(await Broadcast.countDocuments()).toBe(0);
  });
});

describe("sending", () => {
  it("reaches every device that accepts offers, once, in batches, and counts them", async () => {
    await addDevices(1100);
    await addDevices(3, { offers: false });

    const res = await request(app).post(URL).set(asAdmin).send(body({ sentBy: "someone-else", status: "sent" }));
    expect(res.status).toBe(202);
    const broadcast = await finished();

    expect(broadcast).toMatchObject({ ...MESSAGE, sentBy: admin._id, sentCount: 1100, failedCount: 0 });
    expect(sendEach.mock.calls.map(([m]) => m.length)).toEqual([500, 500, 100]);
    expect(new Set(sentTokens()).size).toBe(1100);
  });

  it("the same request twice sends once", async () => {
    await addDevices(2);
    const same = body();
    const [a, b] = await Promise.all([
      request(app).post(URL).set(asAdmin).send(same),
      request(app).post(URL).set(asAdmin).send(same),
    ]);
    await finished();

    expect(a.body.id).toBe(b.body.id);
    expect(await Broadcast.countDocuments()).toBe(1);
    expect(sentTokens()).toHaveLength(2);
  });

  it("continues after a restart with the devices that are left", async () => {
    const devices = await addDevices(4);
    await Broadcast.create({ ...body(), sentBy: admin._id, cursor: devices[1]._id, sentCount: 2 });

    await resumeBroadcasts();

    expect(sentTokens().sort()).toEqual([devices[2].token, devices[3].token].sort());
    expect(await Broadcast.findOne().lean()).toMatchObject({ status: "sent", sentCount: 4 });
  });

  it("two servers working on it at once don't send twice", async () => {
    await addDevices(700);
    const { _id } = await Broadcast.create({ ...body(), sentBy: admin._id });

    await Promise.all([runBroadcast(_id), runBroadcast(_id)]);

    expect(sentTokens()).toHaveLength(700);
    expect(await Broadcast.findOne().lean()).toMatchObject({ status: "sent", sentCount: 700 });
  });

  it("counts failures, also when Firebase is down, and still finishes", async () => {
    await addDevices(3);
    sendEach.mockRejectedValue(new Error("firebase down"));

    await request(app).post(URL).set(asAdmin).send(body());

    expect(await finished()).toMatchObject({ sentCount: 0, failedCount: 3 });
  });

  it.each([
    ["no title", { title: "  " }],
    ["only markup as text", { body: "<b></b>" }],
    ["a title that is too long", { title: "a".repeat(66) }],
    ["an outside link", { link: "https://evil.example" }],
    ["a protocol-relative link", { link: "//evil.example" }],
    ["an unknown audience", { audience: "everyone" }],
    ["no request id", { requestId: undefined }],
  ])("refuses %s (400)", async (_label, overrides) => {
    const res = await request(app).post(URL).set(asAdmin).send(body(overrides));
    expect(res.status).toBe(400);
    expect(await Broadcast.countDocuments()).toBe(0);
  });

  it("refuses Android while no Android device is registered (409)", async () => {
    await addDevices(1);
    expect((await request(app).post(URL).set(asAdmin).send(body({ audience: "android" }))).status).toBe(409);
  });

  it("'app' reaches Android and iPhone together, but no browsers", async () => {
    const phones = await Device.create([
      { token: "phone-a", type: "expo", platform: "android", offers: true },
      { token: "phone-i", type: "expo", platform: "ios", offers: true },
    ]);
    await addDevices(2);
    expect((await request(app).get(`${URL}/audience`).set(asAdmin)).body.devices)
      .toEqual({ all: 4, web: 2, app: 2, android: 1, ios: 1 });

    expect((await request(app).post(URL).set(asAdmin).send(body({ audience: "app" }))).status).toBe(202);
    await finished();
    expect(expoSend.mock.calls.flatMap(([m]) => m.map((x) => x.to)).sort()).toEqual(phones.map((d) => d.token).sort());
    expect(sendEach).not.toHaveBeenCalled();
  });

  it("tells how many devices each audience has", async () => {
    await addDevices(2);
    await addDevices(1, { offers: false });
    const res = await request(app).get(`${URL}/audience`).set(asAdmin);
    expect(res.body.devices).toEqual({ all: 2, web: 2, app: 0, android: 0, ios: 0 });
  });
});

describe("one city", () => {
  it("reaches only devices with that city, and the page shows the cities to choose from", async () => {
    await addDevices(2, { city: "Pune" });
    await addDevices(1, { city: "pune" });
    await addDevices(4, { city: "Mumbai" });
    await addDevices(1);

    const page = await request(app).get(`${URL}/audience`).query({ city: "Pune" }).set(asAdmin);
    expect(page.body.devices).toMatchObject({ all: 3, web: 3 });
    expect(page.body.cities.map(({ count }) => count)).toEqual([4, 3]);

    await request(app).post(URL).set(asAdmin).send(body({ city: "Pune" }));
    expect(await finished()).toMatchObject({ city: "Pune", sentCount: 3 });
    expect((await request(app).post(URL).set(asAdmin).send(body({ city: "Goa" }))).status).toBe(409);
  });

  it("is stored with the device, kept when not mentioned, and cleaned", async () => {
    const token = "a".repeat(40);
    const save = (extra) => request(app).post("/api/devices").send({ token, platform: "web", ...extra });
    const stored = async () => (await Device.findOne({ token }).lean()).city;
    await save({ city: " Navi Mumbai " });
    expect(await stored()).toBe("Navi Mumbai");
    await save({});
    expect(await stored()).toBe("Navi Mumbai");
    await save({ city: { $ne: null } });
    expect(await stored()).toBeNull();
  });
});

describe("scheduled", () => {
  const inAnHour = () => new Date(Date.now() + 3_600_000).toISOString();
  const makeDue = () => Broadcast.updateMany({ status: "scheduled" }, { $set: { sendAt: new Date(Date.now() - 1000) } });

  it("waits for its time, then goes out once", async () => {
    await addDevices(2);
    expect((await request(app).post(URL).set(asAdmin).send(body({ sendAt: inAnHour() }))).status).toBe(202);
    await runDueBroadcasts();
    expect(sendEach).not.toHaveBeenCalled();
    expect((await Broadcast.findOne().lean()).status).toBe("scheduled");

    await makeDue();
    await Promise.all([runDueBroadcasts(), runDueBroadcasts()]);
    await finished();
    expect(sentTokens()).toHaveLength(2);
  });

  it("starts by itself when the time comes", async () => {
    await addDevices(1);
    await request(app).post(URL).set(asAdmin).send(body({ sendAt: new Date(Date.now() + 700).toISOString() }));
    await finished();
    expect(sentTokens()).toHaveLength(1);
  });

  it("can be cancelled until it starts, and stays in the history", async () => {
    await addDevices(1);
    const { body: { id } } = await request(app).post(URL).set(asAdmin).send(body({ sendAt: inAnHour() }));
    expect((await request(app).put(`${URL}/${id}/cancel`).set(asAdmin)).status).toBe(200);
    await makeDue();
    await runDueBroadcasts();
    expect(sendEach).not.toHaveBeenCalled();
    expect(await Broadcast.findById(id).lean()).toMatchObject({ status: "cancelled", cancelledBy: admin._id });
    expect((await request(app).put(`${URL}/${id}/cancel`).set(asAdmin)).status).toBe(409);
  });

  it.each([["the past", -1000], ["more than 60 days ahead", 61 * 86_400_000]])("refuses a time in %s", async (_l, ms) => {
    expect((await request(app).post(URL).set(asAdmin).send(body({ sendAt: new Date(Date.now() + ms).toISOString() }))).status).toBe(400);
  });
});

describe("same-day warning", () => {
  it("lists what goes out on that day in India, without cancelled ones", async () => {
    const at = (iso, extra) => Broadcast.create({ ...body(), title: iso, sentBy: admin._id, status: "sent", sendAt: new Date(iso), ...extra });
    await at("2026-12-23T18:29:00Z"); // 23 Dec, 23:59 in India
    await at("2026-12-23T18:31:00Z"); // 24 Dec, 00:01
    await at("2026-12-24T10:00:00Z");
    await at("2026-12-24T11:00:00Z", { status: "cancelled" });

    const res = await request(app).get(`${URL}/audience`).query({ at: "2026-12-24T06:00:00Z" }).set(asAdmin);
    expect(res.body.sameDay.map((b) => b.title)).toEqual(["2026-12-23T18:31:00Z", "2026-12-24T10:00:00Z"]);
  });
});

describe("taps", () => {
  it("are counted once per device, and only for real ones", async () => {
    const [device] = await addDevices(1);
    await request(app).post(URL).set(asAdmin).send(body());
    const { _id } = await finished();
    const { open } = sendEach.mock.calls[0][0][0].data;
    expect(open).toBe(`${_id}/${device._id}`);

    for (const path of [open, open, `${_id}/64b000000000000000000001`, `64b000000000000000000001/${device._id}`, "x/y"]) {
      expect((await request(app).post(`/api/devices/opened/${path}`)).status).toBe(204);
    }
    expect((await Broadcast.findById(_id).lean()).openedCount).toBe(1);
  });
});

describe("the app's message list", () => {
  it("has only what was meant for this phone since it registered", async () => {
    const token = "ExponentPushToken[abcdefghijkl]";
    await request(app).post("/api/devices").send({ token, platform: "android", offers: true, city: "Panvel" });
    const at = (title, extra) => Broadcast.create({ ...body(), title, sentBy: admin._id, status: "sent", sendAt: new Date(Date.now() + 5000), ...extra });
    await at("all");
    await at("app", { audience: "app" });
    await at("android", { audience: "android" });
    await at("my city", { city: "panvel" });
    await at("web", { audience: "web" });
    await at("ios", { audience: "ios" });
    await at("other city", { city: "Pune" });
    await at("planned", { status: "scheduled" });
    await at("cancelled", { status: "cancelled" });
    await at("before", { sendAt: new Date(Date.now() - 60_000) });

    const list = (t = token) => request(app).post("/api/devices/messages").send({ token: t });
    const res = await list();
    expect(res.body.items.map((b) => b.title).sort()).toEqual(["all", "android", "app", "my city"]);
    expect(Object.keys(res.body.items[0]).sort()).toEqual(["_id", "body", "createdAt", "link", "title"]);
    expect((await list("ExponentPushToken[unknown12345]")).body.items).toEqual([]);
    expect((await list({ $ne: null })).status).toBe(400);
    await Device.updateOne({ token }, { $set: { offers: false } });
    expect((await list()).body.items).toEqual([]);
  });
});

describe("project photo", () => {
  const listing = async (url, status = "approved") => {
    const { insertedId } = await Property.collection.insertOne({ title: "Sea View", slug: url + status, status, coverImage: { url } });
    return `/property/${insertedId}`;
  };

  it("is looked up from the listing, made smaller, and sent along", async () => {
    await addDevices(1);
    const link = await listing("https://res.cloudinary.com/x/image/upload/v1/a.png");
    await request(app).post(URL).set(asAdmin).send(body({ link, showPhoto: true, image: "https://evil.example/x.png" }));
    await finished();
    expect(sendEach.mock.calls[0][0][0].data.image)
      .toBe("https://res.cloudinary.com/x/image/upload/c_fill,w_800,h_400,q_auto,f_jpg/v1/a.png");
  });

  it("is refused for other pages, unapproved listings and photos on this computer", async () => {
    const links = ["/properties", await listing("https://res.cloudinary.com/a.png", "pending"), await listing("http://localhost:5000/a.png")];
    for (const link of links) {
      expect((await request(app).post(URL).set(asAdmin).send(body({ link, showPhoto: true }))).status).toBe(400);
    }
    expect(await Broadcast.countDocuments()).toBe(0);
  });
});

describe("test send", () => {
  it("goes to this admin's own browser only, and isn't stored", async () => {
    await addDevices(2);
    const none = await request(app).post(`${URL}/test`).set(asAdmin).send(MESSAGE);
    await addDevices(1, { token: "my-browser", recipientId: admin._id, recipientModel: "User" });
    const res = await request(app).post(`${URL}/test`).set(asAdmin).send(MESSAGE);

    expect(none.status).toBe(409);
    expect(res.status).toBe(200);
    expect(sentTokens()).toEqual(["my-browser"]);
    expect(await Broadcast.countDocuments()).toBe(0);
  });
});

describe("history and audit", () => {
  it("shows who sent a broadcast", async () => {
    await Broadcast.create({ ...body(), sentBy: admin._id });
    const res = await request(app).get(URL).set(asAdmin);
    expect(res.body).toMatchObject({ total: 1, data: [{ title: MESSAGE.title, sentBy: { displayName: admin.displayName } }] });
  });

  it("lists personal messages with both people's names, also after the user cleared them", async () => {
    const customer = await createCustomer({ customerName: "Asha Rao", customerEmail: "asha@example.com" });
    await Notification.create({
      recipientId: customer._id, recipientModel: "Customer", type: "agent_approved", title: "t", body: "b",
      link: "/customer-profile", actorId: admin._id, hiddenAt: new Date(),
    });

    const res = await request(app).get("/api/admin/notifications").set(asAdmin);

    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0]).toMatchObject({
      recipientId: { customerName: "Asha Rao" }, actorId: { displayName: admin.displayName },
    });
    expect(res.body.data[0].hiddenAt).toBeTruthy();
    expect(JSON.stringify(res.body)).not.toContain("asha@example.com");
  });
});

describe("in the bell", () => {
  const BELL = "/api/customers/notifications";
  const later = (ms) => new Date(Date.now() + ms);
  const setup = async () => {
    const me = await createCustomer();
    const other = await createCustomer();
    const broadcast = await Broadcast.create({ ...body(), sentBy: admin._id, status: "sent", sendAt: later(5000) });
    return { me: loginAsCustomer(me, verifyIdToken), other: loginAsCustomer(other, verifyIdToken), broadcast };
  };
  const bell = async (who) => ({
    titles: (await request(app).get(BELL).set(who)).body.notifications.map((n) => n.title),
    unread: (await request(app).get(`${BELL}/unread-count`).set(who)).body.unreadCount,
  });

  it("reading or clearing it changes only my bell", async () => {
    const { me, other, broadcast } = await setup();
    expect(await bell(me)).toEqual({ titles: [MESSAGE.title], unread: 1 });

    expect((await request(app).put(`${BELL}/${broadcast._id}/read`).set(me)).status).toBe(200);
    expect(await bell(me)).toEqual({ titles: [MESSAGE.title], unread: 0 });

    expect((await request(app).put(`${BELL}/${broadcast._id}/hide`).set(me)).status).toBe(200);
    expect(await bell(me)).toEqual({ titles: [], unread: 0 });
    expect(await bell(other)).toEqual({ titles: [MESSAGE.title], unread: 1 });
  });

  it("read-all and hide-all include it", async () => {
    const { me } = await setup();
    await request(app).put(`${BELL}/read-all`).set(me);
    expect((await bell(me)).unread).toBe(0);
    await request(app).put(`${BELL}/hide-all`).set(me).send({ before: later(10_000).toISOString() });
    expect((await bell(me)).titles).toEqual([]);
  });

  it("isn't shown for messages to the app only, or from before the account existed", async () => {
    const { me } = await setup();
    await Broadcast.deleteMany({});
    await Broadcast.create({ ...body({ audience: "android" }), sentBy: admin._id, sendAt: later(5000) });
    await Broadcast.create({ ...body(), sentBy: admin._id, sendAt: later(-60_000) });
    await Broadcast.create({ ...body(), city: "Pune", sentBy: admin._id, sendAt: later(5000) });
    await Broadcast.create({ ...body(), status: "scheduled", sentBy: admin._id, sendAt: later(5000) });
    await Broadcast.create({ ...body(), status: "cancelled", sentBy: admin._id, sendAt: later(5000) });
    expect(await bell(me)).toEqual({ titles: [], unread: 0 });
  });
});
