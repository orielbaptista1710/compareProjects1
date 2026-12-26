import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import API from "../../../api/api";
import { formatIndianNumber } from "../../../utils/formatters";
import "./ListingStages.css";

const STAGE_LABELS = {
  new: { short: "New", full: "New launch" },
  building: { short: "Building", full: "Under construction" },
  ready: { short: "Ready", full: "Ready to move" },
};

const formatShare = (share) => `${share > 0 && share < 1 ? "<1" : Math.round(share)}%`;

const fetchStages = async () => {
  const res = await API.get("/api/discover/stages");
  if (!res?.data?.success) throw new Error("Listing stages unavailable");
  return Array.isArray(res.data.data) ? res.data.data : [];
};

// Same filters the counts were made with, so the page shows the same number.
const toHref = (city, values) =>
  `/properties?${new URLSearchParams([["city", city], ...values.map((v) => ["possessionStatus", v])])}`;

// Same look as the price card: title and big number on top, chart below, a navy
// pill on the selected stage (the largest, until the visitor points at another).
// Each column is 100% of the city's listings, filled up to the stage's share.
// Bars grow when the chart is on screen and move when the city changes.
const StageBars = ({ row }) => {
  const ref = useRef(null);
  const [shown, setShown] = useState(() => typeof IntersectionObserver === "undefined");
  const [picked, setPicked] = useState(null);

  useEffect(() => {
    if (shown) return undefined;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && setShown(true), { threshold: 0.4 });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [shown]);

  const largest = row.stages.reduce((a, b) => (b.count > a.count ? b : a));
  const active = row.stages.find((s) => s.stage === picked && s.count > 0) ?? largest;
  const shareOf = (count) => formatShare((count / row.total) * 100);

  return (
    <>
      <div className="listing-stages__head">
        <div>
          <h3 className="listing-stages__title">Listings by stage</h3>
          <p className="listing-stages__note">{formatIndianNumber(row.total)} for sale in {row.city}</p>
        </div>
        <p className="listing-stages__share">
          {shareOf(active.count)}
          <span>{STAGE_LABELS[active.stage].full}</span>
        </p>
      </div>

      <ul ref={ref} className="listing-stages__chart">
        {row.stages.map(({ stage, count, values }) => {
          const { short, full } = STAGE_LABELS[stage];
          const column = (
            <>
              <span className="listing-stages__count">{formatIndianNumber(count)}</span>
              <span className="listing-stages__track">
                <span className="listing-stages__bar" style={{ transform: `translateY(min(${shown ? 100 - (count / row.total) * 100 : 100}%, 100% - ${count ? 6 : 0}px))` }} />
              </span>
              <span className="listing-stages__label">{short}</span>
            </>
          );
          return (
            <li key={stage} data-stage={stage} data-active={stage === active.stage || undefined}>
              {count > 0 ? (
                <Link
                  to={toHref(row.city, values)}
                  className="listing-stages__column"
                  aria-label={`${full}: ${formatIndianNumber(count)} listings, ${shareOf(count)}`}
                  onMouseEnter={() => setPicked(stage)}
                  onFocus={() => setPicked(stage)}
                >
                  {column}
                </Link>
              ) : (
                <span className="listing-stages__column">{column}</span>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
};

// "Listings by stage" card of the Home "Market analytics" section.
const ListingStages = ({ city }) => {
  const { data = [], isPending } = useQuery({
    queryKey: ["listing-stages"],
    queryFn: fetchStages,
    staleTime: 5 * 60_000, // matches the server-side cache TTL
  });
  const row = data.find((c) => c.city === city);

  // No listings here, or the request failed: the price card takes the full width.
  if (!isPending && !row) return null;

  return (
    <div className="listing-stages" role="group" aria-label="Listings by stage" aria-busy={isPending}>
      {row && <StageBars row={row} />}
    </div>
  );
};

export default ListingStages;
