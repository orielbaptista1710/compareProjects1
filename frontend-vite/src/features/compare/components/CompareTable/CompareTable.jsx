import { memo, useEffect, useMemo, useRef } from "react";
import { Check, Crown, ExternalLink } from "lucide-react";
import { getBestPick } from "../../../../utils/compareScoring";
import HeaderCard from "../HeaderCard/HeaderCard";
import CompareStickyHeader from "../CompareStickyHeader/CompareStickyHeader";
import "./CompareTable.css";

const isHttpUrl = (value) => /^https?:\/\//i.test(value);

const Cell = ({ kind, value }) => {
  if (kind === "check") {
    return value ? (
      <span className="ct-yes">
        <Check size={14} strokeWidth={2.5} aria-hidden="true" /> Yes
      </span>
    ) : (
      <span className="ct-na" aria-label="Not specified">—</span>
    );
  }
  if (kind === "link") {
    return isHttpUrl(value) ? (
      <a href={value} target="_blank" rel="noopener noreferrer" className="ct-link">
        View on map <ExternalLink size={12} strokeWidth={1.5} aria-hidden="true" />
      </a>
    ) : (
      <span className="ct-na">—</span>
    );
  }
  return value;
};

// The best value in a row sits in a green pill with a crown.
const Value = ({ best, children }) =>
  best ? (
    <span className="ct-best">
      {children} <Crown size={16} strokeWidth={2} role="img" aria-label="Best" />
    </span>
  ) : (
    children
  );

// Blank cells under the empty-slot columns (hidden on phones by CSS).
const SlotCells = ({ count }) =>
  Array.from({ length: count }, (_, i) => <td key={`slot-${i}`} className="ct-slot" aria-hidden="true" />);

// Separately memoised so suggestions loading into the slot cards, or the
// "Only differences" switch, never re-render the (much larger) body.
const TableBody = memo(function TableBody({ properties, sections, slotCount }) {
  const cols = properties.length;
  return sections.map((section) => {
    const diffs = section.rows.filter((row) => row.isDiff).length;
    return (
      <tbody
        key={section.id}
        id={`compare-${section.id}`}
        className={section.hasDiff ? "ct-section has-diff" : "ct-section"}
      >
        <tr className="ct-section__head">
          <th scope="rowgroup" colSpan={section.counts ? 1 : cols + 1}>
            {section.title}
            {diffs > 0 && (
              <span className="ct-diffs" aria-hidden="true">
                {diffs} {diffs === 1 ? "difference" : "differences"}
              </span>
            )}
            {/* `hidden` by default; CSS reveals it only in "Only differences" mode */}
            {!section.hasDiff && <span className="ct-same" hidden>All the same</span>}
          </th>
          {section.counts?.map((count, i) => (
            <td key={properties[i]._id} className="ct-count">
              <Value best={section.bestCounts[i]}>{`${count} / ${section.total}`}</Value>
            </td>
          ))}
          <SlotCells count={slotCount} />
        </tr>
        {section.rows.map((row) => (
          <tr key={row.id} className={row.isDiff ? "ct-row is-diff" : "ct-row"}>
            <th scope="row">{row.label}</th>
            {row.cells.map((value, i) => (
              <td key={properties[i]._id}>
                <Value best={row.best?.[i]}>
                  <Cell kind={row.kind} value={value} />
                </Value>
              </td>
            ))}
            <SlotCells count={slotCount} />
          </tr>
        ))}
      </tbody>
    );
  });
});

// `sections` comes from buildCompareModel and `slots` (one node per empty
// slot) from the page. The cards row is its own scroller so the sticky
// `toolbar` (section links) can sit between it and the table.
const CompareTable = memo(function CompareTable({ properties, sections, slots = [], toolbar, onRemove, onView }) {
  const scrollRef = useRef(null);
  const cardsRef = useRef(null);
  const used = properties.length;
  const bestId = useMemo(() => getBestPick(properties)?._id, [properties]);

  // Keep the cards above their columns when either one is scrolled sideways.
  // Setting an equal scrollLeft fires no event, so the two can't loop.
  useEffect(() => {
    const cards = cardsRef.current;
    const table = scrollRef.current;
    const follow = (from, to) => () => {
      to.scrollLeft = from.scrollLeft;
    };
    const toTable = follow(cards, table);
    const toCards = follow(table, cards);
    cards.addEventListener("scroll", toTable, { passive: true });
    table.addEventListener("scroll", toCards, { passive: true });
    return () => {
      cards.removeEventListener("scroll", toTable);
      table.removeEventListener("scroll", toCards);
    };
  }, []);

  return (
    <div
      className="ct-wrap"
      style={{ "--cols-filled": used, "--slots": slots.length }}
    >
      <div className="ct-cards" ref={cardsRef}>
        <div className="ct-cards__row">
          <div className="ct-corner">
            {slots.length > 0 && (
              <p className="ct-corner__slots">
                <strong>{used}</strong> of {used + slots.length} slots used
              </p>
            )}
          </div>
          {properties.map((p) => (
            <div key={p._id} className="ct-card">
              <HeaderCard property={p} isBest={p._id === bestId} onRemove={onRemove} onView={onView} />
            </div>
          ))}
          {slots.map((slot, i) => (
            <div key={`slot-${i}`} className="ct-card ct-slot">
              {slot}
            </div>
          ))}
        </div>
      </div>

      {toolbar}

      <CompareStickyHeader
        properties={properties}
        bestId={bestId}
        slotCount={slots.length}
        scrollRef={scrollRef}
        headRef={cardsRef}
      />

      <div className="ct-scroll" ref={scrollRef}>
        <table className="ct">
          <colgroup>
            <col className="ct-col-label" />
            {properties.map((p) => <col key={p._id} />)}
            {slots.map((_, i) => <col key={`slot-${i}`} className="ct-col-slot ct-slot" />)}
          </colgroup>

          {/* Column names for screen readers; the cards above show them visually */}
          <thead className="ct-names">
            <tr>
              <td />
              {properties.map((p) => (
                <th key={p._id} scope="col">
                  <span>{p.title || "Untitled"}</span>
                </th>
              ))}
              <SlotCells count={slots.length} />
            </tr>
          </thead>

          <TableBody properties={properties} sections={sections} slotCount={slots.length} />
        </table>
      </div>
    </div>
  );
});

export default CompareTable;
