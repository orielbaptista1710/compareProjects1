// Bell data for one login. Customers and developers use different endpoints
// because api.js picks the login (Firebase token or cookie) from the URL.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import API from "../../api/api";

export const CUSTOMER_NOTIFICATIONS = "/api/customers/notifications";
export const DEVELOPER_NOTIFICATIONS = "/api/auth/notifications";

const POLL_MS = 60_000; // paused by react-query while the browser tab is hidden

export default function useNotifications(endpoint, open) {
  const queryClient = useQueryClient();

  const { data: unreadCount = 0 } = useQuery({
    queryKey: ["notifications", endpoint, "unread"],
    queryFn: async () => (await API.get(`${endpoint}/unread-count`)).data.unreadCount,
    refetchInterval: POLL_MS,
    refetchOnWindowFocus: true,
    staleTime: POLL_MS / 2,
  });

  const listKey = ["notifications", endpoint, "list"];
  const list = useQuery({
    queryKey: listKey,
    queryFn: async () => (await API.get(endpoint)).data.notifications,
    enabled: open,
    staleTime: 0, // opening the bell always asks for the newest
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["notifications", endpoint] });
  const markRead = useMutation({
    mutationFn: (id) => API.put(`${endpoint}/${id}/read`),
    onSettled: refresh,
  });
  const markAllRead = useMutation({
    mutationFn: () => API.put(`${endpoint}/read-all`),
    onSettled: refresh,
  });

  // Off the screen at once; if saving fails, the refresh brings it back
  const hideWhere = async (isHidden) => {
    await queryClient.cancelQueries({ queryKey: listKey });
    queryClient.setQueryData(listKey, (old) => old?.filter((n) => !isHidden(n)));
  };
  const onError = () => toast.error("Couldn't clear that. Please try again.");
  const hide = useMutation({
    mutationFn: (id) => API.put(`${endpoint}/${id}/hide`),
    onMutate: (id) => hideWhere((n) => n._id === id),
    onError,
    onSettled: refresh,
  });
  const hideAll = useMutation({
    mutationFn: (before) => API.put(`${endpoint}/hide-all`, { before }),
    onMutate: () => hideWhere(() => true),
    onError,
    onSettled: refresh,
  });

  return { unreadCount, list, markRead, markAllRead, hide, hideAll };
}
