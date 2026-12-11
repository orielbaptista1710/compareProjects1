import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import SectionErrorBoundary from "../SectionErrorBoundary";

function Broken() {
  throw new Error("boom");
}

describe("SectionErrorBoundary", () => {
  afterEach(() => vi.restoreAllMocks());

  it("renders its children when nothing throws", () => {
    render(
      <SectionErrorBoundary name="ok">
        <p>Section content</p>
      </SectionErrorBoundary>
    );
    expect(screen.getByText("Section content")).toBeInTheDocument();
  });

  it("hides only the crashed section and keeps its neighbours", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

    render(
      <div>
        <SectionErrorBoundary name="broken-row">
          <Broken />
        </SectionErrorBoundary>
        <p>Neighbour section</p>
      </div>
    );

    expect(screen.getByText("Neighbour section")).toBeInTheDocument();
    expect(screen.queryByText(/something went wrong/i)).not.toBeInTheDocument();
    expect(consoleError).toHaveBeenCalledWith(
      expect.stringContaining('"broken-row"'),
      expect.any(Error),
      expect.anything()
    );
  });
});
