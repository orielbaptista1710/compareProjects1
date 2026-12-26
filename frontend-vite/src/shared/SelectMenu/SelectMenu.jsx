import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import { useOutsideClick } from "../../hooks/useOutsideClick";
import "./SelectMenu.css";

const GAP = 8;
const MAX_HEIGHT = 320;

/** Themed replacement for <select>. `options`: [{ value, label }]. */
const SelectMenu = ({ options, value, onChange, label, className = "", disabled = false }) => {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [place, setPlace] = useState({});
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const refs = useMemo(() => [buttonRef, menuRef], []);
  const close = useCallback(() => setOpen(false), []);
  useOutsideClick(open, refs, close);

  const selected = Math.max(0, options.findIndex((o) => o.value === value));

  // The menu lives in <body> so a parent with overflow: hidden can't cut it off.
  // Opens upwards when there is more room above.
  const openMenu = () => {
    const box = buttonRef.current.getBoundingClientRect();
    const below = window.innerHeight - box.bottom - GAP * 2;
    const above = box.top - GAP * 2;
    const up = below < Math.min(MAX_HEIGHT, options.length * 44) && above > below;
    setPlace({
      left: box.left,
      minWidth: box.width,
      maxHeight: Math.min(MAX_HEIGHT, up ? above : below),
      ...(up ? { bottom: window.innerHeight - box.top + GAP } : { top: box.bottom + GAP }),
    });
    setActive(selected);
    setOpen(true);
  };

  const pick = (i) => {
    close();
    if (options[i].value !== value) onChange(options[i].value);
  };

  // It is placed once, so close it when the page moves underneath.
  useEffect(() => {
    if (!open) return undefined;
    const onScroll = (e) => { if (e.target !== menuRef.current) close(); };
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", close);
    };
  }, [open, close]);

  // Keep the highlighted option in view, moving only the menu.
  useLayoutEffect(() => {
    const menu = menuRef.current;
    const option = open && menu?.children[active];
    if (!option) return;
    if (option.offsetTop < menu.scrollTop) menu.scrollTop = option.offsetTop - GAP;
    else if (option.offsetTop + option.offsetHeight > menu.scrollTop + menu.clientHeight) {
      menu.scrollTop = option.offsetTop + option.offsetHeight - menu.clientHeight + GAP;
    }
  }, [open, active]);

  const handleKeyDown = (e) => {
    const last = options.length - 1;
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); openMenu(); }
      return; // Enter and Space click the button
    }
    const moves = { ArrowDown: Math.min(active + 1, last), ArrowUp: Math.max(active - 1, 0), Home: 0, End: last };
    if (e.key in moves) { e.preventDefault(); setActive(moves[e.key]); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(active); }
    else if (e.key === "Escape") { e.stopPropagation(); close(); } // not the filter drawer behind it
    else if (e.key === "Tab") close();
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        role="combobox"
        className={`select-menu ${className}`}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        disabled={disabled}
        onClick={() => (open ? close() : openMenu())}
        onKeyDown={handleKeyDown}
      >
        <span className="select-menu__value">{options[selected]?.label}</span>
        <ChevronDown size={16} className="select-menu__arrow" aria-hidden="true" />
      </button>

      {open && createPortal(
        <ul ref={menuRef} id={id} role="listbox" aria-label={label} className="select-menu__list" style={place}>
          {options.map((option, i) => (
            <li
              key={option.value}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === selected}
              className={`select-menu__option ${i === active ? "is-active" : ""}`}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => e.preventDefault()} // focus stays on the button
              onClick={() => pick(i)}
            >
              {option.label}
              {i === selected && <Check size={16} aria-hidden="true" />}
            </li>
          ))}
        </ul>,
        document.body
      )}
    </>
  );
};

export default SelectMenu;
