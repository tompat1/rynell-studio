// Auto layers. Everything runs here, on the device; only the models are downloaded.
//
// 1. Detect whole objects (RF-DETR-Seg), then look for anything else that stands out (SlimSAM grid).
// 2. Peel the photo from front to back. For each object: cut it out with a sharp edge, fill the
//    hole (MI-GAN or LaMa), and carry on with the filled photo. So an object that was partly hidden is cut
//    from a photo where the thing in front of it is already gone.
//
// After every step, background + layers in their original places equals the original photo.
import * as ort from 'onnxruntime-web/webgpu';
import runtimeUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url';
import {
  sigmoid, area, overlap, iou, bounds, resample, threshold, boxMean, dilate, guided, guidedFilter, rows, dropIslands, fillSpecks, interiorPoints
} from './masks.js';
import { LABELS, SUPPORTS } from './labels.js';
import { NEEDED, RUNTIME, getAll, haveAll, load, sizeOf } from './files.js';

ort.env.wasm.wasmPaths = { mjs: new URL(runtimeUrl, self.location.href).href };
ort.env.logLevel = 'error';
const QUIET = { logSeverityLevel: 3 };

const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];
const DET = 384;
const SAM = 1024;
const LOW = 256; // SAM's mask size
const FILL = 512;
const MAX_FOUND = 14;
const MAX_EXTRA = 6;
const MAX_LAYERS = 10;

const post = (type, data = {}, transfer = []) => self.postMessage({ type, ...data }, transfer);

// --- models ---------------------------------------------------------------------------------
const sessions = {};
let setup = Promise.resolve(); // the runtime can only set up one WebGPU model at a time
// Safari (and every browser on an iPhone) shuts down the graphics connection under SlimSAM's encoder.
// Seen in Safari 27.2. Several processor cores are as fast there, and never failed.
const { userAgent } = self.navigator;
const SAFARI = /AppleWebKit/.test(userAgent) && !/Chrome|Chromium|Edg/.test(userAgent);
let provider = 'webgpu' in ort.env && self.navigator.gpu && !SAFARI ? 'webgpu' : 'wasm';

let runtime = null;
const getRuntime = () => (runtime ??= load(RUNTIME).then((bytes) => { ort.env.wasm.wasmBinary = bytes; }).catch((err) => { runtime = null; throw err; }));

function session(name) {
  sessions[name] ??= (async () => {
    const [bytes] = await Promise.all([load(`${name}.onnx`), getRuntime()]);
    const make = (ep) => ort.InferenceSession.create(bytes, {
      ...QUIET,
      executionProviders: [ep],
      extra: name === 'lama' ? { session: { disable_quant_qdq: '1' } } : undefined
    });
    const build = async () => {
      const t = performance.now();
      try {
        return await make(provider);
      } catch (err) {
        if (provider === 'wasm') throw err;
        console.warn(`${name}: no WebGPU, using the CPU`, err);
        return make('wasm');
      } finally {
        console.info(`${name}: set up in ${Math.round(performance.now() - t)} ms`);
      }
    };
    const mine = setup.then(build);
    setup = mine.catch(() => {});
    return mine;
  })().catch((err) => { delete sessions[name]; throw err; }); // so it can be tried again
  return sessions[name];
}

/** Runs a model. If the graphics chip gives up, the processor takes over, for good. */
async function run(name, feeds) {
  const m = await session(name);
  try {
    return await m.run(feeds);
  } catch (err) {
    if (provider === 'wasm') throw err;
    console.warn(`${name}: the graphics chip failed, using the processor from here on`, err);
    provider = 'wasm';
    for (const k of Object.keys(sessions)) delete sessions[k];
    setup = Promise.resolve();
    return (await session(name)).run(feeds);
  }
}

const timings = {};
async function timed(name, fn) {
  const t = performance.now();
  const out = await fn();
  (timings[name] ??= []).push(Math.round(performance.now() - t));
  return out;
}

// --- the photo being peeled -------------------------------------------------------------------
let W = 0, H = 0;
let cur = null; // canvas: the photo with every layer so far removed
let ctx = null;
let undoPicks = []; // for each pick, the pixels it changed
let redoPicks = []; // the same for picks that were undone
let peeled = null; // canvas: white where something was removed and filled
let job = 0; // changes with every new photo, which stops work on the old one

const canvasOf = (w, h) => new OffscreenCanvas(w, h);
const ctxOf = (c) => c.getContext('2d', { willReadFrequently: true });

/** Region (x, y, w, h) of the current photo, scaled to tw × th, as normalised planar floats. */
function planar(region, tw, th, padW = tw, padH = th, from = cur) {
  const c = canvasOf(tw, th);
  const g = ctxOf(c);
  g.imageSmoothingQuality = 'high';
  g.drawImage(from, region.x, region.y, region.w, region.h, 0, 0, tw, th);
  const px = g.getImageData(0, 0, tw, th).data;
  const out = new Float32Array(3 * padW * padH);
  for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
    const i = (y * tw + x) * 4;
    for (let k = 0; k < 3; k++) out[k * padW * padH + y * padW + x] = (px[i + k] / 255 - MEAN[k]) / STD[k];
  }
  return { data: out, px };
}

async function samEncode(region, from = cur) {
  const s = SAM / Math.max(region.w, region.h);
  const tw = Math.max(1, Math.round(region.w * s));
  const th = Math.max(1, Math.round(region.h * s));
  const { data, px } = planar(region, tw, th, SAM, SAM, from);
  const out = await timed('samEncode', () => run('sam_encoder_fp16', { pixel_values: new ort.Tensor('float32', data, [1, 3, SAM, SAM]) }));
  return { out, tw, th, px, region, from, mw: Math.max(1, Math.round((tw * LOW) / SAM)), mh: Math.max(1, Math.round((th * LOW) / SAM)) };
}

/**
 * prompts: [[{x, y, on}]] in SAM pixels, all the same length. Returns 3 masks for each prompt.
 * A box is two points with `label` 2 (top left) and 3 (bottom right).
 */
async function samDecode(e, prompts) {
  // Without a box, the model expects an empty point at the end.
  if (!prompts[0].some((q) => q.label === 2)) prompts = prompts.map((p) => [...p, { x: 0, y: 0, label: -1 }]);
  const n = prompts[0].length;
  const pts = new Float32Array(prompts.flatMap((p) => p.flatMap((q) => [q.x, q.y])));
  const lab = new BigInt64Array(prompts.flatMap((p) => p.map((q) => BigInt(q.label ?? (q.on === false ? 0 : 1)))));
  const r = await timed('samDecode', () => run('sam_box_decoder', {
    input_points: new ort.Tensor('float32', pts, [1, prompts.length, n, 2]),
    input_labels: new ort.Tensor('int64', lab, [1, prompts.length, n]),
    image_embeddings: e.out.image_embeddings,
    image_positional_embeddings: e.out.image_positional_embeddings
  }));
  const masks = [];
  for (let i = 0; i < prompts.length * 3; i++) {
    const full = r.pred_masks.data.subarray(i * LOW * LOW, (i + 1) * LOW * LOW);
    const logits = new Float32Array(e.mw * e.mh);
    for (let y = 0; y < e.mh; y++) logits.set(full.subarray(y * LOW, y * LOW + e.mw), y * e.mw);
    masks.push({ logits, score: r.iou_scores.data[i] });
  }
  return masks;
}

// --- 1. finding objects -------------------------------------------------------------------------
// Objects are kept as masks on one small grid (long side 256) covering the whole photo.
const grid = () => {
  const s = LOW / Math.max(W, H);
  return { gw: Math.max(1, Math.round(W * s)), gh: Math.max(1, Math.round(H * s)) };
};

async function detect() {
  const { gw, gh } = grid();
  const { data } = planar({ x: 0, y: 0, w: W, h: H }, DET, DET);
  const r = await timed('detect', () => run('detect_fp16', { pixel_values: new ort.Tensor('float32', data, [1, 3, DET, DET]) }));
  const [, queries, classes] = r.logits.dims;
  const [, , mh, mw] = r.pred_masks.dims;
  const found = [];
  for (let q = 0; q < queries; q++) {
    let best = -Infinity;
    let cls = 0;
    for (let c = 1; c < classes; c++) {
      const v = r.logits.data[q * classes + c];
      if (LABELS[c] && v > best) { best = v; cls = c; }
    }
    const score = sigmoid(best);
    if (score < 0.45) continue;
    const raw = r.pred_masks.data.subarray(q * mw * mh, (q + 1) * mw * mh);
    const mask = dropIslands(threshold(resample(raw, mw, mh, 0, 0, mw, mh, gw, gh), 0), gw, gh);
    if (area(mask) < gw * gh * 0.0015) continue;
    found.push({ label: LABELS[cls], support: SUPPORTS.has(LABELS[cls]), score, mask });
  }
  found.sort((a, b) => b.score - a.score);
  const kept = [];
  for (const f of found) if (kept.every((k) => iou(k.mask, f.mask) < 0.6)) kept.push(f);
  return kept.slice(0, MAX_FOUND);
}

/** Things the detector has no name for: whole, clear shapes that aren't part of a found object. */
async function discover(known) {
  const { gw, gh } = grid();
  const e = await samEncode({ x: 0, y: 0, w: W, h: H });
  const taken = new Uint8Array(gw * gh);
  for (const k of known) for (let i = 0; i < taken.length; i++) taken[i] |= k.mask[i];
  const prompts = [];
  const N = 12;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i + 0.5) / N;
    const y = (j + 0.5) / N;
    if (!taken[Math.floor(y * gh) * gw + Math.floor(x * gw)]) prompts.push([{ x: x * e.tw, y: y * e.th }]);
  }
  const all = [];
  for (let i = 0; i < prompts.length; i += 36) {
    for (const m of await samDecode(e, prompts.slice(i, i + 36))) {
      if (m.score < 0.9) continue;
      let hi = 0, lo = 0;
      for (const v of m.logits) { if (v > 1) hi++; if (v > -1) lo++; }
      if (!lo || hi / lo < 0.9) continue; // the edge isn't clear
      const mask = dropIslands(threshold(resample(m.logits, e.mw, e.mh, 0, 0, e.mw, e.mh, gw, gh), 0), gw, gh);
      const a = area(mask);
      if (a < gw * gh * 0.006 || a > gw * gh * 0.4) continue;
      let border = 0;
      // Two pixels in: masks often stop just short of the photo's edge.
      for (let x = 0; x < gw; x++) border += mask[2 * gw + x] + mask[(gh - 3) * gw + x];
      for (let y = 0; y < gh; y++) border += mask[y * gw + 2] + mask[y * gw + gw - 3];
      if (border > (gw + gh) * 2 * 0.045) continue; // sky, floor, wall, building
      if (overlap(mask, taken) / a > 0.25) continue;
      all.push({ label: 'object', score: m.score, mask, a });
    }
  }
  all.sort((p, q) => q.a - p.a); // whole things before their parts
  const kept = [];
  for (const m of all) if (kept.every((k) => overlap(k.mask, m.mask) / m.a < 0.3)) kept.push(m);
  return kept.slice(0, MAX_EXTRA);
}

/**
 * Front to back. A thing mostly surrounded by another is in front of it (a mug before a person);
 * tables, beds and sofas are behind; otherwise what reaches lower in the photo is nearer.
 */
function frontToBack(objs) {
  const { gw, gh } = grid();
  let rest = objs
    .map((o) => {
      const wide = dilate(o.mask, gw, gh, 3);
      const b = bounds(o.mask, gw, gh);
      return { ...o, ring: wide.map((v, i) => v & (1 - o.mask[i])), bottom: b.y + b.h, weight: o.score * Math.sqrt(area(o.mask)) };
    })
    .sort((p, q) => q.weight - p.weight)
    .slice(0, MAX_LAYERS);
  const inFront = (p, q) => {
    const pq = overlap(p.ring, q.mask) / (area(p.ring) || 1);
    const qp = overlap(q.ring, p.mask) / (area(q.ring) || 1);
    if (Math.max(pq, qp) > 0.4) return pq > qp;
    if (Boolean(p.support) !== Boolean(q.support)) return !p.support;
    return p.bottom > q.bottom;
  };
  const order = [];
  while (rest.length) {
    const behind = rest.map((o) => rest.filter((q) => q !== o && inFront(q, o)).length);
    const next = rest[behind.indexOf(Math.min(...behind))];
    order.push(next);
    rest = rest.filter((o) => o !== next);
  }
  return order;
}

// --- 2. peeling ---------------------------------------------------------------------------------
const clampRegion = (x, y, w, h) => {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  return { x: x0, y: y0, w: Math.min(W, Math.ceil(x + w)) - x0, h: Math.min(H, Math.ceil(y + h)) - y0 };
};

/** A sharp, soft-edged cut-out of the object, from a close-up of the current photo. */
async function matte(obj) {
  const { gw, gh } = grid();
  const b = bounds(obj.mask, gw, gh);
  const sx = W / gw;
  const sy = H / gh;
  const pad = Math.max(b.w * sx, b.h * sy) * 0.2 + 8;
  const region = clampRegion(b.x * sx - pad, b.y * sy - pad, b.w * sx + pad * 2, b.h * sy + pad * 2);
  const e = await samEncode(region);
  const { mw, mh, tw, th } = e;

  // The rough mask, and what was already peeled, seen in the close-up.
  const prior = threshold(resample(Float32Array.from(obj.mask), gw, gh, region.x / sx, region.y / sy, region.w / sx, region.h / sy, mw, mh), 0.5);
  const pc = ctxOf(canvasOf(mw, mh));
  pc.drawImage(peeled, region.x, region.y, region.w, region.h, 0, 0, mw, mh);
  const gone = pc.getImageData(0, 0, mw, mh).data;
  const visible = new Uint8Array(mw * mh).map((_, i) => (gone[i * 4 + 3] > 127 ? 0 : 1));

  const inside = interiorPoints(prior, mw, mh, 5);
  const outside = interiorPoints(dilate(prior, mw, mh, 5).map((v) => 1 - v), mw, mh, 3);
  const at = (p, on) => ({ x: ((p.x + 0.5) * tw) / mw, y: ((p.y + 0.5) * th) / mh, on });
  const tries = [];
  if (inside.length) {
    tries.push(...await samDecode(e, [inside.slice(0, 1).map((p) => at(p, true))]));
    tries.push(...await samDecode(e, [inside.slice(0, 3).map((p) => at(p, true))]));
    tries.push(...await samDecode(e, [[...inside.map((p) => at(p, true)), ...outside.map((p) => at(p, false))]]));
  }
  // Judge only on what was visible: growing into a filled area is the point of peeling.
  const seen = (m) => m.map((v, i) => v & visible[i]);
  const priorSeen = seen(prior);
  let best = null;
  for (const t of tries) {
    const fit = iou(seen(threshold(t.logits, 0)), priorSeen);
    if (!best || fit > best.fit) best = { ...t, fit };
  }
  const useSam = best && best.fit > 0.72;
  const soft = useSam
    ? best.logits.map(sigmoid)
    : boxMean(Float32Array.from(prior), mw, mh, 1);
  return { ...refine(e, soft, Float32Array.from(dropIslands(threshold(soft, 0.5), mw, mh))), fit: best?.fit ?? 0, useSam };
}

/**
 * The edge of an object that is bigger in the photo than in the close-up. The close-up says how the
 * edge follows the picture (`fit`: opacity = a × grey + b); that is read again from the photo itself.
 */
function sharpen({ region, from, tw, th }, fit, solid) {
  const { x, y, w, h } = region;
  const out = new Uint8Array(w * h);
  const [a, b, inside] = [fit.a, fit.b, solid].map((map) => rows(map, tw, th, w, h));
  const g = from.getContext('2d');
  const STRIP = 512; // a few rows at a time: all of them can be 100 MB
  const R = 2; // each spot is averaged with its neighbours, or the grain of the photo would end up in the edge
  const side = R * 2 + 1;
  for (let top = 0; top < h; top += STRIP) {
    const many = Math.min(STRIP, h - top);
    const first = Math.max(0, top - R);
    const last = Math.min(h, top + many + R);
    const px = g.getImageData(x, y + first, w, last - first).data;
    const grey = new Float32Array(w * (last - first));
    for (let i = 0; i < grey.length; i++) grey[i] = (px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11) / 255;
    const row = (j) => Math.min(last - 1, Math.max(first, j)) - first;
    const sums = new Float32Array(w); // of the rows around this one
    for (let j = top; j < top + many; j++) {
      sums.fill(0);
      for (let d = -R; d <= R; d++) for (let i = 0, k = row(j + d) * w; i < w; i++, k++) sums[i] += grey[k];
      const [ra, rb, rs] = [a(j), b(j), inside(j)];
      for (let i = 0; i < w; i++) {
        let v = 0;
        for (let d = -R; d <= R; d++) v += sums[Math.min(w - 1, Math.max(0, i + d))];
        const edge = (ra[i] * v) / (side * side) + rb[i];
        const t = Math.max(rs[i], Math.min(1, Math.max(0, (edge - 0.2) / 0.65)));
        const s = Math.round(t * t * (3 - 2 * t) * 255);
        out[j * w + i] = s < 30 ? 0 : s; // no faint haze: it would get filled for nothing
      }
    }
  }
  return out;
}

/** From the model's small soft mask to a full-size one with a sharp edge. `keep` is its solid part. */
function refine(e, soft, keep) {
  const { mw, mh, tw, th, region } = e;
  // Up to the close-up's size, then snap the edge to the photo.
  const near = dilate(keep, mw, mh, 3);
  // Well inside the object everything is solid: only the rim may be see-through.
  const solid = resample(Float32Array.from(dilate(keep.map((v) => 1 - v), mw, mh, 2), (v) => 1 - v), mw, mh, 0, 0, mw, mh, tw, th);
  for (let i = 0; i < soft.length; i++) if (!near[i]) soft[i] = 0;
  const p = resample(soft, mw, mh, 0, 0, mw, mh, tw, th);
  const grey = new Float32Array(tw * th);
  for (let i = 0; i < grey.length; i++) grey[i] = (e.px[i * 4] * 0.3 + e.px[i * 4 + 1] * 0.59 + e.px[i * 4 + 2] * 0.11) / 255;
  if (region.w > tw || region.h > th) return { region, a: sharpen(e, guided(grey, p, tw, th, 6, 0.0008), solid) };
  const g = guidedFilter(grey, p, tw, th, 6, 0.0008);
  const alpha = canvasOf(tw, th);
  const ag = ctxOf(alpha);
  const img = ag.createImageData(tw, th);
  for (let i = 0; i < g.length; i++) {
    const t = Math.max(solid[i], Math.min(1, Math.max(0, (g[i] - 0.2) / 0.65)));
    img.data[i * 4 + 3] = Math.round(t * t * (3 - 2 * t) * 255);
  }
  ag.putImageData(img, 0, 0);
  const full = ctxOf(canvasOf(region.w, region.h));
  full.imageSmoothingQuality = 'high';
  full.drawImage(alpha, 0, 0, region.w, region.h);
  const px = full.getImageData(0, 0, region.w, region.h).data;
  const a = new Uint8Array(region.w * region.h);
  for (let i = 0; i < a.length; i++) a[i] = px[i * 4 + 3] < 30 ? 0 : px[i * 4 + 3]; // no faint haze: it would get filled for nothing
  return { region, a };
}

// Both take 512 × 512 RGBA pixels and a mask (above 0 = fill), and return planar RGB, 0 to 255.
const FILLERS = {
  // Crisp and quick, sometimes invents details.
  async migan(px, hole) {
    const n = FILL * FILL;
    const image = new Uint8Array(3 * n);
    const known = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      known[i] = hole[i] > 0 ? 0 : 255;
      for (let k = 0; k < 3; k++) image[k * n + i] = px[i * 4 + k];
    }
    const r = await run('migan', { image: new ort.Tensor('uint8', image, [1, 3, FILL, FILL]), mask: new ort.Tensor('uint8', known, [1, 1, FILL, FILL]) });
    return r.result.data;
  },
  // Calm and blurry. Works at half size, mirrored out to 512: big holes turn murky at full size.
  async lama(px, hole) {
    const n = FILL * FILL;
    const half = FILL / 2;
    const image = new Float32Array(3 * n);
    const mask = new Float32Array(n);
    for (let y = 0; y < FILL; y++) for (let x = 0; x < FILL; x++) {
      const sx = (x < half ? x : FILL - 1 - x) * 2;
      const sy = (y < half ? y : FILL - 1 - y) * 2;
      for (const j of [sy * FILL + sx, sy * FILL + sx + 1, (sy + 1) * FILL + sx, (sy + 1) * FILL + sx + 1]) {
        if (hole[j] > 0) mask[y * FILL + x] = 1;
        for (let k = 0; k < 3; k++) image[k * n + y * FILL + x] += px[j * 4 + k] / 1020;
      }
    }
    const r = await run('lama', { image: new ort.Tensor('float32', image, [1, 3, FILL, FILL]), mask: new ort.Tensor('float32', mask, [1, 1, FILL, FILL]) });
    const out = new Float32Array(3 * n);
    for (let k = 0; k < 3; k++) out.set(resample(r.output.data.subarray(k * n, (k + 1) * n), FILL, FILL, 0, 0, half, half, FILL, FILL), k * n);
    return out;
  }
};
let filler = 'migan';

/** Fills the hole in the current photo and returns the pixels that were there. */
async function fillHole({ region, a }) {
  const hole = threshold(a, 0);
  const b = bounds(hole, region.w, region.h);
  if (!b) return null;
  const size = Math.max(b.w, b.h);
  const grow = Math.max(3, Math.round(size * 0.018));
  const side = Math.max(size * 1.9, Math.min(FILL, Math.max(W, H)));
  const cw = Math.min(W, side);
  const ch = Math.min(H, side);
  const cx = Math.min(W - cw, Math.max(0, region.x + b.x + b.w / 2 - cw / 2));
  const cy = Math.min(H - ch, Math.max(0, region.y + b.y + b.h / 2 - ch / 2));
  const area2 = clampRegion(cx, cy, cw, ch);

  // The hole, a bit bigger than the object. Only the spot around it is worked on at full size.
  const spot = clampRegion(region.x + b.x - grow - 2, region.y + b.y - grow - 2, b.w + grow * 2 + 4, b.h + grow * 2 + 4);
  const m = new Uint8Array(spot.w * spot.h);
  for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) {
    if (!hole[y * region.w + x]) continue;
    const X = x + region.x - spot.x;
    const Y = y + region.y - spot.y;
    if (X >= 0 && Y >= 0 && X < spot.w && Y < spot.h) m[Y * spot.w + X] = 1;
  }
  const big = dilate(m, spot.w, spot.h, grow);
  const small = resample(Float32Array.from(big), spot.w, spot.h, area2.x - spot.x, area2.y - spot.y, area2.w, area2.h, FILL, FILL);
  const { px } = planar(area2, FILL, FILL);
  const o = await timed('fill', () => FILLERS[filler](px, small));
  const fc = canvasOf(FILL, FILL);
  const fg = ctxOf(fc);
  const fi = fg.createImageData(FILL, FILL);
  for (let i = 0; i < FILL * FILL; i++) {
    for (let k = 0; k < 3; k++) fi.data[i * 4 + k] = o[k * FILL * FILL + i];
    fi.data[i * 4 + 3] = 255;
  }
  fg.putImageData(fi, 0, 0);
  const uc = ctxOf(canvasOf(spot.w, spot.h));
  uc.imageSmoothingQuality = 'high';
  uc.drawImage(fc, area2.x - spot.x, area2.y - spot.y, area2.w, area2.h);
  const filled = uc.getImageData(0, 0, spot.w, spot.h).data;

  const before = ctx.getImageData(region.x, region.y, region.w, region.h);
  const pg = peeled.getContext('2d');
  const bb = bounds(big, spot.w, spot.h);
  const changed = { x: spot.x + bb.x, y: spot.y + bb.y, w: bb.w, h: bb.h };
  const restore = { ...changed, photo: ctx.getImageData(changed.x, changed.y, bb.w, bb.h), peeled: pg.getImageData(changed.x, changed.y, bb.w, bb.h) };
  // The original pixels of everything changed here. Shown while the layer hasn't been touched.
  const now = ctx.getImageData(spot.x, spot.y, spot.w, spot.h);
  for (let i = 0; i < big.length; i++) if (!big[i]) now.data[i * 4 + 3] = 0;
  const sc = canvasOf(bb.w, bb.h);
  sc.getContext('2d').putImageData(now, -bb.x, -bb.y);
  const patch = { bitmap: sc.transferToImageBitmap(), x: changed.x, y: changed.y };
  const alphas = ctx.getImageData(spot.x, spot.y, spot.w, spot.h).data;
  for (let i = 3; i < alphas.length; i += 4) now.data[i] = alphas[i];
  // Fully filled under the object, fading out over the margin around it.
  const fade = boxMean(Float32Array.from(big), spot.w, spot.h, Math.max(1, Math.floor(grow / 2)));
  for (let i = 0; i < m.length; i++) {
    if (!big[i]) continue;
    const t = m[i] ? 1 : Math.min(1, Math.max(0, (fade[i] - 0.5) * 2));
    for (let k = 0; k < 3; k++) now.data[i * 4 + k] = now.data[i * 4 + k] * (1 - t) + filled[i * 4 + k] * t;
  }
  ctx.putImageData(now, spot.x, spot.y);
  const mark = ctxOf(canvasOf(spot.w, spot.h));
  const mi = mark.createImageData(spot.w, spot.h);
  for (let i = 0; i < m.length; i++) mi.data[i * 4 + 3] = m[i] ? 255 : 0;
  mark.putImageData(mi, 0, 0);
  pg.drawImage(mark.canvas, spot.x, spot.y);
  return { before, patch, restore };
}

/** Takes a cut-out from the current photo: fills the hole and returns the layer. */
async function carve(cut) {
  const filled = await fillHole(cut);
  if (!filled) return null;
  const { before, patch, restore } = filled;
  const { region, a } = cut;
  // Edge pixels mix object and background. Take the background out of them, so there is no halo
  // when the layer moves, and layer over background still gives back the original pixel.
  const after = ctx.getImageData(region.x, region.y, region.w, region.h).data;
  const d = before.data;
  for (let i = 0; i < a.length; i++) {
    if (a[i] && a[i] < 255) {
      // At least as solid as it takes to give back the original colour over the new background.
      let need = a[i] / 255;
      for (let k = 0; k < 3; k++) {
        const I = d[i * 4 + k];
        const J = after[i * 4 + k];
        need = Math.max(need, I > J ? (I - J) / (255 - J) : I < J ? (J - I) / J : 0);
      }
      a[i] = Math.ceil(need * 255);
    }
    const t = a[i] / 255;
    if (t > 0 && t < 1) for (let k = 0; k < 3; k++) d[i * 4 + k] = (d[i * 4 + k] - (1 - t) * after[i * 4 + k]) / t;
    d[i * 4 + 3] = a[i];
  }
  const b = bounds(threshold(a, 0), region.w, region.h);
  const canvas = canvasOf(b.w, b.h);
  canvas.getContext('2d').putImageData(before, -b.x, -b.y);
  return { canvas, x: region.x + b.x, y: region.y + b.y, patch, restore };
}

/** The current photo, only the box around the spots that changed. */
async function partOf(spots) {
  const x = Math.min(...spots.map((s) => s.x));
  const y = Math.min(...spots.map((s) => s.y));
  const w = Math.max(...spots.map((s) => s.x + s.w)) - x;
  const h = Math.max(...spots.map((s) => s.y + s.h)) - y;
  return { bitmap: await createImageBitmap(cur, x, y, w, h), x, y };
}

async function peel(obj, mine, picked = false) {
  const cut = obj.cut ?? await matte(obj);
  if (mine !== job) return false;
  const c = await carve(cut);
  if (!c || mine !== job) return false;
  const all = [...(obj.restore ?? []), c.restore];
  if (picked) { undoPicks.push(all); redoPicks = []; }
  const bitmap = c.canvas.transferToImageBitmap();
  const background = await partOf(all);
  if (mine !== job) return false;
  post('layer', {
    picked, absorbed: obj.absorbed ?? [], label: obj.label, x: c.x, y: c.y, bitmap, background, patch: c.patch,
    info: { fit: +(cut.fit ?? 1).toFixed(2), sam: cut.useSam ?? true }
  }, [bitmap, background.bitmap, c.patch.bitmap]);
  return true;
}

// --- jobs ---------------------------------------------------------------------------------------
async function open(bitmap, mine) {
  const t0 = performance.now();
  for (const k of Object.keys(timings)) delete timings[k];
  W = bitmap.width;
  H = bitmap.height;
  cur = canvasOf(W, H);
  ctx = ctxOf(cur);
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  peeled = canvasOf(W, H);
  undoPicks = [];
  redoPicks = [];
  const step = (text) => { if (mine === job) post('status', { text }); };

  step('Getting ready…');
  await Promise.all(['detect_fp16', 'sam_encoder_fp16', 'sam_box_decoder'].map(session));
  const loaded = performance.now();
  step('Finding objects…');
  const known = await detect();
  if (mine !== job) return;
  const extra = await discover(known);
  if (mine !== job) return;
  const objs = frontToBack([...known, ...extra]);
  post('found', { count: objs.length });
  for (const [i, o] of objs.entries()) {
    step(`Making layer ${i + 1} of ${objs.length}: ${o.label}`);
    await peel(o, mine);
    if (mine !== job) return;
  }
  post('done', { provider, load: Math.round(loaded - t0), total: Math.round(performance.now() - t0), timings: structuredClone(timings) });
}

/** Someone clicked something that isn't a layer yet. */
async function pick(x, y, mine) {
  post('status', { text: 'Cutting out what you clicked…' });
  const { gw, gh } = grid();
  const e = await samEncode({ x: 0, y: 0, w: W, h: H });
  const masks = await samDecode(e, [[{ x: (x * e.tw) / W, y: (y * e.th) / H }]]);
  const options = masks
    .map((m) => ({ score: m.score, mask: dropIslands(threshold(resample(m.logits, e.mw, e.mh, 0, 0, e.mw, e.mh, gw, gh), 0), gw, gh) }))
    .map((m) => ({ ...m, a: area(m.mask) }))
    .filter((m) => m.a > 12 && m.a < gw * gh * 0.7)
    .sort((p, q) => q.score - p.score);
  if (mine !== job) return;
  const ok = Boolean(options[0]) && await peel({ label: 'picked', mask: options[0].mask }, mine, true);
  if (mine === job) post('picked', { ok });
}

/** Cuts out the main thing in a box drawn on `seen`. Null if there is nothing clear. */
async function cutBox(b, seen) {
  const pad = Math.max(b.w, b.h) * 0.15 + 8;
  const region = clampRegion(b.x - pad, b.y - pad, b.w + pad * 2, b.h + pad * 2);
  const e = await samEncode(region, seen);
  const { mw, mh, tw, th } = e;
  const fx = tw / region.w;
  const fy = th / region.h;
  const [x0, y0, x1, y1] = [(b.x - region.x) * fx, (b.y - region.y) * fy, (b.x + b.w - region.x) * fx, (b.y + b.h - region.y) * fy];
  const masks = await samDecode(e, [[{ x: x0, y: y0, label: 2 }, { x: x1, y: y1, label: 3 }]]);
  const best = masks.reduce((p, q) => (q.score > p.score ? q : p));
  const soft = best.logits.map(sigmoid);
  const slack = Math.max(x1 - x0, y1 - y0) * 0.03;
  for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
    const X = ((x + 0.5) * tw) / mw;
    const Y = ((y + 0.5) * th) / mh;
    if (X < x0 - slack || X > x1 + slack || Y < y0 - slack || Y > y1 + slack) soft[y * mw + x] = 0;
  }
  // Loose bits belong here (a ski pole, a splash), so only specks go.
  const keep = fillSpecks(dropIslands(threshold(soft, 0.5), mw, mh, 0.004), mw, mh, 0.01);
  if (area(keep) < 12) return null;
  for (let i = 0; i < keep.length; i++) if (keep[i]) soft[i] = Math.max(soft[i], 0.5);
  return refine(e, soft, Float32Array.from(keep));
}

/** Exactly what is inside an outline. */
function cutShape(points) {
  const x = Math.min(...points.map((p) => p.x));
  const y = Math.min(...points.map((p) => p.y));
  const region = clampRegion(x - 2, y - 2, Math.max(...points.map((p) => p.x)) - x + 4, Math.max(...points.map((p) => p.y)) - y + 4);
  if (region.w < 1 || region.h < 1) return null;
  const c = canvasOf(region.w, region.h);
  const cg = c.getContext('2d');
  cg.beginPath();
  for (const p of points) cg.lineTo(p.x - region.x, p.y - region.y);
  cg.fill();
  return { region, a: alphaIn({ ...region, x: 0, y: 0 }, c, 0, 0) };
}

/** The alpha channel of an image, seen through a region. */
function alphaIn(region, image, x, y) {
  const c = ctxOf(canvasOf(region.w, region.h));
  c.drawImage(image, x - region.x, y - region.y);
  const px = c.getImageData(0, 0, region.w, region.h).data;
  const a = new Uint8Array(region.w * region.h);
  for (let i = 0; i < a.length; i++) a[i] = px[i * 4 + 3];
  return a;
}

/**
 * A box around something in the photo. `layers` holds the untouched layers, bottom to top:
 * { id, bitmap, x, y, patch, order, inside }. Those inside the box that turn out to be part of the
 * thing go into the new layer; the others keep what is theirs.
 * With `points`, an outline that was drawn, exactly what is inside it is cut out.
 */
async function pickBox(b, layers, mine, points) {
  post('status', { text: points ? 'Cutting it out…' : 'Cutting out what is in the box…' });
  const seen = canvasOf(W, H);
  const sg = seen.getContext('2d');
  sg.drawImage(cur, 0, 0);
  for (const l of layers) sg.drawImage(l.patch.bitmap, l.patch.x, l.patch.y);
  const cut = points ? cutShape(points) : await cutBox(b, seen);
  if (mine !== job) return;
  if (!cut) return post('picked', { ok: false });

  const { region, a } = cut;
  const joins = (l) => {
    if (!l.inside) return false;
    const la = alphaIn(region, l.bitmap, l.x, l.y);
    let all = 0;
    let shared = 0;
    for (let i = 0; i < a.length; i++) if (la[i] > 127) { all++; if (a[i] > 127) shared++; }
    return all > 0 && shared / all > 0.5;
  };
  const absorbed = layers.filter(joins);
  const others = layers.filter((l) => !absorbed.includes(l));
  for (const l of others) alphaIn(region, l.patch.bitmap, l.patch.x, l.patch.y).forEach((v, i) => { if (v > 127) a[i] = 0; });
  if (area(threshold(a, 127)) < 30) return post('picked', { ok: false, taken: Boolean(points) });

  // Put the absorbed ones back into the photo before cutting the whole thing out, but without the
  // rim of any other layer that shows in their patch.
  const pg = peeled.getContext('2d');
  const restore = absorbed.map((l) => {
    const r = clampRegion(l.patch.x, l.patch.y, l.patch.bitmap.width, l.patch.bitmap.height);
    const old = { ...r, photo: ctx.getImageData(r.x, r.y, r.w, r.h), peeled: pg.getImageData(r.x, r.y, r.w, r.h) };
    const back = canvasOf(r.w, r.h);
    const bg = back.getContext('2d');
    bg.translate(-r.x, -r.y);
    bg.drawImage(l.patch.bitmap, l.patch.x, l.patch.y);
    bg.globalCompositeOperation = 'destination-out';
    for (const o of others) if (o.order > l.order) bg.drawImage(o.patch.bitmap, o.patch.x, o.patch.y);
    ctx.drawImage(back, r.x, r.y);
    pg.globalCompositeOperation = 'destination-out';
    pg.drawImage(back, r.x, r.y);
    pg.globalCompositeOperation = 'source-over';
    return old;
  });
  const ok = await peel({ label: points ? 'selection' : 'picked', cut, absorbed: absorbed.map((l) => l.id), restore }, mine, true);
  if (mine === job) post('picked', { ok, box: true });
}

/**
 * A box around part of a layer, in that layer's own pixels. The layer is treated as a small photo:
 * the part is cut out and the hole in the layer is filled. The photo itself isn't touched.
 */
async function splitLayer(id, b, bitmap, mine, points) {
  post('status', { text: 'Cutting it out of the layer…' });
  const photo = { W, H, cur, ctx, peeled };
  try {
    W = bitmap.width;
    H = bitmap.height;
    cur = canvasOf(W, H);
    ctx = ctxOf(cur);
    peeled = canvasOf(W, H);
    // Something calm behind the see-through parts: the layer's average colour.
    const one = ctxOf(canvasOf(1, 1));
    one.imageSmoothingQuality = 'high';
    one.drawImage(bitmap, 0, 0, 1, 1);
    const [r, g, bl] = one.getImageData(0, 0, 1, 1).data;
    ctx.fillStyle = `rgb(${r} ${g} ${bl})`;
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(bitmap, 0, 0);
    const cut = points ? cutShape(points) : await cutBox(b, cur);
    if (cut) alphaIn(cut.region, bitmap, 0, 0).forEach((v, i) => { if (v < 128) cut.a[i] = 0; });
    const c = cut && area(threshold(cut.a, 127)) >= 30 ? await carve(cut) : null;
    if (mine !== job) return;
    if (!c) return post('picked', { ok: false });
    const clip = (canvas, x, y) => {
      const cg = canvas.getContext('2d');
      cg.globalCompositeOperation = 'destination-in';
      cg.drawImage(bitmap, -x, -y);
      return canvas.transferToImageBitmap();
    };
    const pc = canvasOf(c.patch.bitmap.width, c.patch.bitmap.height);
    pc.getContext('2d').drawImage(c.patch.bitmap, 0, 0);
    const piece = clip(c.canvas, c.x, c.y);
    const patch = { bitmap: clip(pc, c.patch.x, c.patch.y), x: c.patch.x, y: c.patch.y };
    const rest = clip(cur, 0, 0);
    post('split', { id, piece, x: c.x, y: c.y, patch, rest }, [piece, patch.bitmap, rest]);
    post('picked', { ok: true, box: true });
  } finally {
    ({ W, H, cur, ctx, peeled } = photo);
  }
}

/** AI fill made better pixels for a hole: put them in the photo. Undone like a pick. */
async function paintIn({ bitmap, x, y, token, flat }, mine) {
  const r = clampRegion(x, y, bitmap.width, bitmap.height);
  redoPicks = [];
  undoPicks.push([{ ...r, photo: ctx.getImageData(r.x, r.y, r.w, r.h), peeled: peeled.getContext('2d').getImageData(r.x, r.y, r.w, r.h) }]);
  if (flat) { // everything merged: nothing is missing from this picture
    ctx.clearRect(0, 0, W, H);
    peeled.getContext('2d').clearRect(0, 0, W, H);
  }
  ctx.drawImage(bitmap, x, y);
  const background = await partOf([flat ? { x: 0, y: 0, w: W, h: H } : r]);
  if (mine === job) post('painted', { background, token }, [background.bitmap]);
}

/** A saved project: carry on with its photo as it was left. */
function reopen({ background, removed }) {
  W = background.width;
  H = background.height;
  cur = canvasOf(W, H);
  ctx = ctxOf(cur);
  ctx.drawImage(background, 0, 0);
  background.close();
  peeled = canvasOf(W, H);
  if (removed) peeled.getContext('2d').drawImage(removed, 0, 0);
  undoPicks = [];
  redoPicks = [];
}

/** Something was rubbed out of the background: fill the spots in, one by one. Undone like a pick. */
async function heal({ parts, token }, mine) {
  const patches = [];
  const undo = [];
  const redo = redoPicks; // still good if this comes to nothing
  redoPicks = [];
  undoPicks.push(undo);
  try {
    for (const { bitmap, x, y } of parts) {
      const region = clampRegion(x, y, bitmap.width, bitmap.height);
      const c = ctxOf(canvasOf(region.w, region.h));
      c.drawImage(bitmap, x - region.x, y - region.y);
      const px = c.getImageData(0, 0, region.w, region.h).data;
      const f = await fillHole({ region, a: Float32Array.from({ length: region.w * region.h }, (_, i) => (px[i * 4 + 3] > 127 ? 1 : 0)) });
      if (!f) continue;
      undo.push(f.restore);
      patches.push(f.patch);
      // It is still background, so things there can still be picked.
      peeled.getContext('2d').putImageData(f.restore.peeled, f.restore.x, f.restore.y);
    }
    if (!patches.length) throw new Error('there was nothing to fill in');
  } catch (err) {
    unpick();
    redoPicks = redo;
    throw err;
  }
  // The new pixels on their own.
  const x = Math.min(...patches.map((p) => p.x));
  const y = Math.min(...patches.map((p) => p.y));
  const piece = canvasOf(Math.max(...patches.map((p) => p.x + p.bitmap.width)) - x, Math.max(...patches.map((p) => p.y + p.bitmap.height)) - y);
  const pg = piece.getContext('2d');
  for (const p of patches) pg.drawImage(p.bitmap, p.x - x, p.y - y);
  pg.globalCompositeOperation = 'source-in';
  pg.drawImage(cur, -x, -y);
  const background = await partOf(undo);
  if (mine === job) post('painted', { background, token, piece: { bitmap: piece.transferToImageBitmap(), x, y } }, [background.bitmap]);
}

/** Swaps the latest step in one list back into the photo, and keeps what was there in the other. */
function swapPick(from, to) {
  const now = [];
  const pg = peeled.getContext('2d');
  for (const r of (from.pop() ?? []).reverse()) {
    now.push({ ...r, photo: ctx.getImageData(r.x, r.y, r.w, r.h), peeled: pg.getImageData(r.x, r.y, r.w, r.h) });
    ctx.putImageData(r.photo, r.x, r.y);
    pg.putImageData(r.peeled, r.x, r.y);
  }
  to.push(now);
}
/** Puts back what the latest pick took out of the photo. */
const unpick = () => swapPick(undoPicks, redoPicks);
/** Takes it out again. */
const repick = () => swapPick(redoPicks, undoPicks);

// If the models are already on this device, get them ready before a photo is opened.
const whatIsHere = async () => ({ all: await haveAll(NEEDED.all), pick: await haveAll(NEEDED.pick) });
async function warmUp() {
  const [have, adapter] = await Promise.all([whatIsHere(), self.navigator.gpu?.requestAdapter().catch(() => null)]);
  if (!adapter) provider = 'wasm';
  post('have', { have, slow: provider === 'wasm' });
  if (!have.pick) return;
  await Promise.all(['sam_encoder_fp16', 'sam_box_decoder', 'migan', ...(have.all ? ['detect_fp16'] : [])].map(session));
  if (job) return; // a photo is already waiting
  // One run on an empty picture compiles the graphics programs.
  W = H = 64;
  cur = canvasOf(W, H);
  peeled = canvasOf(W, H);
  ctxOf(cur).fillRect(0, 0, W, H);
  if (have.all) await detect();
  const e = await samEncode({ x: 0, y: 0, w: W, h: H });
  for (const n of [1, 3, 8]) await samDecode(e, [Array.from({ length: n }, () => ({ x: 9, y: 9 }))]);
  await samDecode(e, [[{ x: 9, y: 9, label: 2 }, { x: 900, y: 900, label: 3 }]]);
  await FILLERS.migan(new Uint8ClampedArray(FILL * FILL * 4), new Float32Array(FILL * FILL));
}

// Someone said yes to the download. It doesn't wait for other work, and can be stopped.
let getting = null;
async function get(which) {
  if (getting) return;
  getting = new AbortController();
  const total = sizeOf(NEEDED[which]);
  let last = 0;
  try {
    await getAll(NEEDED[which], { signal: getting.signal, onProgress: (n) => {
      if (n < total && performance.now() - last < 100) return;
      last = performance.now();
      post('getting', { part: n / total });
    } });
    post('have', { have: await whatIsHere(), slow: provider === 'wasm', fresh: true });
  } catch (err) {
    const stopped = getting.signal.aborted;
    getting.abort(); // the other files too
    post('notgot', { text: stopped ? '' : err instanceof TypeError ? 'the connection was lost. Try again.' : err.message });
  } finally {
    getting = null;
  }
}

let queue = warmUp().catch((err) => console.warn('warm-up', err)).then(() => post('ready'));
self.onmessage = ({ data }) => {
  if (data.type === 'get') { get(data.which); return; }
  if (data.type === 'stop') { getting?.abort(); return; }
  if (data.type === 'close') { job++; return; }
  if (data.type === 'open' || data.type === 'reopen') job++;
  if (data.filler) filler = data.filler;
  const mine = job;
  queue = queue
    .then(() => {
      if (mine !== job) return;
      if (data.type === 'open') return open(data.bitmap, mine);
      if (data.type === 'reopen') return reopen(data);
      // Asking for the context first: Chrome can't copy a canvas that nothing has touched yet.
      if (data.type === 'removed') return peeled.getContext('2d') && createImageBitmap(peeled).then((bitmap) => post('removed', { bitmap, token: data.token }, [bitmap]));
      if (data.type === 'pickBox') return pickBox(data.box, data.layers, mine, data.points);
      if (data.type === 'paint') return paintIn(data, mine);
      if (data.type === 'heal') return heal(data, mine);
      if (data.type === 'pickSplit') return splitLayer(data.id, data.box, data.bitmap, mine, data.points);
      if (data.type === 'repick') return repick();
      return data.type === 'unpick' ? unpick() : pick(data.x, data.y, mine);
    })
    .catch((err) => {
      console.error(err);
      // The runtime's own messages mean nothing to people.
      const text = err.message && !/ort|wasm|gpu|memory|\.cc|undefined|null/i.test(err.message) ? err.message : 'this device could not do that step. Try again, or reload the page.';
      if (mine === job) post('error', { of: data.type, token: data.token, text });
    });
};
