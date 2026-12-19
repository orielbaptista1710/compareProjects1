// backend/fakeTests/exactSpotRedaction.test.js
//
// withoutExactSpotForIndividuals on inputs the endpoints don't send today but
// a future caller might: a hand-typed listedBy and a Mongoose document.
import { describe, it, expect } from "vitest";
import Property from "../models/Property.js";
import { withoutExactSpotForIndividuals } from "../constants/propertyProjections.js";

const SPOT = { address: "Flat 4B, 12 Private Lane", mapLink: "https://maps.google.com/?q=19.1,72.8" };

describe("withoutExactSpotForIndividuals", () => {
  it("treats listedBy case- and space-insensitively", () => {
    const out = withoutExactSpotForIndividuals({ listedBy: " Owner ", city: "Mumbai", ...SPOT });

    expect(out).toEqual({ listedBy: " Owner ", city: "Mumbai" });
  });

  it("redacts a Mongoose document, not just a plain object", () => {
    const doc = new Property({ listedBy: "agent", city: "Mumbai", ...SPOT });

    const out = JSON.parse(JSON.stringify(withoutExactSpotForIndividuals(doc)));

    expect(out.city).toBe("Mumbai");
    expect(out).not.toHaveProperty("address");
    expect(out).not.toHaveProperty("mapLink");
  });
});
