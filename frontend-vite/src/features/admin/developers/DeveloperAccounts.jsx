// features/admin/developers/DeveloperAccounts.jsx
// The admin "Developers" tab: add a developer, give out a new password, and
// deactivate or reactivate an account. Endpoints: /api/admin/developers. The
// same username and password work on the website and in the mobile app.
import { useState } from "react";
import {
  Box, Tabs, Tab, Table, TableHead, TableBody, TableRow, TableCell, TablePagination,
  Button, IconButton, Typography, Skeleton, Alert,
  Dialog, DialogTitle, DialogContent, DialogActions, TextField,
} from "@mui/material";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Copy, Plus } from "lucide-react";
import toast from "react-hot-toast";
import API from "../../../api/api";
import toastError from "../../../utils/toastError";
import { fmtDate } from "../../../utils/formatters";
import { formErrors, newDeveloperSchema } from "../../../utils/formSchemas";
import { useDebounce } from "../../../hooks/useDebounceHook";

const URL = "/api/admin/developers";
const PAGE_SIZE = 20;
const EMPTY_FORM = { displayName: "", companyName: "", username: "", phone: "", email: "" };
const FIELDS = [
  { name: "displayName", label: "Developer name", required: true, maxLength: 100 },
  { name: "companyName", label: "Company name", maxLength: 200 },
  { name: "username", label: "Username", required: true, maxLength: 50, hint: "They sign in with this. Letters, numbers, dots, dashes and underscores." },
  { name: "phone", label: "Mobile number", type: "tel", maxLength: 10 },
  { name: "email", label: "Email", type: "email", maxLength: 254 },
];

const copyText = async (text, label) => {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(`${label} copied`);
  } catch {
    toast.error(`Couldn't copy the ${label.toLowerCase()}`);
  }
};

const Credential = ({ label, value }) => (
  <Box sx={{ display: "flex", alignItems: "center", gap: 1, py: 1 }}>
    <Box sx={{ flex: 1, minWidth: 0 }}>
      <Typography variant="caption" color="text.secondary">{label}</Typography>
      <Typography sx={{ fontWeight: 600, overflowWrap: "anywhere" }}>{value}</Typography>
    </Box>
    <IconButton aria-label={`Copy ${label.toLowerCase()}`} onClick={() => copyText(value, label)}><Copy size={16} /></IconButton>
  </Box>
);

export default function DeveloperAccounts() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState("active");
  const [page, setPage] = useState(0);
  const [typed, setTyped] = useState("");
  const search = useDebounce(typed.trim());
  // { type: "add" } | { type: "password" | "deactivate", developer } | { type: "login", login }
  const [dialog, setDialog] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});

  const { data, isLoading, isError, isPlaceholderData, refetch } = useQuery({
    queryKey: ["adminDevelopers", status, search, page],
    queryFn: async () =>
      (await API.get(URL, { params: { status, search: search || undefined, page: page + 1, limit: PAGE_SIZE } })).data,
    placeholderData: (prev) => prev,
    staleTime: 30_000,
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["adminDevelopers"] });

  // gcTime 0: the answer holds a password, so it isn't kept after the dialog
  const add = useMutation({
    mutationFn: async (values) => (await API.post(URL, values)).data,
    gcTime: 0,
    onSuccess: (login) => {
      setDialog({ type: "login", login, isNew: true });
      setForm(EMPTY_FORM);
      refresh();
    },
    onError: (err) => {
      const fields = err.response?.data?.errors;
      if (fields) setErrors(fields);
      else toastError(err, "Couldn't create the account");
    },
  });

  const newPassword = useMutation({
    mutationFn: async (developer) => (await API.post(`${URL}/${developer._id}/password`, {})).data,
    gcTime: 0,
    onSuccess: (login) => setDialog({ type: "login", login }),
    onError: (err) => toastError(err, "Couldn't make a new password"),
  });

  const setActive = useMutation({
    mutationFn: ({ developer, active }) => API.put(`${URL}/${developer._id}/active`, { active }),
    onSuccess: (_, { active }) => {
      toast.success(active ? "Developer reactivated, their listings are live again" : "Developer deactivated, their live listings are hidden");
      setDialog((d) => (d?.type === "deactivate" ? null : d)); // "Reactivate" has none of its own
      refresh();
      queryClient.invalidateQueries({ queryKey: ["adminProperties"] });
    },
    onError: (err) => toastError(err, "Couldn't update the account"),
  });
  const busy = add.isPending || newPassword.isPending || setActive.isPending;

  const submit = (e) => {
    e.preventDefault();
    const problems = formErrors(newDeveloperSchema, form);
    setErrors(problems);
    if (!Object.keys(problems).length) add.mutate(form);
  };
  const openAdd = () => { setErrors({}); setDialog({ type: "add" }); };
  const close = () => { if (!busy) setDialog(null); };
  // The password is gone once this dialog closes, so a stray click outside mustn't do it.
  const closeLogin = (_, reason) => { if (reason !== "backdropClick") setDialog(null); };

  const developers = data?.data ?? [];
  // Acting on the last one of a later page empties it: step back.
  if (data && !isPlaceholderData && developers.length === 0 && page > 0) setPage(page - 1);

  const { type, developer, login } = dialog ?? {};
  const active = status === "active";

  return (
    <Box>
      <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 2, mb: 2 }}>
        <Tabs value={status} onChange={(_, next) => { setStatus(next); setPage(0); }} aria-label="Account status" sx={{ flex: 1, minWidth: 220 }}>
          <Tab value="active" label="Active" />
          <Tab value="inactive" label="Deactivated" />
        </Tabs>
        <TextField
          size="small" type="search" label="Search by name or username" value={typed}
          onChange={(e) => { setTyped(e.target.value); setPage(0); }}
          slotProps={{ htmlInput: { maxLength: 50 } }} sx={{ minWidth: 260 }}
        />
        <Button variant="contained" startIcon={<Plus size={16} />} onClick={openAdd}>Add developer</Button>
      </Box>

      {isError && !data ? (
        <Alert severity="error" action={<Button size="small" onClick={() => refetch()}>Retry</Button>}>Failed to load developers.</Alert>
      ) : isLoading && !data ? (
        [...Array(4)].map((_, i) => <Skeleton key={i} variant="rectangular" height={52} sx={{ mb: 0.5, borderRadius: 1 }} />)
      ) : developers.length === 0 ? (
        <Typography color="text.secondary" sx={{ py: 4, textAlign: "center" }}>
          {search ? "No developer's name or username starts with that." : active ? "No developers yet. Add the first one." : "No deactivated developers."}
        </Typography>
      ) : (
        <Box sx={{ overflowX: "auto", border: 1, borderColor: "divider", borderRadius: "var(--radius-lg)", bgcolor: "background.paper" }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Developer</TableCell>
                <TableCell>Username</TableCell>
                <TableCell>Contact</TableCell>
                <TableCell>Added</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {developers.map((d) => (
                <TableRow key={d._id} hover>
                  <TableCell>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{d.displayName}</Typography>
                    {d.companyName && <Typography variant="caption" color="text.secondary">{d.companyName}</Typography>}
                  </TableCell>
                  <TableCell>{d.username}</TableCell>
                  <TableCell>
                    <Typography variant="body2">{d.phone || (d.email ? "" : "—")}</Typography>
                    {d.email && <Typography variant="caption" color="text.secondary">{d.email}</Typography>}
                  </TableCell>
                  <TableCell>{fmtDate(d.createdAt)}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                    {d.isActive ? (
                      <>
                        <Button size="small" variant="outlined" sx={{ mr: 1 }} disabled={busy} aria-label={`New password for ${d.displayName}`} onClick={() => setDialog({ type: "password", developer: d })}>
                          New password
                        </Button>
                        <Button size="small" variant="outlined" color="error" disabled={busy} aria-label={`Deactivate ${d.displayName}`} onClick={() => setDialog({ type: "deactivate", developer: d })}>
                          Deactivate
                        </Button>
                      </>
                    ) : (
                      <Button size="small" variant="contained" disabled={busy} aria-label={`Reactivate ${d.displayName}`} onClick={() => setActive.mutate({ developer: d, active: true })}>
                        Reactivate
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <TablePagination
            component="div" count={data?.total ?? 0} page={page} onPageChange={(_, next) => setPage(next)}
            rowsPerPage={PAGE_SIZE} rowsPerPageOptions={[PAGE_SIZE]}
          />
        </Box>
      )}

      <Dialog open={type === "add"} onClose={close} maxWidth="sm" fullWidth>
        <form onSubmit={submit} noValidate>
          <DialogTitle>Add a developer</DialogTitle>
          <DialogContent>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Check the company first. We make the password and show it to you once.
            </Typography>
            {FIELDS.map(({ name, label, required, type: inputType, maxLength, hint }) => (
              <TextField
                key={name} name={name} label={label} type={inputType} required={required} fullWidth margin="dense" autoComplete="off"
                value={form[name]}
                onChange={(e) => { setForm((f) => ({ ...f, [name]: e.target.value })); setErrors((all) => ({ ...all, [name]: undefined })); }}
                error={Boolean(errors[name])} helperText={errors[name] || hint || (required ? undefined : "Optional")}
                slotProps={{ htmlInput: { maxLength } }}
              />
            ))}
          </DialogContent>
          <DialogActions>
            <Button onClick={close}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={add.isPending}>{add.isPending ? "Creating…" : "Create account"}</Button>
          </DialogActions>
        </form>
      </Dialog>

      <Dialog open={type === "login"} onClose={closeLogin} maxWidth="xs" fullWidth>
        <DialogTitle>{dialog?.isNew ? "Account created" : "New password"} for {login?.displayName}</DialogTitle>
        <DialogContent>
          <Alert severity="warning" sx={{ mb: 1 }}>The password is shown only now. Copy it before you close this.</Alert>
          <Credential label="Username" value={login?.username ?? ""} />
          <Credential label="Password" value={login?.password ?? ""} />
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            Tell them by phone or in person. It works on the website and in the mobile app.
          </Typography>
        </DialogContent>
        <DialogActions><Button variant="contained" onClick={closeLogin}>I&apos;ve copied it</Button></DialogActions>
      </Dialog>

      <Dialog open={type === "password"} onClose={close} maxWidth="xs" fullWidth>
        <DialogTitle>New password for {developer?.displayName}?</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            Their current password stops working. Make sure it is really them asking, for example by calling the number we have.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={close}>Cancel</Button>
          <Button variant="contained" disabled={busy} onClick={() => newPassword.mutate(developer)}>{newPassword.isPending ? "Making it…" : "Make new password"}</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={type === "deactivate"} onClose={close} maxWidth="xs" fullWidth>
        <DialogTitle>Deactivate {developer?.displayName}?</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            They can&apos;t sign in, and their live listings are hidden from buyers. Reactivating them brings those listings back.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={close}>Cancel</Button>
          <Button variant="contained" color="error" disabled={busy} onClick={() => setActive.mutate({ developer, active: false })}>
            {setActive.isPending ? "Deactivating…" : "Deactivate"}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
