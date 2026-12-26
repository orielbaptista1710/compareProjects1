import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import toast from "react-hot-toast";
import useCompareList, { MAX_COMPARE } from "../useCompareList";

vi.mock("react-hot-toast", () => ({ default: Object.assign(vi.fn(), { error: vi.fn() }) }));

describe("useCompareList toasts", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it("explains a duplicate and a full list, and stays quiet on a normal add", () => {
    const { result } = renderHook(() => useCompareList());
    for (let i = 0; i < MAX_COMPARE; i++) act(() => { result.current.addToCompare({ _id: `p${i}` }); });
    expect(toast).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();

    act(() => { result.current.addToCompare({ _id: "p0" }); });
    expect(toast).toHaveBeenCalledWith(expect.stringContaining("already"), { id: "compare" });

    act(() => { result.current.addToCompare({ _id: "extra" }); });
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining(`up to ${MAX_COMPARE}`), { id: "compare" });
    expect(result.current.compareList).toHaveLength(MAX_COMPARE);
  });
});
