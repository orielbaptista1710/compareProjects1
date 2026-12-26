// Data for "Popular searches" in the hero search dropdown (PopularSearchChips.jsx).
import { useQuery } from "@tanstack/react-query";
import API from "../../api/api";

// Display order of the tabs. `key` matches the GET /api/discover/localities
// response; a tab only shows when its list has links.
export const TABS = [
  { key: "residential", label: "Residential" },
  { key: "commercial",  label: "Commercial" },
  { key: "retail",      label: "Retail" },
  { key: "industrial",  label: "Industrial" },
  { key: "plot",        label: "Plots" },
];

const isLink = (l) => typeof l?.label === "string" && l.params && typeof l.params === "object";

// Keeps only well-formed { label, params } links, so an older backend that still
// sends plain locality strings (frontend and backend deploy separately) just
// hides the section instead of rendering broken links.
// `city` is null when the links cover all of India (that city has no listings).
const fetchPopularSearches = async (city) => {
  const res = await API.get("/api/discover/localities", { params: { city } });
  if (!res?.data?.success) throw new Error("Popular searches unavailable");
  const raw = res.data.data ?? {};
  return {
    city: typeof res.data.city === "string" ? res.data.city : null,
    links: Object.fromEntries(
      TABS.map(({ key }) => [key, (Array.isArray(raw[key]) ? raw[key] : []).filter(isLink)])
    ),
  };
};

// Array values become repeated keys (?propertyType=A&propertyType=B), which is
// what /api/properties and filters.schema.js (getAll) read. URLSearchParams on
// a plain object would join them as "A,B" instead.
export const toHref = (params) => {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    for (const item of [].concat(value)) qs.append(key, String(item));
  }
  return `/properties?${qs}`;
};

export const usePopularSearches = (city) =>
  useQuery({
    queryKey: ["popular-searches", city],
    queryFn: () => fetchPopularSearches(city),
    staleTime: 5 * 60_000, // matches the server-side cache TTL
  });
