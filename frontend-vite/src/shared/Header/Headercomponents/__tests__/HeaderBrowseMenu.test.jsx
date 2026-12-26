import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import HeaderBrowseMenu from "../HeaderBrowseMenu";
import { BROWSE_MENUS, buildBrowseHref } from "../headerMenus";

vi.mock("../../../../config/features", () => ({ CUSTOMER_LISTINGS_ENABLED: true }));

// Desktop (>= 1200px) unless a test says otherwise
const setDesktop = (isDesktop) => {
  vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({ matches: isDesktop }));
};

const renderMenu = (menu = BROWSE_MENUS.rent, { closeMenu = vi.fn(), currentUser = null } = {}) => {
  render(
    <MemoryRouter>
      <ul>
        <HeaderBrowseMenu menu={menu} closeMenu={closeMenu} currentUser={currentUser} />
      </ul>
    </MemoryRouter>
  );
  return {
    closeMenu,
    toggle: screen.getByRole("button", { name: `${menu.label} menu` }),
    item: screen.getByRole("listitem"),
  };
};

describe("buildBrowseHref", () => {
  it("adds params to the base path, repeating a key when given twice", () => {
    expect(buildBrowseHref("/properties?intent=rent", [["bhk", "2"]])).toBe("/properties?intent=rent&bhk=2");
    expect(
      buildBrowseHref("/properties?intent=rent", [["furnishing", "Furnished"], ["furnishing", "Fully Furnished"]])
    ).toBe("/properties?intent=rent&furnishing=Furnished&furnishing=Fully+Furnished");
  });
});

describe("HeaderBrowseMenu", () => {
  beforeEach(() => {
    setDesktop(true);
    // jsdom has no PointerEvent, so pointerType would be lost; real browsers send it
    vi.stubGlobal(
      "PointerEvent",
      class extends MouseEvent {
        constructor(type, init = {}) {
          super(type, init);
          this.pointerType = init.pointerType ?? "";
        }
      }
    );
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("keeps the label a link to the full list and starts closed", () => {
    const { toggle } = renderMenu(BROWSE_MENUS.projects);
    expect(screen.getByRole("link", { name: "Projects" })).toHaveAttribute("href", "/properties?listedBy=developer");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("By stage")).not.toBeInTheDocument();
  });

  it("opens from the keyboard-only menu button and closes on Escape", () => {
    const { toggle } = renderMenu();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: "All rentals →" })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("opens on mouse hover on desktop and closes shortly after the mouse leaves", () => {
    vi.useFakeTimers();
    const { toggle, item } = renderMenu();

    fireEvent.pointerEnter(item, { pointerType: "mouse" });
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    fireEvent.pointerLeave(item, { pointerType: "mouse" });
    expect(toggle).toHaveAttribute("aria-expanded", "true"); // grace period
    act(() => vi.advanceTimersByTime(350));
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("keeps the panel open when the mouse leaves while keyboard focus is inside it", () => {
    vi.useFakeTimers();
    const { toggle, item } = renderMenu(BROWSE_MENUS.buy);
    fireEvent.click(toggle);
    screen.getByRole("link", { name: "2 BHK" }).focus();

    fireEvent.pointerEnter(item, { pointerType: "mouse" });
    fireEvent.pointerLeave(item, { pointerType: "mouse" });
    act(() => vi.advanceTimersByTime(500));
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: "2 BHK" })).toHaveFocus();
  });

  it("closes when keyboard focus moves out of the menu, but not between its own links", () => {
    const { toggle } = renderMenu(BROWSE_MENUS.buy);
    fireEvent.click(toggle);
    const link = screen.getByRole("link", { name: "2 BHK" });

    fireEvent.blur(toggle, { relatedTarget: link }); // inside: stays open
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    fireEvent.blur(link, { relatedTarget: null }); // blank click: stays open
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    fireEvent.blur(link, { relatedTarget: document.body }); // Tabbed away
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("ignores hover for touch and inside the mobile drawer", () => {
    const { toggle, item } = renderMenu();
    fireEvent.pointerEnter(item, { pointerType: "touch" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    setDesktop(false);
    fireEvent.pointerEnter(item, { pointerType: "mouse" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("builds filtered links and closes everything when one is chosen", () => {
    const { toggle, closeMenu } = renderMenu(BROWSE_MENUS.buy);
    fireEvent.click(toggle);

    const twoBhk = screen.getByRole("link", { name: "2 BHK" });
    expect(twoBhk).toHaveAttribute("href", "/properties?intent=buy&bhk=2");
    expect(screen.getByRole("link", { name: "All properties for sale →" })).toHaveAttribute(
      "href",
      "/properties?intent=buy"
    );

    fireEvent.click(twoBhk);
    expect(closeMenu).toHaveBeenCalled();
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("shows Rent with only All rentals and the banner (no rentals in production yet)", () => {
    const { toggle } = renderMenu(BROWSE_MENUS.rent);
    fireEvent.click(toggle);
    expect(screen.getByRole("link", { name: "All rentals →" })).toHaveAttribute("href", "/properties?intent=rent");
    expect(screen.queryByRole("link", { name: "2 BHK" })).not.toBeInTheDocument();
    expect(screen.getByText("Have a home to rent out?")).toBeInTheDocument();
  });

  it("Ready to move matches both stored spellings and Immediate", () => {
    const { toggle } = renderMenu(BROWSE_MENUS.projects);
    fireEvent.click(toggle);
    expect(screen.getByRole("link", { name: "Ready to move" })).toHaveAttribute(
      "href",
      "/properties?listedBy=developer&possessionStatus=Ready+to+Move&possessionStatus=Ready+To+Move&possessionStatus=Immediate"
    );
  });

  it("lists Plots under Buy but not under Projects (a plot has no BHK)", () => {
    const { toggle } = renderMenu(BROWSE_MENUS.projects);
    fireEvent.click(toggle);
    expect(screen.queryByRole("link", { name: "Plots" })).not.toBeInTheDocument();
    expect(BROWSE_MENUS.buy.columns[0].links.map((link) => link.label)).toContain("Plots");
  });

  it("Buy budget links use rupee amounts", () => {
    const { toggle } = renderMenu(BROWSE_MENUS.buy);
    fireEvent.click(toggle);
    expect(screen.getByRole("link", { name: "₹50 L – ₹1 Cr" })).toHaveAttribute(
      "href",
      "/properties?intent=buy&priceMin=5000000&priceMax=10000000"
    );
  });

  it("sends the Rent banner to /customer-signup when signed out", () => {
    const { toggle } = renderMenu(BROWSE_MENUS.rent);
    fireEvent.click(toggle);
    expect(screen.getByRole("link", { name: "Post Property" })).toHaveAttribute("href", "/customer-signup");
  });

  it("sends a signed-in customer to the posting form from the Rent banner", () => {
    const { toggle } = renderMenu(BROWSE_MENUS.rent, { currentUser: { agent: { status: "none" } } });
    fireEvent.click(toggle);
    expect(screen.getByRole("link", { name: "Post Property" })).toHaveAttribute("href", "/customer-profile?tab=post");
  });

  it("stays open when a hover is followed by a click on the arrow", () => {
    const { toggle, item } = renderMenu();
    fireEvent.pointerEnter(item, { pointerType: "mouse" });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("keeps only one header menu open at a time", () => {
    render(
      <MemoryRouter>
        <ul>
          <HeaderBrowseMenu menu={BROWSE_MENUS.buy} closeMenu={vi.fn()} />
          <HeaderBrowseMenu menu={BROWSE_MENUS.rent} closeMenu={vi.fn()} />
        </ul>
      </MemoryRouter>
    );
    const buy = screen.getByRole("button", { name: "Buy menu" });
    const rent = screen.getByRole("button", { name: "Rent menu" });
    fireEvent.click(buy);
    fireEvent.click(rent);
    expect(rent).toHaveAttribute("aria-expanded", "true");
    expect(buy).toHaveAttribute("aria-expanded", "false");
  });
});
