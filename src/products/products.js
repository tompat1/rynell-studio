// Product photos: the shop sizes, and how a cut-out product is put on its new background. Used for
// the previews on the page and for the finished pictures in the worker, so they always look the same.

/** `plain`: the shop wants pure white and nothing else, so the chosen background and shadow don't count. */
export const SIZES = [
  { id: 'square', name: 'Square', note: '2048 × 2048, for Shopify and most shops', w: 2048, h: 2048 },
  { id: 'amazon', name: 'Amazon main photo', note: '2000 × 2000, always pure white, no shadow', w: 2000, h: 2000, plain: true },
  { id: 'etsy', name: 'Etsy', note: '2667 × 2000', w: 2667, h: 2000 },
  { id: 'ebay', name: 'eBay', note: '1600 × 1600', w: 1600, h: 1600 },
  { id: 'instagram', name: 'Instagram', note: '1080 × 1350', w: 1080, h: 1350 }
];
export const BACKGROUNDS = [
  { id: 'white', name: 'White' },
  { id: 'grey', name: 'Light grey' },
  { id: 'studio', name: 'Studio' },
  { id: 'colour', name: 'Your colour' },
  { id: 'none', name: 'See-through' }
];
export const SHADOWS = [
  { id: 'floor', name: 'Standing' },
  { id: 'soft', name: 'Floating' },
  { id: 'none', name: 'None' }
];
export const START = { background: 'white', colour: '#ffd9c2', shadow: 'floor', fill: 85, type: 'jpg', sizes: ['square'] };
export const MAX_PHOTOS = 50;

/** What is really used for a size: a shop's own rules go first. */
export const rulesFor = (size, settings) => (size.plain ? { ...settings, background: 'white', shadow: 'none', fill: Math.max(85, settings.fill) } : settings);
/** JPG can't be see-through. */
export const typeFor = (size, settings) => (settings.type === 'jpg' && rulesFor(size, settings).background === 'none' ? 'png' : settings.type);

function background(g, { background: kind, colour }, w, h) {
  if (kind === 'none') { g.clearRect(0, 0, w, h); return; }
  g.fillStyle = { white: '#fff', grey: '#f1f1f1', studio: '#f4f3f1', colour }[kind];
  g.fillRect(0, 0, w, h);
  if (kind !== 'studio') return;
  // A backdrop paper: light in the middle, and a floor that starts behind the product.
  const light = g.createRadialGradient(w / 2, h * 0.42, 0, w / 2, h * 0.42, Math.max(w, h) * 0.75);
  light.addColorStop(0, '#ffffff');
  light.addColorStop(1, '#d9d7d3');
  g.fillStyle = light;
  g.fillRect(0, 0, w, h);
  const floor = g.createLinearGradient(0, h * 0.62, 0, h);
  floor.addColorStop(0, '#0000');
  floor.addColorStop(1, '#00000014');
  g.fillStyle = floor;
  g.fillRect(0, 0, w, h);
}

/** Only the shadow of a picture: the picture itself is drawn outside the canvas. */
function shade(g, image, [sx, sy, sw, sh], [x, y, w, h], { blur, strength }) {
  const away = g.canvas.width * 3;
  g.save();
  g.shadowColor = `rgba(20, 16, 12, ${strength})`;
  g.shadowBlur = blur;
  g.shadowOffsetX = away;
  g.drawImage(image, sx, sy, sw, sh, x - away, y, w, h);
  g.restore();
}

/** Where the product goes: as big as `fill` percent of the picture allows, in the middle. */
export function placeFor(image, size, { fill }) {
  const s = Math.min((size.w * fill) / 100 / image.width, (size.h * fill) / 100 / image.height);
  const [w, h] = [image.width * s, image.height * s];
  return { x: (size.w - w) / 2, y: (size.h - h) / 2, w, h };
}

/** Draws the finished picture to fill the context's canvas, which has the shape of `size`. */
export function compose(g, image, size, settings) {
  const rules = rulesFor(size, settings);
  const { width: W, height: H } = g.canvas;
  const at = placeFor(image, { w: W, h: H }, rules);
  g.imageSmoothingQuality = 'high';
  background(g, rules, W, H);
  const all = [0, 0, image.width, image.height];
  const unit = Math.min(W, H);
  if (rules.shadow === 'soft') shade(g, image, all, [at.x, at.y + unit * 0.02, at.w, at.h], { blur: unit * 0.045, strength: 0.32 });
  if (rules.shadow === 'floor') {
    // The lowest part of the product, pressed flat: wide and faint, then narrow and dark where it stands.
    const slice = (part) => [0, image.height * (1 - part), image.width, image.height * part];
    const tall = Math.min(at.w * 0.12, at.h * 0.2);
    shade(g, image, slice(0.16), [at.x - at.w * 0.01, at.y + at.h - tall * 0.55, at.w * 1.02, tall], { blur: unit * 0.04, strength: 0.38 });
    shade(g, image, slice(0.04), [at.x + at.w * 0.02, at.y + at.h - tall * 0.2, at.w * 0.96, tall * 0.3], { blur: unit * 0.01, strength: 0.42 });
  }
  g.drawImage(image, at.x, at.y, at.w, at.h);
}

/** File names without the ending, each one once: two photos called "mug" become "mug" and "mug-2". */
export function uniqueNames(names) {
  const used = new Set();
  return names.map((name) => {
    const base = name.replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'product';
    let mine = base;
    for (let n = 2; used.has(mine.toLowerCase()); n++) mine = `${base}-${n}`;
    used.add(mine.toLowerCase());
    return mine;
  });
}
