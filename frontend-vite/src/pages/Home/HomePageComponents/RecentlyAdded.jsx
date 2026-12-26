// Home "New launch projects in {city}" (heading only: the data is still the 3
// newest approved listings of any kind). Intro column (title, subtitle, arrows,
// "View all") beside tall photo cards: name and place on the photo, and a
// details sheet (price, facts, Compare, "View details") that slides up on hover/focus. Shortlist heart on the photo.
// The arrows scroll the row and only show when it overflows (tablets, phones).
// Keeps the "recent-properties" query key and limit: HomeShortlist reads
// this cache for its recommendations.
import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, MapPin, Scale } from "lucide-react";

import API from "../../../api/api";
import { useCity } from "../../../contexts/CityContext";
import { bhkLabel, formatCurrencyShort, formatAreaText } from "../../../utils/formatters";
import { getOptimizedPropertyImage, fallbackImg } from "../../../utils/propertyHelpers";

import useCompareToggle from "../../../hooks/useCompareToggle";
import CardHeart from "./CardHeart";

import "./RecentlyAdded.css";

const LIMIT = 3;

const RecentlyAdded = () => {
  const navigate = useNavigate();
  const { city } = useCity();
  const { compareIds, toggleCompare } = useCompareToggle();

  const {
    data: properties = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["recent-properties", city ?? "all"],
    queryFn: async () => {
      const params = new URLSearchParams();
      params.append("limit", LIMIT);
      if (city) params.append("city", city);

      const res = await API.get(`/api/properties/recent?${params.toString()}`);
      return Array.isArray(res.data) ? res.data : [];
    },
    staleTime: 5 * 60 * 1000,
  });

  const trackRef = useRef(null);
  const [edges, setEdges] = useState({ start: true, end: true });

  const updateEdges = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const start = el.scrollLeft <= 1;
    const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1;
    // Same values: keep the old object, or this re-renders forever while loading
    // (the effect below runs again because `properties` is a new [] each render).
    setEdges((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
  }, []);

  useEffect(() => {
    updateEdges();
    window.addEventListener("resize", updateEdges);
    return () => window.removeEventListener("resize", updateEdges);
  }, [updateEdges, properties, isLoading]);

  const scrollByCard = (dir) => {
    const el = trackRef.current;
    const card = el?.querySelector(".ra-card");
    if (!card) return;
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: dir * (card.offsetWidth + gap), behavior: reduce ? "auto" : "smooth" });
  };

  const overflows = !(edges.start && edges.end);

  if (isError || (!isLoading && properties.length === 0)) return null;

  const allHref = city ? `/properties?city=${encodeURIComponent(city)}` : "/properties";

  return (
    <section className="ra-section" aria-labelledby="ra-heading" aria-busy={isLoading}>
      <div className="ra-intro">
        <span className="ra-accent" aria-hidden="true" />
        <h2 id="ra-heading" className="ra-title">
          New launch projects{city && <> in <span className="ra-title-city">{city}</span></>}
        </h2>
        <p className="ra-subtitle">The newest listings, fresh on CompareProjects.</p>

        <div className="ra-controls">
          {overflows && (
            <>
              <button
                type="button"
                className="ra-nav"
                onClick={() => scrollByCard(-1)}
                disabled={edges.start}
                aria-label="Previous projects"
              >
                <ArrowLeft size={20} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="ra-nav ra-nav--next"
                onClick={() => scrollByCard(1)}
                disabled={edges.end}
                aria-label="Next projects"
              >
                <ArrowRight size={20} aria-hidden="true" />
              </button>
            </>
          )}
          <button type="button" className="ra-all" onClick={() => navigate(allHref)}>
            View all
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
      </div>

      <ul className="ra-cards" ref={trackRef} onScroll={updateEdges}>
        {isLoading
          ? Array.from({ length: LIMIT }, (_, i) => (
              <li key={i} className="ra-card ra-card--skeleton" aria-hidden="true">
                <div className="ra-skeleton-text">
                  <span className="ra-skeleton-line" />
                  <span className="ra-skeleton-line ra-skeleton-line--short" />
                </div>
              </li>
            ))
          : properties.map((property) => {
              const name = property.projectName || property.title || "Untitled property";
              const place = [property.locality, property.city].filter(Boolean).join(", ");
              const facts = [
                bhkLabel(property.bhk, property.propertyType),
                property.propertyType,
                formatAreaText(property.area),
              ].filter(Boolean);
              const compared = compareIds.has(property._id);
              const open = () => navigate(`/property/${property._id}`);

              return (
                // Mouse/touch shortcut only: keyboard users reach "View details" below
                <li key={property._id} className="ra-card" onClick={open}>
                  <img
                    className="ra-img"
                    src={getOptimizedPropertyImage(property, { width: 600, height: 800 })}
                    alt={name}
                    loading="lazy"
                    decoding="async"
                    onError={(e) => {
                      e.currentTarget.src = fallbackImg;
                    }}
                  />
                  {property.possessionStatus && (
                    <span className="ra-status">{property.possessionStatus}</span>
                  )}
                  <CardHeart propertyId={property._id} name={name} />

                  <div className="ra-caption">
                    <h3 className="ra-name">{name}</h3>
                    {place && <p className="ra-place">{place}</p>}
                  </div>

                  {/* Details sheet: slides up over the photo on hover / keyboard focus */}
                  <div className="ra-sheet">
                    {property.price ? (
                      <p className="ra-price">{formatCurrencyShort(property.price)}</p>
                    ) : null}
                    <p className="ra-sheet-name">{name}</p>
                    {place && (
                      <p className="ra-sheet-place">
                        <MapPin size={14} aria-hidden="true" />
                        {place}
                      </p>
                    )}

                    {facts.length > 0 && (
                      <ul className="ra-facts" aria-label="Key facts">
                        {facts.map((fact) => (
                          <li key={fact} className="ra-fact">
                            {fact}
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="ra-actions">
                      <button
                        type="button"
                        className="ra-view ra-compare"
                        onClick={(e) => {
                          e.stopPropagation(); // not the card's click
                          toggleCompare(property);
                        }}
                        aria-label={compared ? `Remove ${name} from compare` : `Compare ${name}`}
                      >
                        {compared ? <Check size={14} aria-hidden="true" /> : <Scale size={14} aria-hidden="true" />}
                        {compared ? "Added" : "Compare"}
                      </button>
                      <button
                        type="button"
                        className="ra-view"
                        onClick={(e) => {
                          e.stopPropagation(); // not the card's click as well
                          open();
                        }}
                        aria-label={`View details for ${name}`}
                      >
                        View details
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
      </ul>
    </section>
  );
};

export default RecentlyAdded;
