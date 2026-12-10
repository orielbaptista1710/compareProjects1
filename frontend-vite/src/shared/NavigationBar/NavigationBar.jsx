import { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { House, Wallet, GraduationCap, Coins, Briefcase, Car, ArrowRight } from 'lucide-react';
import './NavigationBar.css';
import { menuItems } from "../../database/menuData";

const MENU_ICONS = {
  home: House,
  personal: Wallet,
  education: GraduationCap,
  gold: Coins,
  business: Briefcase,
  car: Car,
};

const NavigationBar = () => {
  const [activeDropdown, setActiveDropdown] = useState(null);
  const menuRef = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();

  const toggleDropdown = (index) =>
    setActiveDropdown((current) => (current === index ? null : index));

  // Close the open dropdown on outside click or Escape (picking an item closes it too).
  useEffect(() => {
    if (activeDropdown === null) return undefined;
    const onPointerDown = (e) => {
      if (!menuRef.current?.contains(e.target)) setActiveDropdown(null);
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        // Give focus back to the toggle, or it is lost when the panel unmounts.
        menuRef.current?.querySelector('.nav-linkk--toggle[aria-expanded="true"]')?.focus();
        setActiveDropdown(null);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [activeDropdown]);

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

  useEffect(() => {
    if (location.state && location.state.scrollTo) {
      const element = document.getElementById(location.state.scrollTo);
      if (element) {
        setTimeout(() => {
          element.scrollIntoView({ behavior: 'smooth' });
          window.history.replaceState({}, document.title); // clears scroll state
        }, 100);
      }
    }
  }, [location]);

  return (
    <nav
      className={`navigation-bar${location.pathname === '/' ? ' navigation-bar--scrolls' : ''}`}
    >
      <div className="nav-container">
        <div className="nav-centerr">
          <ul className="nav-menu" ref={menuRef}>
            {menuItems.map((item, index) => (
              <li
                key={item.name}
                className={`nav-bar-item${item.items ? ' nav-bar-item--has-menu' : ''}${
                  activeDropdown === index ? ' nav-bar-item--open' : ''
                }`}
              >
                {item.items ? (
                  <button
                    type="button"
                    className="nav-linkk nav-linkk--toggle"
                    aria-expanded={activeDropdown === index}
                    aria-controls={`nav-dropdown-${index}`}
                    onClick={() => toggleDropdown(index)}
                  >
                    {item.name}
                  </button>
                ) : item.type === 'external' ? (
                  <span
                    className="nav-linkk external-link"
                    onClick={() => handleExternalLink(item.url)}
                  >
                    {item.name}
                  </span>
                ) : (
                  <span
                    className="nav-linkk"
                    onClick={() => handleNavigation(item.path)}
                  >
                    {item.name}
                  </span>
                )}


                {activeDropdown === index && item.items && (
                  <div className="nav-dropdown" id={`nav-dropdown-${index}`}>
                    <div className="nav-dropdown__main">
                      <div className="nav-dropdown__head">
                        {item.menuTitle && (
                          <p className="nav-dropdown__title">{item.menuTitle}</p>
                        )}
                        <Link
                          to={item.path}
                          className="nav-dropdown__all"
                          onClick={() => setActiveDropdown(null)}
                        >
                          All {item.menuTitle?.toLowerCase() ?? 'items'}
                          <ArrowRight size={14} aria-hidden="true" />
                        </Link>
                      </div>
                      <div className="nav-dropdown__grid">
                        {item.items.map((subItem) => {
                          const Icon = MENU_ICONS[subItem.icon];
                          return (
                            <Link
                              key={subItem.path}
                              to={subItem.path}
                              className="nav-dropdown__item"
                              onClick={() => setActiveDropdown(null)}
                            >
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
                            setActiveDropdown(null);
                            handleNavigation(item.aside.cta.path);
                          }}
                        >
                          {item.aside.cta.name}
                        </Link>
                        <Link
                          to={item.aside.link.path}
                          className="nav-dropdown__link"
                          onClick={() => setActiveDropdown(null)}
                        >
                          {item.aside.link.name}
                          <ArrowRight size={16} aria-hidden="true" />
                        </Link>
                      </div>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
          
        </div>
      </div>
    </nav>
  );
};

export default NavigationBar;
