import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import BrowseByType from "../BrowseByType";

const renderTiles = () =>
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

  it("renders one combined carousel inside a router", () => {
    renderTiles();

    expect(
      screen.getByRole("heading", { name: /browse by property type/i })
    ).toBeInTheDocument();
    expect(screen.getAllByRole("list")).toHaveLength(1);
  });

  it("shows a brand-coloured icon and a centred name on every card", () => {
    const { container } = renderTiles();
    expect(container.querySelectorAll(".home-bbt__card .home-bbt__icon svg")).toHaveLength(8);
    expect(container.querySelectorAll(".home-bbt__card img")).toHaveLength(0);
    expect(container.querySelectorAll(".home-bbt__card .home-bbt__name")).toHaveLength(8);
  });

  it("links the Villa card to the filtered Properties page", () => {
    renderTiles();

    expect(screen.getByRole("link", { name: /villa/i })).toHaveAttribute(
      "href",
      "/properties?propertyType=Villa"
    );
  });

  it("renders exactly 8 cards (Residential 3 + Commercial 5, no BHK)", () => {
    renderTiles();

    expect(screen.getAllByRole("link")).toHaveLength(8);
    expect(screen.queryByRole("link", { name: /bhk/i })).not.toBeInTheDocument();
  });

  it("URL-encodes values that contain a slash or spaces", () => {
    renderTiles();

    expect(screen.getByRole("link", { name: /flats \/ apartments/i })).toHaveAttribute(
      "href",
      "/properties?propertyType=Flats%2FApartments"
    );
    expect(screen.getByRole("link", { name: /office space/i })).toHaveAttribute(
      "href",
      "/properties?propertyType=Office%20Space"
    );
    expect(
      screen.getByRole("link", { name: /industrial warehouse \/ godown/i })
    ).toHaveAttribute("href", "/properties?propertyType=Industrial%20Warehouse%2FGodown");
  });

  it("scrolls the carousel forward and back with the arrows", () => {
    renderTiles();
    const track = screen.getByRole("list");
    track.scrollBy = vi.fn();

    const next = screen.getByRole("button", { name: /next property types/i });
    const prev = screen.getByRole("button", { name: /previous property types/i });
    // At the start there is nothing to go back to.
    expect(prev).toBeDisabled();

    // jsdom has no layout: fake a track wider than its viewport.
    Object.defineProperty(track, "clientWidth", { configurable: true, value: 300 });
    Object.defineProperty(track, "scrollWidth", { configurable: true, value: 2000 });
    fireEvent.scroll(track);
    expect(next).toBeEnabled();

    fireEvent.click(next);
    expect(track.scrollBy).toHaveBeenLastCalledWith(
      expect.objectContaining({ behavior: "smooth" })
    );
    expect(track.scrollBy.mock.calls.at(-1)[0].left).toBeGreaterThanOrEqual(0);

    track.scrollLeft = 500;
    fireEvent.scroll(track);
    expect(prev).toBeEnabled();
    fireEvent.click(prev);
    expect(track.scrollBy.mock.calls.at(-1)[0].left).toBeLessThanOrEqual(0);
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
