import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import API from "../../../api/api";
import { CityProvider, useCity } from "../../../contexts/CityContext";
import PopularSearchChips from "../PopularSearchChips";

vi.mock("../../../api/api", () => ({ default: { get: vi.fn() } }));

const EMPTY = { residential: [], commercial: [], retail: [], industrial: [], plot: [] };

const renderChips = (data) => {
  API.get.mockResolvedValue({ data: { success: true, data: { ...EMPTY, ...data } } });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <CityProvider>
        <MemoryRouter>
          <PopularSearchChips />
        </MemoryRouter>
      </CityProvider>
    </QueryClientProvider>
  );
};

beforeEach(() => vi.clearAllMocks());

describe("PopularSearchChips", () => {
  it("links each chip to its /properties search and switches category", async () => {
    renderChips({
      residential: [{ label: "Flats in Mumbai", params: { city: "Mumbai", propertyType: ["Flat", "Villa"] } }],
      commercial: [{ label: "Offices in BKC", params: { city: "Mumbai" } }],
    });

    const chip = await screen.findByRole("link", { name: "Flats in Mumbai" });
    expect(chip).toHaveAttribute("href", "/properties?city=Mumbai&propertyType=Flat&propertyType=Villa");

    fireEvent.click(screen.getByRole("button", { name: "Commercial" }));
    expect(await screen.findByRole("link", { name: "Offices in BKC" })).toBeInTheDocument();
  });

  it("asks for the navbar city, names it, and reloads when the city changes", async () => {
    API.get.mockImplementation(async (_url, { params: { city } }) => ({
      // Thane has no listings, so the server answers with links for all of India
      data: { success: true, city: city === "Thane" ? null : city, data: { ...EMPTY, residential: [{ label: `Flats for ${city}`, params: { city } }] } },
    }));
    const Switch = () => {
      const { setCity } = useCity();
      return ["Pune", "Thane"].map((c) => <button key={c} onClick={() => setCity(c)}>{c}</button>);
    };
    render(
      <QueryClientProvider client={new QueryClient()}>
        <CityProvider>
          <MemoryRouter>
            <Switch />
            <PopularSearchChips />
          </MemoryRouter>
        </CityProvider>
      </QueryClientProvider>
    );
    fireEvent.click(screen.getByRole("button", { name: "Pune" }));
    expect(await screen.findByText("Popular searches in Pune")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Flats for Pune" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Thane" }));
    expect(await screen.findByText("Popular searches")).toBeInTheDocument();
  });

  it("caps the list at 8 chips", async () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ label: `Search ${i}`, params: { q: String(i) } }));
    renderChips({ residential: many });
    await screen.findByRole("link", { name: "Search 0" });
    expect(screen.getAllByRole("link")).toHaveLength(8);
  });

  it("renders nothing when there are no popular searches", async () => {
    const { container } = renderChips({});
    await new Promise((r) => setTimeout(r, 0));
    expect(container).toBeEmptyDOMElement();
  });

  it("ignores the old plain-string response shape instead of rendering broken links", async () => {
    const { container } = renderChips({ residential: ["Andheri", "Powai"] });
    await new Promise((r) => setTimeout(r, 0));
    expect(container).toBeEmptyDOMElement();
  });

  it("renders nothing when the request fails", async () => {
    API.get.mockRejectedValue(new Error("network"));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { container } = render(
      <QueryClientProvider client={client}>
        <CityProvider>
          <MemoryRouter>
            <PopularSearchChips />
          </MemoryRouter>
        </CityProvider>
      </QueryClientProvider>
    );
    await new Promise((r) => setTimeout(r, 0));
    expect(container).toBeEmptyDOMElement();
  });
});
