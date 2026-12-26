import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const get = vi.fn();
vi.mock("../../../../api/api", () => ({ default: { get: (...args) => get(...args) } }));
vi.mock("../../../../contexts/CityContext", () => ({ useCity: () => ({ city: "Mumbai" }) }));
const compare = { compareList: [], addToCompare: vi.fn(), removeFromCompare: vi.fn() };
vi.mock("../../../../contexts/CompareContext", () => ({ useCompare: () => compare }));
const heart = { isSaved: false, handleToggleHeart: vi.fn() };
vi.mock("../../../../hooks/useHeartProperty", () => ({ default: () => heart }));
const navigate = vi.fn();
vi.mock("react-router-dom", async (importOriginal) => ({
  ...(await importOriginal()),
  useNavigate: () => navigate,
}));

import RecentlyAdded from "../RecentlyAdded";

const renderSection = (client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) =>
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <RecentlyAdded />
      </MemoryRouter>
    </QueryClientProvider>
  );

const listing = {
  _id: "p1",
  title: "Sea View Towers",
  locality: "Andheri",
  city: "Mumbai",
  price: 15000000,
  bhk: 2,
  propertyType: "Flats/Apartments",
  listedBy: "developer",
  developerName: "Acme Builders",
  createdAt: new Date().toISOString(),
};

describe("RecentlyAdded", () => {
  beforeEach(() => {
    get.mockReset();
    navigate.mockReset();
  });

  it("asks for the 3 newest listings in the city and shows a card for each", async () => {
    get.mockResolvedValue({ data: [listing] });
    renderSection();

    expect(await screen.findByRole("heading", { name: "Sea View Towers" })).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith("/api/properties/recent?limit=3&city=Mumbai");
    expect(screen.getByRole("heading", { name: /new launch projects in mumbai/i })).toBeInTheDocument();
    expect(screen.getByText("2 BHK")).toBeInTheDocument();
  });

  it("does not invent a BHK when the listing has none", async () => {
    get.mockResolvedValue({ data: [{ ...listing, bhk: undefined }] });
    renderSection();

    await screen.findByRole("heading", { name: "Sea View Towers" });
    expect(screen.queryByText(/BHK/)).not.toBeInTheDocument();
  });

  it("does not show who posted the listing", async () => {
    get.mockResolvedValue({ data: [listing] });
    renderSection();

    await screen.findByRole("heading", { name: "Sea View Towers" });
    expect(screen.queryByText(/^by /)).not.toBeInTheDocument();
  });

  it("opens the property and the full list", async () => {
    get.mockResolvedValue({ data: [listing] });
    renderSection();

    fireEvent.click(await screen.findByRole("button", { name: /view details for sea view towers/i }));
    expect(navigate).toHaveBeenLastCalledWith("/property/p1");

    fireEvent.click(screen.getByRole("button", { name: /view all/i }));
    expect(navigate).toHaveBeenLastCalledWith("/properties?city=Mumbai");
  });

  it("saves and compares from the card without opening the property", async () => {
    get.mockResolvedValue({ data: [listing] });
    const client = new QueryClient();
    const full = { ...listing, amenities: ["Gym"] };
    client.setQueryData(["property", "p1"], full);
    renderSection(client);

    fireEvent.click(await screen.findByRole("button", { name: "Save Sea View Towers to shortlist" }));
    expect(heart.handleToggleHeart).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Compare Sea View Towers" }));
    await vi.waitFor(() => expect(compare.addToCompare).toHaveBeenCalledWith(full));
    expect(navigate).not.toHaveBeenCalled();
  });

  it("renders nothing when there are no recent listings", async () => {
    get.mockResolvedValue({ data: [] });
    const { container } = renderSection();
    await vi.waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});
