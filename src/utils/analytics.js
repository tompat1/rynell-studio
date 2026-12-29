// Privacy-friendly analytics events (no cookies). The provider script is added to the
// pre-rendered HTML only when ANALYTICS_PROVIDER and ANALYTICS_ID are set (site/head.js).
//
// ALLOWED is the whole list of what can ever be sent: an event that isn't in it is dropped, and so
// is any property or value that isn't. File names, sizes, dimensions, colours and typed text
// therefore can't end up in an event, even by mistake.
import { PRO_FEATURES } from '../pro/proFeatures';
import { GUIDES } from '../site/guides';

const TOOLS = ['profile-pic', 'convert', 'vector', 'gif', 'remove-bg', 'compress-pdf', 'json-csv', 'editor', 'products', 'enhance'];
const FORMATS = ['png', 'jpg', 'webp', 'avif', 'svg', 'ico', 'gif', 'pdf', 'csv', 'zip', 'project'];

export const guideSlug = (path) => path.replace(/^\/guides\//, '');

const ALLOWED = {
  tool_start: { tool: TOOLS },
  // A format that isn't on the list (MP4, WebM, JXL…) is left out; the export still counts.
  tool_export: { tool: TOOLS, format: FORMATS },
  // Photo Editor: layers were made, by finding all objects or by picking one.
  editor_layers: { how: ['all', 'pick'] },
  // Photo Editor: a photo was enhanced.
  editor_enhance: {},
  // Photo Editor: AI fill gave a picture.
  editor_ai_fill: {},
  // Photo Editor: which AI style gave a picture.
  editor_ai_style: { style: ['game', 'manga', 'anime', 'cyber', 'eighties', 'sixties', 'soul', 'comic'] },
  // Photo Editor: which style was put on a picture.
  editor_style: { style: ['posterize', 'ink', 'cel', 'twotone', 'scanline', 'screen', 'sepia', 'halftone'] },
  // Photo Editor: which template a post was made from.
  editor_template: { template: ['headline', 'split', 'sale', 'quote', 'product', 'event', 'tips', 'review'] },
  // Photo Editor: a picture was saved bigger or sharper.
  editor_bigger: { size: ['1x', '2x', '4x'] },
  pro_hint_click: { tool: TOOLS, feature: PRO_FEATURES.map((f) => f.id) },
  pro_cta_click: { location: ['nav', 'home', 'tool', 'footer', 'about', 'guide'] },
  pro_checkout_start: {},
  pro_unlock: {},
  // The checkout for a pack of AI credits was opened, and paid.
  credits_checkout_start: {},
  credits_bought: {},
  tip_click: {},
  guide_cta_click: { guide: GUIDES.map((g) => guideSlug(g.path)) }
};

const allowedProps = (name, props) =>
  Object.fromEntries(Object.entries(ALLOWED[name]).filter(([key, values]) => values.includes(props?.[key])).map(([key]) => [key, props[key]]));

export const track = (name, rawProps) => {
  if (typeof window === 'undefined' || !Object.hasOwn(ALLOWED, name)) return;
  try {
    const props = allowedProps(name, rawProps);
    const hasProps = Object.keys(props).length > 0;
    // Kept for debugging and tests: window.__rsEvents lists every event this page sent.
    (window.__rsEvents = window.__rsEvents || []).push({ name, props, at: Date.now() });
    if (typeof window.plausible === 'function') window.plausible(name, hasProps ? { props } : undefined);
    else if (window.umami && typeof window.umami.track === 'function') window.umami.track(name, hasProps ? props : undefined);
    // Cloudflare Web Analytics has no custom events; page views only.
  } catch {
    // Analytics must never break a tool.
  }
};

// Once per tool per page view: the first file added or the first edit.
const startedTools = new Set();
export const trackToolStart = (tool) => {
  if (startedTools.has(tool)) return;
  startedTools.add(tool);
  track('tool_start', { tool });
};

/** A finished download. Also announced in the page only, for the notes under the download buttons. */
export const trackExport = (tool, format) => {
  trackToolStart(tool);
  track('tool_export', { tool, format });
  try {
    window.dispatchEvent(new CustomEvent('rynell:export', { detail: { tool } }));
  } catch {
    // A note that doesn't show must never break an export.
  }
};
