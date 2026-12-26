// useHoverMenu: shared open/close logic for the header dropdowns (Projects /
// Buy / Rent / For Owners / For Agents, and Loans in NavigationBar), so they
// all behave the same:
// - desktop mouse (>= 1200px): opens on hover, closes a moment after leaving
// - click / tap / keyboard: the trigger toggles it
// - only one header menu is open at a time (opening one closes the others)
// - closes on Escape, an outside click, or focus leaving the menu
// - the panel opens under its own trigger, shifted left if it would overflow
// - moving from one open menu to another slides the new panel in from that side
//   (panel gets data-switch="left|right"; animation lives in HeaderBrowseMenu.css)
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useOutsideClick } from "../../../hooks/useOutsideClick";
import { useEscapeKey } from "../../../hooks/useEscapeKey";

// Same breakpoint as the drawer in Header.css; below it hover does nothing.
const DESKTOP_QUERY = "(min-width: 1200px)";
// Grace period so moving the mouse from the trigger down to the panel doesn't close it.
export const CLOSE_DELAY_MS = 300;
const OPEN_EVENT = "header-menu:open";

// Gap kept between the panel and the bar's edges
const EDGE_GAP_PX = 16;

// Panel's left offset inside the bar: start under the trigger, but never past
// either edge. Exported for tests.
export function panelLeft(triggerLeft, barWidth, panelWidth, gap = EDGE_GAP_PX) {
  return Math.max(gap, Math.min(triggerLeft, barWidth - panelWidth - gap));
}

// Shared across all header menus: how many are open, and where the last one opened,
// so a menu opening while another is open knows which way the user moved.
let openCount = 0;
let lastTriggerLeft = null;

const isDesktopMouse = (event) =>
  event.pointerType === "mouse" && window.matchMedia(DESKTOP_QUERY).matches;

export function useHoverMenu() {
  const [open, setOpenState] = useState(false);
  const rootRef = useRef(null);
  const panelRef = useRef(null);
  const closeTimer = useRef(null);
  // Hover already opened it: the click that usually follows must not close it again
  const openedByHover = useRef(false);
  const switchDir = useRef("");
  const id = useId();

  const cancelClose = () => clearTimeout(closeTimer.current);

  const setOpen = useCallback(
    (next) => {
      if (next) {
        const left = rootRef.current?.getBoundingClientRect().left ?? null;
        switchDir.current =
          openCount > 0 && left !== null && lastTriggerLeft !== null && left !== lastTriggerLeft
            ? left > lastTriggerLeft ? "right" : "left"
            : "";
        lastTriggerLeft = left;
      }
      setOpenState(next);
      if (next) window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: id }));
      else openedByHover.current = false;
    },
    [id]
  );

  const close = useCallback(() => {
    cancelClose();
    setOpen(false);
  }, [setOpen]);

  // Escape: close and give focus back to the trigger, or it is lost when the panel unmounts
  const closeAndRefocus = useCallback(() => {
    rootRef.current?.querySelector("[aria-expanded]")?.focus();
    close();
  }, [close]);

  useEffect(() => {
    if (!open) return;
    openCount += 1;
    return () => {
      openCount -= 1;
    };
  }, [open]);

  useOutsideClick(open, [rootRef], close);
  useEscapeKey(open, closeAndRefocus);
  useEffect(() => cancelClose, []);

  // Place the panel under its trigger (desktop only; the drawer shows it inline)
  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (open && panel) panel.dataset.switch = switchDir.current;
    const bar = panel?.offsetParent;
    if (!open || !bar || getComputedStyle(panel).position !== "absolute") return;
    const place = () => {
      const triggerLeft = rootRef.current.getBoundingClientRect().left - bar.getBoundingClientRect().left;
      panel.style.left = `${panelLeft(triggerLeft, bar.clientWidth, panel.offsetWidth)}px`;
    };
    place();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(place); // the bar changes width on scroll
    observer.observe(bar);
    return () => observer.disconnect();
  }, [open]);

  // Another header menu opened: close this one
  useEffect(() => {
    if (!open) return;
    const onOtherOpen = (e) => {
      if (e.detail !== id) close();
    };
    window.addEventListener(OPEN_EVENT, onOtherOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOtherOpen);
  }, [open, id, close]);

  const toggle = () => {
    cancelClose();
    if (open && openedByHover.current) {
      openedByHover.current = false;
      return;
    }
    setOpen(!open);
  };

  const onPointerEnter = (event) => {
    if (!isDesktopMouse(event)) return;
    cancelClose();
    if (!open) {
      openedByHover.current = true;
      setOpen(true);
    }
  };

  const onPointerLeave = (event) => {
    if (!isDesktopMouse(event)) return;
    cancelClose();
    // Keyboard focus is inside: don't pull the panel out from under it
    if (rootRef.current?.contains(document.activeElement)) return;
    closeTimer.current = setTimeout(() => setOpen(false), CLOSE_DELAY_MS);
  };

  // Tabbing out of the menu closes it.
  // (relatedTarget is null for a click on a blank part of the panel: stay open.)
  const onBlur = (event) => {
    const next = event.relatedTarget;
    if (next && !event.currentTarget.contains(next)) close();
  };

  return { open, close, toggle, rootRef, panelRef, rootProps: { onPointerEnter, onPointerLeave, onBlur } };
}
