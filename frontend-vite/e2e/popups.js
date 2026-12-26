// First-time visitors get a location question (Home) and the cookie notice, which
// cover what the tests click. This starts the page as a visitor who answered both.
// Keys: ASKED_KEY in useDetectLocation.js, CONSENT_KEY / CONSENT_VERSION in visitorChoices.js.
export const skipFirstVisitPopups = (page) =>
  page.addInitScript(() => {
    localStorage.setItem("locationAsked", "1");
    localStorage.setItem("cp_cookie_consent", JSON.stringify({ version: 1, analytics: false }));
  });
