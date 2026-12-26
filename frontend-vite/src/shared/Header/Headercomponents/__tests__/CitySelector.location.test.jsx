import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import toast from "react-hot-toast";

import API from "../../../../api/api";
import { CityProvider } from "../../../../contexts/CityContext";
import { matchCity } from "../../../../utils/matchCity";
import CitySelector from "../CitySelector";

vi.mock("../../../../api/api", () => ({ default: { get: vi.fn() } }));
vi.mock("react-hot-toast", () => ({ default: Object.assign(vi.fn(), { error: vi.fn() }) }));

const getPosition = vi.fn();
const clearWatch = vi.fn();
// Real browsers answer after watchPosition has returned
const later = (fn) => { setTimeout(fn, 0); return 1; };
const at = (accuracy, latitude = 18.55912) => ({ coords: { latitude, longitude: 73.78681, accuracy } });
const place = { title: "Baner", address: "Baner Road, Baner, Pune, Maharashtra", areas: ["Pune", "Maharashtra"] };

const open = (path = "/") => {
  render(
    <MemoryRouter initialEntries={[path]}>
      <CityProvider><CitySelector /></CityProvider>
    </MemoryRouter>
  );
};
const allow = async () => fireEvent.click(await screen.findByRole("button", { name: "Allow location" }));
const trigger = () => screen.getByRole("button", { expanded: false });

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  window.isSecureContext = true;
  // jsdom has no showModal
  HTMLDialogElement.prototype.showModal = function showModal() { this.open = true; };
  getPosition.mockImplementation((ok) => later(() => ok(at(20))));
  Object.defineProperty(navigator, "geolocation", { configurable: true, value: { watchPosition: getPosition, clearWatch } });
  API.get.mockResolvedValue({ data: place });
});
afterEach(() => {
  vi.unstubAllGlobals();
  cleanup();
  delete navigator.geolocation;
});

describe("matchCity", () => {
  it.each([
    [["Mumbai Suburban", "Maharashtra"], "Mumbai"],
    [["Navi Mumbai", "Thane"], "Navi Mumbai"],
    [["Bengaluru"], "Bangalore"],
    [["North Goa", "Goa"], "Goa"],
    [["Jaipur", "Rajasthan"], null],
  ])("%j -> %s", (areas, city) => expect(matchCity(areas)).toBe(city));
});

describe("CitySelector location", () => {
  it("offers it once on the first Home visit; Allow shows the locality", async () => {
    open();
    await screen.findByRole("dialog");
    expect(getPosition).not.toHaveBeenCalled();
    await allow();
    expect(await screen.findByText("Baner")).toBeInTheDocument();
    expect(API.get).toHaveBeenCalledWith("/api/geocode/reverse", { params: { lat: "18.5591", lon: "73.7868" } });
    expect(localStorage.getItem("selectedCity")).toBe("Pune");
  });

  it("doesn't ask again, on other pages, or over a link with a city", async () => {
    open("/compare");
    cleanup();
    open("/?city=Pune");
    cleanup();
    localStorage.setItem("locationAsked", "1");
    open("/");
    await Promise.resolve();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(getPosition).not.toHaveBeenCalled();
  });

  it("picking a city by hand replaces the address", async () => {
    open();
    await allow();
    await screen.findByText("Baner");
    fireEvent.click(trigger());
    expect(screen.getByText(`${place.address} (within about 20 m)`)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("option", { name: "Thane" }));
    expect(trigger()).toHaveTextContent("Thane");
    expect(localStorage.getItem("detectedPlace")).toBeNull();
  });

  it("a blocked permission shows how to turn it on, and Try again works", async () => {
    getPosition.mockImplementation((_ok, fail) => later(() => fail({ code: 1 })));
    open("/compare");
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole("button", { name: /current location/i }));
    expect(await screen.findByText("Turn on location")).toBeInTheDocument();
    expect(localStorage.getItem("selectedCity")).toBeNull();
    getPosition.mockImplementation((ok) => later(() => ok(at(20))));
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(localStorage.getItem("selectedCity")).toBe("Pune"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it.each([2, 3])("allowed but no position (code %i): uses the connection's city, without an address", async (code) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ json: async () => ({ city: "Thane", region: "Maharashtra" }) }));
    getPosition.mockImplementation((_ok, fail) => later(() => fail({ code })));
    open("/compare");
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole("button", { name: /current location/i }));
    await waitFor(() => expect(localStorage.getItem("selectedCity")).toBe("Thane"));
    expect(localStorage.getItem("detectedPlace")).toBeNull();
    expect(toast).toHaveBeenCalledWith(expect.stringMatching(/internet connection/), expect.anything());
  });

  it("waits for a sharper reading and uses the best one", async () => {
    getPosition.mockImplementation((ok) => later(() => { ok(at(900, 18.1)); ok(at(30)); }));
    open("/compare");
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole("button", { name: /current location/i }));
    await screen.findByText("Baner");
    expect(API.get).toHaveBeenCalledTimes(1);
    expect(API.get.mock.calls[0][1].params.lat).toBe("18.5591");
    expect(clearWatch).toHaveBeenCalledWith(1);
  });

  it("a rough position sets only the city", async () => {
    getPosition.mockImplementation((ok) => later(() => ok(at(5000))));
    open("/compare");
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole("button", { name: /current location/i }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringMatching(/within 5 km/), expect.anything()), { timeout: 8000 });
    expect(localStorage.getItem("selectedCity")).toBe("Pune");
    expect(localStorage.getItem("detectedPlace")).toBeNull();
  }, 10_000);

  it("a blocked permission never looks up the connection", async () => {
    vi.stubGlobal("fetch", vi.fn());
    getPosition.mockImplementation((_ok, fail) => later(() => fail({ code: 1 })));
    open("/compare");
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole("button", { name: /current location/i }));
    await screen.findByText("Turn on location");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("a failed address lookup says so, without the blocked popup", async () => {
    API.get.mockRejectedValue({ isAxiosError: true, code: "ERR_BAD_REQUEST" });
    open("/compare");
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole("button", { name: /current location/i }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/Couldn't find/), expect.anything()));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
