// backend/fakeTests/harness.int.test.js
//
// Proves the integration harness works end to end: in-memory Mongo, the seed,
// and both login helpers. Not a feature test. Real ownership/role tests go in
// their own *.int.test.js files and reuse these helpers.
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from "vitest";
import request from "supertest";

const { verifyIdToken } = vi.hoisted(() => ({ verifyIdToken: vi.fn() }));
vi.mock("../config/firebaseAdmin.js", () => ({
  default: { auth: () => ({ verifyIdToken }) },
}));

const { default: propertyApp } = await import("./helpers/testApp.js");
const { default: customerApp } = await import("./helpers/customerRoutesApp.js");
const { startTestDb, stopTestDb, clearTestDb } = await import("./helpers/db.js");
const { seedBasics } = await import("./helpers/seed.js");
const { createCustomer } = await import("./helpers/fixtures.js");
const { loginAsCustomer, loginAsDeveloper } = await import("./helpers/auth.js");

let cast;

beforeAll(startTestDb);
afterAll(stopTestDb);
beforeEach(async () => {
  cast = await seedBasics();
});
afterEach(clearTestDb);

describe("integration harness", () => {
  it("developer cookie reaches a developer-only route and sees only their own listing", async () => {
    const res = await request(propertyApp)
      .get("/api/properties/my-properties")
      .set(loginAsDeveloper(cast.developerA));

    expect(res.status).toBe(200);
    expect(res.body.map((p) => p._id)).toEqual([String(cast.propertyA._id)]);
  });

  it("customer Firebase header reaches a customer-only route", async () => {
    const res = await request(customerApp)
      .get("/api/customers/me")
      .set(loginAsCustomer(cast.customer, verifyIdToken));

    expect(res.status).toBe(200);
  });

  it("two customers can be logged in at once (needed for cross-user ownership tests)", async () => {
    const other = await createCustomer();
    const asFirst = loginAsCustomer(cast.customer, verifyIdToken);
    const asOther = loginAsCustomer(other, verifyIdToken);

    const first = await request(customerApp).get("/api/customers/me").set(asFirst);
    const second = await request(customerApp).get("/api/customers/me").set(asOther);

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(first.body._id ?? first.body.customer?._id).not.toBe(second.body._id ?? second.body.customer?._id);
  });
});
