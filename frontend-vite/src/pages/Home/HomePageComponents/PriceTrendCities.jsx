import { useId, useLayoutEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { useOutsideClick } from "../../../hooks/useOutsideClick";
import { useEscapeKey } from "../../../hooks/useEscapeKey";
import CityIcon from "./CityIcon";

// City tabs with a sliding blue pill, plus a "More cities" menu for the rest.
// The menu sits outside the tab track, which scrolls sideways and would clip it.
const PriceTrendCities = ({ tabs, others, active, onPick }) => {
  const [open, setOpen] = useState(false);
  const [pill, setPill] = useState(null);
  const rootRef = useRef(null);
  const trackRef = useRef(null);
  const triggerRef = useRef(null);
  const menuId = useId();
  const isOther = others.includes(active);

  const closeToTrigger = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };
  useOutsideClick(open, [rootRef], () => setOpen(false));
  useEscapeKey(open, closeToTrigger);

  // City names differ in width, so the pill copies the selected tab's box.
  useLayoutEffect(() => {
    const track = trackRef.current;
    const tab = track.querySelector("[data-active]");
    if (!tab) return undefined;
    const measure = () => setPill({ width: tab.offsetWidth, transform: `translateX(${tab.offsetLeft}px)` });
    measure();
    track.scrollLeft = tab.offsetLeft - (track.clientWidth - tab.offsetWidth) / 2;
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(measure); // late web fonts change the widths
    observer.observe(tab);
    return () => observer.disconnect();
  }, [active]);

  return (
    <div
      ref={rootRef}
      className="price-trends__switch"
      onBlur={(e) => e.relatedTarget && !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}
    >
      <div ref={trackRef} className="price-trends__cities" role="group" aria-label="City">
        {pill && <span className="price-trends__indicator" style={pill} aria-hidden="true" />}
        {tabs.map((city) => (
          <button
            key={city}
            type="button"
            aria-pressed={city === active}
            data-active={city === active || undefined}
            onClick={() => onPick(city)}
          >
            <CityIcon city={city} size={20} />
            {city}
          </button>
        ))}
        {others.length > 0 && (
          <button
            ref={triggerRef}
            type="button"
            aria-label={isOther ? `More cities: ${active}` : undefined}
            aria-expanded={open}
            aria-controls={open ? menuId : undefined}
            data-active={isOther || undefined}
            onClick={() => setOpen((o) => !o)}
          >
            {isOther && <CityIcon city={active} size={20} />}
            {isOther ? active : "More cities"}
            <ChevronDown size={16} aria-hidden="true" />
          </button>
        )}
      </div>

      {open && (
        <div id={menuId} className="price-trends__menu" role="group" aria-label="More cities">
          {others.map((city) => (
            <button
              key={city}
              type="button"
              aria-pressed={city === active}
              onClick={() => {
                onPick(city);
                closeToTrigger();
              }}
            >
              <CityIcon city={city} size={36} />
              {city}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default PriceTrendCities;
