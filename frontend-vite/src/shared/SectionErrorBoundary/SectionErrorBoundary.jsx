// frontend-vite/src/shared/SectionErrorBoundary/SectionErrorBoundary.jsx
//
// Wraps one page section (e.g. a Home page row). If that section throws while
// rendering, it disappears instead of the whole page falling through to the
// app-wide ErrorBoundary's "Something went wrong" screen. Use it around
// sections that are optional to the page, not around the page itself.
import React from "react";

class SectionErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    console.error(`Section "${this.props.name}" crashed and was hidden:`, error, errorInfo);
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

export default SectionErrorBoundary;
