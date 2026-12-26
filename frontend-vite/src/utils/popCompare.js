import { isOnScreen } from "./flyHeart";

// Something was added to compare: one small pop of the navbar compare button
// (the menu button on phones, where it is inside the drawer).
export default function popCompare() {
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const target = [...document.querySelectorAll("[data-compare-target]")].find(isOnScreen);
  target?.animate?.(
    [1, 1.15, 1].map((scale) => ({ transform: `scale(${scale})` })),
    { duration: 350, easing: "ease-out" }
  );
}
