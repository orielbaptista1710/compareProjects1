// src/pages/Home/HeroSearch/MainSearchBar.jsx
import { useState, useCallback, useContext } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Search, MapPin, Building2 } from "lucide-react";
import ExpandableSearch from "../ExpandableSearch/ExpandableSearch";
import LocationSearchBar from "../LocationSearchBar/LocationSearchBar";
import PropertyTypePills from "../PropertyTypePills/PropertyTypePills";
import { useCity } from "../../../contexts/CityContext";
import { AuthContext } from "../../../contexts/AuthContext";
import { LISTED_BY } from "../../../constants/roles";
import { postPropertyPath } from "../../../utils/postPropertyPath";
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
// Shown in this order (Buy, Rent, Projects); Buy is the default.
const SCOPES = [
  { id: "buy", label: "Buy", params: { intent: "buy" } },
  { id: "rent", label: "Rent", params: { intent: "rent" } },
  { id: "projects", label: "Projects", params: { listedBy: LISTED_BY.DEVELOPER } },
];

export default function MainSearchBar() {
  const navigate = useNavigate();
  const auth = useContext(AuthContext);
  const { setCity } = useCity();

  const [location, setLocation] = useState(null);
  const [pillFilters, setPillFilters] = useState({});
  const [scopeId, setScopeId] = useState("buy");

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
          <div
            className="mainsearch-scopes"
            role="group"
            aria-label="Search scope"
            data-active={SCOPES.findIndex((option) => option.id === scopeId)}
          >
            {/* Blue pill that slides behind the active tab */}
            <span className="mainsearch-scope-indicator" aria-hidden="true" />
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
          <Link to={postPropertyPath(auth?.currentUser)} className="mainsearch-post-link">
            Selling? Post your property free <span aria-hidden="true">→</span>
          </Link>
        </div>

        {/* Structured search — builds a /properties listing query. */}
        <div className="mainsearch-row">
          <div className="mainsearch-field mainsearch-field-location">
            <span className="mainsearch-field-icon" aria-hidden="true"><MapPin size={18} /></span>
            <div className="mainsearch-field-body">
              <span className="mainsearch-field-label">Location</span>
              <LocationSearchBar onSelect={setLocation} onSubmit={handleSearch} placeholder="City, locality or project" />
            </div>
          </div>

          <span className="mainsearch-divider" aria-hidden="true" />

          <div className="mainsearch-field mainsearch-field-type">
            <span className="mainsearch-field-icon" aria-hidden="true"><Building2 size={18} /></span>
            <div className="mainsearch-field-body">
              <span className="mainsearch-field-label">Property type</span>
              <PropertyTypePills valueMap={pillFilters} onChange={handlePillChange} emptyLabel="Any type" />
            </div>
          </div>

          <button type="button" className="mainsearch-btn" onClick={handleSearch}>
            <Search size={20} aria-hidden="true" />
            <span className="mainsearch-btn-label">Search</span>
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