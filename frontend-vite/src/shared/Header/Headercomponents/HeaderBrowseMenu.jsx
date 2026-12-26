// HeaderBrowseMenu: the "Projects" / "Buy" / "Rent" dropdowns in the header.
// The label stays a plain link to the full list; the panel holds filtered
// shortcuts from headerMenus.js (BROWSE_MENUS).
// Open/close behaviour is shared with HeaderMegaMenu (hooks/useHoverMenu): hover
// on desktop, the ▾ button toggles it (click, touch, keyboard), one menu at a
// time. In the mobile drawer the label simply goes to the full list. The panel
// is rendered only while open.
import { useId } from "react";
import { Link } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { useHoverMenu } from "../hooks/useHoverMenu";
import { postPropertyPath } from "../../../utils/postPropertyPath";
import TypeBuilding from "../../../pages/Home/HomePageComponents/TypeBuilding";
import { buildBrowseHref } from "./headerMenus";
import "./HeaderBrowseMenu.css";

export default function HeaderBrowseMenu({ menu, closeMenu, currentUser = null }) {
  const { open, close, toggle, rootRef, panelRef, rootProps } = useHoverMenu();
  const panelId = useId();

  // A link was chosen: close this menu and the mobile drawer
  const handleNavigate = () => {
    close();
    closeMenu();
  };

  const allLink = (
    <Link to={menu.basePath} className="header-browse__all" onClick={handleNavigate}>
      {menu.allLabel} →
    </Link>
  );

  const { banner } = menu;
  const bannerTo = banner.to === "post" ? (currentUser ? postPropertyPath(currentUser) : banner.signupPath) : banner.to;

  return (
    <li
      className="header-browse"
      ref={rootRef}
      {...rootProps}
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
          aria-label={`${menu.label} menu`}
          onClick={toggle}
        >
          <ChevronDown
            size={14}
            aria-hidden="true"
            className={`header-browse__chevron${open ? " header-browse__chevron--open" : ""}`}
          />
        </button>
      </div>

      {open && (
        <div id={panelId} ref={panelRef} className="header-browse__panel">
          {menu.columns.length ? (
            <div className="header-browse__columns">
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
              {allLink}
            </div>
          ) : (
            <div className="header-browse__intro">
              <div>
                <p className="header-browse__intro-title">{menu.emptyTitle}</p>
                <p className="header-browse__intro-text">{menu.emptyText}</p>
                {allLink}
              </div>
              <div className="header-browse__street">
                <TypeBuilding type="Villa" />
                <TypeBuilding type="Flats/Apartments" />
              </div>
            </div>
          )}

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
