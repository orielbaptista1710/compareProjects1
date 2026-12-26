// Home-loan EMI maths (reducing balance, monthly rest), used by the EMI calculator
// drawer and the Home loan banner.

// Example loan both start from, so they show the same EMI.
export const EMI_DEFAULTS = { amount: 5000000, rate: 8.5, years: 20 };

// Monthly instalment for a loan of `principal` at `annualRatePct` over `months`.
export function monthlyEmi(principal, annualRatePct, months) {
  if (principal <= 0 || months <= 0) return 0;
  const r = annualRatePct / 12 / 100;
  if (r === 0) return principal / months;
  const f = (1 + r) ** months;
  return (principal * r * f) / (f - 1);
}

// Year-by-year split of what is paid, and the balance left at the end of each year.
export function yearlySchedule(principal, annualRatePct, months) {
  const emi = monthlyEmi(principal, annualRatePct, months);
  const r = annualRatePct / 12 / 100;
  const rows = [];
  let balance = principal;

  for (let m = 1; m <= months; m++) {
    const interest = balance * r;
    const principalPart = Math.min(emi - interest, balance);
    balance -= principalPart;

    const yearIndex = Math.ceil(m / 12) - 1;
    if (!rows[yearIndex]) rows[yearIndex] = { year: yearIndex + 1, principal: 0, interest: 0, balance: 0 };
    rows[yearIndex].principal += principalPart;
    rows[yearIndex].interest += interest;
    rows[yearIndex].balance = Math.max(balance, 0);
  }
  return rows;
}
