// Selected properties, shown between the cards on the Properties page.
import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Eye, Plus, X } from "lucide-react";
import ComparePanel from "../ComparePanel/ComparePanel";
import { MAX_COMPARE } from "../../../../hooks/useCompareList";
import { formatCurrencyShort } from "../../../../utils/formatters";
import { getOptimizedPropertyImage } from "../../../../utils/propertyHelpers";
import "./CompareTray.css";

const CompareTray = ({ compareList = [], removeFromCompare }) => {
  const [openPreview, setOpenPreview] = useState(false);
  const navigate = useNavigate();
  const properties = compareList.filter(Boolean);

  if (!properties.length) return null;

  return (
    <>
      <section className="compare-tray" aria-label="Selected for compare">
        <div className="compare-tray-layout">
          <ul className="compare-tray-items">
            {properties.map((property) => {
              const title = property.title || "Untitled";
              const place = property.locality || property.city;
              return (
                <li key={property._id} className="compare-slot">
                  <Link to="/compare" className="compare-slot-link" title={title}>
                    <img
                      src={getOptimizedPropertyImage(property, { width: 120, height: 120 })}
                      alt=""
                      className="compare-slot-image"
                    />
                    <span className="compare-slot-info">
                      <span className="compare-slot-title">{title}</span>
                      <span className="compare-slot-meta">
                        <strong>{formatCurrencyShort(property.price)}</strong>
                        {place && ` · ${place}`}
                      </span>
                    </span>
                  </Link>
                  <button
                    type="button"
                    className="compare-slot-remove"
                    aria-label={`Remove ${title} from compare`}
                    onClick={() => removeFromCompare(property._id)}
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
            {Array.from({ length: Math.max(0, MAX_COMPARE - properties.length) }, (_, i) => (
              <li key={`empty-${i}`} className="compare-slot--empty" aria-hidden="true">
                <Plus size={16} />
              </li>
            ))}
          </ul>

          <div className="compare-tray-actions">
            <button type="button" className="compare-preview-btn" onClick={() => setOpenPreview(true)}>
              <Eye size={16} aria-hidden="true" />
              Preview
            </button>
            <button type="button" className="compare-page-btn" onClick={() => navigate("/compare")}>
              Compare <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {openPreview && (
        <ComparePanel
          compareList={compareList}
          onClose={() => setOpenPreview(false)}
          removeFromCompare={removeFromCompare}
        />
      )}
    </>
  );
};

export default React.memo(CompareTray);
