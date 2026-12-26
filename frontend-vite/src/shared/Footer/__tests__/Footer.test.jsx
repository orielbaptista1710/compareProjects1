import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import Footer from "../Footer";

describe("Footer", () => {
  it("shows the link columns and contact details", () => {
    render(<Footer />);
    expect(screen.getByRole("link", { name: "About us" })).toHaveAttribute("href", "/#about");
    expect(screen.getByRole("link", { name: "Privacy policy" })).toHaveAttribute("href", "/privacy-policy");
    expect(screen.getByRole("link", { name: "+91 99999 99999" })).toHaveAttribute("href", "tel:+919999999999");
  });

  it("hides the social row while no real profile URLs are set", () => {
    render(<Footer />);
    expect(screen.queryByRole("list", { name: /social media/i })).not.toBeInTheDocument();
  });

  it("no longer shows popular searches (they live in the hero search now)", () => {
    render(<Footer />);
    expect(screen.queryByText("Popular searches")).not.toBeInTheDocument();
  });
});
