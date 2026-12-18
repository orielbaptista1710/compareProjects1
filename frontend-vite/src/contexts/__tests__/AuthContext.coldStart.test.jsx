// What a signed-in customer sees while the backend cold-starts (Render can take
// ~50s): GET /api/customers/me stays pending the whole time.
//
// KNOWN-BROKEN (risk #1, decision 3): AuthProvider renders `{!loading && children}`
// and wraps the whole app (App.jsx), so every page, public ones included, is a
// blank screen until /me answers. Agreed: public pages render straight away;
// only customer-only pages wait. Remove `.fails` once fixed.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, act } from "@testing-library/react";

import { AuthProvider } from "../AuthContext";
import API from "../../api/api";
import { CustomerAuth } from "../../config/firebase";

vi.mock("../../api/api", () => ({ default: { get: vi.fn() } }));
vi.mock("../../config/firebase", () => ({
  CustomerAuth: { onAuthStateChanged: vi.fn(), currentUser: null },
}));
vi.mock("firebase/auth", () => ({ signOut: vi.fn() }));
const cache = vi.hoisted(() => ({ clear: vi.fn() }));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => cache }));

let authStateCallback;
const signedInUser = { getIdToken: vi.fn().mockResolvedValue("id-token") };

beforeEach(() => {
  vi.clearAllMocks();
  CustomerAuth.onAuthStateChanged.mockImplementation((cb) => {
    authStateCallback = cb;
    return vi.fn();
  });
});

function renderApp() {
  render(
    <AuthProvider>
      <main>Home page: featured listings</main>
    </AuthProvider>
  );
}

describe("AuthProvider during a backend cold start", () => {
  it("signed-out visitors see the page as soon as Firebase answers", async () => {
    renderApp();
    await act(async () => { await authStateCallback(null); });
    expect(screen.getByText("Home page: featured listings")).toBeInTheDocument();
  });

  it.fails("KNOWN-BROKEN: a signed-in customer sees public pages while /me is still pending", async () => {
    API.get.mockReturnValue(new Promise(() => {})); // backend asleep: never answers
    renderApp();
    await act(async () => { authStateCallback(signedInUser); });
    expect(API.get).toHaveBeenCalledWith("/api/customers/me");
    expect(screen.getByText("Home page: featured listings")).toBeInTheDocument();
  });
});
