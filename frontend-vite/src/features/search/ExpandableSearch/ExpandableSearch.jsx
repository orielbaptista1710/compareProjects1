// src/pages/Home/HomePageComponents/ExpandableSearch.jsx
import React, { useState,
  useRef, useMemo, useId,
  useEffect, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Home, MessageSquareText } from "lucide-react";
import PropertyCardSmall from "../Propertycardsmall/PropertyCardSmall";
import PopularSearchChips from "../../../shared/PopularSearches/PopularSearchChips";
import { useOutsideClick } from "../../../hooks/useOutsideClick";
import { useEscapeKey } from "../../../hooks/useEscapeKey";
import { useDebounce } from "../../../hooks/useDebounceHook";

import API from "../../../api/api";
import { useCity } from "../../../contexts/CityContext";
import "./ExpandableSearch.css";

const MemoizedPropertyCard = React.memo(PropertyCardSmall);
const NO_RESULTS = [];
const RATE_LIMIT_MESSAGE = "Too many searches — please wait a moment and try again.";
const PLACEHOLDER_TYPE_MS = 60; // per letter
const PLACEHOLDER_HOLD_MS = 1800; // full sentence stays readable
const PLACEHOLDER_FIRST_HOLD_MS = 3000;
// The backend can take ~50 s to wake from a cold start; same as the Properties page.
const SLOW_SEARCH_MS = 8_000;
const NO_SCOPE = {};

// The Projects / Buy / Rent params as a query string ("" when none).
const scopeQuery = (scopeParams) => new URLSearchParams(scopeParams).toString();
const withScope = (url, scopeParams) => {
  const qs = scopeQuery(scopeParams);
  return qs ? `${url}&${qs}` : url;
};

// Example searches shown (one at a time) in the empty input, so users see what
// they can type. The picked city is woven in.
// Every example must be something buildSearchIntent
// (backend/services/searchService.js) really understands: BHK, property type,
// furnishing, "RERA approved", "under/above/between" prices in lakh/Cr, and
// "in <place>". Don't add phrases it can't parse (e.g. "ready to move") — they
// would be searched as place names. Only the picked city is used, never a
// made-up locality; with no city the "in <city>" part is dropped.
const buildPlaceholders = (city) => {
  const inCity = city ? ` in ${city}` : "";
  return [
    `Try "3 BHK apartment${inCity} under 2 Cr"`,
    `Try "Fully furnished 2 BHK${inCity}"`,
    `Try "RERA approved villa${inCity}"`,
    `Try "Office space${inCity} under 1 Cr"`,
    `Try "Plot${inCity} between 50 lakh and 1 Cr"`,
    "Try a developer or project name",
  ];
};

// react-query passes an AbortSignal and cancels the request when the query
// key changes, so a slow response for an older query is simply dropped.
const fetchSearchResults = async ({ queryKey: [, query, scopeParams], signal }) => {
  const { data } = await API.get(
    withScope(`/api/properties/search?query=${encodeURIComponent(query)}&limit=3`, scopeParams),
    { signal }
  );
  return Array.isArray(data)
    ? { results: data, fuzzy: false }
    : { results: data.properties || [], fuzzy: Boolean(data.fuzzy) };
};

// Shown instead of a dead-end "No properties found": admin-picked Featured
// listings for the selected city, or the newest listings if none are featured.
// Reuses the public /featured and /recent endpoints — no search-specific API.
const fetchRecommendations = async ({ queryKey: [, city], signal }) => {
  const qs = new URLSearchParams({ limit: "3" });
  if (city) qs.set("city", city);
  const get = async (path) => {
    const { data } = await API.get(`${path}?${qs}`, { signal });
    return Array.isArray(data) ? data : [];
  };
  const featured = await get("/api/properties/featured");
  return featured.length ? featured : get("/api/properties/recent");
};

// scopeParams: the active Projects / Buy / Rent params from MainSearchBar
// ({ listedBy: "developer" } or { intent: "buy" | "rent" }).
const ExpandableSearch = ({ scopeParams = NO_SCOPE }) => {
  const navigate = useNavigate();
  const { city } = useCity();
  const isRent = scopeParams.intent === "rent";
  const idPrefix = useId();
  const listboxId = `${idPrefix}-listbox`;

  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(-1);
  const [prevDebouncedQuery, setPrevDebouncedQuery] = useState("");
  const [prevCity, setPrevCity] = useState(city);

  const wrapperRef = useRef(null);
  // Stable array so useOutsideClick doesn't re-subscribe on every render.
  const outsideClickRefs = useMemo(() => [wrapperRef], []);

  const debouncedQuery = useDebounce(query, 350);

  // Typing-effect placeholder. The text is written straight to the input via a
  // ref, not React state, so each letter costs no re-render of this component.
  // It runs only while the input is empty, and not for reduced-motion users.
  const inputRef = useRef(null);
  const placeholders = useMemo(() => buildPlaceholders(city), [city]);
  const isInputEmpty = query === "";
  useEffect(() => {
    const input = inputRef.current;
    if (!input || !isInputEmpty) return;
    input.placeholder = placeholders[0];
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;

    let index = 0;
    let timer;
    const typeNext = (len) => {
      const text = placeholders[index];
      input.placeholder = text.slice(0, len);
      timer = setTimeout(
        len < text.length ? () => typeNext(len + 1) : advance,
        len < text.length ? PLACEHOLDER_TYPE_MS : PLACEHOLDER_HOLD_MS
      );
    };
    function advance() {
      index = (index + 1) % placeholders.length;
      typeNext(1);
    }
    // First prompt is shown in full straight away: no animation on first paint.
    timer = setTimeout(advance, PLACEHOLDER_FIRST_HOLD_MS);
    return () => clearTimeout(timer);
  }, [isInputEmpty, placeholders]);

  // A new query or a new city means a different list, so drop the old highlight.
  if (debouncedQuery !== prevDebouncedQuery || city !== prevCity) {
    setPrevDebouncedQuery(debouncedQuery);
    setPrevCity(city);
    setHighlightIndex(-1);
  }

  const trimmedQuery = debouncedQuery.trim();
  const trimmedRawQuery = query.trim();

  const { data, error: queryError, isFetching, refetch } = useQuery({
    queryKey: ["property-search", trimmedQuery, scopeParams],
    queryFn: fetchSearchResults,
    enabled: trimmedQuery.length >= 2,
    staleTime: 60_000,
    // No automatic retries: retrying a 429 only hits the limit again, and the
    // user can retry with Enter (see handleSubmit).
    retry: false,
  });

  const results = data?.results ?? NO_RESULTS;
  const isFuzzy = Boolean(data?.fuzzy);
  const error = queryError
    ? queryError.response?.status === 429 ? RATE_LIMIT_MESSAGE : "Unable to fetch results"
    : "";

  // Busy while the debounce hasn't caught up with the input, or while the
  // debounced query is being fetched.
  const isPendingDebounce = trimmedRawQuery !== trimmedQuery;
  const isSearchBusy =
    trimmedRawQuery.length >= 2 &&
    (isPendingDebounce || (trimmedQuery.length >= 2 && isFetching));

  // The current query's search finished and found nothing.
  const searchEmpty =
    trimmedRawQuery.length >= 2 && !isSearchBusy && !queryError &&
    Boolean(data) && results.length === 0;

  const { data: recData, isFetching: recFetching } = useQuery({
    // null = no city picked → site-wide (the fetcher reads the city from the key).
    queryKey: ["search-recommendations", city || null],
    queryFn: fetchRecommendations,
    // /featured and /recent are sale listings only: no use to someone renting.
    enabled: searchEmpty && !isRent,
    staleTime: 5 * 60_000,
    // A failed recommendation fetch just falls back to "No properties found".
    retry: false,
  });

  // !isRent too: a cached list from an earlier Buy search must not show under Rent.
  const recommendations = searchEmpty && !isRent && recData ? recData : NO_RESULTS;
  const isRecommending = recommendations.length > 0;
  // What the list, arrow keys and Enter act on: results, else recommendations.
  const items = isRecommending ? recommendations : results;

  const isBusy = isSearchBusy || (searchEmpty && recFetching && !recData);

  // After a few seconds of "Searching…", say why (Render cold start).
  const [isSlow, setIsSlow] = useState(false);
  useEffect(() => {
    if (!isBusy) return undefined;
    const timer = setTimeout(() => setIsSlow(true), SLOW_SEARCH_MS);
    return () => {
      clearTimeout(timer);
      setIsSlow(false);
    };
  }, [isBusy]);

  // Gate visibility off the raw query length too, so clearing the input
  // hides the dropdown immediately instead of waiting for the debounce.
  const shouldShowDropdown = isOpen && trimmedRawQuery.length >= 2;
  // Focused but (nearly) empty: show popular searches instead of results.
  const showPopular = isOpen && trimmedRawQuery.length < 2;
  const anyPanelOpen = shouldShowDropdown || showPopular;

  // Closing only hides the dropdown — the typed text stays, so a stray tap
  // (or the start of a scroll on mobile) doesn't wipe what the user wrote.
  const closeDropdown = useCallback(() => {
    setIsOpen(false);
    setHighlightIndex(-1);
  }, []);

  useOutsideClick(anyPanelOpen, outsideClickRefs, closeDropdown);
  useEscapeKey(anyPanelOpen, closeDropdown);

  // Keep the keyboard-highlighted result visible in a scrolling dropdown.
  useEffect(() => {
    if (highlightIndex < 0) return;
    document
      .getElementById(`${idPrefix}-option-${highlightIndex}`)
      ?.scrollIntoView?.({ block: "nearest" });
  }, [highlightIndex, idPrefix]);

  const navigateToProperty = useCallback(
    (propertyId) => {
      setQuery("");
      setIsOpen(false);
      navigate(`/property/${propertyId}`);
    },
    [navigate]
  );

  const handleSubmit = (e) => {
    e.preventDefault();
    // Don't navigate to a result that belongs to a different query.
    if (trimmedRawQuery.length < 2 || isBusy) return;
    setIsOpen(true);
    if (error) {
      refetch(); // Enter retries a failed search
      return;
    }
    const target = items[highlightIndex] ?? items[0];
    if (target) navigateToProperty(target._id);
  };

  const handleKeyDown = (e) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    if (!isOpen) {
      setIsOpen(true);
      return;
    }
    if (isBusy || !items.length) return;
    if (e.key === "ArrowDown") {
      setHighlightIndex((i) => Math.min(i + 1, items.length - 1));
    } else {
      setHighlightIndex((i) => Math.max(i - 1, 0));
    }
  };

  const showResults = shouldShowDropdown && !isBusy && !error;
  const hasItems = showResults && items.length > 0;

  // The hero puts this box near the bottom of the screen, so the dropdown can
  // open below the fold. Scroll just enough to show it, but never so far that
  // the input slides under the fixed site header.
  const dropdownRef = useRef(null);
  useEffect(() => {
    if (!anyPanelOpen) return undefined;
    const frame = requestAnimationFrame(() => {
      const panel = dropdownRef.current;
      const wrapper = wrapperRef.current;
      if (!panel || !wrapper) return;
      const overflow = panel.getBoundingClientRect().bottom - window.innerHeight + 16;
      if (overflow <= 0) return;
      const header = parseFloat(
        getComputedStyle(document.documentElement).getPropertyValue("--site-header-height")
      ) || 70;
      const room = wrapper.getBoundingClientRect().top - header - 16;
      const by = Math.min(overflow, Math.max(room, 0));
      if (by <= 0) return;
      const smooth = !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      window.scrollBy({ top: by, behavior: smooth ? "smooth" : "auto" });
    });
    return () => cancelAnimationFrame(frame);
  }, [anyPanelOpen, hasItems, items.length]);

  return (
    <div className="search-wrapper" ref={wrapperRef}>
      <div className="ai-search-container">
        <form className="ai-search-form" onSubmit={handleSubmit} role="search">
          <div className="ai-input-wrapper">
            <MessageSquareText size={18} className="ai-search-icon" aria-hidden="true" />
            <input
              id="property-search-input"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setIsOpen(true);
              }}
              onFocus={() => setIsOpen(true)}
              onClick={() => setIsOpen(true)}
              onKeyDown={handleKeyDown}
              className="ai-search-input"
              ref={inputRef}
              placeholder={placeholders[0]}
              aria-label="Search properties"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={hasItems}
              aria-controls={hasItems ? listboxId : undefined}
              aria-activedescendant={
                showResults && highlightIndex >= 0
                  ? `${idPrefix}-option-${highlightIndex}`
                  : undefined
              }
              autoComplete="off"
              spellCheck={false}
            />
          </div>
          <button className="ai-search-submit" type="submit" aria-label="Search">
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </form>
      </div>

      {showPopular && (
        <div className="search-results-dropdown search-results-dropdown--popular" ref={dropdownRef}>
          <PopularSearchChips />
        </div>
      )}

      {shouldShowDropdown && (
        <div className="search-results-dropdown" ref={dropdownRef}>
          {isBusy && (
            <div className="search-loading" role="status" aria-live="polite">
              <span className="loading-spinner" aria-hidden="true" />
              {isSlow ? "Waking up the server, this can take up to a minute…" : "Searching…"}
            </div>
          )}
          {error && !isBusy && <div className="search-error" role="alert">{error}</div>}
          {showResults && items.length === 0 && (
            <div className="no-results" role="status">
              <Home size={28} aria-hidden="true" />
              <p>{isRent ? "No rentals found" : "No properties found"}</p>
            </div>
          )}
          {hasItems && (
            <div className="search-results-header" aria-live="polite">
              {isRecommending
                ? `No exact matches for "${trimmedQuery}" — you might like`
                : isFuzzy ? "Showing best matches" : "Properties matching your search"}
            </div>
          )}

          {hasItems && (
            <div
              id={listboxId}
              className="search-results-list"
              role="listbox"
              aria-label="Property search results"
            >
              {items.map((property, i) => (
                <div
                  key={property._id}
                  id={`${idPrefix}-option-${i}`}
                  className={`property-result-item ${i === highlightIndex ? "highlighted" : ""}`}
                  role="option"
                  aria-selected={i === highlightIndex}
                  onClick={(e) => {
                    e.stopPropagation();
                    navigateToProperty(property._id);
                  }}
                >
                  <MemoizedPropertyCard property={property} disableNavigation />
                </div>
              ))}
            </div>
          )}

          {hasItems && (
            <div className="search-results-footer">
              <span className="search-results-hint">
                {items.length}{" "}
                {isRecommending
                  ? items.length === 1 ? "suggestion" : "suggestions"
                  : items.length === 1 ? "match" : "matches"}
                <span className="search-results-keys" aria-hidden="true">
                  {" · "}<kbd>↑</kbd><kbd>↓</kbd> to move, Enter to open
                </span>
              </span>
              {/* Nothing matched, so there's no wider result list to link to. */}
              {!isRecommending && (
                <Link
                  to={withScope(`/properties?search=${encodeURIComponent(trimmedQuery)}`, scopeParams)}
                  className="search-results-all"
                  onClick={closeDropdown}
                >
                  See all results →
                </Link>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ExpandableSearch;
