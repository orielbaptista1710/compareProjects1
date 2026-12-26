// Right-side drawer with a home-loan EMI calculator. Lazy-loaded by HomeLoanBanner;
// mounted only while open. Esc, the backdrop and the close button close it.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { ArrowRight, Calculator, X } from "lucide-react";
import { useEscapeKey } from "../../../hooks/useEscapeKey";
import { EMI_DEFAULTS, monthlyEmi, yearlySchedule } from "../../../utils/emi";
import "./EmiCalculatorDrawer.css";

const AVODAH_LOANS_URL = "/apnaloan";

// Must match the exit animation length in EmiCalculatorDrawer.css (--dur-medium).
const CLOSE_MS = 300;

const TABS = [
  { id: "calc", label: "Calculator" },
  { id: "years", label: "Year by year" },
];

const LIMITS = {
  amount: { min: 100000, max: 50000000, step: 50000 },
  rate: { min: 5, max: 20, step: 0.05 },
  years: { min: 1, max: 30, step: 1 },
  months: { min: 12, max: 360, step: 1 },
};

const DEFAULTS = {
  amount: String(EMI_DEFAULTS.amount),
  rate: String(EMI_DEFAULTS.rate),
  tenure: String(EMI_DEFAULTS.years),
  unit: "years",
};

const clamp = (v, { min, max }) => Math.min(Math.max(Number(v) || min, min), max);
const inr = (n) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const compactInr = (n) =>
  n >= 10000000 ? `₹${+(n / 10000000).toFixed(2)} Cr` : `₹${+(n / 100000).toFixed(2)} L`;
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
// "₹50 lakh", "₹1.25 crore": the typed amount in words, so long numbers are easy to check.
const amountInWords = (n) =>
  n >= 10000000
    ? `₹${+(n / 10000000).toFixed(2)} crore`
    : n >= 100000
      ? `₹${+(n / 100000).toFixed(2)} lakh`
      : inr(n);

// One input: label (+ optional control), number box with a unit, hint, and a slider.
function Field({ id, label, unit, value, limits, onChange, minLabel, maxLabel, hint, control }) {
  const current = clamp(value, limits);
  const fill = ((current - limits.min) / (limits.max - limits.min)) * 100;
  return (
    <div className="emi-drawer__field">
      <div className="emi-drawer__field-head">
        <label htmlFor={id}>{label}</label>
        {control}
      </div>
      <div className="emi-drawer__input">
        {unit === "₹" && <span className="emi-drawer__unit-sign">₹</span>}
        <input
          id={id}
          type="number"
          inputMode="decimal"
          min={limits.min}
          max={limits.max}
          step={limits.step}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => onChange(String(current))}
        />
        {unit !== "₹" && <span className="emi-drawer__unit-sign">{unit}</span>}
        {hint && <span className="emi-drawer__hint">{hint}</span>}
      </div>
      <input
        type="range"
        className="emi-drawer__range"
        aria-label={`${label} slider`}
        min={limits.min}
        max={limits.max}
        step={limits.step}
        value={current}
        onChange={(e) => onChange(e.target.value)}
        style={{ backgroundSize: `${fill}% 100%` }}
      />
      <div className="emi-drawer__range-ends" aria-hidden="true">
        <span>{minLabel}</span>
        <span>{maxLabel}</span>
      </div>
    </div>
  );
}

export default function EmiCalculatorDrawer({ onClose, initialAmount = DEFAULTS.amount }) {
  const [amount, setAmount] = useState(String(initialAmount));
  const [rate, setRate] = useState(DEFAULTS.rate);
  const [tenure, setTenure] = useState(DEFAULTS.tenure);
  const [unit, setUnit] = useState(DEFAULTS.unit);
  const [tab, setTab] = useState("calc");
  const [closing, setClosing] = useState(false);
  const tabIndex = TABS.findIndex((t) => t.id === tab);
  const bodyRef = useRef(null);
  const selectTab = (id) => {
    setTab(id);
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  };
  const closeRef = useRef(null);
  const closeTimer = useRef(null);
  const tabRefs = useRef({});

  // Play the exit animation, then unmount. Skipped when the user prefers reduced motion.
  const requestClose = useCallback(() => {
    if (closeTimer.current) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    setClosing(true);
    closeTimer.current = setTimeout(onClose, reduce ? 0 : CLOSE_MS);
  }, [onClose]);
  useEffect(() => () => clearTimeout(closeTimer.current), []);

  useEscapeKey(true, requestClose);

  // Left/right arrows move between tabs (WAI-ARIA tabs pattern).
  const onTabKey = (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const next = TABS[(tabIndex + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length].id;
    selectTab(next);
    tabRefs.current[next]?.focus();
  };

  // Lock page scroll, focus the close button, give focus back on close.
  useEffect(() => {
    const opener = document.activeElement;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = "";
      opener?.focus?.();
    };
  }, []);

  const tenureLimits = LIMITS[unit];
  const principal = clamp(amount, LIMITS.amount);
  const annualRate = clamp(rate, LIMITS.rate);
  const months = unit === "years" ? clamp(tenure, tenureLimits) * 12 : clamp(tenure, tenureLimits);

  const result = useMemo(() => {
    const emi = monthlyEmi(principal, annualRate, months);
    const total = emi * months;
    return {
      emi,
      total,
      interest: total - principal,
      principalShare: (principal / total) * 100,
      schedule: yearlySchedule(principal, annualRate, months),
    };
  }, [principal, annualRate, months]);

  const switchUnit = (next) => {
    if (next === unit) return;
    // Keep the same length of time when switching between years and months.
    setTenure(String(next === "months" ? months : Math.max(1, Math.round(months / 12))));
    setUnit(next);
  };

  const reset = () => {
    setAmount(DEFAULTS.amount);
    setRate(DEFAULTS.rate);
    setTenure(DEFAULTS.tenure);
    setUnit(DEFAULTS.unit);
  };

  return createPortal(
    <div className={`emi-drawer${closing ? " is-closing" : ""}`}>
      <div className="emi-drawer__backdrop" onClick={requestClose} aria-hidden="true" />
      <aside
        className="emi-drawer__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="emi-drawer-title"
      >
        <header className="emi-drawer__head">
          <span className="emi-drawer__icon" aria-hidden="true">
            <Calculator size={20} />
          </span>
          <div className="emi-drawer__head-text">
            <h2 id="emi-drawer-title">EMI calculator</h2>
            <div className="emi-drawer__chips">
              <span>Free</span>
              <span>No sign-up</span>
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="emi-drawer__close"
            onClick={requestClose}
            aria-label="Close EMI calculator"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <div className="emi-drawer__tabs" role="tablist" aria-label="EMI calculator views" onKeyDown={onTabKey}>
          {TABS.map((t) => (
            <button
              key={t.id}
              ref={(el) => (tabRefs.current[t.id] = el)}
              type="button"
              role="tab"
              id={`emi-tab-${t.id}`}
              aria-controls={`emi-panel-${t.id}`}
              aria-selected={tab === t.id}
              tabIndex={tab === t.id ? 0 : -1}
              className={tab === t.id ? "is-active" : ""}
              onClick={() => selectTab(t.id)}
            >
              {t.label}
            </button>
          ))}
          <span
            className="emi-drawer__tab-indicator"
            aria-hidden="true"
            style={{ transform: `translateX(calc(${tabIndex} * (100% + var(--space-1))))` }}
          />
        </div>

        <div className="emi-drawer__body" ref={bodyRef}>
          {tab === "calc" ? (
          <div role="tabpanel" id="emi-panel-calc" aria-labelledby="emi-tab-calc" className="emi-drawer__panel-body is-from-left">
          <section className="emi-drawer__summary" aria-live="polite">
            <p className="emi-drawer__summary-label">Your monthly EMI</p>
            <p className="emi-drawer__summary-value">{inr(result.emi)}</p>
            <p className="emi-drawer__summary-meta">
              {amountInWords(principal)} for {plural(unit === "years" ? months / 12 : months, unit === "years" ? "year" : "month")} at {annualRate}% a year
            </p>

            <div className="emi-drawer__split" aria-hidden="true">
              <span style={{ width: `${result.principalShare}%` }} />
            </div>
            <dl className="emi-drawer__legend">
              <div>
                <dt><i className="is-principal" />Principal</dt>
                <dd>{inr(principal)}</dd>
              </div>
              <div>
                <dt><i className="is-interest" />Interest</dt>
                <dd>{inr(result.interest)}</dd>
              </div>
            </dl>
            <div className="emi-drawer__total">
              <span>Total amount payable</span>
              <strong>{inr(result.total)}</strong>
            </div>
          </section>

          <section className="emi-drawer__section">
            <h3 className="emi-drawer__heading">Loan details</h3>
            <Field
              id="emi-amount"
              label="Loan amount"
              unit="₹"
              value={amount}
              limits={LIMITS.amount}
              onChange={setAmount}
              minLabel="₹1 L"
              maxLabel="₹5 Cr"
              hint={amountInWords(principal)}
            />
            <Field
              id="emi-rate"
              label="Interest rate"
              unit="% p.a."
              value={rate}
              limits={LIMITS.rate}
              onChange={setRate}
              minLabel="5%"
              maxLabel="20%"
            />
            <Field
              id="emi-tenure"
              label="Loan tenure"
              unit={unit === "years" ? "years" : "months"}
              value={tenure}
              limits={tenureLimits}
              onChange={setTenure}
              minLabel={unit === "years" ? "1 yr" : "12 mo"}
              maxLabel={unit === "years" ? "30 yrs" : "360 mo"}
              control={
                <div className="emi-drawer__switch" role="group" aria-label="Tenure in">
                  {["years", "months"].map((u) => (
                    <button
                      key={u}
                      type="button"
                      aria-pressed={unit === u}
                      className={unit === u ? "is-active" : ""}
                      onClick={() => switchUnit(u)}
                    >
                      {u === "years" ? "Years" : "Months"}
                    </button>
                  ))}
                  <span
                    className="emi-drawer__switch-indicator"
                    aria-hidden="true"
                    style={{ transform: `translateX(${unit === "years" ? 0 : 100}%)` }}
                  />
                </div>
              }
            />
          </section>

          <p className="emi-drawer__note">
            <strong>Estimate only.</strong> Your actual rate and EMI depend on the lender and your credit profile.
          </p>
          </div>
          ) : (
          <div role="tabpanel" id="emi-panel-years" aria-labelledby="emi-tab-years" className="emi-drawer__panel-body is-from-right">
            <div className="emi-drawer__years-intro">
              <h3 className="emi-drawer__heading">How your loan is repaid</h3>
              <p>
                {inr(result.emi)} a month for {plural(unit === "years" ? months / 12 : months, unit === "years" ? "year" : "month")}. Early EMIs are mostly
                interest; later ones mostly repay the loan.
              </p>
            </div>

            <div className="emi-drawer__table-wrap">
              <table className="emi-drawer__table">
                <thead>
                  <tr>
                    <th scope="col">Year</th>
                    <th scope="col">Principal</th>
                    <th scope="col">Interest</th>
                    <th scope="col">Balance left</th>
                  </tr>
                </thead>
                <tbody>
                  {result.schedule.map((row) => (
                    <tr key={row.year}>
                      <th scope="row">{row.year}</th>
                      <td>{compactInr(row.principal)}</td>
                      <td>{compactInr(row.interest)}</td>
                      <td>{compactInr(row.balance)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row">Total</th>
                    <td>{compactInr(principal)}</td>
                    <td>{compactInr(result.interest)}</td>
                    <td>{compactInr(0)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
          )}
        </div>

        <footer className="emi-drawer__foot">
          <button type="button" className="emi-drawer__reset" onClick={reset}>
            Reset
          </button>
          <div className="emi-drawer__foot-actions">
            <button type="button" className="emi-drawer__btn emi-drawer__btn--ghost" onClick={requestClose}>
              Close
            </button>
            <Link to={AVODAH_LOANS_URL} className="emi-drawer__btn emi-drawer__btn--dark" onClick={onClose}>
              Avodah Loans
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </footer>
      </aside>
    </div>,
    document.body
  );
}
