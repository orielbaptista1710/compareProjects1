import { useState } from "react";
import toast from "react-hot-toast";
import { BellRing } from "lucide-react";
import { enablePush, pushErrorText, pushStatus } from "./push";

// Offers browser notifications while they are off. Once on, there is nothing to
// show: turning them off is done in the browser's settings for the site.
export default function PushToggle({ devicesUrl }) {
  const [status, setStatus] = useState(pushStatus);
  const [busy, setBusy] = useState(false);

  if (status === "unsupported" || status === "on") return null;
  if (status === "blocked") {
    return <p className="notif__push">Alerts are blocked in your browser&rsquo;s settings for this site.</p>;
  }

  const turnOn = async () => {
    setBusy(true);
    try {
      const next = await enablePush(devicesUrl);
      setStatus(next);
      if (next === "on") toast.success("Alerts are on for this device");
    } catch (err) {
      console.error("Push enable failed:", err.response?.status || err.code || err.message);
      toast.error(pushErrorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="notif__push">
      <BellRing size={18} strokeWidth={1.75} aria-hidden="true" />
      <span>Get alerts and offers on this device</span>
      <button type="button" className="notif__push-btn" disabled={busy} onClick={turnOn}>
        {busy ? "Turning on…" : "Turn on"}
      </button>
    </div>
  );
}
