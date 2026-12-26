import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import toast from "react-hot-toast";
import shareLink from "../shareLink";

vi.mock("react-hot-toast", () => ({ default: { success: vi.fn(), error: vi.fn() } }));

const link = { title: "Flat", url: "https://example.com/property/1" };

describe("shareLink", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.unstubAllGlobals());

  it("copies the link and says so when there is no share sheet", async () => {
    const writeText = vi.fn().mockResolvedValue();
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    await shareLink(link);
    expect(writeText).toHaveBeenCalledWith(link.url);
    expect(toast.success).toHaveBeenCalledWith("Link copied to clipboard");
  });

  it("shows an error when the link can't be copied", async () => {
    vi.stubGlobal("navigator", {}); // no clipboard on plain http
    await shareLink(link);
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  it("stays quiet when the visitor closes the share sheet", async () => {
    const share = vi.fn().mockRejectedValue(new DOMException("closed", "AbortError"));
    vi.stubGlobal("navigator", { share });
    await shareLink(link);
    expect(toast.error).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });
});
