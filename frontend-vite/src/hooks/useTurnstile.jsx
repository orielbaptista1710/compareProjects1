// src/hooks/useTurnstile.jsx
// Cloudflare Turnstile bot check for the public lead forms. A form renders
// `widget`, sends `token` as `turnstileToken` (the backend verifies it) and
// keeps Submit disabled until `token` is set. A token works only once, so call
// `reset()` after every submit attempt to get a fresh one.
import { useCallback, useState } from "react";
import TurnstileWidget from "../shared/Turnstile/TurnstileWidget";

export default function useTurnstile() {
  const [token, setToken] = useState("");
  const [round, setRound] = useState(0);

  // A new key remounts the widget, which fetches a fresh token.
  const reset = useCallback(() => setRound((r) => r + 1), []);

  return { token, reset, widget: <TurnstileWidget key={round} onToken={setToken} /> };
}
