// frontend-vite/src/shared/LoadingSpinners/LoadingSpinner.jsx
// Full-page loader: three buildings rise from the ground one after another,
// their windows light up, and a crane swings above them; then it repeats.
// Inline SVG, colours from tokens (LoadingSpinner.css). Reduced motion: a still
// skyline with gently pulsing windows.
import "./LoadingSpinner.css";

// [x, width, height] of each building on a 160 x 110 canvas (ground at y=100)
const BUILDINGS = [
  [18, 34, 52],
  [60, 40, 80],
  [108, 32, 40],
];
const GROUND = 100;

// Window grid for one building: 2 or 3 columns, a row every 12px
const windowsFor = ([x, w, h]) => {
  const cols = w >= 38 ? 3 : 2;
  const gap = (w - cols * 6) / (cols + 1);
  const rows = Math.floor((h - 14) / 12);
  const list = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      list.push({ x: x + gap + c * (6 + gap), y: GROUND - h + 8 + r * 12 });
    }
  }
  return list;
};

const LoadingSpinner = ({ text = "Loading..." }) => {
  return (
    <div className="spinner-page-center" role="status" aria-live="polite">
      <svg className="loader-city" viewBox="0 0 160 110" aria-hidden="true" focusable="false">
        {/* Crane over the tallest building */}
        <g className="loader-city__crane">
          <path d="M120 100V12" />
          <path d="M84 14H150" />
          <path d="M120 12L100 14M120 12L140 14" />
          <path className="loader-city__hook" d="M96 14V30" />
        </g>

        {BUILDINGS.map((b, i) => (
          <g key={b[0]} className={`loader-city__building loader-city__building--${i + 1}`}>
            <rect className="loader-city__wall" x={b[0]} y={GROUND - b[2]} width={b[1]} height={b[2]} rx="2" />
            {windowsFor(b).map((win, j) => (
              <rect
                key={j}
                className="loader-city__window"
                x={win.x}
                y={win.y}
                width="6"
                height="6"
                rx="1"
                style={{ animationDelay: `${(i * 0.35 + j * 0.08).toFixed(2)}s` }}
              />
            ))}
          </g>
        ))}

        <path className="loader-city__ground" d="M6 100H154" />
      </svg>
      {text && <p className="spinner-text">{text}</p>}
    </div>
  );
};

export default LoadingSpinner;
