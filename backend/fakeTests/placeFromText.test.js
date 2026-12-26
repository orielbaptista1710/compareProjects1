// GET /api/locations/from-text — the place named in a typed search. Public, so no 401/403 case.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import app from "./helpers/testApp.js";
import { startTestDb, stopTestDb } from "./helpers/db.js";
import { createProperty } from "./helpers/fixtures.js";
import { invalidatePropertyCaches } from "../utils/propertyCache.js";

beforeAll(async () => {
  await startTestDb();
  invalidatePropertyCaches();
  const add = (city, locality, status = "approved") => createProperty({ city, locality, status });
  await add("Pune", "Baner");
  await add("Navi Mumbai", "Kharghar");
  await add("Mumbai", "Andheri East");
  await add("Delhi", "Dwarka");
  await add("Delhi", "Dwarka");
  await add("Nashik", "Dwarka");
  await add("Bangalore", "Whitefield");
  await add("Bangalore", "Whitefield");
  await add("Bengaluru", "Whitefield");
  await add("South Goa", "Colva");
  await add("Surat", "Hidden Area", "pending");
});
afterAll(stopTestDb);

const read = async (q) => (await request(app).get("/api/locations/from-text").query({ q })).body;

describe("GET /api/locations/from-text", () => {
  it.each([
    ["Pune", "Pune", ""],
    ["2 BHK in Pune", "Pune", "2 BHK"],
    ["2 bhk in pune under 80 lakh", "Pune", "2 bhk under 80 lakh"],
    ["Pune 2 BHK", "Pune", "2 BHK"],
    ["flats near navi mumbai", "Navi Mumbai", "flats"],
    ["Lodha Mumbai", "Mumbai", "Lodha"],
    ["Baner, Pune", "Pune", "Baner"],
    ["villa in goa", "Goa", "villa"],
    ["flat in Bengaluru", "Bangalore", "flat"],
  ])("city: %s", async (q, city, text) => {
    expect(await read(q)).toEqual({ city, area: "", cities: [], text, rest: text });
  });

  it("an area gives its city and stays in the text", async () => {
    expect(await read("2 bhk in baner")).toEqual({ city: "Pune", area: "Baner", cities: [], text: "2 bhk baner", rest: "2 bhk" });
    expect(await read("andheri east")).toMatchObject({ city: "Mumbai", text: "andheri east", rest: "" });
  });

  it("an area in several cities names them all, most listings first", async () => {
    expect(await read("flats in Dwarka")).toEqual({ city: null, area: "Dwarka", cities: ["Delhi", "Nashik"], text: "flats Dwarka", rest: "flats" });
  });

  it("two names of one city count as one city", async () => {
    expect(await read("whitefield")).toMatchObject({ city: "Bangalore", cities: [] });
  });

  it.each(["Goa Residency", "Baner Heights", "Lodha", "2 bhk in Atlantis", "in hidden area", "", "constructor", ".*"])(
    "no place in: %s",
    async (q) => {
      expect(await read(q)).toMatchObject({ city: null, area: "", cities: [] });
    }
  );

  it("a repeated or object q is no text", async () => {
    const res = await request(app).get("/api/locations/from-text?q=pune&q=delhi");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ city: null, text: "" });
  });
});
