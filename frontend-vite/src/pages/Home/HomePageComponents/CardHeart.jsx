import { Heart } from "lucide-react";
import useHeartProperty from "../../../hooks/useHeartProperty";
import "./CardHeart.css";

// Shortlist button at the top right of the Home photo cards (New launch, Featured).
export default function CardHeart({ propertyId, name }) {
  const { isSaved, handleToggleHeart } = useHeartProperty(propertyId);

  return (
    <button
      type="button"
      className={`card-heart${isSaved ? " card-heart--saved" : ""}`}
      aria-label={isSaved ? `Remove ${name} from shortlist` : `Save ${name} to shortlist`}
      aria-pressed={isSaved}
      onClick={(e) => {
        e.stopPropagation(); // not the card's click, which opens the property
        handleToggleHeart(e);
      }}
    >
      <Heart size={18} aria-hidden="true" />
    </button>
  );
}
