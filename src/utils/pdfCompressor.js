/**
 * Rynell Studio — 100% Browser-Local PDF Compression Engine
 *
 * Dual-mode architecture:
 *  1. Structural & In-Place Image XObject Optimization (pdf-lib):
 *     Preserves 100% selectable text, vector paths, hyperlinks & bookmarks while
 *     stripping metadata/incremental updates, enabling PDF Object Streams, and
 *     recompressing embedded JPEG & FlateDecode raster images in-place.
 *  2. Full-Page Rebuild / Extreme Squeeze (pdfjs-dist + pdf-lib):
 *     Renders pages at target DPI, encodes with optimized JPEG (or grayscale),
 *     and reassembles a compact PDF at exact original page dimensions.
 *
 * All heavy libraries (pdf-lib, pdfjs-dist) are dynamically imported on demand
 * to keep initial app bundle size untouched.
 */

export const MAX_PDF_FILE_SIZE = 100 * 1024 * 1024; // 100 MB per PDF

export const PDF_COMPRESSION_PRESETS = [
  {
    id: 'balanced',
    name: 'SMART BALANCED',
    badge: 'RECOMMENDED',
    tag: 'TEXT SAFE',
    description: 'Keeps selectable text & vectors crisp while recompressing embedded images & scrubbing bloat.',
    quality: 74,
    dpi: 150,
    maxImageDim: 1600,
    stripMetadata: true,
    grayscale: false,
    rasterizePages: false
  },
  {
    id: 'web',
    name: 'WEB & EMAIL',
    badge: 'SMALL FILE',
    tag: 'TEXT SAFE',
    description: 'Optimized for email attachments & Slack/Discord sharing. Downscales oversized photos in-place.',
    quality: 58,
    dpi: 120,
    maxImageDim: 1100,
    stripMetadata: true,
    grayscale: false,
    rasterizePages: false
  },
  {
    id: 'extreme',
    name: 'EXTREME SQUEEZE',
    badge: 'MAX SAVINGS',
    tag: 'REBUILD',
    description: 'Rebuilds pages at compact DPI. Crushes heavy scans, Canva/Figma exports & bloated decks.',
    quality: 56,
    dpi: 110,
    maxImageDim: 1000,
    stripMetadata: true,
    grayscale: false,
    rasterizePages: true
  },
  {
    id: 'lossless',
    name: 'LOSSLESS CLEAN',
    badge: '100% EXACT',
    tag: 'STRUCTURE',
    description: 'Object streams, dead-object pruning & metadata scrub without touching any image pixels.',
    quality: 95,
    dpi: 300,
    maxImageDim: 4096,
    stripMetadata: true,
    grayscale: false,
    rasterizePages: false,
    losslessOnly: true
  },
  {
    id: 'print',
    name: 'PRINT ARCHIVE',
    badge: 'HIGH-RES',
    tag: 'TEXT SAFE',
    description: 'Preserves high-DPI clarity for decks & client handoffs while trimming excess file weight.',
    quality: 86,
    dpi: 240,
    maxImageDim: 2400,
    stripMetadata: false,
    grayscale: false,
    rasterizePages: false
  }
];

let pdfLibPromise = null;
let pdfjsPromise = null;

export async function getPdfLib() {
  if (!pdfLibPromise) {
    pdfLibPromise = import('pdf-lib');
  }
  return pdfLibPromise;
}

export async function getPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = (async () => {
      const pdfjs = await import('pdfjs-dist');
      if (!pdfjs.GlobalWorkerOptions.workerSrc) {
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          'pdfjs-dist/build/pdf.worker.min.mjs',
          import.meta.url
        ).href;
      }
      return pdfjs;
    })();
  }
  return pdfjsPromise;
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, idx);
  return `${value >= 100 ? value.toFixed(0) : value >= 10 ? value.toFixed(1) : value.toFixed(2)} ${units[idx]}`;
}

/**
 * Reverse PNG row filters (PDF Predictor 10..15, RFC 2083) on inflated FlateDecode image bytes.
 */
function unfilterPngPredictor(data, width, height, channels) {
  const stride = width * channels;
  const rowBytes = stride + 1;
  if (data.length < height * rowBytes) return null;

  const out = new Uint8Array(height * stride);
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    if (pa <= pb && pa <= pc) return a;
    if (pb <= pc) return b;
    return c;
  };

  for (let y = 0; y < height; y++) {
    const inRow = y * rowBytes;
    const outRow = y * stride;
    const prevRow = (y - 1) * stride;
    const filterType = data[inRow];

    for (let x = 0; x < stride; x++) {
      const raw = data[inRow + 1 + x];
      const left = x >= channels ? out[outRow + x - channels] : 0;
      const up = y > 0 ? out[prevRow + x] : 0;
      const upLeft = y > 0 && x >= channels ? out[prevRow + x - channels] : 0;

      let val;
      if (filterType === 0) val = raw;
      else if (filterType === 1) val = (raw + left) & 0xff;
      else if (filterType === 2) val = (raw + up) & 0xff;
      else if (filterType === 3) val = (raw + ((left + up) >> 1)) & 0xff;
      else if (filterType === 4) val = (raw + paeth(left, up, upLeft)) & 0xff;
      else return null;

      out[outRow + x] = val;
    }
  }
  return out;
}

/**
 * Inflate raw zlib/deflate bytes using browser-native DecompressionStream.
 */
async function inflateBytes(compressedBytes) {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const stream = new Blob([compressedBytes])
      .stream()
      .pipeThrough(new DecompressionStream('deflate'));
    const buffer = await new Response(stream).arrayBuffer();
    return new Uint8Array(buffer);
  } catch {
    return null;
  }
}

/**
 * Convert canvas to JPEG Uint8Array.
 */
function canvasToJpegBytes(canvas, quality) {
  return new Promise((resolve) => {
    canvas.toBlob(
      async (blob) => {
        if (!blob) {
          resolve(null);
          return;
        }
        const buf = await blob.arrayBuffer();
        resolve(new Uint8Array(buf));
      },
      'image/jpeg',
      Math.max(0.2, Math.min(0.98, quality))
    );
  });
}

/**
 * Apply optional downscaling & grayscale conversion onto a canvas and export JPEG bytes.
 */
async function encodeBitmapToJpeg(sourceWidth, sourceHeight, drawFn, { maxDim, quality, grayscale }) {
  const longest = Math.max(sourceWidth, sourceHeight);
  const scale = maxDim && longest > maxDim ? maxDim / longest : 1;
  const targetW = Math.max(1, Math.round(sourceWidth * scale));
  const targetH = Math.max(1, Math.round(sourceHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d', { willReadFrequently: grayscale });
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  drawFn(ctx, targetW, targetH);

  if (grayscale) {
    const imgData = ctx.getImageData(0, 0, targetW, targetH);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const lum = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
      data[i] = lum;
      data[i + 1] = lum;
      data[i + 2] = lum;
    }
    ctx.putImageData(imgData, 0, 0);
  }

  const jpegBytes = await canvasToJpegBytes(canvas, quality);
  canvas.width = 0;
  canvas.height = 0;
  if (!jpegBytes) return null;
  return { bytes: jpegBytes, width: targetW, height: targetH };
}

/**
 * Recompress embedded JPEG & FlateDecode Image XObjects in-place inside a pdf-lib document.
 * Preserves selectable text, vectors, links, and layout 100%.
 */
async function recompressEmbeddedImages(pdfDoc, pdfLib, options, onProgress) {
  const { PDFName, PDFNumber, PDFRawStream, PDFArray } = pdfLib;
  const { quality, maxImageDim, grayscale } = options;

  // Collect all SMask object refs so we never corrupt alpha masks
  const maskRefTags = new Set();
  const imageEntries = [];

  for (const [ref, obj] of pdfDoc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const dict = obj.dict;
    const subtype = dict.lookup(PDFName.of('Subtype'));
    if (subtype !== PDFName.of('Image')) continue;

    const smaskRef = dict.get(PDFName.of('SMask'));
    if (smaskRef?.tag) maskRefTags.add(smaskRef.tag);
    const maskRef = dict.get(PDFName.of('Mask'));
    if (maskRef?.tag) maskRefTags.add(maskRef.tag);

    imageEntries.push({ ref, obj });
  }

  let imagesProcessed = 0;
  let imagesCompressed = 0;
  let bytesSavedInImages = 0;

  for (let i = 0; i < imageEntries.length; i++) {
    const { ref, obj } = imageEntries[i];
    if (maskRefTags.has(ref.tag)) continue;

    const dict = obj.dict;
    const isImageMask = dict.lookup(PDFName.of('ImageMask'));
    if (isImageMask && isImageMask.asBoolean?.()) continue;

    // Skip images with soft-masks/transparency to avoid losing alpha cutouts
    if (dict.has(PDFName.of('SMask')) || dict.has(PDFName.of('Mask'))) continue;

    const widthObj = dict.lookup(PDFName.of('Width'));
    const heightObj = dict.lookup(PDFName.of('Height'));
    const width = widthObj?.asNumber?.() || 0;
    const height = heightObj?.asNumber?.() || 0;
    const rawBytes = obj.contents;

    // Skip tiny icons/thumbnails
    if (width < 48 || height < 48 || !rawBytes || rawBytes.length < 4096) continue;

    const filterObj = dict.lookup(PDFName.of('Filter'));
    let filterName = null;
    if (filterObj instanceof PDFName) {
      filterName = filterObj.decodeText();
    } else if (filterObj instanceof PDFArray && filterObj.size() === 1) {
      const first = filterObj.lookup(0);
      if (first instanceof PDFName) filterName = first.decodeText();
    }

    imagesProcessed++;
    onProgress?.({
      stage: 'images',
      current: i + 1,
      total: imageEntries.length,
      label: `Optimizing embedded image ${i + 1} / ${imageEntries.length}...`
    });

    let encoded = null;

    if (filterName === 'DCTDecode') {
      // Embedded JPEG
      try {
        const blob = new Blob([rawBytes], { type: 'image/jpeg' });
        const bitmap = await createImageBitmap(blob);
        encoded = await encodeBitmapToJpeg(
          bitmap.width || width,
          bitmap.height || height,
          (ctx, tw, th) => ctx.drawImage(bitmap, 0, 0, tw, th),
          { maxDim: maxImageDim, quality, grayscale }
        );
        bitmap.close?.();
      } catch {
        // Unsupported JPEG colorspace (e.g. CMYK) — safely skip
      }
    } else if (filterName === 'FlateDecode') {
      // Embedded deflated raw or PNG-predicted pixel stream (RGB or Grayscale)
      const bpc = dict.lookup(PDFName.of('BitsPerComponent'))?.asNumber?.() || 8;
      const colorSpaceObj = dict.lookup(PDFName.of('ColorSpace'));
      const colorSpaceName = colorSpaceObj instanceof PDFName ? colorSpaceObj.decodeText() : null;

      let predictor = 1;
      const decodeParmsObj = dict.lookup(PDFName.of('DecodeParms'));
      if (decodeParmsObj) {
        const parmsDict = decodeParmsObj instanceof PDFArray ? decodeParmsObj.lookup(0) : decodeParmsObj;
        const predObj = parmsDict?.lookup?.(PDFName.of('Predictor'));
        predictor = predObj?.asNumber?.() || 1;
      }

      const supportedPredictor = predictor === 1 || (predictor >= 10 && predictor <= 15);
      if (bpc === 8 && supportedPredictor && (colorSpaceName === 'DeviceRGB' || colorSpaceName === 'DeviceGray')) {
        const channels = colorSpaceName === 'DeviceRGB' ? 3 : 1;
        const expectedLen = width * height * channels;
        const inflated = await inflateBytes(rawBytes);
        const pixelBytes = inflated
          ? (predictor >= 10 ? unfilterPngPredictor(inflated, width, height, channels) : inflated)
          : null;

        if (pixelBytes && pixelBytes.length >= expectedLen) {
          const srcCanvas = document.createElement('canvas');
          srcCanvas.width = width;
          srcCanvas.height = height;
          const srcCtx = srcCanvas.getContext('2d');
          if (srcCtx) {
            const rgba = new Uint8ClampedArray(width * height * 4);
            if (channels === 3) {
              for (let p = 0, q = 0; p < width * height * 4; p += 4, q += 3) {
                rgba[p] = pixelBytes[q];
                rgba[p + 1] = pixelBytes[q + 1];
                rgba[p + 2] = pixelBytes[q + 2];
                rgba[p + 3] = 255;
              }
            } else {
              for (let p = 0, q = 0; p < width * height * 4; p += 4, q += 1) {
                const v = pixelBytes[q];
                rgba[p] = v;
                rgba[p + 1] = v;
                rgba[p + 2] = v;
                rgba[p + 3] = 255;
              }
            }
            srcCtx.putImageData(new ImageData(rgba, width, height), 0, 0);
            encoded = await encodeBitmapToJpeg(
              width,
              height,
              (ctx, tw, th) => ctx.drawImage(srcCanvas, 0, 0, tw, th),
              { maxDim: maxImageDim, quality, grayscale }
            );
          }
          srcCanvas.width = 0;
          srcCanvas.height = 0;
        }
      }
    }

    // Replace only when we achieved meaningful savings (at least 5% smaller)
    if (encoded && encoded.bytes.length < rawBytes.length * 0.95) {
      const saved = rawBytes.length - encoded.bytes.length;
      dict.set(PDFName.of('Filter'), PDFName.of('DCTDecode'));
      dict.set(PDFName.of('Width'), PDFNumber.of(encoded.width));
      dict.set(PDFName.of('Height'), PDFNumber.of(encoded.height));
      dict.set(PDFName.of('BitsPerComponent'), PDFNumber.of(8));
      dict.set(PDFName.of('ColorSpace'), PDFName.of('DeviceRGB'));
      dict.set(PDFName.of('Length'), PDFNumber.of(encoded.bytes.length));
      dict.delete(PDFName.of('DecodeParms'));

      const replacementStream = PDFRawStream.of(dict, encoded.bytes);
      pdfDoc.context.assign(ref, replacementStream);
      imagesCompressed++;
      bytesSavedInImages += saved;
    }
  }

  return { imagesProcessed, imagesCompressed, bytesSavedInImages };
}

/**
 * Strip document metadata & XMP streams for privacy and size savings.
 */
function stripPdfMetadata(pdfDoc, PDFName) {
  pdfDoc.setTitle('');
  pdfDoc.setAuthor('');
  pdfDoc.setSubject('');
  pdfDoc.setKeywords([]);
  pdfDoc.setProducer('');
  pdfDoc.setCreator('');
  try {
    pdfDoc.catalog.delete(PDFName.of('Metadata'));
  } catch {
    // Ignore if catalog has no XMP metadata entry
  }
}

/**
 * Safely release PDF.js document & loadingTask resources across pdfjs-dist v4/v5/v6.
 */
export async function disposePdfDocument(pdf, loadingTask) {
  try {
    if (typeof pdf?.cleanup === 'function') {
      await pdf.cleanup();
    }
  } catch {
    // Ignore cleanup errors
  }
  try {
    if (typeof loadingTask?.destroy === 'function') {
      await loadingTask.destroy();
    } else if (typeof pdf?.destroy === 'function') {
      await pdf.destroy();
    } else if (typeof pdf?.loadingTask?.destroy === 'function') {
      await pdf.loadingTask.destroy();
    }
  } catch {
    // Ignore destroy errors
  }
}

/**
 * Full-page rebuild (rasterization) mode using pdfjs-dist + pdf-lib.
 * Ideal for heavy scanned PDFs, complex vector illustrations, or font-bloated exports.
 */
async function compressByPageRebuild(arrayBuffer, options, onProgress) {
  const [{ PDFDocument, PDFName }, pdfjs] = await Promise.all([getPdfLib(), getPdfJs()]);
  const { dpi = 110, quality = 0.58, grayscale = false, stripMetadata = true } = options;

  const loadingTask = pdfjs.getDocument({ data: arrayBuffer.slice(0) });
  let srcPdf = null;
  let totalPages;
  const outDoc = await PDFDocument.create();

  try {
    srcPdf = await loadingTask.promise;
    totalPages = srcPdf.numPages;

    const baseScale = Math.max(0.5, Math.min(4, dpi / 72));

    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
      onProgress?.({
        stage: 'pages',
        current: pageNum,
        total: totalPages,
        label: `Rebuilding page ${pageNum} / ${totalPages} at ${dpi} DPI...`
      });

      const page = await srcPdf.getPage(pageNum);
      const nativeViewport = page.getViewport({ scale: 1 });

      // Cap render dimension to prevent browser canvas memory limits on giant posters
      const maxCanvasSide = 3200;
      const desiredLongest = Math.max(nativeViewport.width, nativeViewport.height) * baseScale;
      const safeScale = desiredLongest > maxCanvasSide
        ? (maxCanvasSide / Math.max(nativeViewport.width, nativeViewport.height))
        : baseScale;

      const renderViewport = page.getViewport({ scale: safeScale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(renderViewport.width));
      canvas.height = Math.max(1, Math.round(renderViewport.height));

      const ctx = canvas.getContext('2d', { willReadFrequently: grayscale });
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvasContext: ctx, viewport: renderViewport }).promise;

      if (grayscale) {
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imgData.data;
        for (let i = 0; i < data.length; i += 4) {
          const lum = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
          data[i] = lum;
          data[i + 1] = lum;
          data[i + 2] = lum;
        }
        ctx.putImageData(imgData, 0, 0);
      }

      const jpegBytes = await canvasToJpegBytes(canvas, quality);
      canvas.width = 0;
      canvas.height = 0;
      page.cleanup?.();

      if (jpegBytes) {
        const embeddedImg = await outDoc.embedJpg(jpegBytes);
        const outPage = outDoc.addPage([nativeViewport.width, nativeViewport.height]);
        outPage.drawImage(embeddedImg, {
          x: 0,
          y: 0,
          width: nativeViewport.width,
          height: nativeViewport.height
        });
      }
    }
  } finally {
    await disposePdfDocument(srcPdf, loadingTask);
  }

  if (stripMetadata) {
    stripPdfMetadata(outDoc, PDFName);
  }

  const outBytes = await outDoc.save({ useObjectStreams: true, addDefaultPage: false });
  return {
    bytes: outBytes,
    pageCount: totalPages,
    imagesProcessed: totalPages,
    imagesCompressed: totalPages,
    modeUsed: 'page-rebuild'
  };
}

/**
 * Main PDF Compression Entry Point.
 * @param {File|Blob} file
 * @param {Object} options
 * @param {Function} onProgress
 */
export async function compressPdfFile(file, options = {}, onProgress = null) {
  const startedAt = performance.now();
  const originalBuffer = await file.arrayBuffer();
  const originalBytes = new Uint8Array(originalBuffer);
  const originalSize = originalBytes.length;

  const {
    quality = 74,
    dpi = 150,
    maxImageDim = 1600,
    stripMetadata = true,
    grayscale = false,
    rasterizePages = false,
    losslessOnly = false
  } = options;

  const normalizedQuality = quality > 1 ? quality / 100 : quality;

  onProgress?.({ stage: 'load', current: 0, total: 1, label: 'Parsing PDF structure...' });

  let resultBytes;
  let pageCount;
  let imagesProcessed = 0;
  let imagesCompressed = 0;
  let modeUsed;

  if (rasterizePages) {
    const rebuilt = await compressByPageRebuild(
      originalBuffer,
      { dpi, quality: normalizedQuality, grayscale, stripMetadata },
      onProgress
    );
    resultBytes = rebuilt.bytes;
    pageCount = rebuilt.pageCount;
    imagesProcessed = rebuilt.imagesProcessed;
    imagesCompressed = rebuilt.imagesCompressed;
    modeUsed = rebuilt.modeUsed;
  } else {
    const pdfLib = await getPdfLib();
    const { PDFDocument, PDFName } = pdfLib;

    const pdfDoc = await PDFDocument.load(originalBuffer, {
      ignoreEncryption: true,
      updateMetadata: false
    });
    pageCount = pdfDoc.getPageCount();

    if (!losslessOnly) {
      const imgReport = await recompressEmbeddedImages(
        pdfDoc,
        pdfLib,
        { quality: normalizedQuality, maxImageDim, grayscale },
        onProgress
      );
      imagesProcessed = imgReport.imagesProcessed;
      imagesCompressed = imgReport.imagesCompressed;
      modeUsed = imagesCompressed > 0 ? 'smart-hybrid' : 'structural';
    } else {
      modeUsed = 'lossless-structural';
    }

    if (stripMetadata) {
      stripPdfMetadata(pdfDoc, PDFName);
    }

    onProgress?.({ stage: 'save', current: 1, total: 1, label: 'Packing PDF object streams...' });
    resultBytes = await pdfDoc.save({
      useObjectStreams: true,
      addDefaultPage: false,
      objectsPerTick: 100
    });
  }

  // Never hand back a larger file than the input
  const alreadyOptimal = resultBytes.length >= originalSize;
  const finalBytes = alreadyOptimal ? originalBytes : resultBytes;
  const compressedSize = finalBytes.length;
  const savedBytes = Math.max(0, originalSize - compressedSize);
  const savingsPercent = originalSize > 0 ? (savedBytes / originalSize) * 100 : 0;

  const blob = new Blob([finalBytes], { type: 'application/pdf' });
  const durationMs = Math.round(performance.now() - startedAt);

  return {
    blob,
    bytes: finalBytes,
    originalSize,
    compressedSize,
    savedBytes,
    savingsPercent,
    alreadyOptimal,
    pageCount,
    imagesProcessed,
    imagesCompressed,
    modeUsed,
    durationMs,
    textPreserved: !rasterizePages
  };
}

/**
 * Render a single page of a PDF (ArrayBuffer / Uint8Array / Blob) to a PNG Data URL for live visual diffing.
 */
export async function renderPdfPagePreview(source, pageNumber = 1, maxWidth = 760) {
  const pdfjs = await getPdfJs();
  const buffer = source instanceof Blob
    ? await source.arrayBuffer()
    : source instanceof Uint8Array
      ? source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength)
      : source.slice(0);

  const loadingTask = pdfjs.getDocument({ data: buffer });
  let pdf = null;
  try {
    pdf = await loadingTask.promise;
    const safePage = Math.max(1, Math.min(pdf.numPages, pageNumber));
    const page = await pdf.getPage(safePage);

    const baseViewport = page.getViewport({ scale: 1 });
    const scale = Math.min(2.2, maxWidth / Math.max(1, baseViewport.width));
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport }).promise;
    const dataUrl = canvas.toDataURL('image/png');

    canvas.width = 0;
    canvas.height = 0;
    page.cleanup?.();

    return {
      dataUrl,
      width: Math.round(baseViewport.width),
      height: Math.round(baseViewport.height),
      pageCount: pdf.numPages,
      pageNumber: safePage
    };
  } finally {
    await disposePdfDocument(pdf, loadingTask);
  }
}

/**
 * Generate a realistic, image-rich 3-page Rynell Studio sample PDF locally so users
 * can test-drive PDF compression with one click (typically ~1.8 MB -> ~300 KB).
 */
export async function generateSampleStudioPdf() {
  const { PDFDocument, StandardFonts, rgb } = await getPdfLib();
  const pdfDoc = await PDFDocument.create();
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await pdfDoc.embedFont(StandardFonts.Helvetica);

  // Add bloated metadata to demonstrate metadata scrubbing
  pdfDoc.setTitle('RYNELL STUDIO // CAMPAIGN LOOKBOOK 2026 (UNCOMPRESSED MASTER)');
  pdfDoc.setAuthor('Rynell Studio Creative Direction — Stockholm');
  pdfDoc.setSubject('Brutalist Visual Systems, AI Campaigns & Print Archive');
  pdfDoc.setKeywords(['rynell', 'studio', 'brutalist', 'design', 'uncompressed', 'sample', 'lookbook']);
  pdfDoc.setProducer('Rynell Studio Uncompressed Master Export v4.2');
  pdfDoc.setCreator('Studio Print Prepress Pipeline');

  const pagesConfig = [
    {
      kicker: '01 // VISUAL IDENTITY SYSTEM',
      title: 'DESIGN THAT HITS HARD',
      accent: [255, 106, 0],
      bg: '#081226',
      note: 'High-resolution raster artboard embedded as lossless PNG inside PDF (classic print-export bloat).'
    },
    {
      kicker: '02 // CAMPAIGN DIRECTION',
      title: 'BRUTALIST MOTION & MERCH',
      accent: [0, 123, 255],
      bg: '#050810',
      note: 'Rich photography & halftone textures are the #1 driver of oversized email and web PDFs.'
    },
    {
      kicker: '03 // PRODUCTION SPEC',
      title: 'ZERO-SERVER PRIVACY',
      accent: [255, 180, 0],
      bg: '#111111',
      note: 'All text on this page remains 100% selectable in Smart Balanced, Web, and Lossless modes.'
    }
  ];

  for (let i = 0; i < pagesConfig.length; i++) {
    const cfg = pagesConfig[i];
    const page = pdfDoc.addPage([595, 842]); // A4 portrait

    // Draw high-res 1600x1000 procedural artwork canvas & embed as uncompressed PNG
    const artCanvas = document.createElement('canvas');
    artCanvas.width = 1600;
    artCanvas.height = 1000;
    const ctx = artCanvas.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, 1600, 1000);
    grad.addColorStop(0, cfg.bg);
    grad.addColorStop(0.55, `rgb(${cfg.accent[0]}, ${cfg.accent[1]}, ${cfg.accent[2]})`);
    grad.addColorStop(1, '#000000');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1600, 1000);

    // Add fine procedural grain + halftone dots so PNG stream is realistically heavy (~500-700KB per page)
    for (let y = 20; y < 1000; y += 22) {
      for (let x = 20; x < 1600; x += 22) {
        const r = 2 + ((x * 13 + y * 7 + i * 31) % 7);
        ctx.fillStyle = `rgba(255,255,255,${0.06 + ((x + y) % 5) * 0.03})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Bold brutalist shapes
    ctx.fillStyle = '#000000';
    ctx.fillRect(90, 120, 1420, 220);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 10;
    ctx.strokeRect(90, 120, 1420, 220);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 92px sans-serif';
    ctx.fillText(`RYNELL STUDIO // 0${i + 1}`, 140, 260);

    // Subtle pixel noise band to mimic photographic entropy
    const imgData = ctx.getImageData(0, 420, 1600, 500);
    const px = imgData.data;
    let seed = (i + 1) * 1337;
    for (let p = 0; p < px.length; p += 4) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const noise = ((seed >>> 24) & 31) - 16;
      px[p] = Math.max(0, Math.min(255, px[p] + noise));
      px[p + 1] = Math.max(0, Math.min(255, px[p + 1] + noise));
      px[p + 2] = Math.max(0, Math.min(255, px[p + 2] + noise));
    }
    ctx.putImageData(imgData, 0, 420);

    const pngBlob = await new Promise((resolve) => artCanvas.toBlob(resolve, 'image/png'));
    const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
    artCanvas.width = 0;
    artCanvas.height = 0;

    const embeddedPng = await pdfDoc.embedPng(pngBytes);

    // Page header
    page.drawRectangle({ x: 0, y: 742, width: 595, height: 100, color: rgb(0.03, 0.05, 0.09) });
    page.drawText(cfg.kicker, { x: 42, y: 804, size: 11, font: fontBold, color: rgb(1, 0.42, 0) });
    page.drawText(cfg.title, { x: 42, y: 768, size: 24, font: fontBold, color: rgb(1, 1, 1) });

    // Embedded heavy artwork
    page.drawImage(embeddedPng, { x: 42, y: 380, width: 511, height: 320 });

    // Crisp vector text below
    page.drawText('SELECTABLE VECTOR COPY TEST', { x: 42, y: 332, size: 13, font: fontBold, color: rgb(0.05, 0.05, 0.05) });
    page.drawText(cfg.note, { x: 42, y: 306, size: 11, font: fontReg, color: rgb(0.2, 0.2, 0.2), maxWidth: 511 });
    page.drawText(
      `Page ${i + 1} of ${pagesConfig.length}  •  Generated locally in browser  •  RYNELL STUDIO PDF PRESS`,
      { x: 42, y: 42, size: 9, font: fontReg, color: rgb(0.45, 0.45, 0.45) }
    );
  }

  // Save without object streams so even Lossless Clean gets a visible win
  const rawBytes = await pdfDoc.save({ useObjectStreams: false });
  return new File([rawBytes], 'rynell-studio-lookbook-sample.pdf', { type: 'application/pdf' });
}
