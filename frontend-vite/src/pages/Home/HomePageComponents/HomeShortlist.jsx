// Home row of the logged-in customer's saved (hearted) properties.
// Data is already loaded by CustomerActivityContext; guests get an empty list.
// With fewer than 4 saved, the empty slots are filled with recommendations
// picked from recent listings in the React Query cache: the few RecentlyAdded
// loaded, plus a bigger pool fetched here only when there are slots to fill.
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
import { QueryClientContext, useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check, Heart, MapPin, Scale, Sparkles } from "lucide-react";
import API from "../../../api/api";
import { CustomerActivityContext } from "../../../contexts/CustomerActivityContext";
import useCompareToggle from "../../../hooks/useCompareToggle";
import { getOptimizedPropertyImage, getPropertyLocation } from "../../../utils/propertyHelpers";
import { bhkLabel, formatCurrencyShort } from "../../../utils/formatters";
import { getShortlistRecommendations } from "./shortlistRecommendations";
import "./HomeShortlist.css";

const MAX_CARDS = 8;
const MIN_ROW = 4;
const CACHE_KEY = "recent-properties";
const POOL_SIZE = 12; // covers up to 3 saved ones among the newest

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

const ShortlistCard = ({ property: p, saved, onHeart, compared, onCompare }) => {
  const location = getPropertyLocation(p);
  const price = p.price ? formatCurrencyShort(p.price) : null;
  const name = p.title ?? "property";
  const facts = [bhkLabel(p.bhk, p.propertyType), p.propertyType].filter(Boolean);

  return (
    <article className="home-shortlist__card">
      <Link to={`/property/${p._id}`} className="home-shortlist__link">
        <div className="home-shortlist__photo">
          <img
            className="home-shortlist__img"
            src={getOptimizedPropertyImage(p, { width: 600, height: 360, crop: "fill" })}
            alt=""
            loading="lazy"
            width="600"
            height="360"
          />
          {price && <p className="home-shortlist__price">{price}</p>}
        </div>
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
          {facts.length > 0 && <p className="home-shortlist__facts">{facts.join(" · ")}</p>}
        </div>
      </Link>

      <div className="home-shortlist__actions">
        <button
          type="button"
          className="home-shortlist__btn"
          aria-label={compared ? `Remove ${name} from compare` : `Compare ${name}`}
          onClick={() => onCompare(p)}
        >
          {compared ? <Check size={16} aria-hidden="true" /> : <Scale size={16} aria-hidden="true" />}
          {compared ? "Added" : "Compare"}
        </button>
        {/* Opens the property page's own enquiry pop-up (QuickLinks.jsx) */}
        <Link
          to={`/property/${p._id}`}
          state={{ enquire: true }}
          className="home-shortlist__btn home-shortlist__btn--primary"
          aria-label={`Enquire about ${name}`}
        >
          Enquire
        </Link>
      </div>

      {onHeart && (
        <button
          type="button"
          className={`home-shortlist__heart${saved ? " home-shortlist__heart--saved" : ""}`}
          aria-label={saved ? `Remove ${name} from shortlist` : `Save ${name} to shortlist`}
          aria-pressed={saved}
          onClick={(e) => onHeart(p._id, e.currentTarget)}
        >
          <Heart size={18} aria-hidden="true" />
        </button>
      )}
    </article>
  );
};

const HomeShortlist = () => {
  const { heartProperties = [], heartPagination, loading, activityReady, toggleHeart } =
    useContext(CustomerActivityContext) ?? {};
  const handleHeart = async (id, button) => {
    try {
      await toggleHeart(id, button);
    } catch {
      // toggleHeart has already undone the change and shown the error toast
    }
  };
  const cards = useMemo(() => (heartProperties ?? []).slice(0, MAX_CARDS), [heartProperties]);
  // RecentlyAdded loads only 3, which can all be saved already. The result is
  // read through useCachedListings; if it fails, those 3 are still used.
  const { isLoading: picking } = useQuery({
    queryKey: [CACHE_KEY, "shortlist-pool"],
    queryFn: async () => {
      const res = await API.get(`/api/properties/recent?limit=${POOL_SIZE}`);
      return Array.isArray(res.data) ? res.data : [];
    },
    enabled: !loading && cards.length > 0 && cards.length < MIN_ROW,
    staleTime: 5 * 60 * 1000,
    retry: false, // the row waits for this
  });

  // The list this page started with. Any other comes from a heart clicked since.
  const [startList, setStartList] = useState(null);
  if (activityReady && !startList) setStartList(heartProperties);
  const clicked = startList && heartProperties !== startList;

  // The cards on screen. The row opens once they are all known, so it doesn't
  // rearrange itself after opening, and it keeps them while it closes.
  const [shownCards, setShownCards] = useState(EMPTY);
  const hasCards = !loading && cards.length > 0;
  if (hasCards && cards !== shownCards && (shownCards.length > 0 || !picking)) setShownCards(cards);
  const open = hasCards && shownCards.length > 0;
  const listings = useCachedListings();
  const { compareIds, toggleCompare } = useCompareToggle();

  const recommendations = useMemo(
    () =>
      shownCards.length > 0 && shownCards.length < MIN_ROW
        ? getShortlistRecommendations(shownCards, listings, MIN_ROW - shownCards.length)
        : [],
    [shownCards, listings]
  );

  const shown = shownCards.length + recommendations.length;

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

  const total = heartPagination?.total ?? heartProperties.length;
  const fillClass = shown < MIN_ROW ? ` home-shortlist__list--fill-${shown}` : "";

  // The slot is always there, so the first save slides the row open.
  return (
    <div
      className={`home-shortlist-slot${open ? " home-shortlist-slot--open" : ""}${clicked ? " home-shortlist-slot--clicked" : ""}`}
      inert={!open}
      onTransitionEnd={(e) => !open && e.target === e.currentTarget && setShownCards(EMPTY)}
    >
    <div className="home-shortlist-slot__clip">
    {shownCards.length > 0 && (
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
        <div className="home-shortlist__controls">
          <div className="home-shortlist__arrows">
            <button
              type="button"
              className="home-shortlist__arrow"
              aria-label="Previous saved properties"
              onClick={() => scrollByCard(-1)}
              disabled={!canPrev}
            >
              <ArrowLeft size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="home-shortlist__arrow"
              aria-label="Next saved properties"
              onClick={() => scrollByCard(1)}
              disabled={!canNext}
            >
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </div>
          <Link to="/customer-profile?tab=shortlist" className="home-shortlist__view-all">
            View all ({total})
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </div>

      <ul className={`home-shortlist__list${fillClass}`} ref={trackRef} onScroll={updateArrows}>
        {shownCards.map((p) => (
          <li key={p._id} className="home-shortlist__item">
            <ShortlistCard
              property={p}
              saved
              onHeart={toggleHeart && handleHeart}
              compared={compareIds.has(p._id)}
              onCompare={toggleCompare}
            />
          </li>
        ))}
        {recommendations.map(({ property }) => (
          <li key={property._id} className="home-shortlist__item">
            <ShortlistCard
              property={property}
              saved={false}
              onHeart={toggleHeart && handleHeart}
              compared={compareIds.has(property._id)}
              onCompare={toggleCompare}
            />
          </li>
        ))}
      </ul>
    </div>
    )}
    </div>
    </div>
  );
};

export default HomeShortlist;
