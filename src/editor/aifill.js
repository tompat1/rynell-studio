// Prepares a hole for AI fill, sends it, and fits the answer back into the picture.
import { boxMean, bounds, dilate, resample } from './masks.js';

export const LONG = 1024; // the longest side of what the model takes and gives
const canvasOf = (w, h) => new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
const blank = (w, h) => new OffscreenCanvas(w, h).getContext('2d'); // for drawing only: much faster when it is big

/** The part of a w × h picture to send: the hole with plenty around it. */
function cropFor(b, w, h) {
  const size = Math.max(b.w, b.h);
  const side = Math.max(size * 1.9, Math.min(512, Math.max(w, h)));
  const cw = Math.round(Math.min(w, side));
  const ch = Math.round(Math.min(h, side));
  const at = (mid, len, max) => Math.round(Math.min(max - len, Math.max(0, mid - len / 2)));
  return { x: at(b.x + b.w / 2, cw, w), y: at(b.y + b.h / 2, ch, h), w: cw, h: ch };
}

/**
 * The model shifts colours and contrast a little over the whole picture. Finds that shift where the
 * picture is known and takes it out. Details never line up exactly, so cells that disagree a lot
 * are left out, and what remains may only nudge the colour. Works in place on RGBA pixels.
 */
function matchColours(filled, known, hole, w, h) {
  const s = Math.max(1, Math.round(Math.max(w, h) / 128));
  const sw = Math.ceil(w / s);
  const sh = Math.ceil(h / s);
  const n = new Float32Array(sw * sh);
  const sums = Array.from({ length: 6 }, () => new Float32Array(sw * sh));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (hole[i]) continue;
    const j = Math.floor(y / s) * sw + Math.floor(x / s);
    n[j]++;
    for (let k = 0; k < 3; k++) { sums[k][j] += filled[i * 4 + k]; sums[k + 3][j] += known[i * 4 + k]; }
  }
  const cells = [];
  for (let j = 0; j < n.length; j++) if (n[j] > s * s * 0.8) cells.push(j);
  if (cells.length < 40) return;
  for (let k = 0; k < 3; k++) {
    const from = cells.map((j) => sums[k][j] / n[j]);
    const to = cells.map((j) => sums[k + 3][j] / n[j]);
    let gain = 1;
    let add = 0;
    let use = cells.map((_, i) => i);
    for (let round = 0; round < 5; round++) {
      const mx = use.reduce((a, i) => a + from[i], 0) / use.length;
      const my = use.reduce((a, i) => a + to[i], 0) / use.length;
      let xy = 0;
      let xx = 1;
      for (const i of use) { xy += (from[i] - mx) * (to[i] - my); xx += (from[i] - mx) ** 2; }
      gain = Math.max(0.75, Math.min(1.35, xy / xx));
      add = my - gain * mx;
      const off = from.map((v, i) => Math.abs(v * gain + add - to[i]));
      const mid = [...off].sort((a, b) => a - b)[Math.floor(off.length / 2)];
      use = off.flatMap((v, i) => (v <= mid * 2 + 1 ? [i] : []));
    }
    // What is left differs slowly across the picture: follow it, but only a little.
    const rest = new Float32Array(sw * sh);
    const weight = new Float32Array(sw * sh);
    for (const i of use) { weight[cells[i]] = 1; rest[cells[i]] = Math.max(-10, Math.min(10, to[i] - from[i] * gain - add)); }
    const r = 20;
    const near = boxMean(weight, sw, sh, r);
    const local = boxMean(rest, sw, sh, r).map((v, j) => v / (near[j] + 0.05));
    const nudge = resample(boxMean(local, sw, sh, 6), sw, sh, 0, 0, w / s, h / s, w, h);
    for (let i = 0; i < w * h; i++) filled[i * 4 + k] = filled[i * 4 + k] * gain + add + nudge[i];
  }
}

/** How badly a fill joins what is around it: the colour step across the hole's edge. */
function seam(filled, known, hole, w, h) {
  const r = Math.max(3, Math.round(Math.max(w, h) * 0.012));
  const inside = Float32Array.from(hole);
  const outside = inside.map((v) => 1 - v);
  const wi = boxMean(inside, w, h, r);
  const wo = boxMean(outside, w, h, r);
  let sum = 0;
  let count = 0;
  for (let k = 0; k < 3; k++) {
    const a = boxMean(inside.map((v, i) => v * filled[i * 4 + k]), w, h, r);
    const b = boxMean(outside.map((v, i) => v * known[i * 4 + k]), w, h, r);
    for (let i = 0; i < wi.length; i += 3) {
      if (wi[i] < 0.35 || wi[i] > 0.65) continue;
      sum += Math.abs(a[i] / wi[i] - b[i] / wo[i]);
      count++;
    }
  }
  return count ? sum / count : 0;
}

/** Sends the picture and gets a few versions back: { images, left }. `left` is missing when nobody counts. */
export async function ask({ url, who, name: what = 'AI fill' }, image, width, height, seed, more = {}) {
  const form = new FormData();
  for (const [name, value] of Object.entries({ width, height, seed, ...more, ...who() })) form.append(name, value);
  form.append('image', image, 'photo.png');
  let res;
  try {
    res = await fetch(url, { method: 'POST', body: form, signal: AbortSignal.timeout(60000) });
  } catch {
    throw new Error(`${what} could not be reached.`);
  }
  const answer = await res.json().catch(() => ({}));
  if (!res.ok || !answer.images?.length) throw new Error(answer.error || `${what} did not work.`);
  const pictures = answer.images.map((data) => createImageBitmap(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))])));
  return { images: await Promise.all(pictures), left: answer.left };
}

/**
 * Fills the see-through part of a picture with a smooth blur of what is around it: shrinks it step
 * by step until nothing is see-through, then puts the sharper sizes back on top. With a plain
 * coloured hole, the model tends to paint a thing with the shape of the hole.
 */
function spread(picture) {
  const sizes = [picture];
  while (Math.min(sizes.at(-1).width, sizes.at(-1).height) > 2) {
    const big = sizes.at(-1);
    const c = canvasOf(Math.max(1, big.width >> 1), Math.max(1, big.height >> 1));
    c.imageSmoothingQuality = 'high';
    c.drawImage(big, 0, 0, c.canvas.width, c.canvas.height);
    sizes.push(c.canvas);
  }
  const one = canvasOf(1, 1);
  one.drawImage(sizes.at(-1), 0, 0, 1, 1);
  const [r, g, b] = one.getImageData(0, 0, 1, 1).data;
  one.fillStyle = `rgb(${r} ${g} ${b})`;
  one.fillRect(0, 0, 1, 1);
  let below = one.canvas;
  for (const size of sizes.reverse()) {
    const c = canvasOf(size.width, size.height);
    c.imageSmoothingQuality = 'high';
    c.drawImage(below, 0, 0, size.width, size.height);
    c.drawImage(size, 0, 0);
    below = c.canvas;
  }
  return below;
}

/** Part of a picture, drawn at its own size by `paint`. */
function partOf(paint, { x, y, w, h }) {
  const c = blank(w, h);
  c.translate(-x, -y);
  paint(c);
  c.setTransform(1, 0, 0, 1, 0, 0);
  return c.canvas;
}

function sized(picture, w, h) {
  const c = canvasOf(w, h);
  c.imageSmoothingQuality = 'high';
  c.drawImage(picture, 0, 0, w, h);
  return c;
}

/** Around the hole, in whole pixels. Found on a small copy, so it is a little roomy. Null if there is no hole. */
function boundsOf(hole, w, h) {
  const k = Math.min(1, LONG / Math.max(w, h));
  const sw = Math.ceil(w * k);
  const sh = Math.ceil(h * k);
  const c = canvasOf(sw, sh);
  c.imageSmoothingQuality = 'high';
  c.scale(k, k);
  hole(c);
  const { data } = c.getImageData(0, 0, sw, sh);
  const b = bounds(new Uint8Array(sw * sh).map((_, i) => (data[i * 4 + 3] > 64 ? 1 : 0)), sw, sh);
  if (!b) return null;
  const room = k < 1 ? 2 : 0;
  const x = Math.max(0, Math.floor((b.x - room) / k));
  const y = Math.max(0, Math.floor((b.y - room) / k));
  return { x, y, w: Math.min(w, Math.ceil((b.x + b.w + room) / k)) - x, h: Math.min(h, Math.ceil((b.y + b.h + room) / k)) - y };
}

/** Keeps the picture only inside the hole, and fades it in over the hole's last `r` pixels, so the join doesn't show. */
function keepInside(c, hole, r) {
  const { width: w, height: h } = c.canvas;
  const outside = blank(w, h);
  outside.fillRect(0, 0, w, h);
  outside.globalCompositeOperation = 'destination-out';
  outside.drawImage(hole, 0, 0);
  // How much of what is around each pixel lies outside, times two: a few shifted copies on top of each other.
  const near = blank(w, h);
  near.globalCompositeOperation = 'lighter';
  near.globalAlpha = 2 / 16;
  for (let i = 0; i < 16; i++) {
    const far = i % 2 ? r : r / 2;
    near.drawImage(outside.canvas, Math.round(far * Math.cos((i * Math.PI) / 8)), Math.round(far * Math.sin((i * Math.PI) / 8)));
  }
  c.globalCompositeOperation = 'destination-out';
  c.drawImage(near.canvas, 0, 0);
  c.drawImage(outside.canvas, 0, 0);
  c.globalCompositeOperation = 'source-over';
}

/**
 * Fills a hole. `scene` and `hole` draw the picture and the hole in it (opaque), both w × h, on a 2d
 * context. `service` is { url, who }: where to send it, and a function with the fields that say who asks.
 * Returns { canvas, x, y, left } with only the filled pixels, or null if there is no hole.
 * The model's answer is never bigger than 1024 pixels, so everything is worked out at that size;
 * only the last step is done at the size of the photo.
 */
export async function aiFill({ w: W, h: H, scene, hole }, service, seed) {
  const b = boundsOf(hole, W, H);
  if (!b) return null;
  const c = cropFor(b, W, H);
  const s = LONG / Math.max(c.w, c.h);
  const tw = Math.max(256, Math.round((c.w * s) / 16) * 16);
  const th = Math.max(256, Math.round((c.h * s) / 16) * 16);

  const known = sized(partOf(scene, c), tw, th).getImageData(0, 0, tw, th);
  const gap = sized(partOf(hole, c), tw, th).getImageData(0, 0, tw, th).data;
  const cut = new Uint8Array(tw * th).map((_, i) => (gap[i * 4 + 3] > 127 ? 1 : 0));
  const open = canvasOf(tw, th);
  const oi = open.createImageData(tw, th);
  const near = Math.max(1, Math.round(s));
  dilate(cut, tw, th, near).forEach((v, i) => { if (!v) oi.data.set([known.data[i * 4], known.data[i * 4 + 1], known.data[i * 4 + 2], 255], i * 4); });
  open.putImageData(oi, 0, 0);
  const image = await spread(open.canvas).convertToBlob({ type: 'image/png' });
  const { images, left } = await ask(service, image, tw, th, seed);

  const edge = dilate(cut, tw, th, near * 2);
  let px = null;
  let best = Infinity;
  for (const answer of images) {
    const one = sized(answer, tw, th).getImageData(0, 0, tw, th);
    answer.close();
    matchColours(one.data, known.data, edge, tw, th);
    const score = seam(one.data, known.data, cut, tw, th);
    if (score < best) { best = score; px = one; }
  }
  open.putImageData(px, 0, 0);

  const x = Math.max(0, b.x - 8);
  const y = Math.max(0, b.y - 8);
  const at = { x, y, w: Math.min(W, b.x + b.w + 8) - x, h: Math.min(H, b.y + b.h + 8) - y };
  const out = blank(at.w, at.h);
  out.imageSmoothingQuality = 'high';
  out.drawImage(open.canvas, c.x - x, c.y - y, c.w, c.h);
  keepInside(out, partOf(hole, at), Math.max(1, Math.min(4, Math.round(Math.max(b.w, b.h) * 0.006))));
  return { canvas: out.canvas, x, y, left };
}
