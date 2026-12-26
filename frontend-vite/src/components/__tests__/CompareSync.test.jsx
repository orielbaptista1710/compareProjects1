// src/components/__tests__/CompareSync.test.jsx
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render } from "@testing-library/react";

import CompareSync from "../CompareSync";
import { AuthContext } from "../../contexts/AuthContext";
import { CustomerActivityContext } from "../../contexts/CustomerActivityContext";
import { CompareContext } from "../../contexts/CompareContext";

// CompareSync is headless (renders null), so these tests wire the three contexts
// it reads directly rather than mocking modules, and drive it purely through
// rerenders with new context values — mirroring how the values actually change
// over time as AuthContext/CustomerActivityContext resolve async work.
function Harness({
  currentUser,
  savedCompareProperties,
  activityReady,
  syncCompareList,
  compareList,
  setCompareList,
}) {
  return (
    <AuthContext.Provider value={{ currentUser }}>
      <CustomerActivityContext.Provider
        value={{ savedCompareProperties, syncCompareList, activityReady }}
      >
        <CompareContext.Provider value={{ compareList, setCompareList }}>
          <CompareSync />
        </CompareContext.Provider>
      </CustomerActivityContext.Provider>
    </AuthContext.Provider>
  );
}

const guestProp = { _id: "guest-1" };
const serverProp = { _id: "server-1" };
const noProps = [];

describe("CompareSync", () => {
  let syncCompareList;
  let setCompareList;

  beforeEach(() => {
    syncCompareList = vi.fn().mockResolvedValue(undefined);
    setCompareList = vi.fn();
  });

  it("regression: does not sync a merge to the server before the post-login activity fetch settles", () => {
    const { rerender } = render(
      <Harness
        currentUser={null}
        savedCompareProperties={[]}
        activityReady={false}
        syncCompareList={syncCompareList}
        compareList={[guestProp]}
        setCompareList={setCompareList}
      />
    );

    // User logs in, but /my-activity hasn't resolved yet: activityReady is still
    // false and savedCompareProperties is still the pre-fetch default. Before the
    // fix, the login transition alone was enough to trigger an immediate merge+PUT
    // using that empty server list, silently overwriting any real server-saved
    // compare list with just the guest's local one.
    rerender(
      <Harness
        currentUser={{ uid: "u1" }}
        savedCompareProperties={[]}
        activityReady={false}
        syncCompareList={syncCompareList}
        compareList={[guestProp]}
        setCompareList={setCompareList}
      />
    );

    expect(syncCompareList).not.toHaveBeenCalled();
    expect(setCompareList).not.toHaveBeenCalled();

    // The fetch now resolves with the real server list.
    rerender(
      <Harness
        currentUser={{ uid: "u1" }}
        savedCompareProperties={[serverProp]}
        activityReady={true}
        syncCompareList={syncCompareList}
        compareList={[guestProp]}
        setCompareList={setCompareList}
      />
    );

    expect(syncCompareList).toHaveBeenCalledTimes(1);
    expect(syncCompareList).toHaveBeenCalledWith(
      expect.arrayContaining([serverProp._id, guestProp._id])
    );

    expect(setCompareList).toHaveBeenCalledTimes(1);
    const mergedList = setCompareList.mock.calls[0][0];
    expect(mergedList.map((p) => p._id).sort()).toEqual(
      [serverProp._id, guestProp._id].sort()
    );
  });

  it("keeps the fresh server copy when a property is in both the local and server lists", () => {
    // Local copy is stale (old price) and thin (no amenities); server copy is current.
    const staleLocal = { _id: "shared-1", price: 10000000 };
    const freshServer = { _id: "shared-1", price: 9000000, amenities: ["Gym"] };

    render( 
      <Harness
        currentUser={null}
        savedCompareProperties={[]}
        activityReady={false}
        syncCompareList={syncCompareList}
        compareList={[staleLocal, guestProp]}
        setCompareList={setCompareList}
      />
    ).rerender(
      <Harness
        currentUser={{ uid: "u1" }}
        savedCompareProperties={[freshServer]}
        activityReady={true}
        syncCompareList={syncCompareList}
        compareList={[staleLocal, guestProp]}
        setCompareList={setCompareList}
      />
    );

    const mergedList = setCompareList.mock.calls[0][0];
    expect(mergedList.find((p) => p._id === "shared-1")).toBe(freshServer);
    // Guest-only picks are still kept.
    expect(mergedList.find((p) => p._id === "guest-1")).toBe(guestProp);
  });

  it("merges only once per login, even if savedCompareProperties changes again afterwards", () => {
    const { rerender } = render(
      <Harness
        currentUser={{ uid: "u1" }}
        savedCompareProperties={[serverProp]}
        activityReady={true}
        syncCompareList={syncCompareList}
        compareList={[guestProp]}
        setCompareList={setCompareList}
      />
    );

    expect(syncCompareList).toHaveBeenCalledTimes(1);

    rerender(
      <Harness
        currentUser={{ uid: "u1" }}
        savedCompareProperties={[serverProp, { _id: "server-2" }]}
        activityReady={true}
        syncCompareList={syncCompareList}
        compareList={[guestProp]}
        setCompareList={setCompareList}
      />
    );

    expect(syncCompareList).toHaveBeenCalledTimes(1);
  });

  it("ignores a null entry in the saved compare list instead of crashing on login", () => {
    render(
      <Harness
        currentUser={{ uid: "u1" }}
        savedCompareProperties={[serverProp, null]}
        activityReady={true}
        syncCompareList={syncCompareList}
        compareList={[null, guestProp]}
        setCompareList={setCompareList}
      />
    );

    const mergedList = setCompareList.mock.calls[0][0];
    expect(mergedList.map((p) => p._id)).toEqual([serverProp._id, guestProp._id]);
  });

  it("clears the compare list on logout so the next account doesn't inherit it", () => {
    const { rerender } = render(
      <Harness
        currentUser={{ uid: "u1" }}
        savedCompareProperties={[serverProp]}
        activityReady={true}
        syncCompareList={syncCompareList}
        compareList={[guestProp]}
        setCompareList={setCompareList}
      />
    );
    setCompareList.mockClear();

    rerender(
      <Harness
        currentUser={null}
        savedCompareProperties={[]}
        activityReady={false}
        syncCompareList={syncCompareList}
        compareList={[guestProp]}
        setCompareList={setCompareList}
      />
    );

    expect(setCompareList).toHaveBeenCalledWith([]);
  });

  it("does not clear a guest's compare list when nobody was logged in", () => {
    render(
      <Harness
        currentUser={null}
        savedCompareProperties={[]}
        activityReady={false}
        syncCompareList={syncCompareList}
        compareList={[guestProp]}
        setCompareList={setCompareList}
      />
    );

    expect(setCompareList).not.toHaveBeenCalled();
  });

  it("re-arms the merge on the next login after a logout", () => {
    const { rerender } = render(
      <Harness
        currentUser={{ uid: "u1" }}
        savedCompareProperties={[serverProp]}
        activityReady={true}
        syncCompareList={syncCompareList}
        compareList={[guestProp]}
        setCompareList={setCompareList}
      />
    );

    expect(syncCompareList).toHaveBeenCalledTimes(1);

    rerender(
      <Harness
        currentUser={null}
        savedCompareProperties={[]}
        activityReady={false}
        syncCompareList={syncCompareList}
        compareList={[guestProp]}
        setCompareList={setCompareList}
      />
    );

    rerender(
      <Harness
        currentUser={{ uid: "u2" }}
        savedCompareProperties={[{ _id: "server-3" }]}
        activityReady={true}
        syncCompareList={syncCompareList}
        compareList={[guestProp]}
        setCompareList={setCompareList}
      />
    );

    expect(syncCompareList).toHaveBeenCalledTimes(2);
  });

  it("does not send this tab's list when only the profile changes (Settings saved)", () => {
    vi.useFakeTimers();
    try {
      const ui = (customerName) => (
        <Harness
          currentUser={{ _id: "u1", customerName }}
          savedCompareProperties={[]}
          activityReady={true}
          syncCompareList={syncCompareList}
          compareList={noProps}
          setCompareList={setCompareList}
        />
      );
      const { rerender } = render(ui("Asha"));
      vi.advanceTimersByTime(1000);
      syncCompareList.mockClear();
      rerender(ui("Asha Rao"));
      vi.advanceTimersByTime(1000);
      expect(syncCompareList).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("flushes a still-pending debounced sync immediately on unmount instead of dropping it", () => {
    // Mount already logged-in with the merge already settled, so the debounce
    // effect (not the login-merge effect) is what's under test here.
    const { rerender, unmount } = render(
      <Harness
        currentUser={{ uid: "u1" }}
        savedCompareProperties={[guestProp]}
        activityReady={true}
        syncCompareList={syncCompareList}
        compareList={[guestProp]}
        setCompareList={setCompareList}
      />
    );

    expect(syncCompareList).toHaveBeenCalledTimes(1); // the initial merge

    const updatedList = [guestProp, { _id: "guest-2" }];

    // The user adds another property. This arms the 800ms debounce but the
    // timer hasn't fired yet.
    rerender(
      <Harness
        currentUser={{ uid: "u1" }}
        savedCompareProperties={[guestProp]}
        activityReady={true}
        syncCompareList={syncCompareList}
        compareList={updatedList}
        setCompareList={setCompareList}
      />
    );

    expect(syncCompareList).toHaveBeenCalledTimes(1); // still just the merge

    // Navigate away before the 800ms debounce would have fired.
    unmount();

    expect(syncCompareList).toHaveBeenCalledTimes(2);
    expect(syncCompareList).toHaveBeenLastCalledWith(
      updatedList.map((p) => p._id)
    );
  });
});
