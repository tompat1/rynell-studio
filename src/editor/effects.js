// Looks (a tone for a layer or the background) and effects (an outline, shadow or glow around a
// layer). Both are only drawn on top: the layer's own picture stays as it is.
//
//   look: { id, strength, tint }     fx: { kind, size, colour }
// A `fix` (enhance.js) comes before both.
// The look can also be one of the styles in styles.js.
import { applyLookToImageData } from '../pro/photoLooks';
import { enhance } from './enhance.js';
import { draw, drawSized } from './sheet.js';
import { STYLES, stylize } from './styles.js';

export const LOOKS = { bw: 'Black & white', duotone: 'Duotone', warm: 'Warm', cool: 'Cool', punchy: 'Punchy' };
/** `reach`: how far it goes around the layer, in sizes. */
export const EFFECTS = {
  sticker: { name: 'Sticker', colour: '#ffffff', size: 12, reach: 4 },
  outline: { name: 'Outline', colour: '#000000', size: 8, reach: 1.1 },
  pop: { name: 'Pop shadow', colour: '#ff6a00', size: 16, reach: 1.1 },
  shadow: { name: 'Soft shadow', colour: '#000000', size: 16, reach: 4 },
  glow: { name: 'Glow', colour: '#00e5ff', size: 16, reach: 4 }
};
const LONGEST = 8000; // browsers can't make bigger canvases safely
const QUICK = 2048; // big enough to judge a look by, while a slider is moving

const blank = (w, h) => new OffscreenCanvas(w, h).getContext('2d');

function toned(image, look, unit) {
  const drawn = Boolean(STYLES[look.id]);
  const c = new OffscreenCanvas(image.width, image.height).getContext('2d', { willReadFrequently: !drawn });
  draw(c, image);
  if (drawn) return stylize(c.canvas, look, unit);
  const data = c.getImageData(0, 0, image.width, image.height);
  c.putImageData(applyLookToImageData(data, { look: look.id, strength: look.strength, tint: look.tint }), 0, 0);
  return c.canvas;
}

/** The shape of an image in one colour. */
function filled(image, colour) {
  const c = blank(image.width, image.height);
  c.drawImage(image, 0, 0);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = colour;
  c.fillRect(0, 0, image.width, image.height);
  return c.canvas;
}

/** A shape made `r` pixels bigger all around. In steps that double, so thin things get no gaps. */
function grown(shape, r) {
  let now = shape;
  for (let done = 0, step = 1; done < r - 0.01; step *= 2) {
    const s = Math.min(step, r - done);
    const c = blank(shape.width, shape.height);
    c.drawImage(now, 0, 0);
    for (let i = 0; i < 24; i++) c.drawImage(now, Math.cos((i * Math.PI) / 12) * s, Math.sin((i * Math.PI) / 12) * s);
    now = c.canvas;
    done += s;
  }
  return now;
}

/** Draws only the shadow of an image. The image itself is drawn far outside the canvas. */
function shadowOf(c, image, { colour, blur, dx = 0, dy = 0, alpha = 1 }) {
  const away = c.canvas.width + 100;
  c.save();
  c.globalAlpha = alpha;
  c.shadowColor = colour;
  c.shadowBlur = blur;
  c.shadowOffsetX = away + dx;
  c.shadowOffsetY = dy;
  c.drawImage(image, -away, 0);
  c.restore();
}

function withEffect(image, { kind, colour }, px, pad) {
  const w = image.width + pad * 2;
  const h = image.height + pad * 2;
  const roomy = blank(w, h);
  roomy.drawImage(image, pad, pad);
  const c = blank(w, h);
  if (kind === 'sticker') {
    const edge = grown(filled(roomy.canvas, colour), px);
    shadowOf(c, edge, { colour: '#000', blur: px * 1.5, dy: px * 0.5, alpha: 0.5 });
    c.drawImage(edge, 0, 0);
  }
  if (kind === 'outline') c.drawImage(grown(filled(roomy.canvas, colour), px), 0, 0);
  if (kind === 'pop') c.drawImage(filled(roomy.canvas, colour), px, px);
  if (kind === 'shadow') shadowOf(c, roomy.canvas, { colour, blur: px * 1.6, dx: px * 0.4, dy: px * 0.7, alpha: 0.7 });
  if (kind === 'glow') for (const blur of [px * 2, px]) shadowOf(c, roomy.canvas, { colour, blur });
  c.drawImage(roomy.canvas, 0, 0);
  return c.canvas;
}

const made = new WeakMap(); // the latest result for each picture
const smaller = new WeakMap(); // a small version of each big picture

function small(image, k) {
  const c = blank(Math.round(image.width * k), Math.round(image.height * k));
  c.imageSmoothingQuality = 'high';
  drawSized(c, image, 0, 0, k);
  return c.canvas;
}

/** How far the effect goes around the picture, and its size, in the picture's own pixels. `unit` is one size. */
function measure({ bitmap, fx }, unit) {
  const e = EFFECTS[fx?.kind];
  if (!e) return { px: 0, pad: 0 };
  const room = Math.max(0, (LONGEST - Math.max(bitmap.width, bitmap.height)) / 2 - 2);
  const px = Math.min(fx.size * unit, room / e.reach);
  return { px, pad: Math.ceil(px * e.reach) + 1 };
}
export const padOf = (l, unit) => measure(l, unit).pad;

/**
 * The picture as it should look: { bitmap, pad, k }. It is `pad` wider on each side, and drawn `k`
 * times as big as asked for. `fresh`: it is being brushed. `quick`: a big one may be drawn smaller.
 */
export function dress(l, unit, { fresh = false, quick = false } = {}) {
  const { bitmap: raw, look, fx, fix } = l;
  const k = Math.min(1, QUICK / Math.max(raw.width, raw.height));
  if (quick && k < 1 && (look || fx || fix)) {
    const less = (!fresh && smaller.get(raw)) || small(raw, k);
    if (!fresh) smaller.set(raw, less);
    return { ...dress({ bitmap: less, look, fx, fix }, unit * k, { fresh }), k };
  }
  const bitmap = fix ? enhance(raw, fix, unit, !fresh) : raw;
  const old = fresh ? {} : made.get(bitmap) ?? {};
  const tone = LOOKS[look?.id] ? JSON.stringify(look) : STYLES[look?.id] ? `${JSON.stringify(look)} ${unit}` : '';
  const base = !tone ? bitmap : old.tone === tone ? old.base : toned(bitmap, look, unit);
  const { px, pad } = measure(l, unit);
  const key = px ? `${tone} ${fx.kind} ${fx.colour} ${px}` : tone;
  const out = old.key === key && old.out ? old.out : { bitmap: px ? withEffect(base, fx, px, pad) : base, pad, k: 1 };
  if (!fresh) made.set(bitmap, { tone, base, key, out });
  return out;
}
