const HomeToolLinks = ({ label, links }) => {
  if (!links?.length) return null;
  return (
    <nav className="home-tool-links" aria-label={label}>
      <div className="container home-tool-links-inner">
        <span className="home-tool-links-label">{label}:</span>
        <div className="home-tool-links-row">
          {links.map((item, idx) => (
            <span key={item.href} className="home-tool-link-item">
              {idx > 0 && <span className="home-tool-link-sep" aria-hidden="true">·</span>}
              <a href={item.href}>{item.label}</a>
            </span>
          ))}
        </div>
      </div>

      <style>{`
        .home-tool-links {
          background: var(--bg-primary);
          border-bottom: 1px solid var(--border-color);
          padding: 0.9rem 0 1.4rem;
        }
        .home-tool-links-inner {
          display: flex;
          align-items: baseline;
          flex-wrap: wrap;
          gap: 0.45rem 0.85rem;
          font-family: var(--font-body);
          font-size: var(--text-meta);
        }
        .home-tool-links-label {
          color: var(--text-secondary);
          font-weight: 600;
          white-space: nowrap;
        }
        .home-tool-links-row {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 0.35rem 0.55rem;
        }
        .home-tool-link-item {
          display: inline-flex;
          align-items: center;
          gap: 0.55rem;
        }
        .home-tool-link-sep {
          color: var(--text-secondary);
          opacity: 0.5;
        }
        .home-tool-links a {
          color: var(--text-primary);
          text-decoration: underline;
          text-decoration-color: color-mix(in srgb, var(--primary-orange) 65%, transparent);
          text-underline-offset: 3px;
          transition: color 0.15s ease;
        }
        .home-tool-links a:hover {
          color: var(--primary-orange);
        }
        /* Phones: rows wrap, and a "·" would start the next line, so use spacing instead. */
        @media (max-width: 768px) {
          .home-tool-link-sep { display: none; }
          .home-tool-links-row { gap: 0.55rem 1.1rem; }
        }
      `}</style>
    </nav>
  );
};

export default HomeToolLinks;
