// frontend-vite/src/pages/Properties/PropertiesPageComponets/BudgetFilter/BudgetFilter.jsx
import React from "react";
// Shared ₹ formatter (also used by filters.schema.js for the Budget chip text) — using it
// here too instead of a local formatPrice avoids duplicate lakh/crore logic and the
// react-refresh lint error that came from exporting a non-component helper from this file.
import { formatCurrencyShort } from "../../../../utils/formatters";
import SelectMenu from "../../../../shared/SelectMenu/SelectMenu";
import "./BudgetFilter.css";

/**
 * Price ladder in ₹ (shared by both the dropdowns and the slider).
 * index 0        -> no minimum ("Min")
 * last index     -> no maximum ("Max")
 * 5L steps up to 95L, then 25L steps up to 5Cr.
 */
const STEPS = (() => {
  const out = [0];
  for (let v = 500000; v < 10000000; v += 500000) out.push(v);
  for (let v = 10000000; v <= 50000000; v += 2500000) out.push(v);
  out.push(Infinity);
  return out;
})();

const LAST = STEPS.length - 1;
// Edges the sliders may not produce: the minimum can't be the "Max" slot (Infinity)
// and the maximum can't be the "Min" slot (₹0). See setMin / setMax.
const MIN_CEIL = LAST - 1;
const MAX_FLOOR = 1;

const labelFor = (i) =>
  i === 0 ? "Min" : i === LAST ? "Max" : formatCurrencyShort(STEPS[i]);

const LADDER = STEPS.map((_, i) => ({ value: i, label: labelFor(i) }));
const MIN_OPTIONS = LADDER.slice(0, LAST);
const MAX_OPTIONS = LADDER.slice(1);

// price -> ladder index. A price that isn't a ladder step (a shared link, or a
// value read from typed search text such as "under 72 lakh") snaps to the nearest
// step that still covers it: a minimum rounds down, a maximum rounds up. The
// control therefore never shows "Any" while a real limit is applied.
const minIndexOf = (price) => {
  if (price == null) return 0;
  let i = 0;
  while (i + 1 < LAST && STEPS[i + 1] <= price) i += 1;
  return i;
};

const maxIndexOf = (price) => {
  if (price == null) return LAST;
  const i = STEPS.findIndex((step) => step >= price);
  // index 0 is the "Min" slot, which the max dropdown doesn't offer
  return i === -1 ? LAST : Math.max(i, 1);
};

const BudgetFilter = ({ value, onChange, onDone }) => {
  const minIdx = minIndexOf(value?.min);
  const maxIdx = maxIndexOf(value?.max);

  // Emit null when nothing is constrained, so the parent can treat it as "no filter"
  const emit = (lo, hi) => {
    const min = lo === 0 ? null : STEPS[lo];
    const max = hi === LAST ? null : STEPS[hi];
    onChange(min == null && max == null ? null : { min, max });
  };

  // The minimum can't be the last slot (that is "Max", Infinity) and the maximum
  // can't be slot 0 (that is "Min", ₹0): neither dropdown offers them, and the
  // sliders must not produce them either, or the URL gets priceMin=Infinity /
  // priceMax=0 and the list goes empty. Both sliders keep the full 0..LAST range
  // so the thumbs stay aligned with the fill; being controlled, a thumb dragged
  // past the limit snaps back to the nearest allowed step.
  const setMin = (i) => emit(Math.min(i, maxIdx, MIN_CEIL), maxIdx);
  const setMax = (i) => emit(minIdx, Math.max(i, minIdx, MAX_FLOOR));

  const pct = (i) => (i / LAST) * 100;

  return (
    <div className="budget-filter">
      {/* Dropdowns */}
      <div className="bf-selects">
        <SelectMenu
          className="bf-select"
          label="Minimum budget"
          options={MIN_OPTIONS}
          value={minIdx}
          onChange={setMin}
        />

        <span className="bf-to">to</span>

        <SelectMenu
          className="bf-select"
          label="Maximum budget"
          options={MAX_OPTIONS}
          value={maxIdx}
          onChange={setMax}
        />
      </div>

      {/* Dual slider — two native ranges stacked on one track */}
      <div className="bf-slider">
        <div className="bf-track" />
        <div
          className="bf-track-fill"
          style={{ left: `${pct(minIdx)}%`, right: `${100 - pct(maxIdx)}%` }}
        />
        <input
          type="range"
          className="bf-range bf-range--min"
          min={0}
          max={LAST}
          step={1}
          value={minIdx}
          onChange={(e) => setMin(Number(e.target.value))}
          aria-label="Minimum budget slider"
        />
        <input
          type="range"
          className="bf-range bf-range--max"
          min={0}
          max={LAST}
          step={1}
          value={maxIdx}
          onChange={(e) => setMax(Number(e.target.value))}
          aria-label="Maximum budget slider"
        />
      </div>

      <div className="bf-footer">
        <span className="bf-readout">
          {minIdx === 0 && maxIdx === LAST
            ? "Any budget"
            : `${labelFor(minIdx)} – ${labelFor(maxIdx)}`}
        </span>
        {onDone && (
          <button type="button" className="bf-done" onClick={onDone}>
            Done
          </button>
        )}
      </div>
    </div>
  );
};

export default React.memo(BudgetFilter);