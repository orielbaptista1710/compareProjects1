// middleware/verifyTurnstile.js
// Bot check for the public lead forms. The browser widget gives each form a
// one-time token (sent as `turnstileToken`); Cloudflare confirms it here with
// our secret key. Fails closed: no token, a rejected token, a missing secret or
// an unreachable Cloudflare all refuse the lead.
import logger from "../utils/logger.js";

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const VERIFY_TIMEOUT_MS = 5000;
const MAX_TOKEN_LENGTH = 2048; // Cloudflare's documented limit

const verifyTurnstile = async (req, res, next) => {
  const token = req.body?.turnstileToken;
  if (typeof token !== "string" || !token || token.length > MAX_TOKEN_LENGTH) {
    return res
      .status(403)
      .json({ success: false, message: "Verification failed. Please refresh and try again." });
  }

  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    logger.error("TURNSTILE_SECRET_KEY is not set; refusing lead");
    return res.status(503).json({ success: false, message: "Verification is unavailable. Please try again later." });
  }

  try {
    const cf = await fetch(VERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret, response: token }),
      signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
    });
    const result = await cf.json();

    if (result.success === true) return next();

    // Codes only: they say why (expired, already used) and hold no PII.
    logger.warn("Turnstile token rejected", { codes: result["error-codes"] });
    return res
      .status(403)
      .json({ success: false, message: "Verification failed. Please refresh and try again." });
  } catch (err) {
    logger.error("Turnstile verification unreachable", { message: err.message });
    return res.status(503).json({ success: false, message: "Verification is unavailable. Please try again later." });
  }
};

export default verifyTurnstile;
