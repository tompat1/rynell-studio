// GIF Maker Pro extras: video to frames, fitting a size limit, and animated WebP / APNG export.
// All in the browser, on canvases. Gating lives in the UI.
import { encodeFramesToAnimatedGif } from '../utils/gifEncoder';

// ---------- Video to GIF ----------

export const VIDEO_FPS_OPTIONS = [5, 10, 15, 20];
export const VIDEO_WIDTH_OPTIONS = [240, 320, 480, 640, 0]; // 0 = the video's own width
export const MAX_VIDEO_FRAMES = 300;

export const isVideoFile = (file) =>
  /^video\//i.test(file?.type || '') || /\.(mp4|m4v|mov|webm|ogv|mkv)$/i.test(file?.name || '');

/** Loads a video's metadata. Resolves { video, duration, width, height } or rejects if the browser can't play it. */
export const loadVideo = (url) =>
  new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    const fail = () => reject(new Error('This browser can’t open that video. MP4 and WebM work in most browsers; MOV works in Safari.'));
    video.onloadedmetadata = () => {
      if (!video.videoWidth || !Number.isFinite(video.duration)) {
        fail();
        return;
      }
      resolve({ video, duration: video.duration, width: video.videoWidth, height: video.videoHeight });
    };
    video.onerror = fail;
    video.src = url;
  });

const seekTo = (video, t) =>
  new Promise((resolve, reject) => {
    const done = () => {
      video.removeEventListener('seeked', done);
      video.removeEventListener('error', bad);
      resolve();
    };
    const bad = () => {
      video.removeEventListener('seeked', done);
      reject(new Error('The video stopped decoding part-way.'));
    };
    video.addEventListener('seeked', done);
    video.addEventListener('error', bad);
    video.currentTime = t;
  });

/** How many frames a clip gives at a frame rate, capped. */
export const clipFrameCount = (start, end, fps) =>
  Math.max(1, Math.min(MAX_VIDEO_FRAMES, Math.floor(Math.max(0, end - start) * fps) || 1));

/**
 * Grabs frames from a video between `start` and `end` (seconds) at `fps`, scaled to `maxWidth` (0 = own size).
 * Returns JPEG blobs (videos have no transparency, and JPEG keeps hundreds of frames light).
 */
export const extractVideoFrames = async (video, { start, end, fps, maxWidth = 480, onProgress }) => {
  const count = clipFrameCount(start, end, fps);
  const scale = maxWidth > 0 ? Math.min(1, maxWidth / video.videoWidth) : 1;
  const w = Math.max(2, Math.round(video.videoWidth * scale));
  const h = Math.max(2, Math.round(video.videoHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const out = [];
  const lastTime = Math.max(0, video.duration - 0.001);
  for (let i = 0; i < count; i += 1) {
    onProgress?.(i, count);
    await seekTo(video, Math.min(lastTime, start + i / fps));
    ctx.drawImage(video, 0, 0, w, h);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
    if (!blob) throw new Error('This browser couldn’t save a video frame.');
    out.push(blob);
  }
  canvas.width = 0;
  return { blobs: out, width: w, height: h, delayMs: Math.round(1000 / fps) };
};

// ---------- Fit a size limit ----------

export const GIF_SIZE_TARGETS = [
  { id: 'slack', label: 'Slack emoji', bytes: 128 * 1024 },
  { id: 'discord-emoji', label: 'Discord emoji', bytes: 256 * 1024 },
  { id: 'discord', label: 'Discord upload', bytes: 10 * 1024 * 1024 },
  { id: 'custom', label: 'Custom' }
];

const yieldToUi = () => new Promise((resolve) => setTimeout(resolve, 0));

const scaleImageData = (imageData, w, h) => {
  const src = document.createElement('canvas');
  src.width = imageData.width;
  src.height = imageData.height;
  src.getContext('2d').putImageData(imageData, 0, 0);
  const dst = document.createElement('canvas');
  dst.width = w;
  dst.height = h;
  const ctx = dst.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, w, h);
  const out = ctx.getImageData(0, 0, w, h);
  src.width = 0;
  dst.width = 0;
  return out;
};

/** Keeps every `stride`-th frame and adds the skipped frames' time to it, so the timing stays the same. */
const thinFrames = (frames, stride) => {
  if (stride <= 1) return frames;
  const out = [];
  for (let i = 0; i < frames.length; i += stride) {
    const group = frames.slice(i, i + stride);
    out.push({ ...group[0], delayMs: group.reduce((t, f) => t + (f.delayMs || 100), 0) });
  }
  return out;
};

/**
 * Re-encodes a GIF until it fits `targetBytes`: fewer colours first, then a smaller canvas,
 * then fewer frames (keeping the timing). Returns the smallest result if nothing fits.
 */
export const fitGifToSize = async (frames, { width, height, loopCount, targetBytes, onStep }) => {
  let scale = 1;
  let stride = 1;
  let best = null;
  const scaledCache = new Map();
  const framesAt = (s) => {
    if (s === 1) return frames;
    const w = Math.max(8, Math.round(width * s));
    const h = Math.max(8, Math.round(height * s));
    const key = `${w}x${h}`;
    if (!scaledCache.has(key)) {
      scaledCache.clear();
      scaledCache.set(key, frames.map((f) => ({ ...f, imageData: scaleImageData(f.imageData, w, h) })));
    }
    return scaledCache.get(key);
  };

  for (let round = 0; round < 16; round += 1) {
    const base = framesAt(scale);
    const set = thinFrames(base, stride);
    const w = set[0].imageData.width;
    const h = set[0].imageData.height;
    for (const colors of round === 0 ? [256, 128, 64, 32] : [64, 32]) {
      onStep?.({ colors, width: w, height: h, frames: set.length });
      await yieldToUi();
      const blob = encodeFramesToAnimatedGif(set, { width: w, height: h, loopCount, maxColors: colors });
      const result = { blob, colors, width: w, height: h, frames: set.length, met: blob.size <= targetBytes };
      if (!best || blob.size < best.blob.size) best = result;
      if (result.met) return result;
    }
    const ratio = targetBytes / best.blob.size;
    if (Math.min(w, h) > 48 && scale > 0.12) {
      scale *= Math.max(0.5, Math.min(0.88, Math.sqrt(ratio) * 0.95));
    } else if (set.length > 4) {
      stride *= 2;
    } else {
      break;
    }
  }
  return best;
};

// ---------- Animated WebP and APNG ----------

const frameCanvas = (imageData) => {
  const canvas = document.createElement('canvas');
  canvas.width = imageData.width;
  canvas.height = imageData.height;
  canvas.getContext('2d').putImageData(imageData, 0, 0);
  return canvas;
};

const toBytes = async (canvas, mime, quality) => {
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, mime, quality));
  if (!blob || blob.type !== mime) return null;
  return new Uint8Array(await blob.arrayBuffer());
};

const u32le = (n) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
const u24le = (n) => [n & 255, (n >> 8) & 255, (n >> 16) & 255];
const ascii = (s) => [...s].map((c) => c.charCodeAt(0));

const riffChunk = (fourcc, payload) => {
  const pad = payload.length % 2;
  const out = new Uint8Array(8 + payload.length + pad);
  out.set(ascii(fourcc), 0);
  out.set(u32le(payload.length), 4);
  out.set(payload, 8);
  return out;
};

const concat = (parts) => {
  const total = parts.reduce((t, p) => t + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
};

/** The image chunks (ALPH + VP8, or VP8L, or VP8) of a still WebP file, ready to go inside an ANMF frame. */
const webpImageChunks = (bytes) => {
  const parts = [];
  let off = 12; // after "RIFF" size "WEBP"
  while (off + 8 <= bytes.length) {
    const id = String.fromCharCode(...bytes.subarray(off, off + 4));
    const size = bytes[off + 4] | (bytes[off + 5] << 8) | (bytes[off + 6] << 16) | (bytes[off + 7] << 24);
    const full = 8 + size + (size % 2);
    if (id === 'ALPH' || id === 'VP8 ' || id === 'VP8L') parts.push(bytes.subarray(off, off + full));
    off += full;
  }
  return parts;
};

/** True if this browser can save canvases as WebP (Safari can't), which animated WebP needs. */
export const canEncodeWebp = () => {
  try {
    const c = document.createElement('canvas');
    c.width = 1;
    c.height = 1;
    return c.toDataURL('image/webp').startsWith('data:image/webp');
  } catch {
    return false;
  }
};

/** Animated WebP from GIF Maker frames ({ imageData, delayMs }). Full colour and transparency. */
export const encodeAnimatedWebp = async (frames, { width, height, loopCount = 0, quality = 0.9, onProgress }) => {
  const anmf = [];
  let hasAlpha = false;
  for (let i = 0; i < frames.length; i += 1) {
    onProgress?.(i, frames.length);
    const bytes = await toBytes(frameCanvas(frames[i].imageData), 'image/webp', quality);
    if (!bytes) throw new Error('This browser can’t save WebP. Try Chrome, Edge or Firefox.');
    const chunks = webpImageChunks(bytes);
    if (chunks.some((c) => c[0] === 0x41 /* A */ || (c[0] === 0x56 && c[3] === 0x4c) /* VP8L */)) hasAlpha = true;
    const header = new Uint8Array([
      ...u24le(0), ...u24le(0), // x, y (in 2 px units)
      ...u24le(width - 1), ...u24le(height - 1),
      ...u24le(Math.max(1, Math.min(0xffffff, Math.round(frames[i].delayMs || 100)))),
      0x02 // do not blend: every frame replaces the canvas, transparency included
    ]);
    anmf.push(riffChunk('ANMF', concat([header, ...chunks])));
    if (i % 8 === 7) await yieldToUi();
  }
  const vp8x = riffChunk('VP8X', new Uint8Array([
    0x02 | (hasAlpha ? 0x10 : 0), 0, 0, 0,
    ...u24le(width - 1), ...u24le(height - 1)
  ]));
  const anim = riffChunk('ANIM', new Uint8Array([0, 0, 0, 0, loopCount & 255, (loopCount >> 8) & 255]));
  const body = concat([new Uint8Array(ascii('WEBP')), vp8x, anim, ...anmf]);
  const file = concat([new Uint8Array(ascii('RIFF')), new Uint8Array(u32le(body.length)), body]);
  return new Blob([file], { type: 'image/webp' });
};

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
const crc32 = (bytes) => {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) c = CRC_TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const u32be = (n) => [(n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255];
const u16be = (n) => [(n >> 8) & 255, n & 255];

const pngChunk = (type, data) => {
  const typeAndData = concat([new Uint8Array(ascii(type)), data]);
  return concat([new Uint8Array(u32be(data.length)), typeAndData, new Uint8Array(u32be(crc32(typeAndData)))]);
};

/** The IHDR data and the IDAT payloads of a PNG file. */
const pngParts = (bytes) => {
  let ihdr = null;
  const idat = [];
  let off = 8;
  while (off + 8 <= bytes.length) {
    const len = ((bytes[off] << 24) | (bytes[off + 1] << 16) | (bytes[off + 2] << 8) | bytes[off + 3]) >>> 0;
    const type = String.fromCharCode(...bytes.subarray(off + 4, off + 8));
    const data = bytes.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') ihdr = data;
    if (type === 'IDAT') idat.push(data);
    off += 12 + len;
  }
  return { ihdr, idat };
};

/** Animated PNG from GIF Maker frames. Full colour and transparency; plays in every current browser. */
export const encodeApng = async (frames, { width, height, loopCount = 0, onProgress }) => {
  const parts = [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])];
  let seq = 0;
  for (let i = 0; i < frames.length; i += 1) {
    onProgress?.(i, frames.length);
    const bytes = await toBytes(frameCanvas(frames[i].imageData), 'image/png');
    if (!bytes) throw new Error('This browser couldn’t save a PNG frame.');
    const { ihdr, idat } = pngParts(bytes);
    if (i === 0) {
      parts.push(pngChunk('IHDR', ihdr));
      parts.push(pngChunk('acTL', new Uint8Array([...u32be(frames.length), ...u32be(loopCount)])));
    }
    const delay = Math.max(1, Math.min(65535, Math.round(frames[i].delayMs || 100)));
    parts.push(pngChunk('fcTL', new Uint8Array([
      ...u32be(seq++), ...u32be(width), ...u32be(height), ...u32be(0), ...u32be(0),
      ...u16be(delay), ...u16be(1000),
      0, // dispose: none (the next frame covers everything)
      0 // blend: source, so transparency replaces what was there
    ])));
    for (const data of idat) {
      parts.push(i === 0 ? pngChunk('IDAT', data) : pngChunk('fdAT', concat([new Uint8Array(u32be(seq++)), data])));
    }
    if (i % 8 === 7) await yieldToUi();
  }
  parts.push(pngChunk('IEND', new Uint8Array(0)));
  return new Blob([concat(parts)], { type: 'image/apng' });
};

// ---------- Look & crop ----------

export const CROP_FOCUS = [
  { id: 'center', label: 'Centre', x: 0.5, y: 0.5 },
  { id: 'top', label: 'Top', x: 0.5, y: 0 },
  { id: 'bottom', label: 'Bottom', x: 0.5, y: 1 },
  { id: 'left', label: 'Left', x: 0, y: 0.5 },
  { id: 'right', label: 'Right', x: 1, y: 0.5 }
];
