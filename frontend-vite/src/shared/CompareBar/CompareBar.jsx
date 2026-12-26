//frontend-vite/src/pages/Home/HomePageComponents/CompareBar.jsx
import React, { useCallback, useEffect, useRef } from "react";
import { ArrowRight, Building2, Trash2, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import "./CompareBar.css";

import { formatCurrencyShort } from "../../utils/formatters";
import { getPropertyImage } from "../../utils/propertyHelpers";
import { MAX_COMPARE } from "../../hooks/useCompareList";

const CompareBar = ({ compareList, removeFromCompare, setCompareList, isOpen, onClose }) => {
  const navigate = useNavigate();

  const clearAll = useCallback(() => setCompareList([]), [setCompareList]);
  // Close the bar too, so it doesn't sit over the compare page
  const goToComparePage = () => {
    navigate("/compare");
    onClose?.();
  };

  const visible = isOpen && compareList.length > 0;
  const wrapperRef = useRef(null);

  // The bar is fixed to the bottom of the screen, so publish its height as
  // --compare-bar-height; CompareBar.css pads the page by that much so the bar
  // never covers the last of the content.
  useEffect(() => {
    const el = wrapperRef.current;
    if (!visible || !el) return undefined;
    const root = document.documentElement;
    const publish = () => root.style.setProperty("--compare-bar-height", `${el.offsetHeight}px`);
    publish();
    let observer;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(publish);
      observer.observe(el);
    }
    return () => {
      observer?.disconnect();
      root.style.removeProperty("--compare-bar-height");
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <section className="cbar-wrapper" ref={wrapperRef} aria-label="Selected for compare">
      <div className="cbar">
        <ul className="cbar-slots">
          {compareList.map((property) => (
            <li key={property._id} className="cbar-slot">
              <img src={getPropertyImage(property)} alt={property.title} className="cbar-image" />
              <div className="cbar-info">
                <p className="cbar-title" title={property.title}>{property.title}</p>
                <p className="cbar-price">{formatCurrencyShort(property.price)}</p>
              </div>
              <button
                type="button"
                className="cbar-icon-btn"
                onClick={() => removeFromCompare(property._id)}
                aria-label={`Remove ${property.title} from compare`}
              >
                <X size={14} aria-hidden="true" />
              </button>
            </li>
          ))}
          {Array.from({ length: Math.max(0, MAX_COMPARE - compareList.length) }, (_, i) => (
            <li key={`empty-${i}`} className="cbar-slot cbar-slot--empty" aria-hidden="true">
              <Building2 size={20} strokeWidth={1.5} />
            </li>
          ))}
        </ul>

        <div className="cbar-status">
          <span className="cbar-count">{compareList.length} of {MAX_COMPARE} selected</span>
          <button type="button" className="cbar-clear" onClick={clearAll}>
            <Trash2 size={14} aria-hidden="true" />
            Clear all
          </button>
        </div>
        <button type="button" className="cbar-compare" onClick={goToComparePage}>
          <span>Compare<span className="cbar-compare-now"> Now</span></span>
          <ArrowRight size={16} aria-hidden="true" />
        </button>
        <button type="button" className="cbar-icon-btn cbar-close" onClick={onClose} aria-label="Hide compare bar">
          <X size={18} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
};

export default React.memo(CompareBar);