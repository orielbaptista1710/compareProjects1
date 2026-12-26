// backend/utils/listingFilters.js
import { SQFT_PER_UNIT, LISTING_TYPES } from '../constants/listingRules.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const POSTED_WITHIN_DAYS = ['1', '7', '30', '90'];
const MAX_VALUES = 20; // most values read from one repeated param

// Imported listings and the listing form word the age differently.
const AGES = {
  'new':  ['New', 'New Property'],
  '0-1':  ['0-1 Year', '0-1 Years'],
  '1-5':  ['1-5 Years', '1-5 Years Old'],
  '5-10': ['5-10 Years', '5-10 Years Old'],
  '10+':  ['10+ Years', '10-15 Years', '15+ Years'],
};

// Imported listings also use these unit names.
export const AREA_UNIT_SQFT = Object.freeze({ ...SQFT_PER_UNIT, sqm: 10.764, sqyd: 9, sqyard: 9 });

// Only plain strings: ?key[$ne]=x arrives as an object and is dropped here.
const strings = (value) =>
  [].concat(value ?? []).filter((v) => typeof v === 'string' && v.trim()).map((v) => v.trim()).slice(0, MAX_VALUES);
const isOn = (value) => value === 'true';

const numberRange = (rawMin, rawMax, lowest = 0) => {
  const range = {};
  const min = typeof rawMin === 'string' ? Number.parseFloat(rawMin) : NaN;
  const max = typeof rawMax === 'string' ? Number.parseFloat(rawMax) : NaN;
  if (Number.isFinite(min) && min >= lowest) range.$gte = min;
  if (Number.isFinite(max) && max >= lowest) range.$lte = max;
  return Object.keys(range).length ? range : null;
};

/**
 * Area picked in one unit, matched against listings saved in any unit. Without a
 * known unit only the number is compared.
 */
export function areaClause({ areaMin, areaMax, areaUnit }) {
  const range = numberRange(areaMin, areaMax);
  if (!range) return null;
  if (typeof areaUnit !== 'string' || !Object.hasOwn(AREA_UNIT_SQFT, areaUnit)) return { 'area.value': range };
  return {
    $or: Object.entries(AREA_UNIT_SQFT).map(([unit, sqft]) => {
      const ratio = AREA_UNIT_SQFT[areaUnit] / sqft;
      return {
        'area.unit': unit,
        'area.value': Object.fromEntries(Object.entries(range).map(([op, n]) => [op, n * ratio])),
      };
    }),
  };
}

/**
 * Filter-panel choices of GET /api/properties that are a plain extra condition, as a
 * list of Mongo clauses. Unknown values are ignored, so an old or edited link still works.
 */
export function extraFilterClauses(q) {
  const clauses = [];

  const bathrooms = strings(q.bathrooms).flatMap((v) => {
    const [, n, plus] = v.match(/^(\d{1,2})(\+)?$/) ?? [];
    return n ? [{ bathrooms: plus ? { $gte: Number(n) } : Number(n) }] : [];
  });
  if (bathrooms.length) clauses.push({ $or: bathrooms });

  const ages = strings(q.age).flatMap((v) => (Object.hasOwn(AGES, v) ? AGES[v] : []));
  if (ages.length) clauses.push({ ageOfProperty: { $in: ages } });

  const developers = strings(q.developer);
  if (developers.length) clauses.push({ developerName: { $in: developers } });

  // Older listings have no listingType; they are new sales.
  if (q.saleType === 'resale') clauses.push({ listingType: LISTING_TYPES.RESALE });
  if (q.saleType === 'new') clauses.push({ listingType: { $in: [LISTING_TYPES.SALE, null] } });

  if (isOn(q.reraApproved)) clauses.push({ reraApproved: true });
  if (isOn(q.featured)) clauses.push({ featured: true });
  if (isOn(q.hasPhotos)) {
    clauses.push({ $or: [{ 'coverImage.url': { $nin: [null, ''] } }, { 'galleryImages.0': { $exists: true } }] });
  }

  if (POSTED_WITHIN_DAYS.includes(q.postedWithin)) {
    clauses.push({ createdAt: { $gte: new Date(Date.now() - Number(q.postedWithin) * DAY_MS) } });
  }

  const floor = numberRange(q.floorMin, q.floorMax, -5); // basements go down to -5
  if (floor) clauses.push({ floor });

  return clauses;
}
