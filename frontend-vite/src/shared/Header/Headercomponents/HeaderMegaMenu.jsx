// HeaderMegaMenu: the "For Owners" / "For Agents" dropdown in the header.
// Open/close behaviour is shared with HeaderBrowseMenu (hooks/useHoverMenu):
// hover on desktop, click/touch/keyboard toggles, one menu at a time. Content comes from headerMenus.js. Post Property
// goes to the signup page for visitors; signed in, see utils/postPropertyPath.js.
import { useId } from "react";
import { Link } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { useHoverMenu } from "../hooks/useHoverMenu";
import { postPropertyPath } from "../../../utils/postPropertyPath";
import "./HeaderMegaMenu.css";

export default function HeaderMegaMenu({ menu, closeMenu, currentUser = null }) {
  const { open, close, toggle, rootRef, panelRef, rootProps } = useHoverMenu();
  const panelId = useId();
  const postPath = currentUser ? postPropertyPath(currentUser, menu.postAs) : menu.signupPath;

  // A link was chosen: close this menu and the mobile drawer
  const handleNavigate = () => {
    close();
    closeMenu();
  };

  return (
    <li className="header-mega" ref={rootRef} {...rootProps}>
      <button
        type="button"
        className="header-nav-link header-mega__trigger"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={toggle}
      >
        {menu.label}
        <ChevronDown
          size={14}
          aria-hidden="true"
          className={`header-mega__chevron${open ? " header-mega__chevron--open" : ""}`}
        />
      </button>

      {open && (
        <div id={panelId} ref={panelRef} className="header-mega__panel">
          <div className="header-mega__rail">
            <span className="header-mega__rail-label">{menu.railLabel}</span>
            <Link to="/property-guide" className="header-mega__rail-link" onClick={handleNavigate}>
              Articles &amp; News
            </Link>
          </div>

          <ul className="header-mega__list">
            <li>
              <Link to={postPath} className="header-mega__item" onClick={handleNavigate}>
                Post Property
                <span className="header-mega__badge">Free</span>
              </Link>
            </li>
            {menu.items.map((label) => (
              <li key={label}>
                <span className="header-mega__item header-mega__item--soon">
                  {label}
                  <span className="header-mega__soon">Coming soon</span>
                </span>
              </li>
            ))}
          </ul>

          <div className="header-mega__banner">
            <p className="header-mega__banner-title">{menu.banner.title}</p>
            <p className="header-mega__banner-text">{menu.banner.text}</p>
            <Link to={postPath} className="header-mega__cta" onClick={handleNavigate}>
              Post Property
            </Link>
          </div>
        </div>
      )}
    </li>
  );
}
