import { afterEach, expect, it, vi } from "vitest";
import popCompare from "../popCompare";

const addTarget = (width) => {
  const el = document.createElement("button");
  el.setAttribute("data-compare-target", "");
  el.getBoundingClientRect = () => ({ width, left: 0, right: width, bottom: 44 });
  el.animate = vi.fn();
  document.body.appendChild(el);
  return el;
};

afterEach(() => {
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

it("animates only the button that is on screen", () => {
  const hidden = addTarget(0);
  const visible = addTarget(44);
  popCompare();
  expect(hidden.animate).not.toHaveBeenCalled();
  expect(visible.animate).toHaveBeenCalledTimes(1);
});

it("does nothing when the visitor turned motion off", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  const visible = addTarget(44);
  popCompare();
  expect(visible.animate).not.toHaveBeenCalled();
});
