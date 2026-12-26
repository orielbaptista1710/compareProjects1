// frontend-vite/src/pages/Home/HomePageComponents/BrowseByType.jsx
//
// Home "Browse by property type": a street. Every type is a drawn building
// (TypeBuilding.jsx) standing on one ground line, name underneath, Residential
// and Commercial side by side.
// Each building opens /properties already filtered to that type. Data comes from
// PROPERTY_TYPE_CONFIG (read-only here); the BHK group is skipped.
import React from "react";
import { Link } from "react-router-dom";
import { PROPERTY_TYPE_CONFIG } from "../../../assests/constants/propertyTypeConfig";
import TypeBuilding from "./TypeBuilding";
import "./BrowseByType.css";

const GROUPS = (PROPERTY_TYPE_CONFIG ?? []).filter(
  (group) => group.target === "propertyType" && group.items?.length
);

const BrowseByType = () => {
  if (GROUPS.length === 0) return null;

  return (
    <div className="home-bbt" role="region" aria-labelledby="home-bbt-heading">
      <div className="home-bbt__header">
        <h2 id="home-bbt-heading" className="home-bbt__title">
          Browse by property type
        </h2>
        <p className="home-bbt__subtitle">Residential homes and commercial spaces</p>
      </div>

      <div className="home-bbt__groups">
        {GROUPS.map((group) => (
          <section
            key={group.key}
            className="home-bbt__group"
            aria-labelledby={`home-bbt-${group.key}`}
          >
            <h3 id={`home-bbt-${group.key}`} className="home-bbt__group-label">
              {group.group}
            </h3>
            <ul className="home-bbt__chips">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.value} className="home-bbt__item">
                    <Link
                      to={`/properties?propertyType=${encodeURIComponent(item.value)}`}
                      className="home-bbt__chip"
                    >
                      <span className="home-bbt__icon">
                        <TypeBuilding
                          type={item.value}
                          fallback={Icon && <Icon strokeWidth={1} aria-hidden="true" />}
                        />
                      </span>
                      <span className="home-bbt__name">{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
};

export default React.memo(BrowseByType);
