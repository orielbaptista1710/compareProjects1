import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

vi.mock("../../../api/api", () => ({ default: { post: vi.fn(), delete: vi.fn() } }));
vi.mock("../../../config/firebase", () => ({ default: {} }));
vi.mock("firebase/messaging", () => ({ getMessaging: vi.fn(() => ({})), getToken: vi.fn(async () => "tok-1") }));
vi.mock("react-hot-toast", () => ({ default: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), dismiss: vi.fn() }) }));

const stored = () => JSON.parse(localStorage.getItem("pushDevice"));
let push, API, toast;

const load = async ({ key = "vapid", permission = "granted" } = {}) => {
  vi.resetModules();
  vi.stubEnv("VITE_FIREBASE_VAPID_KEY", key);
  vi.stubGlobal("PushManager", class {});
  vi.stubGlobal("Notification", {
    permission,
    requestPermission: vi.fn(async function () { return (Notification.permission = "granted"); }),
  });
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true, value: { register: vi.fn(async () => ({})), ready: Promise.resolve({}) },
  });
  push = await import("../push");
  API = (await import("../../../api/api")).default;
  toast = (await import("react-hot-toast")).default;
  vi.clearAllMocks();
  API.post.mockReset().mockResolvedValue({});
  API.delete.mockReset().mockResolvedValue({});
};

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  delete navigator.serviceWorker;
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("push", () => {
  it("does nothing without a key", async () => {
    await load({ key: "" });
    await push.syncPush(push.CUSTOMER_DEVICES);
    expect(push.pushStatus()).toBe("unsupported");
    expect(API.post).not.toHaveBeenCalled();
  });

  it("never asks for permission by itself", async () => {
    await load({ permission: "default" });
    await push.syncPush(push.CUSTOMER_DEVICES);
    expect(Notification.requestPermission).not.toHaveBeenCalled();
    expect(API.post).not.toHaveBeenCalled();
  });

  it("links once a day, and again for another kind of account", async () => {
    await load();
    await push.syncPush(push.CUSTOMER_DEVICES);
    await push.syncPush(push.CUSTOMER_DEVICES);
    expect(API.post).toHaveBeenCalledExactlyOnceWith("/api/customers/devices", { token: "tok-1", platform: "web", city: null });

    await push.syncPush(push.DEVELOPER_DEVICES);
    expect(API.post).toHaveBeenLastCalledWith("/api/auth/devices", expect.anything());
  });

  it("logout unlinks this account only", async () => {
    await load();
    await push.syncPush(push.CUSTOMER_DEVICES);
    API.post.mockClear();

    await push.unlinkPush(push.DEVELOPER_DEVICES);
    expect(API.post).not.toHaveBeenCalled();
    await push.unlinkPush(push.CUSTOMER_DEVICES);
    expect(API.post).toHaveBeenCalledExactlyOnceWith("/api/devices", { token: "tok-1", platform: "web" });
    expect(push.pushStatus()).toBe("on"); // offers continue
  });

  it("a failed unlink is repeated, and never lets the next login skip linking", async () => {
    await load();
    await push.syncPush(push.CUSTOMER_DEVICES);
    API.post.mockRejectedValueOnce(new Error("offline"));
    await push.unlinkPush(push.CUSTOMER_DEVICES);
    expect(stored().linkedTo).toBe("unlinking");

    API.post.mockClear();
    await push.syncPush(push.CUSTOMER_DEVICES); // someone else logs in here
    expect(API.post).toHaveBeenCalledWith("/api/customers/devices", expect.anything());
  });

  it("tells the server about another city, once, and only when alerts are on", async () => {
    await load();
    localStorage.setItem("selectedCity", "Pune");
    await push.updatePushCity();
    expect(API.post).not.toHaveBeenCalled();

    localStorage.removeItem("selectedCity");
    await push.syncPush(push.CUSTOMER_DEVICES);
    API.post.mockClear();
    await push.updatePushCity(); // still no choice
    expect(API.post).not.toHaveBeenCalled();
    localStorage.setItem("selectedCity", "Pune");
    await push.updatePushCity();
    await push.updatePushCity();
    expect(API.post).toHaveBeenCalledExactlyOnceWith("/api/customers/devices", { token: "tok-1", platform: "web", city: "Pune" });
  });

  it("suggests once, and only while it is off", async () => {
    await load({ permission: "default" });
    const { default: suggestPush } = await import("../suggestPush");
    suggestPush(push.ANONYMOUS_DEVICES);
    suggestPush(push.ANONYMOUS_DEVICES);
    expect(toast).toHaveBeenCalledTimes(1);
    expect(Notification.requestPermission).not.toHaveBeenCalled();
  });

  it("offers it after 20 seconds on the site, but not in the admin area or a hidden tab", async () => {
    await load({ permission: "default" });
    const { suggestPushLater } = await import("../suggestPush");
    vi.useFakeTimers();
    try {
      window.history.pushState({}, "", "/admin");
      suggestPushLater(push.ANONYMOUS_DEVICES);
      vi.advanceTimersByTime(20_000);

      window.history.pushState({}, "", "/properties");
      const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
      suggestPushLater(push.ANONYMOUS_DEVICES);
      vi.advanceTimersByTime(20_000);
      hidden.mockRestore();

      suggestPushLater(push.ANONYMOUS_DEVICES)(); // cancelled
      vi.advanceTimersByTime(20_000);
      expect(toast).not.toHaveBeenCalled();

      suggestPushLater(push.ANONYMOUS_DEVICES);
      vi.advanceTimersByTime(19_999);
      expect(toast).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(toast).toHaveBeenCalledTimes(1);
      expect(Notification.requestPermission).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      window.history.pushState({}, "", "/");
    }
  });

  it("says what to do when Brave blocks it", async () => {
    await load({ permission: "default" });
    const { getToken } = await import("firebase/messaging");
    getToken.mockRejectedValueOnce(new DOMException("Registration failed - push service error", "AbortError"));
    vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { brave: {} }));
    const { default: PushToggle } = await import("../PushToggle");
    render(<PushToggle devicesUrl={push.CUSTOMER_DEVICES} />);
    fireEvent.click(screen.getByRole("button", { name: "Turn on" }));

    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("Brave")));
    expect(API.post).not.toHaveBeenCalled();
  });

  it("the bell offers alerts, and shows nothing once they are on", async () => {
    await load({ permission: "default" });
    const { default: PushToggle } = await import("../PushToggle");
    render(<PushToggle devicesUrl={push.CUSTOMER_DEVICES} />);
    fireEvent.click(screen.getByRole("button", { name: "Turn on" }));

    await vi.waitFor(() => expect(screen.queryByRole("button")).not.toBeInTheDocument());
    expect(toast.success).toHaveBeenCalled();
    expect(API.post).toHaveBeenCalledWith("/api/customers/devices", expect.anything());
  });
});
