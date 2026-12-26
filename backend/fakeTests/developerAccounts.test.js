// backend/fakeTests/developerAccounts.test.js
//
// Admin's Developers tab: create an account, new password, deactivate and
// reactivate; and the same login from the mobile app.
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import app from "./helpers/testApp.js";
import { startTestDb, stopTestDb, clearTestDb } from "./helpers/db.js";
import { createAdminUser, createProperty, createUser } from "./helpers/fixtures.js";
import { loginAsAdmin, loginAsDeveloper } from "./helpers/auth.js";
import User from "../models/User.js";
import Property from "../models/Property.js";
import logger from "../utils/logger.js";

const URL = "/api/admin/developers";
const NEW = { displayName: "Acme Builders", username: " Acme.Builders ", companyName: "", email: "Ops@Acme.in", phone: "9800000000" };

beforeAll(startTestDb);
afterAll(stopTestDb);

let admin;
let asAdmin;
beforeEach(async () => {
  admin = await createAdminUser();
  asAdmin = loginAsAdmin(admin);
});
afterEach(async () => {
  vi.restoreAllMocks();
  await clearTestDb();
});

const create = (body = NEW) => request(app).post(URL).set(asAdmin).send(body);
const login = (username, password, headers = {}) => request(app).post("/api/auth/login").set(headers).send({ username, password });

describe("who may use it", () => {
  const id = new mongoose.Types.ObjectId();
  it.each([["get", URL], ["post", URL], ["post", `${URL}/${id}/password`], ["put", `${URL}/${id}/active`]])("%s %s: admins only", async (method, url) => {
    expect((await request(app)[method](url).send({})).status).toBe(401);
    expect((await request(app)[method](url).set(loginAsDeveloper(await createUser({ role: "developer" }))).send({})).status).toBe(403);
  });
});

describe("creating a developer", () => {
  it("returns a password once, and it works on the website and in the app", async () => {
    const info = vi.spyOn(logger, "info");
    const res = await create();
    expect(res.status).toBe(201);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.body).toMatchObject({ username: "acme.builders", displayName: "Acme Builders" });
    expect(res.body.password).toMatch(/^[\w-]{16}$/);
    expect(JSON.stringify(info.mock.calls)).not.toContain(res.body.password);

    const saved = await User.findOne({ username: "acme.builders" }).select("+password").lean();
    expect(saved).toMatchObject({ role: "developer", isActive: true, email: "ops@acme.in", phone: "+919800000000" });
    expect(saved.companyName).toBeUndefined();
    expect(saved.password).not.toBe(res.body.password);

    const web = await login("acme.builders", res.body.password);
    expect(web.status).toBe(200);
    expect(web.headers["set-cookie"]?.[0]).toMatch(/^token=/);
    expect(web.body.token).toBeUndefined();

    // The app gets the token in the answer, no cookie, and sends it as a Bearer header
    const mobile = await login("acme.builders", res.body.password, { "X-Client": "mobile" });
    expect(mobile.headers["set-cookie"]).toBeUndefined();
    const mine = await request(app).get("/api/properties/my-properties").set("Authorization", `Bearer ${mobile.body.token}`);
    expect(mine.status).toBe(200);
  });

  it("can't make an admin, whatever is sent", async () => {
    await create({ ...NEW, role: "admin", permissions: ["manage_users"], isActive: false, password: "chosen-by-caller" });
    const saved = await User.findOne({ username: "acme.builders" }).lean();
    expect(saved).toMatchObject({ role: "developer", permissions: ["manage_own_listings"], isActive: true });
    expect((await login("acme.builders", "chosen-by-caller")).status).toBe(401);
  });

  it("names the field that is wrong or already used", async () => {
    expect((await create({ ...NEW, username: "a b" })).body.errors).toHaveProperty("username");
    expect((await create({ ...NEW, displayName: "<b></b>" })).body.errors).toHaveProperty("displayName");
    expect((await create({ ...NEW, email: "nope", phone: "12" })).body.errors).toMatchObject({ email: expect.any(String), phone: expect.any(String) });
    expect((await create({ username: { $ne: null } })).status).toBe(400);
    await create();
    const same = await create();
    expect(same.status).toBe(409);
    expect(same.body.errors).toHaveProperty("username");
    expect((await create({ ...NEW, username: "other" })).body.errors).toHaveProperty("email");
    expect((await create({ ...NEW, username: "other", email: "" })).body.errors).toHaveProperty("phone");
    expect((await create({ ...NEW, username: "other", email: "", phone: "" })).status).toBe(201);
  });
});

describe("managing developers", () => {
  it("lists developers only, by status and by the start of a name", async () => {
    await createUser({ role: "developer", displayName: "Sunrise Homes" });
    await createUser({ role: "user", displayName: "Old (Legacy)" });
    await createUser({ role: "developer", displayName: "Gone", isActive: false });
    const names = async (query) => (await request(app).get(URL).query(query).set(asAdmin)).body.data.map((u) => u.displayName).sort();
    expect(await names({})).toEqual(["Old (Legacy)", "Sunrise Homes"]);
    expect(await names({ status: "inactive" })).toEqual(["Gone"]);
    expect(await names({ search: "old (" })).toEqual(["Old (Legacy)"]);
    expect(await names({ search: "homes" })).toEqual([]);
    const { data } = (await request(app).get(URL).set(asAdmin)).body;
    expect(data[0]).not.toHaveProperty("password");
  });

  it("gives a new password; the old one and the sign-ins made with it stop working", async () => {
    const dev = await createUser({ role: "developer", username: "dev1" });
    const mine = (headers) => request(app).get("/api/properties/my-properties").set(headers);
    const aMinuteAgo = Math.floor(Date.now() / 1000) - 60;
    const before = { Authorization: `Bearer ${jwt.sign({ id: dev._id, iat: aMinuteAgo }, process.env.JWT_SECRET)}` };
    expect((await mine(before)).status).toBe(200);
    const res = await request(app).post(`${URL}/${dev._id}/password`).set(asAdmin).send({});
    expect(res.status).toBe(200);
    expect((await login("dev1", "Password123!")).status).toBe(401);
    expect((await login("dev1", res.body.password)).status).toBe(200);
    expect((await mine(before)).status).toBe(401);
    expect((await mine(loginAsDeveloper(dev))).status).toBe(200);
  });

  it("deactivating blocks the login and hides live listings; reactivating undoes both", async () => {
    const dev = await createUser({ role: "developer", username: "dev2" });
    const live = await createProperty({ userId: dev._id, status: "approved" });
    const waiting = await createProperty({ userId: dev._id, status: "pending" });
    const setActive = (active) => request(app).put(`${URL}/${dev._id}/active`).set(asAdmin).send({ active });
    const status = async (p) => (await Property.findById(p._id).lean()).status;

    expect((await setActive(false)).body.listings).toBe(1);
    expect([await status(live), await status(waiting)]).toEqual(["suspended", "pending"]);
    expect((await login("dev2", "Password123!")).status).toBe(403);
    expect((await request(app).get("/api/properties/my-properties").set(loginAsDeveloper(dev))).status).toBe(403);

    await setActive(true);
    expect(await status(live)).toBe("approved");
    expect((await login("dev2", "Password123!")).status).toBe(200);
    expect((await setActive("yes")).status).toBe(400);
  });

  it("never touches an admin account", async () => {
    const other = await createAdminUser({ username: "boss" });
    expect((await request(app).post(`${URL}/${other._id}/password`).set(asAdmin).send({})).status).toBe(404);
    expect((await request(app).put(`${URL}/${other._id}/active`).set(asAdmin).send({ active: false })).status).toBe(404);
    expect((await login("boss", "Password123!")).status).toBe(200);
    expect((await request(app).put(`${URL}/not-an-id/active`).set(asAdmin).send({ active: true })).status).toBe(400);
  });
});
