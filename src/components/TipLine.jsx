import { TIP_URL } from '../config/site';
import { track } from '../utils/analytics';

/** "Happy with it? Buy me a coffee" next to a tool's download buttons. Hidden while TIP_URL is empty. */
const TipLine = ({ tool, className = '' }) => {
  if (!TIP_URL) return null;
  return (
    <p className={`tip-line ${className}`}>
      Happy with it?{' '}
      <a
        href={TIP_URL}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => track('Tip clicked', { source: tool })}
      >
        Buy me a coffee <span aria-hidden="true">☕</span>
      </a>
      <style>{`
        p.tip-line { margin: .75rem 0 0; color: var(--text-secondary); font: 500 .85rem/1.4 var(--font-body); letter-spacing: normal; text-transform: none; }
        p.tip-line a { color: var(--text-primary); font: inherit; font-weight: 600; letter-spacing: normal; text-decoration: underline; text-decoration-color: var(--primary-orange); text-decoration-thickness: 2px; text-underline-offset: 3px; }
        p.tip-line a:hover, p.tip-line a:focus-visible { color: var(--primary-orange); }
        p.tip-line.profile-tip-line { margin: 0 0 0 auto; }
        p.tip-line.convert-tip-line, p.tip-line.vt-tip-line { text-align: right; }
        p.tip-line.gif-tip-line { text-align: center; }
      `}</style>
    </p>
  );
};

export default TipLine;
