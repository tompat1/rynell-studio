import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { mountEditor } from '../editor/mount';
import ProHint, { useProHint } from '../pro/ProHint';
import { usePro } from '../pro/ProContext';
import { GATEWAY, loadCredits, who } from '../pro/credits';
import { AI_PACK, PACK_IS, PACK_MONTHS } from '../pro/proFeatures';
import { CREDITS_CHECKOUT_URL, creditsPriceLabel } from '../config/site';
import { takePhoto } from '../utils/handPhoto';
import { track, trackExport, trackToolStart } from '../utils/analytics';

// What is counted: that a photo was opened, how layers were made, that AI fill, an AI style, a style or a template was used, and what was saved.
const COUNT = {
  open: () => trackToolStart('editor'),
  layers: (how) => track('editor_layers', { how }),
  enhance: () => track('editor_enhance'),
  fill: () => track('editor_ai_fill'),
  style: (style) => track('editor_style', { style }),
  aiStyle: (style) => track('editor_ai_style', { style }),
  template: (template) => track('editor_template', { template }),
  bigger: (size) => track('editor_bigger', { size }),
  // A project isn't a finished picture, so it doesn't count towards the note about Pro.
  save: (format) => (format === 'project' ? track('tool_export', { tool: 'editor', format }) : trackExport('editor', format))
};
const onUse = (what, detail) => COUNT[what](detail);
// Where the note about each Pro extra goes in the editor's panel.
const NOTES = { 'editor-looks': 'style-hint', 'editor-effects': 'style-hint', 'editor-fonts': 'font-hint', 'editor-shapes': 'shapes-hint', 'editor-bigger': 'bigger-hint', 'editor-ai-fill': 'ai-hint', 'editor-ai-styles': 'ai-styles-hint', 'editor-templates': 'templates-hint', 'editor-brand': 'brand-hint' };
// AI fill and AI styles run on the gateway, which checks the Pro key and counts its AI credits.
const ai = {
  url: `${GATEWAY}/api/fill`,
  styleUrl: `${GATEWAY}/api/style`,
  credits: loadCredits,
  // This page can't hold the payment form. The Pro page opens beside it, so no work is lost.
  buy: CREDITS_CHECKOUT_URL ? { label: `Get ${AI_PACK} more for ${creditsPriceLabel()}`, pack: AI_PACK, about: `${AI_PACK} credits are enough for ${PACK_IS}. That is ${PACK_MONTHS}.`, open: () => window.open('/pro?credits', '_blank', 'noopener') } : null,
  who
};

/** The photo editor is plain JavaScript (src/editor). This gives it a place on the page, and Pro. */
const PhotoEditor = () => {
  const ref = useRef(null);
  const editor = useRef(null);
  const { isPro, panel } = usePro();
  const pro = useRef(isPro);
  const { hint, showHint } = useProHint('editor');
  const handed = useRef(null);
  const [spot, setSpot] = useState(null);

  useEffect(() => {
    editor.current = mountEditor(ref.current, {
      ai,
      onUse,
      isPro: () => pro.current,
      askPro: (feature) => {
        setSpot(feature && ref.current.querySelector(`#${NOTES[feature]}`));
        showHint(feature, { clicked: Boolean(feature) });
      }
    });
    // A photo that comes along from Enhance photos. Taken out once, also if this runs twice.
    let here = true;
    handed.current ??= takePhoto();
    handed.current.then((p) => { if (p && here) editor.current.openEnhanced(p.file, p.strength); });
    return () => { here = false; editor.current.stop(); };
  }, [showHint]);
  useEffect(() => {
    pro.current = isPro;
    editor.current.refresh();
  }, [isPro]);
  // The Pro window can't be seen over a full-screen editor, or behind the editor's own windows.
  useEffect(() => {
    if (!panel) return;
    for (const d of ref.current.querySelectorAll('dialog[open]')) d.close();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }, [panel]);

  return (
    <>
      <section id="photo-editor" ref={ref} className="editor" aria-label="Photo editor" />
      {hint && spot && createPortal(<ProHint feature={hint} hint={hint} />, spot)}
    </>
  );
};

export default PhotoEditor;
