import { describe, it, expect } from "vitest";
import { render, screen, fireEvent, waitForElementToBeRemoved } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import HomeLoanBanner from "../HomeLoanBanner";

const renderBanner = () =>
  render(
    <MemoryRouter>
      <HomeLoanBanner />
    </MemoryRouter>
  );

describe("HomeLoanBanner", () => {
  it("shows the headline and links Avodah Loans to the loan page", () => {
    renderBanner();
    expect(
      screen.getByRole("heading", { name: /plan the loan before you pick the home/i })
    ).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(3); // the three steps
    expect(screen.getByRole("link", { name: /avodah loans/i })).toHaveAttribute("href", "/apnaloan");
  });

  it("updates the EMI with the slider and opens the calculator with the same amount", async () => {
    renderBanner();
    expect(screen.getByText("₹43,391")).toBeInTheDocument(); // ₹50 lakh, 20 years, 8.5%

    fireEvent.change(screen.getByRole("slider", { name: "Loan amount" }), { target: { value: "10000000" } });
    expect(screen.getByText("₹86,782")).toBeInTheDocument();
    expect(screen.getByText("₹1 crore")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /calculate your emi/i }));
    expect(await screen.findByRole("spinbutton", { name: "Loan amount" })).toHaveValue(10000000);
  });

  it("opens the EMI calculator drawer and closes it with Escape", async () => {
    renderBanner();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /calculate your emi/i }));
    expect(await screen.findByRole("dialog", { name: /emi calculator/i })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    await waitForElementToBeRemoved(() => screen.queryByRole("dialog"));
  });
});
