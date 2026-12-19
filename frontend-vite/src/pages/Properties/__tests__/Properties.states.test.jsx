// What a shopper sees on /properties while the list loads, when it is empty,
// and when the API fails (cold start, 429, 5xx).
//
// The page is rendered for real; the API is served by MSW. Child components
// that are not about these states (filter panel, contact form, cards) are
// stubbed so the test only depends on Properties.jsx.
//
// Before the fix a failed request fell
// through to "No properties found", which reads as "the site has no listings".
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, act, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse, delay } from "msw";
import { server } from "../../../test/msw/server";
import API from "../../../api/api";
import Properties from "../Properties";

const cityState = vi.hoisted(() => ({ city: "", setCity: () => {} }));
vi.mock("../../../contexts/CityContext", () => ({
  useCity: () => cityState,
}));
vi.mock("../../../database/Seo", () => ({ default: () => null }));
vi.mock("../../../features/property-filters/components/FilterPanel/FilterPanel", () => ({
  default: () => null,
}));
// Stub that exposes what the page passes in, so we can check the header state.
vi.mock("../../../features/property-filters/components/ResultsHeader/ResultsHeader", () => ({
  default: ({ isLoading, totalMatched }) => (
    <div data-testid="results-header" data-loading={String(isLoading)} data-total={totalMatched} />
  ),
}));
vi.mock("../../../features/property-details/components/section/SmartContactForm/SmartContactForm", () => ({
  default: () => null,
}));
vi.mock("../../../features/properties/components/PropertyCard/PropertyCard", () => ({
  default: ({ property }) => <article data-testid="property-card">{property.title}</article>,
}));

const LIST = "*/api/properties";
const FILTERS = "*/api/properties/filters";

const page = (cards) => ({
  data: cards,
  totalProperties: cards.length,
  totalProjects: cards.length,
  page: 1,
  totalPages: cards.length ? 1 : 0,
});

const card = (id, title) => ({ _id: id, title, units: [], bhkList: [] });

let client;

function renderPage() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/properties"]}>
        <Properties addToCompare={vi.fn()} removeFromCompare={vi.fn()} compareList={[]} />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

function serveFilters() {
  server.use(http.get(FILTERS, () => HttpResponse.json({ cities: [] })));
}

beforeEach(() => {
  cityState.city = "";
  // jsdom has no scrollTo; the page scrolls to top on every page change.
  vi.stubGlobal("scrollTo", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Properties page states", () => {
  it("with a saved city, loads the list once, already filtered by that city", async () => {
    cityState.city = "Mumbai";
    serveFilters();
    server.use(http.get(LIST, () => HttpResponse.json(page([card("a", "Sea View Heights")]))));
    // Count what the page sends, not what reaches the server: a superseded
    // request is aborted here but has already gone out in a real browser.
    const get = vi.spyOn(API, "get");

    renderPage();

    expect(await screen.findByText("Sea View Heights")).toBeInTheDocument();
    const listCalls = get.mock.calls
      .map(([url]) => url)
      .filter((url) => url.startsWith("/api/properties?"));
    expect(listCalls).toHaveLength(1);
    expect(new URLSearchParams(listCalls[0].split("?")[1]).get("city")).toBe("Mumbai");
  });

  it("renders the cards it receives", async () => {
    serveFilters();
    server.use(http.get(LIST, () => HttpResponse.json(page([card("a", "Sea View Heights"), card("b", "Green Acres")]))));

    renderPage();

    expect(await screen.findByText("Sea View Heights")).toBeInTheDocument();
    expect(screen.getAllByTestId("property-card")).toHaveLength(2);
    expect(screen.queryByText("No properties found")).not.toBeInTheDocument();
  });

  it("shows 'No properties found' when the API answers with an empty page", async () => {
    serveFilters();
    server.use(http.get(LIST, () => HttpResponse.json(page([]))));

    renderPage();

    expect(await screen.findByText("No properties found")).toBeInTheDocument();
  });

  it.each([
    ["server error", 500],
    ["rate limited", 429],
    ["gateway timeout (cold start gave up)", 504],
  ])("%s (%i): says it couldn't load, not 'No properties found'", async (_label, status) => {
    serveFilters();
    server.use(http.get(LIST, () => HttpResponse.json({ message: "Server error" }, { status })));

    renderPage();

    // Wait until the request has settled one way or the other.
    await screen.findByText(/no properties found|couldn.t load properties/i);
    expect(screen.getByRole("alert")).toHaveTextContent(/couldn.t load properties/i);
    expect(screen.queryByText("No properties found")).not.toBeInTheDocument();
  });

  it("Retry after a failure loads the cards", async () => {
    serveFilters();
    let calls = 0;
    server.use(
      http.get(LIST, () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json({ message: "Server error" }, { status: 500 })
          : HttpResponse.json(page([card("a", "Back Online Towers")]));
      })
    );

    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: /retry/i }, { timeout: 2000 }));

    expect(await screen.findByText("Back Online Towers")).toBeInTheDocument();
  });

  it("on failure the results header shows a skeleton, not '0 Properties'", async () => {
    serveFilters();
    server.use(http.get(LIST, () => HttpResponse.json({ message: "Server error" }, { status: 500 })));

    renderPage();
    await screen.findByText(/couldn.t load properties/i);

    expect(screen.getByTestId("results-header")).toHaveAttribute("data-loading", "true");
  });

  // React Query v5 puts a query with no data back to "pending" on refetch, so
  // Retry swaps the error box for the loading state (skeletons + status line).
  it("Retry replaces the error with the loading state while the request is in flight", async () => {
    serveFilters();
    let calls = 0;
    server.use(
      http.get(LIST, async () => {
        calls += 1;
        if (calls === 1) return HttpResponse.json({ message: "Server error" }, { status: 500 });
        await delay("infinite");
      })
    );

    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(calls).toBe(2);
  });

  it("after a failed slow load, the next load does not say 'waking up' straight away", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveFilters();
    let calls = 0;
    let failFirst;
    server.use(
      http.get(LIST, async () => {
        calls += 1;
        if (calls === 1) {
          await new Promise((resolve) => { failFirst = resolve; });
          return HttpResponse.json({ message: "Server error" }, { status: 500 });
        }
        await delay("infinite");
      })
    );

    renderPage();
    await act(async () => { vi.advanceTimersByTime(8_000); });
    expect(screen.getByText(/waking up/i)).toBeInTheDocument();

    await act(async () => { failFirst(); });
    await screen.findByText(/couldn.t load properties/i);

    // A new query key with no earlier data: a fresh first load.
    await userEvent.selectOptions(screen.getByLabelText("Sort properties"), "price-low-high");
    await waitFor(() => expect(calls).toBe(2));
    expect(screen.queryByText(/waking up/i)).not.toBeInTheDocument();
  });
});

describe("Requests on rapid changes", () => {
  it("changing sort while a request is in flight aborts the old request", async () => {
    serveFilters();
    server.use(http.get(LIST, async () => { await delay("infinite"); }));
    const get = vi.spyOn(API, "get");

    renderPage();
    await waitFor(() => expect(get.mock.calls.some(([url]) => url.startsWith("/api/properties?"))).toBe(true));
    const first = get.mock.calls.find(([url]) => url.startsWith("/api/properties?"));

    await userEvent.selectOptions(screen.getByLabelText("Sort properties"), "price-low-high");

    await waitFor(() => expect(first[1]?.signal?.aborted).toBe(true));
  });

  it("changing sort on page 3 sends one request, for page 1", async () => {
    serveFilters();
    const urls = [];
    server.use(
      http.get(LIST, ({ request }) => {
        urls.push(new URL(request.url));
        return HttpResponse.json({ ...page([card("a", "Paged Towers")]), totalPages: 5 });
      })
    );

    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Page 3" }));
    await waitFor(() => expect(urls.at(-1).searchParams.get("page")).toBe("3"));
    const before = urls.length;

    await userEvent.selectOptions(screen.getByLabelText("Sort properties"), "price-low-high");
    await waitFor(() => expect(urls.length).toBe(before + 1));
    // Give any stray extra request a chance to show up.
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 50)); });

    expect(urls.length).toBe(before + 1);
    expect(urls.at(-1).searchParams.get("page")).toBe("1");
    expect(urls.at(-1).searchParams.get("sortBy")).toBe("price-low-high");
  });
});

describe("Overlays (keyboard)", () => {
  it("Escape closes the filter drawer", async () => {
    serveFilters();
    server.use(http.get(LIST, () => HttpResponse.json(page([]))));

    const { container } = renderPage();
    await userEvent.click(screen.getByRole("button", { name: /open filters/i, hidden: true }));
    expect(container.querySelector(".filters-column")).toHaveClass("filters-open");

    await userEvent.keyboard("{Escape}");

    expect(container.querySelector(".filters-column")).not.toHaveClass("filters-open");
  });

  it("the closed contact sheet is inert (not reachable by Tab or screen readers)", async () => {
    serveFilters();
    server.use(http.get(LIST, () => HttpResponse.json(page([]))));

    const { container } = renderPage();
    const sheet = container.querySelector(".contact-sheet");
    expect(sheet).toHaveAttribute("inert");

    await userEvent.click(screen.getByRole("button", { name: "Enquire about properties", hidden: true }));
    expect(sheet).not.toHaveAttribute("inert");
  });

  it("a slow first load (backend cold start) tells the user it is waking up", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveFilters();
    server.use(http.get(LIST, async () => { await delay("infinite"); }));

    renderPage();
    expect(screen.queryByText(/waking up/i)).not.toBeInTheDocument();

    await act(async () => { vi.advanceTimersByTime(8_000); });

    expect(screen.getByText(/waking up/i)).toBeInTheDocument();
  });
});

describe("Background refetch failing", () => {
  // React Query keeps `data` but sets isError when a refetch of an already
  // loaded list fails (e.g. refetch on network reconnect hits a cold start).
  // The shopper should keep seeing the cards they were looking at.
  it("keeps the loaded cards on screen", async () => {
    serveFilters();
    let calls = 0;
    server.use(
      http.get(LIST, () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json(page([card("a", "Already Loaded Towers")]))
          : HttpResponse.json({ message: "Server error" }, { status: 503 });
      })
    );

    renderPage();
    expect(await screen.findByText("Already Loaded Towers")).toBeInTheDocument();

    await act(async () => {
      await client.refetchQueries({ queryKey: ["properties"] });
    });
    // The query really is in the error state, with its old data kept...
    await waitFor(() => {
      const { state } = client.getQueryCache().find({ queryKey: ["properties"], exact: false });
      expect(state.status).toBe("error");
      expect(state.data).toBeTruthy();
    });
    // ...and React Query's batched notify (next tick) has reached the page.
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });

    expect(calls).toBe(2);
    expect(screen.getByText("Already Loaded Towers")).toBeInTheDocument();
    expect(screen.queryByText(/couldn.t load properties/i)).not.toBeInTheDocument();
  });
});

describe("Filter options failing", () => {
  it("listings still show, and the filters say they couldn't load", async () => {
    server.use(
      http.get(FILTERS, () => HttpResponse.json({ message: "Server error" }, { status: 500 })),
      http.get(LIST, () => HttpResponse.json(page([card("a", "Still Listed Towers")])))
    );

    renderPage();

    expect(await screen.findByText("Still Listed Towers")).toBeInTheDocument();
    expect(await screen.findByRole("alert")).toHaveTextContent(/couldn.t load filter options/i);
  });

  it("a failed background refetch keeps the loaded options and shows no error", async () => {
    let calls = 0;
    server.use(
      http.get(FILTERS, () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json({ cities: ["Pune"] })
          : HttpResponse.json({ message: "Server error" }, { status: 500 });
      }),
      http.get(LIST, () => HttpResponse.json(page([card("a", "Still Listed Towers")])))
    );

    renderPage();
    await screen.findByText("Still Listed Towers");
    await act(async () => {
      await client.refetchQueries({ queryKey: ["property-filters"] });
    });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });

    expect(calls).toBe(2);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("Retry loads the filter options and clears the message", async () => {
    let calls = 0;
    server.use(
      http.get(FILTERS, () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json({ message: "Server error" }, { status: 500 })
          : HttpResponse.json({ cities: [] });
      }),
      http.get(LIST, () => HttpResponse.json(page([card("a", "Still Listed Towers")])))
    );

    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
    expect(calls).toBe(2);
  });
});
