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

/**
 * Mongo filter for the `city` field, or null if the input is invalid.
 * Exact (anchored, case-insensitive) match, except "Goa": listings are saved
 * as "North Goa" / "South Goa", so the header's single "Goa" choice matches both.
 */
export const buildCityFilter = (value) => {
  const safe = sanitiseSearch(value);
  if (!safe) return null;
  const body = safe.toLowerCase() === 'goa' ? '(?:north |south )?goa' : safe;
  return { $regex: new RegExp(`^${body}$`, 'i') };
};
