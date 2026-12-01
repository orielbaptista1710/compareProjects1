// src/shared/Turnstile/TurnstileWidget.jsx
// Cloudflare Turnstile widget. Use it through hooks/useTurnstile.
import { useEffect, useRef, useState } from "react";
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
// If the check cannot run (script blocked, no site key, Cloudflare error) it
// says so and offers a retry, instead of leaving Submit disabled in silence.
export default function TurnstileWidget({ onToken }) {
  const boxRef = useRef(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let widgetId;
    let cancelled = false;
    const fail = () => {
      if (cancelled) return;
      onToken("");
      setFailed(true);
    };

    if (!TURNSTILE_SITE_KEY) {
      fail();
      return undefined;
    }

    loadScript()
      .then(() => {
        if (cancelled) return;
        widgetId = window.turnstile.render(boxRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          appearance: "interaction-only",
          callback: (token) => {
            setFailed(false);
            onToken(token);
          },
          "expired-callback": () => onToken(""),
          "error-callback": fail,
        });
      })
      .catch(fail);

    return () => {
      cancelled = true;
      if (widgetId !== undefined) window.turnstile.remove(widgetId);
      onToken("");
    };
  }, [onToken, attempt]);

  return (
    <>
      <div ref={boxRef} />
      {failed && (
        <p role="alert" style={{ fontSize: "0.85rem", margin: "0.5rem 0" }}>
          Verification could not load. Turn off any ad blocker, then{" "}
          <button
            type="button"
            onClick={() => {
              setFailed(false);
              setAttempt((n) => n + 1);
            }}
            style={{ background: "none", border: 0, padding: 0, color: "inherit", textDecoration: "underline", cursor: "pointer" }}
          >
            try again
          </button>
          .
        </p>
      )}
    </>
  );
}
