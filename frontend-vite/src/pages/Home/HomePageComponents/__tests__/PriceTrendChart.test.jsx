import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import PriceTrendChart from "../PriceTrendChart";
import { chartPoints, smoothPath } from "../priceTrendMath";

const series = [100, 300, 200, 200].map((pricePerSqft, i) => ({ year: 2023 + i, pricePerSqft }));

describe("PriceTrendChart", () => {
  it("shows the selected year's price and a dot for every other year", () => {
    const { container } = render(<PriceTrendChart series={series} activeYear={2024} />);
    expect(screen.getByText("₹300")).toHaveStyle({ top: "0%" });
    expect(container.querySelectorAll(".price-trends__dot")).toHaveLength(3);
  });

  it("centres years in equal columns, lowest price at the bottom, equal prices halfway", () => {
    expect(chartPoints(series).map(({ x, y }) => [x, y])).toEqual([[12.5, 100], [37.5, 0], [62.5, 50], [87.5, 50]]);
    expect(chartPoints(series.slice(2)).map((p) => p.y)).toEqual([50, 50]);
  });

  it("draws a curve through every point that never leaves the price range", () => {
    const ys = [...smoothPath(chartPoints(series)).matchAll(/,(-?[\d.]+)/g)].map((m) => Number(m[1]));
    expect(ys).toHaveLength(10);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...ys)).toBeLessThanOrEqual(100);
    expect(smoothPath(chartPoints(series.slice(0, 2)))).toMatch(/^M25,100C.* 75,0$/); // two years: still a line
  });
});
