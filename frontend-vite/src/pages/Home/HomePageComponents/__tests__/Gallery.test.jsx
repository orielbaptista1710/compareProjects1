import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const get = vi.fn();
vi.mock("../../../../api/api", () => ({ default: { get: (...args) => get(...args) } }));
let mockCity = "Mumbai";
vi.mock("../../../../contexts/CityContext", () => ({ useCity: () => ({ city: mockCity }) }));
const navigate = vi.fn();
vi.mock("react-router-dom", async (importOriginal) => ({
  ...(await importOriginal()),
  useNavigate: () => navigate,
}));

import Gallery from "../Gallery";

const renderSection = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <Gallery />
      </MemoryRouter>
    </QueryClientProvider>
  );

const listing = (id, locality, city = "Mumbai") => ({ _id: id, locality, city });

describe("Gallery (Find your city)", () => {
  beforeEach(() => {
    get.mockReset();
    navigate.mockReset();
    mockCity = "Mumbai";
  });

  it("shows one card per locality of the chosen city, merging spellings", async () => {
    get.mockResolvedValue({
      data: { data: [listing("1", "Andheri"), listing("2", "andheri "), listing("3", "Powai"), listing("4", "")] },
    });
    renderSection();

    expect(await screen.findByRole("button", { name: "Explore properties in Andheri" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Explore properties in Powai" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Explore properties in/ })).toHaveLength(2);
    expect(get).toHaveBeenCalledWith("/api/properties?limit=60&city=Mumbai");
  });

  it("opens the property list for the clicked locality", async () => {
    get.mockResolvedValue({ data: { data: [listing("1", "Powai")] } });
    renderSection();

    fireEvent.click(await screen.findByRole("button", { name: "Explore properties in Powai" }));
    expect(navigate).toHaveBeenCalledWith("/properties?city=Mumbai&locality=Powai");
  });

  it("shows cities when no city is chosen", async () => {
    mockCity = null;
    get.mockResolvedValue({ data: { data: [listing("1", "Andheri", "Mumbai"), listing("2", "Baner", "Pune")] } });
    renderSection();

    expect(await screen.findByRole("button", { name: "Explore properties in Pune" })).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith("/api/properties?limit=60");
  });

  it("hides the section when there are no listings", async () => {
    get.mockResolvedValue({ data: { data: [] } });
    const { container } = renderSection();
    await vi.waitFor(() => expect(get).toHaveBeenCalled());
    expect(container.querySelector(".gal-section")).toBeNull();
  });
});
