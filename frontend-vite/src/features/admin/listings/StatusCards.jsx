// Counts per review status above the admin listings. A card opens that list.
import { CircleCheck, CircleX, Clock, EyeOff } from "lucide-react";
import { LISTING_STATUS } from "../listingStatus";

const CARDS = [
  { status: LISTING_STATUS.PENDING, label: "Waiting for review", icon: Clock },
  { status: LISTING_STATUS.APPROVED, label: "Live on the site", icon: CircleCheck },
  { status: LISTING_STATUS.REJECTED, label: "Turned down", icon: CircleX },
  { status: LISTING_STATUS.SUSPENDED, label: "Hidden", icon: EyeOff },
];

// counts: useAdminStatusCounts() data; "—" until it has loaded
export default function StatusCards({ counts, status, onPick }) {
  return (
    <div className="admin-cards" role="group" aria-label="Listings by status">
      {CARDS.map(({ status: key, label, icon: Icon }) => (
        <button key={key} type="button" className="admin-card" aria-pressed={status === key} onClick={() => onPick(key)}>
          <span className="admin-card__icon" aria-hidden="true"><Icon size={20} strokeWidth={1.75} /></span>
          <span className="admin-card__text">
            <strong>{counts?.[key]?.toLocaleString("en-IN") ?? "—"}</strong>
            <span>{label}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
