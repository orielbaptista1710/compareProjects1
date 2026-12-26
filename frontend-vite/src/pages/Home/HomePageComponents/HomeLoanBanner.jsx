//frontend-vite\src\pages\Home\HomePageComponents\HomeLoanBanner.jsx
import React, { Suspense, lazy, useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Calculator, FileCheck2, ShieldCheck } from "lucide-react";
import { EMI_DEFAULTS, monthlyEmi } from "../../../utils/emi";
import { formatCurrency } from "../../../utils/formatters";
import "./HomeLoanBanner.css";

// Drawer is code-split: it only loads when someone opens the calculator.
const EmiCalculatorDrawer = lazy(() =>
  import("../../../features/loans/EmiCalculatorDrawer/EmiCalculatorDrawer")
);

// shortcut: internal loan page until the Avodah Loans website address is ready; then switch to an <a target="_blank">.
const AVODAH_LOANS_URL = "/apnaloan";

// Same promises Avodah Loan makes elsewhere on the site (eligibility check, paperwork help).
const STEPS = [
  { icon: Calculator, title: "Work out your EMI" },
  { icon: ShieldCheck, title: "Check your eligibility" },
  { icon: FileCheck2, title: "Get paperwork help" },
];

// Slider for a quick look; the drawer takes any amount, rate and tenure.
const AMOUNT = { min: 1000000, max: 20000000, step: 100000 };

// "₹50 lakh", "₹1.25 crore"
const amountInWords = (n) =>
  n >= 10000000 ? `₹${+(n / 10000000).toFixed(2)} crore` : `₹${+(n / 100000).toFixed(2)} lakh`;

// Home-page promo: live EMI for a loan amount, the full calculator drawer (opens with
// the same amount) and a link to Avodah Loans.
const HomeLoanBanner = () => {
  const [emiOpen, setEmiOpen] = useState(false);
  const [amount, setAmount] = useState(EMI_DEFAULTS.amount);
  const emi = formatCurrency(Math.round(monthlyEmi(amount, EMI_DEFAULTS.rate, EMI_DEFAULTS.years * 12)));
  const closeEmi = useCallback(() => setEmiOpen(false), []);

  return (
    <section className="home-loan-banner" aria-labelledby="home-loan-heading">
      <div className="home-loan-banner__text">
        <p className="home-loan-banner__eyebrow">
          <span className="home-loan-banner__badge" aria-hidden="true">
            <Calculator size={20} />
          </span>
          Avodah Loans
        </p>
        <h2 id="home-loan-heading" className="home-loan-banner__title">
          Plan the loan <span className="home-loan-banner__title-accent">before you pick the home</span>
        </h2>
        <ol className="home-loan-banner__steps">
          {STEPS.map(({ icon: Icon, title }) => (
            <li key={title} className="home-loan-banner__step">
              <Icon size={14} aria-hidden="true" />
              {title}
            </li>
          ))}
        </ol>

        <div className="home-loan-banner__actions">
          <button
            type="button"
            className="home-loan-banner__cta"
            aria-haspopup="dialog"
            onClick={() => setEmiOpen(true)}
          >
            <Calculator size={18} aria-hidden="true" />
            Calculate your EMI
          </button>
          <Link to={AVODAH_LOANS_URL} className="home-loan-banner__cta home-loan-banner__cta--ghost">
            Explore Avodah Loans
            <ArrowUpRight size={18} aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div className="home-loan-banner__estimate">
        <div className="home-loan-banner__amount">
          <label htmlFor="home-loan-amount">Loan amount</label>
          <strong>{amountInWords(amount)}</strong>
        </div>
        <input
          id="home-loan-amount"
          type="range"
          className="home-loan-banner__range"
          {...AMOUNT}
          value={amount}
          onChange={(e) => setAmount(Number(e.target.value))}
          aria-valuetext={`${amountInWords(amount)}, monthly EMI ${emi}`}
          style={{ backgroundSize: `${((amount - AMOUNT.min) / (AMOUNT.max - AMOUNT.min)) * 100}% 100%` }}
        />
        <div className="home-loan-banner__ends" aria-hidden="true">
          <span>₹10 lakh</span>
          <span>₹2 crore</span>
        </div>
        <p className="home-loan-banner__emi">
          {emi}
          <span>
            a month for {EMI_DEFAULTS.years} years at {EMI_DEFAULTS.rate}% a year. Estimate only.
          </span>
        </p>
      </div>

      {emiOpen && (
        <Suspense fallback={null}>
          <EmiCalculatorDrawer initialAmount={amount} onClose={closeEmi} />
        </Suspense>
      )}
    </section>
  );
};

export default React.memo(HomeLoanBanner);
