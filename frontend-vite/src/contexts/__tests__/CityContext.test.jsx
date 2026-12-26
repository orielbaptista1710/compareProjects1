import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";

import { CityProvider, useCity } from "../CityContext";

const wrapper = ({ children }) => (
  <CityProvider>{children}</CityProvider>
);

describe("CityContext", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  describe("useCity", () => {
    it("throws an error when used outside CityProvider", () => {
      expect(() => {
        renderHook(() => useCity());
      }).toThrow("useCity must be used inside CityProvider");
    });

    it("defaults to Mumbai when no city is stored", () => {
      const { result } = renderHook(() => useCity(), {
        wrapper,
      });

      expect(result.current.city).toBe("Mumbai");
    });

    it("provides a setCity function", () => {
      const { result } = renderHook(() => useCity(), {
        wrapper,
      });

      expect(typeof result.current.setCity).toBe("function");
    });
  });

  it("doesn't store the default as if the visitor chose it", () => {
    renderHook(() => useCity(), { wrapper });
    expect(localStorage.getItem("selectedCity")).toBeNull();
  });

  describe("localStorage initialization", () => {
    it("loads the previously selected city from localStorage", () => {
      localStorage.setItem("selectedCity", "Mumbai");

      const { result } = renderHook(() => useCity(), {
        wrapper,
      });

      expect(result.current.city).toBe("Mumbai");
    });

    it("loads different valid city values from localStorage", () => {
      localStorage.setItem("selectedCity", "Pune");

      const { result } = renderHook(() => useCity(), {
        wrapper,
      });

      expect(result.current.city).toBe("Pune");
    });

    it("ignores a stored value that is not a selectable city", () => {
      localStorage.setItem("selectedCity", "<script>alert(1)</script>");

      const { result } = renderHook(() => useCity(), {
        wrapper,
      });

      expect(result.current.city).toBe("Mumbai");
    });
  });

  describe("updating the city", () => {
    it("updates the city state when setCity is called", () => {
      const { result } = renderHook(() => useCity(), {
        wrapper,
      });

      act(() => {
        result.current.setCity("Mumbai");
      });

      expect(result.current.city).toBe("Mumbai");
    });

    it("allows the city to be changed multiple times", () => {
      const { result } = renderHook(() => useCity(), {
        wrapper,
      });

      act(() => {
        result.current.setCity("Mumbai");
      });

      expect(result.current.city).toBe("Mumbai");

      act(() => {
        result.current.setCity("Delhi");
      });

      expect(result.current.city).toBe("Delhi");

      act(() => {
        result.current.setCity("Bangalore");
      });

      expect(result.current.city).toBe("Bangalore");
    });
  });

  describe("localStorage persistence", () => {
    it("saves a selected city to localStorage", () => {
      const { result } = renderHook(() => useCity(), {
        wrapper,
      });

      act(() => {
        result.current.setCity("Mumbai");
      });

      expect(localStorage.getItem("selectedCity")).toBe("Mumbai");
    });

    it("updates localStorage when the city changes", () => {
      const { result } = renderHook(() => useCity(), {
        wrapper,
      });

      act(() => {
        result.current.setCity("Mumbai");
      });

      expect(localStorage.getItem("selectedCity")).toBe("Mumbai");

      act(() => {
        result.current.setCity("Delhi");
      });

      expect(localStorage.getItem("selectedCity")).toBe("Delhi");
    });

    it("persists the latest selected city", () => {
      const { result } = renderHook(() => useCity(), {
        wrapper,
      });

      act(() => {
        result.current.setCity("Mumbai");
        result.current.setCity("Pune");
        result.current.setCity("Delhi");
      });

      expect(result.current.city).toBe("Delhi");
      expect(localStorage.getItem("selectedCity")).toBe("Delhi");
    });
  });

  describe("clearing the city", () => {
    it("removes the city from localStorage when set to null", () => {
      localStorage.setItem("selectedCity", "Mumbai");

      const { result } = renderHook(() => useCity(), {
        wrapper,
      });

      expect(result.current.city).toBe("Mumbai");

      act(() => {
        result.current.setCity(null);
      });

      expect(result.current.city).toBeNull();
      expect(localStorage.getItem("selectedCity")).toBeNull();
    });

    it("removes the city from localStorage when set to an empty string", () => {
      localStorage.setItem("selectedCity", "Mumbai");

      const { result } = renderHook(() => useCity(), {
        wrapper,
      });

      act(() => {
        result.current.setCity("");
      });

      expect(result.current.city).toBe("");
      expect(localStorage.getItem("selectedCity")).toBeNull();
    });

    it("allows a new city to be selected after clearing", () => {
      const { result } = renderHook(() => useCity(), {
        wrapper,
      });

      act(() => {
        result.current.setCity("Mumbai");
      });

      expect(localStorage.getItem("selectedCity")).toBe("Mumbai");

      act(() => {
        result.current.setCity(null);
      });

      expect(localStorage.getItem("selectedCity")).toBeNull();

      act(() => {
        result.current.setCity("Delhi");
      });

      expect(result.current.city).toBe("Delhi");
      expect(localStorage.getItem("selectedCity")).toBe("Delhi");
    });
  });

  describe("blocked storage", () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it("falls back to Mumbai when reading storage throws", () => {
      vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
        throw new Error("SecurityError");
      });

      const { result } = renderHook(() => useCity(), { wrapper });

      expect(result.current.city).toBe("Mumbai");
    });

    it("still changes the city when writing storage throws", () => {
      vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw new Error("QuotaExceededError");
      });
      vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
        throw new Error("QuotaExceededError");
      });

      const { result } = renderHook(() => useCity(), { wrapper });

      act(() => {
        result.current.setCity("Pune");
      });
      expect(result.current.city).toBe("Pune");

      act(() => {
        result.current.setCity(null);
      });
      expect(result.current.city).toBeNull();
    });
  });

  describe("application lifecycle behavior", () => {
    it("restores the saved city when the provider is mounted again", () => {
      const firstRender = renderHook(() => useCity(), {
        wrapper,
      });

      act(() => {
        firstRender.result.current.setCity("Mumbai");
      });

      expect(localStorage.getItem("selectedCity")).toBe("Mumbai");

      firstRender.unmount();

      const secondRender = renderHook(() => useCity(), {
        wrapper,
      });

      expect(secondRender.result.current.city).toBe("Mumbai");
    });
  });
});