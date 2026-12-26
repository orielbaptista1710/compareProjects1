// Covers the new email-verification wiring added to signup: sendEmailVerification
// is called only after the backend record is confirmed created, and a failure to
// send it must never block the user from reaching their new account.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import CustomerSignupPage from "../CustomerSignupPage";
import { AuthContext } from "../../../../contexts/AuthContext";
import API from "../../../../api/api";
import toast from "react-hot-toast";
import { createUserWithEmailAndPassword, sendEmailVerification, signOut } from "firebase/auth";

const mockNavigate = vi.fn();
// <Navigate> redirects, recorded instead of rendered.
const mockRedirect = vi.fn();
let mockSearch = "";

vi.mock("react-router-dom", () => ({
  useNavigate: () => mockNavigate,
  useSearchParams: () => [new URLSearchParams(mockSearch)],
  Navigate: (props) => { mockRedirect(props); return null; },
}));

// The signed-in Firebase user (finish mode reads CustomerAuth.currentUser).
const mockFirebase = vi.hoisted(() => ({ CustomerAuth: {} }));

vi.mock("../../../../api/api", () => ({
  default: { post: vi.fn() },
}));

vi.mock("react-hot-toast", () => ({
  default: { error: vi.fn(), success: vi.fn() },
}));

vi.mock("firebase/auth", () => ({
  createUserWithEmailAndPassword: vi.fn(),
  sendEmailVerification: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("../../../../config/firebase", () => mockFirebase);

beforeEach(() => {
  mockSearch = "";
  mockFirebase.CustomerAuth.currentUser = null;
});

function makeUserCredential(overrides = {}) {
  return {
    user: {
      getIdToken: vi.fn().mockResolvedValue("id-token"),
      delete: vi.fn().mockResolvedValue(undefined),
      ...overrides,
    },
  };
}

// delay: null types instantly — seven fields typed key by key ran past the
// 5s test timeout when the whole suite runs in parallel.
async function fillAndSubmit() {
  const user = userEvent.setup({ delay: null });
  render(<CustomerSignupPage />);

  await user.type(screen.getByLabelText("Full Name"), "Momotaro");
  await user.type(screen.getByLabelText("Email Address"), "momo@example.com");
  await user.type(screen.getByLabelText("WhatsApp Number"), "9876543210");
  // Strong enough to pass validate()'s strength.score >= 3 check:
  // length >= 8, an uppercase letter, a number, a special character.
  await user.type(screen.getByLabelText("Password"), "Passw0rd!");
  await user.type(screen.getByLabelText("Confirm Password"), "Passw0rd!");
  await user.click(screen.getByRole("checkbox"));
  await user.click(screen.getByRole("button", { name: /sign up/i }));
}

describe("CustomerSignupPage — email verification wiring", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("sends a verification email after the backend account is created, and navigates", async () => {
    createUserWithEmailAndPassword.mockResolvedValue(makeUserCredential());
    API.post.mockResolvedValue({ data: { customer: {} } });
    sendEmailVerification.mockResolvedValue(undefined);

    await fillAndSubmit();

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/customer-profile");
    });

    expect(sendEmailVerification).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalledWith("Verification email sent — check your inbox!");

    // Ordering matters: the backend call must resolve before the email is
    // sent, so a failed backend signup (which deletes the Firebase account)
    // never leaves a verification link pointing at a nonexistent account.
    const postOrder = API.post.mock.invocationCallOrder[0];
    const verifyOrder = sendEmailVerification.mock.invocationCallOrder[0];
    expect(postOrder).toBeLessThan(verifyOrder);
  });

  it("still navigates the user through when sending the verification email fails", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    createUserWithEmailAndPassword.mockResolvedValue(makeUserCredential());
    API.post.mockResolvedValue({ data: { customer: {} } });
    sendEmailVerification.mockRejectedValue(new Error("rate limited"));

    await fillAndSubmit();

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/customer-profile");
    });

    // Non-blocking on failure: the toast only says where to resend it.
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("resend it from your profile"));

    consoleSpy.mockRestore();
  });

  it("does not attempt to send a verification email when the backend signup call fails", async () => {
    createUserWithEmailAndPassword.mockResolvedValue(makeUserCredential());
    API.post.mockRejectedValue({ response: { status: 500 } });

    await fillAndSubmit();

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/signup failed/i), expect.any(Object));
    });

    expect(sendEmailVerification).not.toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});

describe("CustomerSignupPage — agent variant (/agent-signup)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  async function fillAgentAndSubmit({ agencyName = "Prime Realty", reraAgentId = "A51800012345" } = {}) {
    const user = userEvent.setup({ delay: null });
    render(<CustomerSignupPage isAgent />);

    await user.type(screen.getByLabelText("Full Name"), "Ravi");
    await user.type(screen.getByLabelText("Email Address"), "ravi@example.com");
    await user.type(screen.getByLabelText("WhatsApp Number"), "9876543210");
    if (agencyName) await user.type(screen.getByLabelText("Agency Name"), agencyName);
    if (reraAgentId) await user.type(screen.getByLabelText("RERA Agent Registration No."), reraAgentId);
    await user.type(screen.getByLabelText("Password"), "Passw0rd!");
    await user.type(screen.getByLabelText("Confirm Password"), "Passw0rd!");
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: /sign up/i }));
  }

  it("sends the agent application inside the signup call (one request), then navigates", async () => {
    createUserWithEmailAndPassword.mockResolvedValue(makeUserCredential());
    API.post.mockResolvedValue({ data: {} });
    sendEmailVerification.mockResolvedValue(undefined);

    await fillAgentAndSubmit();

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/customer-profile"));
    expect(API.post).toHaveBeenCalledTimes(1);
    expect(API.post).toHaveBeenCalledWith(
      "/api/customers/firebase-signup",
      expect.objectContaining({
        agentApplication: { agencyName: "Prime Realty", reraAgentId: "A51800012345" },
      })
    );
    expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/agent application submitted/i));
  });

  it("a plain customer signup sends no agent application", async () => {
    createUserWithEmailAndPassword.mockResolvedValue(makeUserCredential());
    API.post.mockResolvedValue({ data: { customer: {} } });
    sendEmailVerification.mockResolvedValue(undefined);

    await fillAndSubmit();

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/customer-profile"));
    expect(API.post.mock.calls[0][1]).not.toHaveProperty("agentApplication");
  });

  it("requires the agency name and RERA number before creating anything", async () => {
    await fillAgentAndSubmit({ agencyName: "", reraAgentId: "" });

    // The toast explains the first problem; every bad field is marked.
    expect(toast.error).toHaveBeenCalledWith("Enter your agency name", expect.any(Object));
    expect(screen.getByLabelText("Agency Name")).toHaveFocus();
    expect(screen.getByLabelText("Agency Name")).toBeInvalid();
    expect(screen.getByLabelText("RERA Agent Registration No.")).toBeInvalid();
    expect(createUserWithEmailAndPassword).not.toHaveBeenCalled();
  });

  it.each([400, 409])(
    "on a %s from the backend: shows its message, stays on the page and removes the new Firebase login",
    async (status) => {
      const credential = makeUserCredential();
      createUserWithEmailAndPassword.mockResolvedValue(credential);
      API.post.mockRejectedValue({ response: { status, data: { message: "Agency name is too short." } } });

      await fillAgentAndSubmit();

      await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Agency name is too short.", expect.any(Object)));
      expect(mockNavigate).not.toHaveBeenCalled();
      expect(sendEmailVerification).not.toHaveBeenCalled();
      // Otherwise the email is stuck: a retry says "already in use", and a
      // login would turn it into a customer account that can't become an agent.
      await waitFor(() => expect(credential.user.delete).toHaveBeenCalledTimes(1));
    }
  );

  it("keeps the Firebase login when the failure isn't a backend answer (e.g. offline)", async () => {
    const credential = makeUserCredential();
    createUserWithEmailAndPassword.mockResolvedValue(credential);
    API.post.mockRejectedValue(new Error("Network Error"));

    await fillAgentAndSubmit();

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/signup failed/i), expect.any(Object)));
    expect(credential.user.delete).not.toHaveBeenCalled();
  });
});

// Owner vs agent can't be changed after signup, so the user must confirm which
// one they are before anything is created.
describe("CustomerSignupPage — confirm owner/agent before signup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  async function fillWithoutConfirming(props = {}) {
    const user = userEvent.setup({ delay: null });
    const view = render(<CustomerSignupPage {...props} />);
    await user.type(screen.getByLabelText("Full Name"), "Asha");
    await user.type(screen.getByLabelText("Email Address"), "asha@example.com");
    await user.type(screen.getByLabelText("WhatsApp Number"), "9876543210");
    if (props.isAgent) {
      await user.type(screen.getByLabelText("Agency Name"), "Prime Realty");
      await user.type(screen.getByLabelText("RERA Agent Registration No."), "A51800012345");
    }
    await user.type(screen.getByLabelText("Password"), "Passw0rd!");
    await user.type(screen.getByLabelText("Confirm Password"), "Passw0rd!");
    return { user, ...view };
  }

  it.each([
    [{}, "Please confirm you're the owner"],
    [{ isAgent: true }, "Please confirm you're a RERA-registered agent"],
  ])("with props %o: refuses to create the account until confirmed", async (props, message) => {
    const { user } = await fillWithoutConfirming(props);
    await user.click(screen.getByRole("button", { name: /sign up/i }));

    expect(toast.error).toHaveBeenCalledWith(message, expect.any(Object));
    expect(createUserWithEmailAndPassword).not.toHaveBeenCalled();
  });

  it("asks owners and agents to confirm different things", () => {
    const { unmount } = render(<CustomerSignupPage />);
    expect(screen.getByRole("checkbox", { name: /not an agent or broker/i })).toBeInTheDocument();
    unmount();

    render(<CustomerSignupPage isAgent />);
    expect(screen.getByRole("checkbox", { name: /RERA-registered real estate agent/i })).toBeInTheDocument();
  });

  it("un-ticks the confirmation when the page switches between owner and agent", async () => {
    const { user, rerender } = await fillWithoutConfirming();
    await user.click(screen.getByRole("checkbox"));
    expect(screen.getByRole("checkbox")).toBeChecked();

    rerender(<CustomerSignupPage isAgent />);

    expect(screen.getByRole("checkbox")).not.toBeChecked();
  });
});

describe("CustomerSignupPage — backend error messages", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createUserWithEmailAndPassword.mockResolvedValue(makeUserCredential());
  });

  it("shows the server's message for a 4xx (rate limit)", async () => {
    API.post.mockRejectedValue({ response: { status: 429, data: { message: "Too many attempts. Try again later." } } });
    await fillAndSubmit();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Too many attempts. Try again later.", expect.any(Object)));
  });

  it("shows a generic message, not the 5xx text", async () => {
    API.post.mockRejectedValue({ response: { status: 500, data: { message: "Server error" } } });
    await fillAndSubmit();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Signup failed. Please try again.", expect.any(Object)));
    expect(toast.error).not.toHaveBeenCalledWith("Server error", expect.any(Object));
  });
});

// Login answered 404 PROFILE_NOT_FOUND: the Firebase account exists, the profile
// doesn't. Finish mode (?finish=1) creates only the profile, with the signed-in
// user's token: no new Firebase account, no password.
describe("CustomerSignupPage — finish signup (?finish=1)", () => {
  let refreshUser;
  let firebaseUser;

  beforeEach(() => {
    vi.clearAllMocks();
    mockSearch = "finish=1";
    refreshUser = vi.fn().mockResolvedValue(undefined);
    firebaseUser = {
      email: "ravi@example.com",
      emailVerified: true,
      getIdToken: vi.fn().mockResolvedValue("current-token"),
      delete: vi.fn(),
    };
    mockFirebase.CustomerAuth.currentUser = firebaseUser;
    API.post.mockResolvedValue({ data: { customer: {} } });
    sendEmailVerification.mockResolvedValue(undefined);
    signOut.mockResolvedValue(undefined);
  });

  function renderFinish(props = {}, currentUser = null) {
    return render(
      <AuthContext.Provider value={{ refreshUser, currentUser }}>
        <CustomerSignupPage {...props} />
      </AuthContext.Provider>
    );
  }

  async function fillFinishAndSubmit(props = {}) {
    const user = userEvent.setup({ delay: null });
    renderFinish(props);
    await user.type(screen.getByLabelText("Full Name"), "Ravi");
    await user.type(screen.getByLabelText("WhatsApp Number"), "9876543210");
    if (props.isAgent) {
      await user.type(screen.getByLabelText("Agency Name"), "Prime Realty");
      await user.type(screen.getByLabelText("RERA Agent Registration No."), "A51800012345");
    }
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: /finish signup/i }));
    return user;
  }

  it("asks only for the profile: no password fields, email shown read-only", () => {
    renderFinish();
    expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Confirm Password")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Email Address")).toHaveValue("ravi@example.com");
    expect(screen.getByLabelText("Email Address")).toHaveAttribute("readonly");
  });

  it("as a customer: calls firebase-signup with the current token, then opens the profile", async () => {
    await fillFinishAndSubmit();

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/customer-profile"));
    expect(createUserWithEmailAndPassword).not.toHaveBeenCalled();
    expect(API.post).toHaveBeenCalledWith("/api/customers/firebase-signup", {
      token: "current-token",
      customerName: "Ravi",
      customerPhone: "+919876543210",
    });
    expect(refreshUser).toHaveBeenCalled();
    expect(API.post.mock.invocationCallOrder[0]).toBeLessThan(refreshUser.mock.invocationCallOrder[0]);
    // Already verified: no second verification email.
    expect(sendEmailVerification).not.toHaveBeenCalled();
  });

  it("as an agent: sends the agent application and a verification email if unverified", async () => {
    firebaseUser.emailVerified = false;

    await fillFinishAndSubmit({ isAgent: true });

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/customer-profile"));
    expect(createUserWithEmailAndPassword).not.toHaveBeenCalled();
    expect(API.post).toHaveBeenCalledWith("/api/customers/firebase-signup", {
      token: "current-token",
      customerName: "Ravi",
      customerPhone: "+919876543210",
      agentApplication: { agencyName: "Prime Realty", reraAgentId: "A51800012345" },
    });
    expect(sendEmailVerification).toHaveBeenCalledWith(firebaseUser);
  });

  it("on a backend refusal: shows its message and keeps the Firebase account", async () => {
    API.post.mockRejectedValue({ response: { status: 400, data: { message: "That account already exists." } } });

    await fillFinishAndSubmit();

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("That account already exists.", expect.any(Object)));
    expect(firebaseUser.delete).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it.each([
    [{}, "/customer-login"],
    [{ isAgent: true }, "/agent-login"],
  ])("with props %o and no Firebase session (refresh after sign-out): sends to %s", (props, path) => {
    mockFirebase.CustomerAuth.currentUser = null;
    renderFinish(props);
    expect(mockRedirect).toHaveBeenCalledWith(
      expect.objectContaining({ to: path, replace: true, state: { finishSignup: true } })
    );
  });

  it("already has a profile: opens it instead of overwriting it", () => {
    renderFinish({}, { _id: "c1" });
    expect(mockRedirect).toHaveBeenCalledWith(expect.objectContaining({ to: "/customer-profile", replace: true }));
  });

  it("the Owner/Agent switch stays in finish mode", async () => {
    const user = userEvent.setup({ delay: null });
    renderFinish();
    await user.click(screen.getByRole("button", { name: "Agent" }));
    expect(mockNavigate).toHaveBeenCalledWith("/agent-signup?finish=1");
  });

  it("'Not you? Sign out' signs out and goes back to a normal signup", async () => {
    // Like the real signOut: the session is gone and the page re-renders
    // (AuthProvider does that) while the URL still says ?finish=1.
    signOut.mockImplementation(async () => { mockFirebase.CustomerAuth.currentUser = null; });
    const user = userEvent.setup({ delay: null });
    const { rerender } = renderFinish({ isAgent: true });
    await user.click(screen.getByRole("button", { name: /sign out/i }));
    await waitFor(() => expect(signOut).toHaveBeenCalled());
    rerender(
      <AuthContext.Provider value={{ refreshUser, currentUser: null }}>
        <CustomerSignupPage isAgent />
      </AuthContext.Provider>
    );

    const destinations = [
      ...mockRedirect.mock.calls.map(([props]) => props.to),
      ...mockNavigate.mock.calls.map(([to]) => to),
    ];
    expect(destinations).toContain("/agent-signup");
    expect(destinations).not.toContain("/agent-login");
  });
});
