import { useState, useEffect, useContext, useCallback, useRef } from "react";
import { Suspense } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import "./Header.css";
import { Plus, Scale } from "lucide-react";
import toast from "react-hot-toast";
import { AuthContext } from "../../contexts/AuthContext";
import { menuItems } from "../../database/menuData";
import { NAV_ICONS } from "../NavigationBar/navIcons";
import {HeaderAuthSection} from "./Headercomponents/HeaderAuthSection"

import HeaderShortlistLink from "./Headercomponents/HeaderShortlistLink";
import CitySelector from "./Headercomponents/CitySelector";
import HeaderMegaMenu from "./Headercomponents/HeaderMegaMenu";
import HeaderBrowseMenu from "./Headercomponents/HeaderBrowseMenu";
import { OWNER_MENU, AGENT_MENU, BROWSE_MENUS } from "./Headercomponents/headerMenus";

import { useHeaderMenu } from "./hooks/useHeaderMenu";
import { useHeaderScroll } from "./hooks/useHeaderScroll";
import { useOutsideClick } from "../../hooks/useOutsideClick";

import { useCompare } from "../../contexts/CompareContext";

import popCompare from "../../utils/popCompare";
import { postPropertyPath } from "../../utils/postPropertyPath";
import CompareBar from "../CompareBar/CompareBar";
import NotificationBell from "../NotificationBell/NotificationBell";
import { CUSTOMER_NOTIFICATIONS } from "../NotificationBell/useNotifications";
import { ANONYMOUS_DEVICES, CUSTOMER_DEVICES, updatePushCity } from "../push/push";
import { useCity } from "../../contexts/CityContext";
import suggestPush, { suggestPushLater } from "../push/suggestPush";

function Header() { 
  const { isMenuOpen, toggleMenu, closeMenu, setIsMenuOpen } = useHeaderMenu();
  const { currentUser, loading, logout } = useContext(AuthContext);
  const [showCompareBar, setShowCompareBar] = useState(false);
  const isScrolled = useHeaderScroll();
  const navigate = useNavigate();
  const location = useLocation();
  const menuRef = useRef(null);
  const menuButtonRef = useRef(null);

  const { compareList, removeFromCompare, setCompareList } = useCompare();
  const prevCompareLengthRef = useRef(compareList.length);

  useOutsideClick(isMenuOpen, [menuRef, menuButtonRef], closeMenu);

  // When something is added, the compare button pops and the compare bar slides
  // open — except on /compare itself (e.g. adding a recommended property), where
  // the bar would cover the page.
  useEffect(() => {
  if (compareList.length > prevCompareLengthRef.current) popCompare();
  if (compareList.length > prevCompareLengthRef.current && location.pathname !== "/compare") {
    setShowCompareBar(true);
    suggestPush(currentUser ? CUSTOMER_DEVICES : ANONYMOUS_DEVICES);
  }
  prevCompareLengthRef.current = compareList.length;
}, [compareList.length]); // eslint-disable-line react-hooks/exhaustive-deps -- pathname and currentUser are only read, not triggers

  const devicesUrl = currentUser ? CUSTOMER_DEVICES : ANONYMOUS_DEVICES;
  useEffect(() => (loading ? undefined : suggestPushLater(devicesUrl)), [loading, devicesUrl]);

  const { city } = useCity();
  useEffect(() => { if (!loading) updatePushCity(); }, [loading, city]);

  // Scroll to section handler
  const handleScrollToSection = useCallback((section) => {
    if (location.pathname !== "/") {
      navigate("/");
      setTimeout(() => {
        const target = document.getElementById(section);
        if (target) {
          target.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }, 100);
    } else {
      const target = document.getElementById(section);
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
    setIsMenuOpen(false);
  }, [location.pathname, navigate, setIsMenuOpen]);

  // Handle navigation for menu items
  const handleNavigation = useCallback((path) => {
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
    setIsMenuOpen(false);
  }, [location.pathname, navigate, setIsMenuOpen]);

  // Scroll to the section a "/page#section" link asked for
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

  // Close menu on route change
  useEffect(() => {
    setIsMenuOpen(false);
  }, [location.pathname, setIsMenuOpen]);


  // Handle logout
  const handleLogout = useCallback(async () => {
    const loggingOut = logout();
    setIsMenuOpen(false);
    navigate("/");
    try {
      await loggingOut;
      toast.success("Logged out successfully!");
    } catch {
      toast.error("Couldn't log you out. Please try again.");
    }
  }, [logout, navigate, setIsMenuOpen]);

  // The compare bar has nothing to show while the list is empty, so say why
  const handleCompareClick = () => {
    if (compareList.length > 0) {
      setShowCompareBar((prev) => !prev);
      return;
    }
    toast(
      (t) => (
        <span className="compare-empty-toast">
          <span>
            <strong>Nothing to compare yet</strong>
            Add at least 2 properties to compare them side by side.
          </span>
          <button
            type="button"
            onClick={() => {
              toast.dismiss(t.id);
              navigate("/properties");
            }}
          >
            Browse
          </button>
        </span>
      ),
      { id: "compare", icon: <Scale size={20} strokeWidth={1.75} color="var(--color-primary)" style={{ flexShrink: 0 }} aria-hidden="true" /> }
    );
  };

  return (
    <>

    
      <Suspense fallback={null}>
        <CompareBar
          compareList={compareList}
          removeFromCompare={removeFromCompare}
          setCompareList={setCompareList}
          isOpen={showCompareBar}
          onClose={() => setShowCompareBar(false)}
        />
      </Suspense>

      
      <header 
        id="home" 
        className={`header ${isScrolled ? 'scrolled' : ''}`} 
        role="banner"
      >
        <nav className="header-navbar" role="navigation" aria-label="Main navigation">
          {/* Logo */}
          <div className="header-logo">
            <button
              type="button"
              className="header-brand"
              aria-label="CompareProjects home"
              onClick={() => handleScrollToSection("homee")}
            >
              <img
                className="logo-img-header"
                src="/compare-logo-mark.webp"
                alt=""
                width="40"
                height="40"
                fetchPriority="high"
                loading="eager"
                decoding="async"
              />
              <span className="header-brand__name" aria-hidden="true">
                Compare<span className="header-brand__accent">Projects</span>
                <sup className="header-brand__tm">TM</sup>
              </span>
            </button>
            <CitySelector />
          </div>

          {/* Mobile Menu Toggle */}
          <button
            ref={menuButtonRef}
            className="header-menu-icon"
            data-heart-target
            data-compare-target
            onClick={toggleMenu}
            aria-expanded={isMenuOpen}
            aria-label={isMenuOpen ? "Close menu" : "Open menu"}
            aria-controls="main-navigation"
            type="button"
          >
            {/* Three lines that turn into an X (Header.css, aria-expanded) */}
            <span className="header-burger" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          </button>

        <ul
  ref={menuRef}
  id="main-navigation"
  className={`header-nav-items ${isMenuOpen ? "show-menu" : ""}`}
>
  {/* Main Navigation Links - Desktop & Mobile */}
  <li className="header-nav-center">
    <ul className="nav-group">
      <li>
        <button className="header-nav-link" onClick={() => handleScrollToSection("homee")}>
          Home
        </button>
      </li>
      <HeaderBrowseMenu menu={BROWSE_MENUS.projects} closeMenu={closeMenu} currentUser={currentUser} />
      <HeaderBrowseMenu menu={BROWSE_MENUS.buy} closeMenu={closeMenu} currentUser={currentUser} />
      <HeaderBrowseMenu menu={BROWSE_MENUS.rent} closeMenu={closeMenu} currentUser={currentUser} />
      <HeaderMegaMenu menu={OWNER_MENU} closeMenu={closeMenu} currentUser={currentUser} />
      <HeaderMegaMenu menu={AGENT_MENU} closeMenu={closeMenu} currentUser={currentUser} />
      <li>
        {/* need to add dropdown for Builder and agent */}
        <Link to="/" className="header-nav-link" > 
          For Builder
        </Link>
      </li>
    </ul>
  </li>

  {/* Mobile-only Menu Items Section */}
  <li className="mobile-navbar-items">
    <div className="mobile-section-divider">
      <span>Quick Links</span>
    </div>
    <ul className="nav-group">
      {menuItems.map((item) => {
        const Icon = NAV_ICONS[item.path];
        return (
        <li key={item.name}>
          <button 
            className="header-nav-link mobile-nav-link"
            onClick={() => handleNavigation(item.path)}
          >
            {Icon && <Icon size={18} strokeWidth={1.75} aria-hidden="true" />}
            {item.name}
          </button>
        </li>
        );
      })}
    </ul>
  </li>

  {/* Right Nav - Actions */}
  <li className="nav-right">
    <ul className="nav-group">
      <li>
        <button
          className="compare-popup-btn"
          data-compare-target
          onClick={handleCompareClick}
          aria-label={`Compare properties (${compareList.length} selected)`}
        >
          {compareList.length > 0 && (
            <span className="compare-count-bubble">{compareList.length}</span>
          )}
          <Scale size={20} strokeWidth={1.75} />
          <span className="header-compare-label" aria-hidden="true">Compare</span>
        </button>
      </li>
      <li>
        <HeaderShortlistLink closeMenu={closeMenu} />
      </li>
      <li>
        {/* One entry for posting: signed-in customers go to the form, everyone else
            picks their path on /post-property. Developer login lives in the footer. */}
        <button
          className="post-property-btn"
          onClick={() => {
            closeMenu();
            navigate(postPropertyPath(currentUser));
          }}
        >
          <Plus size={16} />
          Post property
          <span className="header-post-free" aria-hidden="true">Free</span>
        </button>
      </li>

      <li className="header-auth-section">
        <HeaderAuthSection
          currentUser={currentUser}
          loading={loading}
          onLogout={handleLogout}
          closeMenu={closeMenu}
        />
      </li>
    </ul>
  </li>
</ul>


          {/* Outside the drawer, so the unread count also shows on phones.
              Developers have their own bell in the dashboard sidebar. */}
          {currentUser && <NotificationBell endpoint={CUSTOMER_NOTIFICATIONS} className="header-bell" />}

          {/* Mobile Overlay */}
          {isMenuOpen && (
            <div
              className="header-menu-overlay"
              onClick={toggleMenu}
              role="presentation"
              aria-hidden="true"
            ></div>
          )}

        </nav>
      </header>
    </>
  );
}

export default Header;