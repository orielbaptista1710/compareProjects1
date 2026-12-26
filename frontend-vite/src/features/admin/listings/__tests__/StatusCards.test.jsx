import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import StatusCards from "../StatusCards";
import { DEFAULT_LISTING_FILTERS, withStatus } from "../listingFilters";

afterEach(cleanup);

describe("StatusCards", () => {
  it("shows each count, marks the open list and reports the picked status", async () => {
    const onPick = vi.fn();
    render(<StatusCards counts={{ pending: 4, approved: 1200, rejected: 0, suspended: 2 }} status="pending" onPick={onPick} />);

    expect(screen.getByRole("button", { name: /4\s*Waiting for review/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /0\s*Turned down/ })).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(screen.getByRole("button", { name: /1,200\s*Live on the site/ }));
    expect(onPick).toHaveBeenCalledWith("approved");
  });

  it("shows a dash, not 0, until the counts have loaded", () => {
    render(<StatusCards status="pending" onPick={() => {}} />);
    expect(screen.getAllByText("—")).toHaveLength(4);
  });
});

describe("withStatus", () => {
  it("moves to the new status's default order, but keeps an order the admin picked", () => {
    expect(withStatus(DEFAULT_LISTING_FILTERS, "approved")).toMatchObject({ status: "approved", sortBy: "latest" });
    expect(withStatus({ ...DEFAULT_LISTING_FILTERS, sortBy: "priceLow" }, "approved").sortBy).toBe("priceLow");
  });
});
