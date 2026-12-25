import { useState, useRef, useMemo, useCallback, useEffect } from 'react';
import BeforeAfterSlider from './BeforeAfterSlider';
import { executeConversion } from '../utils/converterEngine';
import {
  COMPRESSION_PRESETS,
  optimizeImageFile,
  createZipArchive
} from '../utils/imageCompressor';
import {
  PDF_COMPRESSION_PRESETS,
  MAX_PDF_FILE_SIZE,
  compressPdfFile,
  renderPdfPagePreview,
  generateSampleStudioPdf,
  formatBytes
} from '../utils/pdfCompressor';
import { triggerBlobDownload, stripFileExtension } from '../utils/downloadHelper';
import { trackExport, trackToolStart } from '../utils/analytics';
import PostExportLine from './PostExportLine';
import { usePro } from '../pro/ProContext';
import ProBadge from '../pro/ProBadge';
import ProHint, { useProHint } from '../pro/ProHint';
import {
  RESIZE_MODES,
  RESIZE_LIMIT,
  RESIZABLE_FORMATS,
  TARGET_SIZE_FORMATS,
  PDF_PAGE_SIZES,
  PDF_MARGINS,
  PAGE_IMAGE_DPI,
  resizeImageFile,
  encodeUnderSize,
  imagesToPdf,
  pdfToImages
} from '../pro/convertExtras';

import sampleSvgUrl from '../assets/lightning_bolt_sticker_vector.svg';
import sampleJpgUrl from '../assets/studio_portrait.jpg';
import { clearPendingConvertMode, peekPendingConvertMode } from '../utils/convertModeBus';

// Primary image outputs (shown as main buttons)
const PRIMARY_IMAGE_FORMATS = [
  { id: 'png', label: 'PNG', toolId: 'svg-to-png', ext: 'png', mime: 'image/png', desc: 'Crisp lossless with alpha' },
  { id: 'jpg', label: 'JPG', toolId: 'svg-to-jpg', ext: 'jpg', mime: 'image/jpeg', desc: 'Compact photo format' },
  { id: 'webp', label: 'WebP', toolId: 'svg-to-webp', ext: 'webp', mime: 'image/webp', desc: 'Modern web standard' },
  { id: 'svg', label: 'SVG (trace)', toolId: 'png-to-svg', ext: 'svg', mime: 'image/svg+xml', desc: 'Scalable vector paths' },
  { id: 'ico', label: 'ICO (favicon)', toolId: 'image-to-favicon', ext: 'ico', mime: 'image/x-icon', desc: 'Multi-size browser icon' }
];

// Secondary image outputs (inside "More formats" disclosure, closed by default)
const MORE_IMAGE_FORMATS = [
  { id: 'avif', label: 'AVIF', toolId: 'svg-to-avif', ext: 'avif', mime: 'image/avif', desc: 'Next-gen compression' },
  { id: 'gif', label: 'GIF', toolId: 'svg-to-gif', ext: 'gif', mime: 'image/gif', desc: '256-color indexed' },
  { id: 'apng', label: 'APNG', toolId: 'svg-to-apng', ext: 'png', mime: 'image/png', desc: 'Animated PNG container' },
  { id: 'jxl', label: 'JXL', toolId: 'svg-to-jxl', ext: 'jxl', mime: 'image/jxl', desc: 'High-efficiency JPEG XL' },
  { id: 'svgz', label: 'SVGZ', toolId: 'svg-to-svgz', ext: 'svgz', mime: 'image/svg+xml', desc: 'Gzip-compressed SVG' }
];

const ALL_IMAGE_FORMATS = [...PRIMARY_IMAGE_FORMATS, ...MORE_IMAGE_FORMATS];

// Plain-language compression presets (no vendor/encoder jargon in visible copy)
const CLEAN_IMAGE_PRESETS = COMPRESSION_PRESETS.map((p) => {
  const friendlyMap = {
    lossless: { name: 'Lossless', desc: 'Strip metadata & tighten file structure with zero pixel change.' },
    'visually-lossless': { name: 'Visually lossless', desc: 'Noticeably smaller files while keeping sharp detail.' },
    balanced: { name: 'Balanced', desc: 'Best trade-off between file size and clarity for the web.' },
    maximum: { name: 'Maximum squeeze', desc: 'Smallest possible file size for fast loading.' }
  };
  return {
    ...p,
    friendlyName: friendlyMap[p.id]?.name || p.name,
    friendlyDesc: friendlyMap[p.id]?.desc || p.description
  };
});

const DPI_OPTIONS = [
  { value: 72, label: '72 DPI' },
  { value: 110, label: '110 DPI' },
  { value: 150, label: '150 DPI' },
  { value: 200, label: '200 DPI' },
  { value: 300, label: '300 DPI' }
];

const DPI_TO_MAX_DIM = { 72: 800, 110: 1100, 150: 1600, 200: 2000, 300: 2800 };

const SAMPLE_JSON = JSON.stringify([
  {
    name: 'Mara Voss',
    role: 'Creative Director',
    active: true,
    location: { city: 'Stockholm', studio: 'North Pier' }
  },
  {
    name: 'Noah Vale',
    role: 'Motion Designer',
    active: false,
    location: { city: 'Gdansk', studio: 'Signal House' }
  }
], null, 2);

const flattenObject = (value, prefix = '', result = {}) => {
  Object.entries(value).forEach(([key, nestedValue]) => {
    const nextKey = prefix ? `${prefix}.${key}` : key;
    if (nestedValue && typeof nestedValue === 'object' && !Array.isArray(nestedValue)) {
      flattenObject(nestedValue, nextKey, result);
    } else {
      result[nextKey] = Array.isArray(nestedValue) ? JSON.stringify(nestedValue) : nestedValue;
    }
  });
  return result;
};

const escapeCsvValue = (value, separator) => {
  const stringValue = value === null || value === undefined ? '' : String(value);
  if (stringValue.includes('"') || stringValue.includes('\n') || stringValue.includes(separator)) {
    return `"${stringValue.replaceAll('"', '""')}"`;
  }
  return stringValue;
};


const HEIC_UNSUPPORTED = 'This browser can’t open HEIC (iPhone) photos. Open this page in Safari, which can, or save the photo as JPG from Photos first.';
const isHeicFile = (file) => /image\/hei[cf]/i.test(file.type || '') || /\.(heic|heif)$/i.test(file.name || '');
const browserCanDecode = (file) => new Promise((resolve) => {
  const url = URL.createObjectURL(file);
  const img = new Image();
  const done = (ok) => { URL.revokeObjectURL(url); resolve(ok); };
  img.onload = () => done(img.naturalWidth > 0);
  img.onerror = () => done(false);
  img.src = url;
});

/** Converts (and optionally compresses) one image. Pure: no React state, so a batch can reuse it. */
const convertImage = async ({ file, sourceUrl, meta, formatId, useCompress, presetId, qualityVal, bg, vecPreset }) => {
  const format = ALL_IMAGE_FORMATS.find((f) => f.id === formatId) || PRIMARY_IMAGE_FORMATS[0];
  const lowerName = (meta?.name || '').toLowerCase();
  const sourceIsSvgz = lowerName.endsWith('.svgz');
  const sourceIsSvg = lowerName.endsWith('.svg') || meta?.type === 'image/svg+xml';

  let outBlob;
  let outSvgText = null;
  let outExt = format.ext;
  const originalBytes = file?.size || meta?.size || 0;

  // Determine the exact conversion path using existing utilities
  if (format.id === 'svg' && sourceIsSvgz) {
    const res = await executeConversion({ toolId: 'svgz-to-svg', file, sourceUrl });
    outBlob = res.blob;
    outSvgText = res.svgText;
  } else if (format.id === 'svg' && sourceIsSvg && file) {
    const opt = await optimizeImageFile(file, { presetId, svgPrecision: 2 });
    outBlob = opt.blob;
    outSvgText = await opt.blob.text();
  } else if (format.id === 'svgz' && !sourceIsSvg && !sourceIsSvgz) {
    // Raster -> SVG trace -> SVGZ
    const traced = await executeConversion({
      toolId: 'png-to-svg',
      file,
      sourceUrl,
      options: { vectorPreset: vecPreset }
    });
    const svgFile = new File([traced.blob], `${stripFileExtension(meta?.name || 'image')}.svg`, { type: 'image/svg+xml' });
    const packed = await executeConversion({ toolId: 'svg-to-svgz', file: svgFile, sourceUrl: traced.url });
    outBlob = packed.blob;
  } else if (useCompress && ['png', 'jpg', 'webp', 'avif'].includes(format.id) && file && !sourceIsSvgz) {
    // Use the existing Image Compressor engine directly for format + compression.
    // It hands SVG input back as SVG, so an SVG is drawn to pixels first (JPG gets its background here).
    let input = file;
    if (sourceIsSvg) {
      const raster = await executeConversion({
        toolId: format.id === 'jpg' ? 'svg-to-jpg' : 'svg-to-png',
        file,
        sourceUrl,
        options: { quality: 0.98, bgColor: format.id === 'jpg' && bg === 'transparent' ? '#FFFFFF' : bg }
      });
      if (raster.url) URL.revokeObjectURL(raster.url);
      input = new File([raster.blob], `${stripFileExtension(meta?.name || 'image')}.${format.id === 'jpg' ? 'jpg' : 'png'}`, {
        type: format.id === 'jpg' ? 'image/jpeg' : 'image/png'
      });
    }
    const opt = await optimizeImageFile(input, {
      presetId,
      targetFormat: format.mime,
      enableLossy: presetId !== 'lossless',
      jpegQuality: qualityVal,
      pngQuality: qualityVal,
      pngQuantize: presetId !== 'lossless'
    });
    outBlob = opt.blob;
    outExt = opt.formatExt || format.ext;
  } else {
    const res = await executeConversion({
      toolId: format.toolId,
      file,
      sourceUrl,
      options: {
        quality: Math.max(0.2, Math.min(0.98, qualityVal / 100)),
        bgColor: format.id === 'jpg' && bg === 'transparent' ? '#FFFFFF' : bg,
        vectorPreset: vecPreset
      }
    });
    outBlob = res.blob;
    outSvgText = res.svgText || null;

    // If Compress toggle is ON and we traced an SVG, run SVGO optimization on it
    if (useCompress && format.id === 'svg' && outBlob) {
      const tempSvgFile = new File([outBlob], 'traced.svg', { type: 'image/svg+xml' });
      const opt = await optimizeImageFile(tempSvgFile, { presetId, svgPrecision: 2 });
      if (opt.blob.size < outBlob.size) {
        outBlob = opt.blob;
        outSvgText = await opt.blob.text();
      }
    }
  }

  return { blob: outBlob, svgText: outSvgText, ext: outExt, format, originalBytes };
};

/**
 * convertImage plus the Pro extras: a resize first, then either a search for the best quality under a
 * size limit (JPG, WebP) or the normal conversion. The original's size stays the "before" figure.
 */
const convertImageWithExtras = async (params, { resize = null, targetBytes = 0 } = {}) => {
  const originalBytes = params.file?.size || params.meta?.size || 0;
  let { file, sourceUrl, meta } = params;
  let tempUrl = null;
  let dims = null;
  try {
    if (resize && RESIZABLE_FORMATS.has(params.formatId)) {
      const resized = await resizeImageFile(sourceUrl, meta?.name, resize);
      if (resized) {
        file = resized.file;
        tempUrl = URL.createObjectURL(resized.file);
        sourceUrl = tempUrl;
        meta = { name: resized.file.name, size: resized.file.size, type: 'image/png' };
        dims = { w: resized.width, h: resized.height };
      }
    }
    const targetMime = TARGET_SIZE_FORMATS[params.formatId];
    if (targetBytes > 0 && targetMime) {
      const fit = await encodeUnderSize(sourceUrl, { mime: targetMime, targetBytes, bg: params.bg });
      const format = ALL_IMAGE_FORMATS.find((f) => f.id === params.formatId);
      return {
        blob: fit.blob,
        svgText: null,
        ext: format.ext,
        format,
        originalBytes,
        dims: { w: fit.width, h: fit.height },
        target: { ...fit, targetBytes }
      };
    }
    const res = await convertImage({ ...params, file, sourceUrl, meta });
    return { ...res, originalBytes, dims, target: null };
  } finally {
    if (tempUrl) URL.revokeObjectURL(tempUrl);
  }
};

/** A number field that applies its value on Enter or when it loses focus, so typing doesn't re-convert per keystroke. */
const CommitNumber = ({ value, min, max, label, onCommit }) => (
  <input
    key={value}
    type="number"
    inputMode="numeric"
    className="convert-number"
    defaultValue={value}
    min={min}
    max={max}
    aria-label={label}
    onBlur={(e) => {
      const n = Math.round(Number(e.target.value));
      if (!Number.isFinite(n) || n < min) {
        e.target.value = String(value);
        return;
      }
      const next = Math.min(max, n);
      e.target.value = String(next);
      if (next !== value) onCommit(next);
    }}
    onKeyDown={(e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        e.currentTarget.blur();
      }
    }}
  />
);

const ConvertAnything = ({ preset = null }) => {
  // Start-up mode: a request made before this chunk loaded (old anchors), else the page's preset.
  const [startup] = useState(() => peekPendingConvertMode() || preset || {});
  const [activeMode, setActiveMode] = useState(['image', 'pdf', 'data'].includes(startup.mode) ? startup.mode : 'image'); // 'image' | 'pdf' | 'data'
  const [isDragging, setIsDragging] = useState(false);
  const [globalNotice, setGlobalNotice] = useState('Drop an image, SVG, PDF or JSON file to start.');
  const [errorNotice, setErrorNotice] = useState(null);

  // --- IMAGE MODE STATE ---
  const [imgFile, setImgFile] = useState(null);
  const [imgSourceUrl, setImgSourceUrl] = useState(null);
  const [imgMeta, setImgMeta] = useState(null);
  const [targetFormatId, setTargetFormatId] = useState(startup.format || 'webp');
  const [compressEnabled, setCompressEnabled] = useState(startup.compress ?? true);
  const [compressPresetId, setCompressPresetId] = useState('visually-lossless');
  const [imgQuality, setImgQuality] = useState(85);
  const [bgColor, setBgColor] = useState('transparent');
  const [vectorPreset, setVectorPreset] = useState('flat');
  const [imgProcessing, setImgProcessing] = useState(false);
  const [imgResult, setImgResult] = useState(null);
  const [copiedSvg, setCopiedSvg] = useState(false);
  // Batch (Pro): every usable image from the last multi-file drop; the preview shows the first.
  const [imgBatch, setImgBatch] = useState([]);
  const [batchProgress, setBatchProgress] = useState(null); // { done, total } while converting
  const [batchNotice, setBatchNotice] = useState(null);
  // Pro extras: resize on export, a size limit, and images to one PDF.
  const [resizeMode, setResizeMode] = useState('none');
  const [resizeLong, setResizeLong] = useState(1600);
  const [resizeW, setResizeW] = useState(1200);
  const [resizeH, setResizeH] = useState(630);
  const [resizePct, setResizePct] = useState(50);
  const [targetOn, setTargetOn] = useState(false);
  const [targetKb, setTargetKb] = useState(500);
  const [pdfPageSize, setPdfPageSize] = useState('a4');
  const [pdfMargin, setPdfMargin] = useState('small');
  const [pdfMakeProgress, setPdfMakeProgress] = useState(null);
  const [pdfMakeNotice, setPdfMakeNotice] = useState(null);

  // --- PDF MODE STATE ---
  const [pdfPresetId, setPdfPresetId] = useState('balanced');
  const [pdfQuality, setPdfQuality] = useState(74);
  const [pdfDpi, setPdfDpi] = useState(150);
  const [pdfStripMeta, setPdfStripMeta] = useState(true);
  const [pdfGrayscale, setPdfGrayscale] = useState(false);
  const [pdfRasterize, setPdfRasterize] = useState(false);
  const [pdfLossless, setPdfLossless] = useState(false);
  const [pdfQueue, setPdfQueue] = useState([]);
  const [activePdfId, setActivePdfId] = useState(null);
  const [pdfProcessing, setPdfProcessing] = useState(false);
  const [pdfSampleBusy, setPdfSampleBusy] = useState(false);
  const [pdfZipBusy, setPdfZipBusy] = useState(false);
  const [pdfPreviewPage, setPdfPreviewPage] = useState(1);
  const [pdfPreview, setPdfPreview] = useState({ loading: false, originalUrl: null, compressedUrl: null, pageCount: 0 });
  const [pageImgFormat, setPageImgFormat] = useState('png');
  const [pageImgDpi, setPageImgDpi] = useState(150);
  const [pageImgProgress, setPageImgProgress] = useState(null);
  const [pageImgNotice, setPageImgNotice] = useState(null);

  // --- DATA (JSON -> CSV) MODE STATE ---
  const [jsonInput, setJsonInput] = useState(SAMPLE_JSON);
  const [csvSeparator, setCsvSeparator] = useState(',');
  const [flattenNested, setFlattenNested] = useState(true);
  const [csvCopied, setCsvCopied] = useState(false);

  const { isPro } = usePro();
  const { hint, showHint, locked } = useProHint('convert');
  const fileInputRef = useRef(null);

  // The extras only apply while Pro is active, so a free download is never resized or size-capped.
  const imageExtras = useMemo(() => {
    if (!isPro) return { resize: null, targetBytes: 0 };
    const resize = resizeMode === 'none'
      ? null
      : { mode: resizeMode, long: resizeLong, width: resizeW, height: resizeH, percent: resizePct };
    return { resize, targetBytes: targetOn ? targetKb * 1024 : 0 };
  }, [isPro, resizeMode, resizeLong, resizeW, resizeH, resizePct, targetOn, targetKb]);
  const blobUrlsRef = useRef([]);

  const trackUrl = useCallback((url) => {
    if (url && url.startsWith('blob:')) blobUrlsRef.current.push(url);
    return url;
  }, []);

  useEffect(() => {
    return () => {
      blobUrlsRef.current.forEach((u) => {
        try {
          URL.revokeObjectURL(u);
        } catch {
          // Ignore cleanup errors
        }
      });
      blobUrlsRef.current = [];
    };
  }, []);

  const loadImageFile = useCallback(
    (file) => {
      trackToolStart('convert');
      const url = trackUrl(URL.createObjectURL(file));
      const meta = { name: file.name, size: file.size, type: file.type };
      setActiveMode('image');
      setImgBatch([]);
      setBatchNotice(null);
      setImgFile(file);
      setImgSourceUrl(url);
      setImgMeta(meta);
      // Pick sensible default output: SVG -> PNG, Raster -> WebP
      const isSvg = file.name.toLowerCase().endsWith('.svg') || file.name.toLowerCase().endsWith('.svgz');
      setTargetFormatId(isSvg ? 'png' : 'webp');
    },
    [trackUrl]
  );

  useEffect(() => clearPendingConvertMode(), []);

  // Listen for legacy anchor redirect events (#converter-tools, #image-compressor, #pdf-compressor, #json-lab)
  useEffect(() => {
    const onModeEvent = (e) => {
      const { mode, compress } = e.detail || {};
      if (mode === 'image' || mode === 'pdf' || mode === 'data') {
        setActiveMode(mode);
      }
      if (compress) {
        setCompressEnabled(true);
      }
    };
    const onCompressFileEvent = (e) => {
      const incoming = e.detail?.file;
      if (incoming) {
        setActiveMode('image');
        setCompressEnabled(true);
        loadImageFile(incoming);
      }
    };
    window.addEventListener('rynell:convert-mode', onModeEvent);
    window.addEventListener('rynell:compress-image', onCompressFileEvent);
    return () => {
      window.removeEventListener('rynell:convert-mode', onModeEvent);
      window.removeEventListener('rynell:compress-image', onCompressFileEvent);
    };
  }, [loadImageFile]);

  // --- IMAGE CONVERSION + OPTIONAL COMPRESSION ---
  const currentFormat = useMemo(
    () => ALL_IMAGE_FORMATS.find((f) => f.id === targetFormatId) || PRIMARY_IMAGE_FORMATS[0],
    [targetFormatId]
  );

  const isSourceSvg = useMemo(() => {
    if (!imgMeta?.name) return false;
    const lower = imgMeta.name.toLowerCase();
    return lower.endsWith('.svg') || lower.endsWith('.svgz') || imgMeta.type === 'image/svg+xml';
  }, [imgMeta]);

  // Each run gets a number; only the latest may show its result, so a slow earlier run can't overwrite a newer one.
  const imageRunRef = useRef(0);

  const runImagePipeline = useCallback(
    async ({ file, sourceUrl, meta, formatId, useCompress, presetId, qualityVal, bg, vecPreset, extras }) => {
      if (!sourceUrl) return;
      const runId = ++imageRunRef.current;
      setImgProcessing(true);
      setErrorNotice(null);

      try {
        const { blob: outBlob, svgText: outSvgText, ext: outExt, format, originalBytes, dims, target } = await convertImageWithExtras(
          { file, sourceUrl, meta, formatId, useCompress, presetId, qualityVal, bg, vecPreset },
          extras
        );
        if (runId !== imageRunRef.current) return;
        const outUrl = trackUrl(URL.createObjectURL(outBlob));
        const outBytes = outBlob.size;
        const savedBytes = Math.max(0, originalBytes - outBytes);
        const savedPct = originalBytes > 0 ? (savedBytes / originalBytes) * 100 : 0;

        setImgResult({
          blob: outBlob,
          url: outUrl,
          svgText: outSvgText,
          ext: outExt,
          originalBytes,
          outputBytes: outBytes,
          savedBytes,
          savedPct,
          canVisualDiff: ['png', 'jpg', 'webp', 'avif', 'gif', 'svg'].includes(format.id),
          dims,
          target
        });
        setGlobalNotice(`Converted to ${format.label} (${formatBytes(outBytes)})`);
      } catch (err) {
        if (runId === imageRunRef.current) setErrorNotice(err?.message || 'Conversion failed for this image.');
      } finally {
        if (runId === imageRunRef.current) setImgProcessing(false);
      }
    },
    [trackUrl]
  );

  // Auto re-run image conversion whenever format or compression controls change
  useEffect(() => {
    if (activeMode === 'image' && imgSourceUrl && imgMeta) {
      runImagePipeline({
        file: imgFile,
        sourceUrl: imgSourceUrl,
        meta: imgMeta,
        formatId: targetFormatId,
        useCompress: compressEnabled,
        presetId: compressPresetId,
        qualityVal: imgQuality,
        bg: bgColor,
        vecPreset: vectorPreset,
        extras: imageExtras
      });
    }
  }, [
    imageExtras,
    activeMode,
    imgFile,
    imgSourceUrl,
    imgMeta,
    targetFormatId,
    compressEnabled,
    compressPresetId,
    imgQuality,
    bgColor,
    vectorPreset,
    runImagePipeline
  ]);

  const loadSampleImage = async (kind) => {
    setErrorNotice(null);
    const url = kind === 'svg' ? sampleSvgUrl : sampleJpgUrl;
    const filename = kind === 'svg' ? 'rynell-bolt-sample.svg' : 'rynell-portrait-sample.jpg';
    const mime = kind === 'svg' ? 'image/svg+xml' : 'image/jpeg';
    try {
      const resp = await fetch(url);
      const blob = await resp.blob();
      const file = new File([blob], filename, { type: mime });
      loadImageFile(file);
    } catch {
      setErrorNotice('Could not load sample image.');
    }
  };

  // --- BATCH IMAGES (Pro): convert every dropped image with the current settings, one ZIP ---
  const handleBatchZip = async () => {
    if (!isPro) {
      showHint('convert-batch');
      return;
    }
    if (batchProgress || imgBatch.length < 2) return;
    setBatchNotice(null);
    const entries = [];
    const failed = [];
    const seen = new Map();
    const exts = new Set();
    for (let i = 0; i < imgBatch.length; i += 1) {
      const file = imgBatch[i];
      setBatchProgress({ done: i, total: imgBatch.length });
      const url = URL.createObjectURL(file);
      try {
        const res = await convertImageWithExtras({
          file,
          sourceUrl: url,
          meta: { name: file.name, size: file.size, type: file.type },
          formatId: targetFormatId,
          useCompress: compressEnabled,
          presetId: compressPresetId,
          qualityVal: imgQuality,
          bg: bgColor,
          vecPreset: vectorPreset
        }, imageExtras);
        exts.add(res.ext);
        const base = stripFileExtension(file.name) || 'image';
        const count = seen.get(`${base}.${res.ext}`) || 0;
        seen.set(`${base}.${res.ext}`, count + 1);
        entries.push({ name: count === 0 ? `${base}.${res.ext}` : `${base}-${count + 1}.${res.ext}`, blob: res.blob });
      } catch {
        failed.push(file.name);
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    try {
      if (!entries.length) {
        setBatchNotice({ tone: 'error', text: 'None of these images could be converted to this format.' });
        return;
      }
      const zipBlob = await createZipArchive(entries);
      const ext = exts.size === 1 ? [...exts][0] : currentFormat.ext;
      triggerBlobDownload(zipBlob, `rynell-converted-${entries.length}-${ext}.zip`);
      trackExport('convert', 'zip');
      const failedNote = failed.length ? ` · couldn’t convert ${failed.join(', ')}` : '';
      setBatchNotice({
        tone: failed.length ? 'warn' : 'ok',
        text: `ZIP downloaded · ${entries.length} ${exts.size === 1 ? `${ext.toUpperCase()} ` : ''}file${entries.length > 1 ? 's' : ''} · ${formatBytes(zipBlob.size)}${failedNote}`
      });
    } catch (err) {
      setBatchNotice({ tone: 'error', text: `ZIP export failed: ${err?.message || 'Unknown error'}` });
    } finally {
      setBatchProgress(null);
    }
  };

  // --- PRO EXTRAS: resize, size limit, images to one PDF ---
  const chooseResizeMode = (id) => {
    if (id !== 'none' && !isPro) {
      showHint('convert-resize');
      return;
    }
    setResizeMode(id);
  };

  const toggleTarget = (on) => {
    if (!isPro) {
      showHint('convert-target');
      return;
    }
    setTargetOn(on);
  };

  const pdfSourceImages = imgBatch.length > 1 ? imgBatch : imgFile ? [imgFile] : [];

  const handleMakePdf = async () => {
    if (!isPro) {
      showHint('convert-pdf-merge');
      return;
    }
    if (pdfMakeProgress || !pdfSourceImages.length) return;
    setPdfMakeNotice(null);
    try {
      const { blob, pages, failed } = await imagesToPdf(pdfSourceImages, {
        pageSize: pdfPageSize,
        margin: pdfMargin,
        onProgress: (done, total) => setPdfMakeProgress({ done, total })
      });
      const name = pages > 1
        ? `rynell-images-${pages}-pages.pdf`
        : `${stripFileExtension(pdfSourceImages[0].name) || 'image'}.pdf`;
      triggerBlobDownload(blob, name);
      trackExport('convert', 'pdf');
      const failedNote = failed.length ? ` · couldn’t add ${failed.join(', ')}` : '';
      setPdfMakeNotice({
        tone: failed.length ? 'warn' : 'ok',
        text: `PDF downloaded · ${pages} page${pages > 1 ? 's' : ''} · ${formatBytes(blob.size)}${failedNote}`
      });
    } catch (err) {
      setPdfMakeNotice({ tone: 'error', text: err?.message || 'The PDF could not be made.' });
    } finally {
      setPdfMakeProgress(null);
    }
  };

  // --- PDF MODE LOGIC (reusing pdfCompressor.js) ---
  const activePdf = useMemo(
    () => pdfQueue.find((f) => f.id === activePdfId) || pdfQueue[0] || null,
    [pdfQueue, activePdfId]
  );

  const pdfBatchStats = useMemo(() => {
    const done = pdfQueue.filter((f) => f.status === 'done' && f.result);
    const orig = done.reduce((s, f) => s + f.result.originalSize, 0);
    const comp = done.reduce((s, f) => s + f.result.compressedSize, 0);
    const saved = Math.max(0, orig - comp);
    return { count: done.length, orig, comp, saved, pct: orig > 0 ? (saved / orig) * 100 : 0 };
  }, [pdfQueue]);

  const applyPdfPreset = (preset) => {
    setPdfPresetId(preset.id);
    setPdfQuality(preset.quality);
    setPdfDpi(preset.dpi);
    setPdfStripMeta(preset.stripMetadata);
    setPdfGrayscale(preset.grayscale);
    setPdfRasterize(Boolean(preset.rasterizePages));
    setPdfLossless(Boolean(preset.losslessOnly));
  };

  const compressOnePdf = useCallback(
    async (item, override = null) => {
      const settings = override || {
        quality: pdfQuality,
        dpi: pdfDpi,
        maxImageDim: DPI_TO_MAX_DIM[pdfDpi] || 1600,
        stripMetadata: pdfStripMeta,
        grayscale: pdfGrayscale,
        rasterizePages: pdfRasterize,
        losslessOnly: pdfLossless
      };

      setPdfQueue((prev) =>
        prev.map((f) =>
          f.id === item.id
            ? { ...f, status: 'processing', progress: { label: 'Starting...', pct: 10 }, error: null }
            : f
        )
      );

      try {
        const result = await compressPdfFile(item.file, settings, (prog) => {
          const pct = prog.total > 0 ? Math.min(96, Math.round((prog.current / prog.total) * 90) + 6) : 30;
          setPdfQueue((prev) =>
            prev.map((f) => (f.id === item.id ? { ...f, progress: { label: prog.label, pct } } : f))
          );
        });

        setPdfQueue((prev) =>
          prev.map((f) =>
            f.id === item.id ? { ...f, status: 'done', progress: { label: 'Done', pct: 100 }, result } : f
          )
        );
      } catch (err) {
        setPdfQueue((prev) =>
          prev.map((f) =>
            f.id === item.id ? { ...f, status: 'error', error: err?.message || 'Could not compress PDF.', progress: null } : f
          )
        );
      }
    },
    [pdfQuality, pdfDpi, pdfStripMeta, pdfGrayscale, pdfRasterize, pdfLossless]
  );

  const enqueuePdfFiles = useCallback(
    async (files) => {
      const valid = files.filter((f) => f.size <= MAX_PDF_FILE_SIZE);
      if (!valid.length) {
        setErrorNotice('PDF exceeds the 100 MB limit.');
        return;
      }
      trackToolStart('compress-pdf');
      const items = valid.map((file) => ({
        id: `pdf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        file,
        name: file.name,
        status: 'queued',
        progress: null,
        result: null,
        error: null
      }));
      setActiveMode('pdf');
      setPdfQueue((prev) => [...prev, ...items]);
      setActivePdfId(items[0].id);
      setPdfPreviewPage(1);
      setPdfProcessing(true);
      for (const item of items) {
        await compressOnePdf(item);
      }
      setPdfProcessing(false);
      setGlobalNotice(`Compressed ${items.length} PDF${items.length > 1 ? 's' : ''} locally.`);
    },
    [compressOnePdf]
  );

  const handleRecompressPdfs = async (override = null) => {
    if (!pdfQueue.length || pdfProcessing) return;
    setPdfProcessing(true);
    for (const item of pdfQueue) {
      await compressOnePdf(item, override);
    }
    setPdfProcessing(false);
  };

  const handleLoadSamplePdf = async () => {
    if (pdfSampleBusy || pdfProcessing) return;
    setPdfSampleBusy(true);
    setErrorNotice(null);
    try {
      const sample = await generateSampleStudioPdf();
      await enqueuePdfFiles([sample]);
    } catch (err) {
      setErrorNotice(err?.message || 'Could not build sample PDF.');
    } finally {
      setPdfSampleBusy(false);
    }
  };

  // Live PDF page preview
  useEffect(() => {
    let cancelled = false;
    const renderPreview = async () => {
      if (activeMode !== 'pdf' || !activePdf || activePdf.status !== 'done' || !activePdf.result) {
        setPdfPreview({ loading: false, originalUrl: null, compressedUrl: null, pageCount: 0 });
        return;
      }
      setPdfPreview((prev) => ({ ...prev, loading: true }));
      try {
        const [orig, comp] = await Promise.all([
          renderPdfPagePreview(activePdf.file, pdfPreviewPage, 700),
          renderPdfPagePreview(activePdf.result.blob, pdfPreviewPage, 700)
        ]);
        if (!cancelled) {
          setPdfPreview({
            loading: false,
            originalUrl: orig.dataUrl,
            compressedUrl: comp.dataUrl,
            pageCount: orig.pageCount
          });
        }
      } catch {
        if (!cancelled) {
          setPdfPreview({ loading: false, originalUrl: null, compressedUrl: null, pageCount: activePdf.result.pageCount || 1 });
        }
      }
    };
    renderPreview();
    return () => {
      cancelled = true;
    };
  }, [activeMode, activePdf, pdfPreviewPage]);

  const handleDownloadAllPdfsZip = async () => {
    const ready = pdfQueue.filter((f) => f.status === 'done' && f.result?.blob);
    if (!ready.length || pdfZipBusy) return;
    if (ready.length === 1) {
      triggerBlobDownload(ready[0].result.blob, `${stripFileExtension(ready[0].name)}-compressed.pdf`);
      return;
    }
    setPdfZipBusy(true);
    try {
      const seen = new Map();
      const entries = ready.map((item) => {
        const base = stripFileExtension(item.name);
        const count = seen.get(base) || 0;
        seen.set(base, count + 1);
        return {
          name: count === 0 ? `${base}-compressed.pdf` : `${base}-compressed-${count + 1}.pdf`,
          blob: item.result.blob
        };
      });
      const zipBlob = await createZipArchive(entries);
      triggerBlobDownload(zipBlob, `rynell-compressed-pdfs-${ready.length}.zip`);
      trackExport('compress-pdf', 'zip');
    } catch (err) {
      setErrorNotice(`ZIP export failed: ${err?.message || 'Unknown error'}`);
    } finally {
      setPdfZipBusy(false);
    }
  };

  // Pro: every page of the selected PDF (the original, not the compressed copy) as an image.
  const handlePdfToImages = async () => {
    if (!isPro) {
      showHint('convert-pdf-images', { tool: 'compress-pdf' });
      return;
    }
    if (!activePdf || pageImgProgress) return;
    setPageImgNotice(null);
    try {
      const entries = await pdfToImages(activePdf.file, {
        format: pageImgFormat,
        dpi: pageImgDpi,
        onProgress: (done, total) => setPageImgProgress({ done, total })
      });
      const base = stripFileExtension(activePdf.name) || 'document';
      let size;
      if (entries.length === 1) {
        triggerBlobDownload(entries[0].blob, entries[0].name);
        size = entries[0].blob.size;
      } else {
        const zipBlob = await createZipArchive(entries);
        triggerBlobDownload(zipBlob, `${base}-pages-${pageImgFormat}.zip`);
        size = zipBlob.size;
      }
      trackExport('compress-pdf', entries.length === 1 ? pageImgFormat : 'zip');
      setPageImgNotice({
        tone: 'ok',
        text: `${entries.length} page${entries.length > 1 ? 's' : ''} saved as ${pageImgFormat.toUpperCase()} at ${pageImgDpi} DPI · ${formatBytes(size)}`
      });
    } catch (err) {
      setPageImgNotice({ tone: 'error', text: err?.message || 'The pages could not be saved as images.' });
    } finally {
      setPageImgProgress(null);
    }
  };

  // --- DATA (JSON -> CSV) LOGIC ---
  const csvResult = useMemo(() => {
    try {
      const parsed = JSON.parse(jsonInput);
      const rows = Array.isArray(parsed) ? parsed : [parsed];
      if (!rows.length || rows.some((row) => !row || typeof row !== 'object' || Array.isArray(row))) {
        return { error: 'Use a JSON object or an array of JSON objects.' };
      }
      const normalizedRows = rows.map((row) => (flattenNested ? flattenObject(row) : row));
      const headers = [...new Set(normalizedRows.flatMap((row) => Object.keys(row)))];
      const csv = [headers, ...normalizedRows.map((row) => headers.map((header) => row[header]))]
        .map((row) => row.map((value) => escapeCsvValue(value, csvSeparator)).join(csvSeparator))
        .join('\n');
      return { headers, rows: normalizedRows, csv };
    } catch (error) {
      return { error: `Invalid JSON: ${error.message.replace(/^JSON\.parse: /, '')}` };
    }
  }, [jsonInput, csvSeparator, flattenNested]);

  // --- UNIFIED FILE / PASTE ROUTER (auto-detects Image vs PDF vs JSON) ---
  const handleIncomingFiles = useCallback(
    async (fileList) => {
      setErrorNotice(null);
      const files = Array.from(fileList || []);
      if (!files.length) return;

      const pdfs = [];
      const jsons = [];
      const images = [];

      files.forEach((f) => {
        const lower = f.name.toLowerCase();
        if (f.type === 'application/pdf' || lower.endsWith('.pdf')) {
          pdfs.push(f);
        } else if (f.type === 'application/json' || lower.endsWith('.json')) {
          jsons.push(f);
        } else if (
          f.type.startsWith('image/') ||
          /\.(png|jpe?g|webp|avif|gif|svg|svgz|bmp|ico|jxl|heic|heif)$/i.test(lower)
        ) {
          images.push(f);
        }
      });

      if (pdfs.length) {
        await enqueuePdfFiles(pdfs);
      } else if (jsons.length) {
        const text = await jsons[0].text();
        trackToolStart('json-csv');
        setJsonInput(text);
        setActiveMode('data');
        setGlobalNotice(`Loaded ${jsons[0].name} into Data mode.`);
      } else if (images.length) {
        // HEIC (iPhone photos) works where the browser decodes it (Safari); elsewhere say so plainly.
        const usable = [];
        let skippedHeic = 0;
        for (const f of images) {
          if (isHeicFile(f) && !(await browserCanDecode(f))) skippedHeic += 1;
          else usable.push(f);
        }
        if (!usable.length) {
          setErrorNotice(HEIC_UNSUPPORTED);
          return;
        }
        if (skippedHeic) {
          setErrorNotice(`${skippedHeic} HEIC photo${skippedHeic > 1 ? 's were' : ' was'} skipped. ${HEIC_UNSUPPORTED}`);
        }
        loadImageFile(usable[0]);
        if (usable.length > 1) {
          setImgBatch(usable);
          setGlobalNotice(`${usable.length} images loaded. The preview shows ${usable[0].name}.`);
        }
      } else {
        setErrorNotice('Unsupported file type. Drop an image, SVG, PDF, or JSON file.');
      }
    },
    [enqueuePdfFiles, loadImageFile]
  );

  const handlePaste = useCallback(
    (e) => {
      // Don't hijack normal typing inside textarea
      if (e.target?.tagName === 'TEXTAREA' || e.target?.tagName === 'INPUT') return;
      const files = e.clipboardData?.files;
      if (files && files.length > 0) {
        e.preventDefault();
        handleIncomingFiles(files);
        return;
      }
      const text = e.clipboardData?.getData('text')?.trim();
      if (text && (text.startsWith('{') || text.startsWith('['))) {
        try {
          JSON.parse(text);
          e.preventDefault();
          trackToolStart('json-csv');
          setJsonInput(text);
          setActiveMode('data');
          setGlobalNotice('Detected pasted JSON — switched to Data mode.');
        } catch {
          // Not valid JSON; ignore
        }
      }
    },
    [handleIncomingFiles]
  );

  const hasLoadedInput =
    (activeMode === 'image' && Boolean(imgSourceUrl)) ||
    (activeMode === 'pdf' && pdfQueue.length > 0) ||
    activeMode === 'data';

  return (
    <section
      id="convert"
      className={`convert-anything-section bg-halftone ${isDragging ? 'drag-active' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDragging) setIsDragging(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        if (e.dataTransfer?.files?.length) handleIncomingFiles(e.dataTransfer.files);
      }}
      onPaste={handlePaste}
    >
      <div className="container convert-container">
        {/* Section Header (Phase 4 copy) */}
        <header className="convert-header">
          <div>
            <div className="section-label">CONVERT</div>
            <h2 className="convert-title comic-text">CONVERT ANYTHING.</h2>
            <p className="convert-intro">
              Drop in an image, a PDF or some JSON. Pick a format, shrink the file, done.
            </p>
          </div>
          <div className="convert-local-badge" aria-label="Runs in your browser">
            <i className="ph ph-shield-check" aria-hidden="true" />
            <span>Runs in your browser</span>
          </div>
        </header>

        {/* Unified Workbench */}
        <div className="convert-workbench">
          {/* Mode Tabs Bar + Status */}
          <div className="convert-topbar">
            <div className="convert-mode-tabs" role="tablist" aria-label="Conversion mode">
              <button
                type="button"
                role="tab"
                aria-selected={activeMode === 'image'}
                className={`convert-mode-tab ${activeMode === 'image' ? 'active' : ''}`}
                onClick={() => setActiveMode('image')}
              >
                <i className="ph ph-image" aria-hidden="true" /> Image
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeMode === 'pdf'}
                className={`convert-mode-tab ${activeMode === 'pdf' ? 'active' : ''}`}
                onClick={() => setActiveMode('pdf')}
              >
                <i className="ph ph-file-pdf" aria-hidden="true" /> PDF
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeMode === 'data'}
                className={`convert-mode-tab ${activeMode === 'data' ? 'active' : ''}`}
                onClick={() => setActiveMode('data')}
              >
                <i className="ph ph-table" aria-hidden="true" /> Data
              </button>
            </div>
            <div className="convert-topbar-status">
              <span className="convert-live-dot" />
              <span>{globalNotice}</span>
            </div>
          </div>

          {errorNotice && (
            <div className="convert-error-banner" role="alert">
              <span>{errorNotice}</span>
              <button type="button" onClick={() => setErrorNotice(null)} aria-label="Dismiss error">
                ×
              </button>
            </div>
          )}

          {/* Unified Smart Drop Zone (accepts Image, SVG, PDF, .json or pasted JSON) */}
          <div className="convert-drop-shell">
            <div
              className={`convert-dropzone ${!hasLoadedInput ? 'is-empty' : ''} ${isDragging ? 'active' : ''}`}
              role="button"
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*,.svg,.svgz,.ico,.jxl,.heic,.heif,application/pdf,.pdf,application/json,.json"
                style={{ display: 'none' }}
                onChange={(e) => {
                  handleIncomingFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <div className="convert-drop-icon">
                <i
                  className={
                    activeMode === 'pdf'
                      ? 'ph ph-file-pdf'
                      : activeMode === 'data'
                        ? 'ph ph-file-code'
                        : 'ph ph-upload-simple'
                  }
                  aria-hidden="true"
                />
              </div>
              <div className="convert-drop-copy">
                <strong>Drop an image, SVG, PDF or JSON file here</strong>
                <span>Auto-detects the file type and switches mode. You can also paste JSON anywhere in this section.</span>
              </div>
              <span className="convert-drop-cta">Choose file</span>
            </div>

            {/* Quick sample buttons */}
            <div className="convert-sample-bar">
              <span>Try a sample:</span>
              <button type="button" className="convert-sample-pill" onClick={() => loadSampleImage('jpg')}>
                Sample photo (JPG)
              </button>
              <button type="button" className="convert-sample-pill" onClick={() => loadSampleImage('svg')}>
                Sample bolt (SVG)
              </button>
              <button
                type="button"
                className="convert-sample-pill"
                onClick={handleLoadSamplePdf}
                disabled={pdfSampleBusy || pdfProcessing}
              >
                {pdfSampleBusy ? 'Building sample PDF...' : 'Sample 3-page PDF'}
              </button>
              <button
                type="button"
                className="convert-sample-pill"
                onClick={() => {
                  trackToolStart('json-csv');
                  setJsonInput(SAMPLE_JSON);
                  setActiveMode('data');
                  setGlobalNotice('Loaded sample JSON into Data mode.');
                }}
              >
                Sample JSON
              </button>
            </div>
          </div>

          {/* ========================================================= */}
          {/* MODE 1: IMAGE (Convert + Compress + Before/After)         */}
          {/* ========================================================= */}
          {activeMode === 'image' && (
            <div className="convert-panel-grid">
              <div className="convert-controls-col">
                <div className="convert-group">
                  <div className="convert-group-head">
                    <span>Output format</span>
                    {imgMeta && <small>{imgMeta.name} ({formatBytes(imgMeta.size)})</small>}
                  </div>

                  {/* Primary 5 output format buttons */}
                  <div className="convert-format-grid">
                    {PRIMARY_IMAGE_FORMATS.map((fmt) => (
                      <button
                        key={fmt.id}
                        type="button"
                        className={`convert-format-btn ${targetFormatId === fmt.id ? 'active' : ''}`}
                        onClick={() => setTargetFormatId(fmt.id)}
                      >
                        <strong>{fmt.label}</strong>
                        <small>{fmt.desc}</small>
                      </button>
                    ))}
                  </div>

                  {/* "More formats" disclosure, closed by default */}
                  <details className="convert-more-formats">
                    <summary>More formats (AVIF, GIF, APNG, JXL, SVGZ)</summary>
                    <div className="convert-format-grid compact">
                      {MORE_IMAGE_FORMATS.map((fmt) => (
                        <button
                          key={fmt.id}
                          type="button"
                          className={`convert-format-btn ${targetFormatId === fmt.id ? 'active' : ''}`}
                          onClick={() => setTargetFormatId(fmt.id)}
                        >
                          <strong>{fmt.label}</strong>
                          <small>{fmt.desc}</small>
                        </button>
                      ))}
                    </div>
                  </details>
                </div>

                {/* Compress Toggle & Presets */}
                <div className="convert-group">
                  <label className="convert-compress-toggle">
                    <input
                      type="checkbox"
                      checked={compressEnabled}
                      onChange={(e) => setCompressEnabled(e.target.checked)}
                    />
                    <div>
                      <strong>Compress output</strong>
                      <span>Shrink file size with quality presets and live before/after diff</span>
                    </div>
                  </label>

                  {compressEnabled && (
                    <div className="convert-compress-box">
                      <div className="convert-preset-pills">
                        {CLEAN_IMAGE_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            className={`convert-preset-pill ${compressPresetId === preset.id ? 'active' : ''}`}
                            onClick={() => {
                              setCompressPresetId(preset.id);
                              setImgQuality(Math.round((preset.quality || 0.85) * 100));
                            }}
                          >
                            <strong>{preset.friendlyName}</strong>
                            <small>{preset.friendlyDesc}</small>
                          </button>
                        ))}
                      </div>

                      {compressPresetId !== 'lossless' && targetFormatId !== 'ico' && (
                        <label className="convert-range">
                          <span>Quality: <b>{imgQuality}%</b></span>
                          <input
                            type="range"
                            min="35"
                            max="98"
                            value={imgQuality}
                            onChange={(e) => setImgQuality(Number(e.target.value))}
                          />
                        </label>
                      )}
                    </div>
                  )}
                </div>

                {/* Size (Pro): resize on export and a file-size limit */}
                <div className="convert-group">
                  <div className="convert-group-head">
                    <span className="convert-head-with-badge">Size {!isPro && <ProBadge className="tiny" />}</span>
                    {isPro && imgResult?.dims && <small>{imgResult.dims.w} × {imgResult.dims.h} px</small>}
                  </div>
                  <div className="convert-inline-pills" role="radiogroup" aria-label="Resize">
                    {RESIZE_MODES.map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        role="radio"
                        aria-checked={(isPro ? resizeMode : 'none') === mode.id}
                        className={`convert-chip ${(isPro ? resizeMode : 'none') === mode.id ? 'active' : ''} ${mode.id === 'none' ? '' : locked}`}
                        onClick={() => chooseResizeMode(mode.id)}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>
                  <ProHint feature="convert-resize" hint={hint} />
                  {isPro && resizeMode === 'long' && (
                    <div className="convert-size-fields">
                      <label>Longest side <CommitNumber value={resizeLong} min={16} max={RESIZE_LIMIT} label="Longest side in pixels" onCommit={setResizeLong} /> px</label>
                      <small>Shrinks bigger images to fit. Smaller ones keep their size.</small>
                    </div>
                  )}
                  {isPro && resizeMode === 'exact' && (
                    <div className="convert-size-fields">
                      <label>W <CommitNumber value={resizeW} min={16} max={RESIZE_LIMIT} label="Width in pixels" onCommit={setResizeW} /></label>
                      <span aria-hidden="true">×</span>
                      <label>H <CommitNumber value={resizeH} min={16} max={RESIZE_LIMIT} label="Height in pixels" onCommit={setResizeH} /> px</label>
                      <small>Fills the size and trims the edges evenly.</small>
                    </div>
                  )}
                  {isPro && resizeMode === 'percent' && (
                    <div className="convert-size-fields">
                      <label>Scale <CommitNumber value={resizePct} min={1} max={400} label="Scale in percent" onCommit={setResizePct} /> %</label>
                    </div>
                  )}
                  {isPro && resizeMode !== 'none' && !RESIZABLE_FORMATS.has(targetFormatId) && (
                    <p className="convert-muted-note">{currentFormat.label} keeps its own size. Resizing works for PNG, JPG, WebP, AVIF, GIF, APNG and JXL.</p>
                  )}

                  <label className={`convert-compress-toggle ${locked}`}>
                    <input
                      type="checkbox"
                      checked={isPro && targetOn}
                      onChange={(e) => toggleTarget(e.target.checked)}
                    />
                    <div>
                      <strong className="convert-head-with-badge">Keep under a file size {!isPro && <ProBadge className="tiny" />}</strong>
                      <span>Finds the best quality that fits, for upload forms with a size limit. JPG and WebP.</span>
                    </div>
                  </label>
                  <ProHint feature="convert-target" hint={hint} />
                  {isPro && targetOn && (
                    <div className="convert-size-fields">
                      <label>Max <CommitNumber value={targetKb} min={5} max={100000} label="Maximum file size in KB" onCommit={setTargetKb} /> KB</label>
                    </div>
                  )}
                  {isPro && targetOn && !TARGET_SIZE_FORMATS[targetFormatId] && (
                    <p className="convert-muted-note">Pick JPG or WebP to use a size limit.</p>
                  )}
                  {isPro && targetOn && TARGET_SIZE_FORMATS[targetFormatId] && compressEnabled && (
                    <p className="convert-muted-note">The size limit picks the quality, so the compression preset is skipped.</p>
                  )}
                  {isPro && imgResult?.target && (
                    <p className={`convert-batch-notice ${imgResult.target.met ? 'ok' : 'warn'}`} role="status">
                      {imgResult.target.met
                        ? `${formatBytes(imgResult.outputBytes)}, under ${formatBytes(imgResult.target.targetBytes)} at quality ${imgResult.target.quality}%${imgResult.target.scaled ? `, shrunk to ${imgResult.target.width} × ${imgResult.target.height} px` : ''}.`
                        : `Couldn’t get under ${formatBytes(imgResult.target.targetBytes)}. The smallest it got was ${formatBytes(imgResult.outputBytes)}.`}
                    </p>
                  )}
                </div>

                {/* Vector trace preset when SVG is selected on a raster image */}
                {targetFormatId === 'svg' && !isSourceSvg && (
                  <div className="convert-group">
                    <div className="convert-group-head">
                      <span>Vector trace style</span>
                    </div>
                    <div className="convert-inline-pills">
                      {['flat', 'detailed', 'poster', 'lineart', 'bw'].map((vp) => (
                        <button
                          key={vp}
                          type="button"
                          className={`convert-chip ${vectorPreset === vp ? 'active' : ''}`}
                          onClick={() => setVectorPreset(vp)}
                        >
                          {vp === 'bw' ? 'Black & white' : vp === 'lineart' ? 'Line art' : vp[0].toUpperCase() + vp.slice(1)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Background fill for JPG/ICO */}
                {(targetFormatId === 'jpg' || targetFormatId === 'ico') && (
                  <div className="convert-group">
                    <div className="convert-group-head">
                      <span>Background fill</span>
                    </div>
                    <div className="convert-inline-pills">
                      {[
                        { val: 'transparent', label: 'Transparent' },
                        { val: '#FFFFFF', label: 'White' },
                        { val: '#000000', label: 'Black' }
                      ].map((bg) => (
                        <button
                          key={bg.val}
                          type="button"
                          className={`convert-chip ${bgColor === bg.val ? 'active' : ''}`}
                          onClick={() => setBgColor(bg.val)}
                        >
                          {bg.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Image Before/After Inspector */}
              <div className="convert-preview-col">
                <div className="convert-stats-row">
                  <div className="convert-stat">
                    <span>Original</span>
                    <strong>{imgResult ? formatBytes(imgResult.originalBytes) : '—'}</strong>
                  </div>
                  <div className="convert-stat">
                    <span>Output ({currentFormat.label})</span>
                    <strong>{imgResult ? formatBytes(imgResult.outputBytes) : '—'}</strong>
                  </div>
                  <div className="convert-stat highlight">
                    <span>Savings</span>
                    <strong>
                      {imgResult
                        ? imgResult.savedBytes > 0
                          ? `-${imgResult.savedPct.toFixed(1)}% (${formatBytes(imgResult.savedBytes)})`
                          : 'Converted'
                        : '—'}
                    </strong>
                  </div>
                </div>

                <div className="convert-stage">
                  {!imgSourceUrl ? (
                    <div className="convert-placeholder">
                      <i className="ph ph-image" aria-hidden="true" />
                      <h3>Drop an image or try a sample</h3>
                      <p>Convert between PNG, JPG, WebP, SVG, ICO and more — with optional compression and live before/after diff.</p>
                    </div>
                  ) : imgProcessing ? (
                    <div className="convert-placeholder">
                      <div className="convert-spinner" />
                      <h3>Converting to {currentFormat.label}...</h3>
                    </div>
                  ) : imgResult && imgResult.canVisualDiff ? (
                    <div className="convert-slider-wrap">
                      <BeforeAfterSlider
                        beforeImage={imgSourceUrl}
                        afterImage={imgResult.url}
                        beforeLabel={`Original (${formatBytes(imgResult.originalBytes)})`}
                        afterLabel={`${currentFormat.label} (${formatBytes(imgResult.outputBytes)})`}
                        bgGrid="checker"
                      />
                    </div>
                  ) : imgResult ? (
                    <div className="convert-placeholder">
                      <i className="ph ph-check-circle" aria-hidden="true" />
                      <h3>{currentFormat.label} ready to download</h3>
                      <p>Output size: {formatBytes(imgResult.outputBytes)}</p>
                    </div>
                  ) : null}
                </div>

                <div className="convert-actions-bar">
                  {imgResult?.svgText && (
                    <button
                      type="button"
                      className="convert-btn secondary"
                      onClick={async () => {
                        await navigator.clipboard.writeText(imgResult.svgText);
                        setCopiedSvg(true);
                        setTimeout(() => setCopiedSvg(false), 1800);
                      }}
                    >
                      {copiedSvg ? 'Copied SVG' : 'Copy SVG code'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="convert-btn primary"
                    disabled={!imgResult || imgProcessing}
                    onClick={() => {
                      if (!imgResult) return;
                      const base = stripFileExtension(imgMeta?.name || 'rynell-image');
                      triggerBlobDownload(imgResult.blob, `${base}.${imgResult.ext}`);
                      trackExport('convert', imgResult.ext);
                    }}
                  >
                    {imgResult ? `Download .${imgResult.ext.toUpperCase()} (${formatBytes(imgResult.outputBytes)})` : 'Download file'}
                  </button>
                </div>
                {imgBatch.length > 1 && (
                  <div className="convert-batch" role="group" aria-label="All dropped images">
                    <div className="convert-batch-copy">
                      <strong>{imgBatch.length} images dropped</strong>
                      <span>
                        {isPro
                          ? `Convert all ${imgBatch.length} to ${currentFormat.label} with the current settings, in one ZIP.`
                          : `The preview shows the first one, and you can download it for free. Pro converts all ${imgBatch.length} at once, in one ZIP.`}
                      </span>
                    </div>
                    <button
                      type="button"
                      className={`convert-btn secondary convert-batch-btn ${locked}`}
                      onClick={handleBatchZip}
                      disabled={Boolean(batchProgress) || imgProcessing}
                    >
                      {batchProgress
                        ? `Converting ${batchProgress.done + 1} of ${batchProgress.total}…`
                        : <>Convert all {imgBatch.length} (ZIP) {!isPro && <ProBadge className="tiny" />}</>}
                    </button>
                    <ProHint feature="convert-batch" hint={hint} />
                    {batchNotice && <p className={`convert-batch-notice ${batchNotice.tone}`} role="status">{batchNotice.text}</p>}
                  </div>
                )}
                {imgSourceUrl && (
                  <div className="convert-batch convert-make-pdf" role="group" aria-label="Make a PDF">
                    <div className="convert-batch-copy">
                      <strong className="convert-head-with-badge">Make a PDF {!isPro && <ProBadge className="tiny" />}</strong>
                      <span>
                        {pdfSourceImages.length > 1
                          ? `Put all ${pdfSourceImages.length} images into one PDF, one per page, in the order you added them.`
                          : 'Put this image on a PDF page. Add several images to get one multi-page PDF.'}
                      </span>
                      <div className="convert-pdf-options">
                        <div className="convert-inline-pills" role="radiogroup" aria-label="PDF page size">
                          {PDF_PAGE_SIZES.map((size) => (
                            <button
                              key={size.id}
                              type="button"
                              role="radio"
                              aria-checked={pdfPageSize === size.id}
                              className={`convert-chip ${pdfPageSize === size.id ? 'active' : ''}`}
                              onClick={() => setPdfPageSize(size.id)}
                            >
                              {size.label}
                            </button>
                          ))}
                        </div>
                        <div className="convert-inline-pills" role="radiogroup" aria-label="PDF margins">
                          {PDF_MARGINS.map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              role="radio"
                              aria-checked={pdfMargin === m.id}
                              className={`convert-chip ${pdfMargin === m.id ? 'active' : ''}`}
                              onClick={() => setPdfMargin(m.id)}
                            >
                              {m.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className={`convert-btn secondary convert-batch-btn ${locked}`}
                      onClick={handleMakePdf}
                      disabled={Boolean(pdfMakeProgress) || !pdfSourceImages.length}
                    >
                      {pdfMakeProgress
                        ? `Adding page ${pdfMakeProgress.done + 1} of ${pdfMakeProgress.total}…`
                        : <>Make PDF ({pdfSourceImages.length} page{pdfSourceImages.length > 1 ? 's' : ''}) {!isPro && <ProBadge className="tiny" />}</>}
                    </button>
                    <ProHint feature="convert-pdf-merge" hint={hint} />
                    {pdfMakeNotice && <p className={`convert-batch-notice ${pdfMakeNotice.tone}`} role="status">{pdfMakeNotice.text}</p>}
                  </div>
                )}
                {imgResult && <PostExportLine tool="convert" className="convert-tip-line" />}
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* MODE 2: PDF (Compress, using existing PDF Press logic)    */}
          {/* ========================================================= */}
          {activeMode === 'pdf' && (
            <div className="convert-panel-grid">
              <div className="convert-controls-col">
                <div className="convert-group">
                  <div className="convert-group-head">
                    <span>Compression preset</span>
                    {pdfQueue.length > 0 && (
                      <button
                        type="button"
                        className="convert-inline-action"
                        onClick={() => handleRecompressPdfs()}
                        disabled={pdfProcessing}
                      >
                        {pdfProcessing ? 'Compressing...' : 'Re-compress queue'}
                      </button>
                    )}
                  </div>
                  <div className="convert-preset-pills">
                    {PDF_COMPRESSION_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        className={`convert-preset-pill ${pdfPresetId === preset.id ? 'active' : ''}`}
                        onClick={() => applyPdfPreset(preset)}
                      >
                        <strong>{preset.name.charAt(0) + preset.name.slice(1).toLowerCase()}</strong>
                        <small>{preset.description}</small>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="convert-group">
                  <label className={`convert-range ${pdfLossless ? 'disabled' : ''}`}>
                    <span>Image quality: <b>{pdfLossless ? 'Lossless' : `${pdfQuality}%`}</b></span>
                    <input
                      type="range"
                      min="30"
                      max="95"
                      disabled={pdfLossless}
                      value={pdfQuality}
                      onChange={(e) => setPdfQuality(Number(e.target.value))}
                    />
                  </label>

                  <div className={`convert-inline-pills ${pdfLossless ? 'disabled' : ''}`}>
                    {DPI_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={pdfLossless}
                        className={`convert-chip ${pdfDpi === opt.value ? 'active' : ''}`}
                        onClick={() => setPdfDpi(opt.value)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <div className="convert-checkbox-row">
                    <label>
                      <input type="checkbox" checked={pdfStripMeta} onChange={(e) => setPdfStripMeta(e.target.checked)} />
                      <span>Strip metadata</span>
                    </label>
                    <label>
                      <input type="checkbox" checked={pdfGrayscale} disabled={pdfLossless} onChange={(e) => setPdfGrayscale(e.target.checked)} />
                      <span>Grayscale</span>
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={pdfRasterize}
                        onChange={(e) => {
                          setPdfRasterize(e.target.checked);
                          if (e.target.checked) setPdfLossless(false);
                        }}
                      />
                      <span>Full page rebuild (scans)</span>
                    </label>
                  </div>
                </div>

                {/* PDF Queue */}
                <div className="convert-group">
                  <div className="convert-group-head">
                    <span>Queued PDFs ({pdfQueue.length})</span>
                    {pdfBatchStats.count > 0 && (
                      <small className="good">Saved {formatBytes(pdfBatchStats.saved)} ({pdfBatchStats.pct.toFixed(1)}%)</small>
                    )}
                  </div>
                  {pdfQueue.length === 0 ? (
                    <p className="convert-muted-note">No PDFs queued yet. Drop one or more PDF files above or click Sample 3-page PDF.</p>
                  ) : (
                    <ul className="convert-pdf-list">
                      {pdfQueue.map((item) => (
                        <li
                          key={item.id}
                          className={`convert-pdf-row ${activePdf?.id === item.id ? 'active' : ''}`}
                          onClick={() => {
                            setActivePdfId(item.id);
                            setPdfPreviewPage(1);
                          }}
                        >
                          <div className="convert-pdf-row-info">
                            <strong title={item.name}>{item.name}</strong>
                            {item.status === 'processing' && <small>{item.progress?.label || 'Compressing...'}</small>}
                            {item.status === 'error' && <small className="err">{item.error}</small>}
                            {item.status === 'done' && item.result && (
                              <small>
                                {formatBytes(item.result.originalSize)} → <b>{formatBytes(item.result.compressedSize)}</b>{' '}
                                ({item.result.alreadyOptimal ? 'optimal' : `-${item.result.savingsPercent.toFixed(1)}%`})
                              </small>
                            )}
                          </div>
                          <div className="convert-pdf-row-btns" onClick={(e) => e.stopPropagation()}>
                            {item.status === 'done' && item.result && (
                              <button
                                type="button"
                                onClick={() => triggerBlobDownload(item.result.blob, `${stripFileExtension(item.name)}-compressed.pdf`)}
                                aria-label={`Download ${item.name}`}
                              >
                                ↓
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setPdfQueue((prev) => prev.filter((f) => f.id !== item.id))}
                              aria-label={`Remove ${item.name}`}
                            >
                              ×
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Pages to images (Pro) */}
                <div className="convert-group">
                  <div className="convert-group-head">
                    <span className="convert-head-with-badge">Pages to images {!isPro && <ProBadge className="tiny" />}</span>
                  </div>
                  <p className="convert-muted-note">
                    {activePdf
                      ? `Save every page of ${activePdf.name} as an image, in one ZIP.`
                      : 'Save every page of a PDF as an image, in one ZIP.'}
                  </p>
                  <div className="convert-pill-row">
                  <div className="convert-inline-pills" role="radiogroup" aria-label="Page image format">
                    {['png', 'jpg'].map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        role="radio"
                        aria-checked={pageImgFormat === fmt}
                        className={`convert-chip ${pageImgFormat === fmt ? 'active' : ''}`}
                        onClick={() => setPageImgFormat(fmt)}
                      >
                        {fmt.toUpperCase()}
                      </button>
                    ))}
                  </div>
                  <div className="convert-inline-pills" role="radiogroup" aria-label="Page image resolution">
                    {PAGE_IMAGE_DPI.map((dpi) => (
                      <button
                        key={dpi}
                        type="button"
                        role="radio"
                        aria-checked={pageImgDpi === dpi}
                        className={`convert-chip ${pageImgDpi === dpi ? 'active' : ''}`}
                        onClick={() => setPageImgDpi(dpi)}
                      >
                        {dpi} DPI
                      </button>
                    ))}
                  </div>
                  </div>
                  <button
                    type="button"
                    className={`convert-btn secondary convert-batch-btn convert-pages-btn ${locked}`}
                    onClick={handlePdfToImages}
                    disabled={!activePdf || Boolean(pageImgProgress)}
                  >
                    {pageImgProgress
                      ? `Rendering page ${pageImgProgress.done + 1} of ${pageImgProgress.total}…`
                      : <>Save pages as {pageImgFormat.toUpperCase()} {!isPro && <ProBadge className="tiny" />}</>}
                  </button>
                  <ProHint feature="convert-pdf-images" hint={hint} />
                  {pageImgNotice && <p className={`convert-batch-notice ${pageImgNotice.tone}`} role="status">{pageImgNotice.text}</p>}
                </div>
              </div>

              {/* PDF Preview Column */}
              <div className="convert-preview-col">
                <div className="convert-stats-row">
                  <div className="convert-stat">
                    <span>Original</span>
                    <strong>{activePdf?.result ? formatBytes(activePdf.result.originalSize) : '—'}</strong>
                  </div>
                  <div className="convert-stat">
                    <span>Compressed</span>
                    <strong>{activePdf?.result ? formatBytes(activePdf.result.compressedSize) : '—'}</strong>
                  </div>
                  <div className="convert-stat highlight">
                    <span>Reduction</span>
                    <strong>
                      {activePdf?.result
                        ? activePdf.result.alreadyOptimal
                          ? 'Optimal'
                          : `-${activePdf.result.savingsPercent.toFixed(1)}%`
                        : '—'}
                    </strong>
                  </div>
                </div>

                {pdfPreview.pageCount > 1 && (
                  <div className="convert-page-nav">
                    <button type="button" disabled={pdfPreviewPage <= 1} onClick={() => setPdfPreviewPage((p) => p - 1)}>
                      Previous page
                    </button>
                    <span>Page {pdfPreviewPage} of {pdfPreview.pageCount}</span>
                    <button type="button" disabled={pdfPreviewPage >= pdfPreview.pageCount} onClick={() => setPdfPreviewPage((p) => p + 1)}>
                      Next page
                    </button>
                  </div>
                )}

                <div className="convert-stage">
                  {!activePdf ? (
                    <div className="convert-placeholder">
                      <i className="ph ph-file-pdf" aria-hidden="true" />
                      <h3>Drop PDFs to shrink locally</h3>
                      <p>Keep text crisp with Smart balanced, or crush scanned receipts and decks with Extreme squeeze.</p>
                    </div>
                  ) : activePdf.status === 'processing' || pdfPreview.loading ? (
                    <div className="convert-placeholder">
                      <div className="convert-spinner" />
                      <h3>{activePdf.status === 'processing' ? 'Compressing PDF...' : 'Rendering page preview...'}</h3>
                    </div>
                  ) : pdfPreview.originalUrl && pdfPreview.compressedUrl ? (
                    <div className="convert-slider-wrap">
                      <BeforeAfterSlider
                        beforeImage={pdfPreview.originalUrl}
                        afterImage={pdfPreview.compressedUrl}
                        beforeLabel={`Original (${formatBytes(activePdf.result.originalSize)})`}
                        afterLabel={`Compressed (${formatBytes(activePdf.result.compressedSize)})`}
                        bgGrid="light"
                      />
                    </div>
                  ) : (
                    <div className="convert-placeholder">
                      <i className="ph ph-check-circle" aria-hidden="true" />
                      <h3>Ready to download</h3>
                    </div>
                  )}
                </div>

                <div className="convert-actions-bar">
                  {pdfBatchStats.count >= 2 && (
                    <button
                      type="button"
                      className="convert-btn secondary"
                      disabled={pdfZipBusy || pdfProcessing}
                      onClick={handleDownloadAllPdfsZip}
                    >
                      {pdfZipBusy ? 'Packing ZIP...' : `Download all ${pdfBatchStats.count} as ZIP`}
                    </button>
                  )}
                  <button
                    type="button"
                    className="convert-btn primary"
                    disabled={!activePdf || activePdf.status !== 'done'}
                    onClick={() => {
                      if (!activePdf?.result) return;
                      triggerBlobDownload(activePdf.result.blob, `${stripFileExtension(activePdf.name)}-compressed.pdf`);
                      trackExport('compress-pdf', 'pdf');
                    }}
                  >
                    {activePdf?.result
                      ? `Download PDF (${formatBytes(activePdf.result.compressedSize)})`
                      : 'Download compressed PDF'}
                  </button>
                </div>
                {activePdf?.result && <PostExportLine tool="convert" className="convert-tip-line" />}
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* MODE 3: DATA (JSON -> CSV, restyled to match Image & PDF) */}
          {/* ========================================================= */}
          {activeMode === 'data' && (
            <div className="convert-panel-grid">
              <div className="convert-controls-col">
                <div className="convert-group">
                  <div className="convert-group-head">
                    <span>JSON input</span>
                    <button
                      type="button"
                      className="convert-inline-action"
                      onClick={() => {
                        trackToolStart('json-csv');
                        setJsonInput(SAMPLE_JSON);
                      }}
                    >
                      Load sample
                    </button>
                  </div>
                  <textarea
                    className="convert-json-textarea"
                    value={jsonInput}
                    onChange={(e) => {
                      trackToolStart('json-csv');
                      setJsonInput(e.target.value);
                    }}
                    spellCheck="false"
                    aria-label="JSON input"
                    rows={12}
                  />
                </div>

                <div className="convert-group">
                  <div className="convert-group-head">
                    <span>CSV options</span>
                  </div>
                  <div className="convert-checkbox-row">
                    <label>
                      <span>Separator</span>
                      <select
                        value={csvSeparator}
                        onChange={(e) => setCsvSeparator(e.target.value)}
                        className="convert-select"
                      >
                        <option value=",">Comma (,)</option>
                        <option value=";">Semicolon (;)</option>
                        <option value={'\t'}>Tab</option>
                        <option value="|">Pipe (|)</option>
                      </select>
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={flattenNested}
                        onChange={(e) => setFlattenNested(e.target.checked)}
                      />
                      <span>Flatten nested objects</span>
                    </label>
                  </div>
                </div>
              </div>

              <div className="convert-preview-col">
                <div className="convert-stats-row">
                  <div className="convert-stat">
                    <span>Rows</span>
                    <strong>{csvResult.rows ? csvResult.rows.length : '—'}</strong>
                  </div>
                  <div className="convert-stat">
                    <span>Columns</span>
                    <strong>{csvResult.headers ? csvResult.headers.length : '—'}</strong>
                  </div>
                  <div className="convert-stat highlight">
                    <span>Status</span>
                    <strong>{csvResult.error ? 'Check JSON' : 'Ready'}</strong>
                  </div>
                </div>

                <div className="convert-stage data-stage">
                  {csvResult.error ? (
                    <div className="convert-placeholder">
                      <h3>{csvResult.error}</h3>
                      <p>Paste a JSON object or an array of JSON objects on the left.</p>
                    </div>
                  ) : (
                    <div className="convert-table-wrap">
                      <table className="convert-data-table">
                        <thead>
                          <tr>
                            {csvResult.headers.map((h) => (
                              <th key={h}>{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {csvResult.rows.slice(0, 25).map((row, idx) => (
                            <tr key={idx}>
                              {csvResult.headers.map((h) => (
                                <td key={h}>{row[h] === undefined || row[h] === null ? '' : String(row[h])}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <pre className="convert-csv-raw">{csvResult.csv}</pre>
                    </div>
                  )}
                </div>

                <div className="convert-actions-bar">
                  <button
                    type="button"
                    className="convert-btn secondary"
                    disabled={Boolean(csvResult.error)}
                    onClick={async () => {
                      if (!csvResult.csv) return;
                      await navigator.clipboard.writeText(csvResult.csv);
                      setCsvCopied(true);
                      setTimeout(() => setCsvCopied(false), 1800);
                    }}
                  >
                    {csvCopied ? 'Copied CSV' : 'Copy CSV'}
                  </button>
                  <button
                    type="button"
                    className="convert-btn primary"
                    disabled={Boolean(csvResult.error)}
                    onClick={() => {
                      if (!csvResult.csv) return;
                      const blob = new Blob([csvResult.csv], { type: 'text/csv;charset=utf-8' });
                      triggerBlobDownload(blob, 'rynell-data-export.csv');
                      trackExport('json-csv', 'csv');
                    }}
                  >
                    Download CSV
                  </button>
                </div>
                {csvResult.csv && <PostExportLine tool="convert" className="convert-tip-line" />}
              </div>
            </div>
          )}
        </div>
      </div>

      <style>{`
        .convert-anything-section {
          position: relative;
          padding: 6.5rem 0 5.5rem;
          background: var(--bg-primary);
          color: var(--text-primary);
          scroll-margin-top: 80px;
          --cv-surface: #070C17;
          --cv-surface-soft: #0C1324;
          --cv-border: rgba(255, 255, 255, 0.14);
          --cv-text: #FFFFFF;
          --cv-muted: rgba(255, 255, 255, 0.7);
          --cv-green: #00E676;
          --cv-cyan: #00E5FF;
        }
        body.light-theme .convert-anything-section {
          --cv-surface: #FFFFFF;
          --cv-surface-soft: #F3F5F8;
          --cv-border: rgba(0, 0, 0, 0.16);
          --cv-text: #0A0D14;
          --cv-muted: rgba(10, 13, 20, 0.7);
          --cv-green: #0B875B;
          --cv-cyan: #0057D9;
        }
        .convert-anything-section.drag-active::after {
          content: 'DROP IMAGE, PDF OR JSON';
          position: fixed;
          inset: 16px;
          z-index: 999;
          display: grid;
          place-items: center;
          background: rgba(0, 0, 0, 0.82);
          border: 4px dashed var(--primary-orange);
          color: var(--primary-orange);
          font: 3rem var(--font-heading);
          letter-spacing: 3px;
          pointer-events: none;
        }
        .convert-container { position: relative; z-index: 1; }
        .convert-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-end;
          flex-wrap: wrap;
          gap: 1.5rem;
          margin-bottom: 2rem;
        }
        .convert-title {
          margin: 1rem 0 .65rem;
          font-family: var(--font-heading);
          font-size: clamp(2.8rem, 6vw, 5.2rem);
          line-height: .88;
          letter-spacing: 2px;
          transform: skewX(-8deg);
        }
        .convert-intro {
          margin: 0;
          max-width: 640px;
          color: var(--text-secondary);
          font-size: 1rem;
          line-height: 1.55;
        }
        .convert-local-badge {
          display: inline-flex;
          align-items: center;
          gap: .45rem;
          padding: .55rem 1rem;
          border: 2px solid var(--cv-green);
          color: var(--cv-green);
          background: color-mix(in srgb, var(--cv-green) 10%, transparent);
          font: 700 .85rem var(--font-body);
          box-shadow: 4px 4px 0 #000;
        }

        .convert-workbench {
          border: 3px solid var(--cv-text);
          background: var(--cv-surface);
          color: var(--cv-text);
          box-shadow: 12px 12px 0 var(--primary-orange);
        }
        .convert-topbar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: .8rem;
          padding: .8rem 1.2rem;
          border-bottom: 2px solid var(--cv-border);
          background: var(--cv-surface-soft);
        }
        .convert-mode-tabs { display: flex; gap: .45rem; }
        .convert-mode-tab {
          display: inline-flex;
          align-items: center;
          gap: .45rem;
          padding: .52rem 1.1rem;
          border: 2px solid var(--cv-border);
          background: transparent;
          color: var(--cv-text);
          font: 700 .9rem var(--font-body);
          cursor: pointer;
          transition: all .15s ease;
        }
        .convert-mode-tab:hover { border-color: var(--primary-orange); }
        .convert-mode-tab.active {
          border-color: #000;
          background: var(--primary-orange);
          color: #000;
          box-shadow: 3px 3px 0 var(--secondary-blue);
        }
        .convert-topbar-status {
          display: flex;
          align-items: center;
          gap: .5rem;
          font: 600 .8rem var(--font-body);
          color: var(--cv-muted);
        }
        .convert-live-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: var(--cv-green);
        }
        .convert-error-banner {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: .7rem 1.2rem;
          background: rgba(255, 77, 79, 0.14);
          border-bottom: 1px solid #FF4D4F;
          color: #FF7875;
          font: 600 .85rem var(--font-body);
        }
        .convert-error-banner button {
          border: 0;
          background: none;
          color: inherit;
          font-size: 1.25rem;
          cursor: pointer;
        }

        .convert-drop-shell {
          padding: 1.15rem 1.25rem;
          border-bottom: 2px solid var(--cv-border);
        }
        .convert-dropzone {
          display: grid;
          grid-template-columns: auto 1fr auto;
          align-items: center;
          gap: 1rem;
          padding: 1rem 1.15rem;
          border: 2px dashed var(--cv-border);
          background: var(--cv-surface-soft);
          cursor: pointer;
          transition: all .18s ease;
        }
        .convert-dropzone.is-empty {
          border-color: var(--primary-orange);
          animation: convertDropFlash 1.8s ease-in-out infinite;
        }
        .convert-dropzone:hover, .convert-dropzone:focus-visible, .convert-dropzone.active {
          border-color: var(--primary-orange);
          outline: none;
          animation-play-state: paused;
        }
        @keyframes convertDropFlash {
          0%, 100% {
            border-color: rgba(255, 106, 0, 0.45);
            box-shadow: 0 0 0 0 rgba(255, 106, 0, 0);
          }
          50% {
            border-color: var(--primary-orange);
            box-shadow: 0 0 16px rgba(255, 106, 0, 0.45);
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .convert-dropzone.is-empty { animation: none; }
        }
        .convert-drop-icon {
          width: 44px;
          height: 44px;
          display: grid;
          place-items: center;
          border: 2px solid var(--cv-text);
          color: var(--primary-orange);
          font-size: 1.45rem;
          box-shadow: 3px 3px 0 var(--primary-orange);
        }
        .convert-drop-copy strong { display: block; font: 700 .98rem var(--font-body); }
        .convert-drop-copy span { display: block; margin-top: .15rem; font: .8rem var(--font-body); color: var(--cv-muted); }
        .convert-drop-cta {
          padding: .5rem .95rem;
          border: 2px solid #000;
          background: var(--primary-orange);
          color: #000;
          font: 700 .84rem var(--font-body);
          white-space: nowrap;
        }
        .convert-sample-bar {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: .5rem;
          margin-top: .75rem;
          font: 600 .78rem var(--font-body);
          color: var(--cv-muted);
        }
        .convert-sample-pill {
          padding: .3rem .7rem;
          border: 1px solid var(--cv-border);
          background: transparent;
          color: var(--cv-text);
          font: 600 .76rem var(--font-body);
          cursor: pointer;
        }
        .convert-sample-pill:hover:not(:disabled) { border-color: var(--primary-orange); color: var(--primary-orange); }

        .convert-panel-grid {
          display: grid;
          grid-template-columns: minmax(320px, 440px) minmax(0, 1fr);
        }
        .convert-controls-col {
          padding: 1.25rem;
          border-right: 2px solid var(--cv-border);
          display: flex;
          flex-direction: column;
          gap: 1.15rem;
        }
        .convert-preview-col {
          padding: 1.25rem;
          display: flex;
          flex-direction: column;
          gap: 1rem;
          min-width: 0;
        }
        .convert-group { display: flex; flex-direction: column; gap: .6rem; }
        .convert-group-head {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: .5rem;
          font: 700 .85rem var(--font-body);
          color: var(--primary-orange);
        }
        .convert-group-head small { color: var(--cv-muted); font-weight: 500; }
        .convert-group-head small.good { color: var(--cv-green); font-weight: 700; }

        .convert-format-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: .45rem;
        }
        .convert-format-grid.compact { margin-top: .6rem; }
        .convert-format-btn {
          text-align: left;
          padding: .6rem .75rem;
          border: 1px solid var(--cv-border);
          background: var(--cv-surface-soft);
          color: var(--cv-text);
          cursor: pointer;
          transition: all .15s ease;
        }
        .convert-format-btn strong { display: block; font: 700 .9rem var(--font-body); }
        .convert-format-btn small { display: block; font: .72rem var(--font-body); color: var(--cv-muted); }
        .convert-format-btn:hover { border-color: var(--primary-orange); }
        .convert-format-btn.active {
          border-color: var(--primary-orange);
          background: color-mix(in srgb, var(--primary-orange) 14%, var(--cv-surface-soft));
          box-shadow: 3px 3px 0 var(--primary-orange);
        }

        .convert-more-formats {
          border: 1px solid var(--cv-border);
          padding: .55rem .75rem;
          background: var(--cv-surface-soft);
        }
        .convert-more-formats summary {
          cursor: pointer;
          font: 600 .82rem var(--font-body);
          color: var(--cv-muted);
        }
        .convert-more-formats[open] summary { color: var(--cv-text); }

        .convert-compress-toggle {
          display: flex;
          align-items: flex-start;
          gap: .65rem;
          padding: .75rem;
          border: 1px solid var(--cv-border);
          background: var(--cv-surface-soft);
          cursor: pointer;
        }
        .convert-compress-toggle input { margin-top: .2rem; accent-color: var(--primary-orange); width: 16px; height: 16px; }
        .convert-compress-toggle strong { display: block; font: 700 .88rem var(--font-body); }
        .convert-compress-toggle div > span { display: block; font: .74rem var(--font-body); color: var(--cv-muted); }

        .convert-compress-box { display: flex; flex-direction: column; gap: .65rem; }
        .convert-preset-pills { display: flex; flex-direction: column; gap: .4rem; }
        .convert-preset-pill {
          text-align: left;
          padding: .55rem .7rem;
          border: 1px solid var(--cv-border);
          background: var(--cv-surface-soft);
          color: var(--cv-text);
          cursor: pointer;
        }
        .convert-preset-pill strong { display: block; font: 700 .84rem var(--font-body); }
        .convert-preset-pill small { display: block; font: .72rem/1.35 var(--font-body); color: var(--cv-muted); }
        .convert-preset-pill.active {
          border-color: var(--primary-orange);
          box-shadow: 3px 3px 0 var(--primary-orange);
        }

        .convert-range { display: flex; flex-direction: column; gap: .3rem; font: 600 .8rem var(--font-body); }
        .convert-range input { width: 100%; accent-color: var(--primary-orange); }
        .convert-range.disabled, .convert-inline-pills.disabled { opacity: .45; pointer-events: none; }

        .convert-inline-pills { display: flex; flex-wrap: wrap; gap: .4rem; }
        .convert-chip {
          padding: .35rem .7rem;
          border: 1px solid var(--cv-border);
          background: var(--cv-surface-soft);
          color: var(--cv-text);
          font: 600 .78rem var(--font-body);
          cursor: pointer;
        }
        .convert-chip.active {
          border-color: var(--primary-orange);
          background: var(--primary-orange);
          color: #000;
        }

        .convert-checkbox-row {
          display: flex;
          flex-wrap: wrap;
          gap: .65rem 1rem;
          font: 600 .8rem var(--font-body);
        }
        .convert-checkbox-row label { display: inline-flex; align-items: center; gap: .4rem; cursor: pointer; }
        .convert-checkbox-row input[type="checkbox"] { accent-color: var(--primary-orange); }
        .convert-select {
          padding: .3rem .55rem;
          border: 1px solid var(--cv-border);
          background: var(--cv-surface-soft);
          color: var(--cv-text);
          font: 600 .8rem var(--font-body);
        }

        .convert-inline-action {
          padding: .28rem .65rem;
          border: 1px solid var(--primary-orange);
          background: var(--primary-orange);
          color: #000;
          font: 700 .76rem var(--font-body);
          cursor: pointer;
        }
        .convert-muted-note { margin: 0; font: .8rem/1.45 var(--font-body); color: var(--cv-muted); }

        .convert-pdf-list {
          list-style: none;
          margin: 0;
          padding: 0;
          display: flex;
          flex-direction: column;
          gap: .4rem;
          max-height: 220px;
          overflow-y: auto;
        }
        .convert-pdf-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: .5rem;
          padding: .55rem .7rem;
          border: 1px solid var(--cv-border);
          background: var(--cv-surface-soft);
          cursor: pointer;
        }
        .convert-pdf-row.active { border-color: var(--primary-orange); box-shadow: 2px 2px 0 var(--primary-orange); }
        .convert-pdf-row-info { min-width: 0; flex: 1; }
        .convert-pdf-row-info strong {
          display: block;
          font: 600 .82rem var(--font-body);
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .convert-pdf-row-info small { color: var(--cv-muted); font: .74rem var(--font-body); }
        .convert-pdf-row-info small.err { color: #FF7875; }
        .convert-pdf-row-btns { display: flex; gap: .3rem; }
        .convert-pdf-row-btns button {
          width: 28px;
          height: 28px;
          border: 1px solid var(--cv-border);
          background: transparent;
          color: var(--cv-text);
          cursor: pointer;
          font-weight: 700;
        }
        .convert-pdf-row-btns button:hover { background: var(--primary-orange); color: #000; border-color: var(--primary-orange); }

        .convert-json-textarea {
          width: 100%;
          padding: .85rem;
          border: 2px solid var(--cv-border);
          background: var(--cv-surface-soft);
          color: var(--cv-text);
          font: .82rem/1.5 ui-monospace, SFMono-Regular, Menlo, monospace;
          resize: vertical;
        }

        .convert-stats-row {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: .6rem;
        }
        .convert-stat {
          padding: .65rem .8rem;
          border: 1px solid var(--cv-border);
          background: var(--cv-surface-soft);
        }
        .convert-stat span { display: block; font: 600 .74rem var(--font-body); color: var(--cv-muted); }
        .convert-stat strong { display: block; margin-top: .15rem; font: 700 1.02rem var(--font-body); }
        .convert-stat.highlight strong { color: var(--cv-green); }

        .convert-page-nav {
          display: flex;
          justify-content: space-between;
          align-items: center;
          font: 600 .82rem var(--font-body);
        }
        .convert-page-nav button {
          padding: .35rem .75rem;
          border: 1px solid var(--cv-border);
          background: var(--cv-surface-soft);
          color: var(--cv-text);
          cursor: pointer;
        }
        .convert-page-nav button:disabled { opacity: .4; cursor: not-allowed; }

        .convert-stage {
          flex: 1;
          min-height: 360px;
          display: grid;
          place-items: center;
          padding: 1rem;
          border: 1px solid var(--cv-border);
          background: var(--cv-surface-soft);
          overflow: hidden;
        }
        .convert-stage.data-stage { display: block; overflow: auto; }
        .convert-placeholder { text-align: center; max-width: 400px; color: var(--cv-muted); padding: 1.5rem; }
        .convert-placeholder i { font-size: 2.8rem; color: var(--primary-orange); display: block; margin-bottom: .6rem; }
        .convert-placeholder h3 { margin: 0 0 .4rem; color: var(--cv-text); font: 700 1.05rem var(--font-body); }
        .convert-placeholder p { margin: 0; font: .86rem/1.5 var(--font-body); }
        .convert-spinner {
          width: 34px;
          height: 34px;
          margin: 0 auto .8rem;
          border: 3px solid var(--cv-border);
          border-top-color: var(--primary-orange);
          border-radius: 50%;
          animation: cvSpin .75s linear infinite;
        }
        @keyframes cvSpin { to { transform: rotate(360deg); } }
        .convert-slider-wrap { width: 100%; max-width: 560px; margin: 0 auto; }

        .convert-table-wrap { display: flex; flex-direction: column; gap: .9rem; }
        .convert-data-table { width: 100%; border-collapse: collapse; font: .8rem var(--font-body); }
        .convert-data-table th, .convert-data-table td {
          text-align: left;
          padding: .45rem .6rem;
          border: 1px solid var(--cv-border);
        }
        .convert-data-table th { background: rgba(255, 106, 0, 0.14); color: var(--cv-text); font-weight: 700; }
        .convert-csv-raw {
          margin: 0;
          padding: .75rem;
          background: rgba(0, 0, 0, 0.25);
          border: 1px solid var(--cv-border);
          font: .76rem/1.45 ui-monospace, SFMono-Regular, Menlo, monospace;
          overflow-x: auto;
        }

        .convert-actions-bar {
          display: flex;
          justify-content: flex-end;
          flex-wrap: wrap;
          gap: .65rem;
        }
        .convert-btn {
          min-height: 44px;
          padding: .65rem 1.2rem;
          font: 700 .88rem var(--font-body);
          cursor: pointer;
          transition: transform .15s ease, box-shadow .15s ease;
        }
        .convert-btn.primary {
          border: 2px solid #000;
          background: var(--primary-orange);
          color: #000;
          box-shadow: 4px 4px 0 var(--secondary-blue);
        }
        .convert-btn.primary:hover:not(:disabled) { transform: translate(-2px, -2px); box-shadow: 6px 6px 0 var(--secondary-blue); }
        .convert-btn.secondary {
          border: 2px solid var(--cv-cyan);
          background: transparent;
          color: var(--cv-cyan);
        }
        .convert-btn.secondary:hover:not(:disabled) { background: var(--cv-cyan); color: #000; }
        .convert-btn:disabled { opacity: .45; cursor: not-allowed; box-shadow: none; }

        .convert-batch {
          display: grid;
          grid-template-columns: minmax(0, 1fr) auto;
          align-items: center;
          gap: .65rem 1rem;
          padding: .85rem 1rem;
          border: 2px dashed var(--cv-border);
        }
        .convert-batch-copy strong { display: block; font: 700 .9rem var(--font-body); }
        .convert-batch-copy > span { display: block; margin-top: .15rem; font: .8rem/1.45 var(--font-body); color: var(--cv-muted); }
        .convert-batch-btn { display: inline-flex; align-items: center; gap: .45rem; white-space: nowrap; }
        .convert-batch-notice { grid-column: 1 / -1; margin: 0; font: 600 .8rem/1.45 var(--font-body); color: var(--cv-text); }
        .convert-batch-notice.ok { color: var(--cv-green); }
        .convert-batch-notice.warn { color: var(--primary-orange); }
        .convert-batch-notice.error { color: #ff6b6b; }
        .convert-head-with-badge { display: inline-flex; align-items: center; gap: .45rem; }
        .convert-size-fields { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem .75rem; font: 600 .8rem var(--font-body); }
        .convert-size-fields label { display: inline-flex; align-items: center; gap: .4rem; }
        .convert-size-fields small { flex-basis: 100%; font: .74rem var(--font-body); color: var(--cv-muted); }
        .convert-number {
          width: 6.5ch;
          box-sizing: content-box;
          padding: .35rem .5rem;
          border: 1px solid var(--cv-border);
          background: var(--cv-surface-soft);
          color: var(--cv-text);
          font: 600 .85rem var(--font-body);
        }
        .convert-number:focus-visible { outline: 2px solid var(--primary-orange); outline-offset: 1px; }
        .convert-pdf-options { display: flex; flex-direction: column; gap: .4rem; margin-top: .6rem; }
        .convert-pill-row { display: flex; flex-wrap: wrap; gap: .4rem 1rem; }
        .convert-pages-btn { align-self: flex-start; }

        @media (max-width: 980px) {
          .convert-panel-grid { grid-template-columns: 1fr; }
          .convert-controls-col { border-right: 0; border-bottom: 2px solid var(--cv-border); }
        }
        @media (max-width: 640px) {
          .convert-dropzone { grid-template-columns: 1fr; text-align: center; justify-items: center; }
          .convert-stats-row { grid-template-columns: 1fr; }
          .convert-batch { grid-template-columns: 1fr; }
          .convert-batch-btn { justify-content: center; white-space: normal; }
        }
      `}</style>
    </section>
  );
};

export default ConvertAnything;
