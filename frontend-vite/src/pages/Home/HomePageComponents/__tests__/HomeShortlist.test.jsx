import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import HomeShortlist from "../HomeShortlist";
import { CustomerActivityContext } from "../../../../contexts/CustomerActivityContext";

const get = vi.hoisted(() => vi.fn());
vi.mock("../../../../api/api", () => ({ default: { get } }));

const compare = { compareList: [], addToCompare: vi.fn(), removeFromCompare: vi.fn() };
vi.mock("../../../../contexts/CompareContext", () => ({ useCompare: () => compare }));

const Where = () => {
  const { pathname, state } = useLocation();
  return <p data-testid="where">{pathname + JSON.stringify(state)}</p>;
};

const makeProps = (n) =>
  Array.from({ length: n }, (_, i) => ({
    _id: `p${i}`,
    title: `Home ${i}`,
    locality: "Andheri",
    city: "Mumbai",
    price: 15000000,
  }));

const renderWith = (value, client = new QueryClient()) =>
  render(
    <QueryClientProvider client={client}>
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
      <Where />
    </MemoryRouter>
    </QueryClientProvider>
  );

describe("HomeShortlist", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    get.mockResolvedValue({ data: [] });
    compare.compareList = [];
  });

  it("adds the full listing to compare, and removes it on a second click", async () => {
    const client = new QueryClient();
    const full = { _id: "p0", title: "Home 0", amenities: ["Gym"] };
    client.setQueryData(["property", "p0"], full);
    const { unmount } = renderWith({ heartProperties: makeProps(1) }, client);
    fireEvent.click(await screen.findByRole("button", { name: "Compare Home 0" }));
    await waitFor(() => expect(compare.addToCompare).toHaveBeenCalledWith(full));
    unmount();

    compare.compareList = [full];
    renderWith({ heartProperties: makeProps(1) }, client);
    fireEvent.click(await screen.findByRole("button", { name: "Remove Home 0 from compare" }));
    expect(compare.removeFromCompare).toHaveBeenCalledWith("p0");
  });

  it("Enquire opens the property page and asks for its enquiry pop-up", async () => {
    renderWith({ heartProperties: makeProps(1) });
    fireEvent.click(await screen.findByRole("link", { name: "Enquire about Home 0" }));
    expect(screen.getByTestId("where")).toHaveTextContent('/property/p0{"enquire":true}');
  });

  it("shows price, BHK and type on the card, and skips facts the listing lacks", async () => {
    const [full, bare] = makeProps(2);
    renderWith({ heartProperties: [{ ...full, bhk: 2, propertyType: "Villa" }, bare] });
    expect(await screen.findAllByText("₹1.5 Cr")).toHaveLength(2);
    expect(screen.getAllByText(/BHK/)).toHaveLength(1);
    expect(screen.getByText("2 BHK · Villa")).toBeInTheDocument();
  });

  it("renders nothing when the shortlist is empty", () => {
    renderWith({});
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });

  it("renders nothing while loading", () => {
    renderWith({ loading: true, heartProperties: makeProps(3) });
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });

  it("opens once its cards are all known, and keeps them while it closes", async () => {
    let answer;
    get.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    const client = new QueryClient();
    const ui = (heartProperties) => (
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <CustomerActivityContext.Provider value={{ heartProperties, loading: false, activityReady: true, toggleHeart: vi.fn() }}>
            <HomeShortlist />
          </CustomerActivityContext.Provider>
        </MemoryRouter>
      </QueryClientProvider>
    );
    const none = [];
    const { container, rerender } = render(ui(none));
    const slot = container.querySelector(".home-shortlist-slot");
    expect(slot).toHaveAttribute("inert");
    rerender(ui(none));
    expect(slot).not.toHaveClass("home-shortlist-slot--clicked");

    rerender(ui(makeProps(1))); // the first save: similar picks are still loading
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(screen.queryByRole("region")).not.toBeInTheDocument();

    answer({ data: makeProps(5).slice(1).map((p) => ({ ...p, _id: `r${p._id}` })) });
    expect(await screen.findByRole("region", { name: "Your shortlist" })).toBeInTheDocument();
    expect(container.querySelector(".home-shortlist-slot")).toBe(slot); // the same element, so it can slide
    expect(slot).toHaveClass("home-shortlist-slot--open");
    expect(slot).not.toHaveAttribute("inert");
    expect(slot).toHaveClass("home-shortlist-slot--clicked");
    expect(screen.getAllByRole("listitem")).toHaveLength(4);

    rerender(ui([])); // the last one removed
    expect(slot).toHaveAttribute("inert");
    expect(container.querySelectorAll("li").length).toBeGreaterThan(0);
    fireEvent.transitionEnd(slot);
    expect(container.querySelectorAll("li")).toHaveLength(0);
  });

  it("shows at most 8 cards, each linking to its property page", () => {
    renderWith({ heartProperties: makeProps(12), heartPagination: { total: 12 } });

    expect(screen.getByRole("heading", { level: 2, name: /your shortlist/i })).toBeInTheDocument();
    const names = screen.getAllByRole("heading", { level: 3 });
    expect(names).toHaveLength(8);
    expect(screen.getByRole("link", { name: /home 0 .*andheri/i })).toHaveAttribute("href", "/property/p0");
    expect(screen.getAllByText("Andheri, Mumbai")).toHaveLength(8);
  });

  it("keeps every card in one row and scrolls it with the arrows", () => {
    renderWith({ heartProperties: makeProps(5) });
    const track = screen.getByRole("list");
    expect(track.children).toHaveLength(5);
    track.scrollBy = vi.fn();

    // Everything fits: no arrows
    expect(screen.queryByRole("button", { name: /saved properties/i })).not.toBeInTheDocument();

    // jsdom has no layout: fake a row wider than its viewport.
    Object.defineProperty(track, "clientWidth", { configurable: true, value: 300 });
    Object.defineProperty(track, "scrollWidth", { configurable: true, value: 1500 });
    fireEvent.scroll(track);
    const prev = screen.getByRole("button", { name: /previous saved properties/i });
    const next = screen.getByRole("button", { name: /next saved properties/i });
    expect(prev).toBeDisabled();
    fireEvent.click(next);
    expect(track.scrollBy.mock.calls.at(-1)[0]).toEqual(
      expect.objectContaining({ behavior: "smooth" })
    );

    track.scrollLeft = 400;
    fireEvent.scroll(track);
    fireEvent.click(prev);
    expect(track.scrollBy.mock.calls.at(-1)[0].left).toBeLessThanOrEqual(0);
  });

  it("links View all (total) to the dashboard shortlist tab", async () => {
    renderWith({ heartProperties: makeProps(3), heartPagination: { total: 15 } });
    expect(await screen.findByRole("link", { name: "View all (15)" })).toHaveAttribute(
      "href",
      "/customer-profile?tab=shortlist"
    );
  });

  it("un-hearts a property from its card", async () => {
    const toggleHeart = vi.fn();
    renderWith({ heartProperties: makeProps(2), toggleHeart });

    fireEvent.click(await screen.findByRole("button", { name: /remove home 1 from shortlist/i }));
    expect(toggleHeart).toHaveBeenCalledWith("p1", expect.any(HTMLElement));
  });
});

describe("HomeShortlist recommendations", () => {
  beforeEach(() => {
    get.mockReset();
    get.mockResolvedValue({ data: [] });
  });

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

  it("fills a 1-property shortlist with ranked picks, never the saved one", async () => {
    renderWithCache({ heartProperties: makeProps(1) });

    const names = (await screen.findAllByRole("heading", { level: 3 })).map((h) => h.textContent);
    expect(names).toEqual(["Home 0", "Andheri Heights", "Pune Villa"]);
    expect(screen.getAllByText("Recommended")).toHaveLength(2);
  });

  it.each([1, 2, 3])("always fills %i saved up to 4 cards, even when the newest listings are saved", async (n) => {
    const saved = makeProps(n);
    get.mockResolvedValue({ data: [...saved, ...makeProps(9).slice(4)] });
    renderWithCache({ heartProperties: saved }, saved);

    await waitFor(() => expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(4));
    expect(screen.getAllByText("Recommended")).toHaveLength(4 - n);
  });

  it("does not load the extra listings when 4 are saved", () => {
    renderWithCache({ heartProperties: makeProps(4) });
    expect(get).not.toHaveBeenCalled();
  });

  it("saves a recommendation to the shortlist from its heart", async () => {
    const toggleHeart = vi.fn();
    renderWithCache({ heartProperties: makeProps(1), toggleHeart });

    fireEvent.click(await screen.findByRole("button", { name: /save andheri heights to shortlist/i }));
    expect(toggleHeart).toHaveBeenCalledWith("r1", expect.any(HTMLElement));
  });

  it("recommends only enough to make 4 cards, and nothing once 4 are saved", async () => {
    const { unmount } = renderWithCache({ heartProperties: makeProps(3) });
    expect(await screen.findAllByText("Recommended")).toHaveLength(1);
    unmount();

    renderWithCache({ heartProperties: makeProps(4) });
    expect(screen.queryByText("Recommended")).not.toBeInTheDocument();
  });
});
