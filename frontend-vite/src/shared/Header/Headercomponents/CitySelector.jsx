//frontend-vite/src/shared/Header/Headercomponents/CitySelector.jsx
import { useState, useRef, useMemo, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";

import { Search, MapPin, ChevronDown } from "lucide-react";
import { TOP_SELECTOR_CITIES } from "../../../database/citySelectorData";
import { useHoverMenu } from "../hooks/useHoverMenu";
import { useCity, DEFAULT_CITY } from "../../../contexts/CityContext";
import "./CitySelector.css";

/**
 * CitySelector component allows users to select a city from a dropdown list,
 * search through cities, or reset the selection.
 * It updates the URL parameters when a city is selected on the properties page.
 */
 export default function CitySelector() {
  const navigate = useNavigate();
  const location = useLocation();

  // Open/close shared with the other header menus: hover on desktop, click/tap
  // toggles, Escape / outside click close it. panelRef is left out on purpose:
  // its auto-placement would shift this dropdown off its trigger.
  const { open, close, toggle, rootRef, rootProps } = useHoverMenu();
  const [search, setSearch] = useState("");
  const inputRef = useRef(null);

  // Context for managing selected city
  const { city, setCity } = useCity();

  /**
   * Centralized city selection handler
   */
  const handleSelectCity = useCallback((selectedCity) => {
    setCity(selectedCity);      // still update context (for non-Properties pages)
    close();
    setSearch("");

    // If already on /properties, push city into URL so the page reacts immediately
    if (location.pathname === "/properties") {
      const params = new URLSearchParams(location.search);
      if (selectedCity) {
        params.set("city", selectedCity);
      } else {
        params.delete("city");
      }
      params.delete("locality"); // stale locality from old city
      navigate(`/properties?${params.toString()}`, { replace: true });
    }
  }, [setCity, navigate, location, close]);

  /**
   * Reset city selection
   */
  const handleResetCity = useCallback(() => {
    handleSelectCity(DEFAULT_CITY);
  }, [handleSelectCity]);

  /**
   * Filter cities based on search
   */
  const filteredCities = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return TOP_SELECTOR_CITIES;

    return TOP_SELECTOR_CITIES.filter(({ name }) =>
      name.toLowerCase().includes(term)
    );
  }, [search]);

  return (
    <div className="city-wrapper" ref={rootRef} {...rootProps}>
      {/* Trigger */}
      <button
        className="city-trigger"
        onClick={() => {
          toggle();
          // Focus the search only on click: on hover it would keep the menu
          // open (useHoverMenu stays open while focus is inside).
          requestAnimationFrame(() => inputRef.current?.focus());
        }}
        aria-expanded={open}
        aria-haspopup="listbox"
      >
        <MapPin size={16} className="city-trigger-pin" aria-hidden="true" />
        <span className="city-trigger-label">{city || DEFAULT_CITY}</span>
        <ChevronDown size={16} className="city-trigger-chevron" aria-hidden="true" />
      </button>

      {/* Dropdown */}
      {open && (
        <div className="city-dropdown" role="listbox">
          {/* Search */}
          <div className="city-search">
            <Search size={16} />
            <input
              type="text"
              placeholder="Select or type your city"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              ref={inputRef}
            />
          </div>

          {/* Actions */}
          {city !== DEFAULT_CITY && (
            <div className="city-actions">
              <button className="reset-btn" onClick={handleResetCity}>
                Reset to {DEFAULT_CITY}
              </button>
            </div>
          )}

          {/* Cities */}
          <p className="city-title">Top cities</p>

          <div className="city-grid">
            {filteredCities.length === 0 ? (
              <p className="no-cities">No cities found</p>
            ) : (
              filteredCities.map(({ name, icon: Icon }) => (
                <button
                  key={name}
                  className="city-item"
                  onClick={() => handleSelectCity(name)}
                  role="option"
                  aria-selected={city === name}
                >
                  <div className="city-icon">
                    <Icon size={24} strokeWidth={1.5} />
                  </div>
                  <span>{name}</span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
