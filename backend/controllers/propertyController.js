// controllers/propertyController.js
import asyncHandler from 'express-async-handler';
import mongoose from 'mongoose';
import Property from '../models/Property.js';
import { RESIDENTIAL_TYPES, COMMERCIAL_TYPES } from '../models/propertyType.js';
import { AMENITY_FILTERS, amenitySpellings } from '../constants/amenities.js';
import { areaClause, extraFilterClauses } from '../utils/listingFilters.js';
import { invalidatePropertyCaches } from '../utils/propertyCache.js';
import { withCache, createCache } from '../utils/withCache.js';
import { buildCityFilter } from '../utils/cityFilter.js';
import { parseNear, distanceExpr } from '../utils/near.js';
import {
  PUBLIC_LIST_FIELDS,
  PUBLIC_DETAIL_FIELDS,
  withoutExactSpotForIndividuals,
} from '../constants/propertyProjections.js';
import { parsePropertyInput, listingRuleErrors, fieldsNotForType } from '../validators/propertyInputValidator.js';
import { ownerFilter } from '../middleware/listingOwner.js';
import { LISTED_BY, LISTING_STATUS, OWNER_MODEL } from '../constants/roles.js';
import { changedFields } from '../utils/changedFields.js';
import { verifyListingMedia } from '../services/listingMedia.js';
import { buildListingSearch } from '../services/searchService.js';
import logger from '../utils/logger.js';
import { safeErrorMeta } from '../utils/safeError.js';
import { recordSourceOf } from '../utils/recordSource.js';
import { currentVersion, versionMatch, readVersion } from '../utils/contentVersion.js';
import { LOCKED_AFTER_APPROVAL, LISTING_TYPES, LISTING_TYPES_FOR, TYPES_WITH_BHK } from '../constants/listingRules.js';

// ─────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────

const AREA_BOUNDS = {
  sqft:     { min: 0, max: 10_000 },
  sqmts:    { min: 0, max: 1_000  },
  guntas:   { min: 0, max: 100    },
  hectares: { min: 0, max: 50     },
  acres:    { min: 0, max: 50     },
};

// Sort order for grouped project cards (getAllApprovedProperties). Operates
// on group-level fields produced by the $group stage there — minPrice for
// the two price sorts (a project's "Starting From" price), $max(createdAt)
// for newest/oldest (the most recently added unit in the project).
//
// noPrice (0 if any unit has a price) comes first in the price sorts so
// unpriced projects sort last both ways — Mongo would otherwise put a null
// minPrice ahead of every real price in ascending order.
//
// Every sort ends with lastId ($max(_id) of the group — unique per group),
// so the order is total. Without it, ties (bulk scraper imports share one
// createdAt; many projects share a price) let each page request order the
// tied projects differently, and $skip/$limit then shows a project on two
// pages or on none. ObjectIds grow with insertion, so lastId also keeps
// "newest" meaningful inside a same-timestamp batch.
const GROUP_SORT_MAP = {
  relevance:        { featured: -1, createdAt: -1, lastId: -1 },
  'price-low-high': { noPrice: 1, minPrice: 1,  lastId: -1 },
  'price-high-low': { noPrice: 1, minPrice: -1, lastId: -1 },
  newest:           { createdAt: -1, lastId: -1 },
  oldest:           { createdAt: 1,  lastId: 1 },
};

// Filter-panel reference data changes only when listings are approved/edited,
// and every such write calls invalidatePropertyCaches(), so a 5 min TTL is a
// safety net rather than the freshness guarantee.
const FILTER_OPTIONS_CACHE_KEY = 'property-filter-options';
const FILTER_CACHE_TTL_SECONDS = 300;

// Localities are keyed by the city in the URL (user input), so they get their
// own capped cache: a flood of made-up city names can fill only this one and
// never evicts the shared fixed keys. When full, results are served uncached.
const LOCALITIES_CACHE_MAX_KEYS = 300;
const MAX_CITY_LENGTH = 100;
const withLocalitiesCache = createCache({ name: 'localities', maxKeys: LOCALITIES_CACHE_MAX_KEYS });

const DEFAULT_PAGE_LIMIT = 12;
// GET /api/properties with only these keys (and page 1, default limit) is the
// "default view" that gets cached. Any other key means a filter is on.
const DEFAULT_VIEW_KEYS = new Set(['page', 'limit', 'sortBy', 'intent']);
const DEFAULT_VIEW_CACHE_TTL_SECONDS = 60;
const MAX_PAGE_LIMIT      = 100;
const MAX_PAGE_NUMBER     = 1_000;
const MAX_LIMIT_FEATURED  = 20;
const MAX_LIMIT_RECENT    = 20;

// ─────────────────────────────────────────────
// Listing aggregation — BHK-variant grouping
// ─────────────────────────────────────────────

// Same allowlist the flat listing used (.select(PUBLIC_LIST_FIELDS)), plus
// listingType, which is only needed to decide groupability below and is
// never copied into the final per-group output (only fields explicitly named
// in $first/$push make it there), so this doesn't widen what's public.
const AGGREGATION_PROJECTION = {
  ...Object.fromEntries(PUBLIC_LIST_FIELDS.split(' ').filter(Boolean).map((f) => [f, 1])),
  listingType: 1,
};

// A doc only joins a project group when it has a projectKey (i.e. projectName
// is set), isn't a resale listing, and has a real BHK count (plots/commercial
// use bhk 0 or no bhk at all). Everything else is grouped under its own _id,
// i.e. it renders as its own single-unit card — it's never dropped.
const GROUP_KEY_EXPR = {
  $cond: [
    {
      $and: [
        { $ifNull: ['$projectKey', false] },
        { $ne: ['$listingType', 'resale'] },
        { $or: [
          { $gt: ['$bhk', 0] },
          { $and: [{ $eq: ['$bhk', 0] }, { $eq: ['$propertyType', 'Flats/Apartments'] }] }, // 1 RK
        ] },
      ],
    },
    '$projectKey',
    '$_id',
  ],
};

// Per-unit fields shown in a project card's BHK selector. Also carries the
// fields that genuinely vary unit-to-unit within the same project (floor,
// wing, tower, phase, balconies) so the Compare page's DetailsTab still has
// them for whichever unit the shopper added to compare.
const UNIT_PROJECTION = {
  _id:        '$_id',
  slug:       '$slug',
  bhk:        '$bhk',
  area:       '$area',
  price:      '$price',
  bathrooms:  '$bathrooms',
  parkings:   '$parkings',
  facing:     '$facing',
  balconies:  '$balconies',
  floor:      '$floor',
  totalFloors:'$totalFloors',
  floorLabel: '$floorLabel',
  wing:       '$wing',
  tower:      '$tower',
  phase:      '$phase',
  image:      { $ifNull: ['$coverImage.thumbnail', '$coverImage.url'] },
};

// ─────────────────────────────────────────────
// Internal helpers
// ─────────────────────────────────────────────

/**
 * Parse a query parameter that may arrive as a single string or an array.
 * Express repeats the key for multi-value params: ?bhk=2&bhk=3
 */
const toArray = (value) => (value == null ? [] : [].concat(value));

/** Safely parse an integer from a query param with min/max clamping. */
const clampInt = (value, fallback, min, max) => {
  const n = parseInt(value, 10);
  if (Number.isNaN(n)) return fallback;
  return Math.max(min, Math.min(max, n));
};

/** Validate MongoDB ObjectId to avoid CastError leaking into error responses. */
const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

/**
 * Previously, having both a BHK filter and a search filter active at the same
 * time would silently produce two top-level $or clauses (only the last one wins
 * in MongoDB).  This helper always merges correctly into $and.
 */
const addOrClause = (query, orClause) => {
  if (query.$or) {
    // There's already an $or — move both into $and so both conditions apply
    query.$and = [...(query.$and || []), { $or: query.$or }, { $or: orClause }];
    delete query.$or;
  } else {
    query.$or = orClause;
  }
};


// ─────────────────────────────────────────────
// Public – Filter meta-data
// ─────────────────────────────────────────────

/**
 * GET /api/properties/filters
 * Returns all distinct filter option values for the UI dropdowns.
 */
const buildFilterOptions = async () => {
  const base = { status: 'approved' };

  const [
    cities,
    propertyTypeOptions,
    furnishingOptions,
    facingOptions,
    parkingOptions,
    possessionStatusOptions,
    floorLabelOptions,
  ] = await Promise.all([
    Property.distinct('city',             base),
    Property.distinct('propertyType',     base),
    Property.distinct('furnishing',       base),
    Property.distinct('facing',           base),
    Property.distinct('parkings',         base), // parkings is [String] array
    Property.distinct('possessionStatus', base),
    Property.distinct('floorLabel',       base),
  ]);

  return {
    cities:                  cities.filter(Boolean).sort(),
    propertyTypeOptions:     propertyTypeOptions.filter(Boolean).sort(),
    furnishingOptions:       furnishingOptions.filter(Boolean).sort(),
    facingOptions:           facingOptions.filter(Boolean).sort(),
    parkingOptions:          parkingOptions.filter(Boolean).sort(),
    possessionStatusOptions: possessionStatusOptions.filter(Boolean).sort(),
    floorLabelOptions:       floorLabelOptions.filter(Boolean).sort(),
    amenitiesOptions:        Object.keys(AMENITY_FILTERS),
    areaBounds: AREA_BOUNDS,
  };
};

const getFilterOptions = asyncHandler(async (_req, res) => {
  const options = await withCache(FILTER_OPTIONS_CACHE_KEY, buildFilterOptions, {
    ttl: FILTER_CACHE_TTL_SECONDS,
  });
  res.status(200).json(options);
});

// ─────────────────────────────────────────────
// Public – Locality helpers
// ─────────────────────────────────────────────

/**
 * GET /api/properties/localities-by-type
 * Distinct localities grouped by residential / commercial — used in footer links.
 */
const getPropertiesByType = asyncHandler(async (_req, res) => {
  const base = { status: 'approved' };

  const [residentialLocalities, commercialLocalities] = await Promise.all([
    Property.distinct('locality', { ...base, propertyType: { $in: RESIDENTIAL_TYPES } }),
    Property.distinct('locality', { ...base, propertyType: { $in: COMMERCIAL_TYPES  } }),
  ]);

  res.json({
    residential: residentialLocalities.filter(Boolean).sort(),
    commercial:  commercialLocalities.filter(Boolean).sort(),
  });
});

/**
 * GET /api/properties/localities/:city
 * All distinct localities for a given city.
 *
 * NOTE on "Vile Parle East / West / Juhu" style sub-areas:
 * The current approach returns all locality strings that match the city.
 * If you want to support hierarchical locality groups (e.g. "Vile Parle" →
 * ["Vile Parle East", "Vile Parle West"]), consider storing a
 * `sub_locality` field and grouping by `locality` in the aggregate.
 * For now, the distinct list covers all variants as-stored.
 */
const getLocalitiesByCity = asyncHandler(async (req, res) => {
  const { city } = req.params;

  const trimmedCity = typeof city === 'string' ? city.trim() : '';
  if (trimmedCity.length < 2 || trimmedCity.length > MAX_CITY_LENGTH) {
    res.status(400);
    throw new Error('A valid city name is required.');
  }

  // The match below is case-insensitive, so "Pune" and "pune" share one entry.
  const localities = await withLocalitiesCache(
    `localities:${trimmedCity.toLowerCase()}`,
    async () => {
      const found = await Property.distinct('locality', {
        city:   buildCityFilter(trimmedCity),
        status: 'approved',
      });
      return found.filter(Boolean).sort();
    },
    { ttl: FILTER_CACHE_TTL_SECONDS }
  );

  res.json({ localities });
});

// ─────────────────────────────────────────────
// Public – Developer names
// ─────────────────────────────────────────────

const DEVELOPERS_CACHE_KEY = 'property-developers';
const MAX_DEVELOPERS_CACHED = 5000;
const MAX_DEVELOPERS_RETURNED = 30;

/**
 * GET /api/properties/developers?q=
 * Developers with approved listings whose name contains `q`, most listings first.
 * The names are cached once and searched in memory.
 */
const getDevelopers = asyncHandler(async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase().slice(0, 100) : '';

  const names = await withCache(
    DEVELOPERS_CACHE_KEY,
    async () => {
      const found = await Property.aggregate([
        { $match: { status: 'approved', developerName: { $nin: [null, ''] } } },
        { $group: { _id: '$developerName', n: { $sum: 1 } } },
        { $sort: { n: -1, _id: 1 } },
        { $limit: MAX_DEVELOPERS_CACHED },
      ]);
      return found.map((d) => d._id);
    },
    { ttl: FILTER_CACHE_TTL_SECONDS }
  );

  res.json({ developers: names.filter((n) => n.toLowerCase().includes(q)).slice(0, MAX_DEVELOPERS_RETURNED) });
});

// ─────────────────────────────────────────────
// Public – Featured & Recent
// ─────────────────────────────────────────────

const FEATURED_FIELDS =
  'title city locality price bhk furnishing area reraDate coverImage ' +
  'pricePerSqft slug developerName propertyType galleryImages reraNumber ' +
  'possessionStatus description listedBy projectName';

/**
 * GET /api/properties/featured
 */
const getFeaturedProperties = asyncHandler(async (req, res) => {
  const limit = clampInt(req.query.limit, 3, 1, MAX_LIMIT_FEATURED);

  const query = { featured: true, status: 'approved', listingType: { $ne: LISTING_TYPES.RENT } };

  const cityFilter = buildCityFilter(req.query.city);
  if (cityFilter) query.city = cityFilter;

  // ?near=lat,lng: nearest first instead of newest first
  const near = parseNear(req.query.near);
  const properties = near
    ? await Property.aggregate([
        { $match: query },
        { $addFields: { distance: distanceExpr(near) } },
        { $sort: { distance: 1, createdAt: -1, _id: -1 } },
        { $limit: limit },
        { $project: Object.fromEntries(FEATURED_FIELDS.split(' ').map((f) => [f, 1])) },
      ])
    : await Property.find(query).select(FEATURED_FIELDS).sort({ createdAt: -1 }).limit(limit).lean();

  res.json(properties);
});

/**
 * GET /api/properties/recent
 */
const getRecentProperties = asyncHandler(async (req, res) => {
  const limit = clampInt(req.query.limit, 6, 1, MAX_LIMIT_RECENT);

  const query = { status: 'approved', listingType: { $ne: LISTING_TYPES.RENT } };

  const cityFilter = buildCityFilter(req.query.city);
  if (cityFilter) query.city = cityFilter;

  const properties = await Property.find(query)
    .select(
      'title city locality price bhk furnishing area coverImage ' +
      'developerName propertyType slug createdAt ' +
      'listedBy projectName possessionStatus'
    )
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  res.json(properties);
});

// ─────────────────────────────────────────────
// Public – Related Properties
// ─────────────────────────────────────────────

/**
 * GET /api/properties/:id/related
 *
 * FIX: was using `projectName` which doesn't exist in the schema.
 * Now falls back to: same developer (developerName) OR same locality.
 * Same locality is more useful to a buyer than same developer anyway.
 */
const getRelatedProperties = asyncHandler(async (req, res) => {
  const { id } = req.params;

  if (!isValidObjectId(id)) {
    res.status(400);
    throw new Error('Invalid property ID.');
  }

  // FIX: also ensure the current property is approved when accessed publicly
  const current = await Property.findOne({ _id: id, status: 'approved' }).lean();
  if (!current) {
    res.status(404);
    throw new Error('Property not found.');
  }

  const related = await Property.find({
    _id:    { $ne: id },
    status: 'approved',
    listingType: { $ne: LISTING_TYPES.RENT }, // a rental's price is per month
    $or: [
      // Same developer first (most relevant for a developer dashboard context).
      // Owner/agent listings have no developerName; matching on a missing value
      // would pull in every other such listing nationwide.
      ...(current.developerName ? [{ developerName: current.developerName }] : []),
      // Same locality as a geographic fallback
      { locality: current.locality, city: current.city },
    ],
  })
    .sort({ createdAt: -1 })
    .limit(10)
    // Full public list fields: /compare recommends these and adds them to the
    // compare list, so they must carry everything the compare table reads.
    .select(PUBLIC_LIST_FIELDS)
    .lean();

  res.json(related.map(withoutExactSpotForIndividuals));
});

/**
 * GET /api/properties/project-units/:id
 *
 * Sibling units of the same project (matched by projectKey, the same key
 * getAllApprovedProperties groups listings by) — powers the "other
 * configurations in this project" switcher on the property detail page.
 * Returns every approved unit sharing that key, INCLUDING the current one
 * (so the frontend can render one consistent tile row with the current
 * unit marked active), sorted cheapest-first. A property with no projectKey
 * (ungrouped — no projectName set, a resale listing, or bhk 0) has no
 * siblings by definition, so this returns an empty array rather than 404ing;
 * the frontend simply doesn't render the switcher in that case.
 */
const getProjectUnits = asyncHandler(async (req, res) => {
  const { id } = req.params;

  if (!isValidObjectId(id)) {
    res.status(400);
    throw new Error('Invalid property ID.');
  }

  const current = await Property.findOne({ _id: id, status: 'approved' }).select('projectKey').lean();
  if (!current) {
    res.status(404);
    throw new Error('Property not found.');
  }

  if (!current.projectKey) {
    return res.json({ units: [] });
  }

  const units = await Property.find({ projectKey: current.projectKey, status: 'approved' })
    .select('bhk propertyType area price slug')
    .sort({ price: 1 })
    .limit(30)
    .lean();

  res.json({ units });
});

// ─────────────────────────────────────────────
// Public – Listings (paginated + filtered)
// ─────────────────────────────────────────────

/**
 * GET /api/properties
 */
const getAllApprovedProperties = asyncHandler(async (req, res) => {
  const page  = clampInt(req.query.page,  1,  1,  MAX_PAGE_NUMBER);
  const limit = clampInt(req.query.limit, DEFAULT_PAGE_LIMIT, 1, MAX_PAGE_LIMIT);
  const skip  = (page - 1) * limit;

  // Own-key check: a bare lookup would also find inherited names like
  // "constructor", hand a function to $sort and return a 500.
  const sortKey = Object.hasOwn(GROUP_SORT_MAP, req.query.sortBy) ? req.query.sortBy : 'relevance';
  // ?near=lat,lng puts the nearest projects first; an explicit sort choice wins.
  const near = sortKey === 'relevance' ? parseNear(req.query.near) : null;
  const groupSort = near ? { distance: 1, ...GROUP_SORT_MAP.relevance } : GROUP_SORT_MAP[sortKey];

  // ── Base query ──────────────────────────────
  const query = { status: 'approved' };

  // ── City ─────────────────────────────────────
  const cityFilter = buildCityFilter(req.query.city);
  if (cityFilter) query.city = cityFilter;

  // ── Who posted it / buy intent ───────────────
  // Only known values reach the query; anything else (a bad string, or an
  // array/object from ?listedBy[$ne]=x) is ignored, so old links still work.
  // Listings without listedBy predate agents and owners: they are developer
  // listings, and `null` in $in matches a missing field.
  const { listedBy, intent } = req.query;
  if (typeof listedBy === 'string' && Object.values(LISTED_BY).includes(listedBy)) {
    query.listedBy = listedBy === LISTED_BY.DEVELOPER
      ? { $in: [LISTED_BY.DEVELOPER, null] }
      : listedBy;
  }
  // A rental's price is per month, so rentals stay out of every sale list and
  // only come back for intent=rent (any other intent value, e.g. buy, means sale).
  // $ne also matches listings with no listingType.
  query.listingType = intent === 'rent' ? LISTING_TYPES.RENT : { $ne: LISTING_TYPES.RENT };

  // ── Array filters ($in) ──────────────────────
  const arrayFilters = [
    'locality', 'propertyType', 'furnishing',
    'facing', 'parkings', 'possessionStatus',
  ];

  for (const key of arrayFilters) {
    const values = toArray(req.query[key]).filter(Boolean);
    if (values.length) query[key] = { $in: values };
  }

  // floorLabel arrives comma-separated or repeated
  if (req.query.floorLabel) {
    const values = toArray(req.query.floorLabel)
      .flatMap((v) => v.split(','))
      .filter(Boolean);
    if (values.length) query.floorLabel = { $in: values };
  }

  // ── Amenities (cross-field OR across amenities + security) ──
  if (req.query.amenities) {
    const values = toArray(req.query.amenities).filter(Boolean).flatMap(amenitySpellings);
    if (values.length) {
      query.$and = query.$and ?? [];
      query.$and.push({
        $or: [
          { amenities: { $in: values } },
          { security:  { $in: values } },
        ],
      });
    }
  }

  // ── BHK (supports exact values and "5+" syntax) ──────────────
  // Set only when the panel produced a bhk condition (not for bhk=abc).
  let bhkFromPanel = false;
  if (req.query.bhk) {
    const bhkValues = toArray(req.query.bhk);
    const exact   = [];
    let   minPlus = null;

    for (const v of bhkValues) {
      const match = String(v).match(/^(\d+)\+$/);
      if (match) {
        const n = Number(match[1]);
        if (minPlus === null || n < minPlus) minPlus = n;
      } else {
        const n = Number(v);
        if (!Number.isNaN(n)) exact.push(n);
      }
    }

    let bhkClause = null;
    if (minPlus !== null && exact.length) {
      bhkClause = [{ bhk: { $in: exact } }, { bhk: { $gte: minPlus } }];
    } else if (minPlus !== null) {
      query.bhk = { $gte: minPlus };
    } else if (exact.length) {
      query.bhk = { $in: exact };
    }

    // FIX: use addOrClause so a simultaneous search filter doesn't clobber this
    if (bhkClause) addOrClause(query, bhkClause);
    bhkFromPanel = Boolean(bhkClause) || query.bhk !== undefined;
    // 0 is 1 RK, but only on homes
    if (exact.includes(0)) {
      query.$and = [...(query.$and ?? []), { $or: [{ bhk: { $gt: 0 } }, { propertyType: { $in: TYPES_WITH_BHK } }] }];
    }
  }

  // ── Area range ───────────────────────────────
  const area = areaClause(req.query);
  if (area) query.$and = [...(query.$and ?? []), area];

  // ── Bathrooms, age, developer, RERA, photos, posted date… ──
  const extra = extraFilterClauses(req.query);
  if (extra.length) query.$and = [...(query.$and ?? []), ...extra];

  // ── Price range ──────────────────────────────
  if (req.query.priceMin != null || req.query.priceMax != null) {
    const priceQuery = {};
    const min = parseFloat(req.query.priceMin);
    const max = parseFloat(req.query.priceMax);
    if (!Number.isNaN(min) && min >= 0) priceQuery.$gte = min;
    if (!Number.isNaN(max) && max >= 0) priceQuery.$lte = max;
    if (Object.keys(priceQuery).length) query.price = priceQuery;
  }

  // ── Free-text search ─────────────────────────
  // Parsed like the search dropdown ("2 bhk flats in pune under 80 lakh").
  // Filters picked in the panel win over ones read from the typed words. bhk
  // uses bhkFromPanel because "5+" puts it in an $or, not query.bhk. Price is
  // merged per bound, so a panel minimum keeps a typed "under 50 lakh".
  const listingSearch = buildListingSearch(req.query.search);
  if (listingSearch) {
    for (const [key, value] of Object.entries(listingSearch.filters)) {
      if (key === 'price' && query.price) query.price = { ...value, ...query.price };
      else if (key === 'bhk' ? !bhkFromPanel && query.bhk === undefined : query[key] === undefined) query[key] = value;
    }
    if (listingSearch.and.length) {
      query.$and = query.$and ?? [];
      query.$and.push(...listingSearch.and);
    }
  }

  // ── Execute ──────────────────────────────────
  // The unfiltered first page is the most common request, so it is cached
  // briefly. Only that view: any filter, another page or another size skips
  // the cache, which keeps it to at most 10 keys (5 sorts x sale/rent).
  // Approve/reject/edit/delete call invalidatePropertyCaches(), which clears it.
  const isDefaultView =
    page === 1 &&
    limit === DEFAULT_PAGE_LIMIT &&
    Object.keys(req.query).every((key) => DEFAULT_VIEW_KEYS.has(key));

  const body = isDefaultView
    ? await withCache(
        `properties-default:${intent === 'rent' ? 'rent' : 'sale'}:${sortKey}`,
        () => runListing(query, groupSort, skip, limit, page),
        { ttl: DEFAULT_VIEW_CACHE_TTL_SECONDS }
      )
    : await runListing(query, groupSort, skip, limit, page, near);

  res.json(body);
});

const runListing = async (query, groupSort, skip, limit, page, near = null) => {
  // totalProperties: count of individual matching Property documents, exactly
  // the same `Property.countDocuments(query)` call this endpoint has always
  // used (see the git history prior to BHK-variant grouping). It runs
  // independently of the grouping aggregation below, so grouping multiple
  // BHK variants onto one card can never change what the page header shows —
  // this count doesn't know grouping exists.
  const [totalProperties, [facetResult]] = await Promise.all([
    Property.countDocuments(query),
    Property.aggregate([
      { $match: query },
      { $project: AGGREGATION_PROJECTION },
      { $addFields: {
        noPrice: { $cond: [{ $gt: ['$price', 0] }, 0, 1] },
        ...(near && { distance: distanceExpr(near) }),
      } },
      // Sort by price before grouping so the $first-based fields below
      // (title, coverImage, slug…) consistently come from the cheapest unit
      // in the project — the frontend defaults to that unit too. noPrice keeps
      // an unpriced unit from being picked as "cheapest". _id breaks price
      // ties so a card can't switch to a different unit between requests.
      { $sort: { noPrice: 1, price: 1, _id: 1 } },
      {
        $group: {
          _id:              GROUP_KEY_EXPR,
          projectKey:       { $first: '$projectKey' },
          title:            { $first: '$title' },
          projectName:      { $first: '$projectName' },
          slug:             { $first: '$slug' },
          developerName:    { $first: '$developerName' },
          developerAvatar:  { $first: '$developerAvatar' },
          listedBy:         { $first: '$listedBy' },
          description:      { $first: '$description' },
          state:            { $first: '$state' },
          city:             { $first: '$city' },
          locality:         { $first: '$locality' },
          pincode:          { $first: '$pincode' },
          address:          { $first: '$address' },
          landmarks:        { $first: '$landmarks' },
          mapLink:          { $first: '$mapLink' },
          coordinates:      { $first: '$coordinates' },
          // Exact: owner/agent listings have no projectKey, so their group is one doc
          showExactLocation: { $first: '$showExactLocation' },
          coverImage:       { $first: '$coverImage' },
          galleryImages:    { $first: '$galleryImages' },
          possessionStatus: { $first: '$possessionStatus' },
          reraApproved:     { $first: '$reraApproved' },
          reraNumber:       { $first: '$reraNumber' },
          reraDate:         { $first: '$reraDate' },
          amenities:        { $first: '$amenities' },
          facilities:       { $first: '$facilities' },
          security:         { $first: '$security' },
          unitsAvailable:   { $first: '$unitsAvailable' },
          propertyType:     { $first: '$propertyType' },
          propertyGroup:    { $first: '$propertyGroup' },
          emiStarts:        { $first: '$emiStarts' },
          priceNegotiable:  { $first: '$priceNegotiable' },
          furnishing:       { $first: '$furnishing' },
          ageOfProperty:    { $first: '$ageOfProperty' },
          popularityScore:  { $first: '$metadata.analytics.popularityScore' },
          featured:         { $max: '$featured' },
          createdAt:        { $max: '$createdAt' },
          lastId:           { $max: '$_id' }, // tiebreaker for GROUP_SORT_MAP; not returned
          noPrice:          { $min: '$noPrice' }, // price-sort key for GROUP_SORT_MAP; not returned
          ...(near && { distance: { $min: '$distance' } }), // sort key; not returned
          minPrice:         { $min: '$price' },
          maxPrice:         { $max: '$price' },
          bhkList:          { $addToSet: '$bhk' },
          units:            { $push: UNIT_PROJECTION },
        },
      },
      // Grouping happens once above; $facet reuses that single grouped set
      // for both the paginated card data and the project-count branch below,
      // rather than grouping twice.
      {
        $facet: {
          data:  [{ $sort: groupSort }, { $skip: skip }, { $limit: limit }],
          count: [{ $count: 'n' }],
        },
      },
    ]),
  ]);

  const totalProjects = facetResult?.count?.[0]?.n ?? 0;
  // eslint-disable-next-line no-unused-vars -- lastId/noPrice/distance are only sort keys, dropped here
  const data = (facetResult?.data ?? []).map(({ bhkList, units, popularityScore, lastId, noPrice, distance, ...group }) => ({
    ...withoutExactSpotForIndividuals(group),
    bhkList: [...new Set(bhkList)].filter((v) => v != null).sort((a, b) => a - b),
    units: [...units].sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity)),
    // Reshaped back into metadata.analytics.* — frontend/src/utils/compareScoring.js
    // and the card's "popularity" signal both read it from that nested path.
    metadata: { analytics: { popularityScore: popularityScore ?? 0 } },
  }));

  return {
    data,
    totalProperties,
    totalProjects,
    page,
    totalPages: Math.ceil(totalProjects / limit),
  };
};

// ─────────────────────────────────────────────
// Public – Single property
// ─────────────────────────────────────────────

/**
 * GET /api/properties/:id
 *
 * FIX: restrict public access to approved properties only.
 * Previously a caller who knew the _id of a pending/rejected property
 * could retrieve all its data.
 */
const getPropertyById = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    res.status(400);
    throw new Error('Invalid property ID.');
  }

  const property = await Property.findOne({
    _id:    req.params.id,
    status: 'approved',
  }).select(PUBLIC_DETAIL_FIELDS).lean();

  if (!property) {
    res.status(404);
    throw new Error('Property not found.');
  }

  res.json(withoutExactSpotForIndividuals(property));
});

// ───────────────────────────────────────────── 
// Protected – listing CRUD for every poster (developer, owner, agent)
// ─────────────────────────────────────────────
//
// Routes put middleware/listingOwner.js in front of these handlers; they read
// only req.listingOwner ({ id, model, listedBy }), never req.user/req.customer.
//
// Server-managed fields stripped from client payload:
//   geo           — recomputed by pre('validate') from coordinates
//   propertyGroup — recomputed by pre('validate') from propertyType
//   projectKey    — recomputed by pre('validate'), developer listings only
//   status        — always 'pending' on create and on every edit
//   userId, ownerModel, listedBy — from req.listingOwner, never from the client
//   slug          — generated by pre('save') from title

// Posters may only set the fields allowlisted in validators/propertyInputValidator.js.
// Everything else (userId, ownerModel, listedBy, status, featured, metadata.*,
// review fields…) is dropped — the edit form sends the whole saved property back.
// Responds 400 and returns null when the body has invalid fields. `errors`
// maps each field to its reason so the form can mark it (FORM-15).
const parseListingInput = (req, res) => {
  const { data, error, errors } = parsePropertyInput(req.body);
  if (error) {
    res.status(400).json({ success: false, message: error, errors });
    return null;
  }
  return data;
};

// Bump when the Terms/Privacy wording the form links to changes.
const TERMS_VERSION = '2026-11';
const CONSENT_FLAGS = ['termsAccepted', 'detailsConfirmed'];

// Takes the two consent ticks out of the parsed body (they are not listing
// fields) and returns the record to save, with server times, or null when
// either tick is missing.
const takeConsent = (safeBody) => {
  const given = CONSENT_FLAGS.every((flag) => safeBody[flag] === true);
  for (const flag of CONSENT_FLAGS) delete safeBody[flag];
  if (!given) return null;
  const now = new Date();
  return { termsAcceptedAt: now, detailsConfirmedAt: now, termsVersion: TERMS_VERSION };
};

// Responds 400 for a save without both ticks.
const consentRequired = (res) => {
  res.status(400).json({
    success: false,
    message: 'Invalid fields: termsAccepted, detailsConfirmed',
    errors: {
      termsAccepted: 'Accept the Terms and Privacy Policy to continue',
      detailsConfirmed: 'Confirm the details are accurate to continue',
    },
  });
};

// The shared rules the whole listing must meet: this poster's required fields
// and minimum lengths (constants/listingRules.js, the same ones the form uses).
// Responds 400 and returns false when it doesn't.
const meetsListingRules = (res, listing, listedBy) => {
  const errors = listingRuleErrors(listing, listedBy);
  const fields = Object.keys(errors);
  if (!fields.length) return true;
  res.status(400).json({ success: false, message: `Invalid fields: ${fields.join(', ')}`, errors });
  return false;
};

// Photo/brochure links must be the poster's own finished uploads
// (services/listingMedia.js). Responds and returns false when they aren't.
const mediaIsValid = async (res, data, owner, existing) => {
  const problem = await verifyListingMedia(data, owner, existing);
  if (!problem) return true;
  res.status(problem.status).json({ success: false, message: problem.message });
  return false;
};

// The form sends { url: "" } for a cover photo or brochure the poster removed.
const CLEARABLE_MEDIA = ['coverImage', 'brochure'];
const isCleared = (value) => Boolean(value) && !value.url;

// The form sends coordinates: null when the poster removed the map pin. Every
// listing stores coordinates.source by default, so "has a pin" means lat AND lng.
const hasPin = (coordinates) => coordinates?.lat != null && coordinates?.lng != null;

// Approved at least once: now, hidden by a suspension, or before an edit sent
// it back to review. Older listings have no firstApprovedAt.
const wasApprovedOnce = (saved) =>
  Boolean(saved.firstApprovedAt) ||
  [LISTING_STATUS.APPROVED, LISTING_STATUS.SUSPENDED].includes(saved.status) ||
  (saved.reviewHistory ?? []).some((entry) => entry.action === LISTING_STATUS.APPROVED);

const hasValue = (field, value) =>
  field === 'coordinates' ? hasPin(value) : value !== undefined && value !== null && value !== '';

// The changed fields an approved listing may not change: those in
// LOCKED_AFTER_APPROVAL that already had a value.
const lockedChanges = (saved, changed) =>
  wasApprovedOnce(saved)
    ? changed.filter((field) => LOCKED_AFTER_APPROVAL.includes(field) && hasValue(field, saved[field]))
    : [];

const LOCKED_MESSAGE = "Can't be changed after approval. For a different property, post a new listing.";

// Fields that don't apply to the listing's type (bhk on a Plot, FORM-08) are
// ignored, whatever the client sent. Changes `listing` in place.
const dropFieldsNotForType = (listing, propertyType) => {
  for (const field of fieldsNotForType(propertyType)) delete listing[field];
  return listing;
};

// The form sends area.type "" when the poster clears it. It only matters for
// telling an edit changed something; it is never stored.
const dropBlankAreaType = (body) => {
  if (body.area?.type === '') delete body.area.type;
};

// Owners and agents post through the Firebase customer account; each may have
// this many listings waiting for review at once (spam guard).
const MAX_PENDING_CUSTOMER_LISTINGS = 10;

// Throws 429 when this customer already has the most listings waiting for
// review. Used for new listings and for edits that send a listing back to review.
const refuseIfPendingCapReached = async (res, owner) => {
  if (owner.model !== OWNER_MODEL.CUSTOMER) return;
  const pending = await Property.countDocuments({ ...ownerFilter(owner), status: LISTING_STATUS.PENDING });
  if (pending >= MAX_PENDING_CUSTOMER_LISTINGS) {
    res.status(429);
    throw new Error(
      `You already have ${MAX_PENDING_CUSTOMER_LISTINGS} listings waiting for review. ` +
      'Please wait for them to be reviewed before adding or editing more.'
    );
  }
};

// The type a listing is saved with (LISTING_TYPES_FOR: developers sale, owners
// resale or rent, agents any). `requested` is what the client sent, `saved` the
// listing's current type on an edit. Keeping the saved type is never refused, so
// an older listing outside its poster's list (a resale-flagged developer
// listing) can still be edited. Returns the type, or null for one this poster
// may not choose.
const resolveListingType = (listedBy, requested, saved) => {
  const allowed = LISTING_TYPES_FOR[listedBy];
  if (requested === undefined || requested === saved) return saved ?? allowed[0];
  return allowed.includes(requested) ? requested : null;
};

// Responds 400 for a listing type this poster may not choose.
const listingTypeRefused = (res, listedBy) => {
  const reason = `Choose one of: ${LISTING_TYPES_FOR[listedBy].join(', ')}`;
  res.status(400).json({ success: false, message: 'Invalid fields: listingType', errors: { listingType: reason } });
};

// Rentals have no EMI and only rentals have a move-in date; the form hides the
// other one and the API ignores it.
const dropFieldsNotForRent = (body, listingType) => {
  delete body[listingType === LISTING_TYPES.RENT ? 'emiStarts' : 'availableFrom'];
};

// Developer listings always show their exact location, so the opt-in only
// means something for owners and agents.
const dropShowExactLocationForDevelopers = (body, listedBy) => {
  if (listedBy === LISTED_BY.DEVELOPER) delete body.showExactLocation;
};

// ── Retry protection on create (FORM-11) ──
// The form sends a random UUID with a new listing and reuses it if it has to
// send again (double click, timeout). Anything that isn't a UUID string is
// ignored, so no client value other than a plain string reaches the query.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const submissionIdFrom = (body) =>
  typeof body?.submissionId === 'string' && UUID.test(body.submissionId) ? body.submissionId : null;

const findSubmitted = (owner, submissionId) =>
  Property.findOne({ ...ownerFilter(owner), submissionId }).select(MY_LISTINGS_HIDDEN_FIELDS);

// Any duplicate key, not only submissionId: two copies of one listing also
// share a title, and the slug index may be the one Mongo reports first. The
// lookup that follows decides whether it really was a repeat.
const isDuplicateKey = (err) => err?.code === 11000;

// The listing this submission already created, not a second copy
const sendSubmitted = (res, property) =>
  res.status(200).json({
    success: true,
    replayed: true,
    message: 'This listing was already submitted.',
    property,
  });

// Admin-only bookkeeping that the poster's own dashboard doesn't need.
const MY_LISTINGS_HIDDEN_FIELDS = '-reviewHistory -reviewedBy';

/**
 * POST /api/properties/add            [developer]
 * POST /api/customers/listings        [owner / agent]
 *
 * req.listingOwner comes from middleware/listingOwner.js — never from the body.
 */
const addProperty = asyncHandler(async (req, res) => {
  const owner = req.listingOwner;

  // A repeat of a submission that already went through: return that listing.
  // Checked first, so the pending cap below can't refuse a retry of a save
  // that succeeded.
  const submissionId = submissionIdFrom(req.body);
  if (submissionId) {
    const earlier = await findSubmitted(owner, submissionId);
    if (earlier) return sendSubmitted(res, earlier);
  }

  const safeBody = parseListingInput(req, res);
  if (!safeBody) return;
  const consent = takeConsent(safeBody);
  if (!consent) return consentRequired(res);
  dropFieldsNotForType(safeBody, safeBody.propertyType);
  dropBlankAreaType(safeBody);
  const listingType = resolveListingType(owner.listedBy, safeBody.listingType);
  if (!listingType) return listingTypeRefused(res, owner.listedBy);
  safeBody.listingType = listingType;
  dropFieldsNotForRent(safeBody, listingType);
  dropShowExactLocationForDevelopers(safeBody, owner.listedBy);
  if (!meetsListingRules(res, safeBody, owner.listedBy)) return;

  await refuseIfPendingCapReached(res, owner);

  if (!(await mediaIsValid(res, safeBody, owner, null))) return;
  for (const field of CLEARABLE_MEDIA) {
    if (isCleared(safeBody[field])) delete safeBody[field];
  }
  if (safeBody.coordinates === null) delete safeBody.coordinates; // nothing to remove yet

  let property;
  try {
    property = await Property.create({
      ...safeBody,
      consent,
      userId: owner.id,
      ownerModel: owner.model,
      listedBy: owner.listedBy,
      status: LISTING_STATUS.PENDING,
      source: recordSourceOf(req),
      ...(submissionId && { submissionId }),
    });
  } catch (err) {
    // Two copies of one submission arrived together and the other one won
    if (submissionId && isDuplicateKey(err)) {
      const earlier = await findSubmitted(owner, submissionId);
      if (earlier) return sendSubmitted(res, earlier);
    }
    // Field names only — values can be personal data (SEC-14).
    logger.warn('[addProperty] create failed', safeErrorMeta(err));
    throw err;
  }

  res.status(201).json({
    success: true,
    message: 'Property submitted for admin approval.',
    property,
  });
});

/**
 * GET /api/properties/my-properties   [developer]
 * GET /api/customers/listings         [owner / agent]
 *
 * Every status (pending/approved/rejected), newest first. Matching on
 * ownerFilter() — userId AND ownerModel — is what links an account to its
 * listings.
 */
const getMyProperties = asyncHandler(async (req, res) => {
  const properties = await Property.find(ownerFilter(req.listingOwner))
    .select(MY_LISTINGS_HIDDEN_FIELDS)
    .sort({ createdAt: -1 })
    .limit(500)
    .lean();

  res.json(properties);
});

/**
 * PUT /api/properties/update/:id      [developer]
 * PUT /api/customers/listings/:id     [owner / agent]
 *
 * Fetch-then-save (not findOneAndUpdate) so the hooks run:
 *   1. pre('validate') → propertyGroup, geo and projectKey recomputed
 *   2. pre('save')     → slug regenerated if the title changed
 * What an edit does:
 *   - changes nothing (same values)  → nothing is saved and nothing goes back to
 *     review; the response carries `unchanged: true`.
 *   - changes only showExactLocation → saved at once; status and review
 *     fields stay as they were.
 *   - the listing hasn't been reviewed yet → stays pending and keeps its place in
 *     the queue.
 *   - the listing was already reviewed → goes back to 'pending' as a resubmission:
 *     submittedAt is reset (queue position), lastEditedAt and changedFields tell
 *     the admin what to re-check, and the old decision's rejectionReason /
 *     reviewedAt / reviewedBy are cleared (it stays in reviewHistory).
 * listedBy and ownerModel stay as they were when the listing was created.
 */
const STALE_EDIT_MESSAGE =
  'This listing changed while you were editing it (it may have just been reviewed). Reload it and make your changes again.';

// Most field names recorded per edit (there are ~45 editable fields)
const MAX_CHANGED_FIELDS = 50;

// Bumps the version and makes the save apply only if nobody changed the
// listing since it was read: no review (status) and no other edit (version),
// e.g. from a second tab.
const saveOnlyIfUnchangedSinceRead = (property, saved) => {
  const version = currentVersion(saved);
  property.contentVersion = version + 1;
  property.$where = { status: saved.status, contentVersion: versionMatch(version) };
};

// Saves; 409 when the guard above found the listing changed.
const saveOr409 = async (res, property) => {
  try {
    await property.save();
  } catch (err) {
    if (err instanceof mongoose.Error.DocumentNotFoundError) {
      res.status(409);
      throw new Error(STALE_EDIT_MESSAGE, { cause: err });
    }
    throw err;
  }
};

const updateProperty = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    res.status(400);
    throw new Error('Invalid property ID.');
  }

  const owner = req.listingOwner;
  const property = await Property.findOne({ _id: req.params.id, ...ownerFilter(owner) });

  if (!property) {
    res.status(404);
    throw new Error('Property not found or you do not have permission to edit it.');
  }

  const safeBody = parseListingInput(req, res);
  if (!safeBody) return;
  // Not a listing field, so it must not count as a change below
  const consent = takeConsent(safeBody);

  const saved = property.toObject({ virtuals: false, getters: false, transform: false });

  // The version the form opened. If the listing has changed since (an edit
  // from another tab, or a review), saving would overwrite that. Optional, so
  // a form that doesn't send it still works.
  const expectedVersion = readVersion(req.body?.expectedVersion);
  if (expectedVersion !== null && expectedVersion !== currentVersion(saved)) {
    res.status(409);
    throw new Error(STALE_EDIT_MESSAGE);
  }

  // Removing a pin the listing never had changes nothing
  if (safeBody.coordinates === null && !hasPin(saved.coordinates)) delete safeBody.coordinates;
  const propertyType = safeBody.propertyType ?? saved.propertyType;
  dropFieldsNotForType(safeBody, propertyType);
  // Rules follow who posted the listing (older listings without listedBy are
  // developer listings), not who is logged in now.
  const listedBy = saved.listedBy ?? LISTED_BY.DEVELOPER;
  const listingType = resolveListingType(listedBy, safeBody.listingType, saved.listingType);
  if (!listingType) return listingTypeRefused(res, listedBy);
  dropFieldsNotForRent(safeBody, listingType);
  dropShowExactLocationForDevelopers(safeBody, listedBy);
  const changed = changedFields(saved, safeBody);
  dropBlankAreaType(safeBody);

  // Saving without changing anything must not hide a live listing or put it
  // back in the review queue.
  if (!changed.length) {
    res.json({ ...property.toJSON(), unchanged: true });
    return;
  }

  // Only the public-location choice changed. It is the poster's privacy
  // setting, not listing content (address and pin are locked after approval),
  // so it applies at once: no ticks, no review, status and queue untouched.
  // The version still goes up, so a tab opened before the change can't save
  // the old choice back.
  if (changed.length === 1 && changed[0] === 'showExactLocation') {
    property.showExactLocation = safeBody.showExactLocation;
    saveOnlyIfUnchangedSinceRead(property, saved);
    await saveOr409(res, property);
    invalidatePropertyCaches();
    res.json(property);
    return;
  }

  // A change goes back to review, so it needs the ticks again
  if (!consent) return consentRequired(res);

  const locked = lockedChanges(saved, changed);
  if (locked.length) {
    res.status(400).json({
      success: false,
      message: `These can't be changed on an approved listing: ${locked.join(', ')}`,
      errors: Object.fromEntries(locked.map((field) => [field, LOCKED_MESSAGE])),
    });
    return;
  }

  // Checked on the listing as it would be saved, so an edit can't empty a
  // required field either.
  const asSaved = dropFieldsNotForType({ ...saved, ...safeBody, listingType }, propertyType);
  if (!meetsListingRules(res, asSaved, listedBy)) return;

  // An edit puts a reviewed listing back in the queue, so it counts like a new one
  if (property.status !== LISTING_STATUS.PENDING) await refuseIfPendingCapReached(res, owner);

  if (!(await mediaIsValid(res, safeBody, owner, saved))) return;

  // Reviewed before: this edit is a resubmission. (Rejected/approved/suspended,
  // or a pending listing that still carries an earlier decision.)
  const wasReviewed =
    property.status !== LISTING_STATUS.PENDING ||
    Boolean(property.reviewedAt) ||
    (property.reviewHistory?.length ?? 0) > 0;

  Object.assign(property, safeBody);
  property.consent = consent;
  for (const field of CLEARABLE_MEDIA) {
    if (isCleared(safeBody[field])) property[field] = undefined;
  }
  // Pin removed: clear geo as well. The model only recomputes geo from a pin,
  // so it would otherwise keep the old point and still show up in map searches.
  if (safeBody.coordinates === null) {
    property.coordinates = undefined;
    property.geo = undefined;
  }
  // A new type: clear what the old one had that this one doesn't (a Flat's bhk
  // when it becomes a Plot). Older listings that already carry such a value
  // keep it until their type changes.
  if (propertyType !== saved.propertyType) {
    for (const field of fieldsNotForType(propertyType)) property[field] = undefined;
  }
  property.listingType = listingType;
  property[listingType === LISTING_TYPES.RENT ? 'emiStarts' : 'availableFrom'] = undefined;
  property.status = LISTING_STATUS.PENDING;
  // Written even when it was already pending: if a review lands between the
  // read above and this save, the edited content must not end up approved.
  property.markModified('status');
  // Our team verified the old content. Marked for the same reason as the status.
  property.set('metadata.moderation.verifiedAt', null);
  property.markModified('metadata.moderation.verifiedAt');
  saveOnlyIfUnchangedSinceRead(property, saved);

  if (wasReviewed) {
    const now = new Date();
    property.submittedAt = now;
    property.lastEditedAt = now;
    property.changedFields = changed.slice(0, MAX_CHANGED_FIELDS);
    // The earlier decision stays in reviewHistory; these described the version
    // that was just edited.
    property.rejectionReason = undefined;
    property.reviewedAt = undefined;
    property.reviewedBy = undefined;
  }

  await saveOr409(res, property);
  invalidatePropertyCaches();

  res.json(property);
});

/**
 * DELETE /api/properties/delete/:id   [developer]
 * DELETE /api/customers/listings/:id  [owner / agent]
 */
const deleteProperty = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    res.status(400);
    throw new Error('Invalid property ID.');
  }

  const property = await Property.findOneAndDelete({
    _id: req.params.id,
    ...ownerFilter(req.listingOwner), // ownership enforced at DB level
  });

  if (!property) {
    res.status(404);
    throw new Error('Property not found or you do not have permission to delete it.');
  }
  invalidatePropertyCaches();

  res.json({ message: 'Property deleted successfully.' });
});

// ─────────────────────────────────────────────
// Exports
// ─────────────────────────────────────────────

export {
  getDevelopers,
  getFilterOptions,
  getPropertiesByType,
  getLocalitiesByCity,
  getFeaturedProperties,
  getRecentProperties,
  getRelatedProperties,
  getProjectUnits,
  getAllApprovedProperties,
  getPropertyById,
  addProperty,
  getMyProperties,
  updateProperty,
  deleteProperty,
};