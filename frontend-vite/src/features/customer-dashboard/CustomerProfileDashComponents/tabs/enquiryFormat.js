// tabs/enquiryFormat.js — display helpers for the Enquiries tab (no data of their own).

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

// "Just now", "12 min ago", "3 h ago", "Yesterday", "2 Dec", "28 Nov 2025".
export function formatWhen(iso, now = Date.now()) {
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return "";

  const diff = now - then.getTime();
  if (diff < MINUTE) return "Just now";
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)} min ago`;
  if (diff < 24 * HOUR) return `${Math.floor(diff / HOUR)} h ago`;

  const today = startOfDay(new Date(now));
  const days = Math.round((today - startOfDay(then)) / (24 * HOUR));
  if (days === 1) return "Yesterday";

  const sameYear = then.getFullYear() === today.getFullYear();
  return then.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

// Up to two initials from a name, for the avatar: "Asha Rao" -> "AR".
export function initialsOf(name) {
  const letters = String(name ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => Array.from(w)[0].toUpperCase());
  return letters.slice(0, 2).join("") || "?";
}

// Keep only what a dialler needs, so odd characters can never reach the href.
export const telHref = (phone) => `tel:${String(phone).replace(/[^\d+]/g, "")}`;
