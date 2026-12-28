// Makes a picture bigger or sharper with Real-ESRGAN's small general model. Everything runs here, on
// the device; only the model is downloaded. The model makes a piece four times as big, so the picture
// goes through in squares that overlap, and the answer is averaged down to the size that was asked for.
import * as ort from 'onnxruntime-web/webgpu';
import runtimeUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url';
import { NEEDED, RUNTIME, getAll, have, haveAll, load, sizeOf } from './files.js';

ort.env.wasm.wasmPaths = { mjs: new URL(runtimeUrl, self.location.href).href };
ort.env.logLevel = 'error';
const MODEL = 'realesr.onnx';
const TIMES = 4;
const AROUND = 24; // what a square sees of its neighbours

const post = (type, data = {}, transfer = []) => self.postMessage({ type, ...data }, transfer);

// Safari too: this model is small, and unlike the ones in engine.worker.js it runs well on the graphics chip there.
const { userAgent } = self.navigator;
const PHONE = /Android|iPhone|iPad|Mobile/.test(userAgent);
let provider = 'webgpu' in ort.env && self.navigator.gpu ? 'webgpu' : 'wasm';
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
async function ask(input, w, h) {
  const run = async () => (await (await getSession()).run({ image: new ort.Tensor('float32', input, [1, 3, h, w]) })).big.data;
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

/** The picture's colours, at `k` times its size. See-through parts get the colour next to them, or edges turn dark. */
function colours(bitmap, k) {
  const w = Math.max(1, Math.round(bitmap.width * k));
  const h = Math.max(1, Math.round(bitmap.height * k));
  const c = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
  c.imageSmoothingQuality = 'high';
  c.drawImage(bitmap, 0, 0, w, h);
  let { data } = c.getImageData(0, 0, w, h);
  let clear = false;
  for (let i = 3; i < data.length && !clear; i += 4) clear = data[i] < 255;
  if (clear) {
    c.globalCompositeOperation = 'destination-over';
    for (const part of [4, 16, 64]) {
      const few = new OffscreenCanvas(Math.ceil(w / part), Math.ceil(h / part));
      few.getContext('2d').drawImage(bitmap, 0, 0, few.width, few.height);
      for (let i = 0; i < 6; i++) c.drawImage(few, 0, 0, w, h);
    }
    c.fillStyle = '#888';
    c.fillRect(0, 0, w, h);
    ({ data } = c.getImageData(0, 0, w, h));
  }
  return { data, w, h };
}

let wanted = 0; // the latest picture asked for
async function make({ bitmap, size, token }) {
  // For the same size, the model gets the picture at half its size: then it draws the soft parts anew.
  const { data, w, h } = colours(bitmap, size === 1 ? 0.5 : 1);
  const [W, H] = [bitmap.width * size, bitmap.height * size];
  bitmap.close();
  const n = size === 4 ? 1 : 2; // so many of the model's pixels, in both directions, make one
  const up = TIMES / n;
  const out = new OffscreenCanvas(W, H);
  const og = out.getContext('2d');
  await getSession();
  const side = (provider === 'webgpu' && !PHONE ? 512 : 256) - 2 * AROUND;
  const [cw, ch] = [Math.min(side, w), Math.min(side, h)];
  const [tw, th] = [cw + 2 * AROUND, ch + 2 * AROUND];
  const all = Math.ceil(w / cw) * Math.ceil(h / ch);
  let done = 0;
  let from = 0;
  for (let y0 = 0; y0 < h; y0 += ch) for (let x0 = 0; x0 < w; x0 += cw) {
    if (token !== wanted) return;
    const input = new Float32Array(3 * tw * th);
    for (let y = 0; y < th; y++) {
      const sy = Math.min(h - 1, Math.max(0, y0 + y - AROUND));
      for (let x = 0; x < tw; x++) {
        const i = (sy * w + Math.min(w - 1, Math.max(0, x0 + x - AROUND))) * 4;
        const at = y * tw + x;
        for (let k = 0; k < 3; k++) input[k * tw * th + at] = data[i + k] / 255;
      }
    }
    const big = await ask(input, tw, th);
    if (token !== wanted) return;
    const [ow, oh] = [Math.min(cw, w - x0) * up, Math.min(ch, h - y0) * up];
    const img = new ImageData(ow, oh);
    const row = tw * TIMES;
    const plane = row * th * TIMES;
    const start = AROUND * TIMES;
    for (let k = 0; k < 3; k++) for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) {
      const at = k * plane + (start + y * n) * row + start + x * n;
      const v = n === 1 ? big[at] : (big[at] + big[at + 1] + big[at + row] + big[at + row + 1]) / 4;
      img.data[(y * ow + x) * 4 + k] = v * 255; // rounds and stays within 0 to 255 by itself
    }
    for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
    og.putImageData(img, x0 * up, y0 * up);
    done++;
    if (done === 1) from = performance.now(); // the first one also sets things up
    post('part', { token, part: done / all, left: done > 1 ? ((performance.now() - from) / (done - 1)) * (all - done) : null });
    await new Promise((r) => { setTimeout(r); }); // lets a new wish or a stop come in
  }
  // At half size, an odd number of pixels was rounded: this puts the last row and column right.
  if (w * up !== W || h * up !== H) {
    const c = new OffscreenCanvas(W, H).getContext('2d');
    c.imageSmoothingQuality = 'high';
    c.drawImage(out, 0, 0, Math.min(W, w * up), Math.min(H, h * up), 0, 0, W, H);
    const image = c.canvas.transferToImageBitmap();
    post('made', { token, image }, [image]);
    return;
  }
  const image = out.transferToImageBitmap();
  post('made', { token, image }, [image]);
}

let getting = null;
async function get() {
  if (getting) return;
  getting = new AbortController();
  const total = sizeOf(NEEDED.bigger);
  let last = 0;
  try {
    await getAll(NEEDED.bigger, { signal: getting.signal, onProgress: (n) => {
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

(async () => {
  const adapter = provider === 'webgpu' && await self.navigator.gpu.requestAdapter().catch(() => null);
  if (!adapter?.features.has('shader-f16')) provider = 'wasm'; // the model counts in half precision
  const [all, runtime] = await Promise.all([haveAll(NEEDED.bigger), have(RUNTIME)]);
  post('have', { have: all, runtime, slow: provider === 'wasm' });
})();

let queue = Promise.resolve();
self.onmessage = ({ data }) => {
  if (data.type === 'get') { get(); return; }
  if (data.type === 'stop') { wanted = 0; getting?.abort(); return; }
  wanted = data.token;
  queue = queue.then(() => (data.token === wanted ? make(data) : undefined)).catch((err) => {
    console.error(err);
    post('failed', { token: data.token });
  });
};
