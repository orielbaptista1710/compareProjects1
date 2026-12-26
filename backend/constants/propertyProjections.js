// backend/constants/propertyProjections.js
//
// Allowlists of Property fields that public (anonymous) endpoints may return.
// Anything not listed here stays on the server: customer/agent contact details,
// userId, sourceUrl, dataSource, moderation/marketing metadata, review fields.
// A new field added to models/Property.js is private until it's added here.
//
// RULE: every public or customer-facing response that includes address,
// landmarks, mapLink or coordinates must go through
// withoutExactSpotForIndividuals (below). Today:
//   - GET /api/properties, /related/:id, /:id (controllers/propertyController.js)
//   - GET /api/customerActivity/my-activity and PUT /compare
//     (routes/customerActivityRoutes.js, its own COMPARE_PROPERTY_FIELDS)
// Each of those must also select showExactLocation, or an opted-in listing
// stays hidden.

import { LISTED_BY } from './roles.js';

// An owner's or agent's listing is often someone's home, so public endpoints
// show only its city, locality and pincode, never the exact spot. Developer
// projects (and old listings with no listedBy) are public places and keep it.
// An owner or agent can opt in with showExactLocation; only true counts, so a
// missing value (older listings, lean reads) stays hidden.
const EXACT_SPOT_FIELDS = ['address', 'landmarks', 'mapLink', 'coordinates'];
const INDIVIDUAL_POSTERS = new Set([LISTED_BY.OWNER, LISTED_BY.AGENT]);

export const withoutExactSpotForIndividuals = (property) => {
  const listedBy = String(property.listedBy ?? '').trim().toLowerCase();
  if (!INDIVIDUAL_POSTERS.has(listedBy)) return property;
  if (property.showExactLocation === true) return property;
  // A Mongoose document keeps its fields in internals a spread doesn't remove,
  // so work on its plain JSON form.
  const safe = typeof property.toJSON === 'function' ? property.toJSON() : { ...property };
  for (const field of EXACT_SPOT_FIELDS) delete safe[field];
  return safe;
};

// GET /api/properties — listing cards. Also feeds the guest compare tray, which
// stores these list objects, so it must cover what the /compare tabs and
// frontend compareScoring.js read.
export const PUBLIC_LIST_FIELDS = [
  'title slug developerName developerAvatar projectName projectKey featured description createdAt',
  'listedBy', // "Posted by Owner/Agent/Builder" on cards
  'coverImage galleryImages',
  'price emiStarts priceNegotiable propertyType propertyGroup bhk area',
  'possessionStatus reraApproved reraNumber reraDate availableFrom',
  'amenities facilities security',
  'bathrooms balconies parkings floor totalFloors floorLabel wing tower phase',
  'furnishing facing ageOfProperty unitsAvailable',
  'state city locality pincode address landmarks mapLink coordinates showExactLocation',
  'metadata.analytics.popularityScore',
].join(' ');

// GET /api/properties/:id — the property page.
export const PUBLIC_DETAIL_FIELDS = [
  PUBLIC_LIST_FIELDS,
  'long_description sub_locality listingType',
  'floorPlans mediaFiles virtualTours brochure reraQR',
].join(' ');

