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

  it("keeps the exact spot only when the poster opted in with showExactLocation: true", () => {
    const optedIn = { listedBy: "owner", city: "Mumbai", showExactLocation: true, ...SPOT };

    expect(withoutExactSpotForIndividuals(optedIn)).toEqual(optedIn);
    // Anything but true stays hidden: a missing value (older listings, lean
    // reads), false, or a string that slipped past validation.
    for (const showExactLocation of [undefined, false, "true", 1]) {
      const out = withoutExactSpotForIndividuals({ listedBy: "agent", showExactLocation, ...SPOT });
      expect(out, String(showExactLocation)).not.toHaveProperty("address");
    }
  });

  it("redacts a Mongoose document, not just a plain object", () => {
    const doc = new Property({ listedBy: "agent", city: "Mumbai", ...SPOT });

    const out = JSON.parse(JSON.stringify(withoutExactSpotForIndividuals(doc)));

    expect(out.city).toBe("Mumbai");
    expect(out).not.toHaveProperty("address");
    expect(out).not.toHaveProperty("mapLink");
  });
});
