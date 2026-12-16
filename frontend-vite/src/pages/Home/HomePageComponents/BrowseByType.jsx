// frontend-vite/src/pages/Home/HomePageComponents/BrowseByType.jsx
//
// Home carousel of every property type (Residential + Commercial in one row).
// Compact cards: brand-coloured icon, type name centred, group as a caption.
// Each card opens /properties already filtered to that type. Data comes from
// PROPERTY_TYPE_CONFIG (read-only here); the BHK group is skipped.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { PROPERTY_TYPE_CONFIG } from "../../../assests/constants/propertyTypeConfig";
import "./BrowseByType.css";

const TYPES = (PROPERTY_TYPE_CONFIG ?? [])
  .filter((group) => group.target === "propertyType")
  .flatMap((group) => (group.items ?? []).map((item) => ({ ...item, group: group.group })));

const BrowseByType = () => {
  const trackRef = useRef(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  const updateArrows = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    setCanPrev(el.scrollLeft > 1);
    setCanNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
  }, []);

  useEffect(() => {
    updateArrows();
    window.addEventListener("resize", updateArrows);
    return () => window.removeEventListener("resize", updateArrows);
  }, [updateArrows]);

  const scrollByCard = (direction) => {
    const el = trackRef.current;
    if (!el) return;
    const card = el.querySelector(".home-bbt__item");
    const step = card ? card.getBoundingClientRect().width * 2 : el.clientWidth;
    el.scrollBy?.({ left: direction * step, behavior: "smooth" });
  };

  if (TYPES.length === 0) return null;

  return (
    <div className="home-bbt" role="region" aria-labelledby="home-bbt-heading">
      <div className="home-bbt__header">
        <div>
          <h2 id="home-bbt-heading" className="home-bbt__title">
            Browse by property type
          </h2>
          <p className="home-bbt__subtitle">Residential homes and commercial spaces</p>
        </div>

        <div className="home-bbt__controls">
          <button
            type="button"
            className="home-bbt__arrow"
            aria-label="Previous property types"
            onClick={() => scrollByCard(-1)}
            disabled={!canPrev}
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="home-bbt__arrow"
            aria-label="Next property types"
            onClick={() => scrollByCard(1)}
            disabled={!canNext}
          >
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
      </div>

      <ul className="home-bbt__track" ref={trackRef} onScroll={updateArrows}>
        {TYPES.map((item) => {
          const Icon = item.icon;
          return (
            <li key={item.value} className="home-bbt__item">
              <Link
                to={`/properties?propertyType=${encodeURIComponent(item.value)}`}
                className="home-bbt__card"
              >
                {Icon && (
                  <span className="home-bbt__icon">
                    <Icon size={24} aria-hidden="true" />
                  </span>
                )}
                <span className="home-bbt__name">{item.label}</span>
                <span className="home-bbt__group">
                  {item.group}
                  <ArrowRight size={12} aria-hidden="true" className="home-bbt__go" />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export default React.memo(BrowseByType);
