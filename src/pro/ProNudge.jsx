import { useEffect, useState } from 'react';
import { usePro } from './ProContext';
import { NUDGE_AFTER, recordExport } from './exportNudge';

// What Pro adds, per tool. Factual: matches PRO_FEATURES.
const NUDGES = {
  'gif-maker': {
    title: `${NUDGE_AFTER} GIFs made`,
    text: 'Pro adds video to GIF, captions, looks and crop, a size limit for Slack and Discord, and WebP, APNG and video export. GIFs stay free.',
    feature: 'gif-video'
  },
  'profile-pic': {
    title: `${NUDGE_AFTER} exports made`,
    text: 'Pro adds premium frames and fonts, backdrops, photo looks, a matching banner and animated avatars.',
    feature: 'frames'
  },
  editor: {
    title: `${NUDGE_AFTER} pictures saved`,
    text: 'Pro adds AI styles that redraw your picture as manga, anime or a game cover, a brand kit with your logo, colours and fonts, eight post templates to use it in, batch enhance and batch product photos, bigger and sharper pictures, sticker edges, shadows and glows around your layers, looks for one layer or the background, four display fonts, every post shape in one ZIP, and AI fill. Layers, text, one-click enhance, eight photo styles, two templates and saving stay free.',
    feature: 'editor-ai-styles'
  },
  convert: {
    title: `${NUDGE_AFTER} files done`,
    text: 'Pro adds batch conversion, resizing, a file-size limit, images to one PDF and PDF pages to images. Single images and PDF compression stay free.',
    feature: 'convert-batch'
  },
  vector: {
    title: `${NUDGE_AFTER} vectors made`,
    text: 'Pro adds batch tracing, colour layers and outline mode for print and cutting, smaller SVG files, and PNGs up to 8192 px. Tracing and SVG downloads stay free.',
    feature: 'vector-batch'
  }
};

/** One friendly note about Pro after a tool's 5th export, once per tool. Never blocks anything. */
const ProNudge = () => {
  const { isPro, openPanel } = usePro();
  const [tool, setTool] = useState(null);

  useEffect(() => {
    if (isPro) return undefined;
    const onExport = (e) => {
      const hit = recordExport(e.detail?.tool);
      if (hit && NUDGES[hit]) setTool(hit);
    };
    window.addEventListener('rynell:export', onExport);
    return () => window.removeEventListener('rynell:export', onExport);
  }, [isPro]);

  useEffect(() => {
    if (!tool) return undefined;
    const onKey = (e) => e.key === 'Escape' && setTool(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tool]);

  if (!tool || isPro) return null;
  const nudge = NUDGES[tool];

  return (
    <aside className="pro-nudge" role="status" aria-label="About Rynell Studio Pro">
      <div className="pro-nudge-body">
        <p className="pro-nudge-title">
          {nudge.title} <span className="pro-badge">PRO</span>
        </p>
        <p className="pro-nudge-text">{nudge.text}</p>
        <div className="pro-nudge-actions">
          <button
            type="button"
            className="pro-btn primary small"
            onClick={() => {
              setTool(null);
              openPanel('overview', nudge.feature || undefined);
            }}
          >
            See what Pro adds
          </button>
          <button type="button" className="pro-btn ghost small" onClick={() => setTool(null)}>
            Not now
          </button>
        </div>
      </div>
      <button type="button" className="pro-nudge-close" onClick={() => setTool(null)} aria-label="Dismiss">
        <i className="ph ph-x" aria-hidden="true" />
      </button>
    </aside>
  );
};

export default ProNudge;
