// Counts finished exports per tool in this browser, to show one friendly note about Pro after the
// 5th. It never limits anything, is never sent anywhere, and is skipped for Pro users.
// Listed on the privacy page ("What is stored on your device").
const KEY = 'rs-export-nudge';
export const NUDGE_AFTER = 5;

// Analytics tool ids grouped into the tools. 'gif-maker' is the id already stored in browsers.
const NUDGE_TOOL = { 'remove-bg': 'profile-pic', 'compress-pdf': 'convert', 'json-csv': 'convert', gif: 'gif-maker', products: 'editor' };
export const nudgeTool = (tool) => NUDGE_TOOL[tool] || String(tool || '');

const read = () => {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) || '{}');
    return { counts: raw.counts || {}, shown: Array.isArray(raw.shown) ? raw.shown : [] };
  } catch {
    return { counts: {}, shown: [] };
  }
};

const write = (state) => {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Private mode or full storage: no note, nothing breaks.
  }
};

/**
 * Records one export. Returns the tool id when this export is the one that should show the note
 * (the NUDGE_AFTER-th, once per tool), otherwise null.
 */
export function recordExport(rawTool) {
  if (typeof window === 'undefined') return null;
  const tool = nudgeTool(rawTool);
  if (!tool) return null;
  const state = read();
  if (state.shown.includes(tool)) return null;
  const count = (state.counts[tool] || 0) + 1;
  state.counts[tool] = count;
  const show = count >= NUDGE_AFTER;
  if (show) state.shown.push(tool);
  write(state);
  return show ? tool : null;
}
