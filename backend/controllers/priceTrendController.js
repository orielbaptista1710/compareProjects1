// controllers/priceTrendController.js
import PriceTrend, { TREND_YEARS } from "../models/PriceTrend.js";
import { withCache } from "../utils/withCache.js";

const CACHE_TTL_SECONDS = 60 * 60; // the data only changes when a new sheet is imported
const MIN_PROJECTS = 20; // fewer than this and one project can swing the city's median
const MAX_CITIES = 50;

const perYear = (toValue) => Object.fromEntries(TREND_YEARS.map((y) => [`y${y}`, toValue(y)]));

// Only projects with a real price in every year count, so the line shows prices
// moving and not projects entering or leaving. Median, not average: the data has
// typos such as ₹10 lakh per sq ft.
const PIPELINE = [
  {
    $match: {
      city: { $type: "string", $ne: "" },
      ...Object.fromEntries(TREND_YEARS.map((y) => [`ppsqft_${y}`, { $type: "number", $gt: 0 }])),
    },
  },
  // The same project appears once per flat size: merge them so it counts once.
  {
    $group: {
      _id: { city: "$city", project: { $ifNull: ["$sourceUrl", "$_id"] } },
      ...perYear((y) => ({ $avg: `$ppsqft_${y}` })),
    },
  },
  {
    $group: {
      _id: "$_id.city",
      projects: { $sum: 1 },
      ...perYear((y) => ({ $median: { input: `$y${y}`, method: "approximate" } })),
    },
  },
  { $match: { projects: { $gte: MIN_PROJECTS } } },
  { $sort: { projects: -1, _id: 1 } },
  { $limit: MAX_CITIES },
];

// GET /api/price-trends
export const getPriceTrends = async (req, res, next) => {
  try {
    const data = await withCache(
      "price-trends",
      async () => {
        const rows = await PriceTrend.aggregate(PIPELINE);
        return rows.map((row) => ({
          city: row._id,
          projects: row.projects,
          series: TREND_YEARS.map((year) => ({ year, pricePerSqft: Math.round(row[`y${year}`]) })),
        }));
      },
      { ttl: CACHE_TTL_SECONDS }
    );
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};
