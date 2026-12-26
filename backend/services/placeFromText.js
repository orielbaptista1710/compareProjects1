// backend/services/placeFromText.js
import Property from "../models/Property.js";
import { createCache } from "../utils/withCache.js";
import { cityNames } from "../utils/cityFilter.js";
import { buildSearchIntent, sanitiseQuery } from "./searchService.js";

const MAX_PLACES = 10_000; // city + locality pairs read into memory
const MAX_PLACE_WORDS = 5;
const PLACE_WORD = /^(?:in|near|at|around)$/;

const withPlacesCache = createCache({ name: "places", maxKeys: 1 });
const nameOf = (words) => words.join(" ").replace(/,/g, "").trim();
const low = (name) => name.trim().toLowerCase().replace(/\s+/g, " ");

// Known places by lower-case name, most listings first.
// cities: name -> city. areas: name -> [{ area, city }], one entry per city.
const loadPlaces = () =>
  withPlacesCache(
    "all",
    async () => {
      const found = await Property.aggregate([
        { $match: { status: "approved" } },
        { $group: { _id: { city: "$city", locality: "$locality" }, n: { $sum: 1 } } },
        { $sort: { n: -1, "_id.city": 1, "_id.locality": 1 } },
        { $limit: MAX_PLACES },
      ]);
      const cities = new Map([["goa", "Goa"]]); // saved as North Goa / South Goa, see cityFilter.js
      const areas = new Map();
      for (const { _id: { city, locality } } of found) {
        if (!city) continue;
        // A renamed city is one city, under whichever name has the most listings.
        for (const name of cityNames(low(city))) if (!cities.has(name)) cities.set(name, city.trim());
        if (!locality) continue;
        const inCities = areas.get(low(locality)) ?? [];
        const own = cities.get(low(city));
        if (!inCities.some((a) => a.city === own)) inCities.push({ area: locality.trim(), city: own });
        areas.set(low(locality), inCities);
      }
      return { cities, areas };
    },
    { ttl: 300 }
  );

/**
 * Finds the place named in a typed search ("2 bhk in pune", "Baner", "pune flats").
 *
 * Returns { city, area, cities, text, rest }:
 * - city: the one city meant, or null. area: the area named, or "".
 * - cities: every city that has that area, when there is more than one (city is then null).
 * - text: the words left once the city is taken out (a named area stays in).
 * - rest: the same without the area.
 *
 * A place counts after in / near / at / around, at the end of the text, as the whole text, or at
 * the start when only filter words follow, so a project like "Goa Residency" stays a name.
 */
export async function placeFromText(raw) {
  const query = typeof raw === "string" ? sanitiseQuery(raw).replace(/\s+/g, " ") : "";
  const none = { city: null, area: "", cities: [], text: query, rest: query };
  if (query.length < 2) return none;

  const { cities, areas } = await loadPlaces();
  const words = query.split(" ");

  // The longest known name that stands where a place can. `areaNeedsWord`: an area name can also
  // be an ordinary word, so on its own at the end it isn't enough.
  const find = (list, names, areaNeedsWord) => {
    for (let size = Math.min(MAX_PLACE_WORDS, list.length); size > 0; size -= 1) {
      for (let at = list.length - size; at >= 0; at -= 1) {
        const hit = names.get(low(nameOf(list.slice(at, at + size))));
        if (!hit) continue;
        const led = at > 0 && PLACE_WORD.test(list[at - 1].toLowerCase());
        const before = list.slice(0, led ? at - 1 : at);
        const after = list.slice(at + size);
        const whole = !before.length && !after.length;
        const starts = !before.length && !buildSearchIntent(after.join(" ")).textQuery;
        if (led || whole || (!areaNeedsWord && !after.length) || starts) return { hit, before, own: list.slice(at, at + size), after };
      }
    }
    return null;
  };
  const join = (...parts) => parts.flat().join(" ").replace(/^[\s,]+|[\s,]+$/g, "");

  const inCity = find(words, cities, false);
  if (inCity) {
    const text = join(inCity.before, inCity.after);
    return { city: inCity.hit, area: "", cities: [], text, rest: text };
  }
  const inArea = find(words, areas, true);
  if (inArea) {
    const found = inArea.hit;
    return {
      city: found.length === 1 ? found[0].city : null,
      area: found[0].area,
      cities: found.length > 1 ? found.map((a) => a.city) : [],
      text: join(inArea.before, inArea.own, inArea.after),
      rest: join(inArea.before, inArea.after),
    };
  }
  return none;
}
