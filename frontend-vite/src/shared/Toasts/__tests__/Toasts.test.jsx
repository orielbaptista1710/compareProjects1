import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import toast from "react-hot-toast";
import Toasts from "../Toasts";

// jsdom's pointer events carry no clientY, so send mouse events under the pointer names
const drag = (el, distance) => {
  const send = (type, clientY) =>
    fireEvent(el, new MouseEvent(type, { bubbles: true, button: 0, clientY }));
  send("pointerdown", 100);
  send("pointermove", 100 + distance);
  send("pointerup", 100 + distance);
};

describe("Toasts", () => {
  let dismiss;

  beforeEach(() => {
    // jsdom has no matchMedia; the library asks it about reduced motion
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    dismiss = vi.spyOn(toast, "dismiss");
    render(<Toasts />);
    act(() => { toast("Saved", { id: "t1" }); });
  });

  afterEach(() => {
    act(() => { toast.remove(); });
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("closes with the close button", async () => {
    fireEvent.click(screen.getByRole("button", { name: "Close message" }));
    expect(dismiss).toHaveBeenCalledWith("t1");
    await waitFor(() => expect(screen.queryByText("Saved")).not.toBeInTheDocument(), { timeout: 3000 });
  });

  it("closes when dragged up, but not on a short drag or a drag down", () => {
    const el = screen.getByText("Saved").closest(".site-toast");
    drag(el, -15);
    drag(el, 80);
    expect(dismiss).not.toHaveBeenCalled();
    drag(el, -60);
    expect(dismiss).toHaveBeenCalledWith("t1");
  });
});
