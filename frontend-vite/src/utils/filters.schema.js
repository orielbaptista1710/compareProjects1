// src/utils/filters.schema
// Reuse the shared ₹ formatter (already used elsewhere for price display) instead of
// duplicating lakh/crore formatting logic here
import { bhkLabel, formatCurrencyShort } from "./formatters";
import { LISTED_BY, LISTED_BY_LABELS } from "../constants/roles";

/* ================================
   Fixed choices (value in the URL and API -> label)
================================ */
export const AGE_LABELS = {
  "new": "New",
  "0-1": "Under 1 year",
  "1-5": "1–5 years",
  "5-10": "5–10 years",
  "10+": "10+ years",
};
// Rentals only
export const AVAILABLE_BY_LABELS = {
  now: "Immediately",
  "15d": "Within 15 days",
  "30d": "Within 1 month",
  later: "After 1 month",
};
export const SALE_TYPE_LABELS = { new: "New", resale: "Resale" };
export const POSTED_WITHIN_LABELS = {
  1: "Last 24 hours",
  7: "Last week",
  30: "Last month",
  90: "Last 3 months",
};
// On / off filters: "true" or not set.
export const ONLY_LABELS = {
  verified: "Verified properties",
  reraApproved: "RERA registered",
  hasPhotos: "With photos",
  featured: "Featured",
};

/* ================================
   Default filter state
   — single source of truth shared by
     parseFiltersFromURL and FilterPanel
================================ */
export const DEFAULT_FILTERS = {
  city:             "", 
  locality:         [],
  search:           "",
  area:             null,
  budget:           null, // { min, max } in rupees — mirrors `area`'s shape, see below
  bhk:              [],
  propertyType:     [],
  furnishing:       [], 
  facing:           [],
  parkings:         [],
  amenities:        [],   
  floorLabel:       [],
  possessionStatus: [],
  bathrooms:        [],
  age:              [],
  developer:        [],
  postedBy:         [],   // owner | agent | developer, picked in the panel
  availableBy:      [],   // rentals only
  saleType:         "",   // new | resale
  postedWithin:     "",   // days: 1 | 7 | 30 | 90
  verified:         "",   // "true" when on, like the three below
  reraApproved:     "",
  hasPhotos:        "",
  featured:         "",
  // Page scope set by the header's Projects / Buy / Rent links ("" = everything except rentals).
  listedBy:         "",   // owner | agent | developer
  intent:           "",   // buy (everything except rentals) | rent (rentals only)
};

// The API reads intent=rent as "rentals only" and anything else as sale.
const INTENTS = ['buy', 'rent'];

// A value from a shared link, or "" when it isn't one of the choices.
const known = (value, labels) => (value != null && Object.hasOwn(labels, value) ? value : "");

export const parseFiltersFromURL = (search) => {
  const p = new URLSearchParams(search);

  const areaMin  = p.get('areaMin');
  const areaMax  = p.get('areaMax');
  const areaUnit = p.get('areaUnit') ?? 'sqft';

  const area =
    areaMin != null || areaMax != null
      ? {
          min:  areaMin  != null ? Number(areaMin)  : 0,
          // No areaMax in the URL means "no upper limit" (AreaFilter treats null as its ceiling)
          max:  areaMax  != null ? Number(areaMax)  : null,
          unit: areaUnit,
        }
      : null;

  // Budget: same {min,max} shape as area, but reads priceMin/priceMax (the param names the
  // backend's GET /api/properties already expects) and keeps null bounds as null — BudgetFilter
  // treats a null min/max as "no minimum"/"no maximum", so there's no ceiling to default to.
  const priceMin = p.get('priceMin');
  const priceMax = p.get('priceMax');
  const budget =
    priceMin != null || priceMax != null
      ? {
          min: priceMin != null ? Number(priceMin) : null,
          max: priceMax != null ? Number(priceMax) : null,
        }
      : null;

  return {
    city:             p.get('city')              ?? '',
    locality:         p.getAll('locality'),
    search:           p.get('search')            ?? '',
    propertyType:     p.getAll('propertyType'),
    area,
    budget,
    bhk:              p.getAll('bhk'),
    furnishing:       p.getAll('furnishing'),
    facing:           p.getAll('facing'),
    parkings:         p.getAll('parkings'),
    possessionStatus: p.getAll('possessionStatus'),
    floorLabel:       p.getAll('floorLabel'),
    amenities:        p.getAll('amenities'),
    bathrooms:        p.getAll('bathrooms'),
    age:              p.getAll('age').filter((v) => known(v, AGE_LABELS)),
    developer:        p.getAll('developer'),
    postedBy:         p.getAll('postedBy').filter((v) => known(v, LISTED_BY_LABELS)),
    availableBy:      p.get('intent') === 'rent' ? p.getAll('availableBy').filter((v) => known(v, AVAILABLE_BY_LABELS)) : [],
    saleType:         known(p.get('saleType'), SALE_TYPE_LABELS),
    postedWithin:     known(p.get('postedWithin'), POSTED_WITHIN_LABELS),
    ...Object.fromEntries(Object.keys(ONLY_LABELS).map((key) => [key, p.get(key) === 'true' ? 'true' : ''])),
    // Only known values; anything else in a shared link is dropped, as the API does.
    listedBy:         Object.values(LISTED_BY).includes(p.get('listedBy')) ? p.get('listedBy') : '',
    intent:           INTENTS.includes(p.get('intent')) ? p.get('intent') : '',
  };
};

// Set by the header's Projects / Buy / Rent links. Not something picked in the filter
// panel, so it stays out of "N active" counts.
export const SCOPE_KEYS = ["listedBy", "intent"];

// Query string after "Clear all": every filter goes, but the Projects / Buy / Rent
// scope stays. Once only the scope is left, clearing again shows everything,
// so "Reset filters" on an empty Projects page is never a no-op.
export const searchAfterClear = (filters, search) => {
  const onlyScopeLeft = [...new URLSearchParams(search).keys()].every((k) => SCOPE_KEYS.includes(k));
  if (onlyScopeLeft) return "";
  const scope = new URLSearchParams();
  SCOPE_KEYS.forEach((key) => filters[key] && scope.set(key, filters[key]));
  const qs = scope.toString();
  return qs ? `?${qs}` : "";
};

/* ================================
   formatFilterValue
   — used by active-filter chips
================================ */

const AREA_UNIT_SHORT = {
  sqft:     "sqft",
  sqmts:    "sqm",
  guntas:   "guntas",
  hectares: "ha",
  acres:    "acres",
};

export const formatFilterValue = (key, value) => {
  if (value === null || value === undefined || value === "") return "";

  // Area is an object { min, max, unit } — handled specially
  if (key === "area" && typeof value === "object") {
    const { min, max, unit } = value;
    const u = AREA_UNIT_SHORT[unit] ?? unit ?? "sqft";
    const fmtNum = (n) =>
      n >= 1000 && unit === "sqft"
        ? `${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}k`
        : String(n);

    // "Any" when there is no upper limit (null) or an old link carries the 10 000 sqft ceiling
    const isMaxed = max == null || (max >= 10_000 && unit === "sqft");
    if (isMaxed) return `${fmtNum(min)}+ ${u}`;
    return `${fmtNum(min)}–${fmtNum(max)} ${u}`;
  }

  // Budget is an object { min, max } — handled specially, same as area above.
  // min/max are null when that bound is unset (BudgetFilter's "Min"/"Max" ladder ends).
  if (key === "budget" && typeof value === "object") {
    const { min, max } = value;
    if (min == null && max == null) return "";
    if (min == null) return `Up to ${formatCurrencyShort(max)}`;
    if (max == null) return `${formatCurrencyShort(min)}+`;
    return `${formatCurrencyShort(min)} – ${formatCurrencyShort(max)}`;
  }

  const stringValue = String(value).trim();

  switch (key) {
    case "listedBy":
    case "postedBy":
      return LISTED_BY_LABELS[stringValue] ?? stringValue;

    case "intent":
      return stringValue === "rent" ? "Rent" : "Buy";

    case "bhk":
      return bhkLabel(stringValue);

    case "availableBy":
      return AVAILABLE_BY_LABELS[stringValue] ?? stringValue;

    case "age":
      return AGE_LABELS[stringValue] ?? stringValue;

    case "saleType":
      return SALE_TYPE_LABELS[stringValue] ?? stringValue;

    case "postedWithin":
      return POSTED_WITHIN_LABELS[stringValue] ?? stringValue;

    case "verified":
    case "reraApproved":
    case "hasPhotos":
    case "featured":
      return ONLY_LABELS[key];

    case "facing":
      return (
        stringValue.charAt(0).toUpperCase() +
        stringValue.slice(1) +
        " Facing"
      );

    default:
      return stringValue;
  }
};