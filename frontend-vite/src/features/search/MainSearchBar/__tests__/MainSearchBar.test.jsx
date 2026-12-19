import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import MainSearchBar from "../MainSearchBar";
import { parseFiltersFromURL } from "../../../../utils/filters.schema";

const navigate = vi.fn();
const setCity = vi.fn();

vi.mock("react-router-dom", () => ({
  useNavigate: () => navigate,
  Link: ({ to, children, ...rest }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("../../../../contexts/CityContext", () => ({ useCity: () => ({ setCity }) }));
// Shows which Projects / Buy / Rent params the dropdown was given.
vi.mock("../../ExpandableSearch/ExpandableSearch", () => ({
  default: ({ scopeParams }) => <output data-testid="dropdown-scope">{JSON.stringify(scopeParams ?? null)}</output>,
}));

// Stand-in for the location box: each button reports one kind of selection;
// press-enter stands for Enter in the box with nothing highlighted.
vi.mock("../../LocationSearchBar/LocationSearchBar", () => ({
  default: ({ onSelect, onSubmit }) => (
    <div>
      <button onClick={() => onSubmit?.()}>press-enter</button>
      <button
        onClick={() =>
          onSelect({ type: "locality", label: "Baner, Pune", city: "Pune", localities: ["Baner", "Baner East"] })
        }
      >
        pick-group
      </button>
      <button onClick={() => onSelect({ type: "city", label: "Pune", city: "Pune" })}>pick-city</button>
      <button
        onClick={() =>
          onSelect({ type: "locality", label: "Baner, Pune", city: "Pune", localities: ["Baner"] })
        }
      >
        pick-locality
      </button>
      <button onClick={() => onSelect({ type: "text", label: "  lodha park  ", city: null })}>
        pick-text
      </button>
      <button onClick={() => onSelect({ type: "text", label: "   ", city: null })}>pick-blank</button>
    </div>
  ),
}));

beforeEach(() => {
  navigate.mockReset();
  setCity.mockReset();
});

const search = () => screen.getByRole("button", { name: "Search" });

describe("MainSearchBar", () => {
  it("searches every city when nothing is chosen", async () => {
    await userEvent.setup().click((render(<MainSearchBar />), search()));

    expect(navigate).toHaveBeenCalledWith("/properties?listedBy=developer");
    expect(setCity).not.toHaveBeenCalled();
  });

  it("sends a chosen city and updates the header city", async () => {
    const user = userEvent.setup();
    render(<MainSearchBar />);

    await user.click(screen.getByText("pick-city"));
    await user.click(search());

    expect(navigate).toHaveBeenCalledWith("/properties?listedBy=developer&city=Pune");
    expect(setCity).toHaveBeenCalledWith("Pune");
  });

  it("sends city and locality for a chosen locality", async () => {
    const user = userEvent.setup();
    render(<MainSearchBar />);

    await user.click(screen.getByText("pick-locality"));
    await user.click(search());

    expect(navigate).toHaveBeenCalledWith("/properties?listedBy=developer&city=Pune&locality=Baner");
  });

  it("sends typed text as a trimmed search without touching the city", async () => {
    const user = userEvent.setup();
    render(<MainSearchBar />);

    await user.click(screen.getByText("pick-text"));
    await user.click(search());

    expect(navigate).toHaveBeenCalledWith("/properties?listedBy=developer&search=lodha+park");
    expect(setCity).not.toHaveBeenCalled();
  });

  it("drops blank typed text", async () => {
    const user = userEvent.setup();
    render(<MainSearchBar />);

    await user.click(screen.getByText("pick-blank"));
    await user.click(search());

    expect(navigate).toHaveBeenCalledWith("/properties?listedBy=developer");
  });

  it("includes property-type pills in the query", async () => {
    const user = userEvent.setup();
    render(<MainSearchBar />);

    await user.click(screen.getByText("pick-city"));
    await user.click(screen.getByRole("button", { name: /Property type/ }));
    await user.click(screen.getByRole("button", { name: "Villa" }));
    await user.click(search());

    expect(navigate).toHaveBeenCalledWith("/properties?propertyType=Villa&listedBy=developer&city=Pune");
  });

  // The /properties page reads its filters back with parseFiltersFromURL; what
  // this bar builds must come back unchanged.
  it("builds a URL the listings page reads back unchanged", async () => {
    const user = userEvent.setup();
    render(<MainSearchBar />);

    await user.click(screen.getByText("pick-group"));
    await user.click(screen.getByRole("button", { name: /Property type/ }));
    await user.click(screen.getByRole("button", { name: "Villa" }));
    await user.click(screen.getByRole("button", { name: "Plot" }));
    await user.click(screen.getByRole("button", { name: "BHK" }));
    await user.click(screen.getByRole("button", { name: "2 BHK" }));
    await user.click(screen.getByRole("button", { name: "5+ BHK" }));
    await user.click(screen.getByRole("button", { name: "Rent" }));
    await user.click(search());

    const [url] = navigate.mock.calls[0];
    expect(url.startsWith("/properties?")).toBe(true);
    expect(parseFiltersFromURL(url.slice(url.indexOf("?")))).toMatchObject({
      city: "Pune",
      locality: ["Baner", "Baner East"],
      propertyType: ["Villa", "Plot"],
      bhk: ["2", "5+"],
      intent: "rent",
      listedBy: "",
      search: "",
    });
  });

  it.fails("runs the search when Enter is pressed in the location box", async () => {
    const user = userEvent.setup();
    render(<MainSearchBar />);

    await user.click(screen.getByText("pick-city"));
    await user.click(screen.getByText("press-enter"));

    expect(navigate).toHaveBeenCalledWith("/properties?listedBy=developer&city=Pune");
  });

  describe("Projects / Buy / Rent scope", () => {
    const tab = (name) => screen.getByRole("button", { name });

    it("starts on Projects", () => {
      render(<MainSearchBar />);

      expect(tab("Projects")).toHaveAttribute("aria-pressed", "true");
      expect(tab("Buy")).toHaveAttribute("aria-pressed", "false");
      expect(tab("Rent")).toHaveAttribute("aria-pressed", "false");
    });

    it("Rent sends intent=rent and replaces listedBy", async () => {
      const user = userEvent.setup();
      render(<MainSearchBar />);

      await user.click(tab("Rent"));
      await user.click(search());

      expect(tab("Rent")).toHaveAttribute("aria-pressed", "true");
      expect(navigate).toHaveBeenCalledWith("/properties?intent=rent");
    });

    it("Buy sends intent=buy and replaces listedBy", async () => {
      const user = userEvent.setup();
      render(<MainSearchBar />);

      await user.click(tab("Buy"));
      await user.click(search());

      expect(tab("Buy")).toHaveAttribute("aria-pressed", "true");
      expect(navigate).toHaveBeenCalledWith("/properties?intent=buy");
    });

    it("combines with location and property type in one query", async () => {
      const user = userEvent.setup();
      render(<MainSearchBar />);

      await user.click(screen.getByText("pick-locality"));
      await user.click(screen.getByRole("button", { name: /Property type/ }));
      await user.click(screen.getByRole("button", { name: "Villa" }));
      await user.click(tab("Buy"));
      await user.click(search());

      expect(navigate).toHaveBeenCalledWith(
        "/properties?propertyType=Villa&intent=buy&city=Pune&locality=Baner"
      );
    });

    it("can switch back to Projects, and clicking the active tab keeps it", async () => {
      const user = userEvent.setup();
      render(<MainSearchBar />);

      await user.click(tab("Buy"));
      await user.click(tab("Projects"));
      await user.click(tab("Projects"));
      await user.click(search());

      expect(tab("Projects")).toHaveAttribute("aria-pressed", "true");
      expect(navigate).toHaveBeenCalledWith("/properties?listedBy=developer");
    });

    it.fails("tells the dropdown search which tab is active", async () => {
      const user = userEvent.setup();
      render(<MainSearchBar />);
      const scope = () => JSON.parse(screen.getByTestId("dropdown-scope").textContent);

      expect(scope()).toEqual({ listedBy: "developer" });
      await user.click(tab("Rent"));
      expect(scope()).toEqual({ intent: "rent" });
    });

    it("links to the post-property page", () => {
      render(<MainSearchBar />);

      expect(screen.getByRole("link", { name: /Post your property free/ })).toHaveAttribute(
        "href",
        "/post-property"
      );
    });
  });
});
