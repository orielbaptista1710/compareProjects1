import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Bell } from "lucide-react";
import { useOutsideClick } from "../../hooks/useOutsideClick";
import { useEscapeKey } from "../../hooks/useEscapeKey";
import { devicesUrlFor, syncPush } from "../push/push";
import PushToggle from "../push/PushToggle";
import NotificationItem from "./NotificationItem";
import useNotifications from "./useNotifications";
import "./NotificationBell.css";

// Render only for a logged-in account. endpoint: see useNotifications.js.
// On a phone the panel is as wide as the nearest positioned parent (the bar).
export default function NotificationBell({ endpoint, className = "" }) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);
  const buttonRef = useRef(null);
  const panelId = useId();
  const { unreadCount, list, markRead, markAllRead, hide, hideAll } = useNotifications(endpoint, open);

  const close = useCallback(() => setOpen(false), []);
  const closeToButton = useCallback(() => {
    setOpen(false);
    buttonRef.current?.focus();
  }, []);
  useOutsideClick(open, [wrapperRef], close);
  useEscapeKey(open, closeToButton);

  // The bell is on screen exactly while someone is logged in: link this browser
  useEffect(() => { syncPush(devicesUrlFor(endpoint)); }, [endpoint]);

  const badge = unreadCount > 99 ? "99+" : unreadCount;
  const notifications = list.data ?? [];

  return (
    <div className={`notif ${className}`} ref={wrapperRef}>
      <button
        ref={buttonRef}
        type="button"
        className="notif__button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={unreadCount > 0 ? `Notifications (${badge} unread)` : "Notifications"}
        onClick={() => setOpen((o) => !o)}
      >
        <Bell size={20} strokeWidth={1.75} aria-hidden="true" />
        {unreadCount > 0 && <span className="notif__badge" aria-hidden="true">{badge}</span>}
      </button>

      {open && (
        <section id={panelId} className="notif__panel" aria-label="Notifications">
          <div className="notif__head">
            <h2 className="notif__heading">Notifications</h2>
            {unreadCount > 0 && <span className="notif__count">{badge} new</span>}
          </div>

          <PushToggle devicesUrl={devicesUrlFor(endpoint)} />

          {list.isPending && <p className="notif__note" role="status">Loading…</p>}

          {list.isError && !list.data && (
            <p className="notif__note" role="alert">
              Couldn&rsquo;t load your notifications.{" "}
              <button type="button" className="notif__text-btn" onClick={() => list.refetch()}>
                Try again
              </button>
            </p>
          )}

          {list.data && notifications.length === 0 && (
            <div className="notif__empty">
              <span className="notif__icon"><Bell size={20} strokeWidth={1.75} aria-hidden="true" /></span>
              <p>Nothing yet. Updates about your account and listings show here.</p>
            </div>
          )}

          {notifications.length > 0 && (
            <ul className="notif__list">
              {notifications.map((n) => (
                <NotificationItem
                  key={n._id}
                  notification={n}
                  onOpen={() => {
                    if (!n.readAt) markRead.mutate(n._id);
                    close();
                  }}
                  onHide={() => hide.mutate(n._id)}
                />
              ))}
            </ul>
          )}

          {notifications.length > 0 && (
            <div className="notif__foot">
              {unreadCount > 0 && (
                <button
                  type="button"
                  className="notif__text-btn"
                  disabled={markAllRead.isPending}
                  onClick={() => markAllRead.mutate()}
                >
                  Mark all as read
                </button>
              )}
              <button
                type="button"
                className="notif__text-btn notif__clear-all"
                onClick={() => {
                  hideAll.mutate(notifications[0].createdAt);
                  buttonRef.current?.focus(); // this button is about to go
                }}
              >
                Clear all
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
