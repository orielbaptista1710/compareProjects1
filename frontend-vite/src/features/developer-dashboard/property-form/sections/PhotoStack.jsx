// sections/PhotoStack.jsx
// Placeholder drawing for the photo drop zone: three room photos, the front one
// a hall. Drawn inline (no image file to load); colours are in ListingMediaSection.css.
const PhotoStack = () => (
  <svg className="lms-stack" viewBox="0 0 220 130" aria-hidden="true">
    {/* Kitchen */}
    <g transform="rotate(-10 62 72)">
      <rect className="lms-stack__frame" x="16" y="34" width="92" height="72" rx="8" />
      <rect className="lms-stack__wall" x="22" y="40" width="80" height="60" rx="4" />
      <rect className="lms-stack__soft" x="28" y="46" width="28" height="16" rx="2" />
      <rect className="lms-stack__soft" x="28" y="76" width="50" height="24" />
    </g>
    {/* Bedroom */}
    <g transform="rotate(10 158 72)">
      <rect className="lms-stack__frame" x="112" y="34" width="92" height="72" rx="8" />
      <rect className="lms-stack__wall" x="118" y="40" width="80" height="60" rx="4" />
      <rect className="lms-stack__soft" x="148" y="66" width="44" height="14" rx="4" />
      <rect className="lms-stack__soft" x="142" y="80" width="56" height="14" rx="3" />
    </g>
    {/* Hall */}
    <rect className="lms-stack__frame" x="54" y="18" width="112" height="88" rx="10" />
    <rect className="lms-stack__wall" x="61" y="25" width="98" height="74" rx="5" />
    <rect className="lms-stack__floor" x="61" y="84" width="98" height="15" />
    <rect className="lms-stack__window" x="72" y="34" width="30" height="24" rx="2" />
    <path className="lms-stack__line" d="M87 34v24M72 46h30" />
    <path className="lms-stack__line" d="M138 25v10" />
    <path className="lms-stack__accent" d="M130 43a8 8 0 0 1 16 0z" />
    <rect className="lms-stack__accent" x="84" y="64" width="50" height="16" rx="5" />
    <rect className="lms-stack__accent-dark" x="78" y="72" width="62" height="14" rx="5" />
    {/* Add */}
    <circle className="lms-stack__plus" cx="166" cy="104" r="16" />
    <path className="lms-stack__plus-line" d="M166 97v14M159 104h14" />
  </svg>
);

export default PhotoStack;
