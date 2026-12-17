import { Component } from 'react';

/**
 * Keeps a crash inside one tool from blanking the whole page.
 * The fallback keeps the section id so nav anchors still land on it.
 */
class SectionErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error(`${this.props.name || 'Section'} crashed:`, error, info?.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    const { id, name = 'This tool' } = this.props;
    return (
      <section id={id} className="section-error-fallback" role="alert">
        <div className="container">
          <div className="section-error-box">
            <p className="section-error-title">{name} hit a problem.</p>
            <p className="section-error-text">
              The rest of the page still works. Reload to start this tool again.
            </p>
            <button type="button" className="section-error-btn" onClick={() => window.location.reload()}>
              Reload the page
            </button>
          </div>
        </div>
        <style>{`
          .section-error-fallback { padding: 6rem 0 4rem; scroll-margin-top: 80px; }
          .section-error-box {
            max-width: 640px;
            padding: 1.5rem 1.75rem;
            border: 3px solid var(--text-primary);
            background: var(--bg-card);
            box-shadow: 6px 6px 0 var(--primary-orange);
            font-family: var(--font-body);
          }
          .section-error-title { margin: 0 0 .4rem; font-size: 1.15rem; font-weight: 700; color: var(--text-primary); }
          .section-error-text { margin: 0 0 1.1rem; color: var(--text-secondary); line-height: 1.5; }
          .section-error-btn {
            padding: .6rem 1.1rem;
            border: 2px solid var(--black);
            background: var(--primary-orange);
            color: var(--black);
            font: 700 .95rem var(--font-body);
            box-shadow: 4px 4px 0 var(--secondary-blue);
            cursor: pointer;
          }
        `}</style>
      </section>
    );
  }
}

export default SectionErrorBoundary;
