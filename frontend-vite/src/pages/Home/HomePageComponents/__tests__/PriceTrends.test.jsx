import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const get = vi.fn();
let navCity = "Pune";
vi.mock("../../../../api/api", () => ({ default: { get: (...args) => get(...args) } }));
vi.mock("../../../../contexts/CityContext", () => ({ useCity: () => ({ city: navCity }) }));
// Has its own test; the numbers are checked on the year buttons.
vi.mock("../PriceTrendChart", () => ({ default: ({ activeYear }) => <div data-testid="chart">{activeYear}</div> }));

import PriceTrends from "../PriceTrends";
import { formatChange } from "../priceTrendMath";

const trend = (city, ...prices) => ({
  city,
  projects: 1152,
  series: prices.map((pricePerSqft, i) => ({ year: 2024 + i, pricePerSqft })),
});
const STAGES = [
  {
    city: "Pune",
    total: 1000,
    stages: [
      { stage: "new", count: 0, values: [] },
      { stage: "building", count: 750, values: ["Under Construction"] },
      { stage: "ready", count: 250, values: ["Ready To Move", "Ready to Move"] },
    ],
  },
];
const reply = (data) =>
  get.mockImplementation(async (url) => ({ data: { success: true, data: url.includes("stages") ? STAGES : data } }));
const renderSection = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter><PriceTrends /></MemoryRouter>
    </QueryClientProvider>
  );

describe("PriceTrends", () => {
  beforeEach(() => {
    get.mockReset();
    navCity = "Pune";
  });

  const FIVE_CITIES = [
    trend("Mumbai", 20000, 25000, 30000),
    trend("Pune", 10000, 10000, 11000),
    trend("Delhi", 1, 2),
    trend("Thane", 1, 2),
    trend("Nagpur", 4000, 3000),
  ];

  it("shows the navbar city's growth and the price of every year, latest selected", async () => {
    reply(FIVE_CITIES);
    renderSection();

    expect(await screen.findByRole("heading", { name: "Price trends in Pune" })).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith("/api/price-trends");
    expect(await screen.findByTestId("chart")).toHaveTextContent("2026");
    expect(screen.getByText("+10%")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "2026: ₹11,000 per sq ft" })).toHaveAttribute("aria-pressed", "true");
  });

  it("shows the city's listings by stage, linked to the same filters, and drops the card for a city without any", async () => {
    reply(FIVE_CITIES);
    renderSection();

    expect(await screen.findByText("1,000 for sale in Pune")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Market analytics" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /New launch/ })).not.toBeInTheDocument();
    expect(screen.getByText("New")).toBeInTheDocument(); // shown as 0, with nothing to open
    expect(screen.getByText("75%")).toHaveTextContent("Under construction"); // the largest stage starts selected
    fireEvent.mouseEnter(screen.getByRole("link", { name: /^Ready to move/ }));
    expect(screen.getByText("25%")).toHaveTextContent("Ready to move");
    expect(screen.getByRole("link", { name: "Ready to move: 250 listings, 25%" })).toHaveAttribute(
      "href",
      "/properties?city=Pune&possessionStatus=Ready+To+Move&possessionStatus=Ready+to+Move"
    );

    fireEvent.click(screen.getByRole("button", { name: "Mumbai" }));
    expect(screen.queryByRole("heading", { name: "Listings by stage" })).not.toBeInTheDocument();
  });

  it("selects a year on hover", async () => {
    reply(FIVE_CITIES);
    renderSection();

    fireEvent.mouseEnter(await screen.findByRole("button", { name: /^2024/ }));

    expect(await screen.findByTestId("chart")).toHaveTextContent("2024");
  });

  it("switches city from the tabs and from the More cities menu", async () => {
    reply(FIVE_CITIES);
    renderSection();

    fireEvent.click(await screen.findByRole("button", { name: "Mumbai" }));
    expect(screen.getByRole("heading", { name: "Price trends in Mumbai" })).toBeInTheDocument();
    expect(screen.getByText("+50%")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "More cities" }));
    fireEvent.click(screen.getByRole("button", { name: "Nagpur" }));
    expect(screen.queryByRole("group", { name: "More cities" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "More cities: Nagpur" })).toHaveFocus();
    expect(screen.getByRole("heading", { name: "Price trends in Nagpur" })).toBeInTheDocument();
    expect(screen.getByText("-25%")).toBeInTheDocument();
  });

  it("closes the More cities menu on Escape without changing the city", async () => {
    reply(FIVE_CITIES);
    renderSection();

    fireEvent.click(await screen.findByRole("button", { name: "More cities" }));
    expect(screen.getByRole("group", { name: "More cities" })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });

    expect(screen.queryByRole("group", { name: "More cities" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Price trends in Pune" })).toBeInTheDocument();
  });

  it("maps the navbar's Goa to North Goa, and unknown cities to the first one", async () => {
    navCity = "Goa";
    reply([trend("Mumbai", 1, 2), trend("North Goa", 1, 2)]);
    const { unmount } = renderSection();
    expect(await screen.findByRole("heading", { name: /in North Goa/ })).toBeInTheDocument();
    unmount();

    navCity = "Nowhere";
    renderSection();
    expect(await screen.findByRole("heading", { name: /in Mumbai/ })).toBeInTheDocument();
  });

  it.each([
    ["there is no data", () => reply([])],
    ["the request fails", () => get.mockRejectedValue(new Error("down"))],
  ])("hides itself when %s", async (_, arrange) => {
    arrange();
    const { container } = renderSection();
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it("formats changes with a sign and no trailing zero", () => {
    expect([5.83, 6, -1.24, 0.01, -0.01].map(formatChange)).toEqual(["+5.8%", "+6%", "-1.2%", "0%", "0%"]);
  });
});
