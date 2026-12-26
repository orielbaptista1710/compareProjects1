// backend/fakeTests/customerProfileFields.test.js
//
// Regression tests for two frontend bugs found in a senior audit of
// CustomerProfilePage: ProfileTab's "Member Since" always rendered "—"
// because GET /me never returned createdAt, and the "Verified Account"
// badge was hardcoded/unconditional because there was no emailVerified
// field at all. Both are now wired through signup/login/me.
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from "vitest";
import request from "supertest";

const { verifyIdToken } = vi.hoisted(() => ({ verifyIdToken: vi.fn() }));

vi.mock("../config/firebaseAdmin.js", () => ({
  default: {
    auth: () => ({ verifyIdToken }),
  },
}));

const { default: app } = await import("./helpers/customerRoutesApp.js");
const { startTestDb, stopTestDb, clearTestDb } = await import("./helpers/db.js");
const { createCustomer } = await import("./helpers/fixtures.js");
const { default: Customer } = await import("../models/Customer.js");

beforeAll(async () => {
  await startTestDb();
});

afterAll(async () => {
  await stopTestDb();
});

afterEach(async () => {
  await clearTestDb();
  vi.clearAllMocks();
});

function tokenFor(uid, claims = {}) {
  verifyIdToken.mockImplementation(async (t) => {
    if (t !== `token-for-${uid}`) throw new Error("bad token");
    return { uid, ...claims };
  });
  return `token-for-${uid}`;
}

describe("PUT /api/customers/me", () => {
  const save = (token, body) => request(app).put("/api/customers/me").set("Authorization", `Bearer ${token}`).send(body);

  it("needs a sign-in", async () => {
    expect((await request(app).put("/api/customers/me").send({ customerName: "New Name" })).status).toBe(401);
  });

  it("saves the name and phone, and nothing else that is sent", async () => {
    const customer = await createCustomer({ customerName: "Old Name", customerEmail: "a@example.com" });
    const res = await save(tokenFor(customer.firebaseUid), {
      customerName: " <b>New</b> Name ", customerPhone: "098765 43210",
      customerEmail: "other@example.com", emailVerified: true, isActive: false, firebaseUid: "x", agent: { status: "approved" },
    });
    expect(res.status).toBe(200);
    expect(res.body.customer).toMatchObject({ customerName: "New Name", customerPhone: "+919876543210", customerEmail: "a@example.com" });
    expect(res.body.customer).not.toHaveProperty("firebaseUid");
    const saved = await Customer.findById(customer._id).lean();
    expect(saved).toMatchObject({ firebaseUid: customer.firebaseUid, emailVerified: false, isActive: true, agent: { status: "none" } });
  });

  it("keeps the phone when only a name is sent", async () => {
    const customer = await createCustomer({ customerPhone: "+919876543210" });
    const res = await save(tokenFor(customer.firebaseUid), { customerName: "New Name" });
    expect(res.body.customer.customerPhone).toBe("+919876543210");
  });

  it("names the field that is wrong", async () => {
    const customer = await createCustomer();
    const token = tokenFor(customer.firebaseUid);
    expect((await save(token, { customerName: "A" })).body.errors).toHaveProperty("customerName");
    expect((await save(token, { customerName: "<i></i>" })).body.errors).toHaveProperty("customerName");
    const phone = await save(token, { customerName: "Good Name", customerPhone: "12345" });
    expect([phone.status, Object.keys(phone.body.errors)]).toEqual([400, ["customerPhone"]]);
    expect((await save(token, { customerName: { $ne: 1 } })).status).toBe(400);
  });

  it("doesn't change the number someone signs in with", async () => {
    const customer = await createCustomer({ customerPhone: "+919876543210" });
    const token = tokenFor(customer.firebaseUid, { phone_number: "+919876543210" });
    expect((await save(token, { customerName: "New Name", customerPhone: "9000000000" })).body.errors).toHaveProperty("customerPhone");
    expect((await save(token, { customerName: "New Name", customerPhone: "98765 43210" })).status).toBe(200);
    expect((await Customer.findById(customer._id).lean()).customerPhone).toBe("+919876543210");
  });

  it("refuses a suspended customer", async () => {
    const customer = await createCustomer({ isActive: false });
    expect((await save(tokenFor(customer.firebaseUid), { customerName: "New Name" })).status).toBe(403);
  });
});

describe("GET /api/customers/me", () => {
  it("returns createdAt and emailVerified alongside the existing fields", async () => {
    const customer = await createCustomer({ emailVerified: true });
    const token = tokenFor(customer.firebaseUid);

    const res = await request(app)
      .get("/api/customers/me")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.customer.emailVerified).toBe(true);
    expect(res.body.customer.createdAt).toBeTruthy();
    expect(new Date(res.body.customer.createdAt).toString()).not.toBe("Invalid Date");
  });

  it("defaults emailVerified to false for a customer created without it", async () => {
    const customer = await createCustomer();
    const token = tokenFor(customer.firebaseUid);

    const res = await request(app)
      .get("/api/customers/me") 
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.customer.emailVerified).toBe(false);
  });

  it("syncs emailVerified to true when the Firebase token says so, without requiring a fresh login", async () => {
    // Regression test: clicking the link in the verification email updates
    // Firebase immediately, but Mongo previously only learned about it on the
    // next explicit login. protectCustomer.js now syncs it on any request.
    const customer = await createCustomer({ emailVerified: false });
    const verifiedToken = tokenFor(customer.firebaseUid, { email_verified: true });

    const firstRes = await request(app)
      .get("/api/customers/me")
      .set("Authorization", `Bearer ${verifiedToken}`);

    expect(firstRes.body.customer.emailVerified).toBe(true);

    // Second request uses a token that no longer asserts email_verified, to
    // prove the true value was actually persisted to Mongo (not just held on
    // the in-memory doc from the first request's middleware run).
    const staleClaimToken = tokenFor(customer.firebaseUid);

    const secondRes = await request(app)
      .get("/api/customers/me")
      .set("Authorization", `Bearer ${staleClaimToken}`);

    expect(secondRes.body.customer.emailVerified).toBe(true);
  });

  it("syncs emailVerified for an old record that breaks a newer rule, instead of a 500", async () => {
    const customer = await createCustomer({ emailVerified: false });
    // As if saved before the 2-character name rule existed.
    await Customer.collection.updateOne({ _id: customer._id }, { $set: { customerName: "R" } });
    const token = tokenFor(customer.firebaseUid, { email_verified: true });

    const res = await request(app)
      .get("/api/customers/me")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.customer.emailVerified).toBe(true);
    expect((await Customer.findById(customer._id).lean()).emailVerified).toBe(true);
  });
});

describe("POST /api/customers/firebase-signup", () => {
  it("stores emailVerified from the Firebase token", async () => {
    verifyIdToken.mockResolvedValue({
      uid: "new-uid-1",
      email: "verified@example.com",
      email_verified: true,
    });

    const res = await request(app)
      .post("/api/customers/firebase-signup")
      .send({ token: "whatever", customerName: "Verified User" });

    expect(res.status).toBe(200);
    expect(res.body.customer.emailVerified).toBe(true);
  });

  it("defaults to unverified when the token doesn't report email_verified", async () => {
    verifyIdToken.mockResolvedValue({
      uid: "new-uid-2",
      email: "unverified@example.com",
    });

    const res = await request(app)
      .post("/api/customers/firebase-signup")
      .send({ token: "whatever", customerName: "Unverified User" });

    expect(res.status).toBe(200);
    expect(res.body.customer.emailVerified).toBe(false);
  });
});

describe("POST /api/customers/firebase-login", () => {
  it("refreshes emailVerified on an existing customer instead of only setting it at creation", async () => {
    // Regression test: the original $setOnInsert-only update meant a customer
    // who verified their email *after* signing up would never see that
    // reflected, since login only touches fields on first-ever creation.
    const customer = await createCustomer({ emailVerified: false });
    const token = tokenFor(customer.firebaseUid, { email_verified: true });

    const res = await request(app)
      .post("/api/customers/firebase-login")
      .send({ token });

    expect(res.status).toBe(200);
    expect(res.body.customer.emailVerified).toBe(true);
  });

  it("checks the token isn't revoked, and refuses a deleted account's leftover token (401)", async () => {
    // A deleted Firebase user's token is still signed for up to an hour; with
    // checkRevoked Firebase rejects it, so it can't recreate the Customer.
    verifyIdToken.mockRejectedValue(Object.assign(new Error("gone"), { code: "auth/user-not-found" }));

    const res = await request(app).post("/api/customers/firebase-login").send({ token: "old-token" });

    expect(verifyIdToken).toHaveBeenCalledWith("old-token", true);
    expect(res.status).toBe(401);
  });

  it("refuses a suspended customer with a message the login page can show (403)", async () => {
    const customer = await createCustomer({ isActive: false });
    const token = tokenFor(customer.firebaseUid);

    const res = await request(app)
      .post("/api/customers/firebase-login")
      .send({ token });

    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/suspended/i);
    expect(res.body.customer).toBeUndefined();
  });
});
