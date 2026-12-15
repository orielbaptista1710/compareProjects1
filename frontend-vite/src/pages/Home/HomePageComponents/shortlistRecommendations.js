// Picks properties to recommend next to a short shortlist, from listings the
// Home page has already loaded (no extra API calls). Ranked by how closely a
// candidate matches what the customer saved: same locality/city, similar
// budget (within ±30% of the shortlist's median price) and same property type.

const BUDGET_RANGE = 0.3;

const median = (nums) => {
  if (nums.length === 0) return null;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

const norm = (v) => String(v ?? "").trim().toLowerCase();

/**
 * @returns {{ property: object, reasons: string[] }[]} best matches first
 */
export function getShortlistRecommendations(shortlist = [], candidates = [], limit = 3) {
  if (limit <= 0 || candidates.length === 0) return [];

  const savedIds = new Set(shortlist.map((p) => p?._id));
  const localities = new Map(shortlist.filter((p) => p?.locality).map((p) => [norm(p.locality), p.locality]));
  const cities = new Map(shortlist.filter((p) => p?.city).map((p) => [norm(p.city), p.city]));
  const types = new Set(shortlist.map((p) => norm(p?.propertyType)).filter(Boolean));
  const budget = median(shortlist.map((p) => Number(p?.price)).filter((n) => n > 0));

  const seen = new Set();
  const scored = [];

  for (const c of candidates) {
    if (!c?._id || savedIds.has(c._id) || seen.has(c._id)) continue;
    seen.add(c._id);

    let score = 0;
    const reasons = [];

    if (c.locality && localities.has(norm(c.locality))) {
      score += 3;
      reasons.push(`Near ${c.locality}`);
    } else if (c.city && cities.has(norm(c.city))) {
      score += 2;
      reasons.push(`In ${c.city}`);
    }

    const price = Number(c.price);
    if (budget && price > 0 && Math.abs(price - budget) <= budget * BUDGET_RANGE) {
      score += 2;
      reasons.push("Similar budget");
    }

    if (c.propertyType && types.has(norm(c.propertyType))) {
      score += 1;
      reasons.push(`Same type: ${c.propertyType}`);
    }

    scored.push({ property: c, reasons, score });
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ property, reasons }) => ({
      property,
      reasons: reasons.length ? reasons : ["Recently added"],
    }));
}
