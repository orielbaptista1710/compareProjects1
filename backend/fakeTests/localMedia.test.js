// backend/fakeTests/localMedia.test.js
//
// MEDIA_STORAGE=local: listing files kept in backend/uploads/ for development.
// Files are really written, in the test customer's own folder, then removed.
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from "vitest";
import express from "express";
import path from "node:path";
import { rm } from "node:fs/promises";
import request from "supertest";

const { verifyIdToken } = vi.hoisted(() => ({ verifyIdToken: vi.fn() }));
vi.mock("../config/firebaseAdmin.js", () => ({ default: { auth: () => ({ verifyIdToken }) } }));

const { default: roleApp } = await import("./helpers/roleSystemApp.js");
const { default: localMediaRoutes } = await import("../routes/localMediaRoutes.js");
const { LOCAL_MEDIA_ROOT, presignLocalUpload } = await import("../services/localMediaStorage.js");
const { isMediaStorageEnabled } = await import("../services/mediaStorage.js");
const { startTestDb, stopTestDb, clearTestDb } = await import("./helpers/db.js");
const { CONSENT, createCustomer } = await import("./helpers/fixtures.js");

const app = express();
app.use("/api/local-media", localMediaRoutes);
app.use(roleApp);

const PHOTO = Buffer.from("not really a photo");
const TYPE = "image/webp";
let customer;

beforeAll(startTestDb);
afterAll(stopTestDb);
beforeEach(async () => {
  process.env.ENABLE_MEDIA_UPLOAD = "true";
  process.env.MEDIA_STORAGE = "local";
  customer = await createCustomer({ emailVerified: true });
  verifyIdToken.mockResolvedValue({ uid: customer.firebaseUid });
});
afterEach(async () => {
  await rm(path.join(LOCAL_MEDIA_ROOT, "listings", "customer", String(customer._id)), { recursive: true, force: true });
  await clearTestDb();
  delete process.env.ENABLE_MEDIA_UPLOAD;
  delete process.env.MEDIA_STORAGE;
});

const asCustomer = (req) => req.set("Authorization", "Bearer token");
const getLink = async () => {
  const res = await asCustomer(request(app).post("/api/customers/listings/media/sign")).send({
    files: [{ kind: "image", contentType: TYPE, size: PHOTO.length }],
  });
  expect(res.status).toBe(200);
  return res.body.uploads[0];
};
const put = (url, body = PHOTO, type = TYPE) => request(app).put(url).set("Content-Type", type).send(body);

describe("local media storage", () => {
  it("uploads a photo, serves it, and accepts it on a listing", async () => {
    const { uploadUrl, url } = await getLink();
    expect((await put(uploadUrl)).status).toBe(200);

    const shown = await request(app).get(url);
    expect(shown.status).toBe(200);
    expect(shown.headers["content-type"]).toBe(TYPE);
    expect(shown.body.equals(PHOTO)).toBe(true);

    const saved = await asCustomer(request(app).post("/api/customers/listings")).send({
      ...CONSENT,
      title: "2BHK in Andheri",
      description: "Sunny flat, close to the station.",
      state: "Maharashtra", city: "Mumbai", locality: "Andheri", address: "12 Test Road", pincode: "400053",
      price: 9500000, propertyType: "Villa", furnishing: "Unfurnished",
      coverImage: { url, category: "balcony" },
    });
    expect(saved.status).toBe(201);
    expect(saved.body.property.coverImage).toMatchObject({ url, category: "balcony" });
  });

  it("never replaces a stored file", async () => {
    const { uploadUrl } = await getLink();
    await put(uploadUrl);
    expect((await put(uploadUrl)).status).toBe(412);
  });

  it("refuses a missing, changed or expired link, another type, and another size", async () => {
    const { uploadUrl, url } = await getLink();
    expect((await put(url)).status).toBe(403);
    expect((await put(uploadUrl.replace(/size=\d+/, "size=999999"))).status).toBe(403);
    expect((await put(uploadUrl, PHOTO, "text/html")).status).toBe(403);
    expect((await put(uploadUrl, Buffer.from("short"))).status).toBe(400);

    const key = url.replace("/api/local-media/", "");
    const old = presignLocalUpload({ key, contentType: TYPE, size: PHOTO.length, now: Date.now() - 3_600_000 });
    expect((await put(old.uploadUrl)).status).toBe(403);
    expect((await request(app).get(url)).status).toBe(404); // none of them stored anything
  });

  it("refuses a key outside the listing folders, even with a valid signature", async () => {
    const { uploadUrl } = presignLocalUpload({ key: "listings/customer/server.js", contentType: TYPE, size: PHOTO.length });
    expect((await put(uploadUrl)).status).toBe(403);
  });

  it("stays off in production, where the disk is wiped on every deploy", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(isMediaStorageEnabled()).toBe(false);
    vi.unstubAllEnvs();
  });
});
