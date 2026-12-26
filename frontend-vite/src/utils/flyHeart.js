// Saving a property, like a coin credited to a wallet: a heart pops up out of
// the clicked button, then gets pulled into the navbar heart (the menu button on
// phones, where the navbar heart is inside the drawer).
// Returns a promise that resolves when it lands, or null when nothing flies
// (no button, no visible target, or the visitor turned motion off).
const FLIGHT_MS = 850;
const POP_PX = 48; // how far it rises above the button first

export const isOnScreen = (el) => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.left >= 0 && r.right <= window.innerWidth && r.bottom > 0;
};

const centre = (el) => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

const at = (x, y, scale) => `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${scale})`;

export default function flyHeart(button) {
  if (!button?.animate || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return null;
  const target = [...document.querySelectorAll("[data-heart-target]")].find(isOnScreen);
  if (!target) return null;

  const from = centre(button.querySelector("svg") ?? button);
  const to = centre(target);

  const heart = document.createElement("span");
  heart.className = "flying-heart"; // Header.css
  heart.setAttribute("aria-hidden", "true");
  heart.innerHTML =
    '<svg viewBox="0 0 24 24"><path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/></svg>';
  document.body.appendChild(heart);
  const flight = heart.animate(
    [
      { transform: at(from.x, from.y, 0.4), easing: "cubic-bezier(0, 0, 0.2, 1)" },
      { transform: at(from.x, from.y - POP_PX, 1.5), offset: 0.4, easing: "cubic-bezier(0.5, 0, 0.8, 0.6)" }, // speeds up, as if pulled in
      { transform: at(to.x, to.y, 0.6) },
    ],
    { duration: FLIGHT_MS, fill: "both" }
  );

  // The timer is only a fallback: in a background tab the animation never finishes
  const fallback = new Promise((resolve) => setTimeout(resolve, FLIGHT_MS + 1000));
  return Promise.race([flight.finished, fallback]).then(() => {
    heart.remove();
    target.animate([1, 1.25, 1].map((scale) => ({ transform: `scale(${scale})` })), 300);
  });
}
