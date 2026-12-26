import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

const OPEN = `${"a".repeat(24)}/${"b".repeat(24)}`;

// Runs the real public/push-sw.js with a stand-in for the browser's worker
const loadWorker = () => {
  const handlers = {};
  const self = {
    location: new URL("https://site.test/push-sw.js?api=https%3A%2F%2Fapi.test"),
    addEventListener: (type, handler) => { handlers[type] = handler; },
    registration: { showNotification: vi.fn() },
    clients: { openWindow: vi.fn() },
  };
  const fetch = vi.fn().mockResolvedValue({});
  new Function("self", "fetch", readFileSync("public/push-sw.js", "utf8"))(self, fetch);
  const click = (data) => handlers.notificationclick({ notification: { close: vi.fn(), data }, waitUntil: vi.fn() });
  return { self, fetch, handlers, click };
};

describe("push-sw.js", () => {
  it("shows the photo and keeps what a tap needs", () => {
    const { self, handlers } = loadWorker();
    const data = { title: "Hi", body: "New homes", link: "/properties", image: "https://img.test/a.jpg", open: OPEN };
    handlers.push({ data: { json: () => ({ data }) }, waitUntil: vi.fn() });
    expect(self.registration.showNotification).toHaveBeenCalledWith("Hi", expect.objectContaining({
      image: "https://img.test/a.jpg", data: { link: "/properties", open: OPEN },
    }));
  });

  it("opens the page and reports the tap to the API", () => {
    const { self, fetch, click } = loadWorker();
    click({ link: "/properties", open: OPEN });
    expect(self.clients.openWindow).toHaveBeenCalledWith("https://site.test/properties");
    expect(fetch).toHaveBeenCalledExactlyOnceWith(`https://api.test/api/devices/opened/${OPEN}`, expect.objectContaining({ method: "POST" }));
  });

  it("reports nothing for personal messages, and never opens another site", () => {
    const { self, fetch, click } = loadWorker();
    click({ link: "https://evil.test/x" });
    click({ link: "/", open: "../admin" });
    expect(fetch).not.toHaveBeenCalled();
    expect(self.clients.openWindow).toHaveBeenNthCalledWith(1, "/");
  });
});
