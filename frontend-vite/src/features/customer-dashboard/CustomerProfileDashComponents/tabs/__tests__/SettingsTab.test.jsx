import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import toast from "react-hot-toast";
import API from "../../../../../api/api";
import { AuthContext } from "../../../../../contexts/AuthContext";
import { CustomerAuth } from "../../../../../config/firebase";
import { enablePush, pushStatus } from "../../../../../shared/push/push";
import SettingsTab from "../SettingsTab";

vi.mock("../../../../../api/api", () => ({ default: { put: vi.fn() } }));
vi.mock("../../../../../config/firebase", () => ({ CustomerAuth: { currentUser: null } }));
vi.mock("firebase/auth", () => ({ EmailAuthProvider: {}, reauthenticateWithCredential: vi.fn(), updatePassword: vi.fn(), signOut: vi.fn() }));
vi.mock("../../../../../shared/push/push", () => ({ CUSTOMER_DEVICES: "/api/customers/devices", enablePush: vi.fn(), pushErrorText: () => "no", pushStatus: vi.fn(), unlinkPush: vi.fn() }));
vi.mock("react-hot-toast", () => ({ default: { success: vi.fn(), error: vi.fn() } }));

const asha = { customerName: "Asha", customerEmail: "asha@example.com", customerPhone: "+919876543210" };
const updateProfile = vi.fn();
const renderTab = (currentUser = asha, section) =>
  render(<AuthContext.Provider value={{ currentUser, updateProfile }}><SettingsTab initialSection={section} /></AuthContext.Provider>);
const user = () => userEvent.setup({ delay: null });
const saveButton = () => screen.getByRole("button", { name: "Save Changes" });

describe("SettingsTab account", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    CustomerAuth.currentUser = null;
    pushStatus.mockReturnValue("off");
  });

  it("saves a changed name and phone, and shows them everywhere", async () => {
    const saved = { ...asha, customerName: "Asha Rao", customerPhone: "+919000000000" };
    API.put.mockResolvedValue({ data: { customer: saved } });
    renderTab();
    const u = user();
    expect(saveButton()).toBeDisabled();

    await u.type(screen.getByLabelText("Full Name"), " Rao");
    await u.clear(screen.getByLabelText("Phone Number"));
    await u.type(screen.getByLabelText("Phone Number"), "90000 00000");
    await u.click(saveButton());

    await waitFor(() => expect(updateProfile).toHaveBeenCalledWith(saved));
    expect(API.put).toHaveBeenCalledWith("/api/customers/me", { customerName: "Asha Rao", customerPhone: "90000 00000" });
    expect(screen.getByLabelText("Phone Number")).toHaveValue("+919000000000");
  });

  it("explains a wrong value without calling the server, and shows the server's reason", async () => {
    renderTab();
    const u = user();
    await u.clear(screen.getByLabelText("Phone Number"));
    await u.type(screen.getByLabelText("Phone Number"), "123");
    await u.click(saveButton());
    expect(toast.error).toHaveBeenCalledWith("Enter a valid 10-digit mobile number");
    expect(screen.getByLabelText("Phone Number")).toHaveAccessibleDescription("Enter a valid 10-digit mobile number");
    expect(API.put).not.toHaveBeenCalled();

    API.put.mockRejectedValue({ response: { status: 400, data: { errors: { customerPhone: "Not this one" } } } });
    await u.clear(screen.getByLabelText("Phone Number"));
    await u.type(screen.getByLabelText("Phone Number"), "9000000000");
    await u.click(saveButton());
    expect(await screen.findByText("Not this one")).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith("Not this one");
    expect(updateProfile).not.toHaveBeenCalled();
  });

  it("locks the number someone signs in with, and lets a person without one stay without", async () => {
    CustomerAuth.currentUser = { phoneNumber: "+919876543210" };
    const { unmount } = renderTab();
    expect(screen.getByLabelText("Phone Number")).toBeDisabled();
    unmount();

    CustomerAuth.currentUser = null;
    API.put.mockResolvedValue({ data: { customer: { ...asha, customerPhone: undefined } } });
    renderTab({ ...asha, customerPhone: undefined });
    await user().type(screen.getByLabelText("Full Name"), " Rao");
    await user().click(saveButton());
    await waitFor(() => expect(API.put).toHaveBeenCalledWith("/api/customers/me", { customerName: "Asha Rao" }));
  });
});

describe("SettingsTab notifications", () => {
  beforeEach(() => vi.clearAllMocks());

  it("turns alerts on for this browser", async () => {
    pushStatus.mockReturnValue("off");
    enablePush.mockResolvedValue("on");
    renderTab(asha, "notifications");
    await user().click(screen.getByRole("button", { name: "Turn on alerts" }));
    expect(enablePush).toHaveBeenCalledWith("/api/customers/devices");
    expect(await screen.findByText(/Alerts are on in this browser/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /alerts/i })).not.toBeInTheDocument();
  });

  it("offers no switch where it can't work, and nothing says coming soon", () => {
    pushStatus.mockReturnValue("unsupported");
    renderTab(asha, "notifications");
    expect(screen.getByText(/can't show alerts/)).toBeInTheDocument();
    expect(screen.queryByText(/coming soon/i)).not.toBeInTheDocument();
  });
});
