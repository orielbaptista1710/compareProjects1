export const percentChange = (from, to) => ((to - from) / from) * 100;

// 5.83 -> "+5.8%", -1.2 -> "-1.2%", 0.01 -> "0%"
export const formatChange = (pct) => {
  const rounded = Number(pct.toFixed(1));
  return `${rounded > 0 ? "+" : ""}${rounded || 0}%`;
};

// Places each year in the middle of an equal column (like the year buttons) and
// each price between the lowest (100) and the highest (0). Both are percentages.
export const chartPoints = (series) => {
  const prices = series.map((p) => p.pricePerSqft);
  const min = Math.min(...prices);
  const range = Math.max(...prices) - min;
  return series.map((p, i) => ({
    ...p,
    x: ((i + 0.5) / series.length) * 100,
    y: range ? 100 - ((p.pricePerSqft - min) / range) * 100 : 50,
  }));
};

// Smooth SVG path through evenly spaced points that never rises above or dips
// below the real prices (monotone cubic, Steffen's method).
export const smoothPath = (points) => {
  const step = points[1].x - points[0].x;
  const rise = points.slice(1).map((p, i) => (p.y - points[i].y) / step);
  const inner = rise.slice(1).map((next, i) => {
    const prev = rise[i];
    if (prev * next <= 0) return 0; // a peak or a dip: flat there
    return 2 * Math.sign(next) * Math.min(Math.abs(prev), Math.abs(next), Math.abs(prev + next) / 4);
  });
  const slope = inner.length
    ? [(3 * rise[0] - inner[0]) / 2, ...inner, (3 * rise.at(-1) - inner.at(-1)) / 2]
    : [rise[0], rise[0]];
  const n = (v) => Number(v.toFixed(2));
  return points.reduce((d, p, i) => {
    if (i === 0) return `M${n(p.x)},${n(p.y)}`;
    const a = points[i - 1];
    const third = step / 3;
    return `${d}C${n(a.x + third)},${n(a.y + slope[i - 1] * third)} ${n(p.x - third)},${n(p.y - slope[i] * third)} ${n(p.x)},${n(p.y)}`;
  }, "");
};
