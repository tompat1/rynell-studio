// Small "PRO" mark next to a Pro feature. The surrounding control opens the Pro panel.
const ProBadge = ({ className = '' }) => (
  <span className={`pro-badge ${className}`.trim()}>
    PRO
  </span>
);

export default ProBadge;
