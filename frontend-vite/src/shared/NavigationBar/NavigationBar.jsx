import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  House, Wallet, GraduationCap, Coins, Briefcase, Car, ArrowRight,
  ChevronDown,
} from 'lucide-react';
import './NavigationBar.css';
import { NAV_ICONS } from './navIcons';
import { menuItems } from "../../database/menuData";
import { useHoverMenu } from "../Header/hooks/useHoverMenu";

const MENU_ICONS = {
  home: House,
  personal: Wallet,
  education: GraduationCap,
  gold: Coins,
  business: Briefcase,
  car: Car,
};

const NavIcon = ({ path }) => {
  const Icon = NAV_ICONS[path];
  return Icon ? <Icon size={16} aria-hidden="true" className="nav-linkk__icon" /> : null;
};

// Quick links under the header. Home page only (App.jsx).
const NavigationBar = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const handleExternalLink = (url) => {
    window.open(url, '_blank');
  };

  const handleNavigation = (path) => {
    if (path.includes('#')) {
      const [route, anchor] = path.split('#');

      if (location.pathname === route) {
        const element = document.getElementById(anchor);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth' });
        }
      } else {
        navigate(route, { state: { scrollTo: anchor } });
      }
    } else {
      navigate(path);
    }
  };

  return (
    <nav className="navigation-bar">
      <div className="nav-container">
        <div className="nav-centerr">
          <ul className="nav-menu">
            {menuItems.map((item) =>
              item.items ? (
                <NavDropdownItem
                  key={item.name}
                  item={item}
                  onNavigate={handleNavigation}
                />
              ) : (
                <li
                  key={item.name}
                  className="nav-bar-item"
                >
                  <button
                    type="button"
                    className={`nav-linkk${item.type === 'external' ? ' external-link' : ''}`}
                    onClick={() =>
                      item.type === 'external' ? handleExternalLink(item.url) : handleNavigation(item.path)
                    }
                  >
                    <NavIcon path={item.path} />
                    {item.name}
                  </button>
                </li>
              )
            )}
          </ul>
          
        </div>
      </div>
    </nav>
  );
};

// A top-level item with a panel (Avodah Loans). Opens on hover on desktop or on
// click, one menu at a time across the header (hooks/useHoverMenu).
const NavDropdownItem = ({ item, onNavigate }) => {
  const { open, close, toggle, rootRef, rootProps } = useHoverMenu();
  const panelId = `nav-dropdown-${item.name.replace(/\W+/g, '-').toLowerCase()}`;

  return (
    <li
      ref={rootRef}
      {...rootProps}
      className={`nav-bar-item nav-bar-item--has-menu${open ? ' nav-bar-item--open' : ''}`}
    >
      <button
        type="button"
        className="nav-linkk nav-linkk--toggle"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={toggle}
      >
        <NavIcon path={item.path} />
        {item.name}
        <ChevronDown size={14} aria-hidden="true" className="nav-linkk__chevron" />
      </button>

      {open && (
        <div className="nav-dropdown" id={panelId}>
          <div className="nav-dropdown__main">
            <div className="nav-dropdown__head">
              {item.menuTitle && <p className="nav-dropdown__title">{item.menuTitle}</p>}
              <Link to={item.path} className="nav-dropdown__all" onClick={close}>
                All {item.menuTitle?.toLowerCase() ?? 'items'}
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
            <div className="nav-dropdown__grid">
              {item.items.map((subItem) => {
                const Icon = MENU_ICONS[subItem.icon];
                return (
                  <Link key={subItem.path} to={subItem.path} className="nav-dropdown__item" onClick={close}>
                    {Icon && (
                      <span className="nav-dropdown__icon" aria-hidden="true">
                        <Icon size={18} />
                      </span>
                    )}
                    <span>
                      <span className="nav-dropdown__name">{subItem.name}</span>
                      {subItem.description && (
                        <span className="nav-dropdown__desc">{subItem.description}</span>
                      )}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>

          {item.aside && (
            <div className="nav-dropdown__aside">
              <p className="nav-dropdown__aside-title">{item.aside.title}</p>
              <p className="nav-dropdown__aside-text">{item.aside.text}</p>
              <Link
                to={item.aside.cta.path}
                className="nav-dropdown__cta"
                onClick={(e) => {
                  // The page-anchor path (/apnaloan#calculator) goes through the
                  // bar's own scroll handling; a plain Link would not scroll.
                  e.preventDefault();
                  close();
                  onNavigate(item.aside.cta.path);
                }}
              >
                {item.aside.cta.name}
              </Link>
              <Link to={item.aside.link.path} className="nav-dropdown__link" onClick={close}>
                {item.aside.link.name}
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          )}
        </div>
      )}
    </li>
  );
};

export default NavigationBar;
