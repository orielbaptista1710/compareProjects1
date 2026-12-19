// src/pages/Home/HeroSearch/MainSearchBar.jsx
import { useState, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import ExpandableSearch from "../ExpandableSearch/ExpandableSearch";
import LocationSearchBar from "../LocationSearchBar/LocationSearchBar";
import PropertyTypePills from "../PropertyTypePills/PropertyTypePills";
import { useCity } from "../../../contexts/CityContext";
import { LISTED_BY } from "../../../constants/roles";
import "./MainSearchBar.css";

const buildQueryString = (params) => {
  const qs = new URLSearchParams(); 
  Object.entries(params).forEach(([key, value]) => {
    if (value == null) return;
    if (Array.isArray(value)) {
      value.forEach((v) => v && qs.append(key, v));
    } else if (String(value).trim() !== "") {
      qs.set(key, value);
    }
  });
  return qs.toString();
};

// Scope choice: these params are the same ones the header's Projects / Buy / Rent
// links send (see SCOPE_KEYS in utils/filters.schema.js). Exactly one is always active.
const SCOPES = [
  { id: "projects", label: "Projects", params: { listedBy: LISTED_BY.DEVELOPER } },
  { id: "buy", label: "Buy", params: { intent: "buy" } },
  { id: "rent", label: "Rent", params: { intent: "rent" } },
];

export default function MainSearchBar() {
  const navigate = useNavigate();
  const { setCity } = useCity();

  const [location, setLocation] = useState(null);
  const [pillFilters, setPillFilters] = useState({});
  const [scopeId, setScopeId] = useState("projects");

  const handlePillChange = useCallback((target, values) => {
    setPillFilters((prev) => ({ ...prev, [target]: values }));
  }, []);

  const scope = SCOPES.find((s) => s.id === scopeId);

  const handleSearch = useCallback(() => {
    const params = { ...pillFilters, ...scope.params };

    if (location?.type === "city") {
      params.city = location.city;
    } else if (location?.type === "locality" || location?.type === "locality-group") {
      params.city = location.city;
      params.locality = location.localities;
    } else if (location?.type === "text" && location.label.trim()) {
      params.search = location.label.trim();
    }

    if (params.city) setCity(params.city);
    navigate(`/properties?${buildQueryString(params)}`);
  }, [location, pillFilters, scope, navigate, setCity]);

  return (
    <div className="mainsearch-bar">
      <div className="mainsearch-card">
        <div className="mainsearch-tabs">
          <div className="mainsearch-scopes" role="group" aria-label="Search scope">
            {SCOPES.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                className="mainsearch-scope"
                aria-pressed={scopeId === id}
                onClick={() => setScopeId(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <Link to="/post-property" className="mainsearch-post-link">
            Selling? Post your property free <span aria-hidden="true">→</span>
          </Link>
        </div>

        {/* Structured search — builds a /properties listing query. */}
        <div className="mainsearch-row">
          <div className="mainsearch-field mainsearch-field-location">
            <span className="mainsearch-field-label">Location</span>
            <LocationSearchBar onSelect={setLocation} onSubmit={handleSearch} />
          </div>

          <span className="mainsearch-divider" aria-hidden="true" />

          <div className="mainsearch-field mainsearch-field-type">
            <span className="mainsearch-field-label">Property type</span>
            <PropertyTypePills valueMap={pillFilters} onChange={handlePillChange} />
          </div>

          <button type="button" className="mainsearch-btn" onClick={handleSearch}>
            <Search size={18} aria-hidden="true" />
            Search
          </button>
        </div>

        <div className="mainsearch-or" aria-hidden="true">
          <span>or describe it</span>
        </div>

        {/* Quick lookup — finds a specific property/project by name and
            navigates straight to it. Follows the Projects / Buy / Rent tab,
            so rentals appear only under Rent. */}
        <ExpandableSearch scopeParams={scope.params} />
      </div>
    </div>
  );
}