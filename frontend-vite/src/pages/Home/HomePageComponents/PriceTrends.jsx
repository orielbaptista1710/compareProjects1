import React, { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import API from "../../../api/api";
import { useCity } from "../../../contexts/CityContext";
import { formatCurrency, formatIndianNumber } from "../../../utils/formatters";
import PriceTrendCities from "./PriceTrendCities";
import ListingStages from "./ListingStages";
import PriceTrendChart from "./PriceTrendChart";
import { formatChange, percentChange } from "./priceTrendMath";
import "./PriceTrends.css";

// The navbar offers "Goa"; the price data splits it into North and South.
const CITY_ALIASES = { Goa: "North Goa" };

// Biggest cities get a tab; the rest are in the "More cities" list.
const TAB_COUNT = 4;

const isUsable = (c) => typeof c?.city === "string" && Array.isArray(c.series) && c.series.length > 1;

const fetchPriceTrends = async () => {
  const res = await API.get("/api/price-trends");
  if (!res?.data?.success) throw new Error("Price trends unavailable");
  return (Array.isArray(res.data.data) ? res.data.data : []).filter(isUsable);
};

// True once the section is close to the screen, so visitors who never scroll
// this far don't download the data.
const useNearScreen = () => {
  const ref = useRef(null);
  const [near, setNear] = useState(() => typeof IntersectionObserver === "undefined");

  useEffect(() => {
    if (near || !ref.current) return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => entry.isIntersecting && setNear(true),
      { rootMargin: "400px" }
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [near]);

  return [ref, near];
};

// Home "Market analytics": price trend card (median price per sq ft by year) and
// listings by stage, both for the same city. Follows the navbar city
// until the visitor picks another one here; changing the navbar city resets it.
const PriceTrends = () => {
  const { city: navCity } = useCity();
  const [picked, setPicked] = useState({ navCity: null, city: null });
  const [year, setYear] = useState(null); // null = latest
  const [ref, near] = useNearScreen();

  const { data: cities = [], isPending } = useQuery({
    queryKey: ["price-trends"],
    queryFn: fetchPriceTrends,
    staleTime: 60 * 60_000, // matches the server-side cache TTL
    enabled: near,
  });

  const wanted = picked.navCity === navCity ? picked.city : CITY_ALIASES[navCity] ?? navCity;
  const trend = cities.find((c) => c.city === wanted) ?? cities[0];

  // Optional section: no data or a failed request just hides it.
  if (!isPending && !trend) return null;

  const first = trend?.series[0];
  const last = trend?.series.at(-1);
  const activeYear = year ?? last?.year;

  return (
    <section ref={ref} className="market" aria-labelledby="market-heading" aria-busy={isPending}>
      <div className="market__head">
        <div>
          <h2 id="market-heading" className="market__title">Market analytics</h2>
          <p className="market__subtitle">Prices and listings, city by city</p>
        </div>
        {trend && (
          <PriceTrendCities
            tabs={cities.slice(0, TAB_COUNT).map((c) => c.city)}
            others={cities.slice(TAB_COUNT).map((c) => c.city)}
            active={trend.city}
            onPick={(city) => setPicked({ navCity, city })}
          />
        )}
      </div>

      <div className="market__grid">
        <div className="price-trends">
          <div className="price-trends__head">
            <div className="price-trends__intro">
              <h3 className="price-trends__title">Price trends{trend && ` in ${trend.city}`}</h3>
              {trend && (
                <p className="price-trends__note">
                  Median price per sq ft across {formatIndianNumber(trend.projects)} projects. Estimates for guidance only, not a valuation.
                </p>
              )}
            </div>

            {trend && (
              <p className="price-trends__growth">
                {formatChange(percentChange(first.pricePerSqft, last.pricePerSqft))}
                <span>since {first.year}</span>
              </p>
            )}
          </div>

          <div className="price-trends__plot">
            {trend && (
              <>
                <div className="price-trends__chart" aria-hidden="true">
                  <PriceTrendChart series={trend.series} activeYear={activeYear} />
                </div>
                {/* One full-height button per year: hover, tap and keyboard all select it */}
                <div className="price-trends__years" role="group" aria-label="Year">
                  {trend.series.map((p) => (
                    <button
                      key={p.year}
                      type="button"
                      aria-pressed={p.year === activeYear}
                      aria-label={`${p.year}: ${formatCurrency(p.pricePerSqft)} per sq ft`}
                      onMouseEnter={() => setYear(p.year)}
                      onFocus={() => setYear(p.year)}
                      onClick={() => setYear(p.year)}
                    >
                      <span>{p.year}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
        {trend && <ListingStages city={trend.city} />}
      </div>
    </section>
  );
};

export default React.memo(PriceTrends);
