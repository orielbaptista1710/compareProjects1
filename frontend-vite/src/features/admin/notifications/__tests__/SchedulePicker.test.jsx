import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import SchedulePicker from "../SchedulePicker";

const onChange = vi.fn();
function Host({ initial = null }) {
  const [value, setValue] = useState(initial);
  return <SchedulePicker value={value} onChange={(v) => { onChange(v); setValue(v); }} />;
}
const open = (initial) => {
  render(<Host initial={initial} />);
  fireEvent.click(screen.getByLabelText("When"));
};
const click = (name) => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
  onChange.mockClear();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 24, 15, 10) }); // a Thursday
});
afterEach(() => vi.useRealTimers());

it("offers Saturday at 10 am in one click, and going back to now", () => {
  open();
  click("Saturday, 10 am");
  expect(onChange).toHaveBeenLastCalledWith(new Date(2026, 11, 26, 10));
  click("Clear time");
  expect(onChange).toHaveBeenLastCalledWith(null);
});

it("never gives a time in the past", () => {
  open();
  expect(screen.getByRole("button", { name: /23 December/ })).toBeDisabled();
  click(/24 December/); // 10 am has passed
  expect(onChange).toHaveBeenLastCalledWith(new Date(2026, 11, 24, 15, 30));
});

it("keeps the time when the day changes, and stops at 59 days ahead", () => {
  open(new Date(2026, 11, 30, 18, 30));
  click("Next month");
  click(/ 5 January/);
  expect(onChange).toHaveBeenLastCalledWith(new Date(2027, 0, 5, 18, 30));
  click("Next month");
  expect(screen.getByRole("button", { name: /21 February/ })).toBeEnabled();
  expect(screen.getByRole("button", { name: /22 February/ })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Next month" })).toBeDisabled();
});

it("moves between days with the arrow keys", () => {
  open();
  const day = screen.getByRole("button", { name: /24 December/ });
  day.focus();
  fireEvent.keyDown(day, { key: "ArrowDown" });
  expect(screen.getByRole("button", { name: /31 December/ })).toHaveFocus();
});
