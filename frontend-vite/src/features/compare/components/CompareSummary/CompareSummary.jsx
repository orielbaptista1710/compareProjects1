import { useMemo } from "react";
import { Crown } from "lucide-react";
import { getBestPick } from "../../../../utils/compareScoring";
import { formatCurrencyShort } from "../../../../utils/formatters";
import "./CompareSummary.css";

const isValidNumber = (value) => typeof value === "number" && Number.isFinite(value);

const Stat = ({ label, value }) => (
  <div className="cs-stat">
    <dt>{label}</dt>
    <dd>{value}</dd>
  </div>
);

// Key numbers and our pick, on the blue panel above the compare table.
const CompareSummary = ({ properties = [] }) => {
  const bestPick = useMemo(() => getBestPick(properties), [properties]);

  if (properties.length < 2) return null;

  const cities = [...new Set(properties.map((p) => p.city).filter(Boolean))];
  const prices = properties.map((p) => p.price).filter(isValidNumber);
  const min = Math.min(...prices);
  const max = Math.max(...prices);

  return (
    <section className="compare-summary" aria-label="Comparison summary">
      <dl className="cs-stats">
        <Stat label="Properties" value={`${properties.length} selected`} />
        {cities.length > 0 && <Stat label={cities.length === 1 ? "City" : "Cities"} value={cities.join(", ")} />}
        {prices.length > 0 && (
          <Stat
            label="Price range"
            value={min === max ? formatCurrencyShort(min) : `${formatCurrencyShort(min)} – ${formatCurrencyShort(max)}`}
          />
        )}
        {max > min && <Stat label="Price difference" value={formatCurrencyShort(max - min)} />}
      </dl>

      {bestPick && (
        <aside className="cs-pick" aria-label="Comparison recommendation">
          <Crown className="cs-pick__icon" size={20} strokeWidth={1.75} aria-hidden="true" />
          <p className="cs-pick__text">
            Best overall balance: <strong>{bestPick.title || "this property"}</strong>
          </p>
          {bestPick.comparisonReasons.length > 0 && (
            <ul className="cs-pick__reasons">
              {bestPick.comparisonReasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          )}
        </aside>
      )}
    </section>
  );
};

export default CompareSummary;
