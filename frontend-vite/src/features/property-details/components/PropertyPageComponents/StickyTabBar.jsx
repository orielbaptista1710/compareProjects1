// Section tabs of the property page: a pill slides to the section on screen.
// The active tab lives here, so scrolling re-renders only the bar, not the page.
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

// `sectionRefs.current[tab.id]` is the section element of each tab.
const StickyTabBar = React.memo(({ tabs, sectionRefs }) => {
  const [activeTab, setActiveTab] = useState(tabs[0]?.id);
  const containerRef = useRef(null);
  const barRef = useRef(null);
  const pillRef = useRef(null);
  const jumpTimer = useRef(null); // set while a click is scrolling the page

  // Where a section must start to sit just below the stuck tab bar.
  const readOffset = useCallback(() => {
    const el = containerRef.current;
    return parseFloat(getComputedStyle(el).top) + el.offsetHeight + 16;
  }, []);

  // Slide the pill behind the active tab (CSS animates it), and keep that tab
  // in view when the bar itself scrolls sideways.
  useLayoutEffect(() => {
    const bar = barRef.current;
    const btn = bar.querySelector('.pp-tab-btn--active');
    if (!btn) return undefined;

    const place = () => {
      pillRef.current.style.width = `${btn.offsetWidth}px`;
      pillRef.current.style.transform = `translateX(${btn.offsetLeft}px)`;
    };
    place();
    bar.scrollTo?.({ left: btn.offsetLeft - (bar.clientWidth - btn.offsetWidth) / 2, behavior: 'smooth' });

    // Tab widths change when the web font loads or the screen is resized
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(place);
    observer.observe(btn);
    return () => observer.disconnect();
  }, [activeTab, tabs]);

  useEffect(() => {
    const onScroll = () => {
      // Scrolling to a clicked section passes the others; don't light them up
      if (jumpTimer.current) return;
      const line = readOffset() + 12;
      let current = tabs[0]?.id;
      tabs.forEach(({ id }) => {
        const el = sectionRefs.current[id];
        if (el && el.getBoundingClientRect().top <= line) current = id;
      });
      setActiveTab(current);
    };
    const endJump = () => {
      clearTimeout(jumpTimer.current);
      jumpTimer.current = null;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('scrollend', endJump);
    return () => {
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('scrollend', endJump);
      endJump();
    };
  }, [tabs, sectionRefs, readOffset]);

  const jumpTo = (id) => {
    const el = sectionRefs.current[id];
    if (!el) return;
    clearTimeout(jumpTimer.current);
    // Fallback: no scrollend when already there, or in older browsers
    jumpTimer.current = setTimeout(() => { jumpTimer.current = null; }, 1200);
    setActiveTab(id);
    window.scrollTo({
      top: el.getBoundingClientRect().top + window.scrollY - readOffset(),
      behavior: 'smooth',
    });
  };

  return (
    <div className="pp-tab-container" ref={containerRef}>
      <nav className="pp-tab-bar" ref={barRef} aria-label="Page sections">
        <span className="pp-tab-pill" ref={pillRef} aria-hidden="true" />
        {tabs.map((t) => (
          <button
            key={t.id}
            className={`pp-tab-btn${activeTab === t.id ? ' pp-tab-btn--active' : ''}`}
            type="button"
            aria-current={activeTab === t.id ? 'true' : undefined}
            onClick={() => jumpTo(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  );
});

StickyTabBar.displayName = 'StickyTabBar';

export default StickyTabBar;
