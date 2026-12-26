// frontend-vite/src/pages/Auth/CustomerAuth/AuthMarketingPanel.jsx
// Left half of the customer/agent login and signup card: a navy panel with what
// posting on CompareProjects gives you, above the Home hero's skyline.
import { Check } from "lucide-react";
import HeroSkyline from "../../Home/HomePageComponents/HeroSkyline";

const COPY = {
  owner: {
    eyebrow: "For owners",
    title: "List your home and hear from buyers directly",
    points: [
      "Listing is free",
      "Buyers contact you on WhatsApp, with no broker in between",
      "See views and enquiries for each listing",
      "Every listing is reviewed before it goes live",
    ],
  },
  agent: {
    eyebrow: "For agents",
    title: "List your clients' homes and reach serious buyers",
    points: [
      "Our team verifies your RERA registration",
      "Buyers contact you on WhatsApp",
      "See views and enquiries for each listing",
      "Every listing is reviewed before it goes live",
    ],
  },
};

const AuthMarketingPanel = ({ isAgent = false }) => {
  const copy = isAgent ? COPY.agent : COPY.owner;

  return (
    <aside className="cauth-panel skyline-on-navy" aria-labelledby="cauth-panel-title">
      <p className="cauth-panel-eyebrow">{copy.eyebrow}</p>
      <h2 id="cauth-panel-title" className="cauth-panel-title">{copy.title}</h2>
      <ul className="cauth-panel-list">
        {copy.points.map((point) => (
          <li key={point}>
            <span className="cauth-panel-check" aria-hidden="true">
              <Check size={14} strokeWidth={3} />
            </span>
            {point}
          </li>
        ))}
      </ul>
      <HeroSkyline />
    </aside>
  );
};

export default AuthMarketingPanel;
