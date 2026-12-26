import { TOP_SELECTOR_CITIES } from "../database/citySelectorData";

// Longest first, so "Navi Mumbai" isn't taken for "Mumbai"
const CITIES = TOP_SELECTOR_CITIES.map(({ name }) => name).sort((a, b) => b.length - a.length);

// Other names the map service uses, and the city our listings are saved under
const ALIASES = [
  [/bengaluru/i, "Bangalore"],
  [/gautam buddha nagar/i, "Noida"],
  [/pimpri/i, "Pune"],
  [/vasai|virar|mira[- ]bhayand[ae]r/i, "Mumbai"],
];

// The first city we offer among a place's area names (most specific first),
// e.g. "Mumbai Suburban" -> "Mumbai". Null when we don't cover the place.
export const matchCity = (areas = []) => {
  for (const area of areas) {
    const found =
      CITIES.find((city) => new RegExp(`\\b${city}\\b`, "i").test(area)) ??
      ALIASES.find(([pattern]) => pattern.test(area))?.[1];
    if (found) return found;
  }
  return null;
};
