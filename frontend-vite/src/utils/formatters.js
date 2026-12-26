/**
 * Format a number using the Indian numbering system.
 *
 * Examples:
 * 12500000 -> ₹1,25,00,000
 * 750000 -> ₹7,50,000
 *
 * Used when the complete currency value should remain visible.
 */
//frontend-vite/src/utils/formatters.js
import { FIELDS_NOT_FOR_TYPE } from "../constants/listingRules";

export const formatCurrency = (value, options = {}) => {
  const {
    showSymbol = true,
    fallback = "Price on Request",
  } = options;

  const num = Number(value);

  if (!Number.isFinite(num) || num <= 0) {
    return fallback;
  }

  const formatted = new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 0,
  }).format(num);

  return showSymbol ? `₹${formatted}` : formatted;
};

/**
 * Remove unnecessary trailing decimal zeros.
 *
 * Examples:
 * "7.50" -> "7.5"
 * "7.00" -> "7"
 */
const trimTrailingZeros = (value) =>
  value.replace(/\.?0+$/, "");

/**
 * Format currency into a shorter Indian real-estate format.
 *
 * Examples:
 * 12500000 -> ₹1.25 Cr
 * 750000 -> ₹7.5 L
 * 50000 -> ₹50 K
 * 500 -> ₹500
 */
export const formatCurrencyShort = (value, options = {}) => {
  const {
    showSymbol = true,
    fallback = "Price on Request",
    decimals = 2,
  } = options;

  const num = Number(value);

  if (!Number.isFinite(num) || num <= 0) {
    return fallback;
  }

  const safeDecimals = Math.max(
    0,
    Math.min(20, Number.isInteger(decimals) ? decimals : 2)
  );

  let formatted;

  if (num >= 10000000) {
    formatted = `${trimTrailingZeros(
      (num / 10000000).toFixed(safeDecimals)
    )} Cr`;
  } else if (num >= 100000) {
    formatted = `${trimTrailingZeros(
      (num / 100000).toFixed(safeDecimals)
    )} L`;
  } else if (num >= 1000) {
    formatted = `${trimTrailingZeros(
      (num / 1000).toFixed(safeDecimals)
    )} K`;
  } else {
    formatted = num.toString();
  }

  return showSymbol ? `₹${formatted}` : formatted;
};

/**
 * Format a number using the Indian numbering system.
 *
 * Examples:
 * 12345 -> "12,345"
 * 1234567 -> "12,34,567"
 *
 * Returns null when the value is missing or invalid.
 */
export const formatIndianNumber = (value) => {
  if (value == null || value === "") {
    return null;
  }

  const num = Number(value);

  if (!Number.isFinite(num)) {
    return null;
  }

  return new Intl.NumberFormat("en-IN").format(num);
};

/**
 * Format property area for text displays.
 *
 * Returns the configured fallback when the area is missing or invalid.
 */
export const formatAreaText = (area, options = {}) => {
  const {
    fallback = null,
    defaultUnit = "sqft",
  } = options;

  if (area?.value == null) {
    return fallback;
  }

  const formattedValue = formatIndianNumber(area.value);

  if (formattedValue == null) {
    return fallback;
  }

  return `${formattedValue} ${area.unit || defaultUnit}`;
};

/**
 * Return a safe display value when a field is empty: the given fallback,
 * or an em dash.
 */
export const safeText = (value, fallback = "—") => {
  if (value == null) {
    return fallback;
  }

  if (typeof value === "string" && value.trim() === "") {
    return fallback;
  }

  return value;
};

/**
 * Format parking for one-line meta text (listing card, property page hero).
 *
 * Examples:
 * ["2 Wheeler", "4 Wheeler"] -> "Parking: 2 Wheeler, 4 Wheeler"
 * 2 -> "2 Parking"
 * [] -> null
 */
export const formatParkingText = (parkings) => {
  if (Array.isArray(parkings)) {
    const labels = parkings.filter(Boolean);
    return labels.length ? `Parking: ${labels.join(", ")}` : null;
  }

  const num = Number(parkings);
  return Number.isFinite(num) && num > 0 ? `${num} Parking` : null;
};

/**
 * Format property area for overview/detail sections.
 */
export const fmtArea = (area) =>
  formatAreaText(area, {
    fallback: "—",
    defaultUnit: "sq.ft",
  });

/**
 * Format a date for display using the Indian locale.
 *
 * Returns "—" when the date is missing or invalid.
 */
export const fmtDate = (value) => {
  if (!value) {
    return "—";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata", // a saved day stays that day wherever it is read
  }).format(date);
};

/**
 * Bedrooms as people read them: 2 -> "2 BHK", 0 -> "1 RK" (one room and a kitchen, saved
 * as 0 bedrooms), [0, 2, 3] -> "1 RK, 2, 3 BHK". "" when not given,
 * or when the property type has no bedrooms (an older plot can carry a 0).
 */
export const bhkLabel = (bhk, propertyType) => {
  if (FIELDS_NOT_FOR_TYPE[propertyType]?.includes("bhk")) return "";
  const all = [].concat(bhk ?? []).map(String).filter(Boolean);
  const counts = all.filter((n) => n !== "0");
  return [all.includes("0") && "1 RK", counts.length > 0 && `${counts.join(", ")} BHK`].filter(Boolean).join(", ");
};
