// When a notification goes out. value: a Date, or null for now. Days and times the
// server would refuse (past, or 60 days ahead and more) can't be chosen.
import { useRef, useState } from "react";
import { Button, IconButton, InputAdornment, MenuItem, Popover, TextField } from "@mui/material";
import { CalendarClock, ChevronLeft, ChevronRight } from "lucide-react";
import { formatDateTime } from "./formatDateTime";
import "./SchedulePicker.css";

const STEP_MINUTES = 30;
const LAST_DAY = 59; // days from today
const TEN_AM = 10 * 60;
const SATURDAY = 6;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const TIMES = Array.from({ length: (24 * 60) / STEP_MINUTES }, (_, i) => i * STEP_MINUTES);

const atTime = (day, minutes) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutes);
const addDays = (day, count) => new Date(day.getFullYear(), day.getMonth(), day.getDate() + count);
const minutesOf = (date) => date.getHours() * 60 + date.getMinutes();
const monthOf = (date) => new Date(date.getFullYear(), date.getMonth(), 1);
const nextFree = () => atTime(new Date(), (Math.floor(minutesOf(new Date()) / STEP_MINUTES) + 1) * STEP_MINUTES);
const show = (date, options) => date.toLocaleString("en-IN", options);
const timeText = (minutes) => show(atTime(new Date(), minutes), { hour: "numeric", minute: "2-digit" });

const quickChoices = () => {
  const today = new Date();
  const tomorrow = addDays(today, 1);
  const saturday = addDays(today, (SATURDAY - today.getDay() + 7) % 7 || 7);
  return [
    { label: "Tomorrow, 10 am", date: atTime(tomorrow, TEN_AM) },
    ...(saturday.getTime() === tomorrow.getTime() ? [] : [{ label: "Saturday, 10 am", date: atTime(saturday, TEN_AM) }]),
  ];
};

const STEPS = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

export default function SchedulePicker({ value, error, helperText, onChange }) {
  const fieldRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => monthOf(value ?? nextFree()));

  const first = addDays(nextFree(), 0);
  const last = addDays(new Date(), LAST_DAY);
  const days = Array.from({ length: new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate() }, (_, i) => addDays(month, i));
  const allowed = (day) => day >= first && day <= last;
  const isChosen = (day) => value?.toDateString() === day.toDateString();
  // One day is reached with Tab, the others with the arrow keys
  const tabDay = days.find(isChosen) ?? days.find(allowed);

  const openPicker = () => {
    setMonth(monthOf(value ?? nextFree()));
    setOpen(true);
  };

  const choose = (date) => {
    onChange(date);
    setMonth(monthOf(date));
  };

  const pickDay = (day) => {
    const date = atTime(day, value ? minutesOf(value) : TEN_AM);
    onChange(date > new Date() ? date : nextFree());
  };

  const moveFocus = (event) => {
    const step = STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    const buttons = [...event.currentTarget.querySelectorAll("button")];
    const target = buttons[buttons.indexOf(event.target) + step];
    if (target && !target.disabled) target.focus();
  };

  return (
    <>
      <TextField
        ref={fieldRef}
        label="When"
        value={value ? formatDateTime(value) : "Now"}
        error={error}
        helperText={helperText}
        onClick={openPicker}
        onKeyDown={(e) => {
          if (!["Enter", " ", "ArrowDown"].includes(e.key)) return;
          e.preventDefault();
          openPicker();
        }}
        fullWidth
        slotProps={{
          htmlInput: { readOnly: true, role: "button", "aria-haspopup": "dialog", "aria-expanded": open, className: "sched__field" },
          input: {
            endAdornment: (
              <InputAdornment position="end"><CalendarClock size={20} strokeWidth={1.75} aria-hidden="true" /></InputAdornment>
            ),
          },
        }}
      />

      <Popover
        open={open}
        onClose={() => setOpen(false)}
        anchorEl={() => fieldRef.current}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        slotProps={{ paper: { className: "sched", role: "dialog", "aria-label": "Choose when to send" } }}
      >
        <div className="sched__quick">
          {quickChoices().map(({ label, date }) => (
            <button key={label} type="button" aria-pressed={value?.getTime() === date.getTime()} onClick={() => choose(date)}>
              {label}
            </button>
          ))}
        </div>

        <div className="sched__month">
          <IconButton aria-label="Previous month" disabled={month <= first} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>
            <ChevronLeft size={20} />
          </IconButton>
          <strong aria-live="polite">{show(month, { month: "long", year: "numeric" })}</strong>
          <IconButton aria-label="Next month" disabled={addDays(days.at(-1), 1) > last} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>
            <ChevronRight size={20} />
          </IconButton>
        </div>

        <div className="sched__week" aria-hidden="true">{WEEKDAYS.map((day) => <span key={day}>{day}</span>)}</div>
        <div className="sched__days" role="group" aria-label="Day" onKeyDown={moveFocus}>
          {days.map((day, i) => (
            <button
              key={day.getTime()}
              type="button"
              style={i === 0 ? { gridColumnStart: day.getDay() + 1 } : undefined}
              disabled={!allowed(day)}
              tabIndex={day === tabDay ? 0 : -1}
              aria-pressed={isChosen(day)}
              aria-current={day.toDateString() === new Date().toDateString() ? "date" : undefined}
              aria-label={show(day, { weekday: "long", day: "numeric", month: "long" })}
              onClick={() => pickDay(day)}
            >
              {day.getDate()}
            </button>
          ))}
        </div>

        <TextField
          select fullWidth size="small" label="Time"
          value={value ? minutesOf(value) : ""}
          disabled={!value}
          onChange={(e) => onChange(atTime(value, Number(e.target.value)))}
          slotProps={{ select: { MenuProps: { slotProps: { paper: { sx: { maxHeight: 280 } } } } } }}
        >
          {TIMES.map((minutes) => (
            <MenuItem key={minutes} value={minutes} disabled={Boolean(value) && atTime(value, minutes) <= new Date()}>
              {timeText(minutes)}
            </MenuItem>
          ))}
        </TextField>

        <div className="sched__actions">
          <Button onClick={() => { onChange(null); setOpen(false); }}>Clear time</Button>
          <Button variant="contained" disabled={!value} onClick={() => setOpen(false)}>Done</Button>
        </div>
      </Popover>
    </>
  );
}
