// File name avoids "cookie"/"consent": ad-blocker filter lists block such URLs,
// which blanks the whole app (see docs/CHANGE-REPORT.md Entry 1 and 17).
// Cookie consent: the visitor's choice, saved in localStorage.
// Today the site only uses essential cookies (sign-in). Any analytics or ads
// code added later must call hasConsent("analytics") before it loads.
// Bump CONSENT_VERSION when the cookie categories change: older saved
// choices are then ignored and the popup asks again.

export const CONSENT_KEY = "cp_cookie_consent";
export const CONSENT_VERSION = 1;

export function getConsent() {
  try {
    const saved = JSON.parse(localStorage.getItem(CONSENT_KEY));
    return saved?.version === CONSENT_VERSION ? saved : null;
  } catch {
    return null; // unreadable value or storage blocked: treat as no choice yet
  }
}

export function saveConsent({ analytics }) {
  const consent = { version: CONSENT_VERSION, analytics: Boolean(analytics), savedAt: new Date().toISOString() };
  try {
    localStorage.setItem(CONSENT_KEY, JSON.stringify(consent));
  } catch {
    // Storage blocked (private mode): the choice still applies for this page view.
  }
  return consent;
}

// Essential cookies need no consent; every other category does.
export function hasConsent(category) {
  if (category === "essential") return true;
  return Boolean(getConsent()?.[category]);
}
