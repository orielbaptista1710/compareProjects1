import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import toast from "react-hot-toast";
import { AuthContext } from "../../../../contexts/AuthContext";
import { CustomerActivityContext } from "../../../../contexts/CustomerActivityContext";
import HeaderShortlistLink from "../HeaderShortlistLink";

vi.mock("react-hot-toast", () => ({ default: vi.fn() }));
vi.mock("../../../../contexts/AuthContext", async () => {
  const { createContext } = await import("react");
  return { AuthContext: createContext() };
});
vi.mock("../../../../contexts/CustomerActivityContext", async () => {
  const { createContext } = await import("react");
  return { CustomerActivityContext: createContext() };
});

const setup = (auth) => {
  const closeMenu = vi.fn();
  render(
    <MemoryRouter>
      <AuthContext.Provider value={auth}>
        <HeaderShortlistLink closeMenu={closeMenu} />
      </AuthContext.Provider>
    </MemoryRouter>
  );
  const link = screen.getByRole("link", { name: "My shortlist" });
  const target = link.getAttribute("href");
  fireEvent.click(link);
  return { target, closeMenu };
};

describe("HeaderShortlistLink", () => {
  beforeEach(() => vi.clearAllMocks());

  it("opens the shortlist tab for a signed-in customer", () => {
    const { target, closeMenu } = setup({ currentUser: { _id: "1" } });
    expect(target).toBe("/customer-profile?tab=shortlist");
    expect(closeMenu).toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
  });

  it("shows how many properties are saved", () => {
    render(
      <MemoryRouter>
        <AuthContext.Provider value={{ currentUser: { _id: "1" } }}>
          <CustomerActivityContext.Provider value={{ heartPagination: { total: 3 } }}>
            <HeaderShortlistLink closeMenu={vi.fn()} />
          </CustomerActivityContext.Provider>
        </AuthContext.Provider>
      </MemoryRouter>
    );
    expect(screen.getByRole("link", { name: "My shortlist (3 saved)" })).toHaveTextContent("3");
  });

  it("sends a visitor to login and says why", () => {
    const { target } = setup({ currentUser: null });
    expect(target).toBe("/customer-login");
    expect(toast).toHaveBeenCalledWith("Log in to see your shortlist.", { id: "shortlist" });
  });

  it("doesn't treat a customer whose profile is still loading as signed out", () => {
    const { target } = setup({ currentUser: null, syncingProfile: true });
    expect(target).toBe("/customer-profile?tab=shortlist");
    expect(toast).not.toHaveBeenCalled();
  });
});
