// Compose a message to everyone: write, preview, test on this browser, confirm.
// initial: an earlier message to send again.
// Endpoints: /api/admin/broadcasts (backend/controllers/broadcastController.js)
import { useState } from "react";
import {
  Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Paper, Switch,
  TextField, Typography,
} from "@mui/material";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import API from "../../../api/api";
import { getOptimizedImageUrl } from "../../../utils/propertyHelpers";
import { BODY_MAX, broadcastMessageSchema, TITLE_MAX } from "../../../utils/formSchemas";
import toastError from "../../../utils/toastError";
import PushToggle from "../../../shared/push/PushToggle";
import { DEVELOPER_DEVICES } from "../../../shared/push/push";
import PagePicker from "./PagePicker";
import SchedulePicker from "./SchedulePicker";
import { AUDIENCE_LABELS, AUDIENCES } from "./audiences";
import { formatDateTime } from "./formatDateTime";
import "./BroadcastForm.css";

const EMPTY = { title: "", body: "", link: "/", audience: "all", city: "", showPhoto: false, photo: "", sendAt: null };
const PROJECT_PAGE = /^\/property\/[a-f\d]{24}$/i;
// One per composed message: the server sends a repeated request only once
const newRequestId = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const devicesText = (count) => `${count} ${count === 1 ? "device" : "devices"}`;

export default function BroadcastForm({ initial }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ ...EMPTY, ...initial });
  const [formKey, setFormKey] = useState(0); // a new one clears the page picker's text
  const [requestId, setRequestId] = useState(newRequestId);
  const [confirming, setConfirming] = useState(false);

  const later = form.sendAt;
  const at = later?.toISOString();
  const { data } = useQuery({
    queryKey: ["adminBroadcastAudience", form.city, at],
    queryFn: async () =>
      (await API.get("/api/admin/broadcasts/audience", { params: { city: form.city || undefined, at } })).data,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
  const { devices, cities = [], sameDay = [] } = data ?? {};

  const isProject = PROJECT_PAGE.test(form.link);
  const message = { title: form.title.trim(), body: form.body.trim(), link: form.link, showPhoto: isProject && form.showPhoto };
  const linkOk = broadcastMessageSchema.shape.link.safeParse(message.link).success;
  const tooEarly = Boolean(later && later <= new Date());
  const ready = broadcastMessageSchema.safeParse(message).success && !tooEarly;
  const inBell = ["all", "web"].includes(form.audience) && !form.city;
  const count = devices?.[form.audience];

  const test = useMutation({
    mutationFn: () => API.post("/api/admin/broadcasts/test", message),
    onSuccess: () => toast.success("Test sent to this browser"),
    onError: (err) => toastError(err, "Couldn't send the test"),
  });

  const send = useMutation({
    mutationFn: () => API.post("/api/admin/broadcasts", {
      ...message, audience: form.audience, city: form.city || undefined, sendAt: at, requestId,
    }),
    onSuccess: () => {
      toast.success(later ? "Scheduled" : "Sending started");
      setConfirming(false);
      setForm(EMPTY);
      setFormKey((k) => k + 1);
      setRequestId(newRequestId());
      queryClient.invalidateQueries({ queryKey: ["adminBroadcasts"] });
      queryClient.invalidateQueries({ queryKey: ["adminBroadcastAudience"] });
    },
    onError: (err) => toastError(err, "Couldn't send the message"),
  });

  const field = (name) => ({
    value: form[name],
    onChange: (e) => setForm((f) => ({ ...f, [name]: e.target.value })),
    fullWidth: true,
  });

  return (
    <Paper variant="outlined" component="section" className="bcast" aria-labelledby="bcast-title">
      <div className="bcast__compose">
        <Typography variant="h5" component="h2" id="bcast-title">Send a notification</Typography>
        <p className="bcast__lead">Reaches everyone who allowed offers, signed in or not.</p>

        <fieldset className="bcast__audience">
          <legend>Send to</legend>
          {AUDIENCES.map(({ value, label, note, Icon }) => {
            const empty = !["all", "web"].includes(value) && !form.city && !devices?.[value];
            return (
              <label key={value} className="bcast__option">
                <input
                  type="radio" name="audience" value={value} disabled={empty}
                  checked={form.audience === value} onChange={field("audience").onChange}
                />
                <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                <strong>{label}</strong>
                <span>{note}</span>
                {devices && <span className="bcast__count">{devicesText(devices[value])}</span>}
              </label>
            );
          })}
        </fieldset>

        <div className="bcast__when">
          <TextField
            label="City" select {...field("city")}
            slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
            helperText={form.city ? "Alerts only. It doesn't show in the bell." : "The city people chose on the site or in the app"}
          >
            <MenuItem value="">Every city</MenuItem>
            {/* An earlier message's city may have no devices any more */}
            {form.city && !cities.some(({ city }) => city === form.city) && <MenuItem value={form.city}>{form.city}</MenuItem>}
            {cities.map(({ city, count: inCity }) => (
              <MenuItem key={city} value={city}>{city} ({devicesText(inCity)})</MenuItem>
            ))}
          </TextField>
          <SchedulePicker
            value={later}
            onChange={(sendAt) => setForm((f) => ({ ...f, sendAt }))}
            error={tooEarly}
            helperText={tooEarly ? "Choose a time in the future" : later ? "You can cancel it until then" : "Or choose a day and time"}
          />
        </div>

        <div className="bcast__fields">
          <TextField
            label="Title" required {...field("title")}
            helperText={`${form.title.length}/${TITLE_MAX}`}
            slotProps={{ htmlInput: { maxLength: TITLE_MAX } }}
          />
          <TextField
            label="Message" required multiline minRows={3} {...field("body")}
            helperText={`${form.body.length}/${BODY_MAX}`}
            slotProps={{ htmlInput: { maxLength: BODY_MAX } }}
          />
          <PagePicker
            key={formKey}
            value={form.link}
            error={!linkOk}
            onChange={(link, photo = "") => setForm((f) => ({ ...f, link, photo }))}
          />
          {isProject && (
            <FormControlLabel
              label="Show the project's photo"
              control={
                <Switch
                  checked={form.showPhoto}
                  onChange={(e) => setForm((f) => ({ ...f, showPhoto: e.target.checked }))}
                />
              }
            />
          )}
        </div>

        <div className="bcast__actions">
          <Button variant="contained" size="large" disabled={!ready} onClick={() => setConfirming(true)}>Review and send</Button>
          <Button variant="outlined" size="large" disabled={!ready || test.isPending} onClick={() => test.mutate()}>
            {test.isPending ? "Sending test…" : "Send a test to me"}
          </Button>
        </div>
      </div>

      <div className="bcast__stage">
        <section className="bcast__phone" aria-label="Preview">
          <span className="bcast__clock" aria-hidden="true">
            {new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: false })}
          </span>
          <div className="bcast__alert">
            <img src="/compare-logo.png" alt="" width="36" height="36" />
            <div>
              <span className="bcast__from">CompareProjects <span>now</span></span>
              <strong>{message.title || "Your title"}</strong>
              <p>{message.body || "Your message shows here as you type."}</p>
              {message.showPhoto && form.photo && (
                <img className="bcast__photo" src={getOptimizedImageUrl(form.photo, { width: 800, height: 400 })} alt="" />
              )}
            </div>
          </div>
        </section>
        <PushToggle devicesUrl={DEVELOPER_DEVICES} />
      </div>

      <Dialog open={confirming} onClose={() => !send.isPending && setConfirming(false)} maxWidth="xs" fullWidth>
        <DialogTitle>{later ? "Schedule this notification?" : "Send this notification?"}</DialogTitle>
        <DialogContent>
          <Typography sx={{ fontWeight: 600, overflowWrap: "anywhere" }}>{message.title}</Typography>
          <Typography variant="body2" sx={{ mb: 2, overflowWrap: "anywhere" }}>{message.body}</Typography>
          <Typography variant="body2" color="text.secondary">
            To: {AUDIENCE_LABELS[form.audience]}{form.city && ` in ${form.city}`}{count === undefined ? "" : `, ${devicesText(count)}`}.
            {inBell && " It also shows in the bell of every signed-in user."}{" "}
            {later ? `It goes out on ${formatDateTime(later)}. You can cancel it until then.` : "It can't be stopped or undone."}
          </Typography>
          {sameDay.length > 0 && (
            <Alert severity="warning" sx={{ mt: 2 }}>
              {sameDay.length === 1 ? "Another message goes" : `${sameDay.length} other messages go`} out on the same day:{" "}
              {sameDay.map((b) => `"${b.title}" (${formatDateTime(b.sendAt)})`).join(", ")}. Too many alerts make people
              block them.
            </Alert>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirming(false)} disabled={send.isPending}>Cancel</Button>
          <Button variant="contained" onClick={() => send.mutate()} disabled={send.isPending}>
            {send.isPending ? "Saving…" : later ? "Schedule" : "Send now"}
          </Button>
        </DialogActions>
      </Dialog>
    </Paper>
  );
}
