import { useEffect, useLayoutEffect, useRef, useState } from "react";
import "./CompareSectionNav.css";

const cssPx = (el, name) => parseFloat(getComputedStyle(el).getPropertyValue(name)) || 0;

// Section links + the "Only differences" switch, in one sticky row. The active
// section is local state, so scrolling re-renders only this component.
const CompareSectionNav = ({ sections, diffOnly, onDiffOnlyChange, diffDisabled }) => {
  const [active, setActive] = useState(sections[0]?.id);
  const listRef = useRef(null);
  const pillRef = useRef(null);
  const jumpEndsAt = useRef(0);

  // Slide the blue pill behind the active link (CSS animates it), and keep
  // that link in view when the row itself scrolls sideways.
  useLayoutEffect(() => {
    const list = listRef.current;
    const link = list?.querySelector(".is-active");
    if (!link) return;

    const place = () => {
      pillRef.current.style.width = `${link.offsetWidth}px`;
      pillRef.current.style.transform = `translateX(${link.offsetLeft}px)`;
    };
    place();
    list.scrollTo?.({ left: link.offsetLeft - (list.clientWidth - link.offsetWidth) / 2, behavior: "smooth" });

    // Link widths change when the web font loads or the screen is resized
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(place);
    observer.observe(link);
    return () => observer.disconnect();
  }, [active, sections]);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const els = sections.map((s) => document.getElementById(`compare-${s.id}`)).filter(Boolean);

    // A section is "active" while it crosses a band ~25–35% down the viewport.
    const observer = new IntersectionObserver(
      (entries) => {
        // Scrolling to a clicked section passes the others; don't light them up
        if (entries[0].time < jumpEndsAt.current) return;
        const hit = entries.find((e) => e.isIntersecting);
        if (hit) setActive(hit.target.id.replace("compare-", ""));
      },
      { rootMargin: "-25% 0px -65% 0px" }
    );
    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [sections]);

  const jumpTo = (e, id) => {
    const target = document.getElementById(`compare-${id}`);
    if (!target) return;
    e.preventDefault();
    // Land below the fixed site header, chip row and sticky property bar.
    const offset = cssPx(target, "--chrome-h") + cssPx(target, "--nav-h") + cssPx(target, "--mini-h") + 8;
    window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - offset, behavior: "smooth" });
    jumpEndsAt.current = e.timeStamp + 1000;
    setActive(id);
  };

  return (
    <nav className="csn" aria-label="Comparison sections">
      <ul className="csn__list" ref={listRef}>
        <li className="csn__pill" ref={pillRef} aria-hidden="true" />
        {sections.map((s) => (
          <li key={s.id}>
            <a
              href={`#compare-${s.id}`}
              className={`csn__link ${active === s.id ? "is-active" : ""}`}
              aria-current={active === s.id ? "true" : undefined}
              onClick={(e) => jumpTo(e, s.id)}
            >
              {s.title}
            </a>
          </li>
        ))}
      </ul>

      <label className="csn__diff">
        <input
          type="checkbox"
          checked={diffOnly}
          disabled={diffDisabled}
          onChange={(e) => onDiffOnlyChange(e.target.checked)}
        />
        <span className="csn__text"><span className="csn__only">Only </span>differences</span>
      </label>
    </nav>
  );
};

export default CompareSectionNav;
