// Person cut-out for Profile Pic's "Remove background", using Google's MediaPipe Selfie
// Segmenter (Apache 2.0). Everything runs in the browser: the WebAssembly runtime
// (public/vendor/mediapipe/, copied at build time) and the model (public/models/) are served
// from this site, are only fetched the first time someone removes a background, and the photo
// never leaves the device.
//
// The model returns, for every pixel, how confident it is that the pixel is the person. That
// mask is cached per photo, so changing the edge softness only re-feathers the edge.

const WASM_BASE = '/vendor/mediapipe/wasm';
const MODEL_URL = '/models/selfie_segmenter.tflite';
const MAX_INPUT = 1024; // the model works at 256 px; the mask is returned at the input size
// The model's edge sits a little outside hair and shoulders; centring the edge on 68% confidence
// (not 50%) removes the thin halo of old background without clipping ears or hair.
const EDGE_CENTRE = 0.68;

let segmenterPromise = null;
let segmenterReady = false;
const maskCache = new Map(); // imageSrc -> { w, h, conf: Float32Array }

async function createSegmenter() {
  const { FilesetResolver, ImageSegmenter } = await import('@mediapipe/tasks-vision');
  const fileset = await FilesetResolver.forVisionTasks(WASM_BASE);
  const options = (delegate) => ({
    baseOptions: { modelAssetPath: MODEL_URL, delegate },
    runningMode: 'IMAGE',
    outputConfidenceMasks: true,
    outputCategoryMask: false
  });
  try {
    return await ImageSegmenter.createFromOptions(fileset, options('GPU'));
  } catch {
    return ImageSegmenter.createFromOptions(fileset, options('CPU'));
  }
}

/** Loads the runtime and model once (about 4 MB, cached by the browser afterwards). */
export function loadSegmenter() {
  if (!segmenterPromise) {
    segmenterPromise = createSegmenter().then(
      (s) => {
        segmenterReady = true;
        return s;
      },
      (err) => {
        segmenterPromise = null; // allow a retry later
        throw err;
      }
    );
  }
  return segmenterPromise;
}

/** True once the model is loaded, so the UI can skip the "first time only" message. */
export const isSegmenterReady = () => segmenterReady;

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not read the photo.'));
    img.src = src;
  });

async function personMask(imageSrc, img) {
  if (maskCache.has(imageSrc)) return maskCache.get(imageSrc);
  const segmenter = await loadSegmenter();
  const origW = img.naturalWidth || img.width;
  const origH = img.naturalHeight || img.height;
  const scale = Math.min(1, MAX_INPUT / Math.max(origW, origH));
  const w = Math.max(1, Math.round(origW * scale));
  const h = Math.max(1, Math.round(origH * scale));
  const input = document.createElement('canvas');
  input.width = w;
  input.height = h;
  input.getContext('2d').drawImage(img, 0, 0, w, h);

  const result = segmenter.segment(input);
  const mask = result.confidenceMasks?.[0];
  if (!mask) throw new Error('No mask returned.');
  const conf = new Float32Array(mask.getAsFloat32Array()); // copy before the mask is released
  result.close?.();
  const entry = { w: mask.width || w, h: mask.height || h, conf };
  if (maskCache.size > 12) maskCache.delete(maskCache.keys().next().value);
  maskCache.set(imageSrc, entry);
  return entry;
}

// Separable box blur on a Float32 mask, in place (two passes ≈ a soft Gaussian).
function boxBlur(src, w, h, r) {
  if (r < 1) return src;
  const tmp = new Float32Array(src.length);
  const pass = (from, to, horizontal) => {
    const len = horizontal ? w : h;
    const lines = horizontal ? h : w;
    for (let line = 0; line < lines; line++) {
      let sum = 0;
      const at = (i) => (horizontal ? line * w + i : i * w + line);
      for (let i = -r; i <= r; i++) sum += from[at(Math.min(len - 1, Math.max(0, i)))];
      for (let i = 0; i < len; i++) {
        to[at(i)] = sum / (2 * r + 1);
        sum += from[at(Math.min(len - 1, i + r + 1))] - from[at(Math.max(0, i - r))];
      }
    }
  };
  pass(src, tmp, true);
  pass(tmp, src, false);
  pass(src, tmp, true);
  pass(tmp, src, false);
  return src;
}

const smoothstep = (lo, hi, x) => {
  const t = Math.min(1, Math.max(0, (x - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
};

/**
 * Cuts the person out of a photo. Returns a PNG data URL at the photo's full size with a
 * transparent background. `softness` (0–100) widens and blurs the edge.
 * Throws if the model can't run here (the caller falls back to the old method).
 */
export async function cutOutPerson(imageSrc, softness = 35) {
  const img = await loadImage(imageSrc);
  const { w, h, conf } = await personMask(imageSrc, img);

  const s = Math.min(100, Math.max(0, softness)) / 100;
  const blurRadius = Math.round(s * Math.max(w, h) * 0.006);
  const alpha = boxBlur(new Float32Array(conf), w, h, blurRadius);
  const half = 0.06 + s * 0.3; // edge width around EDGE_CENTRE

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = w;
  maskCanvas.height = h;
  const mctx = maskCanvas.getContext('2d');
  const out = mctx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const a = smoothstep(EDGE_CENTRE - half, EDGE_CENTRE + half, alpha[i]);
    out.data[i * 4] = 255;
    out.data[i * 4 + 1] = 255;
    out.data[i * 4 + 2] = 255;
    out.data[i * 4 + 3] = Math.round(a * 255);
  }
  mctx.putImageData(out, 0, 0);

  const origW = img.naturalWidth || img.width;
  const origH = img.naturalHeight || img.height;
  const canvas = document.createElement('canvas');
  canvas.width = origW;
  canvas.height = origH;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(maskCanvas, 0, 0, origW, origH);
  ctx.globalCompositeOperation = 'source-in';
  ctx.drawImage(img, 0, 0, origW, origH);
  return canvas.toDataURL('image/png');
}

/** For tests: the raw mask of a photo (confidence that each pixel is the person). */
export async function debugPersonMask(imageSrc) {
  const img = await loadImage(imageSrc);
  return personMask(imageSrc, img);
}
