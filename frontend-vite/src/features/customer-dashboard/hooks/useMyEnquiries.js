// src/features/customer-dashboard/hooks/useMyEnquiries.js
//
// Buyer enquiries on the logged-in owner's or agent's own listings.
// Must stay under /api/customers/ — api.js only attaches the Firebase token to
// URLs outside /api/properties/, /api/auth/ and /api/admin/.
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import API from "../../../api/api";

export const ENQUIRIES_PAGE_SIZE = 20;

export default function useMyEnquiries({ page = 1, enabled = true } = {}) {
  const { data, isPending, isError, isFetching, refetch } = useQuery({
    queryKey: ["my-enquiries", page],
    queryFn: async () =>
      (await API.get("/api/customers/enquiries", { params: { page, limit: ENQUIRIES_PAGE_SIZE } })).data,
    // Keep the current page on screen while the next one loads
    placeholderData: keepPreviousData,
    enabled,
  });

  const total = data?.total ?? 0;
  return {
    enquiries: data?.enquiries ?? [],
    total,
    totalPages: Math.max(1, Math.ceil(total / ENQUIRIES_PAGE_SIZE)),
    isPending,
    isError,
    isFetching,
    refetch,
  };
}
