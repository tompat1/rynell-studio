// Prepares a hole for AI fill, sends it, and fits the answer back into the picture.
import { boxMean, bounds, dilate, resample } from './masks.js';

const LONG = 1024;
const canvasOf = (w, h) => new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });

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

const VERSIONS = 3; // the model is hit and miss, and cheap

async function ask(image, width, height, seed) {
  const form = new FormData();
  form.append('image', image, 'photo.png');
  form.append('width', width);
  form.append('height', height);
  form.append('seed', seed);
  let res;
  try {
    res = await fetch('/api/fill', { method: 'POST', body: form, signal: AbortSignal.timeout(60000) });
  } catch {
    throw new Error('AI fill could not be reached.');
  }
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'AI fill is not running.');
  return createImageBitmap(await res.blob());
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

/**
 * Fills the opaque parts of `hole` in `scene` (both 2d contexts of the same size).
 * Returns { canvas, x, y } with only the filled pixels, or null if there is no hole.
 */
export async function aiFill(scene, hole, seed) {
  const { width: W, height: H } = scene.canvas;
  const all = hole.getImageData(0, 0, W, H).data;
  const mask = new Uint8Array(W * H).map((_, i) => (all[i * 4 + 3] > 127 ? 1 : 0));
  const b = bounds(mask, W, H);
  if (!b) return null;
  const c = cropFor(b, W, H);
  const s = LONG / Math.max(c.w, c.h);
  const tw = Math.max(256, Math.round((c.w * s) / 16) * 16);
  const th = Math.max(256, Math.round((c.h * s) / 16) * 16);

  const known = scene.getImageData(c.x, c.y, c.w, c.h);
  const cut = new Uint8Array(c.w * c.h);
  for (let y = 0; y < c.h; y++) cut.set(mask.subarray((y + c.y) * W + c.x, (y + c.y) * W + c.x + c.w), y * c.w);
  const open = canvasOf(c.w, c.h);
  const oi = open.createImageData(c.w, c.h);
  dilate(cut, c.w, c.h, 1).forEach((v, i) => { if (!v) oi.data.set([known.data[i * 4], known.data[i * 4 + 1], known.data[i * 4 + 2], 255], i * 4); });
  open.putImageData(oi, 0, 0);
  const send = canvasOf(tw, th);
  send.imageSmoothingQuality = 'high';
  send.drawImage(spread(open.canvas), 0, 0, tw, th);
  const image = await send.canvas.convertToBlob({ type: 'image/png' });
  const answers = await Promise.allSettled(Array.from({ length: VERSIONS }, (_, i) => ask(image, tw, th, seed + i)));
  const good = answers.filter((a) => a.status === 'fulfilled').map((a) => a.value);
  if (!good.length) throw answers[0].reason;

  const back = canvasOf(c.w, c.h);
  back.imageSmoothingQuality = 'high';
  const edge = dilate(cut, c.w, c.h, 2);
  let px = null;
  let best = Infinity;
  for (const answer of good) {
    back.clearRect(0, 0, c.w, c.h);
    back.drawImage(answer, 0, 0, c.w, c.h);
    const one = back.getImageData(0, 0, c.w, c.h);
    matchColours(one.data, known.data, edge, c.w, c.h);
    const score = seam(one.data, known.data, cut, c.w, c.h);
    if (score < best) { best = score; px = one; }
  }
  // Fades in over the last few pixels, so the join doesn't show.
  const soft = boxMean(Float32Array.from(cut), c.w, c.h, Math.max(1, Math.min(4, Math.round(Math.max(b.w, b.h) * 0.006))));
  for (let i = 0; i < cut.length; i++) px.data[i * 4 + 3] = cut[i] ? Math.round(Math.min(1, Math.max(0, (soft[i] - 0.5) * 2)) * 255) : 0;
  back.putImageData(px, 0, 0);
  return { canvas: back.canvas, x: c.x, y: c.y };
}

