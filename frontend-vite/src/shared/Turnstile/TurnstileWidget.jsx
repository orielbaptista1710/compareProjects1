// src/shared/Turnstile/TurnstileWidget.jsx
// Cloudflare Turnstile widget. Use it through hooks/useTurnstile.
import { useEffect, useRef } from "react";
import { TURNSTILE_SITE_KEY } from "../../config/features";

const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

let scriptLoad = null;
const loadScript = () => {
  scriptLoad ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_SRC;
    script.async = true;
    script.onload = resolve;
    script.onerror = () => {
      scriptLoad = null; // allow a retry on the next form that mounts
      script.remove();
      reject(new Error("Turnstile script failed to load"));
    };
    document.head.appendChild(script);
  });
  return scriptLoad;
};

// Invisible unless Cloudflare needs a challenge. Clears the token when it is
// removed, so a closed and reopened form never reuses an old, spent token.
export default function TurnstileWidget({ onToken }) {
  const boxRef = useRef(null);

  useEffect(() => {
    let widgetId;
    let cancelled = false;

    loadScript()
      .then(() => {
        if (cancelled) return;
        widgetId = window.turnstile.render(boxRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          appearance: "interaction-only",
          callback: onToken,
          "expired-callback": () => onToken(""),
          "error-callback": () => onToken(""),
        });
      })
      .catch(() => onToken(""));

    return () => {
      cancelled = true;
      if (widgetId !== undefined) window.turnstile.remove(widgetId);
      onToken("");
    };
  }, [onToken]);

  return <div ref={boxRef} />;
}
