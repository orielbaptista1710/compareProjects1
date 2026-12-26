import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const get = vi.fn();
vi.mock("../../../../api/api", () => ({ default: { get: (...args) => get(...args) } }));
vi.mock("../../../../contexts/CityContext", () => ({
  useCity: () => ({ city: "Pune", setCity: vi.fn() }),
}));
const addToCompare = vi.fn();
const compareState = { list: [] };
vi.mock("../../../../contexts/CompareContext", () => ({
  useCompare: () => ({ addToCompare, compareList: compareState.list }),
}));
const heart = { isSaved: false, handleToggleHeart: vi.fn() };
vi.mock("../../../../hooks/useHeartProperty", () => ({ default: () => heart }));
const navigate = vi.fn();
vi.mock("react-router-dom", async (importOriginal) => ({
  ...(await importOriginal()),
  useNavigate: () => navigate,
}));

import DiscoverFeaturedProjects from "../DiscoverFeaturedProjects";

const project = (id, extra = {}) => ({
  _id: id,
  title: `Project ${id}`,
  locality: "Baner",
  city: "Pune",
  price: 9500000,
  ...extra,
});

const renderSection = () =>
  render(
    <MemoryRouter>
      <DiscoverFeaturedProjects />
    </MemoryRouter>
  );

describe("DiscoverFeaturedProjects", () => {
  beforeEach(() => {
    get.mockReset();
    navigate.mockReset();
    addToCompare.mockReset();
    compareState.list = [];
  });

  it("asks for the city's featured projects and shows at most 9 cards", async () => {
    get.mockResolvedValue({ data: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => project(`p${n}`)) });
    renderSection();

    expect(await screen.findByRole("heading", { name: /handpicked projects in pune/i })).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith("/api/properties/featured?limit=9&city=Pune");
    expect(screen.getAllByRole("listitem")).toHaveLength(9);
  });

  it("is an endless carousel: Previous brings the last project to the front", async () => {
    get.mockResolvedValue({ data: [1, 2, 3, 4].map((n) => project(`p${n}`)) });
    renderSection();

    const track = await screen.findByRole("list", { name: "Featured property cards" });
    expect(screen.queryByRole("button", { name: "Next featured projects" })).toBeNull(); // all fit
    Object.defineProperty(track, "clientWidth", { value: 900 });
    Object.defineProperty(track, "scrollWidth", { value: 1200 });
    fireEvent(window, new Event("resize"));

    fireEvent.click(screen.getByRole("button", { name: "Previous featured projects" }));
    const names = screen.getAllByRole("listitem").map((c) => c.getAttribute("aria-label"));
    expect(names.map((n) => n.slice(0, 10))).toEqual(["Project p4", "Project p1", "Project p2", "Project p3"]);
  });

  it("can be paused and started again", async () => {
    get.mockResolvedValue({ data: [project("p1"), project("p2")] });
    renderSection();

    const track = await screen.findByRole("list", { name: "Featured property cards" });
    Object.defineProperty(track, "scrollWidth", { value: 1200 });
    fireEvent(window, new Event("resize"));

    fireEvent.click(screen.getByRole("button", { name: "Pause automatic sliding" }));
    expect(screen.getByRole("button", { name: "Start automatic sliding" })).toBeInTheDocument();
  });

  it("slides the details sheet in on hover and out on leave", async () => {
    get.mockResolvedValue({ data: [project("p1", { reraNumber: "P123" })] });
    renderSection();

    const card = await screen.findByRole("listitem");
    const sheet = card.querySelector(".dfp-glance");
    expect(sheet).toHaveAttribute("aria-hidden", "true");

    fireEvent.mouseEnter(card);
    expect(sheet).toHaveAttribute("aria-hidden", "false");
    expect(sheet).toHaveClass("dfp-glance--active");
    expect(screen.getByText("Approved")).toBeInTheDocument();

    fireEvent.mouseLeave(card);
    expect(sheet).toHaveAttribute("aria-hidden", "true");
  });

  it("opens the property from the card and from the sheet button", async () => {
    get.mockResolvedValue({ data: [project("p1")] });
    renderSection();

    const card = await screen.findByRole("listitem");
    fireEvent.click(card);
    expect(navigate).toHaveBeenLastCalledWith("/property/p1");

    fireEvent.mouseEnter(card);
    fireEvent.click(screen.getByRole("button", { name: /view details for project p1/i }));
    expect(navigate).toHaveBeenLastCalledWith("/property/p1");
    expect(navigate).toHaveBeenCalledTimes(2); // the button does not also fire the card click
  });

  it("adds the project to compare from the sheet without opening it", async () => {
    const p1 = project("p1");
    get.mockResolvedValue({ data: [p1] });
    renderSection();

    fireEvent.mouseEnter(await screen.findByRole("listitem"));
    fireEvent.click(screen.getByRole("button", { name: "Compare" }));
    expect(addToCompare).toHaveBeenCalledWith(p1);
    expect(navigate).not.toHaveBeenCalled();
  });

  it("saves from the heart without opening the project, and leaves Enter to the button", async () => {
    get.mockResolvedValue({ data: [project("p1")] });
    renderSection();

    const button = await screen.findByRole("button", { name: "Save Project p1 to shortlist" });
    fireEvent.click(button);
    expect(heart.handleToggleHeart).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();
    expect(fireEvent.keyDown(button, { key: "Enter" })).toBe(true); // not prevented by the card
  });

  it("shows Added and does nothing when the project is already compared", async () => {
    const p1 = project("p1");
    compareState.list = [p1];
    get.mockResolvedValue({ data: [p1] });
    renderSection();

    fireEvent.mouseEnter(await screen.findByRole("listitem"));
    fireEvent.click(screen.getByRole("button", { name: "Added" }));
    expect(addToCompare).not.toHaveBeenCalled();
  });

  it("renders nothing when there are no featured projects", async () => {
    get.mockResolvedValue({ data: [] });
    const { container } = renderSection();
    await vi.waitFor(() => expect(get).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});
