import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import BrowseByType from "../BrowseByType";

const renderSection = () =>
  render(
    <MemoryRouter>
      <BrowseByType />
    </MemoryRouter>
  );

describe("BrowseByType", () => {
  afterEach(() => {
    vi.doUnmock("../../../../assests/constants/propertyTypeConfig");
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it("shows Residential and Commercial side by side, each with its own tiles", () => {
    renderSection();

    expect(screen.getByRole("heading", { name: /browse by property type/i })).toBeInTheDocument();
    const residential = screen.getByRole("region", { name: "Residential" });
    const commercial = screen.getByRole("region", { name: "Commercial" });
    expect(within(residential).getAllByRole("link")).toHaveLength(3);
    expect(within(commercial).getAllByRole("link")).toHaveLength(5);
  });

  it("gives every tile an icon, and shows no BHK", () => {
    const { container } = renderSection();

    expect(container.querySelectorAll(".home-bbt__chip .home-bbt__icon svg")).toHaveLength(8);
    expect(screen.queryByRole("link", { name: /bhk/i })).not.toBeInTheDocument();
  });

  it("links tiles to the filtered Properties page, URL-encoding slashes and spaces", () => {
    renderSection();

    expect(screen.getByRole("link", { name: /villa/i })).toHaveAttribute(
      "href",
      "/properties?propertyType=Villa"
    );
    expect(screen.getByRole("link", { name: /flats \/ apartments/i })).toHaveAttribute(
      "href",
      "/properties?propertyType=Flats%2FApartments"
    );
    expect(screen.getByRole("link", { name: /office space/i })).toHaveAttribute(
      "href",
      "/properties?propertyType=Office%20Space"
    );
    expect(screen.getByRole("link", { name: /industrial warehouse \/ godown/i })).toHaveAttribute(
      "href",
      "/properties?propertyType=Industrial%20Warehouse%2FGodown"
    );
  });

  it("renders nothing when there are no property-type groups", async () => {
    vi.resetModules();
    vi.doMock("../../../../assests/constants/propertyTypeConfig", () => ({
      PROPERTY_TYPE_CONFIG: [{ group: "BHK", key: "bhk", target: "bhk", items: [] }],
    }));
    const { default: EmptyBrowseByType } = await import("../BrowseByType");

    const { container } = render(
      <MemoryRouter>
        <EmptyBrowseByType />
      </MemoryRouter>
    );

    expect(container).toBeEmptyDOMElement();
  });
});
