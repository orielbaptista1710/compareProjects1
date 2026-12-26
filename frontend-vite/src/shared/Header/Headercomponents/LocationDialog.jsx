// Location popup. "ask": explains why, and its button brings up the browser's own
// question. "blocked": the browser refuses without asking, which a site can't
// change, so it shows how to turn location on.
import { useEffect, useRef } from "react";
import { MapPin } from "lucide-react";
import "./LocationDialog.css";

const deviceSteps = () => {
  const ua = navigator.userAgent;
  if (/iPhone|iPad/.test(ua)) return "On your phone, open Settings > Privacy & Security > Location Services. Turn it on, and allow it for your browser.";
  if (/Android/.test(ua)) return "Swipe down from the top of your phone and turn on Location.";
  if (/Mac/.test(ua)) return "Open System Settings > Privacy & Security > Location Services. Turn it on, and allow it for your browser.";
  if (/Windows/.test(ua)) return "Open Windows Settings > Privacy & security > Location. Turn on Location services and “Let apps access your location”.";
  return "Turn on location in your device's settings.";
};

export default function LocationDialog({ mode, onAllow, onClose }) {
  const ref = useRef(null);

  useEffect(() => {
    if (!ref.current.open) ref.current.showModal();
  }, []);

  const blocked = mode === "blocked";
  return (
    <dialog ref={ref} className="loc-dialog" aria-labelledby="loc-dialog-title" onClose={onClose}>
      <span className="loc-dialog__icon"><MapPin size={24} aria-hidden="true" /></span>
      <h2 id="loc-dialog-title">{blocked ? "Turn on location" : "See properties near you"}</h2>
      {blocked ? (
        <>
          <p>Your browser or device is blocking location. Check both:</p>
          <ol>
            <li>Tap the icon beside the website address, open the site permissions and set Location to Allow.</li>
            <li>{deviceSteps()}</li>
          </ol>
        </>
      ) : (
        <p>Allow location to see your area and the nearest properties first. You can also choose a city yourself.</p>
      )}
      <div className="loc-dialog__actions">
        <button type="button" onClick={onClose}>{blocked ? "Choose a city" : "Not now"}</button>
        <button type="button" className="loc-dialog__primary" onClick={onAllow}>
          {blocked ? "Try again" : "Allow location"}
        </button>
      </div>
    </dialog>
  );
}
