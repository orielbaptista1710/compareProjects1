import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import API from "../../../api/api";
import NotificationBell from "../NotificationBell";

vi.mock("../../../api/api", () => ({ default: { get: vi.fn(), put: vi.fn() } }));

// jsdom has no PointerEvent, so fireEvent would drop the coordinates
window.PointerEvent ??= class PointerEvent extends MouseEvent {};

const ENDPOINT = "/api/auth/notifications";
const item = (overrides) => ({
  _id: "n1", title: "Listing approved", body: '"Sea View" is now live.',
  link: "/dashboard?tab=properties", readAt: null, createdAt: new Date().toISOString(), ...overrides,
});

// A tiny server: marking as read changes what the next requests return
let stored;
beforeEach(() => {
  vi.clearAllMocks();
  stored = [];
  API.get.mockImplementation(async (url) => ({
    data: url.endsWith("/unread-count")
      ? { unreadCount: stored.filter((n) => !n.readAt).length }
      : { notifications: stored },
  }));
  API.put.mockImplementation(async (url) => {
    if (url.includes("/hide")) {
      stored = stored.filter((n) => !url.endsWith("/hide-all") && !url.includes(n._id));
      return { data: { success: true } };
    }
    stored = stored.map((n) =>
      url.endsWith("/read-all") || url.includes(n._id) ? { ...n, readAt: new Date().toISOString() } : n
    );
    return { data: { success: true } };
  });
});

const renderBell = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <NotificationBell endpoint={ENDPOINT} />
      </MemoryRouter>
    </QueryClientProvider>
  );

describe("NotificationBell", () => {
  it("shows the unread count, and loads the list only when opened", async () => {
    stored = [item(), item({ _id: "n2" })];
    renderBell();

    const bell = await screen.findByRole("button", { name: "Notifications (2 unread)" });
    expect(API.get).not.toHaveBeenCalledWith(ENDPOINT);
    fireEvent.click(bell);

    expect(await screen.findAllByRole("link")).toHaveLength(2);
  });

  it("following a notification marks it as read and closes the panel", async () => {
    stored = [item()];
    renderBell();
    fireEvent.click(await screen.findByRole("button", { name: /1 unread/ }));
    const link = await screen.findByRole("link", { name: /Listing approved/ });
    expect(link).toHaveAttribute("href", "/dashboard?tab=properties");

    fireEvent.click(link);

    await waitFor(() => expect(API.put).toHaveBeenCalledWith(`${ENDPOINT}/n1/read`));
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Notifications" })).toBeInTheDocument();
  });

  it("marks all as read", async () => {
    stored = [item(), item({ _id: "n2" })];
    renderBell();
    fireEvent.click(await screen.findByRole("button", { name: /2 unread/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Mark all as read" }));

    await waitFor(() => expect(screen.queryByText("Mark all as read")).not.toBeInTheDocument());
    expect(API.put).toHaveBeenCalledWith(`${ENDPOINT}/read-all`);
  });

  const swipe = (link, dx, dy = 0) => {
    fireEvent.pointerDown(link, { clientX: 200, clientY: 100, pointerId: 1, button: 0 });
    fireEvent.pointerMove(link, { clientX: 200 + dx / 2, clientY: 100 + dy / 2, pointerId: 1 });
    fireEvent.pointerMove(link, { clientX: 200 + dx, clientY: 100 + dy, pointerId: 1 });
    fireEvent.pointerUp(link, { clientX: 200 + dx, clientY: 100 + dy, pointerId: 1 });
    fireEvent.click(link); // browsers send a click after a mouse drag
  };
  const openWithTwo = async () => {
    stored = [item(), item({ _id: "n2", title: "Second" })];
    renderBell();
    fireEvent.click(await screen.findByRole("button", { name: /2 unread/ }));
    return screen.findByRole("link", { name: /Listing approved/ });
  };

  it.each([["left", -150], ["right", 150]])("a swipe %s removes that message without opening it", async (_l, dx) => {
    swipe(await openWithTwo(), dx);

    await waitFor(() => expect(screen.queryByRole("link", { name: /Listing approved/ })).not.toBeInTheDocument());
    expect(screen.getByRole("link", { name: /Second/ })).toBeInTheDocument();
    expect(API.put.mock.calls.map(([url]) => url)).toEqual([`${ENDPOINT}/n1/hide`]);
  });

  it.each([["short swipe", -40, 0], ["scroll", -60, 200]])("a %s removes and opens nothing", async (label, dx, dy) => {
    const link = await openWithTwo();
    swipe(link, dx, dy);
    if (label === "short swipe") expect(link).toBeInTheDocument();
    expect(API.put.mock.calls.filter(([url]) => url.includes("/hide"))).toEqual([]);
  });

  it("the Delete key removes a message and moves on to the next", async () => {
    fireEvent.keyDown(await openWithTwo(), { key: "Delete" });

    await waitFor(() => expect(screen.getAllByRole("link")).toHaveLength(1));
    expect(screen.getByRole("link", { name: /Second/ })).toHaveFocus();
  });

  it("Clear on a message removes only that one", async () => {
    await openWithTwo();
    fireEvent.click(screen.getByRole("button", { name: 'Clear "Second"' }));

    await waitFor(() => expect(screen.getAllByRole("link")).toHaveLength(1));
    expect(API.put.mock.calls.map(([url]) => url)).toEqual([`${ENDPOINT}/n2/hide`]);
  });

  it("Clear all empties the list, up to the newest message shown", async () => {
    await openWithTwo();
    const newest = stored[0].createdAt;
    fireEvent.click(screen.getByRole("button", { name: "Clear all" }));

    expect(await screen.findByText(/Nothing yet/)).toBeInTheDocument();
    expect(API.put).toHaveBeenCalledWith(`${ENDPOINT}/hide-all`, { before: newest });
  });

  it("says when there is nothing, and closes on Escape", async () => {
    renderBell();
    const bell = screen.getByRole("button", { name: "Notifications" });
    fireEvent.click(bell);
    expect(await screen.findByText(/Nothing yet/)).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByText(/Nothing yet/)).not.toBeInTheDocument();
    expect(bell).toHaveFocus();
  });

  it("offers a retry when the list can't be loaded", async () => {
    API.get.mockRejectedValue(new Error("offline"));
    renderBell();
    fireEvent.click(screen.getByRole("button", { name: "Notifications" }));
    expect(await screen.findByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
