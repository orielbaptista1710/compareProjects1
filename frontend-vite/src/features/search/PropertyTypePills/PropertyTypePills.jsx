import React, { useMemo, useCallback, useState, useRef } from "react";
import { Home, ChevronDown, ChevronUp, Check } from "lucide-react";
import { PROPERTY_TYPE_CONFIG } from "../../../assests/constants/propertyTypeConfig";
import { useOutsideClick } from "../../../hooks/useOutsideClick";
import { useEscapeKey } from "../../../hooks/useEscapeKey";
import "./PropertyTypePills.css";

const PropertyTypePills = ({ valueMap, onChange, emptyLabel = "Property type" }) => {
  const sections = useMemo(() => PROPERTY_TYPE_CONFIG, []);
  const [open, setOpen] = useState(false);
  const [expandedKey, setExpandedKey] = useState(sections[0]?.key);
  const wrapperRef = useRef(null);

  useOutsideClick(open, [wrapperRef], () => setOpen(false));
  useEscapeKey(open, () => setOpen(false));

  const handleToggle = useCallback((target, itemValue, currentValue) => {
    const active = currentValue.includes(itemValue);
    const newValues = active
      ? currentValue.filter((v) => v !== itemValue)
      : [...currentValue, itemValue];
    onChange(target, newValues);
  }, [onChange]);

  const selectedLabels = useMemo(() => {
    const labels = [];
    sections.forEach((section) => {
      const currentValue = Array.isArray(valueMap[section.target]) ? valueMap[section.target] : [];
      section.items.forEach((item) => {
        if (currentValue.includes(item.value)) labels.push(item.label);
      });
    });
    return labels;
  }, [sections, valueMap]);

  // The empty button reads as the field's placeholder. Once it is open or has a
  // value, the caller's label (e.g. "Property type") takes over above it.
  const floated = open || selectedLabels.length > 0;

  const summaryLabel =
    selectedLabels.length === 0
      ? floated ? "Any type" : emptyLabel
      : selectedLabels.length === 1
      ? selectedLabels[0]
      : `${selectedLabels[0]} +${selectedLabels.length - 1}`;

  return (
    <div className="ptp-wrapper" ref={wrapperRef}>
      <button
        type="button"
        className="ptp-trigger"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="true"
        // Keeps "Property type" in the name when the visible text is a value or hint
        aria-label={summaryLabel === "Property type" ? undefined : `Property type: ${summaryLabel}`}
        data-floated={floated || undefined}
      >
        <Home size={18} className="ptp-trigger-icon" aria-hidden="true" />
        <span className="ptp-trigger-label">{summaryLabel}</span>
        {open ? <ChevronUp size={16} className="ptp-trigger-chevron" aria-hidden="true" /> : <ChevronDown size={16} className="ptp-trigger-chevron" aria-hidden="true" />}
      </button>

      {open && (
        <div className="ptp-panel">
          {sections.map((section) => {
            const currentValue = Array.isArray(valueMap[section.target]) ? valueMap[section.target] : [];
            const expanded = expandedKey === section.key;

            return (
              <div key={section.key} className="ptp-section">
                <button
                  type="button"
                  className="ptp-group-label"
                  onClick={() => setExpandedKey(expanded ? null : section.key)}
                  aria-expanded={expanded} 
                >
                  {section.group}
                  {expanded ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
                </button>

                {expanded && (
                  <div className="ptp-pills-row">
                    {section.items.map((item) => {
                      const active = currentValue.includes(item.value);
                      const Icon = item.icon;
                      return (
                        <button
                          key={`${section.target}-${item.value}`}
                          type="button"
                          className={`ptp-pill ${active ? "ptp-pill-active" : ""}`}
                          aria-pressed={active}
                          onClick={() => handleToggle(section.target, item.value, currentValue)}
                        >
                          <span className="ptp-tile-icon" aria-hidden="true">
                            {Icon ? (
                              <Icon className="ptp-icon" size={16} strokeWidth={1.75} />
                            ) : (
                              <span className="ptp-tile-badge">{item.badge}</span>
                            )}
                          </span>
                          <span className="ptp-tile-label">{item.label}</span>
                          {active && (
                            <span className="ptp-tile-check" aria-hidden="true">
                              <Check size={12} strokeWidth={3} />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default React.memo(PropertyTypePills);