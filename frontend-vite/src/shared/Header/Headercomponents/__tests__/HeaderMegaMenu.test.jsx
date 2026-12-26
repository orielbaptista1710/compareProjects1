import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import HeaderMegaMenu from "../HeaderMegaMenu";
import { OWNER_MENU, AGENT_MENU } from "../headerMenus";

vi.mock("../../../../config/features", () => ({ CUSTOMER_LISTINGS_ENABLED: true }));

const customer = { agent: { status: "none" } };
const agent = { agent: { status: "approved" } };

const renderMenu = (menu = OWNER_MENU, closeMenu = vi.fn(), currentUser = null) => {
  render(
    <MemoryRouter>
      <ul>
        <HeaderMegaMenu menu={menu} closeMenu={closeMenu} currentUser={currentUser} />
      </ul>
    </MemoryRouter>
  );
  return { closeMenu, trigger: screen.getByRole("button", { name: menu.label }) };
};

describe("HeaderMegaMenu", () => {
  it("starts closed", () => {
    const { trigger } = renderMenu();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Owner Offerings")).not.toBeInTheDocument();
  });

  it("opens on click and shows the rail, Post Property, placeholders and banner", () => {
    const { trigger } = renderMenu();
    fireEvent.click(trigger);

    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Owner Offerings")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /articles & news/i })).toHaveAttribute("href", "/property-guide");
    expect(screen.getByText("Sell faster at the right price!")).toBeInTheDocument();
    // Placeholder: text with a "Coming soon" tag, not a link
    expect(screen.getByText("Owner Services")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /owner services/i })).not.toBeInTheDocument();
  });

  it("sends owners to /customer-signup from both Post Property links", () => {
    const { trigger } = renderMenu(OWNER_MENU);
    fireEvent.click(trigger);

    const links = screen.getAllByRole("link", { name: /post property/i });
    expect(links).toHaveLength(2); // list item + banner button
    links.forEach((link) => expect(link).toHaveAttribute("href", "/customer-signup"));
  });

  it("sends agents to /agent-signup", () => {
    const { trigger } = renderMenu(AGENT_MENU);
    fireEvent.click(trigger);

    screen.getAllByRole("link", { name: /post property/i }).forEach((link) =>
      expect(link).toHaveAttribute("href", "/agent-signup")
    );
    expect(screen.getByText("Agent Offerings")).toBeInTheDocument();
  });

  it.each([
    ["customer, For Owners", OWNER_MENU, customer, "/customer-profile?tab=post"],
    ["agent, For Agents", AGENT_MENU, agent, "/customer-profile?tab=post"],
    ["customer, For Agents", AGENT_MENU, customer, "/post-property?role=agent"],
  ])("signed in: %s", (_name, menu, user, href) => {
    const { trigger } = renderMenu(menu, vi.fn(), user);
    fireEvent.click(trigger);

    screen.getAllByRole("link", { name: /post property/i }).forEach((link) =>
      expect(link).toHaveAttribute("href", href)
    );
  });

  it("closes on Escape", () => {
    const { trigger } = renderMenu();
    fireEvent.click(trigger);
    fireEvent.keyDown(document, { key: "Escape" });

    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("closes on a click outside", () => {
    const { trigger } = renderMenu();
    fireEvent.click(trigger);
    fireEvent.mouseDown(document.body);

    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("stays open when clicking inside the panel", () => {
    const { trigger } = renderMenu();
    fireEvent.click(trigger);
    fireEvent.mouseDown(screen.getByText("Owner Offerings"));

    expect(trigger).toHaveAttribute("aria-expanded", "true");
  });

  it("closes itself and the mobile drawer when a link is chosen", () => {
    const { trigger, closeMenu } = renderMenu();
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("link", { name: /articles & news/i }));

    expect(closeMenu).toHaveBeenCalledTimes(1);
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });
});
