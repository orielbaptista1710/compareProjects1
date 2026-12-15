// HeaderBrowseMenu: the "Projects" / "Buy" / "Rent" dropdowns in the header.
// The label stays a plain link to the full list; the panel holds filtered
// shortcuts from headerMenus.js (BROWSE_MENUS).
// Opens on mouse hover on desktop (>= 1200px). There is no visible arrow: keyboard
// users get a "<label> menu" button that is hidden until focused. On touch and in
// the mobile drawer the label simply goes to the full list. Closes on Escape, an
// outside click, leaving with the mouse or choosing a link. The panel is rendered
// only while open.
import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useOutsideClick } from "../../../hooks/useOutsideClick";
import { useEscapeKey } from "../../../hooks/useEscapeKey";
import { buildBrowseHref } from "./headerMenus";
import "./HeaderBrowseMenu.css";

// Same breakpoint as the drawer in Header.css; below it hover does nothing.
const DESKTOP_QUERY = "(min-width: 1200px)";
// Grace period so moving the mouse from the label down to the panel doesn't close it.
const CLOSE_DELAY_MS = 150;

const isDesktopMouse = (event) =>
  event.pointerType === "mouse" && window.matchMedia(DESKTOP_QUERY).matches;

export default function HeaderBrowseMenu({ menu, closeMenu, signedIn = false }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const closeTimer = useRef(null);
  const panelId = useId();

  const cancelClose = () => clearTimeout(closeTimer.current);
  const close = () => {
    cancelClose();
    setOpen(false);
  };

  useOutsideClick(open, [rootRef], close);
  useEscapeKey(open, close);
  useEffect(() => cancelClose, []);

  const handlePointerEnter = (event) => {
    if (!isDesktopMouse(event)) return;
    cancelClose();
    setOpen(true);
  };

  const handlePointerLeave = (event) => {
    if (!isDesktopMouse(event)) return;
    cancelClose();
    // Keyboard focus is inside: don't pull the panel out from under it
    if (rootRef.current?.contains(document.activeElement)) return;
    closeTimer.current = setTimeout(() => setOpen(false), CLOSE_DELAY_MS);
  };

  // Tabbing out of the menu closes it, so two panels never stack.
  // (relatedTarget is null for a click on a blank part of the panel: stay open.)
  const handleBlur = (event) => {
    const next = event.relatedTarget;
    if (next && !event.currentTarget.contains(next)) close();
  };

  // A link was chosen: close this menu and the mobile drawer
  const handleNavigate = () => {
    close();
    closeMenu();
  };

  const { banner } = menu;
  const bannerTo = banner.to === "post" ? (signedIn ? "/post-property" : banner.signupPath) : banner.to;

  return (
    <li
      className="header-browse"
      ref={rootRef}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onBlur={handleBlur}
    >
      <div className="header-browse__row">
        <Link to={menu.basePath} className="header-nav-link header-browse__label" onClick={handleNavigate}>
          {menu.label}
        </Link>
        <button
          type="button"
          className="header-browse__toggle"
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          onClick={() => setOpen((isOpen) => !isOpen)}
        >
          {menu.label} menu
        </button>
      </div>

      {open && (
        <div id={panelId} className="header-browse__panel">
          <div
            className={`header-browse__columns${menu.columns.length ? "" : " header-browse__columns--compact"}`}
          >
            {menu.columns.map((column) => (
              <div key={column.title} className="header-browse__column">
                <p className="header-browse__title">{column.title}</p>
                <ul className="header-browse__list">
                  {column.links.map((link) => (
                    <li key={link.label}>
                      <Link
                        to={buildBrowseHref(menu.basePath, link.params)}
                        className="header-browse__link"
                        onClick={handleNavigate}
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {menu.emptyText && !menu.columns.length && (
              <p className="header-browse__empty">{menu.emptyText}</p>
            )}
            <Link to={menu.basePath} className="header-browse__all" onClick={handleNavigate}>
              {menu.allLabel} →
            </Link>
          </div>

          <div className="header-browse__banner">
            <p className="header-browse__banner-title">{banner.title}</p>
            <p className="header-browse__banner-text">{banner.text}</p>
            <Link to={bannerTo} className="header-browse__cta" onClick={handleNavigate}>
              {banner.cta}
            </Link>
          </div>
        </div>
      )}
    </li>
  );
}
