import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import HomeShortlist from "../HomeShortlist";
import { CustomerActivityContext } from "../../../../contexts/CustomerActivityContext";

const makeProps = (n) =>
  Array.from({ length: n }, (_, i) => ({
    _id: `p${i}`,
    title: `Home ${i}`,
    locality: "Andheri",
    city: "Mumbai",
    price: 15000000,
  }));

const renderWith = (value) =>
  render(
    <MemoryRouter>
      <CustomerActivityContext.Provider
        value={{
          heartProperties: [],
          heartPagination: { total: 0 },
          loading: false,
          toggleHeart: vi.fn(),
          ...value,
        }}
      >
        <HomeShortlist />
      </CustomerActivityContext.Provider>
    </MemoryRouter>
  );

describe("HomeShortlist", () => {
  it("renders nothing when the shortlist is empty", () => {
    const { container } = renderWith({});
    expect(container).toBeEmptyDOMElement();
  });

  it("renders nothing while loading", () => {
    const { container } = renderWith({ loading: true, heartProperties: makeProps(3) });
    expect(container).toBeEmptyDOMElement();
  });

  it("shows at most 8 cards, each linking to its property page", () => {
    renderWith({ heartProperties: makeProps(12), heartPagination: { total: 12 } });

    expect(screen.getByRole("heading", { level: 2, name: /your shortlist/i })).toBeInTheDocument();
    const names = screen.getAllByRole("heading", { level: 3 });
    expect(names).toHaveLength(8);
    expect(screen.getByRole("link", { name: /home 0/i })).toHaveAttribute("href", "/property/p0");
    expect(screen.getAllByText("Andheri, Mumbai")).toHaveLength(8);
  });

  it("keeps every card in one row and scrolls it with the arrows", () => {
    renderWith({ heartProperties: makeProps(5) });
    const track = screen.getByRole("list");
    expect(track.children).toHaveLength(5);
    track.scrollBy = vi.fn();

    const prev = screen.getByRole("button", { name: /previous saved properties/i });
    const next = screen.getByRole("button", { name: /next saved properties/i });
    expect(prev).toBeDisabled();

    // jsdom has no layout: fake a row wider than its viewport.
    Object.defineProperty(track, "clientWidth", { configurable: true, value: 300 });
    Object.defineProperty(track, "scrollWidth", { configurable: true, value: 1500 });
    fireEvent.scroll(track);
    fireEvent.click(next);
    expect(track.scrollBy.mock.calls.at(-1)[0]).toEqual(
      expect.objectContaining({ behavior: "smooth" })
    );

    track.scrollLeft = 400;
    fireEvent.scroll(track);
    fireEvent.click(prev);
    expect(track.scrollBy.mock.calls.at(-1)[0].left).toBeLessThanOrEqual(0);
  });

  it("links View all (total) to the dashboard shortlist tab", () => {
    renderWith({ heartProperties: makeProps(3), heartPagination: { total: 15 } });
    expect(screen.getByRole("link", { name: "View all (15)" })).toHaveAttribute(
      "href",
      "/customer-profile?tab=shortlist"
    );
  });

  it("un-hearts a property from its card", () => {
    const toggleHeart = vi.fn();
    renderWith({ heartProperties: makeProps(2), toggleHeart });

    fireEvent.click(screen.getByRole("button", { name: /remove home 1 from shortlist/i }));
    expect(toggleHeart).toHaveBeenCalledWith("p1");
  });
});

describe("HomeShortlist recommendations", () => {
  const recent = [
    { _id: "r1", title: "Andheri Heights", locality: "Andheri", city: "Mumbai", price: 14000000 },
    { _id: "r2", title: "Pune Villa", locality: "Baner", city: "Pune", price: 90000000 },
    { _id: "p0", title: "Home 0", locality: "Andheri", city: "Mumbai", price: 15000000 },
  ];

  const renderWithCache = (value, cached = recent) => {
    const client = new QueryClient();
    client.setQueryData(["recent-properties", "all"], cached);
    return render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <CustomerActivityContext.Provider
            value={{ heartPagination: { total: 1 }, loading: false, toggleHeart: vi.fn(), ...value }}
          >
            <HomeShortlist />
          </CustomerActivityContext.Provider>
        </MemoryRouter>
      </QueryClientProvider>
    );
  };

  it("fills a 1-property shortlist up to 3 cards with ranked picks, never the saved one", () => {
    renderWithCache({ heartProperties: makeProps(1) });

    const names = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(names).toEqual(["Home 0", "Andheri Heights", "Pune Villa"]);
    expect(screen.getAllByText("Recommended")).toHaveLength(2);
    expect(screen.getByText("Near Andheri")).toBeInTheDocument();
    expect(screen.getAllByText("Similar budget")).toHaveLength(1);
  });

  it("saves a recommendation to the shortlist from its heart", () => {
    const toggleHeart = vi.fn();
    renderWithCache({ heartProperties: makeProps(1), toggleHeart });

    fireEvent.click(screen.getByRole("button", { name: /save andheri heights to shortlist/i }));
    expect(toggleHeart).toHaveBeenCalledWith("r1");
  });

  it("shows no recommendations once 3 or more are saved", () => {
    renderWithCache({ heartProperties: makeProps(3) });
    expect(screen.queryByText("Recommended")).not.toBeInTheDocument();
  });
});
