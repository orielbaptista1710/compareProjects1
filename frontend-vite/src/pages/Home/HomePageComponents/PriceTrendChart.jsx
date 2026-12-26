// The price line, drawn as plain SVG (a chart library for one line was 375 KB).
// Only the picture; the year buttons on top of it live in PriceTrends.jsx.
import { formatCurrency } from "../../../utils/formatters";
import { chartPoints, smoothPath } from "./priceTrendMath";

// The SVG stretches to the card, so the dots and the pill are HTML placed by
// percentage: they stay round and readable at any width.
const PriceTrendChart = ({ series, activeYear }) => {
  const points = chartPoints(series);
  const active = points.find((p) => p.year === activeYear);

  return (
    <div className="price-trends__canvas">
      {/* key: a new city draws its line from the left again */}
      <svg key={smoothPath(points)} viewBox="0 0 100 100" preserveAspectRatio="none">
        <defs>
          <linearGradient id="price-trends-line" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="100" y2="0">
            <stop offset="0%" stopColor="var(--color-primary-light)" />
            <stop offset="55%" stopColor="var(--color-primary)" />
            <stop offset="100%" stopColor="var(--color-primary-deep)" />
          </linearGradient>
        </defs>
        <path d={smoothPath(points)} fill="none" stroke="url(#price-trends-line)" strokeWidth={3} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      {points.filter((p) => p !== active).map(({ year, x, y }) => (
        <span key={year} className="price-trends__dot" style={{ left: `${x}%`, top: `${y}%` }} />
      ))}
      {active && (
        <>
          <span className="price-trends__stem" style={{ left: `${active.x}%`, top: `${active.y}%` }} />
          <span className="price-trends__pill" style={{ "--x": `${active.x}%`, top: `${active.y}%` }}>
            {formatCurrency(active.pricePerSqft)}
          </span>
        </>
      )}
    </div>
  );
};

export default PriceTrendChart;
