import { useEffect, useState } from "react";
import "./HomeHero.css";
import MainSearchBar from "../../../features/search/MainSearchBar/MainSearchBar";
import { useCity } from "../../../contexts/CityContext";
import HeroSkyline from "./HeroSkyline";
// import MascotGuide from "../../../components/DevDashboardPageComponents/Mascot/MascotGuide";

// Headline: a fixed first line, and a brand-blue second line that rotates
// through PHRASES: every PHRASE_MS the current phrase slides up and out while
// the next slides up in. All phrases share one grid cell, so the line keeps
// the size of the longest and nothing around it moves. Screen readers get one
// stable headline from aria-label; reduced motion shows the first phrase only.
const LINE_ONE = "Every home, side by side.";
const PHRASES = ["Pick the right one.", "Compare prices.", "Check RERA status.", "Choose smarter."];
const HEADLINE = `${LINE_ONE} ${PHRASES[0]}`;
const PHRASE_MS = 2800;

const prefersReducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

const HomeHero = () => {
  const { city } = useCity();
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (prefersReducedMotion()) return undefined;
    const timer = setInterval(() => setActive((i) => (i + 1) % PHRASES.length), PHRASE_MS);
    return () => clearInterval(timer);
  }, []);

  const previous = (active - 1 + PHRASES.length) % PHRASES.length;

  return (
    <header className="home-hero" role="banner" aria-label="Home search hero">
      <div className="hero-glow" aria-hidden="true" />
      <HeroSkyline />

      <div className="hero-content">
        <div className="hero-content-overlay">
        <h1 className="h1-hero-content" aria-label={HEADLINE}>
          <span aria-hidden="true">
            <span className="hero-line">{LINE_ONE}</span>
            <span className="hero-line hero-line--accent hero-rotator">
              {PHRASES.map((phrase, i) => (
                <span
                  key={phrase}
                  className={`hero-phrase${i === active ? " is-active" : i === previous ? " is-previous" : ""}`}
                >
                  {phrase}
                </span>
              ))}
            </span>
          </span>
        </h1>

        <p className="p-hero-content">
          Real prices, RERA status and builder track records for every project in{" "}
          <strong>{city}</strong>.
        </p>

        {/* Pass city down so search is city-aware */}
        <MainSearchBar city={city} />
        </div>
      </div>

      {/* <MascotGuide
  steps={[
    "Welcome! Use filters to narrow properties.",
    "Click a property to see full details.",
    "You can contact sellers directly."
  ]}
/> */}
    </header>
  );
};

export default HomeHero;
