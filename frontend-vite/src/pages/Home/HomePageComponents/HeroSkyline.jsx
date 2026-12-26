// HeroSkyline: decorative city skyline along the bottom of the home hero.
// Pure inline SVG (no image download). Three depth layers: far towers are faint,
// near towers are solid with lit windows. Colours come from HeroSkyline.css classes
// (tokens), so nothing here is hard-coded. Also on the customer login/signup pages.
import "./HeroSkyline.css";

// [x, width, height] of each tower on a 1440 x 320 canvas, measured from the ground
const FAR = [
  [0, 70, 150], [60, 50, 210], [120, 80, 170], [210, 44, 240], [262, 90, 160],
  [360, 56, 220], [430, 70, 180], [520, 48, 260], [580, 90, 190], [690, 60, 230],
  [760, 80, 170], [850, 50, 250], [910, 86, 200], [1010, 60, 230], [1080, 90, 175],
  [1180, 52, 245], [1240, 80, 190], [1330, 60, 225], [1390, 60, 165],
];
const NEAR = [
  [20, 90, 120], [120, 64, 175], [196, 110, 100], [320, 70, 150], [404, 96, 115],
  [600, 80, 140], [692, 120, 95], [990, 76, 160], [1078, 110, 110], [1200, 70, 185],
  [1282, 100, 125], [1392, 60, 145],
];
const GROUND = 320;

const Towers = ({ list, className, windows }) =>
  list.map(([x, w, h]) => (
    <g key={x}>
      <rect className={className} x={x} y={GROUND - h} width={w} height={h} />
      {windows && (
        <rect
          className="hero-skyline__windows"
          x={x + 10}
          y={GROUND - h + 14}
          width={w - 20}
          height={h - 28}
          fill="url(#hero-skyline-windows)"
        />
      )}
    </g>
  ));

export default function HeroSkyline() {
  return (
    <svg
      className="hero-skyline"
      viewBox="0 0 1440 320"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        {/* Grid of lit windows, tiled over the near towers */}
        <pattern id="hero-skyline-windows" width="14" height="18" patternUnits="userSpaceOnUse">
          <rect className="hero-skyline__window" x="2" y="3" width="6" height="8" rx="1" />
        </pattern>
        {/* Tower fills: blue at the top fading lighter toward the ground */}
        <linearGradient id="hero-skyline-near-fill" x1="0" y1="0" x2="0" y2="320" gradientUnits="userSpaceOnUse">
          <stop offset="0.3" className="hero-skyline__near-top" />
          <stop offset="1" className="hero-skyline__near-bottom" />
        </linearGradient>
        <linearGradient id="hero-skyline-far-fill" x1="0" y1="0" x2="0" y2="320" gradientUnits="userSpaceOnUse">
          <stop offset="0.2" className="hero-skyline__far-top" />
          <stop offset="1" className="hero-skyline__far-bottom" />
        </linearGradient>
        <linearGradient id="hero-skyline-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="hero-skyline__fade-top" />
          <stop offset="1" className="hero-skyline__fade-bottom" />
        </linearGradient>
      </defs>

      <Towers list={FAR} className="hero-skyline__far" />

      {/* Landmark: a domed hall with a spire, between the near towers */}
      <g className="hero-skyline__near">
        <rect x="500" y="230" width="100" height="90" />
        <path d="M500 232 Q550 150 600 232 Z" />
        <rect x="546" y="138" width="8" height="30" />
        <rect x="820" y="210" width="150" height="110" />
        <path d="M830 212 L895 170 L960 212 Z" />
      </g>

      <Towers list={NEAR} className="hero-skyline__near" windows />

      {/* Construction crane: new projects going up */}
      <g className="hero-skyline__crane">
        <rect x="934" y="60" width="6" height="150" />
        <rect x="880" y="60" width="140" height="5" />
        <line x1="1000" y1="65" x2="1000" y2="110" />
      </g>

      {/* Mist at the base so the skyline melts into the section below */}
      <rect x="0" y="200" width="1440" height="120" fill="url(#hero-skyline-fade)" />
    </svg>
  );
}
