import { useEffect, useState } from 'react';
import { proPriceLabel, TIP_URL } from '../config/site';
import { usePro } from '../pro/ProContext';
import { nudgeTool } from '../pro/exportNudge';

const KEY = 'rs-post-export-line';
let shownOnPage = false;

/** True once per browser session. Falls back to once per page view when storage is blocked. */
const claim = () => {
  if (shownOnPage) return false;
  shownOnPage = true;
  try {
    if (window.sessionStorage.getItem(KEY)) return false;
    window.sessionStorage.setItem(KEY, '1');
  } catch {
    // Storage blocked: shownOnPage still limits it.
  }
  return true;
};

/** One quiet line under a tool's download buttons after the first finished export of the session. */
const PostExportLine = ({ tool, className = '' }) => {
  const { isPro } = usePro();
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const onExport = (e) => {
      if (nudgeTool(e.detail?.tool) === tool && claim()) setShown(true);
    };
    window.addEventListener('rynell:export', onExport);
    return () => window.removeEventListener('rynell:export', onExport);
  }, [tool]);

  if (!shown || (isPro && !TIP_URL)) return null;
  // New tabs, so the work in the tool isn't lost.
  const tip = TIP_URL && <a href={TIP_URL} target="_blank" rel="noopener noreferrer">Tip the studio</a>;
  const pro = !isPro && <a href="/pro" target="_blank" rel="noopener">{tip ? 'go' : 'Go'} Pro for {proPriceLabel()}</a>;
  return (
    <p className={`post-export-line ${className}`} role="status" data-pro-cta="tool">
      Made something good? {tip}{tip && pro && ' or '}{pro}.
      <style>{`
        p.post-export-line { margin: .75rem 0 0; color: var(--text-secondary); font: 500 .85rem/1.4 var(--font-body); letter-spacing: normal; text-transform: none; }
        p.post-export-line a { color: var(--text-primary); font: inherit; font-weight: 600; letter-spacing: normal; text-decoration: underline; text-decoration-color: var(--primary-orange); text-decoration-thickness: 2px; text-underline-offset: 3px; }
        p.post-export-line a:hover, p.post-export-line a:focus-visible { color: var(--primary-orange); }
        p.post-export-line.profile-tip-line { margin: 0 0 0 auto; }
        p.post-export-line.convert-tip-line, p.post-export-line.vt-tip-line { text-align: right; }
        p.post-export-line.gif-tip-line { text-align: center; }
      `}</style>
    </p>
  );
};

export default PostExportLine;
