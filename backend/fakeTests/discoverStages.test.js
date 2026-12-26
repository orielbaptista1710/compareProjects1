// backend/fakeTests/discoverStages.test.js
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from "vitest";
import request from "supertest";
import app from "./helpers/testApp.js";
import { startTestDb, stopTestDb, clearTestDb } from "./helpers/db.js";
import { createUser, createProperty } from "./helpers/fixtures.js";
import { clearCache } from "../utils/withCache.js";
import Property from "../models/Property.js";

beforeAll(startTestDb);
afterAll(stopTestDb);
afterEach(async () => {
  clearCache();
  await clearTestDb();
  vi.restoreAllMocks();
});

const getStages = () => request(app).get("/api/discover/stages");
// Raw update: imported listings hold spellings the schema's enum refuses.
const listing = async (userId, possessionStatus, overrides = {}) => {
  const doc = await createProperty({ userId, status: "approved", city: "Mumbai" });
  await Property.collection.updateOne({ _id: doc._id }, { $set: { possessionStatus, ...overrides } });
};

describe("GET /api/discover/stages", () => {
  it("counts approved sale listings per city and stage, merging spellings", async () => {
    const { _id } = await createUser();
    await listing(_id, "New Launch");
    await listing(_id, "Under Construction");
    await listing(_id, "Ready to Move");
    await listing(_id, "Ready To Move");
    await listing(_id, "New Launch", { status: "pending" });
    await listing(_id, "New Launch", { listingType: "rent" });
    await listing(_id, null);
    await listing(_id, "Under Construction", { city: "Pune" });

    const res = await getStages();

    expect(res.status).toBe(200);
    expect(res.body.data.map((c) => [c.city, c.total])).toEqual([["Mumbai", 4], ["Pune", 1]]);
    const [launch, building, ready] = res.body.data[0].stages;
    expect(launch).toEqual({ stage: "new", count: 1, values: ["New Launch"] });
    expect(building).toEqual({ stage: "building", count: 1, values: ["Under Construction"] });
    expect(ready.count).toBe(2);
    expect([...ready.values].sort()).toEqual(["Ready To Move", "Ready to Move"]);
  });

  it("returns values that open exactly that many listings on /api/properties", async () => {
    const { _id } = await createUser();
    await listing(_id, "Ready to Move");
    await listing(_id, "Ready To Move");
    await listing(_id, "Ready To Move", { listingType: "rent" });

    const { city, stages } = (await getStages()).body.data[0];
    const ready = stages.find((s) => s.stage === "ready");
    const qs = new URLSearchParams([["city", city], ...ready.values.map((v) => ["possessionStatus", v])]);

    expect((await request(app).get(`/api/properties?${qs}`)).body.totalProperties).toBe(ready.count);
  });

  it("does not leak database errors", async () => {
    vi.spyOn(Property, "aggregate").mockRejectedValue(new Error("secret db detail"));
    const res = await getStages();
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain("secret db detail");
  });
});
