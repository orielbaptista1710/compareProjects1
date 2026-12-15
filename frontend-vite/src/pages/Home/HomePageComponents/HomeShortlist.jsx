// Home row of the logged-in customer's saved (hearted) properties.
// Data is already loaded by CustomerActivityContext; guests get an empty list.
// With fewer than 3 saved, the empty slots are filled with recommendations
// picked from listings the Home page has already loaded (React Query cache,
// "recent-properties" from RecentlyAdded) — no extra API calls.
import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Link } from "react-router-dom";
import { QueryClientContext } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Heart, MapPin, Sparkles } from "lucide-react";
import { CustomerActivityContext } from "../../../contexts/CustomerActivityContext";
import { getOptimizedPropertyImage, getPropertyLocation } from "../../../utils/propertyHelpers";
import { formatCurrencyShort } from "../../../utils/formatters";
import { getShortlistRecommendations } from "./shortlistRecommendations";
import "./HomeShortlist.css";

const MAX_CARDS = 8;
const MIN_ROW = 3;
const CACHE_KEY = "recent-properties";

// Listings other Home sections have already fetched; updates when they land.
const EMPTY = [];

function useCachedListings() {
  const queryClient = useContext(QueryClientContext);
  // useSyncExternalStore needs a stable snapshot: reuse the last array while
  // the underlying cached arrays are the same objects.
  const lastRef = useRef({ sources: EMPTY, listings: EMPTY });

  const subscribe = useCallback(
    (onChange) =>
      queryClient
        ? queryClient.getQueryCache().subscribe((event) => {
            if (event?.query?.queryKey?.[0] === CACHE_KEY) onChange();
          })
        : () => {},
    [queryClient]
  );

  const getSnapshot = useCallback(() => {
    if (!queryClient) return EMPTY;
    const sources = queryClient
      .getQueriesData({ queryKey: [CACHE_KEY] })
      .map(([, data]) => data)
      .filter(Array.isArray);
    const last = lastRef.current;
    if (sources.length === last.sources.length && sources.every((s, i) => s === last.sources[i])) {
      return last.listings;
    }
    lastRef.current = { sources, listings: sources.flat() };
    return lastRef.current.listings;
  }, [queryClient]);

  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

const ShortlistCard = ({ property: p, saved, reasons, onHeart }) => {
  const location = getPropertyLocation(p);
  const price = p.price ? formatCurrencyShort(p.price) : null;
  const name = p.title ?? "property";

  return (
    <article className={`home-shortlist__card${saved ? "" : " home-shortlist__card--rec"}`}>
      <Link to={`/property/${p._id}`} className="home-shortlist__link">
        <img
          className="home-shortlist__img"
          src={getOptimizedPropertyImage(p, { width: 600, height: 360, crop: "fill" })}
          alt=""
          loading="lazy"
          width="600"
          height="360"
        />
        {!saved && (
          <span className="home-shortlist__badge">
            <Sparkles size={12} aria-hidden="true" />
            Recommended
          </span>
        )}
        <div className="home-shortlist__body">
          <h3 className="home-shortlist__name">{p.title}</h3>
          {location && (
            <p className="home-shortlist__location">
              <MapPin size={14} aria-hidden="true" />
              <span>{location}</span>
            </p>
          )}
          {price && <p className="home-shortlist__price">{price}</p>}
          {reasons?.length > 0 && (
            <ul className="home-shortlist__reasons" aria-label="Why we recommend this">
              {reasons.map((r) => (
                <li key={r} className="home-shortlist__reason">{r}</li>
              ))}
            </ul>
          )}
        </div>
      </Link>

      {onHeart && (
        <button
          type="button"
          className={`home-shortlist__heart${saved ? " home-shortlist__heart--saved" : ""}`}
          aria-label={saved ? `Remove ${name} from shortlist` : `Save ${name} to shortlist`}
          aria-pressed={saved}
          onClick={() => onHeart(p._id)}
        >
          <Heart size={18} aria-hidden="true" />
        </button>
      )}
    </article>
  );
};

const HomeShortlist = () => {
  const { heartProperties = [], heartPagination, loading, toggleHeart } =
    useContext(CustomerActivityContext) ?? {};
  const cards = useMemo(() => (heartProperties ?? []).slice(0, MAX_CARDS), [heartProperties]);
  const listings = useCachedListings();

  const recommendations = useMemo(
    () =>
      cards.length > 0 && cards.length < MIN_ROW
        ? getShortlistRecommendations(heartProperties ?? [], listings, MIN_ROW - cards.length)
        : [],
    [cards.length, heartProperties, listings]
  );

  const shown = cards.length + recommendations.length;

  // One-row carousel: arrows show only when there is more to scroll that way.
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
  }, [updateArrows, shown, loading]);

  const scrollByCard = (direction) => {
    const el = trackRef.current;
    if (!el) return;
    const card = el.querySelector(".home-shortlist__item");
    const step = card ? card.getBoundingClientRect().width : el.clientWidth;
    el.scrollBy?.({ left: direction * step, behavior: "smooth" });
  };

  if (loading || cards.length === 0) return null;

  const total = heartPagination?.total ?? heartProperties.length;
  const fillClass = shown < MIN_ROW ? ` home-shortlist__list--fill-${shown}` : "";

  return (
    <div className="home-shortlist" role="region" aria-labelledby="home-shortlist-heading">
      <div className="home-shortlist__header">
        <div>
          <h2 id="home-shortlist-heading" className="home-shortlist__title">
            Your shortlist
          </h2>
          <p className="home-shortlist__subtitle">
            {recommendations.length > 0
              ? "Your saved properties, plus similar picks by location and budget"
              : "Properties you've saved, all in one place"}
          </p>
        </div>
        <Link to="/customer-profile?tab=shortlist" className="home-shortlist__view-all">
          View all ({total})
        </Link>
      </div>

      <div className="home-shortlist__carousel">
        <button
          type="button"
          className="home-shortlist__arrow home-shortlist__arrow--prev"
          aria-label="Previous saved properties"
          onClick={() => scrollByCard(-1)}
          disabled={!canPrev}
        >
          <ChevronLeft size={20} aria-hidden="true" />
        </button>

        <ul className={`home-shortlist__list${fillClass}`} ref={trackRef} onScroll={updateArrows}>
          {cards.map((p) => (
            <li key={p._id} className="home-shortlist__item">
              <ShortlistCard property={p} saved onHeart={toggleHeart} />
            </li>
          ))}
          {recommendations.map(({ property, reasons }) => (
            <li key={property._id} className="home-shortlist__item">
              <ShortlistCard property={property} saved={false} reasons={reasons} onHeart={toggleHeart} />
            </li>
          ))}
        </ul>

        <button
          type="button"
          className="home-shortlist__arrow home-shortlist__arrow--next"
          aria-label="Next saved properties"
          onClick={() => scrollByCard(1)}
          disabled={!canNext}
        >
          <ChevronRight size={20} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};

export default HomeShortlist;
