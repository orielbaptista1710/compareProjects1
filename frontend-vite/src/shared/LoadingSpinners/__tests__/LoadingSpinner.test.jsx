import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import LoadingSpinner from "../LoadingSpinner";

describe("LoadingSpinner", () => {
  it("announces its text as a status and draws three buildings", () => {
    const { container } = render(<LoadingSpinner text="Loading page..." />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading page...");
    expect(container.querySelectorAll(".loader-city__building")).toHaveLength(3);
    expect(container.querySelectorAll(".loader-city__window").length).toBeGreaterThan(0);
  });

  it("can render without text", () => {
    render(<LoadingSpinner text="" />);
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.queryByText(/loading/i)).not.toBeInTheDocument();
  });
});
