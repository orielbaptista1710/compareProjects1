// GET /api/geocode/reverse?lat=..&lon=..  ->  { title, address, areas }
//
// Turns a visitor's position into an address with OpenStreetMap Nominatim, the
// same service the mobile app uses. It goes through this server so results are
// cached and Nominatim's usage policy (named client, low volume) is kept.
import asyncHandler from 'express-async-handler';
import { createCache } from '../utils/withCache.js';

const CACHE_TTL_SECONDS = 24 * 60 * 60;
const withGeocodeCache = createCache({ name: 'geocode', maxKeys: 1000 });

// ~10 m, still good for the cache. Coarser (110 m) named the neighbouring
// locality for visitors near a border.
const roundCoord = (n) => Number(n.toFixed(4));

// Shape Nominatim's answer. `areas` lists every city-level name, most specific
// first, because Indian suburbs often come back without `city`.
export const toPlace = ({ address = {}, display_name: displayName = '' }) => {
  const areas = [
    address.city, address.town, address.municipality, address.village,
    address.city_district, address.county, address.state_district, address.state,
  ].filter(Boolean);
  // Mumbai's suburbs often come back as a municipal ward ("R/C Ward"), a name nobody uses
  const title = [
    address.suburb, address.quarter, address.neighbourhood, address.residential, address.road, areas[0],
  ].find((name) => name && !/\b(ward|zone)\b/i.test(name)) ?? '';
  return { title, address: displayName.replace(/,\s*India$/i, ''), areas };
};

// The most frequent value and how often it occurs
const mostCommon = (values) => {
  const counts = new Map();
  for (const value of values) if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0] ?? [];
};

// Near a border Nominatim can name the neighbouring locality: it answers for the
// nearest road, not the point. When most places around the point (from Photon)
// carry another PIN code, use their locality and PIN code instead.
export const correctedByNeighbours = (answer, neighbours) => {
  const { address = {}, display_name: displayName = '' } = answer;
  const [postcode, count] = mostCommon(neighbours.map((place) => place.postcode));
  if (!address.postcode || !postcode || postcode === address.postcode || count <= neighbours.length / 2) return answer;
  const [locality] = mostCommon(neighbours.filter((place) => place.postcode === postcode).map((place) => place.locality));
  if (!locality) return answer;

  const parts = displayName.split(', ')
    .filter((part) => part !== address.suburb && part !== locality && !/\bward\b/i.test(part))
    .map((part) => (part === address.postcode ? postcode : part));
  const cityAt = Math.max(parts.indexOf(address.city_district ?? address.city), 0);
  parts.splice(cityAt, 0, locality);
  return { address: { ...address, suburb: locality, postcode }, display_name: parts.join(', ') };
};

// Nominatim asks clients to name themselves; the contact is optional.
const userAgent = () => {
  const { APP_NAME, CONTACT_EMAIL } = process.env;
  return `${APP_NAME || 'CompareProjects'}/1.0${CONTACT_EMAIL ? ` (${CONTACT_EMAIL})` : ''}`;
};

const getJson = async (url, timeoutMs) => {
  const response = await fetch(url, {
    headers: { 'User-Agent': userAgent(), 'Accept-Language': 'en' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}`);
  return response.json();
};

const lookUp = async (lat, lon) => {
  const [answer, neighbours] = await Promise.all([
    getJson(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=18&addressdetails=1`, 6000),
    // Only a cross-check: without it Nominatim's answer stands
    getJson(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lon}&limit=10&radius=0.4&lang=en`, 3000)
      .then(({ features }) => features.map((feature) => feature.properties))
      .catch(() => []),
  ]);
  return toPlace(correctedByNeighbours(answer, neighbours));
};

export const reverseGeocode = asyncHandler(async (req, res) => {
  const lat = Number.parseFloat(req.query.lat);
  const lon = Number.parseFloat(req.query.lon);
  if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) {
    res.status(400);
    throw new Error('Invalid coordinates.');
  }

  const [latR, lonR] = [roundCoord(lat), roundCoord(lon)];
  let place;
  try {
    place = await withGeocodeCache(`${latR},${lonR}`, () => lookUp(latR, lonR), { ttl: CACHE_TTL_SECONDS });
  } catch {
    res.status(502);
    throw new Error("Couldn't look up this location. Please try again.");
  }
  res.json(place);
});
