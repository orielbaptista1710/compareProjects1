import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import SelectMenu from "../SelectMenu";

const OPTIONS = [
  { value: "a", label: "Newest" },
  { value: "b", label: "Oldest" },
  { value: "c", label: "Cheapest" },
];

const setup = (props) => {
  const onChange = vi.fn();
  render(<SelectMenu label="Sort" options={OPTIONS} value="a" onChange={onChange} {...props} />);
  return { onChange, button: screen.getByRole("combobox", { name: "Sort" }) };
};

describe("SelectMenu", () => {
  it("shows the current choice and picks another with the mouse", async () => {
    const { onChange, button } = setup();
    expect(button).toHaveTextContent("Newest");
    await userEvent.click(button);
    expect(screen.getByRole("option", { name: "Newest" })).toHaveAttribute("aria-selected", "true");

    await userEvent.click(screen.getByRole("option", { name: "Cheapest" }));

    expect(onChange).toHaveBeenCalledWith("c");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("works from the keyboard and keeps focus on the button", async () => {
    const { onChange, button } = setup();
    button.focus();
    await userEvent.keyboard("{ArrowDown}{ArrowDown}");
    expect(button).toHaveAttribute("aria-activedescendant", screen.getByRole("option", { name: "Oldest" }).id);
    await userEvent.keyboard("{Enter}");

    expect(onChange).toHaveBeenCalledExactlyOnceWith("b");
    expect(button).toHaveFocus();
  });

  it("Escape closes only the menu, not what is behind it", async () => {
    const behind = vi.fn();
    document.addEventListener("keydown", behind);
    const { onChange, button } = setup();
    await userEvent.click(button);
    await userEvent.keyboard("{Escape}");
    document.removeEventListener("keydown", behind);

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(behind).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("closes when the page scrolls or something else is clicked", async () => {
    const { button } = setup();
    await userEvent.click(button);
    fireEvent.scroll(window);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();

    await userEvent.click(button);
    await userEvent.click(document.body);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });
});
