// Animated frame export (Pro). GIF uses GIF Maker's encoder; video uses the browser's MediaRecorder.
import { encodeFramesToAnimatedGif } from '../utils/gifEncoder';

export const ANIMATION_MOTIONS = [
  { id: 'pulse', label: 'Pulse' },
  { id: 'spin', label: 'Spin' }
];

/**
 * @param {(canvas: HTMLCanvasElement, phase: number) => void} drawFrame draws one frame at phase 0–1
 * @returns {Promise<Blob>}
 */
export async function renderAnimatedGif({ drawFrame, size = 480, frameCount = 30, delayMs = 60, onProgress }) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const frames = [];
  for (let i = 0; i < frameCount; i++) {
    drawFrame(canvas, i / frameCount);
    frames.push({ imageData: ctx.getImageData(0, 0, size, size), delayMs });
    onProgress?.(i / frameCount);
    // Let the UI breathe between frames
    await new Promise((r) => setTimeout(r, 0));
  }
  return encodeFramesToAnimatedGif(frames, { width: size, height: size, loopCount: 0, maxColors: 256, useGlobalPaletteOnly: true });
}

const VIDEO_TYPES = [
  ['video/mp4;codecs=avc1.42E01E', 'mp4'],
  ['video/mp4', 'mp4'],
  ['video/webm;codecs=vp9', 'webm'],
  ['video/webm;codecs=vp8', 'webm'],
  ['video/webm', 'webm']
];

export function pickVideoType() {
  if (typeof MediaRecorder === 'undefined' || typeof HTMLCanvasElement === 'undefined') return null;
  if (!('captureStream' in HTMLCanvasElement.prototype)) return null;
  for (const [mime, ext] of VIDEO_TYPES) {
    if (MediaRecorder.isTypeSupported?.(mime)) return { mime, ext };
  }
  return null;
}

/** Records the animation in real time: `loops` cycles of `loopMs`. Resolves with { blob, ext }. */
export function recordAnimatedVideo({ drawFrame, size = 720, loopMs = 2000, loops = 3, fps = 30 }) {
  const type = pickVideoType();
  if (!type) return Promise.reject(new Error('unsupported'));

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  drawFrame(canvas, 0);

  const stream = canvas.captureStream(fps);
  const recorder = new MediaRecorder(stream, { mimeType: type.mime, videoBitsPerSecond: 6_000_000 });
  const chunks = [];
  recorder.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };

  return new Promise((resolve, reject) => {
    recorder.onerror = () => reject(new Error('record-failed'));
    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      resolve({ blob: new Blob(chunks, { type: type.mime.split(';')[0] }), ext: type.ext });
    };
    const start = performance.now();
    const total = loopMs * loops;
    const tick = (now) => {
      const elapsed = now - start;
      drawFrame(canvas, (elapsed % loopMs) / loopMs);
      if (elapsed < total) requestAnimationFrame(tick);
      else recorder.stop();
    };
    recorder.start(250);
    requestAnimationFrame(tick);
  });
}
