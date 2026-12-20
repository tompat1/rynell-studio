// Convert Pro extras: resize on export, a target file size, images to one PDF and PDF pages to images.
// Drawing and encoding only, all in the browser: gating lives in the UI.
import { getPdfJs, getPdfLib, disposePdfDocument } from '../utils/pdfCompressor';
import { stripFileExtension } from '../utils/downloadHelper';

export const RESIZE_MODES = [
  { id: 'none', label: 'Original size' },
  { id: 'long', label: 'Max side' },
  { id: 'exact', label: 'Exact size' },
  { id: 'percent', label: 'Scale' }
];

export const RESIZE_LIMIT = 8192;
/** Output formats a resize can apply to (vector output and multi-size ICO keep their own sizes). */
export const RESIZABLE_FORMATS = new Set(['png', 'jpg', 'webp', 'avif', 'gif', 'apng', 'jxl']);
/** Formats the browser can encode at a chosen quality, so a size target can be searched for. */
export const TARGET_SIZE_FORMATS = { jpg: 'image/jpeg', webp: 'image/webp' };

export const PDF_PAGE_SIZES = [
  { id: 'fit', label: 'Fit to image' },
  { id: 'a4', label: 'A4', w: 595.28, h: 841.89 },
  { id: 'letter', label: 'Letter', w: 612, h: 792 }
];
export const PDF_MARGINS = [
  { id: 'none', label: 'No margin', pt: 0 },
  { id: 'small', label: 'Small', pt: 18 },
  { id: 'wide', label: 'Wide', pt: 48 }
];
export const PAGE_IMAGE_DPI = [72, 150, 300];

const clampSize = (n) => Math.max(1, Math.min(RESIZE_LIMIT, Math.round(n)));

export const loadImage = (url) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('This image could not be read.'));
    img.src = url;
  });

/** An SVG without width/height can report 0 × 0: give it a usable size. */
const naturalSize = (img) => ({
  w: img.naturalWidth || img.width || 1200,
  h: img.naturalHeight || img.height || 1200
});

const canvasToBlob = (canvas, mime, quality) =>
  new Promise((resolve) => canvas.toBlob(resolve, mime, quality));

/** Target width and height for a resize setting, or null when the size stays as it is. */
export const resizeTarget = (w, h, resize) => {
  if (!resize || resize.mode === 'none') return null;
  if (resize.mode === 'long') {
    // A cap, not a target: an image already smaller keeps its size.
    const k = Math.min(1, Number(resize.long) / Math.max(w, h));
    if (!(k > 0) || k === 1) return null;
    return { w: clampSize(w * k), h: clampSize(h * k), crop: false };
  }
  if (resize.mode === 'percent') {
    const k = Number(resize.percent) / 100;
    if (!(k > 0)) return null;
    return { w: clampSize(w * k), h: clampSize(h * k), crop: false };
  }
  if (resize.mode === 'exact') {
    const tw = Number(resize.width);
    const th = Number(resize.height);
    if (!(tw > 0) || !(th > 0)) return null;
    return { w: clampSize(tw), h: clampSize(th), crop: true };
  }
  return null;
};

/** Draws an image into a w × h canvas; with crop it fills the frame and trims the overflow evenly. */
const drawInto = (img, w, h, { crop = false, fill = null } = {}) => {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (fill && fill !== 'transparent') {
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const { w: sw, h: sh } = naturalSize(img);
  if (crop) {
    const k = Math.max(w / sw, h / sh);
    const cw = w / k;
    const ch = h / k;
    ctx.drawImage(img, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, w, h);
  } else {
    ctx.drawImage(img, 0, 0, w, h);
  }
  return canvas;
};

/**
 * Resizes an image to a lossless PNG File for the converter to work from.
 * Returns null when the setting leaves the size as it is.
 */
export const resizeImageFile = async (sourceUrl, name, resize) => {
  const img = await loadImage(sourceUrl);
  const { w, h } = naturalSize(img);
  const target = resizeTarget(w, h, resize);
  if (!target || (target.w === w && target.h === h && !target.crop)) return null;
  const canvas = drawInto(img, target.w, target.h, { crop: target.crop });
  const blob = await canvasToBlob(canvas, 'image/png');
  canvas.width = 0;
  if (!blob) throw new Error(`This browser can’t make an image ${target.w} × ${target.h} px.`);
  return {
    file: new File([blob], `${stripFileExtension(name || 'image')}.png`, { type: 'image/png' }),
    width: target.w,
    height: target.h
  };
};

/**
 * Finds the best quality that keeps a JPG or WebP under `targetBytes`.
 * If even low quality is too big, it shrinks the image step by step until it fits.
 */
export const encodeUnderSize = async (sourceUrl, { mime, targetBytes, bg = null }) => {
  const img = await loadImage(sourceUrl);
  const { w, h } = naturalSize(img);
  const fill = mime === 'image/jpeg' ? (bg && bg !== 'transparent' ? bg : '#FFFFFF') : bg;
  const MIN_Q = 0.3;
  let scale = 1;
  let best = null;

  for (let step = 0; step < 10; step += 1) {
    const cw = Math.max(1, Math.round(w * scale));
    const ch = Math.max(1, Math.round(h * scale));
    const canvas = drawInto(img, cw, ch, { fill });
    const top = await canvasToBlob(canvas, mime, 0.95);
    if (top && top.size <= targetBytes) {
      canvas.width = 0;
      return { blob: top, quality: 95, width: cw, height: ch, met: true, scaled: scale < 1 };
    }
    const floor = await canvasToBlob(canvas, mime, MIN_Q);
    if (floor && floor.size <= targetBytes) {
      // Binary search between the floor and the top for the highest quality that fits.
      let lo = MIN_Q;
      let hi = 0.95;
      let fit = floor;
      let fitQ = MIN_Q;
      for (let i = 0; i < 7; i += 1) {
        const q = (lo + hi) / 2;
        const b = await canvasToBlob(canvas, mime, q);
        if (b && b.size <= targetBytes) {
          fit = b;
          fitQ = q;
          lo = q;
        } else {
          hi = q;
        }
      }
      canvas.width = 0;
      return { blob: fit, quality: Math.round(fitQ * 100), width: cw, height: ch, met: true, scaled: scale < 1 };
    }
    if (floor && (!best || floor.size < best.blob.size)) {
      best = { blob: floor, quality: Math.round(MIN_Q * 100), width: cw, height: ch, met: false, scaled: scale < 1 };
    }
    canvas.width = 0;
    // Shrink by about how much too big it still is, but never by more than half in one go.
    const ratio = floor ? Math.sqrt(targetBytes / floor.size) : 0.8;
    scale *= Math.max(0.5, Math.min(0.9, ratio * 0.97));
    if (cw <= 16 || ch <= 16) break;
  }
  if (!best) throw new Error('This browser couldn’t encode the image.');
  return best;
};

/** Image bytes pdf-lib can embed: JPGs go in untouched, PNGs as they are, anything else as a JPG (or PNG with transparency). */
const imageForPdf = async (file) => {
  const type = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();
  if (type === 'image/jpeg' || /\.jpe?g$/.test(name)) return { kind: 'jpg', bytes: await file.arrayBuffer() };
  if (type === 'image/png' || name.endsWith('.png')) return { kind: 'png', bytes: await file.arrayBuffer() };
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    let { w, h } = naturalSize(img);
    const k = Math.min(1, 4000 / Math.max(w, h));
    w = Math.round(w * k);
    h = Math.round(h * k);
    const canvas = drawInto(img, w, h);
    const keepAlpha = /svg|gif|webp|avif|png/.test(type) || /\.(svg|gif|webp|avif)$/.test(name);
    const blob = keepAlpha ? await canvasToBlob(canvas, 'image/png') : await canvasToBlob(canvas, 'image/jpeg', 0.92);
    canvas.width = 0;
    if (!blob) throw new Error(`${file.name} could not be read.`);
    return { kind: keepAlpha ? 'png' : 'jpg', bytes: await blob.arrayBuffer() };
  } finally {
    URL.revokeObjectURL(url);
  }
};

/**
 * Puts images into one PDF, one per page, in the order given.
 * A4 and Letter turn to landscape for wide images; "fit" makes each page the image's own size.
 */
export const imagesToPdf = async (files, { pageSize = 'a4', margin = 'small', onProgress } = {}) => {
  const { PDFDocument } = await getPdfLib();
  const pdf = await PDFDocument.create();
  pdf.setProducer('Rynell Studio');
  pdf.setCreator('Rynell Studio · studio.rynell.org');
  const size = PDF_PAGE_SIZES.find((s) => s.id === pageSize) || PDF_PAGE_SIZES[1];
  const gap = (PDF_MARGINS.find((m) => m.id === margin) || PDF_MARGINS[1]).pt;
  const failed = [];

  for (let i = 0; i < files.length; i += 1) {
    onProgress?.(i, files.length);
    try {
      const { kind, bytes } = await imageForPdf(files[i]);
      const image = kind === 'jpg' ? await pdf.embedJpg(bytes) : await pdf.embedPng(bytes);
      const iw = image.width;
      const ih = image.height;
      let pw;
      let ph;
      if (size.id === 'fit') {
        // 96 px to the inch (0.75 pt a pixel), within the PDF limit of 14,400 pt a side.
        const k = Math.min(0.75, (14400 - gap * 2) / Math.max(iw, ih));
        pw = iw * k + gap * 2;
        ph = ih * k + gap * 2;
      } else {
        const landscape = iw > ih;
        pw = landscape ? size.h : size.w;
        ph = landscape ? size.w : size.h;
      }
      const page = pdf.addPage([pw, ph]);
      const k = Math.min((pw - gap * 2) / iw, (ph - gap * 2) / ih);
      const dw = iw * k;
      const dh = ih * k;
      page.drawImage(image, { x: (pw - dw) / 2, y: (ph - dh) / 2, width: dw, height: dh });
    } catch {
      failed.push(files[i].name);
    }
  }
  if (!pdf.getPageCount()) throw new Error('None of these images could go into a PDF.');
  const bytes = await pdf.save();
  return { blob: new Blob([bytes], { type: 'application/pdf' }), pages: pdf.getPageCount(), failed };
};

/** Renders every page of a PDF to PNG or JPG at a DPI. Returns ZIP-ready entries. */
export const pdfToImages = async (file, { format = 'png', dpi = 150, onProgress } = {}) => {
  const pdfjs = await getPdfJs();
  const loadingTask = pdfjs.getDocument({ data: await file.arrayBuffer() });
  let pdf = null;
  const entries = [];
  const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
  const base = stripFileExtension(file.name || 'document') || 'document';
  try {
    pdf = await loadingTask.promise;
    const digits = String(pdf.numPages).length;
    for (let n = 1; n <= pdf.numPages; n += 1) {
      onProgress?.(n - 1, pdf.numPages);
      const page = await pdf.getPage(n);
      const base1 = page.getViewport({ scale: 1 });
      // PDF units are 1/72 inch; keep the longest side within what canvases can hold.
      const scale = Math.min(dpi / 72, RESIZE_LIMIT / Math.max(base1.width, base1.height));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport }).promise;
      const blob = await canvasToBlob(canvas, mime, 0.92);
      canvas.width = 0;
      canvas.height = 0;
      page.cleanup?.();
      if (!blob) throw new Error(`Page ${n} is too large for this browser at ${dpi} DPI.`);
      entries.push({ name: `${base}-page-${String(n).padStart(digits, '0')}.${format}`, blob });
    }
    return entries;
  } finally {
    await disposePdfDocument(pdf, loadingTask);
  }
};
