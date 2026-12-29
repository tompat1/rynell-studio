// Looks (a tone for a layer or the background) and effects (shadows, a halo, an edge … for a layer).
// Both are only drawn on top: the layer's own picture stays as it is.
//
//   look: { id, strength, tint }     fx: [{ kind, size, colour, opacity, … }], one of each kind at most
//
// Sizes and distances are in thousandths of the photo's short side, opacity and spread in %, and the
// angle says where a shadow falls: 0 is to the right, 90 straight down.
// A `fix` (enhance.js) comes before both.
// The look can also be one of the styles in styles.js.
import { applyLookToImageData } from '../pro/photoLooks';
import { enhance } from './enhance.js';
import { draw, drawSized } from './sheet.js';
import { STYLES, stylize } from './styles.js';

export const LOOKS = { bw: 'Black & white', duotone: 'Duotone', warm: 'Warm', cool: 'Cool', punchy: 'Punchy' };
/** The effects, and what each one starts with. Everything but the name is a setting. */
export const EFFECTS = {
  shadow: { name: 'Drop shadow', colour: '#000000', opacity: 70, size: 16, distance: 13, angle: 60, spread: 0 },
  glow: { name: 'Halo', colour: '#00e5ff', opacity: 100, size: 16, spread: 0 },
  outline: { name: 'Outline', colour: '#000000', opacity: 100, size: 8 },
  sticker: { name: 'Sticker edge', colour: '#ffffff', opacity: 100, size: 12 },
  pop: { name: 'Pop shadow', colour: '#ff6a00', opacity: 100, distance: 23, angle: 45 },
  block: { name: '3D block', colour: '#0a4fd6', opacity: 100, distance: 30, angle: 45 },
  innerShadow: { name: 'Inner shadow', colour: '#000000', opacity: 70, size: 10, distance: 10, angle: 60 },
  innerGlow: { name: 'Inner glow', colour: '#ffffff', opacity: 80, size: 16 }
};
/** The settings with a slider: [name, lowest, highest, unit]. */
export const SETTINGS = { opacity: ['Opacity', 0, 100, '%'], size: ['Size', 0, 100, ''], spread: ['Spread', 0, 100, '%'], distance: ['Distance', 0, 150, ''], angle: ['Angle', 0, 360, '°'] };
/** What an effect starts with, as a setting of a layer. */
export const effect = (kind) => Object.fromEntries([['kind', kind], ...Object.entries(EFFECTS[kind]).filter(([key]) => key !== 'name')]);

/** The effects of a layer. Projects saved before 2026-12-29 have one, with only a size and a colour. */
export function effectsOf({ fx }) {
  if (Array.isArray(fx)) return fx;
  if (!EFFECTS[fx?.kind]) return [];
  const far = { shadow: 0.806, pop: Math.SQRT2 }[fx.kind];
  return [{ ...effect(fx.kind), ...fx, ...(far && { distance: fx.size * far }) }];
}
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

/** How far something falls. */
const fall = ({ distance, angle }, px) => ({ dx: Math.cos((angle * Math.PI) / 180) * distance * px, dy: Math.sin((angle * Math.PI) / 180) * distance * px });

/** A shape and everything it passes on its way to (dx, dy). In steps that double. */
function dragged(shape, dx, dy) {
  let now = shape;
  const far = Math.hypot(dx, dy);
  for (let done = 0, step = 1; done < far - 0.01; step *= 2) {
    const s = Math.min(step, far - done);
    const c = blank(shape.width, shape.height);
    c.drawImage(now, 0, 0);
    c.drawImage(now, (dx / far) * s, (dy / far) * s);
    now = c.canvas;
    done += s;
  }
  return now;
}

/** Draws the shadow or glow of the edge, on the inside of the picture. */
function inner(c, image, { colour, blur, dx, dy, alpha }) {
  const around = blank(image.width, image.height);
  around.fillRect(0, 0, image.width, image.height);
  around.globalCompositeOperation = 'destination-out';
  around.drawImage(image, 0, 0);
  const dark = blank(image.width, image.height);
  shadowOf(dark, around.canvas, { colour, blur, dx, dy });
  dark.globalCompositeOperation = 'destination-in';
  dark.drawImage(image, 0, 0);
  c.save();
  c.globalAlpha = alpha;
  c.globalCompositeOperation = 'source-atop';
  c.drawImage(dark.canvas, 0, 0);
  c.restore();
}

/** The picture with its effects. `px`: one size in its own pixels. From back to front: shadow, halo, 3D, edges. */
function withEffects(image, effects, px, pad) {
  const w = image.width + pad * 2;
  const h = image.height + pad * 2;
  const by = Object.fromEntries(effects.map((e) => [e.kind, { ...e, alpha: e.opacity / 100 }]));
  const roomy = blank(w, h);
  roomy.drawImage(image, pad, pad);
  const raw = roomy.canvas;
  let shape = raw; // what throws the shadow: the picture with the edges around it
  const behind = []; // from front to back
  if (by.outline?.size) {
    const edge = grown(filled(shape, by.outline.colour), by.outline.size * px);
    behind.push((c) => { c.globalAlpha = by.outline.alpha; c.drawImage(edge, 0, 0); });
    shape = edge;
  }
  if (by.sticker?.size) {
    const r = by.sticker.size * px;
    const edge = grown(filled(shape, by.sticker.colour), r);
    behind.push((c) => {
      shadowOf(c, edge, { colour: '#000', blur: r * 1.5, dy: r * 0.5, alpha: 0.5 * by.sticker.alpha });
      c.globalAlpha = by.sticker.alpha;
      c.drawImage(edge, 0, 0);
    });
    shape = edge;
  }
  const solid = shape;
  for (const kind of ['pop', 'block']) {
    const e = by[kind];
    if (!e?.distance) continue;
    const { dx, dy } = fall(e, px);
    const flat = filled(solid, e.colour);
    const drawn = kind === 'block' ? dragged(flat, dx, dy) : flat;
    behind.push((c) => { c.globalAlpha = e.alpha; c.drawImage(drawn, kind === 'block' ? 0 : dx, kind === 'block' ? 0 : dy); });
  }
  const spread = (e) => (e.spread && e.size ? grown(solid, (e.size * px * e.spread) / 100) : solid);
  if (by.glow) {
    const from = spread(by.glow);
    behind.push((c) => { for (const blur of [2, 1]) shadowOf(c, from, { colour: by.glow.colour, blur: by.glow.size * px * blur, alpha: by.glow.alpha }); });
  }
  if (by.shadow) behind.push((c) => shadowOf(c, spread(by.shadow), { colour: by.shadow.colour, blur: by.shadow.size * px * 1.6, ...fall(by.shadow, px), alpha: by.shadow.alpha }));

  const c = blank(w, h);
  for (const draw of behind.reverse()) {
    c.save();
    draw(c);
    c.restore();
  }
  if (by.innerGlow) for (const blur of [2, 1]) inner(roomy, raw, { colour: by.innerGlow.colour, blur: by.innerGlow.size * px * blur, dx: 0, dy: 0, alpha: by.innerGlow.alpha });
  if (by.innerShadow) inner(roomy, raw, { colour: by.innerShadow.colour, blur: by.innerShadow.size * px * 1.6, ...fall(by.innerShadow, px), alpha: by.innerShadow.alpha });
  c.drawImage(raw, 0, 0);
  if (!by.layer) return c.canvas;
  const faded = blank(w, h);
  faded.globalAlpha = by.layer.alpha;
  faded.drawImage(c.canvas, 0, 0);
  return faded.canvas;
}

const made = new WeakMap(); // the latest result for each picture
const smaller = new WeakMap(); // a small version of each big picture

function small(image, k) {
  const c = blank(Math.round(image.width * k), Math.round(image.height * k));
  c.imageSmoothingQuality = 'high';
  drawSized(c, image, 0, 0, k);
  return c.canvas;
}

/** How far the effects go around the picture, and one size, in the picture's own pixels. */
function measure(l, unit) {
  const effects = effectsOf(l);
  if (!effects.length) return { px: 0, pad: 0 };
  const of = (kind) => ({ size: 0, distance: 0, spread: 0, ...effects.find((e) => e.kind === kind) });
  const sticker = of('sticker').size;
  const edge = of('outline').size + sticker;
  const soft = (kind, blur) => of(kind).size * (blur + of(kind).spread / 100) + of(kind).distance;
  const reach = Math.max(edge + Math.max(sticker * 3, soft('shadow', 3), soft('glow', 4), of('pop').distance, of('block').distance), soft('innerShadow', 3), soft('innerGlow', 4));
  const room = Math.max(0, (LONGEST - Math.max(l.bitmap.width, l.bitmap.height)) / 2 - 2);
  const px = Math.min(unit, room / Math.max(1, reach));
  return { px, pad: Math.ceil(px * reach) + 1 };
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
  const key = pad ? `${tone} ${JSON.stringify(fx)} ${px}` : tone;
  const out = old.key === key && old.out ? old.out : { bitmap: pad ? withEffects(base, effectsOf(l), px, pad) : base, pad, k: 1 };
  if (!fresh) made.set(bitmap, { tone, base, key, out });
  return out;
}
