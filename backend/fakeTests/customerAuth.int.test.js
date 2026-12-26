// backend/fakeTests/customerAuth.int.test.js
//
// Customer auth flow, end to end through the real routes and an in-memory Mongo:
//   POST /api/customers/firebase-signup, POST /api/customers/firebase-login,
//   GET /api/customers/me (protectCustomer), and a sweep of every developer/admin
//   route with a customer's token (privilege escalation).
//
// Firebase is the only fake. The mock behaves like firebase-admin's verifyIdToken:
// unknown or non-string tokens throw an `auth/...` error, and checkRevoked is honoured.
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from "vitest";
import request from "supertest";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";

const { verifyIdToken, firebaseTokens, revokedTokens } = vi.hoisted(() => {
  const firebaseTokens = new Map(); // token -> decoded claims
  const revokedTokens = new Set();
  const authError = (code) => Object.assign(new Error(code), { code });
  const verifyIdToken = vi.fn(async (token, checkRevoked = false) => {
    if (typeof token !== "string" || !token) throw authError("auth/argument-error");
    const claims = firebaseTokens.get(token);
    if (!claims) throw authError("auth/argument-error");
    if (checkRevoked && revokedTokens.has(token)) throw authError("auth/id-token-revoked");
    return claims;
  });
  return { verifyIdToken, firebaseTokens, revokedTokens };
});

vi.mock("../config/firebaseAdmin.js", () => ({
  default: { auth: () => ({ verifyIdToken }) },
}));

const { default: customerApp } = await import("./helpers/customerRoutesApp.js");
const { default: devApp } = await import("./helpers/testApp.js");
const { startTestDb, stopTestDb, clearTestDb } = await import("./helpers/db.js");
const { createCustomer, createUser, createAdminUser, createProperty } = await import("./helpers/fixtures.js");
const { loginAsDeveloper } = await import("./helpers/auth.js");
const { default: Customer } = await import("../models/Customer.js");

// The customer object GET /me returns (API_CONTRACT.md). Signup and login must
// return exactly this shape too (decision 4).
const ME_KEYS = ["_id", "agent", "createdAt", "customerEmail", "customerName", "customerPhone", "emailVerified", "isActive"];
const ME_AGENT_KEYS = ["agencyName", "rejectionReason", "reraAgentId", "status"];

// JSON drops undefined fields (no phone -> no customerPhone key), so check
// "only these keys, and the always-present ones are there".
function expectMeShape(customer) {
  expect(ME_KEYS).toEqual(expect.arrayContaining(Object.keys(customer)));
  expect(ME_AGENT_KEYS).toEqual(expect.arrayContaining(Object.keys(customer.agent ?? {})));
  expect(customer).toEqual(expect.objectContaining({
    _id: expect.any(String), customerName: expect.any(String),
    emailVerified: expect.any(Boolean), isActive: expect.any(Boolean),
    agent: expect.objectContaining({ status: expect.any(String) }),
  }));
}

let seq = 0;
function firebaseUser(claims = {}) {
  const uid = claims.uid ?? `uid-${Date.now()}-${++seq}`;
  const token = `fb-token-${uid}`;
  firebaseTokens.set(token, { uid, email: `${uid}@example.com`, email_verified: false, ...claims });
  return { uid, token, bearer: { Authorization: `Bearer ${token}` } };
}

const signup = (body) => request(customerApp).post("/api/customers/firebase-signup").send(body);
const login = (body) => request(customerApp).post("/api/customers/firebase-login").send(body);

beforeAll(async () => {
  await startTestDb();
  await Customer.init(); // build the unique indexes before any duplicate-key test
});
afterAll(stopTestDb);
afterEach(async () => {
  await clearTestDb();
  firebaseTokens.clear();
  revokedTokens.clear();
  vi.clearAllMocks();
});

// ─── POST /firebase-signup ────────────────────────────────────────────────
describe("POST /api/customers/firebase-signup", () => {
  it("creates the customer from the verified token (200)", async () => {
    const u = firebaseUser({ email_verified: true });
    const res = await signup({ token: u.token, customerName: "Asha Rao", customerPhone: "+919800000001" });

    expect(res.status).toBe(200);
    expect(res.body.customer).toMatchObject({
      customerName: "Asha Rao",
      customerEmail: `${u.uid}@example.com`,
      customerPhone: "+919800000001",
      emailVerified: true,
      agent: { status: "none" },
    });
    expect(verifyIdToken).toHaveBeenCalledWith(u.token, true); // checkRevoked on signup
    const saved = await Customer.findOne({ firebaseUid: u.uid }).lean();
    expect(saved.customerName).toBe("Asha Rao");
  });

  it("with agentApplication creates a pending agent (200)", async () => {
    const u = firebaseUser();
    const res = await signup({
      token: u.token, customerName: "Ravi", customerPhone: "+919800000002",
      agentApplication: { agencyName: "Prime Realty", reraAgentId: "A51800012345" },
    });
    expect(res.status).toBe(200);
    expect(res.body.customer.agent).toMatchObject({ status: "pending", agencyName: "Prime Realty" });
  });

  it.each([
    ["no token", { customerName: "Asha" }],
    ["empty token", { token: "", customerName: "Asha" }],
    ["token is an object (operator injection)", { token: { $ne: null }, customerName: "Asha" }],
    ["no name", { token: "x" }],
    ["blank name", { token: "x", customerName: "   " }],
    ["name over 100 chars", { token: "x", customerName: "a".repeat(101) }],
    ["phone over 20 chars", { token: "x", customerName: "Asha", customerPhone: "9".repeat(21) }],
    ["name is a number", { token: "x", customerName: 12345 }],
  ])("rejects %s with 400 before calling Firebase", async (_label, body) => {
    const res = await signup(body);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: "Token and name are required" });
    expect(verifyIdToken).not.toHaveBeenCalled();
    expect(await Customer.countDocuments()).toBe(0);
  });

  it("rejects an invalid phone number with the model's message (400), creating nothing", async () => {
    const u = firebaseUser();
    const res = await signup({ token: u.token, customerName: "Asha", customerPhone: "not-a-phone" });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: "Invalid phone number" });
    expect(await Customer.countDocuments()).toBe(0);
  });

  it("rejects a name made only of markup (400), creating nothing", async () => {
    const u = firebaseUser();
    const res = await signup({ token: u.token, customerName: "<script>alert(1)</script>" });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: "Name is required" });
    expect(await Customer.countDocuments()).toBe(0);
  });

  it("rejects a bad agentApplication (400) without creating the account", async () => {
    const u = firebaseUser();
    const res = await signup({ token: u.token, customerName: "Asha", agentApplication: { agencyName: "" } });
    expect(res.status).toBe(400);
    expect(await Customer.countDocuments()).toBe(0);
  });

  it("rejects an unknown Firebase token (401) with a fixed message", async () => {
    const res = await signup({ token: "forged.jwt.value", customerName: "Asha" });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ message: "Invalid or expired Firebase token" });
  });

  it("rejects a revoked Firebase token (401)", async () => {
    const u = firebaseUser();
    revokedTokens.add(u.token);
    const res = await signup({ token: u.token, customerName: "Asha" });
    expect(res.status).toBe(401);
    expect(await Customer.countDocuments()).toBe(0);
  });

  it("refuses a suspended account (403) and leaves its profile untouched", async () => {
    const existing = await createCustomer({ isActive: false, customerName: "Old Name" });
    firebaseUser({ uid: existing.firebaseUid });
    const res = await signup({ token: `fb-token-${existing.firebaseUid}`, customerName: "New Name" });
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/suspended/i);
    expect((await Customer.findById(existing._id).lean()).customerName).toBe("Old Name");
  });

  describe("mass assignment: server-managed fields in the body are ignored", () => {
    it("ignores role, isActive, emailVerified, firebaseUid, _id, agent, heartProperties", async () => {
      const victim = await createCustomer({ customerName: "Victim" });
      const u = firebaseUser({ email_verified: false });
      const forgedId = "64b7f0f0f0f0f0f0f0f0f0f0";
      const res = await signup({
        token: u.token,
        customerName: "Attacker",
        role: "admin",
        isActive: false,
        emailVerified: true,
        firebaseUid: victim.firebaseUid,
        _id: forgedId,
        agent: { status: "approved" },
        "agent.status": "approved",
        heartProperties: [forgedId],
      });

      expect(res.status).toBe(200);
      const saved = await Customer.findOne({ firebaseUid: u.uid }).lean();
      expect(String(saved._id)).not.toBe(forgedId);
      expect(saved.emailVerified).toBe(false); // from the token, not the body
      expect(saved.isActive).toBe(true);
      expect(saved.agent.status).toBe("none");
      expect(saved.heartProperties).toEqual([]);
      expect(saved).not.toHaveProperty("role");
      // the victim's record was not touched
      expect((await Customer.findById(victim._id).lean()).customerName).toBe("Victim");
    });

    it("an agentApplication can't set its own status: always 'pending'", async () => {
      const u = firebaseUser();
      const res = await signup({
        token: u.token, customerName: "Ravi",
        agentApplication: { agencyName: "Prime Realty", reraAgentId: "A51800012345", status: "approved" },
      });
      expect(res.status).toBe(200);
      expect((await Customer.findOne({ firebaseUid: u.uid }).lean()).agent.status).toBe("pending");
    });

    it("an existing customer can't become an agent by re-running signup (409)", async () => {
      const existing = await createCustomer();
      firebaseUser({ uid: existing.firebaseUid });
      const res = await signup({
        token: `fb-token-${existing.firebaseUid}`, customerName: "Me",
        agentApplication: { agencyName: "Prime Realty", reraAgentId: "A51800012345" },
      });
      expect(res.status).toBe(409);
      expect((await Customer.findById(existing._id).lean()).agent.status).toBe("none");
    });
  });

  // Phone is unverified, so it must not be unique yet (decision 1): a unique
  // phone would block the real owner and confirm the number exists.
  it("a second customer can sign up with a phone another account already used", async () => {
    await createCustomer({ customerPhone: "+919800000099" });
    const u = firebaseUser();
    const res = await signup({ token: u.token, customerName: "Real Owner", customerPhone: "+919800000099" });
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toMatch(/already registered/i);
  });

  it("returns the same customer shape as GET /me, empty agent fields as null", async () => {
    const u = firebaseUser();
    const res = await signup({ token: u.token, customerName: "Asha" });
    expect(res.status).toBe(200);
    expectMeShape(res.body.customer);
    expect(res.body.customer.agent).toEqual({
      status: "none", agencyName: null, reraAgentId: null, rejectionReason: null,
    });
  });

  it("a duplicate-key clash says 'That account already exists.' and never names the field", async () => {
    await createCustomer({ customerEmail: "taken@example.com" });
    const u = firebaseUser({ email: "taken@example.com" });
    const res = await signup({ token: u.token, customerName: "Asha" });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: "That account already exists." });
  });

  it("indexes: firebaseUid unique (declared once), no index on customerPhone", async () => {
    expect(Customer.schema.path("firebaseUid").options.index).toBeUndefined();
    const indexes = await Customer.listIndexes();
    expect(indexes.find((i) => i.key.firebaseUid)?.unique).toBe(true);
    expect(indexes.some((i) => i.key.customerPhone)).toBe(false);
  });
});

// ─── POST /firebase-login ─────────────────────────────────────────────────
describe("POST /api/customers/firebase-login", () => {
  it("logs in an existing customer and refreshes emailVerified from the token (200)", async () => {
    const existing = await createCustomer({ emailVerified: false });
    firebaseUser({ uid: existing.firebaseUid, email_verified: true });
    const res = await login({ token: `fb-token-${existing.firebaseUid}` });

    expect(res.status).toBe(200);
    expect(String(res.body.customer._id)).toBe(String(existing._id));
    expect(res.body.customer.emailVerified).toBe(true);
    expect(verifyIdToken).toHaveBeenCalledWith(`fb-token-${existing.firebaseUid}`, true);
  });

  it("rejects a missing token (400)", async () => {
    const res = await login({});
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: "Token is required" });
  });

  it.each([
    ["an unknown token", "forged.jwt.value"],
  ])("rejects %s (401), not 500", async (_label, token) => {
    const res = await login({ token });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ message: "Invalid or expired Firebase token" });
  });

  it("rejects an operator object (400), not 500", async () => {
    const res = await login({ token: { $ne: null } });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: "Token is required" });
  });

  it("rejects a revoked token (401)", async () => {
    const existing = await createCustomer();
    const { token } = firebaseUser({ uid: existing.firebaseUid });
    revokedTokens.add(token);
    expect((await login({ token })).status).toBe(401);
  });

  it("refuses a suspended customer (403) with a message the page can show", async () => {
    const existing = await createCustomer({ isActive: false });
    firebaseUser({ uid: existing.firebaseUid });
    const res = await login({ token: `fb-token-${existing.firebaseUid}` });
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ message: "Your account has been suspended. Contact support." });
  });

  // Login never creates a profile (decision 5): a dropped agent signup must
  // still be able to finish as an agent. 404 { code: 'PROFILE_NOT_FOUND', message }.
  it("does not create a profile for a Firebase account that never finished signup", async () => {
    const u = firebaseUser();
    const res = await login({ token: u.token });
    expect(res.status).toBe(404);
    expect(res.body.code).toBe("PROFILE_NOT_FOUND");
    expect(typeof res.body.message).toBe("string");
    expect(await Customer.countDocuments()).toBe(0);
  });

  it("an agent whose signup was cut off can still finish /agent-signup after login says 404", async () => {
    const u = firebaseUser();
    expect((await login({ token: u.token })).status).toBe(404);
    const res = await signup({
      token: u.token, customerName: "Ravi Agent",
      agentApplication: { agencyName: "Prime Realty", reraAgentId: "A51800012345" },
    });
    expect(res.status).toBe(200);
    expect(res.body.customer.agent.status).toBe("pending");
  });

  // A one-letter email ('a@x.com') used to give a fallback name shorter than
  // the model's minlength, so login 500'd. Login no longer creates a record.
  it("a short-email Firebase account without a profile gets a 4xx, never a 500", async () => {
    const u = firebaseUser({ email: "a@x.com" });
    const res = await login({ token: u.token });
    expect(res.status).toBeLessThan(500);
  });

  it("returns the same customer shape as GET /me", async () => {
    const existing = await createCustomer();
    firebaseUser({ uid: existing.firebaseUid });
    const res = await login({ token: `fb-token-${existing.firebaseUid}` });
    expect(res.status).toBe(200);
    expectMeShape(res.body.customer);
  });
});

// ─── GET /me (protectCustomer) ────────────────────────────────────────────
describe("GET /api/customers/me", () => {
  const me = (headers = {}) => request(customerApp).get("/api/customers/me").set(headers);

  it("returns the caller's profile in the contract shape (200)", async () => {
    const c = await createCustomer({ customerEmail: "asha@example.com", emailVerified: true });
    const res = await me(firebaseUser({ uid: c.firebaseUid, email_verified: true }).bearer);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expectMeShape(res.body.customer);
    expect(res.body.customer).toMatchObject({ _id: String(c._id), customerEmail: "asha@example.com", isActive: true });
  });

  it("each token only ever sees its own customer (no cross-account read)", async () => {
    const a = await createCustomer({ customerName: "Alice" });
    const b = await createCustomer({ customerName: "Bob" });
    const ta = firebaseUser({ uid: a.firebaseUid }).bearer;
    const tb = firebaseUser({ uid: b.firebaseUid }).bearer;
    expect((await me(ta)).body.customer.customerName).toBe("Alice");
    expect((await me(tb)).body.customer.customerName).toBe("Bob");
  });

  it("no Authorization header -> 401 { message: 'No token' }", async () => {
    const res = await me();
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ message: "No token" });
  });

  it.each([
    ["a non-Bearer scheme", (t) => `Token ${t}`],
    ["a bare token", (t) => t],
    ["lowercase bearer", (t) => `bearer ${t}`],
  ])("only 'Bearer <token>' is accepted: %s -> 401 'No token'", async (_label, header) => {
    const c = await createCustomer();
    const { token } = firebaseUser({ uid: c.firebaseUid });
    const res = await me({ Authorization: header(token) });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ message: "No token" });
  });

  it("an invalid token -> 401 { message: 'Invalid token' }, no stack or Firebase detail", async () => {
    const res = await me({ Authorization: "Bearer forged.jwt.value" });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ message: "Invalid token" });
  });

  it("a valid Firebase login with no customer record -> 401 'Customer not found'", async () => {
    const res = await me(firebaseUser().bearer);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ message: "Customer not found" });
  });

  it("a suspended customer -> 403", async () => {
    const c = await createCustomer({ isActive: false });
    const res = await me(firebaseUser({ uid: c.firebaseUid }).bearer);
    expect(res.status).toBe(403);
  });

  describe("wrong role: developer/admin credentials can't act as a customer", () => {
    it("a developer's JWT cookie alone -> 401", async () => {
      const dev = await createUser();
      expect((await me(loginAsDeveloper(dev))).status).toBe(401);
    });

    // Note: with the real firebase-admin an HS256 token fails signature/issuer
    // checks; here the mock rejects any token Firebase didn't issue.
    // The body is pinned to "Invalid token" (rejected at verification), not just
    // 401: if protectCustomer ever fell back to accepting developer JWTs, the
    // admin has no Customer record and would still get 401 "Customer not found".
    it("a developer's JWT as a Bearer token -> 401 'Invalid token'", async () => {
      const admin = await createAdminUser();
      const devJwt = loginAsDeveloper(admin).Cookie.replace("token=", "");
      const res = await me({ Authorization: `Bearer ${devJwt}` });
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ message: "Invalid token" });
    });
  });

  it("a database failure is a generic 500, not a token error and no internals", async () => {
    const c = await createCustomer();
    const spy = vi.spyOn(Customer, "findOne").mockImplementationOnce(() => { throw new Error("E11000 secret detail"); });
    const res = await me(firebaseUser({ uid: c.firebaseUid }).bearer);
    spy.mockRestore();
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ message: "Server error" });
  });
});

// ─── Privilege escalation: customer token vs developer/admin routes ──────
describe("a customer's Firebase token is refused by every developer/admin route", () => {
  // What a customer's browser actually holds: an RS256 JWT with Firebase claims.
  const { privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const firebaseStyleJwt = (sub) =>
    jwt.sign(
      { iss: "https://securetoken.google.com/test-project", aud: "test-project", sub, user_id: sub, email_verified: true },
      privateKey,
      { algorithm: "RS256", expiresIn: "1h", keyid: "test-kid" }
    );

  const ROUTES = [
    ["get", "/api/auth/me"],
    ["post", "/api/properties/add"],
    ["post", "/api/properties/media/sign"],
    ["get", "/api/properties/my-properties"],
    ["put", "/api/properties/update/:id"],
    ["delete", "/api/properties/delete/:id"],
    ["get", "/api/admin/properties"],
    ["get", "/api/admin/properties/counts"],
    ["get", "/api/admin/cities"],
    ["get", "/api/admin/localities"],
    ["get", "/api/admin/property/:id"],
    ["put", "/api/admin/approve/:id"],
    ["put", "/api/admin/reject/:id"],
    ["put", "/api/admin/bulk-approve"],
    ["put", "/api/admin/bulk-reject"],
    ["get", "/api/admin/agents"],
    ["put", "/api/admin/agents/:id/approve"],
  ];

  it.each(ROUTES)("%s %s -> 401 with a customer token (Bearer and cookie)", async (method, path) => {
    const customer = await createCustomer();
    const property = await createProperty();
    const url = path.replace(":id", String(path.includes("agents") ? customer._id : property._id));
    const token = firebaseStyleJwt(customer.firebaseUid);

    const viaBearer = await request(devApp)[method](url).set("Authorization", `Bearer ${token}`).send({});
    const viaCookie = await request(devApp)[method](url).set("Cookie", `token=${token}`).send({});

    expect(viaBearer.status).toBe(401);
    expect(viaCookie.status).toBe(401);
    expect(JSON.stringify(viaBearer.body)).not.toMatch(/at \w+ \(|node_modules|JsonWebTokenError/);
  });

  it("an unsigned (alg: none) token naming a real admin is refused (401)", async () => {
    const admin = await createAdminUser();
    const unsigned = jwt.sign({ id: String(admin._id) }, null, { algorithm: "none" });
    const res = await request(devApp).get("/api/admin/agents").set("Cookie", `token=${unsigned}`);
    expect(res.status).toBe(401);
  });
});
