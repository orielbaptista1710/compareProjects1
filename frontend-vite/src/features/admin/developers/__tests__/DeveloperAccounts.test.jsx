import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import toast from "react-hot-toast";
import API from "../../../../api/api";
import DeveloperAccounts from "../DeveloperAccounts";

vi.mock("../../../../api/api", () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn() } }));
vi.mock("react-hot-toast", () => ({ default: { success: vi.fn(), error: vi.fn() } }));

const acme = { _id: "d1", displayName: "Acme Builders", companyName: "Acme Pvt Ltd", username: "acme", phone: "+919800000000", isActive: true, createdAt: "2026-12-01" };
const URL = "/api/admin/developers";

const renderTab = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={client}><DeveloperAccounts /></QueryClientProvider>);
  return client;
};
const user = () => userEvent.setup({ delay: null });

describe("DeveloperAccounts (admin Developers tab)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    API.get.mockImplementation((_, { params }) => {
      const data = params.status === "active" ? [acme] : [{ ...acme, _id: "d2", displayName: "Old Homes", isActive: false }];
      return Promise.resolve({ data: { data, total: 1 } });
    });
    API.put.mockResolvedValue({ data: { success: true } });
  });

  it("creates an account and shows its password once", async () => {
    API.post.mockResolvedValue({ data: { username: "sunrise", displayName: "Sunrise", password: "one-time-pass" } });
    const client = renderTab();
    const u = user();
    expect(await screen.findByText("Acme Builders")).toBeInTheDocument();

    await u.click(screen.getByRole("button", { name: "Add developer" }));
    const form = await screen.findByRole("dialog", { name: "Add a developer" });
    await u.click(within(form).getByRole("button", { name: "Create account" }));
    expect(within(form).getByText("Enter a name of 2 to 100 characters")).toBeInTheDocument();
    expect(API.post).not.toHaveBeenCalled();

    await u.type(within(form).getByLabelText(/Developer name/), "Sunrise");
    await u.type(within(form).getByLabelText(/Username/), "sunrise");
    await u.click(within(form).getByRole("button", { name: "Create account" }));

    const login = await screen.findByRole("dialog", { name: "Account created for Sunrise" });
    expect(within(login).getByText("one-time-pass")).toBeInTheDocument();
    expect(API.post).toHaveBeenCalledWith(URL, { displayName: "Sunrise", companyName: "", username: "sunrise", phone: "", email: "" });
    await u.click(within(login).getByRole("button", { name: "I've copied it" }));
    await waitFor(() => expect(screen.queryByText("one-time-pass")).not.toBeInTheDocument());
    expect(JSON.stringify(client.getQueryCache().getAll().map((q) => q.state.data))).not.toContain("one-time-pass");
  });

  it("marks the field the server refused", async () => {
    API.post.mockRejectedValue({ response: { status: 409, data: { errors: { username: "This username is already taken" } } } });
    renderTab();
    const u = user();
    await u.click(await screen.findByRole("button", { name: "Add developer" }));
    await u.type(await screen.findByLabelText(/Developer name/), "Acme");
    await u.type(screen.getByLabelText(/Username/), "acme");
    await u.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText("This username is already taken")).toBeInTheDocument();
  });

  it("makes a new password only after a confirmation", async () => {
    API.post.mockResolvedValue({ data: { username: "acme", displayName: "Acme Builders", password: "fresh-pass" } });
    renderTab();
    const u = user();
    await u.click(await screen.findByRole("button", { name: "New password for Acme Builders" }));
    expect(API.post).not.toHaveBeenCalled();
    await u.click(await screen.findByRole("button", { name: "Make new password" }));
    expect(await screen.findByText("fresh-pass")).toBeInTheDocument();
    expect(API.post).toHaveBeenCalledWith(`${URL}/d1/password`, {});
  });

  it("deactivates after a confirmation, and reactivates", async () => {
    renderTab();
    const u = user();
    await u.click(await screen.findByRole("button", { name: "Deactivate Acme Builders" }));
    await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Deactivate" }));
    await waitFor(() => expect(API.put).toHaveBeenCalledWith(`${URL}/d1/active`, { active: false }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await u.click(screen.getByRole("tab", { name: "Deactivated" }));
    await u.click(await screen.findByRole("button", { name: "Reactivate Old Homes" }));
    await waitFor(() => expect(API.put).toHaveBeenCalledWith(`${URL}/d2/active`, { active: true }));
  });

  it("keeps each account's own buttons while the other tab loads, and an open form when one is reactivated", async () => {
    renderTab();
    const u = user();
    await screen.findByText("Acme Builders");
    const answer = API.get.getMockImplementation();
    let arrive;
    API.get.mockImplementation((...args) => new Promise((resolve) => { arrive = () => resolve(answer(...args)); }));
    await u.click(screen.getByRole("tab", { name: "Deactivated" }));
    expect(screen.getByRole("button", { name: "Deactivate Acme Builders" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Reactivate/ })).not.toBeInTheDocument();

    arrive();
    let saved;
    API.put.mockReturnValue(new Promise((resolve) => { saved = resolve; }));
    await u.click(await screen.findByRole("button", { name: "Reactivate Old Homes" }));
    await u.click(screen.getByRole("button", { name: "Add developer" }));
    saved({ data: { success: true } });
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(screen.getByRole("dialog", { name: "Add a developer" })).toBeInTheDocument();
  });

  it("searches by the start of a name", async () => {
    renderTab();
    await user().type(await screen.findByLabelText("Search by name or username"), "acm");
    await waitFor(() => expect(API.get).toHaveBeenCalledWith(URL, { params: { status: "active", search: "acm", page: 1, limit: 20 } }));
  });
});
