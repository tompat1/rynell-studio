// Pro extras for Vector: outline mode and a smaller SVG. Both take an SVG string and
// return a new one, so they sit on top of the trace and any colour or code edits.

const parseSvg = (svg) => {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  if (doc.querySelector('parsererror') || doc.documentElement.nodeName !== 'svg') return null;
  return doc;
};

const serialize = (doc) => new XMLSerializer().serializeToString(doc.documentElement);

// The drawing's long side, from the viewBox (or width and height), for line widths that
// look the same whatever size the source image was.
const drawingSize = (root) => {
  const vb = (root.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  if (vb.length === 4 && vb.every(Number.isFinite)) return Math.max(vb[2], vb[3]) || 1000;
  const w = parseFloat(root.getAttribute('width'));
  const h = parseFloat(root.getAttribute('height'));
  return Math.max(Number.isFinite(w) ? w : 0, Number.isFinite(h) ? h : 0) || 1000;
};

const isHidden = (el) => el.getAttribute('opacity') === '0' || el.getAttribute('fill') === 'none';

export const OUTLINE_WIDTH = { min: 1, max: 12, step: 0.5, initial: 3 };

export const OUTLINE_COLOURS = [
  { id: 'layers', label: 'Layer colours' },
  { id: 'black', label: 'Black' }
];

/**
 * Filled shapes become strokes only: every visible path keeps its outline and loses its fill.
 * `width` is in thousandths of the drawing's long side, so 3 is a 3 px line on a 1000 px image.
 */
export const outlineSvg = (svg, { width = OUTLINE_WIDTH.initial, colour = 'layers' } = {}) => {
  const doc = parseSvg(svg);
  if (!doc) return svg;
  const root = doc.documentElement;
  const strokeWidth = Number(((width / 1000) * drawingSize(root)).toFixed(2));
  root.querySelectorAll('path').forEach((el) => {
    if (isHidden(el)) {
      el.remove();
      return;
    }
    const fill = el.getAttribute('fill') || '#000';
    el.setAttribute('fill', 'none');
    el.setAttribute('stroke', colour === 'black' ? '#000' : fill);
    el.setAttribute('stroke-width', String(strokeWidth));
    el.setAttribute('stroke-linejoin', 'round');
    el.setAttribute('stroke-linecap', 'round');
    el.removeAttribute('fill-rule');
  });
  return serialize(doc);
};

export const PRECISION = { min: 0, max: 3, initial: 1 };

const PATH_TOKEN = /([MmLlHhVvCcSsQqTtZz])|(-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)/g;

const formatNumber = (n, decimals) => {
  let s = Number(n.toFixed(decimals)).toString();
  if (s === '-0') s = '0';
  return s.replace(/^(-?)0\./, '$1.');
};

// Rounds every number in a path and writes it with as few separators as SVG allows.
// Arc commands carry flags that can be written without spaces, so those paths are left alone.
export const compactPath = (d, decimals) => {
  if (/[Aa]/.test(d)) return d;
  let out = '';
  let prev = null; // 'cmd' or the previous number as written
  for (const [, cmd, num] of d.matchAll(PATH_TOKEN)) {
    if (cmd) {
      out += cmd;
      prev = 'cmd';
      continue;
    }
    const s = formatNumber(Number(num), decimals);
    const needsSpace = prev !== null && prev !== 'cmd' && !s.startsWith('-') && !(s.startsWith('.') && prev.includes('.'));
    out += (needsSpace ? ' ' : '') + s;
    prev = s;
  }
  return out;
};

const shortColour = (value) => {
  if (!value) return value;
  let hex = value.trim().toLowerCase();
  const m = hex.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/);
  if (m) {
    if (m[4] !== undefined && Number(m[4]) !== 1) return value;
    hex = `#${m.slice(1, 4).map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`;
  }
  const six = hex.match(/^#([0-9a-f])\1([0-9a-f])\2([0-9a-f])\3$/);
  return six ? `#${six[1]}${six[2]}${six[3]}` : hex;
};

const DROP_ATTRS = { opacity: '1', 'fill-opacity': '1', 'stroke-opacity': '1' };
const ROOT_DROP = ['desc', 'version', 'xml:space', 'shape-rendering'];

const sameStyle = (a, b) => {
  if (a.attributes.length !== b.attributes.length) return false;
  for (const attr of a.attributes) {
    if (attr.name === 'd') continue;
    if (b.getAttribute(attr.name) !== attr.value) return false;
  }
  return true;
};

/**
 * A smaller SVG that draws the same: numbers rounded to `decimals`, colours shortened,
 * default attributes and invisible shapes dropped, and neighbouring paths with the same
 * look merged into one. Only neighbours merge, so the stacking order stays as it was.
 */
export const optimizeSvg = (svg, { decimals = PRECISION.initial, merge = true } = {}) => {
  const doc = parseSvg(svg);
  if (!doc) return svg;
  const root = doc.documentElement;
  ROOT_DROP.forEach((name) => root.removeAttribute(name));
  root.querySelectorAll('metadata, title, desc').forEach((el) => el.remove());

  root.querySelectorAll('path').forEach((el) => {
    if (el.getAttribute('opacity') === '0' || !(el.getAttribute('d') || '').trim()) {
      el.remove();
      return;
    }
    // Tracers write opacity as a byte over 255 (0.996078…). Three decimals keeps the look;
    // rounding 0.996 up to 1 changes how stacked edges blend.
    ['opacity', 'fill-opacity', 'stroke-opacity'].forEach((name) => {
      if (el.hasAttribute(name)) el.setAttribute(name, formatNumber(Number(el.getAttribute(name)), 3));
    });
    for (const [name, value] of Object.entries(DROP_ATTRS)) {
      if (el.getAttribute(name) === value) el.removeAttribute(name);
    }
    ['fill', 'stroke'].forEach((name) => {
      if (el.hasAttribute(name)) el.setAttribute(name, shortColour(el.getAttribute(name)));
    });
    if (el.hasAttribute('stroke-width')) {
      el.setAttribute('stroke-width', formatNumber(Number(el.getAttribute('stroke-width')), Math.max(decimals, 1)));
    }
    el.setAttribute('d', compactPath(el.getAttribute('d'), decimals));
  });

  // Merge runs of neighbouring paths that only differ in their shape.
  const paths = merge ? [...root.querySelectorAll('path')] : [];
  for (let i = 0; i < paths.length; i += 1) {
    const el = paths[i];
    if (!el.parentNode) continue;
    let next = el.nextElementSibling;
    while (next && next.nodeName === 'path' && sameStyle(el, next)) {
      el.setAttribute('d', el.getAttribute('d') + next.getAttribute('d'));
      const gone = next;
      next = next.nextElementSibling;
      gone.remove();
    }
  }

  // Whitespace between tags.
  const walker = doc.createTreeWalker(root, 4 /* NodeFilter.SHOW_TEXT */);
  const blanks = [];
  while (walker.nextNode()) if (!walker.currentNode.nodeValue.trim()) blanks.push(walker.currentNode);
  blanks.forEach((n) => n.remove());
  return serialize(doc);
};
