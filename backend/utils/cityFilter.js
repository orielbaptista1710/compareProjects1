// utils/cityFilter.js

/** Escape special regex characters from user input — prevents ReDoS */
const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Validate + sanitise a free-text search string.
 * Returns the escaped string ready for $regex, or null if invalid.
 */
const sanitiseSearch = (value) => {
  if (!value || typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length < 2 || trimmed.length > 100) return null;
  return escapeRegex(trimmed);
};

// One city that listings save under two names: picking either finds both.
const SAME_CITY = [['bangalore', 'bengaluru'], ['gurgaon', 'gurugram']];
/** Every name of a city, given one of them in lower case. */
export const cityNames = (name) => SAME_CITY.find((names) => names.includes(name)) ?? [name];

/**
 * Mongo filter for the `city` field, or null if the input is invalid.
 * Exact (anchored, case-insensitive) match, except "Goa": listings are saved
 * as "North Goa" / "South Goa", so the header's single "Goa" choice matches both,
 * and the renamed cities above.
 */
export const buildCityFilter = (value) => {
  const safe = sanitiseSearch(value);
  if (!safe) return null;
  const name = safe.toLowerCase();
  const body = name === 'goa'
    ? '(?:north |south )?goa'
    : cityNames(name).join('|');
  return { $regex: new RegExp(`^(?:${body})$`, 'i') };
};
