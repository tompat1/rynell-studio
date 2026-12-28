// One-click enhance: better light, colour and sharpness. No AI: the photo is measured once, and the
// same plain sums are done for every pixel, so a photo and the things cut out of it stay alike.
//
//   recipe: { gain: [r, g, b], black, white, bend, contrast, vivid, sharp, noise }   what this photo needs
//   fix:    { recipe, strength }   on the photo or a layer in the editor; strength is 0 to 100
//
// Used by the editor and by the worker of the batch page.
import { boxMean } from './masks.js';
import { Sheet, draw, drawSized } from './sheet.js';

const SMALL = 256; // the longest side of the copy that is measured
const ROWS = 512; // a big photo is done in strips, to save memory
const fit = (v, low, high) => Math.min(high, Math.max(low, v));
const reading = (w, h) => new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
const lumaOf = (r, g, b) => r * 0.299 + g * 0.587 + b * 0.114;

/** What light and colour need, from a small copy (RGBA). */
export function light(px) {
  const all = [];
  const tops = []; // the same with the strongest colour: skin burns out in red long before it is light
  const grey = [0, 0, 0, 0]; // sums over spots that are nearly grey, and how many
  let colour = 0;
  let count = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue;
    const [r, g, b] = [px[i] / 255, px[i + 1] / 255, px[i + 2] / 255];
    const l = lumaOf(r, g, b);
    const top = Math.max(r, g, b);
    const spread = top - Math.min(r, g, b);
    count++;
    colour += spread;
    all.push(l);
    tops.push(l * 0.35 + top * 0.65);
    // Something that should be grey tells which colour the light has. Not if it is nearly black or burnt out.
    if (l > 0.12 && top < 0.97 && spread / top < 0.4) {
      const w = Math.min(1, (0.4 - spread / top) / 0.1) * l * l; // the lightest parts tell the most
      grey[0] += r * w; grey[1] += g * w; grey[2] += b * w; grey[3] += w;
    }
  }
  const nothing = { gain: [1, 1, 1], black: 0, white: 1, bend: 1, contrast: 0, vivid: 0 };
  if (count < 50) return nothing;
  all.sort((a, b) => a - b);
  tops.sort((a, b) => a - b);
  const at = (part) => all[Math.floor(part * (all.length - 1))];
  if (at(0.99) - at(0.01) < 0.04) return nothing; // one flat colour
  colour /= count;

  // Most of the way to neutral, and only as far as light normally goes: a sunset stays a sunset.
  const sure = fit(grey[3] / count / 0.03, 0, 1) * (colour < 0.012 ? 0 : 1);
  const mean = lumaOf(...grey) / (grey[3] || 1);
  // Blue is as often a sky or a shirt as it is the light, and warmer skin soon looks orange.
  const much = grey[2] > grey[0] ? 0.35 : 0.75;
  const gain = [0, 1, 2].map((k) => (sure ? 1 + (fit((mean * grey[3]) / grey[k], 0.8, 1.4) - 1) * much * sure : 1));

  const black = fit(at(0.004) - 0.012, 0, 0.16);
  const brightest = tops[Math.floor(0.995 * (tops.length - 1))];
  const white = fit(brightest + 0.02 + (1 - brightest) * 0.14, Math.max(0.45, black + 0.3), 1);
  const level = (v) => fit((v - black) / (white - black), 0, 1);
  // The middle, without what is white paper or black night anyway.
  const inner = all.map(level).filter((v) => v > 0.03 && v < 0.95);
  const middle = inner.length > count * 0.1 ? inner[Math.floor(inner.length / 2)] : 0.45;
  const goal = middle < 0.42 ? middle + (0.42 - middle) * 0.62 : middle > 0.62 ? middle - (middle - 0.62) * 0.3 : middle;
  const bend = fit(Math.log(goal) / Math.log(fit(middle, 0.02, 0.98)), 0.55, 1.04);
  const range = level(at(0.9)) ** bend - level(at(0.1)) ** bend;
  return {
    gain, black, white, bend,
    contrast: fit((0.78 - range) * 0.55, 0.05, 0.24),
    vivid: colour < 0.012 ? 0 : fit((0.30 - colour) * 1.5, 0.04, 0.32)
  };
}

/** How sharp and how grainy a photo is, from a few parts of it at full size: [{ data, w, h }]. */
export function detail(parts) {
  const all = [];
  for (const { data, w, h } of parts) {
    const l = new Float32Array(w * h);
    for (let i = 0; i < l.length; i++) l[i] = lumaOf(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) / 255;
    const near = boxMean(l, w, h, 1);
    for (let i = 0; i < l.length; i++) all.push(Math.abs(l[i] - near[i]));
  }
  if (!all.length) return { sharp: 0, noise: 0 };
  all.sort((a, b) => a - b);
  const noise = fit(all[Math.floor(all.length * 0.4)], 0.001, 0.02); // the calm parts: only grain
  const edges = all[Math.floor(all.length * 0.97)];
  // Grainy: less, or the grain is what gets sharper. Crisp already: a little.
  return { sharp: fit(1.35 - edges * 9, 0.35, 1.2) * fit(1.25 - noise * 60, 0.25, 1), noise };
}

/** What a photo needs. `image`: a bitmap, canvas or Sheet. */
export function measure(image) {
  const { width: w, height: h } = image;
  const s = Math.min(1, SMALL / Math.max(w, h));
  const small = reading(Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s)));
  small.imageSmoothingQuality = 'high';
  drawSized(small, image, 0, 0, s);
  const side = Math.min(192, w, h);
  const parts = [[0.5, 0.5], [0.25, 0.3], [0.75, 0.3], [0.25, 0.7], [0.75, 0.7]].map(([x, y]) => {
    const c = reading(side, side);
    draw(c, image, -Math.round((w - side) * x), -Math.round((h - side) * y));
    return { data: c.getImageData(0, 0, side, side).data, w: side, h: side };
  });
  return { ...light(small.getImageData(0, 0, small.canvas.width, small.canvas.height).data), ...detail(parts) };
}

/** Is there much to do? For telling people why they see little. */
export const mild = ({ gain, black, white, bend }) => bend > 0.9 && black < 0.05 && white > 0.92 && Math.max(...gain) - Math.min(...gain) < 0.05;

/**
 * Changes pixels (RGBA, w × h) in place. `reach`: how far sharpening looks, in pixels. `from` and
 * `to`: the rows to change; the others are only looked at.
 */
export function apply(px, w, h, { recipe, strength }, reach, from = 0, to = h) {
  const { gain, black, white, bend, contrast, vivid, sharp, noise } = recipe;
  const k = strength / 100;
  const n = w * h;
  // How light each lightness becomes.
  const curve = new Float32Array(1025);
  for (let i = 0; i <= 1024; i++) {
    const t = fit((i / 1024 - black) / (white - black), 0, 1) ** bend;
    curve[i] = t + (t * t * (3 - 2 * t) - t) * contrast * 2;
  }
  const l = new Float32Array(n);
  let clear = false;
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    l[i] = lumaOf(px[p], px[p + 1], px[p + 2]) / 255;
    if (px[p + 3] < 255) clear = true;
  }
  // The lightness around each pixel. See-through ones don't count, or cut-outs would get a bright rim.
  let near = null;
  if (sharp > 0) {
    if (clear) {
      const a = new Float32Array(n);
      const la = new Float32Array(n);
      for (let i = 0; i < n; i++) { a[i] = px[i * 4 + 3] / 255; la[i] = l[i] * a[i]; }
      const share = boxMean(a, w, h, reach);
      near = boxMean(la, w, h, reach);
      for (let i = 0; i < n; i++) near[i] = share[i] > 0.002 ? near[i] / share[i] : l[i];
    } else near = boxMean(l, w, h, reach);
  }
  const edge = noise * 1.6;
  for (let i = from * w, p = i * 4; i < to * w; i++, p += 4) {
    if (px[p + 3] === 0) continue;
    let r = (px[p] / 255) * gain[0];
    let g = (px[p + 1] / 255) * gain[1];
    let b = (px[p + 2] / 255) * gain[2];
    const old = lumaOf(r, g, b);
    let now = curve[Math.min(1024, (old * 1024 + 0.5) | 0)];
    if (near) {
      const d = l[i] - near[i];
      const size = Math.abs(d);
      // Grain is left alone, and strong edges get no more than a thin line.
      if (size > edge) now += Math.sign(d) * Math.min(0.07, (size - edge) * sharp);
    }
    now = now < 0 ? 0 : now > 1 ? 1 : now;
    // Half by lightness, which keeps the colour, and half by adding, which keeps dark parts calm.
    const times = old > 0.004 ? Math.min(4, now / old) : 1;
    const plus = now - old;
    r = (r * times + r + plus) * 0.5; g = (g * times + g + plus) * 0.5; b = (b * times + b + plus) * 0.5;
    const top = Math.max(r, g, b);
    const spread = top - Math.min(r, g, b);
    if (vivid && spread > 0) {
      // Pale colours get the most. Skin gets less.
      const skin = r > g && g > b && spread < 0.55 ? 0.45 : 1;
      const v = 1 + vivid * skin * Math.max(0, 1 - spread * 1.3);
      r = now + (r - now) * v; g = now + (g - now) * v; b = now + (b - now) * v;
    }
    // A colour that gets too bright goes a little towards white instead of changing colour.
    const high = Math.max(r, g, b);
    if (high > 1 && high > now) {
      const s = (1 - now) / (high - now);
      r = now + (r - now) * s; g = now + (g - now) * s; b = now + (b - now) * s;
    }
    px[p] += (r * 255 - px[p]) * k;
    px[p + 1] += (g * 255 - px[p + 1]) * k;
    px[p + 2] += (b * 255 - px[p + 2]) * k;
  }
}

/** How far sharpening looks, for a picture where `unit` pixels are a thousandth of the photo's short side. */
const reachOf = (unit) => fit(Math.round(unit * 0.8), 1, 5);

/** A part of a picture with the fix, as a canvas: w × h from x, y. */
function part(image, fix, reach, x, y, w, h) {
  const out = new OffscreenCanvas(w, h).getContext('2d');
  // Looks a little past its sides, so parts next to each other fit.
  const left = Math.min(x, reach);
  const right = Math.min(image.width - x - w, reach);
  const wide = left + w + right;
  for (let top = 0; top < h; top += ROWS) {
    const rows = Math.min(ROWS, h - top);
    const above = Math.min(y + top, reach);
    const below = Math.min(image.height - y - top - rows, reach);
    const c = reading(wide, above + rows + below);
    draw(c, image, left - x, above - y - top);
    const data = c.getImageData(0, 0, wide, above + rows + below);
    apply(data.data, wide, above + rows + below, fix, reach, above, above + rows);
    out.putImageData(data, -left, top - above, left, above, w, rows);
  }
  return out.canvas;
}

const made = new WeakMap(); // for each picture: { key, out }
const keyOf = ({ recipe, strength }, reach) => `${strength} ${reach} ${JSON.stringify(recipe)}`;
const once = (picture, key, make) => {
  const old = made.get(picture);
  if (old?.key === key) return old.out;
  const out = make();
  made.set(picture, { key, out });
  return out;
};

/**
 * The picture with the fix, as big as it was. A Sheet stays a Sheet: after a change in one spot,
 * only that spot has to be done again. `keep`: remember the result for this picture.
 */
export function enhance(image, fix, unit, keep = true) {
  const reach = reachOf(unit);
  const key = keyOf(fix, reach);
  const all = (picture) => part(picture, fix, reach, 0, 0, picture.width, picture.height);
  if (!(image instanceof Sheet)) return keep ? once(image, key, () => all(image)) : all(image);
  const base = once(image.base, key, () => all(image.base));
  const tiles = [...image.tiles].map(([i, tile]) => {
    const { x, y, w, h } = image.cell(i);
    return [i, once(tile, key, () => part(image, fix, reach, x, y, w, h))];
  });
  return once(image, key, () => new Sheet(base, new Map(tiles)));
}
export const sameFix = (a, b) => a === b || (!a && !b) || Boolean(a && b && keyOf(a) === keyOf(b));
