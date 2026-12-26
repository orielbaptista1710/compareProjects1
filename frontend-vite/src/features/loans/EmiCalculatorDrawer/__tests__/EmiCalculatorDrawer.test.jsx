import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import EmiCalculatorDrawer from "../EmiCalculatorDrawer";

const renderDrawer = (onClose = vi.fn()) =>
  render(
    <MemoryRouter>
      <EmiCalculatorDrawer onClose={onClose} />
    </MemoryRouter>
  );

const emiText = () => screen.getByText("Your monthly EMI").nextElementSibling.textContent;

describe("EmiCalculatorDrawer", () => {
  it("shows the EMI for the default ₹50 lakh, 8.5%, 20 years", () => {
    renderDrawer();
    expect(emiText()).toBe("₹43,391");
  });

  it("recalculates when the inputs change", () => {
    renderDrawer();
    fireEvent.change(screen.getByLabelText("Loan amount"), { target: { value: "1000000" } });
    fireEvent.change(screen.getByLabelText("Interest rate"), { target: { value: "9" } });
    fireEvent.change(screen.getByLabelText("Loan tenure"), { target: { value: "10" } });
    // ₹10 lakh, 9%, 10 years
    expect(emiText()).toBe("₹12,668");
  });

  it("resets every input to the defaults", () => {
    renderDrawer();
    fireEvent.change(screen.getByLabelText("Loan amount"), { target: { value: "1000000" } });
    fireEvent.click(screen.getByRole("button", { name: "Months" }));
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(screen.getByLabelText("Loan amount")).toHaveValue(5000000);
    expect(screen.getByLabelText("Loan tenure")).toHaveValue(20);
    expect(emiText()).toBe("₹43,391");
  });

  it("keeps the same tenure when switching to months", () => {
    renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: "Months" }));
    expect(screen.getByLabelText("Loan tenure")).toHaveValue(240);
    expect(emiText()).toBe("₹43,391");
  });

  it("shows one row per year on the Year by year tab", async () => {
    renderDrawer();
    fireEvent.click(screen.getByRole("tab", { name: "Year by year" }));
    expect(screen.getByRole("tab", { name: "Year by year" })).toHaveAttribute("aria-selected", "true");
    // header + 20 years + totals
    expect(screen.getAllByRole("row")).toHaveLength(22);
    expect(screen.getByRole("rowheader", { name: "20" })).toBeInTheDocument();
    expect(screen.getByRole("rowheader", { name: "Total" })).toBeInTheDocument();
  });

  it("moves between tabs with the arrow keys", () => {
    renderDrawer();
    fireEvent.keyDown(screen.getByRole("tab", { name: "Calculator" }), { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "Year by year" })).toHaveFocus();
    expect(screen.getByRole("tabpanel")).toHaveAttribute("id", "emi-panel-years");
  });

  it("closes once after the exit animation, from the close button or the backdrop", async () => {
    const onClose = vi.fn();
    renderDrawer(onClose);
    fireEvent.click(screen.getByRole("button", { name: /close emi calculator/i }));
    fireEvent.click(document.querySelector(".emi-drawer__backdrop"));
    expect(onClose).not.toHaveBeenCalled(); // waits for the animation
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });
});
