import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import API from "../../../../../../api/api";
import { AuthContext } from "../../../../../../contexts/AuthContext";
import ContactFormm from "../../PropertyPgContactFormm/ContactFormm";
import QuickLinks from "../../QuickLinks/QuickLinks";

vi.mock("../../../../../../api/api", () => ({ default: { post: vi.fn() } }));
vi.mock("../../../../../../hooks/useTurnstile", () => ({
  default: () => ({ token: "t", widget: null, reset: vi.fn() }),
}));
vi.mock("../../../../../../hooks/useHeartProperty", () => ({
  default: () => ({ isSaved: false, handleToggleHeart: vi.fn() }),
}));
vi.mock("../../../../../../contexts/AuthContext", async () => {
  const { createContext } = await import("react");
  return { AuthContext: createContext() };
});

const asha = { customerName: "Asha Deshmukh", customerPhone: "+919876543210", customerEmail: "asha@example.com" };
const property = { _id: "p1", title: "Sunteck Beach Residences" };

const tree = (Form, currentUser) => (
  <MemoryRouter>
    <AuthContext.Provider value={{ currentUser }}><Form property={property} /></AuthContext.Provider>
  </MemoryRouter>
);
const openQuick = () => {
  fireEvent.click(screen.getByRole("button", { name: "Send property enquiry" }));
  return within(screen.getByRole("dialog"));
};
const agree = (scope = screen) => fireEvent.click(scope.getByRole("checkbox", { name: /agree to be contacted/i }));
const sent = () => API.post.mock.calls[0][1];

describe("enquiry forms for a logged-in customer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    API.post.mockResolvedValue({});
  });

  it("sidebar form sends the account details without typing", async () => {
    const { rerender } = render(tree(ContactFormm, null));
    expect(screen.getByPlaceholderText("Enter your name")).toBeInTheDocument();
    rerender(tree(ContactFormm, asha)); // the profile arrives after the page
    expect(screen.queryByPlaceholderText("Enter your name")).toBeNull();
    agree();
    fireEvent.click(screen.getByRole("button", { name: /^Contact / }));
    await waitFor(() => expect(API.post).toHaveBeenCalled());
    expect(sent()).toMatchObject({ ...asha, customerPhone: "9876543210", customerContactConsent: true });
  });

  it("sidebar form still needs the consent tick", async () => {
    render(tree(ContactFormm, asha));
    fireEvent.click(screen.getByRole("button", { name: /^Contact / }));
    await waitFor(() => expect(document.querySelector(".cf-check-label--error")).not.toBeNull());
    expect(API.post).not.toHaveBeenCalled();
  });

  it("Change opens the fields, already filled in", async () => {
    render(tree(ContactFormm, asha));
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    expect(screen.getByPlaceholderText("Enter your name")).toHaveValue("Asha Deshmukh");
    fireEvent.change(screen.getByPlaceholderText("10-digit mobile number"), { target: { value: "9123456780" } });
    agree();
    fireEvent.click(screen.getByRole("button", { name: /^Contact / }));
    await waitFor(() => expect(API.post).toHaveBeenCalled());
    expect(sent().customerPhone).toBe("9123456780");
  });

  it("asks only for the phone when the account has none", () => {
    render(tree(ContactFormm, { ...asha, customerPhone: undefined }));
    expect(screen.getByPlaceholderText("Enter your name")).toHaveValue("Asha Deshmukh");
    expect(screen.getByPlaceholderText("10-digit mobile number")).toHaveValue("");
  });

  it("pop-up form sends the account details, or the changed ones", async () => {
    render(tree(QuickLinks, asha));
    const dialog = openQuick();
    expect(dialog.queryByPlaceholderText("Your Name")).toBeNull();
    fireEvent.click(dialog.getByRole("button", { name: "Change" }));
    fireEvent.change(dialog.getByPlaceholderText("Your Name"), { target: { value: "Ravi Kumar" } });
    agree(dialog);
    fireEvent.click(dialog.getByRole("button", { name: "Submit" }));
    await waitFor(() => expect(API.post).toHaveBeenCalled());
    expect(sent()).toMatchObject({ customerName: "Ravi Kumar", customerPhone: "9876543210" });
  });

  it("pop-up opens by itself when an Enquire button links here", () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: "/property/p1", state: { enquire: true } }]}>
        <AuthContext.Provider value={{ currentUser: asha }}><QuickLinks property={property} /></AuthContext.Provider>
      </MemoryRouter>
    );
    expect(within(screen.getByRole("dialog")).getByText("Asha Deshmukh")).toBeInTheDocument();
  });

  it("pop-up form is blank for a visitor", () => {
    render(tree(QuickLinks, null));
    expect(openQuick().getByPlaceholderText("Your Name")).toHaveValue("");
  });
});
