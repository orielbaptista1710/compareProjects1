import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import toast from "react-hot-toast";
import API from "../../../api/api";
import DeveloperPopup from "../DeveloperPopup";

vi.mock("../../../api/api", () => ({
  default: { post: vi.fn() },
}));

vi.mock("react-hot-toast", () => ({ default: { error: vi.fn() } }));

// jsdom can't load Cloudflare's script, so the bot-check hook is stubbed.
const turnstile = vi.hoisted(() => ({ token: "cf-token", reset: vi.fn() }));
vi.mock("../../../hooks/useTurnstile", () => ({
  default: () => ({ token: turnstile.token, reset: turnstile.reset, widget: null }),
}));

const fill = () => {
  fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Asha Rao" } });
  fireEvent.change(screen.getByLabelText("Company name"), { target: { value: "Rao Builders" } });
  fireEvent.change(screen.getByLabelText("Work email"), { target: { value: "asha@rao.in" } });
  fireEvent.change(screen.getByLabelText("Mobile number"), { target: { value: "98765 43210" } });
  fireEvent.click(screen.getByRole("checkbox"));
};

const submit = () => fireEvent.click(screen.getByRole("button", { name: "Send request" }));

describe("DeveloperPopup", () => {
  beforeEach(() => vi.clearAllMocks());

  it("renders nothing when closed", () => {
    const { container } = render(<DeveloperPopup isOpen={false} onClose={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("asks for all fields before sending", () => {
    render(<DeveloperPopup isOpen onClose={vi.fn()} />);
    submit();
    expect(toast.error).toHaveBeenCalledWith("Please fill in all fields.", expect.any(Object));
    expect(API.post).not.toHaveBeenCalled();
  });

  it("requires consent", () => {
    render(<DeveloperPopup isOpen onClose={vi.fn()} />);
    fill();
    fireEvent.click(screen.getByRole("checkbox")); // untick
    submit();
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/agree to be contacted/), expect.any(Object));
    expect(API.post).not.toHaveBeenCalled();
  });

  it("strips non-digits from the phone number", () => {
    render(<DeveloperPopup isOpen onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Mobile number"), { target: { value: "+91-98765" } });
    expect(screen.getByLabelText("Mobile number")).toHaveValue("9198765");
  });

  it("sends the lead and shows the success screen", async () => {
    API.post.mockResolvedValue({ status: 201, data: { success: true } });
    render(<DeveloperPopup isOpen onClose={vi.fn()} />);
    fill();
    submit();

    expect(await screen.findByText("Request received")).toBeInTheDocument();
    expect(API.post).toHaveBeenCalledWith("/api/leads/developer", {
      developerFullName: "Asha Rao",
      companyName: "Rao Builders",
      developerEmail: "asha@rao.in",
      developerPhone: "9876543210",
      developerContactConsent: true,
      source: "developer_popup",
      turnstileToken: "cf-token",
    });
    expect(turnstile.reset).toHaveBeenCalled(); // the token is single-use
    expect(screen.getByText(/\+91 9876543210/)).toBeInTheDocument();
  });

  it("keeps Send disabled until the bot check has a token", () => {
    turnstile.token = "";
    render(<DeveloperPopup isOpen onClose={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Send request" })).toBeDisabled();
    turnstile.token = "cf-token";
  });

  it("tells a repeat sender their earlier request is in", async () => {
    API.post.mockResolvedValue({ status: 200, data: { success: true } });
    render(<DeveloperPopup isOpen onClose={vi.fn()} />);
    fill();
    submit();
    expect(await screen.findByText("We already have your request")).toBeInTheDocument();
  });

  it("shows an error and keeps the form when sending fails", async () => {
    API.post.mockRejectedValue(new Error("network"));
    render(<DeveloperPopup isOpen onClose={vi.fn()} />);
    fill();
    submit();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/Something went wrong/), expect.any(Object)));
    expect(screen.getByLabelText("Your name")).toHaveValue("Asha Rao");
  });

  it("does not close on an outside click once the user has typed", () => {
    const onClose = vi.fn();
    render(<DeveloperPopup isOpen onClose={onClose} />);
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "A" } });
    fireEvent.mouseDown(document.body);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes on an outside click when the form is empty", () => {
    const onClose = vi.fn();
    render(<DeveloperPopup isOpen onClose={onClose} />);
    fireEvent.mouseDown(document.body);
    expect(onClose).toHaveBeenCalled();
  });

  it("closes from the Done button after success", async () => {
    API.post.mockResolvedValue({ status: 201, data: { success: true } });
    const onClose = vi.fn();
    render(<DeveloperPopup isOpen onClose={onClose} />);
    fill();
    submit();
    fireEvent.click(await screen.findByRole("button", { name: "Done" }));
    expect(onClose).toHaveBeenCalled();
  });
});
