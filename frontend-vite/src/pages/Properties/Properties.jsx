// pages/Properties/Properties
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import Skeleton from 'react-loading-skeleton';

import { X, SlidersHorizontal, ChevronLeft } from 'lucide-react';

import PropertyCard       from '../../features/properties/components/PropertyCard/PropertyCard';
import FilterPanel        from '../../features/property-filters/components/FilterPanel/FilterPanel';
import CompareTray        from './PropertiesComponents/CompareTray/CompareTray';
import ResultsHeader      from '../../features/property-filters/components/ResultsHeader/ResultsHeader';
import Pagination         from '../../features/properties/components/PropertyPagination/Pagination';
import SelectMenu         from '../../shared/SelectMenu/SelectMenu';
import Seo                from '../../database/Seo';

import API from '../../api/api';
import { DEFAULT_FILTERS, SCOPE_KEYS, formatFilterValue, parseFiltersFromURL, searchAfterClear } from '../../utils/filters.schema';
import { SORT_OPTIONS } from '../../utils/sortOptions';
import { FILTER_LABELS } from '../../assests/constants/propertyTypeConfig';
import { useCityUrlSync } from './useCityUrlSync';
import { useCity } from '../../contexts/CityContext';

import { useEscapeKey } from "../../hooks/useEscapeKey";
import { useDebouncedCallback } from "../../hooks/useDebouncedCallback";

import './Properties.css';
 
// ─────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────

const PAGE_LIMIT = 12;
const SLOW_LOAD_MS = 8_000;

// ─────────────────────────────────────────────
// Sub-components
// ─────────────────────────────────────────────

const PropertySkeletons = ({ count = 6 }) => (
  <>
    {Array.from({ length: count }, (_, i) => (
      <div key={i} className="property-card-skeleton">
        <Skeleton height={180} />
        <Skeleton count={3} style={{ marginTop: '0.5rem' }} />
      </div>
    ))}
  </>
);

// A failed request is not "no results": say so and offer a retry, otherwise a
// 429/5xx/cold-start timeout reads as "this site has no listings".
const LoadError = ({ onRetry }) => (
  <div className="empty-state" role="alert">
    <h3>{"Couldn't load properties"}</h3>
    <p>Check your connection and try again.</p>
    <button type="button" className="reset-filters-btn" onClick={() => onRetry()}>
      Retry
    </button>
  </div>
);

const EmptyState = ({ onReset }) => (
  <div className="empty-state">
    <h3>No properties found</h3>
    <p>Try adjusting your filters to see more results.</p>
    <button className="reset-filters-btn" onClick={onReset}>
      Reset filters
    </button>
  </div>
);

// Keeps --filters-top at the element's place on screen, so its height can end inside the window
// (Properties.css). On scroll, on resize and when the page around it changes height.
const useFiltersTop = () => {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let frame = 0;
    const measure = () => {
      frame = 0;
      el.style.setProperty('--filters-top', `${Math.round(el.getBoundingClientRect().top)}px`);
    };
    const queue = () => { frame ||= requestAnimationFrame(measure); };
    measure();
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(queue);
    observer?.observe(document.body);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
      observer?.disconnect();
    };
  }, []);
  return ref;
};

const normalizeFiltersForAPI = (filters) => {
  const api = {};
  Object.entries(filters).forEach(([key, value]) => {
    if (key === 'area') {
      if (value != null) {
        if (value.min != null && value.min > 0) api.areaMin = value.min;
        if (value.max != null)                  api.areaMax = value.max;
        if (value.unit)                         api.areaUnit = value.unit;
      }
      return;
    }
    // Budget is a {min,max} object like area — map it to the priceMin/priceMax params
    // the backend's property-list endpoint already reads (propertyController.js).
    if (key === 'budget') {
      if (value != null) {
        if (value.min != null) api.priceMin = value.min;
        if (value.max != null) api.priceMax = value.max;
      }
      return;
    }
    if (value === '' || value == null)               return;
    if (Array.isArray(value) && value.length === 0)  return;
    api[key] = value;
  });
  return api;
};

const buildQueryString = (params) => {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (Array.isArray(value)) {
      value.forEach((v) => qs.append(key, v));
    } else {
      qs.set(key, String(value));
    }
  });
  return qs.toString();
};

const isFilterActive = (value) => {
  if (Array.isArray(value)) return value.some((v) => String(v ?? '').trim() !== '');
  return String(value ?? '').trim() !== '';
};

// ─────────────────────────────────────────────
// API fetchers
// ─────────────────────────────────────────────

// `signal` lets React Query abort a request it no longer needs (filters or
// sort changed, or Retry clicked again) instead of leaving it running.
const fetchProperties = async ({ queryKey, signal }) => {
  const [, { filters, page, sortBy, near }] = queryKey;
  const qs = buildQueryString(normalizeFiltersForAPI(filters));
  const res = await API.get(`/api/properties?${qs}&page=${page}&limit=${PAGE_LIMIT}&sortBy=${sortBy}${near ? `&near=${near}` : ''}`, { signal });
  return res.data;
};

const fetchFilterOptions = async () => {
  const res = await API.get('/api/properties/filters');
  return res.data;
};

// ─────────────────────────────────────────────
// Main component
// ─────────────────────────────────────────────

const Properties = ({ addToCompare, removeFromCompare, compareList }) => {
  const navigate = useNavigate();
  const location = useLocation();

  const [searchInput,   setSearchInput  ] = useState('');
  const [page,          setPage         ] = useState(1);
  const [sortBy,        setSortBy       ] = useState('relevance');
  const [isFilterOpen,  setIsFilterOpen ] = useState(false); 


  // URL is the single source of truth for filter state
  const filters = useMemo(
    () => ({ ...DEFAULT_FILTERS, ...parseFiltersFromURL(location.search) }),
    [location.search]
  );

  // Keep CityContext (read by the header CitySelector + several Home-page sections)
  // in sync with this page's URL. Without this, the header can keep showing a
  // previously-selected city after a shared link, browser back/forward, or
  // clearing the location search. Free-text searches without a city stay
  // all-India (see the hook).
  // It also returns the filters to fetch with, including the city it is about
  // to put in the URL, so the first request isn't a wasted no-city one.
  const fetchFilters = useCityUrlSync(filters);

  // Nearest first (default sort only) once the visitor shared their location
  const filtersRef = useFiltersTop();
  const { place } = useCity();
  const near = place && fetchFilters.city === place.city ? place.near : undefined;

  // ── Data fetching ──────────────────────────
  const { data, isLoading, isFetching, isError, refetch } = useQuery({
    queryKey:         ['properties', { filters: fetchFilters, page, sortBy, near }],
    queryFn:          fetchProperties,
    // v5: keep the current page's cards visible while the next page loads
    placeholderData:  keepPreviousData,
    staleTime:        30_000,
  });

  // The backend can take ~50 s to wake from a cold start. After a few seconds
  // of skeletons, say what's happening so the shopper doesn't give up.
  const [isSlowLoad, setIsSlowLoad] = useState(false);
  useEffect(() => {
    if (!isLoading) return undefined;
    const timer = setTimeout(() => setIsSlowLoad(true), SLOW_LOAD_MS);
    return () => {
      clearTimeout(timer);
      setIsSlowLoad(false);
    };
  }, [isLoading]);

  // Only when there is nothing to show: a failed background refetch keeps
  // `data`, and those cards should stay on screen.
  const showLoadError = isError && !data;

  const {
    data: filterData,
    isError: filtersFailed,
    refetch: refetchFilters,
  } = useQuery({
    queryKey:  ['property-filters'],
    queryFn:   fetchFilterOptions,
    staleTime: 5 * 60_000,
  });
  const filterOptions = filterData ?? {};

  // `data.data` holds grouped project cards (1+ BHK units each); totalProperties
  // is the count of individual matching Property documents — unaffected by how
  // many cards they get grouped into — and is what the page header must show.
  // totalProjects/totalPages (card count) drive pagination instead.
  const projects        = data?.data ?? [];
  const totalProperties = data?.totalProperties ?? 0;
  const totalPages      = data?.totalPages ?? 1;


  // after — replaces both effects above

const [prevSearchFilter, setPrevSearchFilter] = useState(filters.search);
if (filters.search !== prevSearchFilter) {
  setPrevSearchFilter(filters.search);
  setSearchInput(filters.search ?? '');
}

const [prevFiltersAndSort, setPrevFiltersAndSort] = useState({ filters, sortBy });
if (prevFiltersAndSort.filters !== filters || prevFiltersAndSort.sortBy !== sortBy) {
  setPrevFiltersAndSort({ filters, sortBy });
  setPage(1);
}


  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [page]);

  // Lock body scroll while the filter drawer is open
  useEffect(() => {
    document.body.style.overflow = isFilterOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [isFilterOpen]);

  const closeFilters = useCallback(() => setIsFilterOpen(false), []);
  useEscapeKey(isFilterOpen, closeFilters);


  // ── URL mutation helpers ───────────────────

  const handleFilterChange = useCallback(
    (key, value) => {
      const params = new URLSearchParams(location.search);

      if (key === 'area') {
        params.delete('areaMin');
        params.delete('areaMax');
        params.delete('areaUnit');
        if (value != null) {
          if (value.min != null) params.set('areaMin', String(value.min));
          if (value.max != null) params.set('areaMax', String(value.max));
          if (value.unit)        params.set('areaUnit', value.unit);
        }
      } else if (key === 'budget') {
        // Same treatment as area: budget is a {min,max} object, written to
        // priceMin/priceMax so it round-trips through parseFiltersFromURL.
        params.delete('priceMin');
        params.delete('priceMax');
        if (value != null) {
          if (value.min != null) params.set('priceMin', String(value.min));
          if (value.max != null) params.set('priceMax', String(value.max));
        }
      } else if (Array.isArray(value)) {
        params.delete(key);
        value.forEach((v) => v && params.append(key, v));
      } else if (!value) {
        params.delete(key);
      } else {
        params.set(key, value);
      }

      navigate(`/properties?${params.toString()}`, { replace: true });
    },
    [location.search, navigate]
  );

  // Stable timer that always runs the latest handleFilterChange. Before, the
  // timer was rebuilt whenever the URL changed, so toggling a filter within
  // 500ms of typing cancelled the pending search and lost it.
  const debouncedSearch = useDebouncedCallback(
    (v) => handleFilterChange('search', v),
    500
  );

  const handleSearchInputChange = useCallback(
    (value) => {
      setSearchInput(value);
      debouncedSearch(value);
    },
    [debouncedSearch]
  );

  // Cancel a pending search first, or the old text would be re-applied after
  // clearing. Empty the box too: text typed but not yet applied never reached the
  // URL, so nothing else would reset it.
  const clearFilters = useCallback(() => {
    debouncedSearch.cancel();
    setSearchInput('');
    navigate(`/properties${searchAfterClear(filters, location.search)}`);
  }, [navigate, debouncedSearch, filters, location.search]);

  // ── Compare helpers ────────────────────────

  const compareIdSet = useMemo(
    () =>
      new Set(
        compareList
          .map((item) => (typeof item?._id === 'object' ? item._id.$oid : item?._id))
          .filter(Boolean)
      ),
    [compareList]
  );

  // ── Active filter chips (derived) ─────────

  const activeChips = useMemo(() => {
    const chips = [];

    Object.entries(filters)
      .filter(([key]) => key !== 'area' && key !== 'budget')
      .filter(([, v]) => isFilterActive(v))
      .forEach(([key, value]) => {
        const label = FILTER_LABELS[key];
        if (!label) return;
        (Array.isArray(value) ? value : [value]).forEach((v) => {
          chips.push({ key, value: v, label, display: formatFilterValue(key, v) });
        });
      });

    if (filters.area != null) {
      chips.push({
        key:     'area',
        value:   filters.area,
        label:   'Area',
        display: formatFilterValue('area', filters.area),
      });
    }

    // Same treatment as the area chip above — budget has its own object shape,
    // so it can't go through the generic FILTER_LABELS-driven loop.
    if (filters.budget != null) {
      chips.push({
        key:     'budget',
        value:   filters.budget,
        label:   'Budget',
        display: formatFilterValue('budget', filters.budget),
      });
    }

    return chips;
  }, [filters]);

  // The Projects / Buy scope isn't something the user picked in the panel, so
  // it stays out of the "N active" counts and the Clear all button.
  const filterCount = activeChips.filter(({ key }) => !SCOPE_KEYS.includes(key)).length;

  // ── SEO ────────────────────────────────────

  const seoData = useMemo(
    () => ({
      title: `${filters.city || 'India'} Properties for Sale | CompareProjects`,
      description: `Browse ${totalProperties} verified properties ${
        filters.city ? `in ${filters.city}` : 'across India'
      }.`,
    }),
    [filters.city, totalProperties]
  );

  // ── Render ─────────────────────────────────

  return (
    <div className="properties-page">
      <Seo {...seoData} />

      {/* ── Dimming backdrop behind the filter drawer ── */}
      <div
        className={`overlay-backdrop ${isFilterOpen ? 'overlay-backdrop--visible' : ''}`}
        onClick={closeFilters}
        aria-hidden="true"
      />

      {/* ════════════════════════════════════════════════════════
          MAIN LAYOUT
      ════════════════════════════════════════════════════════ */}
      <ResultsHeader
        totalMatched={totalProperties}
        filters={filters}
        sortBy={sortBy}
        setSortBy={setSortBy}
        page={page}
        limit={PAGE_LIMIT}
        // On a failed load a count of 0 would read as "no listings".
        isLoading={isLoading || showLoadError}
        isFetching={isFetching}
      />

      <div className="properties-layout">

        {/* ── Filter column / drawer ───────────────────────────────────── */}
        <div ref={filtersRef} className={`filters-column ${isFilterOpen ? 'filters-open' : ''}`}>

          <div className="filter-drawer-header">
            <button
              type="button"
              className="filter-drawer-back"
              onClick={closeFilters}
              aria-label="Close filters"
            >
              <ChevronLeft size={18} />
              Back
            </button>

            {filterCount > 0 && (
              <span className="filter-drawer-chip-count">
                {filterCount} active
              </span>
            )}
          </div>

          {/* Without this, a failed /filters call left every dropdown empty with no reason given. */}
          {filtersFailed && !filterData && (
            <div className="empty-state" role="alert">
              <p>{"Couldn't load filter options."}</p>
              <button type="button" className="reset-filters-btn" onClick={() => refetchFilters()}>
                Retry
              </button>
            </div>
          )}
          <FilterPanel
            filters={filters}
            onFilterChange={handleFilterChange}
            onClearAll={clearFilters}
            filterOptions={filterOptions}
            searchQuery={searchInput}
            onSearchChange={handleSearchInputChange}
          />
        </div>

        {/* ── Property list ─────────────────────────────────────────────── */}
        <div className="property-list-container">

          {/* ── Mobile / tablet top bar ──────────────────────────────────
              [ Filters pill ]  [ Sort — flex:1 ]
              Hidden on desktop via CSS.
          ─────────────────────────────────────────────────────────────── */}
          <div className="mobile-filter-bar">

            <button
              type="button"
              className={`mobile-filter-btn ${filterCount > 0 ? 'has-filters' : ''}`}
              onClick={() => setIsFilterOpen(true)}
              aria-label={`Open filters${filterCount > 0 ? `, ${filterCount} active` : ''}`}
            >
              <SlidersHorizontal size={14} />
              Filters
              {filterCount > 0 && (
                <span className="mobile-filter-count">{filterCount}</span>
              )}
            </button>

            <SelectMenu
              className="mobile-sort-select"
              label="Sort properties"
              options={SORT_OPTIONS}
              value={sortBy}
              onChange={setSortBy}
            />

          </div>

          {/* Active filter chips */}
          {activeChips.length > 0 && (
            <div className="active-filters-container">
              {activeChips.map(({ key, value, label, display }) => (
                <span key={`${key}-${value}`} className="active-filter">
                  <strong>{label}:</strong> {display}
                  <button
                    type="button"
                    onClick={() =>
                      handleFilterChange(
                        key,
                        Array.isArray(filters[key])
                          ? filters[key].filter((v) => v !== value)
                          : ''
                      )
                    }
                    aria-label={`Remove ${label}: ${display}`}
                  >
                    <X size={11} />
                  </button>
                </span>
              ))}

              {filterCount > 0 && (
                <button
                  type="button"
                  className="clear-all-filters"
                  onClick={clearFilters}
                >
                  Clear all
                </button>
              )}
            </div>
          )}

          {/* Cards */}
          <div className="property-list">
            {showLoadError ? (
              <LoadError onRetry={refetch} />
            ) : isLoading ? (
              <>
                {/* Mounted for the whole load so screen readers announce the text when it appears. */}
                <p role="status">{isSlowLoad ? 'Waking up the server, this can take up to a minute…' : ''}</p>
                <PropertySkeletons />
              </>
            ) : projects.length === 0 ? (
              <EmptyState onReset={clearFilters} />
            ) : (
              <>
                {projects.map((project, index) => {
                  const isSecond        = index === 1;
                  const isSixthMultiple = (index + 1) % 6 === 0 && !isSecond;
                  const showTray        = compareList.length > 0 && (isSecond || isSixthMultiple);

                  return (
                    <React.Fragment key={project._id}>
                      <PropertyCard
                        property={project}
                        addToCompare={addToCompare}
                        compareIds={compareIdSet}
                        priority={index === 0}
                      />
                      {showTray && (
                        <CompareTray
                          compareList={compareList}
                          removeFromCompare={removeFromCompare}
                        />
                      )}
                    </React.Fragment>
                  );
                })}

                {isFetching && !isLoading && <PropertySkeletons count={3} />}
              </>
            )}
          </div>

          <Pagination
            page={page}
            totalPages={totalPages}
            onPageChange={setPage}
            isFetching={isFetching}
          />
        </div>

      </div>
    </div>
  );
};

export default Properties; 