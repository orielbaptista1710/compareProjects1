// "Create account / Log in" switch on the customer and agent auth pages.
// Each tab opens its own page, so the pill is a new element after every click.
// To still look like one sliding pill, it starts from the tab that was on screen.
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

const TABS = [
  { key: "signup", label: "Create account" },
  { key: "login", label: "Log in" },
];

// Tab on screen now; null while no auth page is mounted, so a first visit doesn't animate.
let shownTab = null;

const AuthTabs = ({ active, isAgent = false }) => {
  const navigate = useNavigate();
  // Read while the previous page is still mounted (its cleanup runs after this render).
  const [cameFrom] = useState(() => shownTab);

  useEffect(() => {
    shownTab = active;
    return () => { shownTab = null; };
  }, [active]);

  const switched = cameFrom !== null && cameFrom !== active;

  return (
    <nav
      className={`cauth-tabs ${active === "login" ? "is-second" : ""} ${switched ? "is-switched" : ""}`}
      aria-label="Account"
    >
      {TABS.map(({ key, label }) => (
        <button
          key={key}
          type="button"
          className={`cauth-tab ${key === active ? "is-active" : ""}`}
          aria-current={key === active ? "page" : undefined}
          onClick={key === active ? undefined : () => navigate(`/${isAgent ? "agent" : "customer"}-${key}`)}
        >
          {label}
        </button>
      ))}
    </nav>
  );
};

export default AuthTabs;
