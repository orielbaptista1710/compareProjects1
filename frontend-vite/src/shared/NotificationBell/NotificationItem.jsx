import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, CircleCheck, CircleX, Megaphone, MessageSquare, X } from "lucide-react";
import { formatWhen } from "../../features/customer-dashboard/CustomerProfileDashComponents/tabs/enquiryFormat";

// Same types as backend/services/notificationService.js
const LOOKS = {
  listing_approved: [CircleCheck, "is-good"],
  agent_approved: [CircleCheck, "is-good"],
  listing_rejected: [CircleX, "is-bad"],
  agent_rejected: [CircleX, "is-bad"],
  agent_suspended: [CircleX, "is-bad"],
  new_enquiry: [MessageSquare, ""],
  broadcast: [Megaphone, ""],
};

const START_PX = 10; // a finger is never perfectly still on a tap
const REMOVE_PX = 90;

// One message. Clear, a sideways swipe (finger or mouse) or the Delete key remove it.
export default function NotificationItem({ notification: n, onOpen, onHide }) {
  const [Icon, tone] = LOOKS[n.type] ?? [Bell, ""];
  const [offset, setOffset] = useState(0);
  const start = useRef(null); // where the pointer went down
  const swiped = useRef(false);

  const handleMove = (e) => {
    if (!start.current) return;
    const dx = e.clientX - start.current.x;
    const dy = e.clientY - start.current.y;
    if (!swiped.current) {
      if (Math.abs(dx) < START_PX || Math.abs(dx) < Math.abs(dy)) return;
      swiped.current = true;
      // Keep following the pointer when it leaves the message
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
    setOffset(dx);
  };

  const handleEnd = (e) => {
    if (!start.current) return;
    const dx = e.clientX - start.current.x;
    start.current = null;
    setOffset(0);
    if (swiped.current && e.type === "pointerup" && Math.abs(dx) >= REMOVE_PX) onHide();
  };

  // Keyboard focus moves to the next message instead of getting lost
  const hideFromKeyboard = (e) => {
    const row = e.currentTarget.closest("li");
    (row.nextElementSibling ?? row.previousElementSibling)?.querySelector("a").focus();
    onHide();
  };

  return (
    <li>
      <Link
        to={n.link}
        className={`notif__item${n.readAt ? "" : " is-unread"}${offset ? " is-swiping" : ""}`}
        style={offset ? { transform: `translateX(${offset}px)`, opacity: Math.max(0.3, 1 - Math.abs(offset) / 300) } : undefined}
        draggable={false}
        aria-keyshortcuts="Delete"
        onPointerDown={(e) => {
          swiped.current = false;
          start.current = e.button === 0 ? { x: e.clientX, y: e.clientY } : null;
        }}
        onPointerMove={handleMove}
        onPointerUp={handleEnd}
        onPointerCancel={handleEnd}
        onKeyDown={(e) => e.key === "Delete" && hideFromKeyboard(e)}
        onClick={(e) => {
          // The click a browser sends at the end of a swipe
          if (swiped.current) {
            swiped.current = false;
            e.preventDefault();
            return;
          }
          onOpen();
        }}
      >
        <span className={`notif__icon ${tone}`}><Icon size={20} strokeWidth={1.75} aria-hidden="true" /></span>
        <span className="notif__text">
          <span className="notif__title">
            {n.title}
            {!n.readAt && <span className="notif__sr"> (unread)</span>}
          </span>
          <span className="notif__body">{n.body}</span>
          <time className="notif__time" dateTime={n.createdAt}>{formatWhen(n.createdAt)}</time>
        </span>
      </Link>
      {!offset && (
        <button
          type="button"
          className="notif__clear"
          aria-label={`Clear "${n.title}"`}
          onClick={hideFromKeyboard}
        >
          <X size={16} strokeWidth={2} aria-hidden="true" />
        </button>
      )}
    </li>
  );
}
