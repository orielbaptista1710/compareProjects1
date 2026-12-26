// The admin "Notifications" tab: send a message to everyone, and the records of
// everything that was sent (nothing here is ever deleted).
import { useEffect, useRef, useState } from "react";
import {
  Alert, Box, Button, Chip, Skeleton, Tab, Table, TableBody, TableCell, TableHead, TablePagination, TableRow,
  Tabs, Typography,
} from "@mui/material";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import API from "../../../api/api";
import { DEVELOPER_DEVICES, syncPush } from "../../../shared/push/push";
import BroadcastForm from "./BroadcastForm";
import toastError from "../../../utils/toastError";
import { AUDIENCE_LABELS } from "./audiences";
import { formatDateTime as when } from "./formatDateTime";

const PAGE_SIZE = 20; // fixed by the server
const PROGRESS_MS = 3000;

// Statuses worth a label; "sent" is the normal case
const STATUS = {
  scheduled: { label: "Scheduled", color: "info" },
  sending: { label: "Sending…" },
  cancelled: { label: "Cancelled", color: "error" },
};

const Message = ({ row }) => (
  <TableCell sx={{ minWidth: 220, overflowWrap: "anywhere" }}>
    <Typography variant="body2" sx={{ fontWeight: 600 }}>{row.title}</Typography>
    <Typography variant="caption" color="text.secondary">{row.body}</Typography>
  </TableCell>
);

function CancelButton({ row }) {
  const queryClient = useQueryClient();
  const cancel = useMutation({
    mutationFn: () => API.put(`/api/admin/broadcasts/${row._id}/cancel`),
    onSuccess: () => toast.success("Cancelled"),
    onError: (err) => toastError(err, "Couldn't cancel it"),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["adminBroadcasts"] });
      queryClient.invalidateQueries({ queryKey: ["adminBroadcastAudience"] });
    },
  });
  return (
    <Button size="small" color="error" disabled={cancel.isPending} onClick={() => cancel.mutate()} aria-label={`Cancel "${row.title}"`}>
      Cancel
    </Button>
  );
}

const VIEWS = {
  broadcasts: {
    label: "Sent to everyone",
    url: "/api/admin/broadcasts",
    queryKey: "adminBroadcasts",
    empty: "No messages sent yet.",
    columns: ["Message", "Sent to", "Sent by", "Date", "Delivered", "Failed", "Tapped", ""],
    cells: (row, onSendAgain) => (
      <>
        <Message row={row} />
        <TableCell>{AUDIENCE_LABELS[row.audience]}{row.city && `, ${row.city}`}</TableCell>
        <TableCell>{row.sentBy?.displayName ?? "—"}</TableCell>
        <TableCell>
          {when(row.sendAt ?? row.createdAt)}{" "}
          {STATUS[row.status] && <Chip size="small" variant="outlined" {...STATUS[row.status]} />}
        </TableCell>
        <TableCell>{row.sentCount}</TableCell>
        <TableCell>{row.failedCount}</TableCell>
        <TableCell>{row.openedCount ?? 0}</TableCell>
        <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
          {row.status === "scheduled" && <CancelButton row={row} />}
          <Button size="small" onClick={() => onSendAgain(row)} aria-label={`Send "${row.title}" again`}>Send again</Button>
        </TableCell>
      </>
    ),
  },
  personal: {
    label: "Personal messages",
    url: "/api/admin/notifications",
    queryKey: "adminPersonalNotifications",
    empty: "No personal messages yet.",
    columns: ["Message", "To", "Caused by", "Date", "Read", "Cleared by user"],
    cells: (row) => (
      <>
        <Message row={row} />
        <TableCell>{row.recipientId?.displayName ?? row.recipientId?.customerName ?? "Deleted account"}</TableCell>
        <TableCell>{row.actorId?.displayName ?? "—"}</TableCell>
        <TableCell>{when(row.createdAt)}</TableCell>
        <TableCell>{when(row.readAt)}</TableCell>
        <TableCell>{when(row.hiddenAt)}</TableCell>
      </>
    ),
  },
};

function Records({ view, onSendAgain }) {
  const { url, queryKey, empty, columns, cells } = VIEWS[view];
  const [page, setPage] = useState(0);
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: [queryKey, page],
    queryFn: async () => (await API.get(url, { params: { page: page + 1 } })).data,
    placeholderData: keepPreviousData,
    staleTime: 0,
    // Follow the counts while a message is going out
    refetchInterval: (query) =>
      query.state.data?.data?.some((row) => row.status === "sending") ? PROGRESS_MS : false,
  });

  if (isPending) return <Skeleton variant="rectangular" height={160} sx={{ borderRadius: 1 }} />;
  if (isError && !data) {
    return (
      <Alert severity="error" action={<Button size="small" onClick={() => refetch()}>Retry</Button>}>
        Failed to load the messages.
      </Alert>
    );
  }
  const rows = data?.data ?? [];
  if (!rows.length && page === 0) {
    return <Typography color="text.secondary" sx={{ py: 4, textAlign: "center" }}>{empty}</Typography>;
  }

  return (
    <Box sx={{ overflowX: "auto", border: 1, borderColor: "divider", borderRadius: "var(--radius-lg)", bgcolor: "background.paper" }}>
      <Table size="small">
        <TableHead>
          <TableRow>{columns.map((name) => <TableCell key={name} aria-label={name ? undefined : "Actions"}>{name}</TableCell>)}</TableRow>
        </TableHead>
        <TableBody>
          {rows.map((row) => <TableRow key={row._id} hover>{cells(row, onSendAgain)}</TableRow>)}
        </TableBody>
      </Table>
      <TablePagination
        component="div"
        count={data?.total ?? 0}
        page={page}
        onPageChange={(_, next) => setPage(next)}
        rowsPerPage={PAGE_SIZE}
        rowsPerPageOptions={[PAGE_SIZE]}
      />
    </Box>
  );
}

export default function AdminNotifications() {
  const [view, setView] = useState("broadcasts");
  // Links this browser to the admin, for the test send
  useEffect(() => { syncPush(DEVELOPER_DEVICES); }, []);

  // A message from the history, copied into the form. count makes the form start afresh.
  const [again, setAgain] = useState({ count: 0 });
  const formRef = useRef(null);
  const sendAgain = ({ title, body, link, audience, city, image }) => {
    setAgain(({ count }) => ({
      count: count + 1,
      initial: { title, body, link, audience, city: city ?? "", showPhoto: Boolean(image), photo: image ?? "" },
    }));
    formRef.current?.scrollIntoView?.({ block: "center" });
  };

  return (
    <Box>
      <div ref={formRef}><BroadcastForm key={again.count} initial={again.initial} /></div>
      <Tabs value={view} onChange={(_, next) => setView(next)} sx={{ mt: 4, mb: 2 }} aria-label="Sent messages">
        {Object.entries(VIEWS).map(([value, { label }]) => <Tab key={value} value={value} label={label} />)}
      </Tabs>
      <Records key={view} view={view} onSendAgain={sendAgain} />
    </Box>
  );
}
