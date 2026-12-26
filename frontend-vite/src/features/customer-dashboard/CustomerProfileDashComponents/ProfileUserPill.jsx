// The signed-in person at the bottom of the profile sidebar: avatar, name and
// account type. Opens a small menu with the email, profile, settings and log out.
import { useRef, useState } from "react";
import { Check, ChevronsUpDown, LogOut, Settings, User } from "lucide-react";
import { useOutsideClick } from "../../../hooks/useOutsideClick";
import { useEscapeKey } from "../../../hooks/useEscapeKey";
import { initialsOf, isAgentAccount } from "./tabs/profileHelpers";

const ProfileUserPill = ({ currentUser, onNavigateTab, onLogout }) => {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const pillRef = useRef(null);

  useOutsideClick(open, [wrapRef], () => setOpen(false));
  useEscapeKey(open, () => {
    setOpen(false);
    pillRef.current?.focus();
  });

  const pick = (action) => () => {
    setOpen(false);
    action();
  };

  return (
    <div className="psb-user" ref={wrapRef}>
      <button
        ref={pillRef}
        type="button"
        className="psb-pill"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="psb-user-menu"
      >
        <span className="psb-avatar" aria-hidden="true">
          {initialsOf(currentUser.customerName)}
          {currentUser.emailVerified && (
            <span className="psb-verified"><Check size={10} strokeWidth={4} /></span>
          )}
        </span>
        <span className="psb-pill-text psb-text">
          <strong>{currentUser.customerName}</strong>
          {/* "Agent account" for anyone who signed up as an agent, approved or not */}
          <span>{isAgentAccount(currentUser) ? "Agent account" : "Customer account"}</span>
        </span>
        <ChevronsUpDown className="psb-pill-chevron psb-text" size={16} aria-hidden="true" />
      </button>

      {open && (
        <div className="psb-menu" id="psb-user-menu">
          <p className="psb-menu-email">{currentUser.customerEmail}</p>
          <button type="button" onClick={pick(() => onNavigateTab("profile"))}>
            <User size={16} aria-hidden="true" /> My profile
          </button>
          <button type="button" onClick={pick(() => onNavigateTab("settings"))}>
            <Settings size={16} aria-hidden="true" /> Account settings
          </button>
          <button type="button" className="psb-menu-logout" onClick={pick(onLogout)}>
            <LogOut size={16} aria-hidden="true" /> Log out
          </button>
        </div>
      )}
    </div>
  );
};

export default ProfileUserPill;
