// Sidebar of the customer/agent profile page: a floating navy panel (same look as
// the navbar and footer). Desktop: collapses to icons. Up to 960px: a card on top
// of the page with the menu as one swipeable row.
import { useEffect, useRef } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import ProfileUserPill from "./ProfileUserPill";
import "./ProfileSidebar.css";

// cta: optional { key, label, icon, action } — the prominent button above the menu
const ProfileSidebar = ({ currentUser, collapsed, setCollapsed, activeTab, menuItems, onLogout, onNavigateTab, cta }) => {
  const listRef = useRef(null);
  const CtaIcon = cta?.icon;
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  const activeIndex = menuItems.findIndex((item) => item.key === activeTab);

  // Swipeable row: bring the open tab into view without scrolling the page.
  useEffect(() => {
    const list = listRef.current;
    const item = list?.children[activeIndex];
    if (item) list.scrollTo?.({ left: item.offsetLeft - (list.clientWidth - item.clientWidth) / 2, behavior: "smooth" });
  }, [activeIndex]);

  return (
    <aside className={`psb ${collapsed ? "is-collapsed" : ""}`} aria-label="Account menu">
      <div className="psb-head">
        <span className="psb-title psb-text">My account</span>
        <button
          type="button"
          className="psb-toggle"
          onClick={() => setCollapsed(!collapsed)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
        >
          <ToggleIcon size={20} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      {cta && (
        <button
          type="button"
          className="psb-cta"
          data-tip={cta.label}
          onClick={cta.action}
          aria-label={cta.label}
          aria-current={activeTab === cta.key ? "page" : undefined}
        >
          <CtaIcon size={20} strokeWidth={2.25} aria-hidden="true" />
          <span className="psb-text">{cta.label}</span>
        </button>
      )}

      <nav className="psb-nav" aria-label="Profile sections">
        <ul
          ref={listRef}
          className={`psb-list ${activeIndex >= 0 ? "has-active" : ""}`}
          style={{ "--psb-active": Math.max(activeIndex, 0) }}
        >
          {menuItems.map(({ key, label, icon: Icon, badge, action }) => (
            <li key={key}>
              <button
                type="button"
                className="psb-item"
                data-tip={label}
                onClick={action}
                aria-label={label}
                aria-current={activeTab === key ? "page" : undefined}
              >
                <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                <span className="psb-text">{label}</span>
                {badge && <span className="psb-badge">{badge}</span>}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <ProfileUserPill currentUser={currentUser} onNavigateTab={onNavigateTab} onLogout={onLogout} />
    </aside>
  );
};

export default ProfileSidebar;
