import { describe, it, expect } from "vitest";
import { parseFiltersFromURL, formatFilterValue, searchAfterClear } from "../filters.schema";
import { SORT_OPTIONS } from "../sortOptions";

describe("parseFiltersFromURL — area", () => {
  it("keeps a missing areaMax as null (no upper limit), not 10000", () => {
    const { area } = parseFiltersFromURL("?areaMin=5000&areaUnit=sqft");
    expect(area).toEqual({ min: 5000, max: null, unit: "sqft" });
  });

  it("keeps an explicit areaMax", () => {
    const { area } = parseFiltersFromURL("?areaMin=500&areaMax=1000&areaUnit=sqft");
    expect(area).toEqual({ min: 500, max: 1000, unit: "sqft" });
  });

  it("returns null area when neither bound is in the URL", () => {
    expect(parseFiltersFromURL("?areaUnit=sqm").area).toBeNull();
  });
});

describe("parseFiltersFromURL — page scope (Projects / Buy links)", () => {
  it("reads listedBy and intent", () => {
    expect(parseFiltersFromURL("?listedBy=developer")).toMatchObject({ listedBy: "developer", intent: "" });
    expect(parseFiltersFromURL("?intent=buy")).toMatchObject({ listedBy: "", intent: "buy" });
    expect(parseFiltersFromURL("?intent=rent")).toMatchObject({ listedBy: "", intent: "rent" });
  });

  it("drops unknown values from a shared link", () => {
    expect(parseFiltersFromURL("?listedBy=hacker&intent=lease")).toMatchObject({ listedBy: "", intent: "" });
  });

  it("is empty when absent", () => {
    expect(parseFiltersFromURL("")).toMatchObject({ listedBy: "", intent: "" });
  });
});

describe("parseFiltersFromURL — extra filters", () => {
  it("reads them from the link and shows readable chips", () => {
    const f = parseFiltersFromURL("?bathrooms=2&bathrooms=4%2B&age=0-1&developer=Lodha%20Group&saleType=resale&postedWithin=7&reraApproved=true");
    expect(f).toMatchObject({
      bathrooms: ["2", "4+"], age: ["0-1"], developer: ["Lodha Group"], saleType: "resale", postedWithin: "7",
      reraApproved: "true", hasPhotos: "", featured: "",
    });
    expect(formatFilterValue("age", "0-1")).toBe("Under 1 year");
    expect(formatFilterValue("postedWithin", "7")).toBe("Last week");
    expect(formatFilterValue("reraApproved", "true")).toBe("RERA registered");
    expect(parseFiltersFromURL("?verified=true").verified).toBe("true");
    expect(parseFiltersFromURL("?verified=yes").verified).toBe("");
    expect(formatFilterValue("verified", "true")).toBe("Verified properties");
  });

  it("drops unknown values", () => {
    expect(parseFiltersFromURL("?age=constructor&saleType=x&postedWithin=5&featured=yes")).toMatchObject({
      age: [], saleType: "", postedWithin: "", featured: "",
    });
  });
});

describe("searchAfterClear — Clear all with a Projects / Buy scope", () => {
  const clear = (search) => searchAfterClear(parseFiltersFromURL(search), search);

  it("drops every filter but keeps the scope", () => {
    expect(clear("?listedBy=developer&city=Pune&bhk=2")).toBe("?listedBy=developer");
    expect(clear("?intent=buy&listedBy=agent&bhk=2")).toBe("?listedBy=agent&intent=buy");
    expect(clear("?intent=rent&city=Pune")).toBe("?intent=rent");
  });

  it("shows everything once only the scope is left", () => {
    expect(clear("?listedBy=developer")).toBe("");
    expect(clear("?intent=buy")).toBe("");
  });

  it("clears to the plain page when there is no scope", () => {
    expect(clear("?city=Pune&bhk=2")).toBe("");
    expect(clear("")).toBe("");
  });

  it("does not carry an invalid scope forward", () => {
    expect(clear("?listedBy=hacker&city=Pune")).toBe("");
    expect(clear("?listedBy=hacker")).toBe("");
  });
});

describe("formatFilterValue — scope chips", () => {
  it("shows readable labels", () => {
    expect(formatFilterValue("listedBy", "developer")).toBe("Developer");
    expect(formatFilterValue("listedBy", "owner")).toBe("Owner");
    expect(formatFilterValue("intent", "buy")).toBe("Buy");
    expect(formatFilterValue("intent", "rent")).toBe("Rent");
  });
});

describe("formatFilterValue — area chip", () => {
  it("shows 'N+' when there is no upper limit", () => {
    expect(formatFilterValue("area", { min: 5000, max: null, unit: "sqft" })).toBe("5k+ sqft");
  });

  it("still shows 'N+' for an old link carrying the 10000 sqft ceiling", () => {
    expect(formatFilterValue("area", { min: 5000, max: 10000, unit: "sqft" })).toBe("5k+ sqft");
  });

  it("shows a range when both bounds are real", () => {
    expect(formatFilterValue("area", { min: 500, max: 1000, unit: "sqft" })).toBe("500–1k sqft");
  });
});

describe("formatFilterValue — list filters", () => {
  // Property types in the data are already readable, so chips show them as stored.
  it("shows a property type as stored", () => {
    expect(formatFilterValue("propertyType", "Flats/Apartments")).toBe("Flats/Apartments");
  });

  it("formats bhk and facing", () => {
    expect(formatFilterValue("bhk", "3")).toBe("3 BHK");
    expect(formatFilterValue("bhk", "0")).toBe("1 RK");
    expect(formatFilterValue("facing", "east")).toBe("East Facing");
  });
});

describe("SORT_OPTIONS", () => {
  // These must equal the keys of GROUP_SORT_MAP in backend/controllers/propertyController.js;
  // anything else silently falls back to "relevance" on the server.
  it("uses the backend's sort keys", () => {
    expect(SORT_OPTIONS.map((o) => o.value)).toEqual([
      "relevance",
      "price-low-high",
      "price-high-low",
      "newest",
      "oldest",
    ]);
  });
});

describe("posted by and move-in filters", () => {
  it("reads several known values from the link and drops the rest", () => {
    const f = parseFiltersFromURL("?intent=rent&postedBy=owner&postedBy=agent&postedBy=x&availableBy=15d&availableBy=toString");
    expect(f.postedBy).toEqual(["owner", "agent"]);
    expect(f.availableBy).toEqual(["15d"]);
    expect(formatFilterValue("postedBy", "owner")).toBe("Owner");
    expect(formatFilterValue("availableBy", "15d")).toBe("Within 15 days");
  });

  it("ignores the move-in filter outside rentals", () => {
    expect(parseFiltersFromURL("?availableBy=now").availableBy).toEqual([]);
  });
});
