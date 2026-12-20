// Profile Pic (Pro): photo looks (a tone applied to the portrait) and backdrops (drawn behind a cut-out).
// Both are plain canvas work in the browser, like the rest of the tool.

export const PHOTO_LOOKS = [
  { id: 'none', label: 'None' },
  { id: 'bw', label: 'B&W' },
  { id: 'duotone', label: 'Duotone' },
  { id: 'warm', label: 'Warm' },
  { id: 'cool', label: 'Cool' },
  { id: 'punchy', label: 'Punchy' }
];

export const PHOTO_BACKDROPS = [
  { id: 'gradient', label: 'Gradient', hint: 'Your frame colours, corner to corner' },
  { id: 'spotlight', label: 'Spotlight', hint: 'A soft glow behind you' },
  { id: 'halftone', label: 'Halftone', hint: 'Comic dots in the second frame colour' },
  { id: 'blur', label: 'Blurred photo', hint: 'Your own background, out of focus' }
];

const LOOK_MAX_SIDE = 1600; // processing size; exports are at most 1080 px
const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

const parseHex = (hex, fallback = [255, 106, 0]) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const toCss = ([r, g, b], a = 1) => `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${a})`;
const sCurve = (v) => {
  const x = v / 255;
  const y = x < 0.5 ? 2 * x * x : 1 - 2 * (1 - x) * (1 - x);
  return (x * 0.4 + y * 0.6) * 255;
};

// Per-pixel tone functions: [r, g, b] in, [r, g, b] out.
const LOOK_FNS = {
  bw: (r, g, b) => {
    const l = clamp((0.299 * r + 0.587 * g + 0.114 * b - 128) * 1.1 + 128);
    return [l, l, l];
  },
  duotone: (r, g, b, ctx) => {
    const t = Math.pow((0.299 * r + 0.587 * g + 0.114 * b) / 255, 0.9);
    return mix(ctx.shadow, ctx.highlight, t);
  },
  warm: (r, g, b) => [clamp(r * 1.08 + 10), clamp(g * 1.02 + 4), clamp(b * 0.86)],
  cool: (r, g, b) => [clamp(r * 0.9), clamp(g * 1.0 + 2), clamp(b * 1.1 + 12)],
  punchy: (r, g, b) => {
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    return [sCurve(clamp(l + (r - l) * 1.3)), sCurve(clamp(l + (g - l) * 1.3)), sCurve(clamp(l + (b - l) * 1.3))];
  }
};

const lookCache = new Map();

/** Applies a look to ImageData in place (transparent pixels are left alone). Used by Profile Pic and GIF Maker. */
export const applyLookToImageData = (data, { look, strength = 100, tint = '#FF6A00' }) => {
  const fn = LOOK_FNS[look];
  if (!fn || !data) return data;
  const tintRgb = parseHex(tint);
  const fnCtx = { shadow: mix([14, 14, 22], tintRgb, 0.22), highlight: mix(tintRgb, [255, 255, 255], 0.38) };
  const s = Math.max(0, Math.min(100, strength)) / 100;
  const d = data.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const out = fn(r, g, b, fnCtx);
    d[i] = r + (out[0] - r) * s;
    d[i + 1] = g + (out[1] - g) * s;
    d[i + 2] = b + (out[2] - b) * s;
  }
  return data;
};

/**
 * The image with a look applied, as a canvas (alpha kept, so cut-outs stay cut out).
 * `key` names the source (its src); results are cached per source, look, strength and tint.
 */
export const applyPhotoLook = (image, key, { look, strength = 100, tint = '#FF6A00' }) => {
  const fn = LOOK_FNS[look];
  if (!image || !fn) return image;
  const cacheKey = `${key}|${look}|${strength}|${look === 'duotone' ? tint : ''}`;
  const hit = lookCache.get(cacheKey);
  if (hit) return hit;

  const w0 = image.naturalWidth || image.width;
  const h0 = image.naturalHeight || image.height;
  if (!w0 || !h0) return image;
  const scale = Math.min(1, LOOK_MAX_SIDE / Math.max(w0, h0));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w0 * scale));
  canvas.height = Math.max(1, Math.round(h0 * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  let data;
  try {
    data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  } catch {
    return image; // tainted canvas: leave the photo as it is
  }
  applyLookToImageData(data, { look, strength, tint });
  ctx.putImageData(data, 0, 0);

  if (lookCache.size >= 24) lookCache.delete(lookCache.keys().next().value);
  lookCache.set(cacheKey, canvas);
  return canvas;
};

// Blur by stepping down to a tiny canvas and back up: smooth, fast and the same in every browser.
const blurredCopy = (draw, size) => {
  const steps = [Math.max(8, Math.round(size / 8)), Math.max(4, Math.round(size / 32))];
  const prev = document.createElement('canvas');
  prev.width = steps[0];
  prev.height = steps[0];
  draw(prev.getContext('2d'), steps[0]);
  const tiny = document.createElement('canvas');
  tiny.width = steps[1];
  tiny.height = steps[1];
  const tctx = tiny.getContext('2d');
  tctx.imageSmoothingQuality = 'high';
  tctx.drawImage(prev, 0, 0, steps[1], steps[1]);
  const mid = document.createElement('canvas');
  mid.width = steps[0];
  mid.height = steps[0];
  const mctx = mid.getContext('2d');
  mctx.imageSmoothingQuality = 'high';
  mctx.drawImage(tiny, 0, 0, steps[0], steps[0]);
  return mid;
};

/**
 * Draws a backdrop over the whole square. `base` is the chosen background colour (or null),
 * `primary`/`secondary` the frame colours. For 'blur', `drawPhoto(ctx, size)` draws the
 * original photo with the portrait's own position, so the blur lines up with the subject.
 */
export const drawBackdrop = (ctx, size, { backdrop, base, primary, secondary, drawPhoto }) => {
  const baseRgb = parseHex(base && base !== 'transparent' ? base : primary);
  const p = parseHex(primary);
  const s2 = parseHex(secondary, [0, 229, 255]);
  ctx.save();
  if (backdrop === 'gradient') {
    const g = ctx.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, toCss(p));
    g.addColorStop(1, toCss(s2));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  } else if (backdrop === 'spotlight') {
    ctx.fillStyle = toCss(mix(baseRgb, [0, 0, 0], 0.62));
    ctx.fillRect(0, 0, size, size);
    const g = ctx.createRadialGradient(size / 2, size * 0.42, 0, size / 2, size * 0.42, size * 0.62);
    g.addColorStop(0, toCss(mix(baseRgb, [255, 255, 255], 0.28)));
    g.addColorStop(0.55, toCss(baseRgb, 0.85));
    g.addColorStop(1, toCss(baseRgb, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  } else if (backdrop === 'halftone') {
    ctx.fillStyle = toCss(baseRgb);
    ctx.fillRect(0, 0, size, size);
    const step = size / 26;
    const maxR = step * 0.48;
    ctx.fillStyle = toCss(s2, 0.85);
    for (let y = step / 2; y < size; y += step) {
      for (let x = step / 2; x < size; x += step) {
        // Dots grow toward the top-right corner, like a comic panel's shading.
        const t = 1 - Math.hypot(size - x, y) / (size * 1.25);
        if (t <= 0.04) continue;
        ctx.beginPath();
        ctx.arc(x, y, maxR * t, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (backdrop === 'blur' && drawPhoto) {
    const soft = blurredCopy(drawPhoto, size);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(soft, 0, 0, size, size);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
    ctx.fillRect(0, 0, size, size);
  }
  ctx.restore();
};
