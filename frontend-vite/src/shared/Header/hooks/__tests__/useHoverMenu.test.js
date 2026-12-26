import { describe, it, expect } from "vitest";
import { panelLeft } from "../useHoverMenu";

describe("panelLeft", () => {
  it("starts the panel under its trigger when it fits", () => {
    expect(panelLeft(300, 1300, 600)).toBe(300);
  });

  it("shifts left so the panel doesn't run past the bar's right edge", () => {
    expect(panelLeft(900, 1300, 790)).toBe(1300 - 790 - 16);
  });

  it("never goes past the bar's left edge", () => {
    expect(panelLeft(4, 1300, 600)).toBe(16);
    expect(panelLeft(500, 700, 800)).toBe(16); // panel wider than the bar
  });
});
