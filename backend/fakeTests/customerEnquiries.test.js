// backend/fakeTests/customerEnquiries.test.js
//
// GET /api/customers/enquiries: the owner/agent lead inbox. Prisma is replaced
// by a small in-memory fake that really applies `where`, ordering, paging and
// the `select` whitelist, so these tests check what the route asks for, not a
// canned answer. Nothing here touches Postgres.
import { describe, it, expect, beforeAll, afterAll, afterEach, beforeEach, vi } from "vitest";
import request from "supertest";

const { verifyIdToken } = vi.hoisted(() => ({ verifyIdToken: vi.fn() }));
vi.mock("../config/firebaseAdmin.js", () => ({
  default: { auth: () => ({ verifyIdToken }) },
}));

const db = vi.hoisted(() => ({ rows: [] }));

// Keep only the keys `select` asks for (one level of nesting is enough here).
const project = (row, select) =>
  Object.fromEntries(
    Object.entries(select)
      .filter(([, v]) => v)
      .map(([k, v]) => [k, typeof v === "object" ? project(row[k], v.select) : row[k]])
  );
const matches = (row, where) =>
  row.listerId === where.listerId &&
  where.listerType.in.includes(row.listerType) &&
  row.consentVersion === where.consentVersion &&
  (where.propertyId === undefined || row.propertyId === where.propertyId);

const prismaMock = vi.hoisted(() => ({
  enquiry: { findMany: vi.fn(), count: vi.fn() },
}));
vi.mock("../config/prisma.js", () => ({ default: prismaMock }));

const { default: app } = await import("./helpers/customerRoutesApp.js");
const { startTestDb, stopTestDb, clearTestDb } = await import("./helpers/db.js");
const { createCustomer } = await import("./helpers/fixtures.js");

const PROP_A = "64b7f0c2a1b2c3d4e5f60001";
const PROP_B = "64b7f0c2a1b2c3d4e5f60002";

const makeRow = (over) => ({
  id: "e-" + Math.random().toString(36).slice(2),
  message: "Is this still available?",
  loanInterest: false,
  propertyId: PROP_A,
  propertyTitle: "2 BHK in Andheri",
  createdAt: new Date("2026-01-01T10:00:00Z"),
  listerType: "owner",
  listerId: "someone",
  consentVersion: "v2-2026-12",
  // The Lead keeps whoever enquired first (an old name/email); the enquiry's
  // rawPayload holds what this buyer typed now.
  lead: { name: "Old Name", phone: "+919876543210", email: "old@example.com", stage: "contacted", assignedTo: "crm-1" },
  // columns that must never reach the client
  ip: "203.0.113.9",
  userAgent: "Mozilla/5.0",
  rawPayload: { customerName: "Asha Rao", customerEmail: "asha@example.com", secret: "x", budget: "90L" },
  ...over,
});

const tokenFor = (customer) => {
  verifyIdToken.mockImplementation(async (t) => {
    if (t !== `token-for-${customer.firebaseUid}`) throw new Error("bad token");
    return { uid: customer.firebaseUid };
  });
  return `token-for-${customer.firebaseUid}`;
};

beforeAll(async () => {
  await startTestDb();
});
afterAll(async () => {
  await stopTestDb();
});
beforeEach(() => {
  db.rows = [];
  prismaMock.enquiry.findMany.mockReset().mockImplementation(async ({ where, skip, take, select }) =>
    db.rows
      .filter((r) => matches(r, where))
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(skip, skip + take)
      .map((r) => project(r, select))
  );
  prismaMock.enquiry.count.mockReset().mockImplementation(async ({ where }) =>
    db.rows.filter((r) => matches(r, where)).length
  );
});
afterEach(async () => {
  await clearTestDb();
  vi.clearAllMocks();
});

describe("GET /api/customers/enquiries", () => {
  it("returns 401 without a login and never queries Postgres", async () => {
    const res = await request(app).get("/api/customers/enquiries");
    expect(res.status).toBe(401);
    expect(prismaMock.enquiry.findMany).not.toHaveBeenCalled();
  });

  it("returns only the logged-in customer's own enquiries", async () => {
    const me = await createCustomer();
    const other = await createCustomer();
    db.rows = [
      makeRow({ id: "mine", listerId: String(me._id) }),
      makeRow({ id: "theirs", listerId: String(other._id) }),
    ];

    const res = await request(app)
      .get("/api/customers/enquiries")
      .set("Authorization", `Bearer ${tokenFor(me)}`);

    expect(res.status).toBe(200);
    expect(res.body.enquiries.map((e) => e.id)).toEqual(["mine"]);
    expect(res.body.total).toBe(1);
  });

  it("never returns developer leads, even ones carrying the customer's id", async () => {
    const me = await createCustomer();
    db.rows = [
      makeRow({ id: "dev", listerType: "developer", listerId: String(me._id) }),
      makeRow({ id: "agent", listerType: "agent", listerId: String(me._id) }),
    ];

    const res = await request(app)
      .get("/api/customers/enquiries")
      .set("Authorization", `Bearer ${tokenFor(me)}`);

    expect(res.body.enquiries.map((e) => e.id)).toEqual(["agent"]);
  });

  it("returns only the whitelisted fields, with no sensitive or CRM data", async () => {
    const me = await createCustomer();
    db.rows = [makeRow({ listerId: String(me._id) })];

    const res = await request(app)
      .get("/api/customers/enquiries")
      .set("Authorization", `Bearer ${tokenFor(me)}`);

    expect(Object.keys(res.body.enquiries[0]).sort()).toEqual(
      ["buyerEmail", "buyerName", "buyerPhone", "createdAt", "id", "loanInterest", "message", "propertyId", "propertyTitle"]
    );
    const text = JSON.stringify(res.body);
    for (const leak of ["203.0.113.9", "Mozilla", "rawPayload", "secret", "90L", "stage", "assignedTo", "crm-1"]) {
      expect(text).not.toContain(leak);
    }
    // and the query itself never asks for them
    const { select } = prismaMock.enquiry.findMany.mock.calls[0][0];
    expect(select).not.toHaveProperty("ip");
    expect(select).not.toHaveProperty("userAgent");
    expect(select.lead.select).not.toHaveProperty("stage");
    expect(select.lead.select).not.toHaveProperty("assignedTo");
    expect(select.lead.select).not.toHaveProperty("name");
    expect(select.lead.select).not.toHaveProperty("email");
  });

  it("shows the name and email typed on this enquiry, not the Lead's first-ever values", async () => {
    const me = await createCustomer();
    db.rows = [makeRow({ listerId: String(me._id) })];

    const res = await request(app)
      .get("/api/customers/enquiries")
      .set("Authorization", `Bearer ${tokenFor(me)}`);

    expect(res.body.enquiries[0]).toMatchObject({
      buyerName: "Asha Rao",
      buyerEmail: "asha@example.com",
      buyerPhone: "+919876543210",
    });
    expect(JSON.stringify(res.body)).not.toContain("old@example.com");
  });

  it("hides enquiries made under the old consent wording", async () => {
    const me = await createCustomer();
    db.rows = [
      makeRow({ id: "v1", listerId: String(me._id), consentVersion: "v1-2026-11" }),
      makeRow({ id: "v2", listerId: String(me._id) }),
    ];

    const res = await request(app)
      .get("/api/customers/enquiries")
      .set("Authorization", `Bearer ${tokenFor(me)}`);

    expect(res.body.enquiries.map((e) => e.id)).toEqual(["v2"]);
    expect(prismaMock.enquiry.findMany.mock.calls[0][0].where).toEqual({
      listerId: String(me._id),
      listerType: { in: ["owner", "agent"] },
      consentVersion: "v2-2026-12",
    });
  });

  it("tells caches not to store the response", async () => {
    const me = await createCustomer();
    const res = await request(app)
      .get("/api/customers/enquiries")
      .set("Authorization", `Bearer ${tokenFor(me)}`);
    expect(res.headers["cache-control"]).toBe("no-store");
  });

  it("refuses a suspended account", async () => {
    const me = await createCustomer({ isActive: false });
    const res = await request(app)
      .get("/api/customers/enquiries")
      .set("Authorization", `Bearer ${tokenFor(me)}`);
    expect(res.status).toBe(403);
    expect(prismaMock.enquiry.findMany).not.toHaveBeenCalled();
  });

  it("returns a generic 500 when Postgres fails, without leaking the error", async () => {
    const me = await createCustomer();
    prismaMock.enquiry.findMany.mockRejectedValueOnce(new Error("connect ECONNREFUSED db.internal:5432"));
    const res = await request(app)
      .get("/api/customers/enquiries")
      .set("Authorization", `Bearer ${tokenFor(me)}`);
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain("ECONNREFUSED");
  });

  it("orders newest first and paginates with a clamped limit", async () => {
    const me = await createCustomer();
    db.rows = [1, 2, 3].map((d) =>
      makeRow({ id: `e${d}`, listerId: String(me._id), createdAt: new Date(`2026-01-0${d}T00:00:00Z`) })
    );
    const auth = `Bearer ${tokenFor(me)}`;

    const first = await request(app).get("/api/customers/enquiries?limit=2&page=1").set("Authorization", auth);
    expect(first.body.enquiries.map((e) => e.id)).toEqual(["e3", "e2"]);
    expect(first.body).toMatchObject({ page: 1, limit: 2, total: 3 });

    const second = await request(app).get("/api/customers/enquiries?limit=2&page=2").set("Authorization", auth);
    expect(second.body.enquiries.map((e) => e.id)).toEqual(["e1"]);

    const huge = await request(app).get("/api/customers/enquiries?limit=100000&page=-4").set("Authorization", auth);
    expect(huge.body).toMatchObject({ limit: 50, page: 1 });
    expect(prismaMock.enquiry.findMany.mock.calls.at(-1)[0].take).toBe(50);
  });

  it("filters by propertyId and rejects a malformed one", async () => {
    const me = await createCustomer();
    db.rows = [
      makeRow({ id: "a", listerId: String(me._id), propertyId: PROP_A }),
      makeRow({ id: "b", listerId: String(me._id), propertyId: PROP_B }),
    ];
    const auth = `Bearer ${tokenFor(me)}`;

    const ok = await request(app).get(`/api/customers/enquiries?propertyId=${PROP_B}`).set("Authorization", auth);
    expect(ok.body.enquiries.map((e) => e.id)).toEqual(["b"]);

    const bad = await request(app).get("/api/customers/enquiries?propertyId=nope").set("Authorization", auth);
    expect(bad.status).toBe(400);

    // a repeated param parses to an array, which must not reach the query
    const repeated = await request(app)
      .get(`/api/customers/enquiries?propertyId=${PROP_A}&propertyId=${PROP_B}`)
      .set("Authorization", auth);
    expect(repeated.status).toBe(400);
  });
});
