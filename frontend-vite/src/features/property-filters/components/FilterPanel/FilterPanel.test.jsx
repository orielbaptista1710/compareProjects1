import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import FilterPanel from "./FilterPanel";
import API from "../../../../api/api";
import { useCity } from "../../../../contexts/CityContext";

vi.mock("../../../../api/api", () => ({ default: { get: vi.fn() } }));
vi.mock("../../../../contexts/CityContext", () => ({ useCity: vi.fn() }));

const OPTIONS = {
  propertyTypeOptions: ["Flats/Apartments", "Villa"],
  furnishingOptions: ["Furnished"],
  facingOptions: ["east"],
  parkingOptions: ["Covered"],
  possessionStatusOptions: ["Ready"],
  floorLabelOptions: ["Ground"],
  amenitiesOptions: ["Gym"],
};

const renderPanel = (props = {}) => {
  const handlers = {
    onFilterChange: vi.fn(),
    onClearAll: vi.fn(),
    onSearchChange: vi.fn(),
  };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <FilterPanel
        filters={{}}
        filterOptions={OPTIONS}
        searchQuery=""
        {...handlers}
        {...props}
      />
    </QueryClientProvider>
  );
  return handlers;
};

beforeEach(() => {
  vi.clearAllMocks();
  useCity.mockReturnValue({ city: "" });
  API.get.mockResolvedValue({ data: { localities: ["Baner"] } });
});

const showMore = () => userEvent.click(screen.getByRole("button", { name: /more filters/i }));

describe("FilterPanel", () => {
  it("keeps the less used filters behind 'More filters', saying how many are on", async () => {
    renderPanel({ filters: { facing: ["east"], reraApproved: "true", developer: [], saleType: "" } });
    expect(screen.queryByRole("button", { name: /facing/i })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "More filters 2 on" }));
    expect(screen.getByRole("button", { name: /facing/i })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /fewer filters/i }));
    expect(screen.queryByRole("button", { name: /facing/i })).not.toBeInTheDocument();
  });

  it("offers 1 RK, and Posted by with several picks, except on the Projects page", async () => {
    const { onFilterChange } = renderPanel({ filters: { postedBy: ["owner"] } });
    await userEvent.click(screen.getByRole("button", { name: "1 RK" }));
    expect(onFilterChange).toHaveBeenLastCalledWith("bhk", ["0"]);
    await showMore();
    await userEvent.click(screen.getByRole("button", { name: /posted by/i }));
    await userEvent.click(screen.getByRole("button", { name: "Agent" }));
    expect(onFilterChange).toHaveBeenLastCalledWith("postedBy", ["owner", "agent"]);
  });

  it("hides Posted by when the page is already limited to developers", async () => {
    renderPanel({ filters: { listedBy: "developer" } });
    await showMore();
    expect(screen.queryByRole("button", { name: /posted by/i })).not.toBeInTheDocument();
  });

  it("asks for the move-in date on rentals only", async () => {
    renderPanel();
    expect(screen.queryByRole("button", { name: /available from/i })).not.toBeInTheDocument();
    const { onFilterChange } = renderPanel({ filters: { intent: "rent" } });
    await userEvent.click(screen.getByRole("button", { name: "Within 15 days" }));
    expect(onFilterChange).toHaveBeenLastCalledWith("availableBy", ["15d"]);
  });

  it("renders every section toggle as a button", async () => {
    renderPanel();
    await showMore();
    for (const name of [
      /^search/i,
      /^budget/i,
      /^area/i,
      /property type/i,
      /bhk type/i,
      /furnishing/i,
      /facing/i,
      /parking/i,
      /possession status/i,
      /floor preference/i,
      /amenities/i,
      /bathrooms/i,
      /developer/i,
      /new or resale/i,
      /property age/i,
      /^posted by/i,
      /^posted$/i,
      /show only/i,
    ]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
  });

  const open = (name) => userEvent.click(screen.getByRole("button", { name }));

  it("picks one posted date at a time and clears it on a second tap", async () => {
    const { onFilterChange } = renderPanel({ filters: { postedWithin: "7" } });
    await showMore();
    await open(/^posted$/i);
    await userEvent.click(screen.getByRole("button", { name: "Last month" }));
    expect(onFilterChange).toHaveBeenLastCalledWith("postedWithin", "30");
    await userEvent.click(screen.getByRole("button", { name: "Last week" }));
    expect(onFilterChange).toHaveBeenLastCalledWith("postedWithin", "");
  });

  it("turns one 'show only' filter on or off without touching the others", async () => {
    const { onFilterChange } = renderPanel({ filters: { hasPhotos: "true" } });
    await showMore();
    await open(/show only/i);
    await userEvent.click(screen.getByLabelText("RERA registered"));
    expect(onFilterChange).toHaveBeenLastCalledWith("reraApproved", "true");
    await userEvent.click(screen.getByLabelText("With photos"));
    expect(onFilterChange).toHaveBeenLastCalledWith("hasPhotos", "");
    expect(onFilterChange).toHaveBeenCalledTimes(2);
  });

  it("offers developers from the API and keeps a picked one in the list", async () => {
    API.get.mockResolvedValue({ data: { developers: ["Lodha Group", "Godrej Properties"] } });
    const { onFilterChange } = renderPanel({ filters: { developer: ["Picked Builder"] } });
    await showMore();
    await open(/^developer/i);
    expect(screen.getByLabelText("Picked Builder")).toBeChecked();
    await userEvent.click(await screen.findByLabelText("Lodha Group"));
    expect(onFilterChange).toHaveBeenCalledWith("developer", ["Picked Builder", "Lodha Group"]);
  });

  it("has no new / resale choice for rentals", async () => {
    renderPanel({ filters: { intent: "rent" } });
    await showMore();
    expect(screen.queryByRole("button", { name: /new or resale/i })).not.toBeInTheDocument();
  });

  it("hides the Localities section until a city is selected", () => {
    renderPanel();
    expect(screen.queryByRole("button", { name: /localities/i })).not.toBeInTheDocument();
  });

  it("shows the Localities section when a city is selected", () => {
    useCity.mockReturnValue({ city: "Pune" });
    renderPanel();
    expect(screen.getByRole("button", { name: /localities/i })).toBeInTheDocument();
  });

  it("calls onClearAll from the Clear all button", async () => {
    const { onClearAll } = renderPanel();
    await userEvent.click(screen.getByRole("button", { name: "Clear all filters" }));
    expect(onClearAll).toHaveBeenCalledTimes(1);
  });

  it("sends search text through onSearchChange", async () => {
    const { onSearchChange } = renderPanel();
    await userEvent.type(screen.getByLabelText("Search properties"), "a");
    expect(onSearchChange).toHaveBeenCalledWith("a");
  });

  it("reports a property type pick via onFilterChange", async () => {
    const { onFilterChange } = renderPanel();
    await userEvent.click(screen.getByRole("checkbox", { name: /villa/i }));
    expect(onFilterChange).toHaveBeenCalledWith("propertyType", ["Villa"]);
  });

  it("reports a BHK pick via onFilterChange", async () => {
    const { onFilterChange } = renderPanel();
    const section = screen.getByRole("button", { name: /bhk type/i }).closest("section, div");
    await userEvent.click(within(section.parentElement).getByText("3 BHK"));
    expect(onFilterChange).toHaveBeenCalledWith("bhk", ["3"]);
  });
});
