// Cuts products out of photos and makes the finished pictures. Everything runs here, on the device;
// only the model is downloaded. Of every photo only the file and a small mask are kept, so fifty
// photos fit in memory: a cut-out at full size is made when it is needed and thrown away again.
import * as ort from 'onnxruntime-web/webgpu';
import runtimeUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url';
import { NEEDED, RUNTIME, getAll, haveAll, load, sizeOf } from '../editor/files.js';
import { bounds, resample, threshold } from '../editor/masks.js';
import { clean, edge } from './cutout.js';
import { compose, typeFor } from './products.js';

ort.env.wasm.wasmPaths = { mjs: new URL(runtimeUrl, self.location.href).href };
ort.env.logLevel = 'error';
const MODEL = 'ormbg_fp16.onnx';
const SEE = 1024; // the size the model looks at
const PREVIEW = 640;
const { userAgent, maxTouchPoints, deviceMemory = 8 } = self.navigator;
const LITTLE = /Android|iPhone|iPad|Mobile/.test(userAgent) || (/Mac/.test(userAgent) && maxTouchPoints > 1) || deviceMemory <= 4;
const MAX_SIDE = LITTLE ? 2048 : 4096;

const post = (type, data = {}, transfer = []) => self.postMessage({ type, ...data }, transfer);
const canvasOf = (w, h) => new OffscreenCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
const ctxOf = (c) => { const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; return g; };

// --- the model ------------------------------------------------------------------------------------
// The same as in the Photo Editor (engine.worker.js): Safari's graphics connection isn't reliable.
const SAFARI = /AppleWebKit/.test(userAgent) && !/Chrome|Chromium|Edg/.test(userAgent);
let provider = 'webgpu' in ort.env && self.navigator.gpu && !SAFARI ? 'webgpu' : 'wasm';
let session = null;
const getSession = () => {
  session ??= (async () => {
    const [bytes, runtime] = await Promise.all([load(MODEL), load(RUNTIME)]);
    ort.env.wasm.wasmBinary = runtime;
    const make = (ep) => ort.InferenceSession.create(bytes, { logSeverityLevel: 3, executionProviders: [ep] });
    return make(provider).catch((err) => {
      if (provider === 'wasm') throw err;
      provider = 'wasm';
      return make('wasm');
    });
  })().catch((err) => { session = null; throw err; });
  return session;
};
async function ask(input) {
  const run = async () => {
    const m = await getSession();
    const out = await m.run({ [m.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, SEE, SEE]) });
    return out[m.outputNames[0]].data;
  };
  try {
    return await run();
  } catch (err) {
    if (provider === 'wasm') throw err;
    console.warn('the graphics chip failed, using the processor from here on', err);
    provider = 'wasm';
    session = null;
    return run();
  }
}

// --- photos ---------------------------------------------------------------------------------------
const photos = new Map(); // id: { file, box, mask, mw, mh }: the mask covers the box

/** The part of the photo in `box` (0 to 1 of its size; all of it without one), not bigger than `most`. */
async function open({ file, box }, most = MAX_SIDE) {
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('This file can’t be opened as a picture.'); });
  const at = box ?? { x: 0, y: 0, w: 1, h: 1 };
  const [x, y, w, h] = [at.x * bitmap.width, at.y * bitmap.height, at.w * bitmap.width, at.h * bitmap.height];
  const s = Math.min(1, most / Math.max(w, h));
  const c = canvasOf(w * s, h * s);
  ctxOf(c).drawImage(bitmap, x, y, w, h, 0, 0, c.width, c.height);
  bitmap.close();
  return c;
}
const pixels = (canvas, w = canvas.width, h = canvas.height) => {
  if (w === canvas.width && h === canvas.height) return ctxOf(canvas).getImageData(0, 0, w, h).data;
  const g = ctxOf(canvasOf(w, h));
  g.drawImage(canvas, 0, 0, w, h);
  return g.getImageData(0, 0, w, h).data;
};

/** Finds the product and remembers where it is. Returns what to tell about it, or null if there is none. */
async function find(photo) {
  const canvas = await open(photo, SEE * 2);
  const px = pixels(canvas, SEE, SEE);
  const n = SEE * SEE;
  const input = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) input[k * n + i] = px[i * 4 + k] / 255;
  const answer = await ask(input);
  // Kept in the photo's own shape, so that edges are as wide in both directions.
  const s = SEE / Math.max(canvas.width, canvas.height);
  const [mw, mh] = [Math.max(8, Math.round(canvas.width * s)), Math.max(8, Math.round(canvas.height * s))];
  const found = clean(resample(answer, SEE, SEE, 0, 0, SEE, SEE, mw, mh), pixels(canvas, mw, mh), mw, mh);
  if (!found) return null;
  Object.assign(photo, { mask: found.mask, mw, mh });
  return { cut: found.cut };
}

/** The product on nothing, cropped to its own size. */
async function lift(photo, most) {
  const canvas = await open(photo, most);
  const { width: w, height: h } = canvas;
  const g = ctxOf(canvas);
  const img = g.getImageData(0, 0, w, h);
  const a = edge({ mask: photo.mask, mw: photo.mw, mh: photo.mh, small: pixels(canvas, photo.mw, photo.mh), px: img.data, w, h });

  // A thin rim still has the old background in its colour. The colour from just inside goes there instead.
  const solid = new ImageData(new Uint8ClampedArray(img.data), w, h);
  for (let i = 0; i < a.length; i++) solid.data[i * 4 + 3] = a[i] > 250 ? 255 : 0;
  const whole = canvasOf(w, h);
  ctxOf(whole).putImageData(solid, 0, 0);
  const few = canvasOf(w / 8, h / 8);
  ctxOf(few).drawImage(whole, 0, 0, few.width, few.height);
  const wide = ctxOf(whole);
  wide.clearRect(0, 0, w, h);
  wide.drawImage(few, 0, 0, w, h);
  const near = wide.getImageData(0, 0, w, h).data;
  for (let i = 0; i < a.length; i++) {
    const v = a[i];
    if (v > 0 && v < 255 && near[i * 4 + 3] > 8) {
      const t = 1 - v / 255;
      for (let k = 0; k < 3; k++) img.data[i * 4 + k] += (near[i * 4 + k] - img.data[i * 4 + k]) * t;
    }
    img.data[i * 4 + 3] = v;
  }
  g.putImageData(img, 0, 0);
  const b = bounds(threshold(a, 24), w, h);
  if (!b) throw new Error('No product was found in this photo.');
  const out = canvasOf(b.w, b.h);
  ctxOf(out).drawImage(canvas, b.x, b.y, b.w, b.h, 0, 0, b.w, b.h);
  return out;
}

async function cut({ id, file, box, turn }) {
  const photo = { file, box };
  photos.set(id, photo);
  post('working', { id, turn });
  const found = await find(photo);
  if (!photos.has(id)) return; // taken away meanwhile
  if (!found) { photos.delete(id); post('nothing', { id, turn }); return; }
  const small = await lift(photo, PREVIEW * 1.6);
  const s = Math.min(1, PREVIEW / Math.max(small.width, small.height));
  const view = canvasOf(small.width * s, small.height * s);
  ctxOf(view).drawImage(small, 0, 0, view.width, view.height);
  // How big the product really is in the photo, to warn when it will be blown up.
  const bitmap = await createImageBitmap(file);
  const long = Math.max((box?.w ?? 1) * bitmap.width, (box?.h ?? 1) * bitmap.height);
  bitmap.close();
  const real = Math.max(small.width, small.height) * Math.max(1, Math.min(long, MAX_SIDE) / (PREVIEW * 1.6));
  const image = view.transferToImageBitmap();
  post('cut', { id, turn, image, real, edge: found.cut }, [image]);
}

const MIME = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
/** The finished pictures of one photo, one for each size. */
async function save({ id, sizes, settings, token }) {
  const photo = photos.get(id);
  if (!photo?.mask) throw new Error('This photo has no cut-out yet.');
  const product = await lift(photo, MAX_SIDE);
  const files = [];
  for (const size of sizes) {
    const c = canvasOf(size.w, size.h);
    compose(c.getContext('2d'), product, size, settings);
    const blob = await c.convertToBlob({ type: MIME[typeFor(size, settings)], quality: 0.92 });
    // A browser that can't write WebP gives a PNG.
    files.push({ size: size.id, blob, end: Object.keys(MIME).find((k) => MIME[k] === blob.type) });
  }
  post('saved', { token, files });
}

// --- messages -------------------------------------------------------------------------------------
let getting = null;
async function get() {
  if (getting) return;
  getting = new AbortController();
  const total = sizeOf(NEEDED.products);
  let last = 0;
  try {
    await getAll(NEEDED.products, { signal: getting.signal, onProgress: (n) => {
      if (n < total && performance.now() - last < 100) return;
      last = performance.now();
      post('getting', { part: n / total });
    } });
    post('have', { have: true });
  } catch (err) {
    const stopped = getting.signal.aborted;
    getting.abort();
    post('notgot', { text: stopped ? '' : err instanceof TypeError ? 'the connection was lost. Try again.' : err.message });
  } finally {
    getting = null;
  }
}

haveAll(NEEDED.products).then((have) => {
  post('have', { have });
  if (have) getSession().catch(() => {}); // ready before the first photo
});

const dropped = new Set();
let queue = Promise.resolve();
self.onmessage = ({ data }) => {
  if (data.type === 'get') { get(); return; }
  if (data.type === 'stop') { getting?.abort(); return; }
  if (data.type === 'drop') { photos.delete(data.id); dropped.add(data.id); return; }
  queue = queue.then(() => {
    if (dropped.has(data.id)) return undefined;
    return data.type === 'cut' ? cut(data) : save(data);
  }).catch((err) => {
    console.error(err);
    // The runtime's own messages mean nothing to people: ours end with a full stop.
    const text = /^[A-Z].*\.$/.test(err.message) && !/ort|wasm|gpu|\.cc/i.test(err.message) ? err.message : 'This device could not do this photo. Try a smaller one, or reload the page.';
    post('failed', { id: data.id, turn: data.turn, token: data.token, text });
  });
};
