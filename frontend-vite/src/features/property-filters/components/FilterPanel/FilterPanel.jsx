// frontend-vite/src/features/property-filters/components/FilterPanel/FilterPanel.jsx
import React, { useId, useState } from "react";
import {
  Filter,
  Search,
  Home,
  Building2,
  BedDouble,
  Layers,
  Compass,
  Car,
  MapPin,
  Clock,
  Maximize2,
  IndianRupee,
  Sparkles,
  Bath,
  HardHat,
  Tag,
  CalendarClock,
  CalendarDays,
  BadgeCheck,
  UserRound,
  SlidersHorizontal,
} from "lucide-react";

import BudgetFilter from "../BudgetFilter/BudgetFilter";
import AreaFilter from "../AreaFilter/AreaFilter";
import FilterSection from "../FilterSection/FilterSection";
import CheckboxGroup from "../CheckboxGroup/CheckboxGroup";
import BhkPillGroup from "../BhkPillGroup/BhkPillGroup";
import BoxcheckGroup from "../BoxcheckGroup/BoxcheckGroup";
import LocalityFilter from "../LocalityFilter/LocalityFilter";
import DeveloperFilter from "../DeveloperFilter/DeveloperFilter";
import { LISTED_BY_LABELS } from "../../../../constants/roles";
import { bhkLabel } from "../../../../utils/formatters";
import {
  AGE_LABELS,
  AVAILABLE_BY_LABELS,
  ONLY_LABELS,
  POSTED_WITHIN_LABELS,
  SALE_TYPE_LABELS,
} from "../../../../utils/filters.schema";
import { useCity } from "../../../../contexts/CityContext";

import "./FilterPanel.css";

const BHK_OPTIONS = ["0", "1", "2", "3", "4", "5+"];
const BATHROOM_OPTIONS = ["1", "2", "3", "4+"];
const ONLY_KEYS = Object.keys(ONLY_LABELS);
// The filters shown under "More filters"
const MORE_KEYS = ["facing", "parkings", "floorLabel", "bathrooms", "developer", "postedBy", "saleType", "age", "postedWithin", ...ONLY_KEYS];

// Pills where one choice replaces the other; tapping the picked one clears it.
const SinglePick = ({ labels, value, onChange }) => (
  <BhkPillGroup
    options={Object.keys(labels)}
    value={value ? [value] : []}
    renderLabel={(v) => labels[v]}
    onChange={(next) => onChange(next.at(-1) ?? "")}
  />
);

const FilterPanel = ({
  filters,
  onFilterChange,
  onClearAll,
  filterOptions = {},
  searchQuery,
  onSearchChange,
}) => {
  const { city } = useCity();
  const onlyOn = ONLY_KEYS.filter((key) => filters[key] === "true");
  const moreId = useId();
  const [showMore, setShowMore] = useState(false);
  const moreCount = MORE_KEYS.filter((key) => filters[key]?.length > 0).length;

  return (
    <aside className="filter-panel" aria-label="Property filters">

      {/* ── Header ── */}
      <div className="filter-header">
        <h3>
          <Filter size={15} />
          Filters
        </h3>
        <button
          type="button"
          className="filter-clear-btn"
          onClick={onClearAll}
          aria-label="Clear all filters"
        >
          Clear all
        </button>
      </div>

      {/* ── Scrollable sections ── */}
      <div className="filter-panel-scroll">

        {/* Search */}
        <FilterSection title="Search" icon={Search}>
          <div className="search-box">
            <Search size={13} className="search-icon" aria-hidden="true" />
            <input
              className="filter-search"
              type="search"
              placeholder="Search properties..."
              value={searchQuery ?? ""}
              onChange={(e) => onSearchChange(e.target.value)}
              aria-label="Search properties"
            />
          </div>
        </FilterSection>

        {/* Budget — {min,max} filter value, same shape/wiring as Area below.
            No areaBounds-style prop needed: BudgetFilter uses its own fixed ₹ ladder. */}
        <FilterSection title="Budget" icon={IndianRupee}>
          <BudgetFilter
            value={filters.budget ?? null}
            onChange={(budgetValue) => onFilterChange("budget", budgetValue ?? null)}
          />
        </FilterSection>

        {/* Area — areaBounds from the API overrides AreaFilter's built-in fallback ranges per unit */}
        <FilterSection
          title="Area"
          icon={Maximize2}
          initiallyOpen={false}
        >
          <AreaFilter
            value={filters.area ?? null}
            onChange={(areaValue) => onFilterChange("area", areaValue ?? null)}
            areaBounds={filterOptions.areaBounds}
          />
        </FilterSection>

        {/* Property Type */}
        <FilterSection
          title="Property type"
          icon={Building2}
        >
          <CheckboxGroup
            options={filterOptions.propertyTypeOptions ?? []}
            value={filters.propertyType ?? []}
            onChange={(value) => onFilterChange("propertyType", value)}
          />
        </FilterSection>

        {/* Localities — only when city is selected */}
        {city && (
          <FilterSection
            title="Localities"
            icon={MapPin}
          >
            <LocalityFilter
              value={filters.locality ?? []}
              onChange={(value) => onFilterChange("locality", value)}
            />
          </FilterSection>
        )}

        {/* BHK */}
        <FilterSection
          title="BHK type"
          icon={Home}
        >
          <BhkPillGroup
            options={BHK_OPTIONS}
            value={filters.bhk ?? []}
            renderLabel={bhkLabel}
            onChange={(value) => onFilterChange("bhk", value)}
          />
        </FilterSection>

        {filters.intent === "rent" && (
          <FilterSection title="Available from" icon={CalendarDays}>
            <BhkPillGroup
              options={Object.keys(AVAILABLE_BY_LABELS)}
              value={filters.availableBy ?? []}
              renderLabel={(v) => AVAILABLE_BY_LABELS[v]}
              onChange={(value) => onFilterChange("availableBy", value)}
            />
          </FilterSection>
        )}

        {/* Furnishing */}
        <FilterSection
          title="Furnishing"
          icon={BedDouble}
          initiallyOpen={false}
        >
          <BhkPillGroup
            options={filterOptions.furnishingOptions ?? []}
            value={filters.furnishing ?? []}
            onChange={(value) => onFilterChange("furnishing", value)}
          />
        </FilterSection>

        {/* Possession Status */}
        <FilterSection
          title="Possession status"
          icon={Clock}
          initiallyOpen={false}
        >
          <CheckboxGroup
            options={filterOptions.possessionStatusOptions ?? []}
            value={filters.possessionStatus ?? []}
            onChange={(value) => onFilterChange("possessionStatus", value)}
          />
        </FilterSection>

        {/* Amenities & Security */}
        <FilterSection
          title="Amenities & security"
          icon={Sparkles}
          initiallyOpen={false}
        >
          <BoxcheckGroup
            options={filterOptions.amenitiesOptions ?? []}
            value={filters.amenities ?? []}
            onChange={(value) => onFilterChange("amenities", value)}
          />
        </FilterSection>

        {/* The less used filters stay behind one button; the number says how many are on. */}
        <button
          type="button"
          className="filter-more-btn"
          onClick={() => setShowMore((open) => !open)}
          aria-expanded={showMore}
          aria-controls={showMore ? moreId : undefined}
        >
          <SlidersHorizontal size={14} aria-hidden="true" />
          {showMore ? "Fewer filters" : "More filters"}
          {moreCount > 0 && <span className="filter-more-count">{moreCount} on</span>}
        </button>

        {showMore && (
          <div id={moreId}>
            {/* Facing */}
            <FilterSection
              title="Facing"
              icon={Compass}
              initiallyOpen={false}
            >
              <BhkPillGroup
                options={filterOptions.facingOptions ?? []}
                value={filters.facing ?? []}
                onChange={(value) => onFilterChange("facing", value)}
              />
            </FilterSection>

            {/* Parking */}
            <FilterSection
              title="Parking"
              icon={Car}
              initiallyOpen={false}
            >
              <CheckboxGroup
                options={filterOptions.parkingOptions ?? []}
                value={filters.parkings ?? []}
                onChange={(value) => onFilterChange("parkings", value)}
              />
            </FilterSection>

            {/* Floor Label */}
            <FilterSection
              title="Floor preference"
              icon={Layers}
              initiallyOpen={false}
            >
              <CheckboxGroup
                options={filterOptions.floorLabelOptions ?? []}
                value={filters.floorLabel ?? []}
                onChange={(value) => onFilterChange("floorLabel", value)}
              />
            </FilterSection>

            <FilterSection title="Bathrooms" icon={Bath} initiallyOpen={false}>
              <BhkPillGroup
                options={BATHROOM_OPTIONS}
                value={filters.bathrooms ?? []}
                onChange={(value) => onFilterChange("bathrooms", value)}
              />
            </FilterSection>

            <FilterSection title="Developer" icon={HardHat} initiallyOpen={false}>
              <DeveloperFilter
                value={filters.developer ?? []}
                onChange={(value) => onFilterChange("developer", value)}
              />
            </FilterSection>

            {/* The Projects page already shows developers only */}
            {!filters.listedBy && (
              <FilterSection title="Posted by" icon={UserRound} initiallyOpen={false}>
                <BhkPillGroup
                  options={Object.keys(LISTED_BY_LABELS)}
                  value={filters.postedBy ?? []}
                  renderLabel={(v) => LISTED_BY_LABELS[v]}
                  onChange={(value) => onFilterChange("postedBy", value)}
                />
              </FilterSection>
            )}

            {/* A rental is neither */}
            {filters.intent !== "rent" && (
              <FilterSection title="New or resale" icon={Tag} initiallyOpen={false}>
                <SinglePick labels={SALE_TYPE_LABELS} value={filters.saleType} onChange={(value) => onFilterChange("saleType", value)} />
              </FilterSection>
            )}

            <FilterSection title="Property age" icon={CalendarClock} initiallyOpen={false}>
              <BhkPillGroup
                options={Object.keys(AGE_LABELS)}
                value={filters.age ?? []}
                renderLabel={(v) => AGE_LABELS[v]}
                onChange={(value) => onFilterChange("age", value)}
              />
            </FilterSection>

            <FilterSection title="Posted" icon={CalendarDays} initiallyOpen={false}>
              <SinglePick labels={POSTED_WITHIN_LABELS} value={filters.postedWithin} onChange={(value) => onFilterChange("postedWithin", value)} />
            </FilterSection>

            <FilterSection title="Show only" icon={BadgeCheck} initiallyOpen={false}>
              <CheckboxGroup
                options={ONLY_KEYS}
                value={onlyOn}
                renderLabel={(key) => ONLY_LABELS[key]}
                onChange={(next) => {
                  const changed = ONLY_KEYS.find((key) => next.includes(key) !== onlyOn.includes(key));
                  onFilterChange(changed, next.includes(changed) ? "true" : "");
                }}
              />
            </FilterSection>
          </div>
        )}

      </div>
    </aside>
  );
};

export default React.memo(FilterPanel);