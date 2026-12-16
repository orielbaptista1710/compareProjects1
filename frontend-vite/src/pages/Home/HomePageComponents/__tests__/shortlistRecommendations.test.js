import { describe, it, expect } from "vitest";
import { getShortlistRecommendations } from "../shortlistRecommendations";

const saved = [
  { _id: "s1", locality: "Andheri", city: "Mumbai", price: 10_000_000, propertyType: "Flats/Apartments" },
];

describe("getShortlistRecommendations", () => {
  it("ranks same locality + similar budget + same type above weaker matches", () => {
    const candidates = [
      { _id: "far", locality: "Baner", city: "Pune", price: 50_000_000, propertyType: "Villa" },
      { _id: "city", locality: "Bandra", city: "Mumbai", price: 30_000_000 },
      { _id: "best", locality: "andheri", city: "Mumbai", price: 11_000_000, propertyType: "Flats/Apartments" },
    ];

    const recs = getShortlistRecommendations(saved, candidates, 3);

    expect(recs.map((r) => r.property._id)).toEqual(["best", "city", "far"]);
    expect(recs[0].reasons).toEqual(["Near andheri", "Similar budget", "Same type: Flats/Apartments"]);
    expect(recs[1].reasons).toEqual(["In Mumbai"]);
    expect(recs[2].reasons).toEqual(["Recently added"]);
  });

  it("never recommends a property that is already saved, or the same one twice", () => {
    const candidates = [{ _id: "s1" }, { _id: "x" }, { _id: "x" }];
    expect(getShortlistRecommendations(saved, candidates, 3).map((r) => r.property._id)).toEqual(["x"]);
  });

  it("respects the limit and handles no candidates", () => {
    const candidates = [{ _id: "a" }, { _id: "b" }, { _id: "c" }];
    expect(getShortlistRecommendations(saved, candidates, 2)).toHaveLength(2);
    expect(getShortlistRecommendations(saved, [], 2)).toEqual([]);
    expect(getShortlistRecommendations(saved, candidates, 0)).toEqual([]);
  });
});
