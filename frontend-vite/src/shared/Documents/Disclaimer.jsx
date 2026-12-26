import { useId, useState } from "react";
import { getConsent, saveConsent } from "../../utils/visitorChoices";
import "./Disclaimer.css";

// Site disclaimer + cookie choice, as one popup (bottom right). It shows until
// the visitor makes a cookie choice; the choice is saved in localStorage
// (utils/visitorChoices.js), so it does not come back on every visit.
const Disclaimer = () => {
  const [visible, setVisible] = useState(() => typeof window !== "undefined" && !getConsent());
  // Plays the exit animation first; onAnimationEnd then removes the card.
  const [leaving, setLeaving] = useState(false);
  const [managing, setManaging] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const analyticsId = useId();

  const choose = (allowAnalytics) => {
    saveConsent({ analytics: allowAnalytics });
    // No animation runs under reduced motion, so animationend would never fire.
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) setVisible(false);
    else setLeaving(true);
  };

  if (!visible) return null;

  return (
    <div
      className={`disclaimer-banner${leaving ? " is-leaving" : ""}`}
      role="dialog"
      aria-labelledby="disclaimer-title"
      onAnimationEnd={(e) => {
        if (leaving && e.target === e.currentTarget) setVisible(false);
      }}
    >
      <p id="disclaimer-title" className="disclaimer-title">Check before you decide</p>
      <p className="disclaimer-text">
        The data available on this website has been made available for informational purposes only and no representation or warranty is expressly or impliedly given as to its accuracy. Any investment decisions you take should not be based solely on the information available on compareprojects.in. Nothing contained herein shall be deemed to constitute legal advice, solicitation, or invitation to acquire by the developer/builder or any other entity. You are advised to visit the relevant{" "}
        <a href="https://rera.maharashtra.gov.in" target="_blank" rel="noopener noreferrer">
          RERA website
        </a>{" "}
        and contact builders/advertisers directly before making any decision. Trademarks belong to their respective owners.
      </p>
      <p className="disclaimer-text disclaimer-cookies">
        We use essential cookies to keep you signed in and the site secure. Optional analytics
        cookies stay off unless you allow them.
      </p>

      {managing ? (
        <>
          <ul className="disclaimer-prefs">
            <li className="disclaimer-pref">
              <div>
                <p className="disclaimer-pref__name">Essential</p>
                <p className="disclaimer-pref__desc">Sign-in and security. The site needs these.</p>
              </div>
              <span className="disclaimer-pref__fixed">Always on</span>
            </li>
            <li className="disclaimer-pref">
              <label htmlFor={analyticsId}>
                <span className="disclaimer-pref__name">Analytics</span>
                <span className="disclaimer-pref__desc">Help us see which pages are useful.</span>
              </label>
              <input
                id={analyticsId}
                type="checkbox"
                role="switch"
                className="disclaimer-switch"
                checked={analytics}
                onChange={(e) => setAnalytics(e.target.checked)}
              />
            </li>
          </ul>
          <button type="button" className="disclaimer-btn" onClick={() => choose(analytics)}>
            Save choices
          </button>
        </>
      ) : (
        <div className="disclaimer-actions">
          <button type="button" className="disclaimer-btn" onClick={() => choose(true)}>
            Allow all cookies
          </button>
          <button type="button" className="disclaimer-btn" onClick={() => choose(false)}>
            Reject optional
          </button>
          <button
            type="button"
            className="disclaimer-btn disclaimer-btn--outline"
            onClick={() => setManaging(true)}
          >
            Manage cookies
          </button>
        </div>
      )}
    </div>
  );
};

export default Disclaimer;
