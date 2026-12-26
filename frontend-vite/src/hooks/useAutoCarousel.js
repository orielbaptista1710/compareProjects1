// Endless one-row carousel that moves by itself. Used by the Home "Handpicked
// projects" cards and the "Browse by property type" street.
// `items` must keep the same reference between renders. Put `sectionRef` on the
// whole block, and `trackRef` plus `handleTouch` on the scrolling row.
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

const SLIDE_EVERY_MS = 3000;
const SLIDE_MS = 900;

const prefersReducedMotion = () =>
  Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

export default function useAutoCarousel(items) {
  // Endless one-row carousel. `offset` is the item shown first: before each
  // slide the cards already passed move to the end, so it never has to rewind.
  const sectionRef = useRef(null);
  const trackRef = useRef(null);
  const frame = useRef(0);
  const lastTouched = useRef(-Infinity);
  const [offset, setOffset] = useState(0);
  const [overflows, setOverflows] = useState(false);
  const [playing, setPlaying] = useState(() => !prefersReducedMotion());

  const count = items.length;
  const ordered = items.map((_, i) => items[(i + offset) % count]);

  const checkOverflow = useCallback(() => {
    const el = trackRef.current;
    if (el) setOverflows(el.scrollWidth > el.clientWidth + 1);
  }, []);

  useEffect(() => {
    checkOverflow();
    window.addEventListener("resize", checkOverflow);
    return () => window.removeEventListener("resize", checkOverflow);
  }, [checkOverflow, items]);

  const stopSlide = useCallback(() => {
    cancelAnimationFrame(frame.current);
    if (trackRef.current) trackRef.current.style.scrollSnapType = "";
  }, []);

  useEffect(() => stopSlide, [stopSlide]);

  // Slide by one card: 1 = next, -1 = previous
  const slide = useCallback((direction) => {
    const el = trackRef.current;
    if (!el || count < 2) return;
    cancelAnimationFrame(frame.current);
    el.style.scrollSnapType = "none"; // snapping fights the frame-by-frame scroll

    const step = el.children[1].offsetLeft - el.children[0].offsetLeft || 1;
    const passed = Math.floor(el.scrollLeft / step + 0.01);
    const rest = Math.max(0, el.scrollLeft - passed * step);
    const back = direction < 0 ? 1 : 0;
    flushSync(() => setOffset((o) => (((o + passed - back) % count) + count) % count));

    const from = rest + back * step;
    const to = (Math.round(rest / step) + (back ? 0 : 1)) * step;
    el.scrollLeft = from;
    if (prefersReducedMotion()) {
      el.scrollLeft = to;
      stopSlide();
      return;
    }

    let start;
    const tick = (now) => {
      start ??= now;
      const t = Math.min((now - start) / SLIDE_MS, 1);
      const eased = (1 - Math.cos(Math.PI * t)) / 2;
      el.scrollLeft = from + (to - from) * eased;
      if (t < 1) frame.current = requestAnimationFrame(tick);
      else stopSlide();
    };
    frame.current = requestAnimationFrame(tick);
  }, [count, stopSlide]);

  // Move on by itself, except while someone is using or can't see the section
  useEffect(() => {
    if (!playing || !overflows) return undefined;
    const timer = setInterval(() => {
      const section = sectionRef.current;
      if (!section || document.hidden) return;
      const { top, bottom } = section.getBoundingClientRect();
      const offScreen = bottom < 0 || top > window.innerHeight;
      const hovered = window.matchMedia("(hover: hover)").matches && section.matches(":hover");
      const justTouched = performance.now() - lastTouched.current < SLIDE_EVERY_MS;
      if (offScreen || hovered || justTouched || section.querySelector(":focus-visible")) return;
      slide(1);
    }, SLIDE_EVERY_MS);
    return () => clearInterval(timer);
  }, [playing, overflows, slide]);

  const handleTouch = (e) => {
    lastTouched.current = e.timeStamp;
    stopSlide();
  };

  return { sectionRef, trackRef, ordered, overflows, playing, setPlaying, slide, handleTouch };
}
