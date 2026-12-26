import React, { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, MapPin, Pause, Play, Plus, ShieldCheck, Star } from "lucide-react";

import CardHeart from "./CardHeart";
import "./DiscoverFeaturedProjects.css";

import API from "../../../api/api";
import { useCity } from "../../../contexts/CityContext";
import { useCompare } from "../../../contexts/CompareContext";
import { MAX_COMPARE } from "../../../hooks/useCompareList";

import { getOptimizedPropertyImage, fallbackImg } from "../../../utils/propertyHelpers";
import {
  formatCurrency,
  formatCurrencyShort,
  formatAreaText,
  safeText,
} from "../../../utils/formatters";

// Home "Featured projects": a light section header (title with city, "Explore all"
// link) over an endless one-row carousel of photo cards, 3 in view on desktop.
// It moves by itself, by the header arrows or by a swipe. Hovering or focusing a card slides a white details sheet up over it
// (area, possession, price/sqft, Compare and "View property"). Enter/Space opens the sheet, Escape
// closes it, a click opens the property.
const MAX_CARDS = 9;
const SLIDE_EVERY_MS = 4000;
const SLIDE_MS = 1200;

const prefersReducedMotion = () =>
  Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

const DiscoverFeaturedProjects = () => {
  const { city, setCity } = useCity();
  const { addToCompare, compareList } = useCompare();

  const [hoveredId, setHoveredId] = useState(null);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);

  const navigate = useNavigate();
  const location = useLocation();

  // This is component-specific display logic, so it is reasonable
  // to keep it here rather than adding it to the global formatters file.
  const truncate = (text, max = 100) =>
    text?.length > max ? `${text.slice(0, max)}…` : text;

  /*
   * Fetch featured projects whenever the selected city changes.
   *
   * The ignore flag prevents state updates if the component unmounts
   * before the request finishes.
   */
  useEffect(() => {
    let ignore = false;

    const fetchFeatured = async () => {
      try {
        setLoading(true);

        const endpoint = `/api/properties/featured?limit=${MAX_CARDS}${
          city ? `&city=${encodeURIComponent(city)}` : ""
        }`;

        const { data } = await API.get(endpoint);

        if (!ignore) {
          const list = Array.isArray(data)
            ? data
            : data?.properties || data?.data || [];
          setProjects(list.slice(0, MAX_CARDS));
        }
      } catch (err) {
        console.error("Failed to fetch featured projects:", err);

        if (!ignore) {
          setProjects([]);
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    };

    fetchFeatured();

    return () => {
      ignore = true;
    };
  }, [city]);

  /*
   * Synchronize the city in the URL with CityContext.
   *
   * This allows a URL such as:
   * /?city=Mumbai
   *
   * to update the selected city.
   */
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const urlCity = params.get("city");

    if (urlCity && urlCity !== city) {
      setCity(urlCity);
    }
  }, [location.search, city, setCity]);

  // Endless one-row carousel. `offset` is the project shown first: before each
  // slide the cards already passed move to the end, so it never has to rewind.
  const sectionRef = useRef(null);
  const trackRef = useRef(null);
  const frame = useRef(0);
  const lastTouched = useRef(-Infinity);
  const [offset, setOffset] = useState(0);
  const [overflows, setOverflows] = useState(false);
  const [playing, setPlaying] = useState(() => !prefersReducedMotion());

  const count = projects.length;
  const ordered = projects.map((_, i) => projects[(i + offset) % count]);

  const checkOverflow = useCallback(() => {
    const el = trackRef.current;
    if (el) setOverflows(el.scrollWidth > el.clientWidth + 1);
  }, []);

  useEffect(() => {
    checkOverflow();
    window.addEventListener("resize", checkOverflow);
    return () => window.removeEventListener("resize", checkOverflow);
  }, [checkOverflow, projects, loading]);

  const stopSlide = useCallback(() => {
    cancelAnimationFrame(frame.current);
    if (trackRef.current) trackRef.current.style.scrollSnapType = "";
  }, []);

  useEffect(() => stopSlide, [stopSlide]);

  // Slide by one card: 1 = next, -1 = previous
  const slide = useCallback((direction) => {
    const el = trackRef.current;
    if (!el || count < 2) return;
    cancelAnimationFrame(frame.current);
    el.style.scrollSnapType = "none"; // snapping fights the frame-by-frame scroll

    const step = el.children[1].offsetLeft - el.children[0].offsetLeft || 1;
    const passed = Math.floor(el.scrollLeft / step + 0.01);
    const rest = Math.max(0, el.scrollLeft - passed * step);
    const back = direction < 0 ? 1 : 0;
    flushSync(() => setOffset((o) => (((o + passed - back) % count) + count) % count));

    const from = rest + back * step;
    const to = (Math.round(rest / step) + (back ? 0 : 1)) * step;
    el.scrollLeft = from;
    if (prefersReducedMotion()) {
      el.scrollLeft = to;
      stopSlide();
      return;
    }

    let start;
    const tick = (now) => {
      start ??= now;
      const t = Math.min((now - start) / SLIDE_MS, 1);
      const eased = (1 - Math.cos(Math.PI * t)) / 2;
      el.scrollLeft = from + (to - from) * eased;
      if (t < 1) frame.current = requestAnimationFrame(tick);
      else stopSlide();
    };
    frame.current = requestAnimationFrame(tick);
  }, [count, stopSlide]);

  // Move on by itself, except while someone is using or can't see the section
  useEffect(() => {
    if (!playing || !overflows) return undefined;
    const timer = setInterval(() => {
      const section = sectionRef.current;
      if (!section || document.hidden) return;
      const { top, bottom } = section.getBoundingClientRect();
      const offScreen = bottom < 0 || top > window.innerHeight;
      const hovered = window.matchMedia("(hover: hover)").matches && section.matches(":hover");
      const justTouched = performance.now() - lastTouched.current < SLIDE_EVERY_MS;
      if (offScreen || hovered || justTouched || section.querySelector(":focus-visible")) return;
      slide(1);
    }, SLIDE_EVERY_MS);
    return () => clearInterval(timer);
  }, [playing, overflows, slide]);

  const handleTouch = (e) => {
    lastTouched.current = e.timeStamp;
    stopSlide();
  };

  const handleKeyDown = (e, propertyId) => {
    // Enter/Space on a button inside the card must press that button
    if (e.target !== e.currentTarget && e.key !== "Escape") return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setHoveredId(propertyId);
    } else if (e.key === "Escape") {
      setHoveredId(null);
    }
  };

  const handleCardClick = (propertyId) => {
    navigate(`/property/${propertyId}`);
  };

  /*
   * Nothing is rendered while loading or when there are no featured
   * projects available.
   */
  if (loading || projects.length === 0) {
    return null;
  }

  const allHref = city ? `/properties?city=${encodeURIComponent(city)}` : "/properties";

  return (
    <section ref={sectionRef} className="dfp-section" aria-labelledby="dfp-heading">
      <div className="dfp-header">
        <div>
          <h2 id="dfp-heading" className="dfp-heading">
            {city ? (
              <>
                Handpicked projects in <span className="dfp-heading-city">{city}</span>
              </>
            ) : (
              "Premium properties, handpicked for you"
            )}
          </h2>
          <p className="dfp-subtext">
            Exclusive residential and commercial projects from India&apos;s most trusted developers.
          </p>
        </div>

        <div className="dfp-controls">
          {overflows && (
            <div className="dfp-arrows">
              <button
                type="button"
                className="dfp-arrow"
                aria-label={playing ? "Pause automatic sliding" : "Start automatic sliding"}
                onClick={() => setPlaying((p) => !p)}
              >
                {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
              </button>
              <button
                type="button"
                className="dfp-arrow"
                aria-label="Previous featured projects"
                onClick={() => slide(-1)}
              >
                <ArrowLeft size={18} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="dfp-arrow"
                aria-label="Next featured projects"
                onClick={() => slide(1)}
              >
                <ArrowRight size={18} aria-hidden="true" />
              </button>
            </div>
          )}
          <button
            type="button"
            className="dfp-cta"
            onClick={() => navigate(allHref)}
            aria-label="View all featured projects"
          >
            Explore all projects
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div
        className="dfp-cards"
        role="list"
        aria-label="Featured property cards"
        ref={trackRef}
        onPointerDown={handleTouch}
        onWheel={handleTouch}
      >
        {ordered.map((property) => {
          const title = safeText(property.title, "Untitled Property");
          const price = formatCurrencyShort(property.price);
          const area = formatAreaText(property.area) || "On request";
          const pricePerSqft = property.pricePerSqft
            ? formatCurrency(property.pricePerSqft)
            : "Market price";
          const locality = safeText(property.locality, "Location on request");
          const propertyCity = safeText(property.city, "");
          const place = `${locality}${propertyCity ? `, ${propertyCity}` : ""}`;
          const isOpen = hoveredId === property._id;
          // addToCompare silently refuses duplicates and a full list, so the
          // button shows that state instead of a click that does nothing
          const inCompare = Boolean(compareList?.some((p) => p._id === property._id));
          const compareFull = !inCompare && (compareList?.length ?? 0) >= MAX_COMPARE;
          const imageUrl = getOptimizedPropertyImage(property, { width: 800, height: 450 });

          // Most useful first: the hover sheet shows the first three (see CSS)
          const facts = [
            ["Area", area],
            ["Possession", safeText(property.possessionStatus, "TBA")],
            ["Price / sqft", pricePerSqft],
            ["Developer", safeText(property.developerName, "Reputed Developer")],
            ["Type", safeText(property.propertyType, "Residential")],
            ["RERA", property.reraNumber ? "Approved" : "Applied"],
          ];

          return (
            <article
              key={property._id}
              className={`dfp-card${isOpen ? " is-open" : ""}`}
              role="listitem"
              tabIndex={0}
              onMouseEnter={() => setHoveredId(property._id)}
              onMouseLeave={() => setHoveredId(null)}
              onFocus={() => setHoveredId(property._id)}
              onBlur={(e) => {
                // keep the sheet open while focus moves to its own button
                if (!e.currentTarget.contains(e.relatedTarget)) setHoveredId(null);
              }}
              onKeyDown={(e) => handleKeyDown(e, property._id)}
              onClick={() => handleCardClick(property._id)}
              aria-label={`${title} in ${place}`}
            >
              <img
                className="dfp-card-img"
                src={imageUrl}
                alt={`${title} property view`}
                loading="lazy"
                decoding="async"
                onError={(e) => {
                  e.currentTarget.src = fallbackImg;
                }}
              />

              <div className="dfp-card-tags" aria-hidden="true">
                <span className="dfp-tag dfp-tag--featured">
                  <Star size={12} aria-hidden="true" />
                  Featured
                </span>
                <span className={`dfp-tag${property.reraNumber ? " dfp-tag--rera" : ""}`}>
                  {property.reraNumber && <ShieldCheck size={12} aria-hidden="true" />}
                  {property.reraNumber ? "RERA approved" : "RERA applied"}
                </span>
              </div>

              <CardHeart propertyId={property._id} name={title} />

              {/* Name, place and price on the light fade at the left of the photo */}
              <div className="dfp-card-overlay" aria-hidden="true">
                <span className="dfp-card-location">
                  <MapPin size={14} aria-hidden="true" />
                  {place}
                </span>
                <h3 className="dfp-card-title">{title}</h3>
                <p className="dfp-card-price">
                  {property.bhk ? `${property.bhk} BHK · ` : ""}
                  From <strong>{price}</strong>
                </p>
                <span className="dfp-card-arrow">
                  <ArrowRight size={18} aria-hidden="true" />
                </span>
              </div>

              {/* Details sheet: slides up over the photo on hover / focus */}
              <div
                className={`dfp-glance${isOpen ? " dfp-glance--active" : ""}`}
                role="region"
                aria-label="Property details"
                aria-hidden={!isOpen}
              >
                <div className="dfp-glance-header">
                  <div className="dfp-glance-heading">
                    <span className="dfp-glance-title">{title}</span>
                    <span className="dfp-glance-sub">
                      <MapPin size={12} aria-hidden="true" />
                      {place}
                    </span>
                  </div>
                  <span className="dfp-glance-price">{price}</span>
                </div>

                <dl className="dfp-glance-grid">
                  {facts.map(([label, value]) => (
                    <div key={label} className="dfp-glance-item">
                      <dt className="dfp-glance-label">{label}</dt>
                      <dd className="dfp-glance-value">{value}</dd>
                    </div>
                  ))}
                </dl>

                {property.description && (
                  <p className="dfp-glance-desc">{truncate(property.description, 100)}</p>
                )}

                <div className="dfp-glance-actions">
                  <button
                    type="button"
                    className="dfp-glance-compare"
                    tabIndex={isOpen ? 0 : -1}
                    aria-disabled={inCompare || compareFull}
                    title={
                      compareFull
                        ? `You can compare up to ${MAX_COMPARE} properties. Remove one first.`
                        : undefined
                    }
                    onClick={(e) => {
                      e.stopPropagation(); // not the card's click
                      if (inCompare) return;
                      addToCompare(property); // says so when the list is full
                    }}
                  >
                    {inCompare ? <Check size={14} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
                    {inCompare ? "Added" : compareFull ? `Full (${MAX_COMPARE})` : "Compare"}
                  </button>

                  <button
                    type="button"
                    className="dfp-glance-cta"
                    tabIndex={isOpen ? 0 : -1}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCardClick(property._id);
                    }}
                    aria-label={`View details for ${title}`}
                  >
                    View property
                    <ArrowRight size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};

export default React.memo(DiscoverFeaturedProjects);
