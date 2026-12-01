import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const features = vi.hoisted(() => ({ TURNSTILE_SITE_KEY: "site-key" }));
vi.mock("../../../config/features", () => features);

const loadWidget = async () => (await import("../TurnstileWidget")).default;

describe("TurnstileWidget", () => {
  beforeEach(() => {
    vi.resetModules();
    document.head.innerHTML = "";
    delete window.turnstile;
    features.TURNSTILE_SITE_KEY = "site-key";
  });

  it("tells the user when no site key is configured", async () => {
    features.TURNSTILE_SITE_KEY = undefined;
    const Widget = await loadWidget();
    const onToken = vi.fn();
    render(<Widget onToken={onToken} />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not load/i);
  });

  it("tells the user when the Cloudflare script is blocked", async () => {
    const Widget = await loadWidget();
    render(<Widget onToken={vi.fn()} />);
    document.head.querySelector("script").onerror();
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not load/i);
  });

  it("shows the message when Cloudflare reports an error, and retry hides it", async () => {
    let options;
    window.turnstile = { render: vi.fn((el, o) => ((options = o), "id")), remove: vi.fn() };
    const Widget = await loadWidget();
    render(<Widget onToken={vi.fn()} />);
    document.head.querySelector("script").onload();
    await waitFor(() => expect(options).toBeDefined());

    options["error-callback"]();
    fireEvent.click(await screen.findByRole("button", { name: /try again/i }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });

  it("passes the token up when the check succeeds", async () => {
    let options;
    window.turnstile = { render: vi.fn((el, o) => ((options = o), "id")), remove: vi.fn() };
    const Widget = await loadWidget();
    const onToken = vi.fn();
    render(<Widget onToken={onToken} />);
    document.head.querySelector("script").onload();
    await waitFor(() => expect(options).toBeDefined());
    options.callback("tok");
    expect(onToken).toHaveBeenCalledWith("tok");
  });
});
