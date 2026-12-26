import { describe, it, expect, vi, beforeEach } from "vitest";
import { configure, fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import API from "../../../../api/api";
import AdminNotifications from "../AdminNotifications";

vi.mock("../../../../api/api", () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn() } }));
vi.mock("react-hot-toast", () => ({ default: { success: vi.fn(), error: vi.fn() } }));

// Checking visibility for every role query takes seconds on a page this full
configure({ defaultHidden: true });
vi.setConfig({ testTimeout: 15_000 });

const user = userEvent.setup({ delay: null });
const URL = "/api/admin/broadcasts";
const SENT = {
  _id: "b1", title: "Diwali offers", body: "New prices.", audience: "web", status: "sent",
  sentCount: 41, failedCount: 2, openedCount: 17, link: "/properties", createdAt: "2026-12-24T10:00:00Z", sentBy: { displayName: "Meera" },
};
const PERSONAL = {
  _id: "n1", title: "Listing approved", body: "Live.", createdAt: "2026-12-24T10:00:00Z", readAt: null,
  hiddenAt: "2026-12-24T11:00:00Z", recipientId: { customerName: "Asha" }, actorId: { displayName: "Meera" },
};

const PROJECT = { _id: "64b0000000000000000000aa", title: "Sea View", locality: "Panvel", city: "Navi Mumbai" };
let sameDay;

beforeEach(() => {
  sameDay = [];
  vi.clearAllMocks();
  API.get.mockImplementation(async (url) => ({
    data: url === "/api/admin/properties" ? { data: [PROJECT], total: 1 }
      : url === `${URL}/audience` ? { cities: [{ city: "Pune", count: 5 }], sameDay, devices: { all: 43, web: 40, app: 3, android: 3, ios: 0 } }
      : { data: url === URL ? [SENT] : [PERSONAL], total: 1 },
  }));
  API.post.mockResolvedValue({ data: { success: true } });
});

const renderTab = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AdminNotifications />
    </QueryClientProvider>
  );
const box = (name) => screen.getByLabelText(name, { selector: "input, textarea, [role=combobox]" });
const set = (name, value) => fireEvent.change(box(name), { target: { value } });
const fill = () => {
  set(/Title/, "Hello");
  set(/Message/, "New homes");
  set(/Page to open/, "/properties");
};

describe("AdminNotifications", () => {
  it("sends only after the confirm step, which shows how many devices it reaches", async () => {
    renderTab();
    fill();
    await user.click(screen.getByRole("button", { name: "Review and send" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("All devices, 43 devices");
    expect(API.post).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole("button", { name: "Send now" }));

    await waitFor(() => expect(box(/Title/)).toHaveValue(""));
    expect(API.post).toHaveBeenCalledExactlyOnceWith(URL, {
      title: "Hello", body: "New homes", link: "/properties", showPhoto: false, audience: "all", city: undefined, sendAt: undefined, requestId: expect.any(String),
    });
  });

  it("can send to both apps at once, and not to an app nobody has", async () => {
    renderTab();
    await screen.findByText("43 devices");
    fill();
    expect(screen.getByRole("radio", { name: /iPhone app/ })).toBeDisabled();
    await user.click(screen.getByRole("radio", { name: /Both apps/ }));
    await user.click(screen.getByRole("button", { name: "Review and send" }));
    await user.click(await screen.findByRole("button", { name: "Send now" }));

    await waitFor(() => expect(API.post).toHaveBeenCalledWith(URL, expect.objectContaining({ audience: "app" })));
  });

  it("a retry after an error uses the same request id, the next message a new one", async () => {
    API.post.mockRejectedValueOnce(new Error("timeout"));
    renderTab();
    fill();
    await user.click(screen.getByRole("button", { name: "Review and send" }));
    await user.click(await screen.findByRole("button", { name: "Send now" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Send now" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "Send now" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    fill();
    await user.click(screen.getByRole("button", { name: "Review and send" }));
    await user.click(await screen.findByRole("button", { name: "Send now" }));
    await waitFor(() => expect(API.post).toHaveBeenCalledTimes(3));

    const [first, retry, next] = API.post.mock.calls.map(([, sent]) => sent.requestId);
    expect(retry).toBe(first);
    expect(next).not.toBe(first);
  });

  it("won't send with an outside link", async () => {
    renderTab();
    fill();
    set(/Page to open/, "https://example.com");
    expect(screen.getByRole("button", { name: "Review and send" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Send a test to me" })).toBeDisabled();
  });

  it("the test goes to the test endpoint", async () => {
    renderTab();
    fill();
    await user.click(screen.getByRole("button", { name: "Send a test to me" }));
    expect(API.post).toHaveBeenCalledExactlyOnceWith(`${URL}/test`, { title: "Hello", body: "New homes", link: "/properties", showPhoto: false });
  });

  const review = async () => {
    await user.click(screen.getByRole("button", { name: "Review and send" }));
    return screen.findByRole("dialog");
  };

  it("finds a project by name and can show its photo", async () => {
    renderTab();
    fill();
    await user.click(box(/Page to open/));
    set(/Page to open/, "sea");
    expect(screen.getByRole("button", { name: "Review and send" })).toBeDisabled(); // not a page yet
    await user.click(await screen.findByRole("option", { name: "Sea View, Panvel, Navi Mumbai" }));
    await user.click(screen.getByRole("switch", { name: "Show the project's photo" }));
    await review();
    await user.click(screen.getByRole("button", { name: "Send now" }));

    expect(API.post).toHaveBeenCalledWith(URL, expect.objectContaining({ link: `/property/${PROJECT._id}`, showPhoto: true }));
  });

  it("schedules for one city, and warns about another message that day", async () => {
    sameDay = [{ title: "Morning offer", sendAt: "2026-12-26T04:00:00Z" }];
    renderTab();
    await screen.findByText("43 devices");
    fill();
    await user.click(box(/City/));
    await user.click(await screen.findByRole("option", { name: "Pune (5 devices)" }));
    fireEvent.click(screen.getByLabelText("When"));
    fireEvent.click(screen.getByRole("button", { name: "Tomorrow, 10 am" }));
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(10, 0, 0, 0);

    const dialog = await review();
    await waitFor(() => expect(within(dialog).getByRole("alert")).toHaveTextContent("Morning offer"));
    expect(dialog).toHaveTextContent("in Pune");
    await user.click(within(dialog).getByRole("button", { name: "Schedule" }));

    expect(API.post).toHaveBeenCalledWith(URL, expect.objectContaining({ city: "Pune", sendAt: tomorrow.toISOString() }));
  });

  it("copies an old message into the form, and cancels a scheduled one", async () => {
    SENT.status = "scheduled";
    API.put.mockResolvedValue({ data: { success: true } });
    renderTab();
    await user.click(await screen.findByRole("button", { name: 'Send "Diwali offers" again' }));
    expect(box(/Title/)).toHaveValue("Diwali offers");
    expect(screen.getByRole("radio", { name: /^Website/ })).toBeChecked();
    expect(API.post).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: 'Cancel "Diwali offers"' }));
    expect(API.put).toHaveBeenCalledExactlyOnceWith(`${URL}/b1/cancel`);
    SENT.status = "sent";
  });

  it("shows the history, and personal messages for audit", async () => {
    renderTab();
    const row = (await screen.findByText("Diwali offers")).closest("tr");
    for (const text of ["Website", "Meera", "41", "2", "17"]) expect(within(row).getByText(text)).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Personal messages" }));
    expect((await screen.findByText("Listing approved")).closest("tr")).toHaveTextContent("Asha");
  });
});
