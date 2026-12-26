// Customer/agent login (/customer-login, /agent-login). The flow is:
// Firebase sign-in → backend firebase-login (never creates a profile: 404
// PROFILE_NOT_FOUND sends the user to finish signup; refuses suspended
// accounts) → refreshUser() → /customer-profile.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import toast from "react-hot-toast";

import CustomerLoginPage from "../CustomerLoginPage";
import { AuthContext } from "../../../../contexts/AuthContext";
import API from "../../../../api/api";
import { signInWithEmailAndPassword, sendPasswordResetEmail, signOut } from "firebase/auth";

const mockNavigate = vi.fn();
let mockLocationState = null;

vi.mock("react-router-dom", () => ({
  useNavigate: () => mockNavigate,
  useLocation: () => ({ state: mockLocationState }),
}));

vi.mock("../../../../api/api", () => ({
  default: { post: vi.fn(), get: vi.fn() },
}));

vi.mock("react-hot-toast", () => ({
  default: { error: vi.fn(), success: vi.fn() },
}));

vi.mock("firebase/auth", () => ({
  signInWithEmailAndPassword: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("../../../../config/firebase", () => ({
  CustomerAuth: {},
}));

function createDeferred() {
  let resolve;
  const promise = new Promise((res) => { resolve = res; });
  return { promise, resolve };
}

const credential = { user: { getIdToken: vi.fn().mockResolvedValue("id-token") } };

let refreshUser;

function renderPage(props = {}) {
  return render(
    <AuthContext.Provider value={{ refreshUser }}>
      <CustomerLoginPage {...props} />
    </AuthContext.Provider>
  );
}

// delay: null types instantly, so the suite doesn't hit the 5s test timeout.
async function fillAndSubmit({ email = "asha@example.com", password = "Passw0rd!", props } = {}) {
  const user = userEvent.setup({ delay: null });
  renderPage(props);
  await user.type(screen.getByLabelText("Email Address"), email);
  await user.type(screen.getByLabelText("Password"), password);
  await user.click(screen.getByRole("button", { name: /^login$/i }));
  return user;
}

beforeEach(() => {
  vi.clearAllMocks();
  mockLocationState = null;
  refreshUser = vi.fn().mockResolvedValue(undefined);
  signInWithEmailAndPassword.mockResolvedValue(credential);
  API.post.mockResolvedValue({ data: { customer: {} } });
  signOut.mockResolvedValue(undefined);
});

describe("CustomerLoginPage", () => {
  it("signs in with Firebase, then tells the backend, then opens the profile", async () => {
    await fillAndSubmit();

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/customer-profile"));
    expect(signInWithEmailAndPassword).toHaveBeenCalledWith({}, "asha@example.com", "Passw0rd!");
    expect(API.post).toHaveBeenCalledWith("/api/customers/firebase-login", { token: "id-token" });
    expect(signInWithEmailAndPassword.mock.invocationCallOrder[0])
      .toBeLessThan(API.post.mock.invocationCallOrder[0]);
  });

  it("regression: waits for the profile to reload before opening the profile page", async () => {
    // AuthContext's own /me check can run before firebase-login has created
    // the Mongo record and come back 401. Without the reload, the profile
    // route guard saw no user and bounced the customer back to login.
    const reload = createDeferred();
    refreshUser.mockReturnValue(reload.promise);

    await fillAndSubmit();

    await waitFor(() => expect(refreshUser).toHaveBeenCalled());
    expect(mockNavigate).not.toHaveBeenCalled();

    reload.resolve();

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/customer-profile"));
    expect(API.post.mock.invocationCallOrder[0]).toBeLessThan(refreshUser.mock.invocationCallOrder[0]);
  });

  it("shows a friendly message for a wrong password and never calls the backend", async () => {
    signInWithEmailAndPassword.mockRejectedValue({ code: "auth/invalid-credential" });
    vi.spyOn(console, "error").mockImplementation(() => {});

    await fillAndSubmit({ password: "wrong-password" });

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Invalid email or password.", expect.any(Object)));
    expect(API.post).not.toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("shows why the backend refused (suspended account) and signs them back out of Firebase", async () => {
    API.post.mockRejectedValue({
      response: { status: 403, data: { message: "Your account has been suspended. Contact support." } },
    });
    vi.spyOn(console, "error").mockImplementation(() => {});

    await fillAndSubmit();

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Your account has been suspended. Contact support.", expect.any(Object))
    );
    expect(signOut).toHaveBeenCalled();
    expect(refreshUser).not.toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  describe("Firebase account with no profile (404 PROFILE_NOT_FOUND)", () => {
    const profileNotFound = {
      response: {
        status: 404,
        data: { code: "PROFILE_NOT_FOUND", message: "We could not find your profile. Please finish signing up." },
      },
    };

    it.each([
      [{}, "/customer-signup?finish=1"],
      [{ isAgent: true }, "/agent-signup?finish=1"],
    ])("with props %o: stays signed in and opens finish signup (%s)", async (props, path) => {
      // Signing out here caused a loop: signup then said "email already in use".
      API.post.mockRejectedValue(profileNotFound);
      vi.spyOn(console, "error").mockImplementation(() => {});

      await fillAndSubmit({ props });

      await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith(path));
      expect(signOut).not.toHaveBeenCalled();
      expect(refreshUser).not.toHaveBeenCalled();
    });

    it("a 404 without that code is still a refusal: signs out and shows the message", async () => {
      API.post.mockRejectedValue({ response: { status: 404, data: { message: "Not found" } } });
      vi.spyOn(console, "error").mockImplementation(() => {});

      await fillAndSubmit();

      await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Not found", expect.any(Object)));
      expect(signOut).toHaveBeenCalled();
      expect(mockNavigate).not.toHaveBeenCalled();
    });

    it("says why when finish signup sent them back here (Firebase session gone)", () => {
      mockLocationState = { finishSignup: true };
      renderPage();
      expect(screen.getByRole("status")).toHaveTextContent("Log in to finish signing up.");
    });
  });

  it("shows a generic message (not server internals) when the backend errors", async () => {
    API.post.mockRejectedValue({ response: { status: 500, data: { message: "Server error" } } });
    vi.spyOn(console, "error").mockImplementation(() => {});

    await fillAndSubmit();

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Login failed. Please try again.", expect.any(Object)));
    expect(signOut).toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("doesn't contact Firebase when a field is empty", async () => {
    // fireEvent.submit skips the browser's own "required" check, so this
    // exercises the page's check.
    const { container } = renderPage();

    fireEvent.submit(container.querySelector("form"));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Please fill in both fields.", expect.any(Object)));
    expect(signInWithEmailAndPassword).not.toHaveBeenCalled();
  });

  it("sends only one login while the first is still in progress (double-click)", async () => {
    const signIn = createDeferred();
    signInWithEmailAndPassword.mockReturnValue(signIn.promise);

    const user = await fillAndSubmit();
    const button = screen.getByRole("button", { name: /logging in/i });
    expect(button).toBeDisabled();
    await user.click(button);

    expect(signInWithEmailAndPassword).toHaveBeenCalledTimes(1);

    signIn.resolve(credential);
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledTimes(1));
  });

  describe("forgot password", () => {
    it("always says the reset email was sent, even for an unknown email (no account enumeration)", async () => {
      sendPasswordResetEmail.mockRejectedValue({ code: "auth/user-not-found" });
      vi.spyOn(console, "error").mockImplementation(() => {});
      const user = userEvent.setup();
      renderPage();

      await user.type(screen.getByLabelText("Email Address"), "nobody@example.com");
      await user.click(screen.getByRole("button", { name: /forgot password/i }));

      await waitFor(() => expect(screen.getByText(/reset email sent/i)).toBeInTheDocument());
      expect(sendPasswordResetEmail).toHaveBeenCalledWith({}, "nobody@example.com");
    });

    it("asks for an email first instead of calling Firebase", async () => {
      const user = userEvent.setup();
      renderPage();

      await user.click(screen.getByRole("button", { name: /forgot password/i }));

      expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/enter your email address above/i), expect.any(Object));
      expect(sendPasswordResetEmail).not.toHaveBeenCalled();
    });
  });

  describe("agent variant (/agent-login)", () => {
    it("is titled for agents and sends 'Sign up' to /agent-signup", async () => {
      const user = userEvent.setup();
      renderPage({ isAgent: true });

      expect(screen.getByRole("heading", { name: "Agent Login" })).toBeInTheDocument();
      await user.click(screen.getByText("Sign up"));

      expect(mockNavigate).toHaveBeenCalledWith("/agent-signup");
    });

    it.each([{}, { isAgent: true }])(
      "with props %o: has no Owner/Agent choice (the account decides, not the login page)",
      (props) => {
        renderPage(props);
        expect(screen.queryByRole("button", { name: "Owner" })).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Agent" })).not.toBeInTheDocument();
      }
    );

    it("the customer page sends 'Sign up' to /customer-signup", async () => {
      const user = userEvent.setup();
      renderPage();

      expect(screen.getByRole("heading", { name: "Customer Login" })).toBeInTheDocument();
      await user.click(screen.getByText("Sign up"));

      expect(mockNavigate).toHaveBeenCalledWith("/customer-signup");
    });
  });

  // KNOWN-BROKEN (risk #7, decision 2): "no account" and "wrong password" must
  // look the same, or the page tells anyone which emails are registered (if
  // Firebase email-enumeration protection is off). Remove `.fails` once fixed.
  describe("login errors don't reveal whether an email is registered", () => {
    it.fails("KNOWN-BROKEN: auth/user-not-found shows the generic message", async () => {
      signInWithEmailAndPassword.mockRejectedValue({ code: "auth/user-not-found" });
      vi.spyOn(console, "error").mockImplementation(() => {});
      await fillAndSubmit({ email: "nobody@example.com" });
      await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Invalid email or password.", expect.any(Object)));
    });

    it.fails("KNOWN-BROKEN: auth/wrong-password shows the generic message", async () => {
      signInWithEmailAndPassword.mockRejectedValue({ code: "auth/wrong-password" });
      vi.spyOn(console, "error").mockImplementation(() => {});
      await fillAndSubmit({ password: "wrong-password" });
      await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Invalid email or password.", expect.any(Object)));
    });
  });

  // Uses the agreed contract shape { message }. The server does NOT send it yet:
  // rateLimiters.js sends { error }, so today the user sees the generic message.
  // That server bug is the KNOWN-BROKEN test in
  // backend/fakeTests/customerAuthRateLimit.int.test.js. This test passing does
  // not mean 429 works end to end.
  it("shows the server's rate-limit message on 429 (contract: every 4xx carries `message`)", async () => {
    API.post.mockRejectedValue({
      response: { status: 429, data: { message: "Too many auth attempts — please wait before trying again." } },
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    await fillAndSubmit();
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Too many auth attempts — please wait before trying again.", expect.any(Object))
    );
  });
});
