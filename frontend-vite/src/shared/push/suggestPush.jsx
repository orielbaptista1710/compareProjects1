import toast from "react-hot-toast";
import { Bell } from "lucide-react";
import { enablePush, pushErrorText, pushStatus } from "./push";

const STORAGE_KEY = "pushSuggestedAt";
const VISIT_MS = 20_000;
const WORK_PAGES = /^\/(admin|dashboard)/; // these have their own switch
const ASK_AGAIN_MS = 30 * 24 * 60 * 60 * 1000;

// Offers browser notifications after a useful action (shortlist, compare) or some
// time on the site, at most once a month. The browser's own question only follows a click here: a "Block"
// there can't be undone by the site.
export default function suggestPush(devicesUrl) {
  if (pushStatus() !== "off") return;
  try {
    if (Date.now() - Number(localStorage.getItem(STORAGE_KEY)) < ASK_AGAIN_MS) return;
    localStorage.setItem(STORAGE_KEY, String(Date.now()));
  } catch {
    return; // can't remember that we asked, so don't
  }

  toast(
    (t) => (
      <span className="compare-empty-toast">
        <span>
          <strong>Stay updated</strong>
          Get updates and offers from CompareProjects on this device.
        </span>
        <button
          type="button"
          onClick={async () => {
            toast.dismiss(t.id);
            try {
              if ((await enablePush(devicesUrl)) === "on") toast.success("Notifications are on");
            } catch (err) {
              console.error("Push enable failed:", err.response?.status || err.code || err.message);
              toast.error(pushErrorText(err));
            }
          }}
        >
          Turn on
        </button>
      </span>
    ),
    { id: "push", duration: 12000, icon: <Bell size={20} strokeWidth={1.75} color="var(--color-primary)" style={{ flexShrink: 0 }} aria-hidden="true" /> }
  );
}

/** The same offer after 20 seconds on the site. Returns the function that cancels it. */
export function suggestPushLater(devicesUrl) {
  const timer = setTimeout(() => {
    // In a background tab nobody would see it, and it only comes once a month
    if (!document.hidden && !WORK_PAGES.test(window.location.pathname)) suggestPush(devicesUrl);
  }, VISIT_MS);
  return () => clearTimeout(timer);
}
