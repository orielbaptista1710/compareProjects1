// Quick preview of the selected properties, opened from CompareTray.
import React, { useCallback, useMemo, useRef } from "react";
import { ArrowRight, Check, Crown, X } from "lucide-react";
import { Link } from "react-router-dom";

import { useOutsideClick } from "../../../../hooks/useOutsideClick";
import { useEscapeKey } from "../../../../hooks/useEscapeKey";
import { bhkLabel, formatCurrencyShort } from "../../../../utils/formatters";
import { getOptimizedPropertyImage, getPropertyLocation } from "../../../../utils/propertyHelpers";
import { buildQuickLook } from "../../../../features/customer-dashboard/CustomerProfileDashComponents/tabs/compareQuickLook";
import "./ComparePanel.css";

const bhkAndArea = (p) =>
  [bhkLabel(p.bhk, p.propertyType), p.area?.value && `${p.area.value} ${p.area.unit || "sq.ft"}`]
    .filter(Boolean)
    .join(" · ");

// `best` names the buildQuickLook row that decides the green pill.
const ROWS = [
  { label: "Price", best: "price", className: "compare-preview-cell--price", render: (p) => formatCurrencyShort(p.price) },
  { label: "Location", render: getPropertyLocation },
  { label: "BHK / Area", best: "area", render: bhkAndArea },
  { label: "Status", best: "possession", render: (p) => p.possessionStatus },
  {
    label: "RERA",
    render: (p) =>
      p.reraApproved ? (
        <span className="compare-preview-approved"><Check size={14} strokeWidth={2.5} aria-hidden="true" /> Approved</span>
      ) : (
        <span className="compare-preview-muted">Not listed</span>
      ),
  },
  { label: "Amenities", render: (p) => p.amenities?.slice(0, 3).join(", ") },
];

const ComparePanel = ({
  compareList = [],
  onClose = () => {},
  removeFromCompare = () => {},
}) => {
  const panelRef = useRef(null);
  const columns = useMemo(() => compareList.filter(Boolean), [compareList]);
  const quickLook = useMemo(
    () => Object.fromEntries(buildQuickLook(columns).map((row) => [row.id, row.cells])),
    [columns]
  );

  useOutsideClick(true, [panelRef], onClose);
  useEscapeKey(true, onClose);

  const handleRemove = useCallback(
    (id) => {
      removeFromCompare(id);
      if (columns.length <= 1) onClose();
    },
    [removeFromCompare, columns.length, onClose]
  );

  if (!columns.length) return null;

  return (
    <div className="compare-preview-backdrop" role="dialog" aria-modal="true" aria-label="Compare properties">
      <div className="compare-preview-panel" ref={panelRef} style={{ "--compare-preview-cols": columns.length }}>
        <div className="compare-preview-header">
          <h2 className="compare-preview-title">
            Comparing {columns.length} {columns.length === 1 ? "property" : "properties"}
          </h2>
          <button type="button" className="compare-preview-close" onClick={onClose} aria-label="Close comparison panel">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="compare-preview-body">
          <table className="compare-preview-table">
            <thead>
              <tr>
                <td className="compare-preview-label-col" />
                {columns.map((p) => {
                  const title = p.title || "Untitled";
                  return (
                    <th key={p._id} className="compare-preview-prop" scope="col">
                      <div className="compare-preview-card">
                        <Link to={`/property/${p._id}`} className="compare-preview-card-link" aria-label={`View ${title}`}>
                          <img
                            src={getOptimizedPropertyImage(p, { width: 480, height: 240 })}
                            alt=""
                            className="compare-preview-thumb"
                          />
                          <span className="compare-preview-prop-title">{title}</span>
                          {p.propertyType && <span className="compare-preview-prop-type">{p.propertyType}</span>}
                        </Link>
                        <button
                          type="button"
                          className="compare-preview-remove"
                          onClick={() => handleRemove(p._id)}
                          aria-label={`Remove ${title}`}
                        >
                          <X size={14} aria-hidden="true" />
                        </button>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {ROWS.map(({ label, best, className = "", render }) => (
                <tr key={label}>
                  <th className="compare-preview-row-label" scope="row">{label}</th>
                  {columns.map((p, i) => {
                    const value = render(p) || "—";
                    return (
                      <td key={p._id} className={`compare-preview-cell ${className}`}>
                        {quickLook[best]?.[i].best ? (
                          <span className="compare-preview-best">
                            {value} <Crown size={14} role="img" aria-label="Best" />
                          </span>
                        ) : (
                          value
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="compare-preview-footer">
          <Link to="/compare" className="compare-preview-cta">
            Full comparison <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
};

export default React.memo(ComparePanel);
