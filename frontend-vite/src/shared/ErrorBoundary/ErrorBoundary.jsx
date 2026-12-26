//frontend-vite\src\shared\ErrorBoundary\ErrorBoundary.jsx
import React from "react";
import "./ErrorBoundary.css";

// A street of buildings with one plot still empty: the page that didn't load.
// Drawn here, so the error page needs no file, context or router that may itself be broken.
// [x, width, height, columns of windows]
const BUILDINGS = [
  [0, 72, 96, 3],
  [80, 56, 148, 2],
  [144, 84, 118, 3],
  [360, 72, 164, 3],
  [440, 56, 104, 2],
  [504, 96, 132, 4],
];
const GROUND = 190;

const Skyline = () => (
  <svg className="error-page-art" viewBox="0 0 600 192" aria-hidden="true" focusable="false">
    {BUILDINGS.map(([x, width, height, columns]) => (
      <g key={x}>
        <path className="error-page-building" d={`M${x} ${GROUND}v-${height - 6}q0-6 6-6h${width - 12}q6 0 6 6v${height - 6}z`} />
        {Array.from({ length: Math.floor((height - 24) / 22) * columns }, (_, i) => (
          <rect
            key={i}
            className="error-page-window"
            x={x + ((i % columns) + 1) * (width / (columns + 1)) - 4}
            y={GROUND - height + 16 + Math.floor(i / columns) * 22}
            width="8"
            height="10"
            rx="1.5"
          />
        ))}
      </g>
    ))}
    <path className="error-page-gap" d={`M246 ${GROUND}v-134q0-6 6-6h84q6 0 6 6v134`} />
    <path className="error-page-ground" d={`M0 ${GROUND}h600`} />
  </svg>
);

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    console.error("Error Boundary Caught:", error, errorInfo);
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <main className="error-page" role="alert">
          <Skyline />
          <h1>This page didn’t load</h1>
          <p>Something went wrong on our side. Refresh the page to try again. If it keeps happening, start again from the home page.</p>
          <div className="error-page-actions">
            <button type="button" className="error-page-button" onClick={this.handleReload}>
              Refresh page
            </button>
            {/* A plain link: a full load also clears whatever broke */}
            <a className="error-page-button secondary" href="/">
              Go to home page
            </a>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
