// backend/fakeTests/developerAuth.int.test.js
//
// Developer auth flow, end to end through the real routes and middleware:
//   POST /api/auth/login, GET /api/auth/me, POST /api/auth/logout
//   and every developer-only route under /api/properties (protect + isDeveloper
//   + developerListingOwner).
//
// Each developer route is hit with: no token, a customer (Firebase) token, an
// admin token, a deactivated developer, and the wrong owner. Exact status codes
// and response bodies are asserted so a change to the contract shows up here.
//
// Known-broken items are `it.fails` with a TODO naming the fix in the report.
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { generateKeyPairSync } from "node:crypto";
import app from "./helpers/testApp.js";
import { startTestDb, stopTestDb, clearTestDb } from "./helpers/db.js";
import { seedBasics } from "./helpers/seed.js";
import { loginAsDeveloper, loginAsAdmin } from "./helpers/auth.js";
import { CONSENT, createUser, signToken } from "./helpers/fixtures.js";
import Property from "../models/Property.js";
import User from "../models/User.js";

const PASSWORD = "Password123!"; // fixtures.createUser default

let cast;

beforeAll(startTestDb);
afterAll(stopTestDb);
beforeEach(async () => {
  cast = await seedBasics();
});
afterEach(clearTestDb);

// ── Token helpers ────────────────────────────────────────────────────────────

// What a real customer sends: a Firebase ID token, which is an RS256 JWT
// signed by Google (here: by a throwaway RSA key with the same claims).
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const firebaseLikeToken = (customer) =>
  jwt.sign({ email_verified: true, firebase: { sign_in_provider: "password" } }, privateKey, {
    algorithm: "RS256",
    keyid: "test-kid",
    issuer: "https://securetoken.google.com/test-project",
    audience: "test-project",
    subject: customer.firebaseUid,
    expiresIn: "1h",
  });

// alg:none token claiming to be developer A (classic JWT bypass attempt)
const unsignedToken = (user) => {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "none", typ: "JWT" })}.${b64({ id: String(user._id), role: "developer" })}.`;
};

const bearer = (token) => ({ Authorization: `Bearer ${token}` });

const tokenFromSetCookie = (res) => {
  const cookie = (res.headers["set-cookie"] ?? []).find((c) => c.startsWith("token="));
  return cookie ? decodeURIComponent(cookie.split(";")[0].slice("token=".length)) : null;
};

// A body that passes the developer listing rules (same as propertyDeveloperAuth.test.js)
const validListing = (overrides = {}) => ({
  ...CONSENT,
  developerName: "Dev Co",
  title: "New listing",
  description: "A test property description.",
  state: "Maharashtra",
  city: "Mumbai",
  locality: "Andheri",
  address: "123 Test Street",
  pincode: "400001",
  price: 5000000,
  propertyType: "Villa",
  furnishing: "Unfurnished",
  possessionStatus: "Ready to Move",
  unitsAvailable: 1,
  ...overrides,
});

// ═════════════════════════════════════════════════════════════════════════════
// POST /api/auth/login
// ═════════════════════════════════════════════════════════════════════════════
describe("POST /api/auth/login", () => {
  const login = (body) => request(app).post("/api/auth/login").send(body);

  it("200: returns exactly {_id, displayName, username, role} and sets an httpOnly token cookie", async () => {
    const dev = cast.developerA;
    const res = await login({ username: dev.username, password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      user: {
        _id: String(dev._id),
        displayName: dev.displayName,
        username: dev.username,
        role: "developer",
      },
    });
    const cookie = res.headers["set-cookie"].find((c) => c.startsWith("token="));
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i); // non-production
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);
  });

  it("the token it issues is accepted by protect (login → /me round trip)", async () => {
    const res = await login({ username: cast.developerA.username, password: PASSWORD });
    const me = await request(app).get("/api/auth/me").set(bearer(tokenFromSetCookie(res)));
    expect(me.status).toBe(200);
    expect(me.body.user.username).toBe(cast.developerA.username);
  });

  it("normalises the username (case and surrounding spaces)", async () => {
    const res = await login({ username: `  ${cast.developerA.username.toUpperCase()}  `, password: PASSWORD });
    expect(res.status).toBe(200);
  });

  it("user enumeration: wrong password and unknown username give an identical status and body", async () => {
    const wrongPassword = await login({ username: cast.developerA.username, password: "not-the-password" });
    const unknownUser = await login({ username: "nobody-by-this-name", password: "not-the-password" });

    expect(wrongPassword.status).toBe(401);
    expect(unknownUser.status).toBe(401);
    expect(wrongPassword.body).toEqual(unknownUser.body);
    expect(wrongPassword.body).toEqual({ success: false, message: "Invalid username or password" });
    expect(wrongPassword.headers["set-cookie"]).toBeUndefined();
  });

  it("a deactivated account with a WRONG password looks like any other failure (doesn't reveal the account exists)", async () => {
    const dev = await createUser({ role: "developer", isActive: false });
    const res = await login({ username: dev.username, password: "wrong" });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ success: false, message: "Invalid username or password" });
  });

  it("403 for a deactivated account with the right password, and no cookie", async () => {
    const dev = await createUser({ role: "developer", isActive: false });
    const res = await login({ username: dev.username, password: PASSWORD });
    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      success: false,
      message: "Your account has been deactivated. Please contact admin.",
    });
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it.each([
    ["missing password", { username: "someone" }],
    ["missing username", { password: "x" }],
    ["empty strings", { username: "", password: "" }],
    ["whitespace only", { username: "   ", password: "   " }],
    ["NoSQL operator objects", { username: { $gt: "" }, password: { $gt: "" } }],
    ["arrays", { username: ["a"], password: ["b"] }],
  ])("400 for invalid input: %s", async (_label, body) => {
    const res = await login(body);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ success: false, message: "Username and password are required" });
  });

  it("400 VALIDATION_ERROR for a body that isn't valid JSON", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .set("Content-Type", "application/json")
      .send('{"username": "a", ');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      success: false,
      code: "VALIDATION_ERROR",
      message: "Request body is not valid JSON",
    });
  });

  it("an internal failure is a bare 500 'Server error' with no stack or library message", async () => {
    const secret = process.env.JWT_SECRET;
    delete process.env.JWT_SECRET; // jwt.sign throws "secretOrPrivateKey must have a value"
    try {
      const res = await login({ username: cast.developerA.username, password: PASSWORD });
      expect(res.status).toBe(500);
      expect(res.body).toEqual({ success: false, message: "Server error" });
    } finally {
      process.env.JWT_SECRET = secret;
    }
  });

  it("a customer can't log in here (customers have no User row)", async () => {
    const res = await login({ username: cast.customer.customerName.toLowerCase(), password: PASSWORD });
    expect(res.status).toBe(401);
  });

  // Seconds the token cookie lives: Max-Age, else Expires, else 0 (a session
  // cookie ends with the browser). Never throws, so the it.fails below can only
  // fail on its lifetime assertions.
  const cookieLifetime = (cookie) => {
    const maxAge = /Max-Age=(\d+)/i.exec(cookie);
    if (maxAge) return Number(maxAge[1]);
    const expires = /Expires=([^;]+)/i.exec(cookie);
    return expires ? Math.round((Date.parse(expires[1]) - Date.now()) / 1000) : 0;
  };

  // Preconditions for the it.fails below, kept in a normal test: if login or
  // the cookie breaks, this goes red instead of the it.fails passing quietly.
  it("issues a decodable token with an expiry in a token cookie", async () => {
    const res = await login({ username: cast.developerA.username, password: PASSWORD });
    expect(res.status).toBe(200);
    const decoded = jwt.decode(tokenFromSetCookie(res));
    expect(decoded).toEqual(expect.objectContaining({ iat: expect.any(Number), exp: expect.any(Number) }));
  });

  // TODO(fix #F5): agreed fix is a shorter session. Today it's 8h
  // (authController.js:71 and :77). Passes once both are 2h or less.
  it.fails("session lifetime is 2h or less (token exp and cookie lifetime)", async () => {
    const res = await login({ username: cast.developerA.username, password: PASSWORD });
    const decoded = jwt.decode(tokenFromSetCookie(res) ?? "") ?? {};
    const cookie = (res.headers["set-cookie"] ?? []).find((c) => c.startsWith("token=")) ?? "";

    expect(decoded.exp - decoded.iat).toBeLessThanOrEqual(2 * 60 * 60);
    expect(cookieLifetime(cookie)).toBeLessThanOrEqual(2 * 60 * 60);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// GET /api/auth/me
// ═════════════════════════════════════════════════════════════════════════════
describe("GET /api/auth/me", () => {
  const me = () => request(app).get("/api/auth/me");

  it("200 with exactly {success, user: {displayName, username, role}} for a developer cookie", async () => {
    const res = await me().set(loginAsDeveloper(cast.developerA));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      user: {
        displayName: cast.developerA.displayName,
        username: cast.developerA.username,
        role: "developer",
      },
    });
  });

  it("also accepts the token as a Bearer header", async () => {
    const res = await me().set(bearer(signToken(cast.developerA)));
    expect(res.status).toBe(200);
  });

  it("returns the role from the database, not from the token (a forged role claim does nothing)", async () => {
    const token = jwt.sign({ id: String(cast.developerA._id), role: "admin" }, process.env.JWT_SECRET);
    const res = await me().set(bearer(token));
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe("developer");
  });

  it("401 with no token", async () => {
    const res = await me();
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ success: false, message: "Not authorised — no token provided." });
  });

  it.each([
    ["a customer's Firebase ID token (RS256)", () => firebaseLikeToken(cast.customer)],
    ["an alg:none token", () => unsignedToken(cast.developerA)],
    ["a token signed with another secret", () => jwt.sign({ id: String(cast.developerA._id) }, "x".repeat(40))],
    ["garbage", () => "not.a.jwt"],
  ])("401 'invalid token' for %s", async (_label, makeToken) => {
    const res = await me().set(bearer(makeToken()));
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ success: false, message: "Not authorised — invalid token." });
  });

  it("401 'token expired' for an expired token", async () => {
    const token = signToken(cast.developerA, { expiresIn: -10 });
    const res = await me().set(bearer(token));
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ success: false, message: "Not authorised — token expired." });
  });

  it("401 when the account was deleted after the token was issued", async () => {
    const token = signToken(cast.developerA);
    await User.deleteOne({ _id: cast.developerA._id });
    const res = await me().set(bearer(token));
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ success: false, message: "Not authorised — user account no longer exists." });
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// POST /api/auth/logout
// ═════════════════════════════════════════════════════════════════════════════
describe("POST /api/auth/logout", () => {
  it("200, exact body, and the token cookie is expired", async () => {
    const res = await request(app).post("/api/auth/logout").set(loginAsDeveloper(cast.developerA));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: "Logged out successfully" });
    const cleared = res.headers["set-cookie"].find((c) => c.startsWith("token="));
    expect(cleared).toMatch(/^token=;/);
    expect(cleared).toMatch(/Expires=Thu, 01 Jan 1970/);
  });

  it("is idempotent: 200 without any session", async () => {
    const res = await request(app).post("/api/auth/logout");
    expect(res.status).toBe(200);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// Developer-only routes: wrong auth of every kind
// ═════════════════════════════════════════════════════════════════════════════
// wrongOwner: what developer B must get when calling the route. media/sign has
// none on purpose: it takes no listing id, so there is no other owner to reach.
const DEVELOPER_ROUTES = [
  {
    method: "post",
    url: () => "/api/properties/add",
    body: () => validListing(),
    wrongOwner: (res) => {
      // B's call creates B's own listing, never one owned by A
      expect(res.status).toBe(201);
      expect(res.body.property.userId).toBe(String(cast.developerB._id));
    },
  },
  { method: "post", url: () => "/api/properties/media/sign", body: () => ({}) },
  {
    method: "get",
    url: () => "/api/properties/my-properties",
    wrongOwner: (res) => {
      expect(res.status).toBe(200);
      expect(res.body.map((p) => p._id)).toEqual([String(cast.propertyB._id)]);
    },
  },
  {
    method: "put",
    url: () => `/api/properties/update/${cast.propertyA._id}`,
    body: () => ({ ...CONSENT, title: "Hijacked" }),
    wrongOwner: (res) => expect(res.status).toBe(404),
  },
  {
    method: "delete",
    url: () => `/api/properties/delete/${cast.propertyA._id}`,
    wrongOwner: (res) => expect(res.status).toBe(404),
  },
];

describe.each(DEVELOPER_ROUTES)("$method developer route: wrong auth", ({ method, url, body, wrongOwner }) => {
  const call = (headers = {}) => {
    const req = request(app)[method](url()).set(headers);
    return body ? req.send(body()) : req;
  };

  // The listing must be untouched after every refused call
  afterEach(async () => {
    const saved = await Property.findById(cast.propertyA._id).lean();
    expect(saved).not.toBeNull();
    expect(saved.title).not.toBe("Hijacked");
  });

  it("401 with no token", async () => {
    const res = await call();
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ success: false, message: "Not authorised — no token provided." });
  });

  it("401 with a customer's Firebase ID token (privilege escalation attempt)", async () => {
    const res = await call(bearer(firebaseLikeToken(cast.customer)));
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ success: false, message: "Not authorised — invalid token." });
  });

  it("401 with an alg:none token naming the developer", async () => {
    const res = await call(bearer(unsignedToken(cast.developerA)));
    expect(res.status).toBe(401);
  });

  it("403 with an admin token", async () => {
    const res = await call(loginAsAdmin(cast.admin));
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ message: "Developer access required" });
  });

  it("403 for a developer deactivated after login (takes effect immediately)", async () => {
    const headers = loginAsDeveloper(cast.developerA);
    await User.updateOne({ _id: cast.developerA._id }, { isActive: false });
    const res = await call(headers);
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ success: false, message: "Account has been deactivated. Contact support." });
  });

  // The afterEach above also proves A's listing still exists, unchanged
  it.runIf(Boolean(wrongOwner))("wrong owner: developer B can't reach developer A's listing", async () => {
    wrongOwner(await call(loginAsDeveloper(cast.developerB)));
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// Developer-only routes: happy path, invalid input, ownership, mass assignment
// ═════════════════════════════════════════════════════════════════════════════
describe("GET /api/properties/my-properties", () => {
  it("200: an array of only the caller's listings, without admin review fields", async () => {
    const res = await request(app).get("/api/properties/my-properties").set(loginAsDeveloper(cast.developerA));
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.map((p) => p._id)).toEqual([String(cast.propertyA._id)]);
    expect(res.body[0]).not.toHaveProperty("reviewHistory");
    expect(res.body[0]).not.toHaveProperty("reviewedBy");
  });

  it("200 with an empty array for a developer with no listings", async () => {
    const fresh = await createUser({ role: "developer" });
    const res = await request(app).get("/api/properties/my-properties").set(loginAsDeveloper(fresh));
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });
});

describe("POST /api/properties/add", () => {
  const add = (dev, body) => request(app).post("/api/properties/add").set(loginAsDeveloper(dev)).send(body);

  it("201 with {success, message, property}, saved as pending and owned by the caller", async () => {
    const res = await add(cast.developerA, validListing());
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      success: true,
      message: "Property submitted for admin approval.",
      property: { userId: String(cast.developerA._id), status: "pending", listedBy: "developer" },
    });
  });

  it("400 with field errors for invalid input", async () => {
    const res = await add(cast.developerA, validListing({ title: "" }));
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.errors).toHaveProperty("title");
  });

  it("400 when the consent ticks are missing", async () => {
    const noConsent = validListing();
    delete noConsent.termsAccepted;
    delete noConsent.detailsConfirmed;
    const res = await add(cast.developerA, noConsent);
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.errors)).toEqual(["termsAccepted", "detailsConfirmed"]);
  });

  it("mass assignment: client-sent _id, owner, role-ish and review fields are all ignored", async () => {
    const forgedId = new mongoose.Types.ObjectId();
    const res = await add(
      cast.developerA,
      validListing({
        _id: String(forgedId),
        userId: String(cast.developerB._id),
        ownerModel: "Customer",
        listedBy: "agent",
        status: "approved",
        featured: true,
        contentVersion: 99,
        firstApprovedAt: new Date().toISOString(),
        reviewedBy: String(cast.admin._id),
        reviewHistory: [{ action: "approved", by: String(cast.admin._id), at: new Date().toISOString() }],
        role: "admin",
        isVerified: true,
      })
    );

    expect(res.status).toBe(201);
    const saved = await Property.findById(res.body.property._id).lean();
    expect(String(saved._id)).not.toBe(String(forgedId));
    expect(String(saved.userId)).toBe(String(cast.developerA._id));
    expect(saved.ownerModel).toBe("User");
    expect(saved.listedBy).toBe("developer");
    expect(saved.status).toBe("pending");
    expect(saved.featured).toBe(false);
    expect(saved.contentVersion ?? 0).toBe(0);
    expect(saved.firstApprovedAt).toBeUndefined();
    expect(saved.reviewedBy).toBeUndefined();
    expect(saved.reviewHistory).toEqual([]);
    expect(saved).not.toHaveProperty("role");
    expect(saved).not.toHaveProperty("isVerified");
  });
});

describe("PUT /api/properties/update/:id", () => {
  const update = (dev, id, body) =>
    request(app).put(`/api/properties/update/${id}`).set(loginAsDeveloper(dev)).send(body);

  it("200: the owner's edit is saved and the listing is returned", async () => {
    const res = await update(cast.developerA, cast.propertyA._id, { ...CONSENT, title: "Edited by owner" });
    expect(res.status).toBe(200);
    expect(res.body._id).toBe(String(cast.propertyA._id));
    expect(res.body.title).toBe("Edited by owner");
    expect(res.body.status).toBe("pending"); // an edit goes back to review
  });

  it("404 IDOR: developer B can't edit developer A's listing, and nothing changes", async () => {
    const res = await update(cast.developerB, cast.propertyA._id, { ...CONSENT, title: "Hijacked" });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      success: false,
      message: "Property not found or you do not have permission to edit it.",
    });
    const saved = await Property.findById(cast.propertyA._id).lean();
    expect(saved.title).toBe(cast.propertyA.title);
    expect(saved.status).toBe("approved");
  });

  it("404 (not 403) for a listing id that doesn't exist: same answer as someone else's, so ids can't be probed", async () => {
    const res = await update(cast.developerA, new mongoose.Types.ObjectId(), { ...CONSENT, title: "x" });
    expect(res.status).toBe(404);
  });

  it("mass assignment: userId in the body can't move the listing to another developer", async () => {
    const res = await update(cast.developerA, cast.propertyA._id, {
      ...CONSENT,
      title: "Edited",
      userId: String(cast.developerB._id),
      ownerModel: "Customer",
      listedBy: "agent",
    });
    expect(res.status).toBe(200);
    const saved = await Property.findById(cast.propertyA._id).lean();
    expect(String(saved.userId)).toBe(String(cast.developerA._id));
    expect(saved.ownerModel ?? "User").toBe("User");
    expect(saved.listedBy ?? "developer").toBe("developer");
  });

  it.each(["not-an-id", "123", "{\"$ne\":null}"])("400 for a malformed id: %s", async (id) => {
    const res = await update(cast.developerA, encodeURIComponent(id), { ...CONSENT, title: "x" });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ success: false, message: "Invalid property ID." });
  });
});

describe("DELETE /api/properties/delete/:id", () => {
  const del = (dev, id) => request(app).delete(`/api/properties/delete/${id}`).set(loginAsDeveloper(dev));

  it("200: the owner deletes their own listing", async () => {
    const res = await del(cast.developerA, cast.propertyA._id);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: "Property deleted successfully." });
    expect(await Property.findById(cast.propertyA._id)).toBeNull();
  });

  it("404 IDOR: developer B can't delete developer A's listing, and it still exists", async () => {
    const res = await del(cast.developerB, cast.propertyA._id);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      success: false,
      message: "Property not found or you do not have permission to delete it.",
    });
    expect(await Property.findById(cast.propertyA._id)).not.toBeNull();
  });

  it("400 for a malformed id", async () => {
    const res = await del(cast.developerA, "not-an-id");
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ success: false, message: "Invalid property ID." });
  });
});
