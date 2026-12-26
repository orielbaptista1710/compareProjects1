// "Popular searches" for the hero "describe it" dropdown (ExpandableSearch): small category tabs
// and up to MAX_CHIPS search chips for the navbar city. Renders nothing until there is data.
import { useState } from "react";
import { Link } from "react-router-dom";
import { TrendingUp } from "lucide-react";
import { useCity } from "../../contexts/CityContext";
import { TABS, toHref, usePopularSearches } from "./popularSearchesData";
import "./PopularSearchChips.css";

const MAX_CHIPS = 8;

export default function PopularSearchChips() {
  const { city } = useCity();
  const { data } = usePopularSearches(city);
  const links = data?.links;
  const [selected, setSelected] = useState(null);

  const tabs = TABS.filter((t) => links?.[t.key]?.length);
  if (!tabs.length) return null;
  const active = tabs.find((t) => t.key === selected) ?? tabs[0];
  const activeIndex = tabs.indexOf(active);

  return (
    <div className="psc">
      <div className="psc__head">
        <p className="psc__label" id="psc-label">
          <TrendingUp size={16} aria-hidden="true" />
          Popular searches{data.city && ` in ${data.city}`}
        </p>
        {tabs.length > 1 && (
          // Same look as the Buy / Rent / Projects switch: equal-width tabs, sliding blue pill
          <div
            className="psc__tabs"
            role="group"
            aria-label="Popular search category"
            style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(7.25rem, 1fr))` }}
          >
            <span
              className="psc__tab-indicator"
              aria-hidden="true"
              style={{ transform: `translateX(calc(${activeIndex} * (100% + var(--space-1))))` }}
            />
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                aria-pressed={t.key === active.key}
                className={`psc__tab${t.key === active.key ? " is-active" : ""}`}
                // mousedown would blur the input and close the dropdown before the click lands
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setSelected(t.key)}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}
      </div>
      <ul key={active.key} className="psc__chips" aria-labelledby="psc-label">
        {links[active.key].slice(0, MAX_CHIPS).map((link) => (
          <li key={link.label}>
            <Link to={toHref(link.params)} className="psc__chip">
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
