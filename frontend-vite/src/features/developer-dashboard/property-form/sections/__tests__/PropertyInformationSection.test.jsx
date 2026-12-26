import { describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FormProvider, useForm } from "react-hook-form";
import PropertyInformationSection from "../PropertyInformationSection";

const Harness = () => {
  const form = useForm({ defaultValues: { listingType: "rent" } });
  const { errors } = form.formState;
  return (
    <FormProvider {...form}>
      <PropertyInformationSection chooseListingType />
      <button type="button" onClick={() => form.setError("availableFrom", { message: "Bad date" })}>break</button>
      <output>{errors.availableFrom?.message ?? "no error"}</output>
    </FormProvider>
  );
};

describe("PropertyInformationSection", () => {
  it("drops the move-in date's error when a rental becomes a sale", async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole("button", { name: "break" }));
    expect(screen.getByText("Bad date")).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText(/sale or rent/i), "For sale");

    await waitFor(() => expect(screen.getByText("no error")).toBeInTheDocument());
  });
});
