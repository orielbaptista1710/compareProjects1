// Home "Post your property" banner, after the owner's reference: a wide,
// short card with a house photo filling it, navy shading on the left for the
// text (label, big headline with one highlighted word, a line and a white
// pill button), and a dashed trail ending in a map pin as decoration.
// Signed-in customers go to the posting form; everyone else picks owner, agent
// or developer on /post-property. CSS file name avoids "banner" so ad blockers don't block it.
import React, { useContext } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, MapPin } from "lucide-react";

import { AuthContext } from "../../../contexts/AuthContext";
import { postPropertyPath } from "../../../utils/postPropertyPath";
import "./PostPropertyInvite.css";

const PostPropertyBanner = () => {
  const auth = useContext(AuthContext);

  return (
    <section className="ppi-section" id="post-property-banner" aria-labelledby="post-property-heading">
      <div className="ppi-card">
        <img
          className="ppi-img"
          src="https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1600&q=70"
          alt=""
          loading="lazy"
          decoding="async"
        />

        {/* Decoration: dashed trail ending in a map pin */}
        <svg className="ppi-trail" viewBox="0 0 300 120" fill="none" aria-hidden="true">
          <path d="M4 112C70 110 96 60 150 62s88 28 120-42" stroke="currentColor" strokeWidth="2" strokeDasharray="6 7" strokeLinecap="round" />
        </svg>
        <span className="ppi-pin" aria-hidden="true">
          <MapPin size={26} strokeWidth={2.25} />
        </span>

        <div className="ppi-content">
          <p className="ppi-eyebrow">For owners, agents and developers</p>
          <h2 id="post-property-heading" className="ppi-title">
            Post your property <span className="ppi-title-accent">free</span>
          </h2>
          <p className="ppi-subtitle">and reach thousands of buyers comparing new homes</p>
          <Link to={postPropertyPath(auth?.currentUser)} className="ppi-cta">
            Post property
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
};

export default React.memo(PostPropertyBanner);
