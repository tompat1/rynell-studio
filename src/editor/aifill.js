// Prepares a hole for AI fill, sends it, and fits the answer back into the picture.
import { boxMean, bounds, dilate, resample } from './masks.js';

export const LONG = 1024; // the longest side of what the model takes and gives
const TINT = '#ff00c8'; // the prompt in execution/ai_fill.ts calls it bright pink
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

/** Brightness of RGBA pixels. */
const greyOf = (px) => new Float32Array(px.length / 4).map((_, i) => px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11);

/** From values known at some places (`trust` above 0) to a value everywhere: nearby ones count first, then ones further away. */
function spreadOut(trust, values, w, h, reach) {
  const seen = reach.map((r) => boxMean(trust, w, h, r));
  return values.map((value) => {
    const near = reach.map((r) => boxMean(value.map((v, i) => v * trust[i]), w, h, r));
    const out = new Float32Array(w * h);
    for (let j = reach.length - 1; j >= 0; j--) for (let i = 0; i < out.length; i++) {
      const sure = Math.min(1, seen[j][i] * 8);
      if (sure) out[i] += (near[j][i] / seen[j][i] - out[i]) * sure;
    }
    return out;
  });
}

/**
 * The model moves things a few pixels, so lines and letters would not meet at the join. Finds how far, in
 * small blocks around the hole, and pulls the answer back into place. Works in place on RGBA pixels.
 */
function lineUp(filled, known, hole, w, h) {
  const k = 2; // on a copy of half the size
  const sw = Math.floor(w / k);
  const sh = Math.floor(h / k);
  const small = (px) => {
    const g = boxMean(greyOf(px), w, h, 1);
    return new Float32Array(sw * sh).map((_, i) => g[Math.floor(i / sw) * k * w + (i % sw) * k]);
  };
  const a = small(filled);
  const b = small(known);
  const no = new Uint8Array(sw * sh).map((_, i) => hole[Math.floor(i / sw) * k * w + (i % sw) * k]);
  const around = dilate(no, sw, sh, Math.round(Math.max(sw, sh) * 0.09));
  const R = 7; // half a block
  const FAR = 9; // how far to look
  const trust = new Float32Array(sw * sh);
  const mx = new Float32Array(sw * sh);
  const my = new Float32Array(sw * sh);
  for (let y = R + FAR; y < sh - R - FAR; y += 5) for (let x = R + FAR; x < sw - R - FAR; x += 5) {
    if (!around[y * sw + x]) continue;
    let sum = 0;
    let sq = 0;
    let n = 0;
    for (let j = -R; j <= R; j += 2) for (let i = -R; i <= R; i += 2) {
      const at = (y + j) * sw + x + i;
      if (no[at]) continue;
      sum += b[at];
      sq += b[at] ** 2;
      n++;
    }
    const spread = n ? sq / n - (sum / n) ** 2 : 0;
    if (n < 40 || spread < 60) continue; // too little to see, or too even
    let best = Infinity;
    let bx = 0;
    let by = 0;
    for (let dy = -FAR; dy <= FAR; dy++) for (let dx = -FAR; dx <= FAR; dx++) {
      let off = (dx * dx + dy * dy) * n * spread * 0.0008; // when in doubt, it didn't move
      for (let j = -R; j <= R && off < best; j += 2) for (let i = -R; i <= R; i += 2) {
        const at = (y + j) * sw + x + i;
        if (!no[at]) off += (a[at + dy * sw + dx] - b[at]) ** 2;
      }
      if (off < best) { best = off; bx = dx; by = dy; }
    }
    const match = 1 - best / n / spread;
    if (match < 0.6) continue;
    const at = y * sw + x;
    trust[at] = match * 25; // each block stands for the pixels up to the next one
    mx[at] = bx * k;
    my[at] = by * k;
  }
  const reach = [0.03, 0.08, 0.25].map((f) => Math.round(Math.max(sw, sh) * f));
  const [fx, fy] = spreadOut(trust, [mx, my], sw, sh, reach).map((f) => resample(boxMean(f, sw, sh, 6), sw, sh, 0, 0, sw, sh, w, h));
  const from = filled.slice();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    const px = Math.min(w - 1.001, Math.max(0, x + fx[i]));
    const py = Math.min(h - 1.001, Math.max(0, y + fy[i]));
    const x0 = Math.floor(px);
    const y0 = Math.floor(py);
    const tx = px - x0;
    const ty = py - y0;
    const at = (y0 * w + x0) * 4;
    for (let c = 0; c < 3; c++) filled[i * 4 + c] = (from[at + c] * (1 - tx) + from[at + 4 + c] * tx) * (1 - ty) + (from[at + w * 4 + c] * (1 - tx) + from[at + w * 4 + 4 + c] * tx) * ty;
  }
}

/** How smeared a fill is next to what is around it: 0 for as much fine detail, 1 for none. */
function smear(filled, known, hole, w, h) {
  const detail = (px) => {
    const g = greyOf(px);
    const soft = boxMean(g, w, h, 2);
    return g.map((v, i) => Math.min(12, Math.abs(v - soft[i]))); // a hard edge counts no more than texture
  };
  const a = detail(filled);
  const b = detail(known);
  const around = dilate(hole, w, h, Math.round(Math.max(w, h) * 0.06));
  let inside = 0;
  let n = 0;
  let outside = 0;
  let m = 0;
  for (let i = 0; i < hole.length; i++) {
    if (hole[i]) { inside += a[i]; n++; } else if (around[i]) { outside += b[i]; m++; }
  }
  return n && m ? Math.max(0, 1 - (inside / n + 0.3) / (outside / m + 0.3)) : 0;
}

/** How far the answer is from the photo right around the hole: high when lines and things there have moved. */
function drift(filled, known, hole, w, h) {
  const around = dilate(hole, w, h, Math.round(Math.max(w, h) * 0.02));
  const a = boxMean(greyOf(filled), w, h, 1);
  const b = boxMean(greyOf(known), w, h, 1);
  let sum = 0;
  let n = 0;
  for (let i = 0; i < hole.length; i++) if (around[i] && !hole[i]) { sum += Math.min(60, Math.abs(a[i] - b[i])); n++; }
  return n ? sum / n : 0;
}

/** 1 when the object is still there, 0 when something else is in its place. */
function still(filled, gone, hole) {
  let sum = 0;
  let n = 0;
  for (let i = 0; i < hole.length; i++) if (hole[i]) { for (let k = 0; k < 3; k++) sum += Math.abs(filled[i * 4 + k] - gone[i * 4 + k]); n += 3; }
  return n ? Math.max(0, 1 - sum / n / 10) : 0;
}

/**
 * Takes the last difference in tone out of the join: it is measured around the hole, where the answer
 * and the photo show the same thing, and fades away over the inside. Works in place on RGBA pixels.
 */
function evenOut(filled, known, hole, w, h) {
  const around = dilate(hole, w, h, Math.round(Math.max(w, h) * 0.03));
  const trust = new Float32Array(w * h);
  for (let i = 0; i < trust.length; i++) {
    if (!around[i] || hole[i]) continue;
    const off = Math.max(...[0, 1, 2].map((k) => Math.abs(known[i * 4 + k] - filled[i * 4 + k])));
    trust[i] = Math.max(0, 1 - off / 40);
  }
  const reach = [0.012, 0.04, 0.12].map((f) => Math.max(2, Math.round(Math.max(w, h) * f)));
  const offs = [0, 1, 2].map((k) => trust.map((_, i) => known[i * 4 + k] - filled[i * 4 + k]));
  spreadOut(trust, offs, w, h, reach).forEach((off, k) => {
    const soft = boxMean(off, w, h, 3);
    for (let i = 0; i < soft.length; i++) filled[i * 4 + k] += Math.max(-24, Math.min(24, soft[i]));
  });
}

/** The hole and what an object leaves around it: a rim of its edge, and the ground under it, where its shadow lies. */
function withShadow(cut, w, h, rim, down) {
  const wide = dilate(cut, w, h, rim);
  const out = wide.slice();
  for (let x = 0; x < w; x++) {
    let left = 0;
    for (let y = 0; y < h; y++) {
      const i = y * w + x;
      if (wide[i]) left = down;
      else if (left > 0) { out[i] = 1; left--; }
    }
  }
  return out;
}

/** Sends the picture and gets a few versions back: { images, credits }. `credits`, { left, extra }, is missing when nobody counts. */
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
  return { images: await Promise.all(pictures), credits: Number.isInteger(answer.left) ? { left: answer.left, extra: answer.extra ?? 0 } : undefined };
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
 * How much of the answer to use, 0 to 1: all of it in the hole, fading over the rim, and under the
 * object only where the photo is darker than the answer. That is its shadow; the rest stays the photo.
 */
function shareOf(filled, known, cut, room, w, h, rim) {
  const half = Math.max(1, Math.round(rim / 2));
  const share = boxMean(Float32Array.from(dilate(cut, w, h, half + 1)), w, h, half);
  const r = Math.max(2, Math.round(rim / 2));
  const a = boxMean(greyOf(filled), w, h, r);
  const b = boxMean(greyOf(known), w, h, r);
  const dark = boxMean(a.map((v, i) => (room[i] ? Math.max(0, Math.min(1, (v - b[i] - 8) / 14)) : 0)), w, h, r);
  return share.map((v, i) => (cut[i] ? 1 : Math.max(v, Math.min(1, dark[i] * 1.5))));
}

/**
 * Fills a hole. `scene` and `hole` draw the picture and the hole in it (opaque), both w × h, on a 2d
 * context. `service` is { url, who }: where to send it, and a function with the fields that say who asks.
 * With `keep`, which draws what must not be touched, the fill also takes the rim and the shadow that the
 * object left around the hole. Without it, only the hole changes.
 * Returns { canvas, x, y, credits } with only the filled pixels, or null if there is no hole. With `keep` also
 * `reach`, a canvas of the same size that is opaque wherever something changes.
 * The model's answer is never bigger than 1024 pixels, so everything is worked out at that size;
 * only the last step is done at the size of the photo.
 */
export async function aiFill({ w: W, h: H, scene, hole, keep }, service, seed) {
  const b = boundsOf(hole, W, H);
  if (!b) return null;
  const c = cropFor(b, W, H);
  const s = LONG / Math.max(c.w, c.h);
  const tw = Math.max(256, Math.round((c.w * s) / 16) * 16);
  const th = Math.max(256, Math.round((c.h * s) / 16) * 16);

  const known = sized(partOf(scene, c), tw, th).getImageData(0, 0, tw, th);
  const maskOf = (paint) => {
    const { data } = sized(partOf(paint, c), tw, th).getImageData(0, 0, tw, th);
    return new Uint8Array(tw * th).map((_, i) => (data[i * 4 + 3] > 127 ? 1 : 0));
  };
  const cut = maskOf(hole);
  const near = Math.max(1, Math.round(s));
  const rim = Math.max(near + 4, Math.min(16, Math.round(Math.max(b.w, b.h) * s * 0.02)));
  const down = Math.min(90, Math.round(b.h * s * 0.12));
  const kept = keep && maskOf(keep);
  const room = keep ? withShadow(cut, tw, th, rim, down).map((v, i) => (kept[i] && !cut[i] ? 0 : v)) : dilate(cut, tw, th, near);
  // The model sees the object where it was, tinted pink, and is asked to take it away. With only a hole
  // it has to guess what the place looked like, and it paints things in the shape of the hole.
  const old = sized(partOf(hole, c), tw, th);
  const open = canvasOf(tw, th);
  open.putImageData(known, 0, 0);
  open.drawImage(old.canvas, 0, 0);
  const gone = open.getImageData(0, 0, tw, th).data;
  old.globalCompositeOperation = 'source-in';
  old.fillStyle = TINT;
  old.fillRect(0, 0, tw, th);
  open.globalAlpha = 0.6;
  open.drawImage(old.canvas, 0, 0);
  open.globalAlpha = 1;
  const image = await open.canvas.convertToBlob({ type: 'image/png' });
  const { images, credits } = await ask(service, image, tw, th, seed, { mark: 'tint' });

  const edge = dilate(room, tw, th, near);
  let px = null;
  let best = Infinity;
  for (const answer of images) {
    const one = sized(answer, tw, th).getImageData(0, 0, tw, th);
    answer.close();
    matchColours(one.data, known.data, edge, tw, th);
    lineUp(one.data, known.data, edge, tw, th);
    const score = seam(one.data, known.data, room, tw, th) + drift(one.data, known.data, room, tw, th) + 25 * smear(one.data, known.data, room, tw, th) + 40 * still(one.data, gone, cut);
    if (score < best) { best = score; px = one; }
  }
  evenOut(px.data, known.data, edge, tw, th);

  const more = 8 + (keep ? Math.ceil((rim * 2) / s) : 0);
  const x = Math.max(0, b.x - more);
  const y = Math.max(0, b.y - more);
  const at = { x, y, w: Math.min(W, b.x + b.w + more) - x, h: Math.min(H, b.y + b.h + more + (keep ? Math.ceil(down / s) : 0)) - y };
  let reach = null; // every pixel that changes, at all
  if (keep) {
    const share = shareOf(px.data, known.data, cut, room, tw, th, rim);
    share.forEach((v, i) => { px.data[i * 4 + 3] = Math.round(v * 255); });
    const all = canvasOf(tw, th);
    const ai = all.createImageData(tw, th);
    dilate(share.map((v) => (v > 0 ? 1 : 0)), tw, th, 2).forEach((v, i) => { ai.data[i * 4 + 3] = v * 255; });
    all.putImageData(ai, 0, 0);
    reach = blank(at.w, at.h);
    reach.imageSmoothingEnabled = false;
    reach.drawImage(all.canvas, c.x - x, c.y - y, c.w, c.h);
  }
  open.putImageData(px, 0, 0);
  const out = blank(at.w, at.h);
  out.imageSmoothingQuality = 'high';
  out.drawImage(open.canvas, c.x - x, c.y - y, c.w, c.h);
  if (keep) {
    out.globalCompositeOperation = 'destination-out';
    out.drawImage(partOf(keep, at), 0, 0);
    out.globalCompositeOperation = 'source-over';
  } else keepInside(out, partOf(hole, at), Math.max(1, Math.min(4, Math.round(Math.max(b.w, b.h) * 0.006))));
  return { canvas: out.canvas, x, y, credits, reach: reach?.canvas };
}
