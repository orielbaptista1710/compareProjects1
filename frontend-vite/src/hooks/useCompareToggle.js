import { useMemo, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { useCompare } from "../contexts/CompareContext";
import { propertyQuery } from "./useProperty";
import { MAX_COMPARE } from "./useCompareList";

// Add/remove for cards that carry only a few fields (shortlist, recommendations):
// the full listing is loaded before it is added, because the compare page needs it.
export default function useCompareToggle() {
  const queryClient = useQueryClient();
  const { compareList, addToCompare, removeFromCompare } = useCompare();
  const compareIds = useMemo(() => new Set(compareList.map((p) => p._id)), [compareList]);
  const adding = useRef(false);

  const toggleCompare = async (property) => {
    if (compareIds.has(property._id)) return removeFromCompare(property._id);
    if (compareList.length >= MAX_COMPARE) return addToCompare(property); // only shows "remove one first"
    if (adding.current) return;

    adding.current = true;
    try {
      addToCompare(await queryClient.fetchQuery(propertyQuery(property._id)));
    } catch {
      toast.error("Couldn't add this property to compare. Please try again.", { id: "compare" });
    } finally {
      adding.current = false;
    }
  };

  return { compareIds, toggleCompare };
}
