import { useContext } from "react";
import { Link } from "react-router-dom";
import { Heart } from "lucide-react";
import toast from "react-hot-toast";
import { AuthContext } from "../../../contexts/AuthContext";
import { CustomerActivityContext } from "../../../contexts/CustomerActivityContext";

// Heart in the navbar: opens the Shortlist tab. Looks like the compare button
// beside it, so it shares .compare-popup-btn (Header.css).
export default function HeaderShortlistLink({ closeMenu }) {
  const { currentUser, loading, syncingProfile, profileError } = useContext(AuthContext);
  const count = useContext(CustomerActivityContext)?.heartPagination?.total ?? 0;
  const signedOut = !currentUser && !loading && !syncingProfile && !profileError;

  const handleClick = () => {
    closeMenu();
    if (signedOut) toast("Log in to see your shortlist.", { id: "shortlist" });
  };

  return (
    <Link
      to={signedOut ? "/customer-login" : "/customer-profile?tab=shortlist"}
      className="compare-popup-btn"
      data-heart-target
      aria-label={count > 0 ? `My shortlist (${count} saved)` : "My shortlist"}
      onClick={handleClick}
    >
      {count > 0 && <span className="compare-count-bubble">{count > 99 ? "99+" : count}</span>}
      <Heart size={20} strokeWidth={1.75} aria-hidden="true" />
      <span className="header-compare-label" aria-hidden="true">Shortlist</span>
    </Link>
  );
}
