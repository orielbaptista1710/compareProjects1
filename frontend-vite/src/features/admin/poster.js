// features/admin/poster.js
// Who posted a listing, as the admin screens show it. The admin API populates
// listing.userId with the poster: a developer (User) or an owner/agent
// (Customer), see backend/services/propertyAdminService.js.
import { POSTER, POSTER_LABELS, RECORD_SOURCE, posterOf } from "../../constants/roles";

// Admins say "Developer"; the public pages keep "Builder" (POSTER_LABELS).
const ADMIN_POSTER_LABELS = { ...POSTER_LABELS, [POSTER.BUILDER]: "Developer" };

export const posterLabel = (listing) => ADMIN_POSTER_LABELS[posterOf(listing)];

export const sourceLabel = (listing) => (listing?.source === RECORD_SOURCE.MOBILE ? "Mobile" : "Web");

export const posterName = (listing) => {
  const poster = listing?.userId ?? {};
  switch (posterOf(listing)) {
    case POSTER.BUILDER:
      return listing.developerName || poster.companyName || poster.displayName || "—";
    case POSTER.AGENT:
      return poster.agent?.agencyName || poster.customerName || "—";
    default:
      return poster.customerName || "—";
  }
};
