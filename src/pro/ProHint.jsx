import { useCallback, useState } from 'react';
import { usePro } from './ProContext';
import { PRO_FEATURES } from './proFeatures';
import { proPriceLabel } from '../config/site';
import { track } from '../utils/analytics';

/**
 * Locked Pro controls in a tool. `showHint(feature)` opens the note under that control (one at a
 * time); `locked` is the class that mutes a control while Pro isn't unlocked.
 */
export const useProHint = (tool) => {
  const { isPro } = usePro();
  const [hint, setHint] = useState(null);
  const showHint = useCallback((feature, { clicked = true, tool: hintTool = tool } = {}) => {
    if (clicked) track('pro_hint_click', { tool: hintTool, feature });
    setHint(feature);
  }, [tool]);
  return { hint: isPro ? null : hint, showHint, locked: isPro ? '' : 'pro-locked' };
};

/** The inline note for one Pro feature. Put it right under the control; it shows when `hint` is its feature. */
const ProHint = ({ feature, hint }) => {
  const { openPanel } = usePro();
  const info = hint === feature ? PRO_FEATURES.find((f) => f.id === feature) : null;
  if (!info) return null;
  return (
    <p className="pro-hint" role="status" data-pro-cta="tool">
      <strong>{info.title}</strong> is part of Pro. {proPriceLabel()} once, unlocks every Pro extra in this browser.{' '}
      {/* A new tab, so the work in this one isn't lost. Unlocking there unlocks this tab too. */}
      <a href={`/pro#${feature}`} target="_blank" rel="noopener">Get Pro →</a>
      {' · '}
      <button type="button" onClick={() => openPanel('key')}>I have a key</button>
    </p>
  );
};

export default ProHint;
