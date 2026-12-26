import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

import PropertyCard from "../PropertyCard";
import { AuthContext } from "../../../../../contexts/AuthContext";
import { CustomerActivityContext } from "../../../../../contexts/CustomerActivityContext";

const navigateMock = vi.fn();

vi.mock("react-router-dom", () => ({
  useNavigate: () => navigateMock,
}));

function renderCard(props, { heartedIds = [], toggleHeart = vi.fn(), currentUser = { uid: "u1" } } = {}) {
  return render(
    <AuthContext.Provider value={{ currentUser }}>
      <CustomerActivityContext.Provider value={{ heartedIds, toggleHeart }}>
        <PropertyCard {...props} />
      </CustomerActivityContext.Provider>
    </AuthContext.Provider>
  );
}

const flatProperty = {
  _id: "prop-1",
  title: "Sunrise Heights",
  developerName: "Acme Developers",
  city: "Mumbai",
  locality: "Andheri",
  state: "Maharashtra",
  price: 5_000_000,
  bhk: 3,
  area: { value: 1200, unit: "sqft" },
  bathrooms: 2,
  facing: "East",
  parkings: 1,
  description: "A lovely home.",
};

// Mirrors exactly what the backend's grouped aggregation returns for a
// multi-unit project: shared fields at the top, per-unit fields in `units`,
// already sorted cheapest-first.
const groupedProject = {
  _id: "kalpataru-vian-mumbai",
  projectKey: "kalpataru-vian-mumbai",
  title: "3 BHK in Kalpataru Vian",
  projectName: "Vian",
  developerName: "Kalpataru",
  city: "Mumbai",
  locality: "Lokhandwala",
  state: "Maharashtra",
  minPrice: 50_500_000,
  maxPrice: 96_300_000,
  bhkList: [3, 4],
  units: [
    { _id: "unit-3bhk-small", slug: "u1", bhk: 3, price: 50_500_000, area: { value: 1116, unit: "sqft" }, bathrooms: 2, facing: "North", parkings: 1 },
    { _id: "unit-3bhk-large", slug: "u2", bhk: 3, price: 59_100_000, area: { value: 1292, unit: "sqft" }, bathrooms: 2, facing: "East", parkings: 1 },
    { _id: "unit-4bhk", slug: "u3", bhk: 4, price: 96_300_000, area: { value: 2127, unit: "sqft" }, bathrooms: 3, facing: "West", parkings: 2 },
  ],
};

const getTiles = (container) => Array.from(container.querySelectorAll(".pc-config-tile"));
const getMetaRow = (container) => container.querySelector(".pc-meta-row");
const getFacts = (container) => Array.from(getMetaRow(container).children, (li) => li.textContent);

describe("PropertyCard — single-unit (flat property, today's behavior)", () => {
  it("renders the flat property's own fields as a single configuration tile", () => {
    const { container } = renderCard({ property: flatProperty });

    expect(screen.getByRole("heading", { name: "Sunrise Heights" })).toBeInTheDocument();

    const tiles = getTiles(container);
    expect(tiles).toHaveLength(1);
    expect(tiles[0]).toHaveTextContent("3 BHK");
    expect(tiles[0]).toHaveTextContent("₹50 L");
    expect(tiles[0]).toHaveTextContent("1200 sqft");

    expect(getFacts(container)).toEqual(["1 Parking", "2 Bath", "East Facing"]);
    // No "Starting From" range badge for a single unit.
    expect(screen.queryByText(/Starting From/i)).not.toBeInTheDocument();
    // No scroll-nav arrows when there's only one tile.
    expect(container.querySelector(".pc-config-nav")).not.toBeInTheDocument();
  });

  it("a grouped response with exactly one unit renders the same way (singleton group fallback)", () => {
    const { container } = renderCard({
      property: { ...flatProperty, units: [{ _id: flatProperty._id, bhk: 3, price: 5_000_000, area: flatProperty.area, bathrooms: 2, facing: "East", parkings: 1 }] },
    });

    expect(screen.getByRole("heading", { name: "Sunrise Heights" })).toBeInTheDocument();
    expect(getTiles(container)).toHaveLength(1);
  });

  it("navigates to the property on card click, and does nothing when the id is missing", () => {
    const first = renderCard({ property: flatProperty });
    fireEvent.click(screen.getByRole("button", { name: /Property: Sunrise Heights/i }));
    expect(navigateMock).toHaveBeenCalledWith("/property/prop-1");
    first.unmount();

    navigateMock.mockClear();
    renderCard({ property: { ...flatProperty, _id: undefined } });
    fireEvent.click(screen.getByRole("button", { name: /Property: Sunrise Heights/i }));
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it("shows an optional developer logo only when developerAvatar is present", () => {
    const { container, rerender } = renderCard({ property: flatProperty });
    expect(container.querySelector(".pc-dev-avatar")).not.toBeInTheDocument();

    rerender(
      <AuthContext.Provider value={{ currentUser: { uid: "u1" } }}>
        <CustomerActivityContext.Provider value={{ heartedIds: [], toggleHeart: vi.fn() }}>
          <PropertyCard property={{ ...flatProperty, developerAvatar: { url: "https://cdn.test/logo.png" } }} />
        </CustomerActivityContext.Provider>
      </AuthContext.Provider>
    );
    const avatar = container.querySelector(".pc-dev-avatar img");
    expect(avatar).toHaveAttribute("src", "https://cdn.test/logo.png");
    expect(avatar).toHaveAttribute("alt", "Acme Developers");
  });

  it("serves Cloudinary card images resized, with a srcSet, instead of the original", () => {
    const original = "https://res.cloudinary.com/demo/image/upload/v1/props/cover.png";
    const { container } = renderCard({ property: { ...flatProperty, coverImage: { url: original } } });
    const img = container.querySelector("img.pc-img");
    // c_limit: Cloudinary may shrink but never enlarge (stored thumbnails are only 400px).
    expect(img).toHaveAttribute("src", "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_600,c_limit/v1/props/cover.png");
    expect(img.getAttribute("srcset")).toBe(
      [400, 600, 900]
        .map((w) => `https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_${w},c_limit/v1/props/cover.png ${w}w`)
        .join(", ")
    );
    expect(img.getAttribute("sizes")).toBe(
      "(max-width: 600px) 100vw, 240px"
    );
    expect(img).toHaveAttribute("loading", "lazy");
  });

  it("does not re-transform a legacy thumbnail that already has a Cloudinary transformation", () => {
    const thumb = "https://res.cloudinary.com/demo/image/upload/w_400,h_300,c_fill,f_auto,q_auto:eco/v1/props/cover.png";
    const { container } = renderCard({ property: { ...flatProperty, coverImage: { thumbnail: thumb } } });
    const img = container.querySelector("img.pc-img");
    expect(img).toHaveAttribute("src", thumb);
    expect(img).not.toHaveAttribute("srcset");
  });

  it("never builds a srcSet from a URL containing whitespace or commas (no extra candidates)", () => {
    const evil = "https://res.cloudinary.com/demo/image/upload/v1/a.jpg?x=1 1w, https://evil.example/t.gif";
    const { container } = renderCard({ property: { ...flatProperty, coverImage: { url: evil } } });
    const img = container.querySelector("img.pc-img");
    expect(img).not.toHaveAttribute("srcset");
    expect(img.getAttribute("src")).toBe(evil);
  });

  it("leaves non-Cloudinary card images untouched and adds no srcSet", () => {
    const { container } = renderCard({ property: { ...flatProperty, coverImage: { url: "https://cdn.test/a.jpg" } } });
    const img = container.querySelector("img.pc-img");
    expect(img).toHaveAttribute("src", "https://cdn.test/a.jpg");
    expect(img).not.toHaveAttribute("srcset");
    expect(img).not.toHaveAttribute("sizes");
  });

  it("loads the priority card image eagerly with high fetch priority; others stay lazy", () => {
    const url = "https://res.cloudinary.com/demo/image/upload/v1/props/cover.png";
    const property = { ...flatProperty, coverImage: { url } };
    const first = renderCard({ property, priority: true }).container.querySelector("img.pc-img");
    expect(first).toHaveAttribute("loading", "eager");
    expect(first).toHaveAttribute("fetchpriority", "high");
    const other = renderCard({ property }).container.querySelector("img.pc-img");
    expect(other).toHaveAttribute("loading", "lazy");
    expect(other).not.toHaveAttribute("fetchpriority");
  });

  it("retries the original URL when the resized image fails, then falls back to the placeholder", () => {
    const original = "https://res.cloudinary.com/demo/image/upload/v1/props/cover.png";
    const { container } = renderCard({ property: { ...flatProperty, coverImage: { url: original } } });
    const img = () => container.querySelector("img.pc-img");
    expect(img().getAttribute("src")).toContain("w_600");
    fireEvent.error(img());
    expect(img().getAttribute("src")).toBe(original);
    expect(img()).not.toHaveAttribute("srcset");
    fireEvent.error(img());
    expect(img().getAttribute("src")).not.toBe(original);
  });

  it("goes straight to the placeholder when an unresized image fails", () => {
    const { container } = renderCard({ property: { ...flatProperty, coverImage: { url: "https://cdn.test/a.jpg" } } });
    fireEvent.error(container.querySelector("img.pc-img"));
    expect(container.querySelector("img.pc-img").getAttribute("src")).not.toBe("https://cdn.test/a.jpg");
  });

  it("combines possession status, units, parking, bathrooms, facing and furnishing into one row of facts", () => {
    const { container } = renderCard({
      property: {
        ...flatProperty,
        possessionStatus: "Under Construction",
        reraDate: "2029-06-15",
        unitsAvailable: 820,
        furnishing: "Semi Furnished",
      },
    });

    expect(getFacts(container)).toEqual([
      "Under Construction · Jun 2029", "820 Units", "1 Parking", "2 Bath", "East Facing", "Semi Furnished",
    ]);
    // Not duplicated in the bottom meta strip.
    expect(container.querySelectorAll(".pc-meta-strip .pc-meta-item")).toHaveLength(1); // just "By Acme Developers"
  });

  it("omits the meta line entirely when none of its fields are present", () => {
    const { container } = renderCard({
      property: { _id: "p2", title: "Bare Listing", city: "Pune", locality: "Baner", price: 4_000_000 },
    });
    expect(getMetaRow(container)).not.toBeInTheDocument();
  });
});

describe("PropertyCard — grouped project (multiple units, one tile each)", () => {
  beforeEach(() => navigateMock.mockClear());

  it("shows the project name, one tile per unit (not per BHK), and defaults to the cheapest unit", () => {
    const { container } = renderCard({ property: groupedProject });

    expect(screen.getByRole("heading", { name: "Vian" })).toBeInTheDocument();
    expect(screen.getByText("3, 4 BHK Flats in")).toBeInTheDocument();

    const tiles = getTiles(container);
    expect(tiles).toHaveLength(3);
    expect(tiles[0]).toHaveTextContent("3 BHK");
    expect(tiles[0]).toHaveTextContent("1116 sqft");
    expect(tiles[2]).toHaveTextContent("4 BHK");

    expect(tiles[0]).toHaveAttribute("aria-pressed", "true");
    expect(tiles[1]).toHaveAttribute("aria-pressed", "false");
    expect(tiles[2]).toHaveAttribute("aria-pressed", "false");
    // The cheapest unit is selected, so the amount isn't repeated in the label.
    expect(screen.getByText("Starting From")).toBeInTheDocument();
    expect(getFacts(container)).toEqual(["1 Parking", "2 Bath", "North Facing"]);
  });

  it("selecting a different tile swaps price/bathrooms/facing/parking and the nav target", () => {
    const { container } = renderCard({ property: groupedProject });

    const tiles = getTiles(container);
    fireEvent.click(tiles[2]); // the 4 BHK unit

    expect(tiles[2]).toHaveAttribute("aria-pressed", "true");
    expect(tiles[0]).toHaveAttribute("aria-pressed", "false");
    expect(getFacts(container)).toEqual(["2 Parking", "3 Bath", "West Facing"]);
    expect(screen.getByText("₹9.63 Cr")).toBeInTheDocument();
    expect(screen.getByText("Starting From ₹5.05 Cr")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Property: Vian/i }));
    expect(navigateMock).toHaveBeenCalledWith("/property/unit-4bhk");
  });

  it("heart and compare act on the selected unit's _id, not the group's", () => {
    const toggleHeart = vi.fn().mockResolvedValue(undefined);
    const addToCompare = vi.fn();
    const compareIds = new Set(["unit-4bhk"]);

    const { container } = renderCard({ property: groupedProject, addToCompare, compareIds }, { toggleHeart });

    // Cheapest unit selected by default — not in compareIds — shows "Compare" with the scale icon.
    expect(screen.getByRole("button", { name: "Compare" })).toBeInTheDocument();

    fireEvent.click(getTiles(container)[2]); // select the unit that IS in compareIds
    expect(screen.getByRole("button", { name: /Compared/ })).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Save"));
    expect(toggleHeart).toHaveBeenCalledWith("unit-4bhk", expect.any(HTMLElement));

    fireEvent.click(screen.getByRole("button", { name: /Compared/ }));
    expect(addToCompare).toHaveBeenCalledWith(expect.objectContaining({ _id: "unit-4bhk", bhk: 4, price: 96_300_000 }));
  });

  it("supports left/right arrow key navigation between tiles", () => {
    const { container } = renderCard({ property: groupedProject });
    const tiles = getTiles(container);

    tiles[0].focus();
    fireEvent.keyDown(tiles[0], { key: "ArrowRight" });
    expect(tiles[1]).toHaveAttribute("aria-pressed", "true");
    expect(document.activeElement).toBe(tiles[1]);

    fireEvent.keyDown(tiles[1], { key: "ArrowLeft" });
    expect(tiles[0]).toHaveAttribute("aria-pressed", "true");
  });

  it("keeps one tile per unit even with many units sharing the same BHK, and shows a scroll-next arrow once the row actually overflows", () => {
    const manyUnitsProject = {
      _id: "many-units-project",
      title: "1 BHK Apartment in Big Project",
      projectName: "Big Project",
      developerName: "BigDev",
      city: "Mumbai",
      locality: "Virar",
      bhkList: [1, 2],
      minPrice: 3_000_000,
      maxPrice: 6_600_000,
      units: [
        { _id: "u1", bhk: 1, price: 3_000_000, area: { value: 405, unit: "sqft" } },
        { _id: "u2", bhk: 1, price: 3_100_000, area: { value: 399, unit: "sqft" } },
        { _id: "u3", bhk: 1, price: 3_200_000, area: { value: 410, unit: "sqft" } },
        { _id: "u4", bhk: 1, price: 3_300_000, area: { value: 415, unit: "sqft" } },
        { _id: "u5", bhk: 1, price: 3_400_000, area: { value: 437, unit: "sqft" } },
        { _id: "u6", bhk: 1, price: 3_500_000, area: { value: 410, unit: "sqft" } },
        { _id: "u7", bhk: 1, price: 3_600_000, area: { value: 401, unit: "sqft" } },
        { _id: "u8", bhk: 1, price: 3_700_000, area: { value: 407, unit: "sqft" } },
        { _id: "u9", bhk: 1, price: 3_800_000, area: { value: 439, unit: "sqft" } },
        { _id: "u10", bhk: 2, price: 6_400_000, area: { value: 644, unit: "sqft" } },
        { _id: "u11", bhk: 2, price: 6_600_000, area: { value: 666, unit: "sqft" } },
      ],
    };

    const { container } = renderCard({ property: manyUnitsProject });

    // No BHK grouping any more — 11 units means 11 tiles, in one scrollable row.
    expect(getTiles(container)).toHaveLength(11);
    expect(container.querySelector(".pc-bhk-chip")).not.toBeInTheDocument();
    expect(container.querySelector(".pc-unit-select")).not.toBeInTheDocument();

    // jsdom reports 0 for scrollWidth/clientWidth, so no nav arrows yet.
    expect(container.querySelector(".pc-config-nav--next")).not.toBeInTheDocument();

    // Simulate the row actually overflowing in a real browser.
    const row = container.querySelector(".pc-config-row");
    Object.defineProperty(row, "scrollWidth", { value: 1600, configurable: true });
    Object.defineProperty(row, "clientWidth", { value: 600, configurable: true });
    Object.defineProperty(row, "scrollLeft", { value: 0, configurable: true, writable: true });
    fireEvent.scroll(row);

    expect(container.querySelector(".pc-config-nav--next")).toBeInTheDocument();
    expect(container.querySelector(".pc-config-nav--prev")).not.toBeInTheDocument(); // at the start

    const scrollBySpy = vi.fn();
    row.scrollBy = scrollBySpy;
    fireEvent.click(container.querySelector(".pc-config-nav--next"));
    expect(scrollBySpy).toHaveBeenCalledWith(expect.objectContaining({ left: 180 }));
  });
});

describe("PropertyCard — short card", () => {
  it("does not show the listing's description", () => {
    renderCard({ property: flatProperty });
    expect(screen.queryByText("A lovely home.")).not.toBeInTheDocument();
  });

  it("Contact opens the selected property, where the enquiry form is", () => {
    navigateMock.mockClear();
    const { container } = renderCard({ property: groupedProject });
    fireEvent.click(getTiles(container)[1]);
    navigateMock.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Contact Builder" }));
    expect(navigateMock).toHaveBeenCalledTimes(1);
    expect(navigateMock).toHaveBeenCalledWith("/property/unit-3bhk-large");
  });
});

describe("PropertyCard — who posted it", () => {
  const contactButton = (container) => container.querySelector(".pc-btn-contact");
  const metaStrip = (container) => container.querySelector(".pc-meta-strip");

  it.each([
    [{ listedBy: "developer" }, "Contact Builder", "By Acme Developers"],
    [{ listedBy: "owner" }, "Contact Owner", "Posted by Owner"],
    [{ listedBy: "agent" }, "Contact Agent", "Posted by Agent"],
    // Saved before listedBy existed: a developer name still means a builder.
    [{}, "Contact Builder", "By Acme Developers"],
    [{ developerName: "" }, "Contact Owner", "Posted by Owner"],
  ])("%j → %s / %s", (overrides, buttonText, metaText) => {
    const { container } = renderCard({ property: { ...flatProperty, ...overrides } });

    expect(contactButton(container)).toHaveTextContent(buttonText);
    expect(metaStrip(container)).toHaveTextContent(metaText);
  });
});
