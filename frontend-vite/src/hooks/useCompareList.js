// this hook is used to manage the compare list state
// it also saves the state to localStorage

//frontend-vite/src/hooks/useCompareList.js
import { useState, useEffect, useCallback } from "react";
import toast from "react-hot-toast";

export const MAX_COMPARE = 4;

export default function useCompareList() {
  const [compareList, setCompareList] = useState(() => {
    try {
      const saved = localStorage.getItem("compareList");
      const parsed = saved ? JSON.parse(saved) : [];
      // Drop anything that isn't a property (e.g. a stray null) so one bad
      // saved entry can't crash every component that reads p._id.
      return Array.isArray(parsed) ? parsed.filter((p) => p?._id) : [];
    } catch (error) {
      console.error("Failed to parse compare list:", error);
      return [];
    }
  });

  // Save to localStorage safely
  useEffect(() => {
    try {
      localStorage.setItem("compareList", JSON.stringify(compareList));
    } catch (error) {
      console.error("Failed to save compare list:", error);
    }
  }, [compareList]);

  // Add property (max MAX_COMPARE)
  const addToCompare = (property) => {
  // No toast when it is added: the compare bar opens and shows it.
  if (compareList.find((p) => p._id === property._id)) {
    toast("This property is already in your compare list.", { id: "compare" });
    return "duplicate";
  }
  if (compareList.length >= MAX_COMPARE) {
    toast.error(`You can compare up to ${MAX_COMPARE} properties. Remove one first.`, { id: "compare" });
    return "limit";
  }
  setCompareList((prev) => [...prev, property]);
  return "added";
};

  // Remove property
  // Stable reference so memoised consumers (CompareTable) don't re-render
  const removeFromCompare = useCallback((id) => {
    setCompareList((prev) => prev.filter((p) => p._id !== id));
  }, []);

  //  now also returning setCompareList
  return { compareList, setCompareList, addToCompare, removeFromCompare };
}
