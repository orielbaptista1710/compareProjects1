import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import NavigationBar from "../NavigationBar";

const renderNav = () => {
  render(
    <MemoryRouter>
      <NavigationBar />
    </MemoryRouter>
  );
  return screen.getByRole("button", { name: "Avodah Loans" });
};

describe("NavigationBar loans dropdown", () => {
  it("starts closed and opens on click with all six loan types", () => {
    const trigger = renderNav();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Home loan")).not.toBeInTheDocument();

    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    for (const name of ["Home", "Personal", "Education", "Gold", "Business", "Car"]) {
      expect(
        screen.getByRole("link", { name: new RegExp(`^${name} loan`) })
      ).toBeInTheDocument();
    }
    expect(screen.getByRole("link", { name: /^Gold loan/ })).toHaveAttribute(
      "href",
      "/apnaloan?type=gold"
    );
    expect(screen.getByRole("link", { name: "EMI calculator" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Request a call back" })).toBeInTheDocument();
  });

  it("closes on a second click, Escape and outside click", () => {
    const trigger = renderNav();

    fireEvent.click(trigger);
    fireEvent.click(trigger);
    expect(screen.queryByText("Home loan")).not.toBeInTheDocument();

    fireEvent.click(trigger);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByText("Home loan")).not.toBeInTheDocument();

    fireEvent.click(trigger);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByText("Home loan")).not.toBeInTheDocument();
  });

  it("links straight to the loans page and gives focus back on Escape", () => {
    const trigger = renderNav();
    fireEvent.click(trigger);
    expect(screen.getByRole("link", { name: /^All loans/ })).toHaveAttribute("href", "/apnaloan");

    fireEvent.keyDown(document, { key: "Escape" });
    expect(trigger).toHaveFocus();
    expect(trigger).not.toHaveAttribute("aria-haspopup");
  });

  it("closes after picking a loan type", () => {
    const trigger = renderNav();
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("link", { name: /^Car loan/ }));
    expect(screen.queryByText("Car loan")).not.toBeInTheDocument();
  });
});
