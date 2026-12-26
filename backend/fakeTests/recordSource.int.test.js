// backend/fakeTests/recordSource.int.test.js
//
// Property.source and Customer.source say where a record was created: the mobile
// app sends "X-Client: mobile", everything else is the website. Set once, by the
// server, and never from the body.
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from "vitest";
import request from "supertest";

const { verifyIdToken } = vi.hoisted(() => ({
  verifyIdToken: vi.fn(async (token) => ({ uid: token.replace("token-for-", ""), email_verified: true })),
}));
vi.mock("../config/firebaseAdmin.js", () => ({
  default: { auth: () => ({ verifyIdToken }) },
}));

const { default: app } = await import("./helpers/roleSystemApp.js");
const { startTestDb, stopTestDb, clearTestDb } = await import("./helpers/db.js");
const { CONSENT, createAdminUser, createCustomer, signToken } = await import("./helpers/fixtures.js");
const { default: Property } = await import("../models/Property.js");
const { default: Customer } = await import("../models/Customer.js");

beforeAll(startTestDb);
afterAll(stopTestDb);
afterEach(clearTestDb);

const LISTING = {
  ...CONSENT,
  title: "2BHK in Andheri",
  description: "Sunny flat, close to the station.",
  state: "Maharashtra",
  city: "Mumbai",
  locality: "Andheri",
  address: "12 Test Road",
  pincode: "400053",
  price: 9500000,
  propertyType: "Villa",
  furnishing: "Unfurnished",
  possessionStatus: "Ready to Move",
  unitsAvailable: 1,
};

const send = (method, url, customer, body, client) => {
  const req = request(app)[method](url).set("Authorization", `Bearer token-for-${customer.firebaseUid}`);
  if (client) req.set("X-Client", client);
  return req.send(body);
};
const post = (customer, client, body = {}) =>
  send("post", "/api/customers/listings", customer, { ...LISTING, ...body }, client);
const savedSource = async (res) => (await Property.findById(res.body.property._id).lean()).source;

describe("Property.source", () => {
  it("is 'mobile' with the app's header, and the listing still waits for approval", async () => {
    const res = await post(await createCustomer({ emailVerified: true }), "mobile");
    expect(res.status).toBe(201);
    expect(res.body.property.status).toBe("pending");
    expect(await savedSource(res)).toBe("mobile");
  });

  it("is 'web' without the header or with an unknown one, whatever the body says", async () => {
    const customer = await createCustomer({ emailVerified: true });
    expect(await savedSource(await post(customer, undefined, { source: "mobile" }))).toBe("web");
    expect(await savedSource(await post(customer, "toaster"))).toBe("web");
  });

  it("stays 'mobile' when the listing is edited on the website", async () => {
    const customer = await createCustomer({ emailVerified: true });
    const res = await post(customer, "mobile");
    const edit = await send("put", `/api/customers/listings/${res.body.property._id}`, customer, {
      ...LISTING, title: "Edited on the website", source: "web", expectedVersion: 0,
    });
    expect(edit.status).toBe(200);
    expect(await savedSource(res)).toBe("mobile");
  });

  it("is in the admin list", async () => {
    await post(await createCustomer({ emailVerified: true }), "mobile");
    const admin = await createAdminUser();
    const res = await request(app).get("/api/admin/properties").set("Authorization", `Bearer ${signToken(admin)}`);
    expect(res.status).toBe(200);
    expect(res.body.data[0].source).toBe("mobile");
  });
});

describe("Customer.source", () => {
  const signup = (uid, client, body = {}) => {
    const req = request(app).post("/api/customers/firebase-signup");
    if (client) req.set("X-Client", client);
    return req.send({ token: `token-for-${uid}`, customerName: "Asha Rao", ...body });
  };
  const saved = (uid) => Customer.findOne({ firebaseUid: uid }).lean();

  it("records where the account was created and keeps it on a later signup call", async () => {
    expect((await signup("app-user", "mobile")).status).toBe(200);
    expect((await signup("app-user", undefined, { customerName: "Asha R" })).status).toBe(200);
    expect(await saved("app-user")).toMatchObject({ customerName: "Asha R", source: "mobile" });
  });

  it("is 'web' on the website, and an agent application is still saved with it", async () => {
    await signup("web-agent", undefined, {
      source: "mobile",
      agentApplication: { agencyName: "Prime Realty", reraAgentId: "A51800012345" },
    });
    expect(await saved("web-agent")).toMatchObject({
      source: "web",
      agent: { status: "pending", agencyName: "Prime Realty", reraAgentId: "A51800012345" },
    });
  });

  it("doesn't label an account from before the field existed", async () => {
    const old = await createCustomer();
    await signup(old.firebaseUid, "mobile");
    expect((await saved(old.firebaseUid)).source).toBeUndefined();
  });
});
