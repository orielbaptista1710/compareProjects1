// The site's toasts (App.jsx renders this once). Each one closes by itself, with its
// close button, or by dragging it up with a mouse or finger.
import { useRef, useState } from "react";
import toast, { Toaster, ToastBar } from "react-hot-toast";
import { X } from "lucide-react";
import "./Toasts.css";

const DRAG_START = 6; // px before a press counts as a drag, so clicks on buttons still work
const DRAG_CLOSE = 36; // px up that closes the toast on release

function DraggableToast({ t }) {
  const startY = useRef(null);
  const [offset, setOffset] = useState(0); // 0 or negative: upwards only
  const [dragging, setDragging] = useState(false);

  const onPointerDown = (e) => {
    if (e.button === 0) startY.current = e.clientY;
  };

  const onPointerMove = (e) => {
    if (startY.current === null) return;
    const moved = e.clientY - startY.current;
    if (!dragging) {
      if (Math.abs(moved) < DRAG_START) return;
      e.currentTarget.setPointerCapture?.(e.pointerId); // keep following outside the toast
      setDragging(true);
    }
    setOffset(Math.min(0, moved));
  };

  const endDrag = (e) => {
    if (startY.current === null) return;
    const moved = e.clientY - startY.current;
    startY.current = null;
    setDragging(false);
    if (e.type === "pointerup" && moved <= -DRAG_CLOSE) toast.dismiss(t.id);
    else setOffset(0);
  };

  return (
    <div
      className={`site-toast ${dragging ? "is-dragging" : ""}`}
      style={{ transform: `translateY(${offset}px)`, opacity: Math.max(0.4, 1 + offset / 120) }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      {/* Errors interrupt a screen reader: a toast is the only place they are shown. */}
      <ToastBar
        toast={t.type === "error" ? { ...t, ariaProps: { role: "alert", "aria-live": "assertive" } } : t}
      >
        {({ icon, message }) => (
          <>
            {icon}
            {message}
            <button
              type="button"
              className="site-toast__close"
              aria-label="Close message"
              onClick={() => toast.dismiss(t.id)}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </>
        )}
      </ToastBar>
    </div>
  );
}

export default function Toasts() {
  return (
    <Toaster
      position="top-right"
      // Below the fixed header, so a toast never covers the navbar
      containerStyle={{ top: 'calc(var(--site-header-height) + var(--space-3))' }}
      toastOptions={{
        duration: 4000,
        style: {
          fontFamily: 'var(--font-body)',
          fontSize: 'var(--text-sm)',
          fontWeight: 'var(--weight-medium)',
          color: 'var(--color-ink)',
          background: 'var(--color-surface)',
          border: '1px solid var(--color-line)',
          borderRadius: 'var(--radius-md)',
          boxShadow: 'var(--shadow-lg)',
        },
        success: {
          iconTheme: {
            primary: '#2457ff',  // brand blue (MUI needs a real hex; keep in sync with --color-primary)
            secondary: '#fff',
          },
        },
        error: {
          duration: 5000,  // errors stay longer
        },
      }}
    >
      {(t) => <DraggableToast t={t} />}
    </Toaster>
  );
}
