import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { traceRasterToSVG } from '../utils/vectorize';
import { defaultSharpSettings, sharpPresets, sharpTraceDataUrl } from '../utils/sharpTrace';
import { scoreSvg } from '../utils/scoreSvg';
import BeforeAfterSlider from './BeforeAfterSlider';
import { trackExport, trackToolStart } from '../utils/analytics';
import PostExportLine from './PostExportLine';
import { usePro } from '../pro/ProContext';
import ProBadge from '../pro/ProBadge';
import ProHint, { useProHint } from '../pro/ProHint';
import { OUTLINE_COLOURS, OUTLINE_WIDTH, PRECISION, optimizeSvg, outlineSvg } from '../pro/svgExtras';
import sampleLogoUrl from '../assets/lightning_bolt_sticker_vector.svg';
import samplePhotoUrl from '../assets/studio_portrait.jpg';

// Vector: trace a raster logo, icon or photo into an SVG, locally in the browser.
// Two engines: Sharp trace (from Vectorine, a few large editable paths) and Classic
// (the tracer Convert's "SVG (trace)" output uses). Auto-pick traces with both and
// keeps the one that scores best against the source.

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const SVG_RASTER_SIZE = 1024; // long side when an SVG is dropped in and has to be traced again
const PNG_EXPORT_SIZE = 2048; // free
// PNG long side. The larger sizes are Pro; very large canvases can fail on phones, which is reported.
const PNG_SIZES = [
  { px: 2048, pro: false },
  { px: 4096, pro: true },
  { px: 8192, pro: true }
];
const ZOOM_MIN = 0.5;
const ZOOM_MAX = 4;

const ENGINES = [
  { id: 'sharp', label: 'Sharp trace', desc: 'Few smooth shapes, one per colour. Best for logos.' },
  { id: 'classic', label: 'Classic', desc: 'Follows every pixel edge. Keeps more texture.' }
];
const ENGINE_LABEL = Object.fromEntries(ENGINES.map((e) => [e.id, e.label]));

const STYLES = [
  { id: 'flat', label: 'Flat colour', desc: 'Logos, icons, flat illustration' },
  { id: 'bw', label: 'Black & white', desc: 'Two-tone silhouette, crisp edges' },
  { id: 'lineart', label: 'Line art', desc: 'Keeps thin strokes and outlines' },
  { id: 'grayscale', label: 'Grayscale', desc: 'Tonal shading, no colour' },
  { id: 'poster', label: 'Poster', desc: 'Bold chunky shapes, few colours' },
  { id: 'detailed', label: 'Detailed', desc: 'Rich palette, keeps small shapes' }
];

const sharpPresetFor = (style) =>
  ({ ...(sharpPresets.find((p) => p.id === style)?.settings || defaultSharpSettings) });

const CLASSIC_DEFAULTS = { colors: 8, precision: 0.5, smoothing: 1, speckle: 8, sharpCorners: true };
const classicPresetFor = (style) => ({
  ...CLASSIC_DEFAULTS,
  colors: style === 'poster' ? 6 : style === 'detailed' ? 16 : 8
});

// Fine-tune sliders per engine. `locked(style, cfg)` returns a label when the style fixes the value.
const SHARP_SLIDERS = [
  { key: 'colors', label: 'Colours', min: 2, max: 32, step: 1, locked: (s, cfg) => (cfg.posterize ? '2 (set by style)' : null) },
  { key: 'detail', label: 'Detail', min: 0.2, max: 3, step: 0.05, ends: ['Sharper', 'Simpler'], fmt: (v) => v.toFixed(2) },
  { key: 'smooth', label: 'Smoothing', min: 0, max: 1, step: 0.05, fmt: (v) => v.toFixed(2) },
  { key: 'corners', label: 'Corners', min: 0, max: 1, step: 0.05, ends: ['Rounder', 'Crisper'], fmt: (v) => v.toFixed(2) },
  { key: 'minArea', label: 'Ignore shapes smaller than', min: 0, max: 300, step: 2, fmt: (v) => `${v} px` },
  { key: 'despeckle', label: 'Noise cleanup', min: 0, max: 4, step: 1, fmt: (v) => (v === 0 ? 'Off' : v) }
];

const CLASSIC_SLIDERS = [
  { key: 'colors', label: 'Colours', min: 2, max: 32, step: 1, locked: (s) => (s === 'bw' || s === 'lineart' ? '2 (set by style)' : null) },
  { key: 'precision', label: 'Edges', min: 0.05, max: 2, step: 0.05, ends: ['Precise', 'Fewer points'], locked: (s) => (s === 'detailed' ? 'Finest (set by style)' : null), fmt: (v) => (v <= 0.3 ? 'Precise' : v >= 1.2 ? 'Loose' : 'Balanced') },
  { key: 'smoothing', label: 'Smooth before tracing', min: 0, max: 5, step: 1, fmt: (v) => (v === 0 ? 'Off' : v) },
  { key: 'speckle', label: 'Ignore specks smaller than', min: 0, max: 40, step: 1, locked: (s) => (s === 'detailed' ? '1 px (set by style)' : null), fmt: (v) => `${v} px` }
];

const VIEWS = [
  { id: 'vector', label: 'Vector' },
  { id: 'compare', label: 'Compare' },
  { id: 'original', label: 'Original' },
  { id: 'code', label: 'SVG code' }
];

const BACKDROPS = [
  { id: 'checker', label: 'Checker' },
  { id: 'light', label: 'White' },
  { id: 'dark', label: 'Dark' }
];

const formatBytes = (bytes) => {
  if (!Number.isFinite(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const stripExtension = (name = '') => name.replace(/\.[^./\\]+$/, '') || 'rynell-vector';
const svgDataUrl = (svg) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
const byteLength = (text) => new Blob([text]).size;
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const toHex = (fill) => {
  if (/^#[0-9a-f]{6}$/i.test(fill)) return fill.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(fill)) return `#${[...fill.slice(1)].map((c) => c + c).join('')}`.toLowerCase();
  const m = fill.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (!m) return null;
  return `#${m.slice(1, 4).map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`;
};

// Colour layers in an SVG: each distinct fill with how many visible paths use it.
const readPalette = (svg) => {
  const counts = new Map();
  for (const [tag] of svg.matchAll(/<path\b[^>]*>/g)) {
    const fill = tag.match(/\sfill="([^"]+)"/)?.[1];
    if (!fill || fill === 'none') continue;
    const opacity = Number(tag.match(/\sopacity="([^"]+)"/)?.[1] ?? 1);
    if (opacity === 0) continue;
    counts.set(fill, (counts.get(fill) || 0) + 1);
  }
  return [...counts.entries()]
    .map(([fill, paths]) => ({ fill, hex: toHex(fill), paths }))
    .filter((c) => c.hex);
};

const readAsDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not read that file.'));
    reader.readAsDataURL(blob);
  });

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('That file could not be opened as an image.'));
    img.src = src;
  });

// The tracers need pixels, so an SVG is drawn to a PNG first.
const rasterizeSvg = async (blob) => {
  const url = URL.createObjectURL(blob);
  try {
    const img = await loadImage(url);
    const w = img.naturalWidth || SVG_RASTER_SIZE;
    const h = img.naturalHeight || SVG_RASTER_SIZE;
    const scale = SVG_RASTER_SIZE / Math.max(w, h);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
};

const isSvgFile = (file) => file.type === 'image/svg+xml' || /\.svg$/i.test(file.name || '');

const runEngine = async (engine, dataUrl, style, cfg) => {
  if (engine === 'sharp') return sharpTraceDataUrl(dataUrl, cfg);
  const res = await traceRasterToSVG(dataUrl, {
    engineMode: 'classic',
    preset: style,
    numberOfColors: cfg.colors,
    detail: cfg.precision,
    smoothing: cfg.smoothing,
    corners: cfg.sharpCorners ? 1 : 0,
    minShapeSize: cfg.speckle,
    noiseCleanup: 2
  });
  return res.svgString;
};

// One SVG per colour layer, all on the original canvas (same viewBox), in palette order.
const splitColourLayers = (svg, palette) => {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  if (doc.querySelector('parsererror') || doc.documentElement.nodeName !== 'svg') {
    throw new Error('This SVG code does not parse, so it cannot be split. Restore the trace or fix the code.');
  }
  const serializer = new XMLSerializer();
  return palette.map((c) => {
    const root = doc.documentElement.cloneNode(true);
    root.querySelectorAll('path').forEach((el) => {
      if (el.getAttribute('fill') !== c.fill) el.remove();
    });
    return { ...c, svg: serializer.serializeToString(root) };
  });
};

const uniqueName = (seen, base, ext) => {
  const key = `${base}.${ext}`;
  const count = seen.get(key) || 0;
  seen.set(key, count + 1);
  return count === 0 ? key : `${base}-${count + 1}.${ext}`;
};

const loadZip = () => import('../utils/imageCompressor').then((m) => m.createZipArchive);

const triggerDownload = (href, filename) => {
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
};

const VectorTool = ({ initialStyle = 'flat' }) => {
  const [source, setSource] = useState(null); // { dataUrl, name, bytes, width, height, fromSvg }
  const [engine, setEngine] = useState('sharp');
  const [style, setStyle] = useState(initialStyle);
  const [sharpCfg, setSharpCfg] = useState(() => sharpPresetFor(initialStyle));
  const [classicCfg, setClassicCfg] = useState(() => classicPresetFor(initialStyle));
  // Per engine: { engine, source, style, cfg, traced, svg } or { engine, source, style, cfg, error }.
  // `traced` is the tracer's output; `svg` carries palette and code edits on top of it.
  const [results, setResults] = useState({});
  const [scores, setScores] = useState(null); // { sharp, classic } from Auto-pick
  const [autoPicking, setAutoPicking] = useState(false);
  const [notice, setNotice] = useState(null);
  const [error, setError] = useState(null);
  const [view, setView] = useState('vector');
  const [backdrop, setBackdrop] = useState('checker');
  const [zoom, setZoom] = useState(1);
  const [renderFailed, setRenderFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [pngSize, setPngSize] = useState(PNG_EXPORT_SIZE);
  const [layersBusy, setLayersBusy] = useState(false);
  // Batch (Pro): every usable image from the last multi-file drop; the preview traces the first.
  const [batch, setBatch] = useState([]);
  const [batchProgress, setBatchProgress] = useState(null); // { done, total }
  const [batchNotice, setBatchNotice] = useState(null); // { tone, text }
  // Finish (Pro): applied on top of the trace and its edits, for the preview and every download.
  const [outline, setOutline] = useState(false);
  const [outlineWidth, setOutlineWidth] = useState(OUTLINE_WIDTH.initial);
  const [outlineColour, setOutlineColour] = useState('layers');
  const [smaller, setSmaller] = useState(false);
  const [precision, setPrecision] = useState(PRECISION.initial);
  const { isPro } = usePro();
  const { hint, showHint, locked } = useProHint('vector');

  const fileInputRef = useRef(null);
  const stageRef = useRef(null);
  const panRef = useRef(null);
  const traceSeq = useRef(0);

  const cfg = engine === 'sharp' ? sharpCfg : classicCfg;
  const current = results[engine];
  const busy = Boolean(source) && !(current && current.source === source && current.style === style && current.cfg === cfg);
  const svg = current?.svg || '';
  const palette = useMemo(() => (svg ? readPalette(svg) : []), [svg]);
  const outlineOn = isPro && outline;
  const smallerOn = isPro && smaller;
  const finishOn = outlineOn || smallerOn;
  const finish = useCallback((text) => {
    let out = text;
    if (outlineOn) out = outlineSvg(out, { width: outlineWidth, colour: outlineColour });
    if (smallerOn) out = optimizeSvg(out, { decimals: precision });
    return out;
  }, [outlineOn, outlineWidth, outlineColour, smallerOn, precision]);
  // What the preview shows and every export writes. The code view edits `svg` underneath it.
  const outSvg = useMemo(() => (svg && finishOn ? finish(svg) : svg), [svg, finishOn, finish]);
  const svgBytes = useMemo(() => (outSvg ? byteLength(outSvg) : 0), [outSvg]);
  const smallerSaved = useMemo(() => {
    if (!smallerOn || !svg) return null;
    const before = byteLength(outlineOn ? outlineSvg(svg, { width: outlineWidth, colour: outlineColour }) : svg);
    return { before, saved: Math.max(0, before - svgBytes) };
  }, [smallerOn, outlineOn, svg, outlineWidth, outlineColour, svgBytes]);
  const pathCount = useMemo(() => (outSvg.match(/<path\b/g) || []).length, [outSvg]);
  const previewUrl = useMemo(() => (outSvg ? svgDataUrl(outSvg) : null), [outSvg]);
  const isEdited = Boolean(current?.traced && current.svg !== current.traced);

  const loadFile = useCallback(async (file) => {
    if (!file) return;
    setError(null);
    if (!file.type.startsWith('image/') && !isSvgFile(file)) {
      setError('That is not an image. Drop a PNG, JPG, WebP, GIF or SVG.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError(`That image is ${formatBytes(file.size)}. The limit is ${formatBytes(MAX_FILE_BYTES)}.`);
      return;
    }
    try {
      const fromSvg = isSvgFile(file);
      const dataUrl = fromSvg ? await rasterizeSvg(file) : await readAsDataUrl(file);
      const img = await loadImage(dataUrl);
      setSource({ dataUrl, name: file.name || 'image', bytes: file.size, width: img.naturalWidth, height: img.naturalHeight, fromSvg });
      setResults({});
      setScores(null);
      setNotice(null);
      setZoom(1);
      setView((v) => (v === 'original' ? 'vector' : v));
    } catch (err) {
      setError(err?.message || 'That image could not be opened.');
    }
  }, []);

  // Drop, picker and paste all come through here. Several images become a batch (Pro).
  const loadFiles = useCallback(async (list) => {
    const files = [...(list || [])].filter((f) => f && (f.type.startsWith('image/') || isSvgFile(f)));
    if (!files.length) {
      if (list?.length) setError('That is not an image. Drop a PNG, JPG, WebP, GIF or SVG.');
      return;
    }
    trackToolStart('vector');
    await loadFile(files[0]);
    setBatch(files.length > 1 ? files : []);
    setBatchNotice(null);
  }, [loadFile]);

  const loadSample = async (kind) => {
    const isLogo = kind === 'logo';
    try {
      const resp = await fetch(isLogo ? sampleLogoUrl : samplePhotoUrl);
      const blob = await resp.blob();
      const nextStyle = isLogo ? 'flat' : 'poster';
      setStyle(nextStyle);
      setSharpCfg(sharpPresetFor(nextStyle));
      setClassicCfg(classicPresetFor(nextStyle));
      await loadFiles([new File([blob], isLogo ? 'rynell-bolt-sample.svg' : 'rynell-portrait-sample.jpg', { type: isLogo ? 'image/svg+xml' : 'image/jpeg' })]);
    } catch {
      setError('Could not load the sample image.');
    }
  };

  // Trace whenever the source, engine, style or a setting changes and the engine has no
  // result for them yet. Slider drags are debounced; a sequence number drops overtaken traces.
  useEffect(() => {
    if (!source || !busy || autoPicking) return undefined;
    const seq = ++traceSeq.current;
    const job = { engine, source, style, cfg };
    const timer = window.setTimeout(async () => {
      let entry;
      try {
        const out = await runEngine(job.engine, job.source.dataUrl, job.style, job.cfg);
        entry = { ...job, traced: out, svg: out };
      } catch (err) {
        entry = { ...job, error: err?.message || 'The trace failed. Try another style or image.' };
      }
      if (seq !== traceSeq.current) return;
      setResults((prev) => ({ ...prev, [job.engine]: entry }));
      setRenderFailed(false);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [source, engine, style, cfg, busy, autoPicking]);

  const autoPick = async () => {
    if (!source || autoPicking) return;
    const seq = ++traceSeq.current;
    setAutoPicking(true);
    setNotice('Tracing with both engines and scoring each against your image…');
    // Let the notice paint before the tracers take the main thread.
    await new Promise((r) => window.setTimeout(r, 30));
    try {
      const jobs = [
        { engine: 'sharp', source, style, cfg: sharpCfg },
        { engine: 'classic', source, style, cfg: classicCfg }
      ];
      const entries = {};
      const nextScores = {};
      for (const job of jobs) {
        const out = await runEngine(job.engine, source.dataUrl, style, job.cfg);
        entries[job.engine] = { ...job, traced: out, svg: out };
        nextScores[job.engine] = await scoreSvg(source.dataUrl, out);
      }
      if (seq !== traceSeq.current) return;
      const winner = nextScores.sharp.score >= nextScores.classic.score ? 'sharp' : 'classic';
      const loser = winner === 'sharp' ? 'classic' : 'sharp';
      setResults(entries);
      setScores(nextScores);
      setEngine(winner);
      setRenderFailed(false);
      setNotice(`Picked ${ENGINE_LABEL[winner]}: ${Math.round(nextScores[winner].score * 100)}% quality vs ${Math.round(nextScores[loser].score * 100)}% for ${ENGINE_LABEL[loser]}.`);
    } catch (err) {
      if (seq === traceSeq.current) {
        setError(err?.message || 'Auto-pick failed.');
        setNotice(null);
      }
    } finally {
      setAutoPicking(false);
    }
  };

  const chooseStyle = (id) => {
    setStyle(id);
    setSharpCfg(sharpPresetFor(id));
    setClassicCfg(classicPresetFor(id));
    setScores(null);
  };

  const setSetting = (key, value) => {
    setScores(null);
    if (engine === 'sharp') setSharpCfg((prev) => ({ ...prev, [key]: value }));
    else setClassicCfg((prev) => ({ ...prev, [key]: value }));
  };

  const resetSettings = () => {
    if (engine === 'sharp') setSharpCfg(sharpPresetFor(style));
    else setClassicCfg(classicPresetFor(style));
  };

  const updateSvg = (next) => {
    setResults((prev) => (prev[engine] ? { ...prev, [engine]: { ...prev[engine], svg: next } } : prev));
    setRenderFailed(false);
  };

  const recolor = (fill, hex) => {
    // Replace the colour wherever it is an attribute value (fill, and stroke in Classic output).
    updateSvg(svg.replace(new RegExp(`"${escapeRegExp(fill)}"`, 'g'), `"${hex}"`));
  };

  const removeColor = (fill) => {
    updateSvg(svg.replace(new RegExp(`<path\\b[^>]*\\sfill="${escapeRegExp(fill)}"[^>]*?(?:/>|>\\s*</path>)`, 'g'), ''));
  };

  const restoreTrace = () => updateSvg(current?.traced || '');

  const clearAll = () => {
    traceSeq.current += 1;
    setSource(null);
    setResults({});
    setScores(null);
    setNotice(null);
    setError(null);
    setAutoPicking(false);
    setBatch([]);
    setBatchNotice(null);
  };

  const downloadSvg = () => {
    if (!outSvg) return;
    const url = URL.createObjectURL(new Blob([outSvg], { type: 'image/svg+xml' }));
    triggerDownload(url, `${stripExtension(source?.name)}.svg`);
    trackExport('vector', 'svg');
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const downloadPng = async () => {
    if (!svg) return;
    try {
      const img = await loadImage(previewUrl);
      const w = img.naturalWidth || 1024;
      const h = img.naturalHeight || 1024;
      const size = isPro ? pngSize : PNG_EXPORT_SIZE;
      const scale = size / Math.max(w, h);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
      if (!blob) {
        setError(`This browser can’t make a PNG ${size} px wide. Choose a smaller size.`);
        return;
      }
      const url = URL.createObjectURL(blob);
      triggerDownload(url, `${stripExtension(source?.name)}-${size}px.png`);
      trackExport('vector', 'png');
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError('Could not render this SVG to PNG. Check the SVG code or restore the trace.');
    }
  };

  const choosePngSize = (option) => {
    if (option.pro && !isPro) {
      showHint('vector-png');
      return;
    }
    setPngSize(option.px);
  };

  const downloadLayers = async () => {
    if (!isPro) {
      showHint('vector-layers');
      return;
    }
    if (!svg || layersBusy) return;
    setLayersBusy(true);
    try {
      const base = stripExtension(source?.name);
      const layers = splitColourLayers(svg, palette);
      const entries = [
        { name: `${base}-all-colours.svg`, blob: new Blob([outSvg], { type: 'image/svg+xml' }) },
        ...layers.map((l, i) => ({
          name: `${base}-layer-${String(i + 1).padStart(2, '0')}-${l.hex.slice(1)}.svg`,
          blob: new Blob([finish(l.svg)], { type: 'image/svg+xml' })
        }))
      ];
      const createZipArchive = await loadZip();
      const zip = await createZipArchive(entries);
      const url = URL.createObjectURL(zip);
      triggerDownload(url, `${base}-colour-layers.zip`);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      trackExport('vector', 'zip');
      setNotice(`Colour layers downloaded: ${layers.length} SVGs plus the full image, in one ZIP.`);
    } catch (err) {
      setError(err?.message || 'Could not build the colour layers.');
    } finally {
      setLayersBusy(false);
    }
  };

  // Trace every image in the batch with the current engine, style and sliders, one ZIP of SVGs.
  const traceBatch = async () => {
    if (!isPro) {
      showHint('vector-batch');
      return;
    }
    if (batchProgress || batch.length < 2) return;
    setBatchNotice(null);
    const entries = [];
    const failed = [];
    const seen = new Map();
    try {
      for (let i = 0; i < batch.length; i += 1) {
        const file = batch[i];
        setBatchProgress({ done: i, total: batch.length });
        // Let the progress paint before the tracer takes the main thread.
        await new Promise((r) => window.setTimeout(r, 30));
        try {
          if (file.size > MAX_FILE_BYTES) throw new Error('too large');
          const dataUrl = isSvgFile(file) ? await rasterizeSvg(file) : await readAsDataUrl(file);
          const out = finish(await runEngine(engine, dataUrl, style, cfg));
          entries.push({ name: uniqueName(seen, stripExtension(file.name), 'svg'), blob: new Blob([out], { type: 'image/svg+xml' }) });
        } catch {
          failed.push(file.name);
        }
      }
      if (!entries.length) {
        setBatchNotice({ tone: 'error', text: 'None of these images could be traced.' });
        return;
      }
      const createZipArchive = await loadZip();
      const zip = await createZipArchive(entries);
      const url = URL.createObjectURL(zip);
      triggerDownload(url, `rynell-vectors-${entries.length}.zip`);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      trackExport('vector', 'zip');
      setBatchNotice({
        tone: failed.length ? 'warn' : 'ok',
        text: `ZIP downloaded · ${entries.length} SVG${entries.length > 1 ? 's' : ''} · ${formatBytes(zip.size)}${failed.length ? ` · couldn’t trace ${failed.join(', ')}` : ''}`
      });
    } catch (err) {
      setBatchNotice({ tone: 'error', text: `ZIP export failed: ${err?.message || 'Unknown error'}` });
    } finally {
      setBatchProgress(null);
    }
  };

  const toggleOutline = () => {
    if (!isPro) {
      showHint('vector-outline');
      return;
    }
    setOutline((v) => !v);
  };

  const toggleSmaller = () => {
    if (!isPro) {
      showHint('vector-smaller');
      return;
    }
    setSmaller((v) => !v);
  };

  const copySvg = async () => {
    if (!outSvg) return;
    try {
      await navigator.clipboard.writeText(outSvg);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Your browser blocked copying. Use Download instead.');
    }
  };

  const handlePaste = (e) => {
    if (e.target?.tagName === 'INPUT' || e.target?.tagName === 'TEXTAREA') return;
    const file = [...(e.clipboardData?.files || [])].find((f) => f.type.startsWith('image/'));
    if (file) {
      e.preventDefault();
      loadFiles([file]);
    }
  };

  // C flips engines while comparing, so the two results can be judged back to back.
  useEffect(() => {
    if (view !== 'compare' || !source) return undefined;
    const onKey = (e) => {
      if (e.key !== 'c' && e.key !== 'C') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) || e.target?.isContentEditable) return;
      setEngine((prev) => (prev === 'sharp' ? 'classic' : 'sharp'));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view, source]);

  // Keep the zoomed preview centred when the zoom or the vector changes.
  useEffect(() => {
    const el = stageRef.current;
    if (!el || view !== 'vector') return;
    requestAnimationFrame(() => {
      el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
      el.scrollTop = (el.scrollHeight - el.clientHeight) / 2;
    });
  }, [zoom, previewUrl, view]);

  const canPan = view === 'vector' && zoom > 1 && Boolean(previewUrl);
  const onPanStart = (e) => {
    if (!canPan || e.button !== 0) return;
    const el = stageRef.current;
    panRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop };
    el.setPointerCapture(e.pointerId);
    setIsPanning(true);
  };
  const onPanMove = (e) => {
    const p = panRef.current;
    if (!p || p.id !== e.pointerId) return;
    stageRef.current.scrollLeft = p.left - (e.clientX - p.x);
    stageRef.current.scrollTop = p.top - (e.clientY - p.y);
  };
  const onPanEnd = () => {
    panRef.current = null;
    setIsPanning(false);
  };

  const stepZoom = (delta) => setZoom((z) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Number((z + delta).toFixed(2)))));

  const sliders = engine === 'sharp' ? SHARP_SLIDERS : CLASSIC_SLIDERS;
  const traceError = !busy ? current?.error : null;
  const status = !source
    ? 'Waiting for an image'
    : autoPicking
      ? 'Auto-picking…'
      : busy
        ? 'Tracing…'
        : traceError
          ? 'Trace failed'
          : `${ENGINE_LABEL[engine]} · ${pathCount} ${pathCount === 1 ? 'path' : 'paths'} · ${formatBytes(svgBytes)}`;

  return (
    <section
      id="vector"
      className={`vector-section bg-halftone ${isDragging ? 'drag-active' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDragging) setIsDragging(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        if (!e.currentTarget.contains(e.relatedTarget)) setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        loadFiles(e.dataTransfer?.files);
      }}
      onPaste={handlePaste}
    >
      <div className="container vt-container">
        <header className="vt-header">
          <div>
            <div className="section-label">VECTOR</div>
            <h2 className="vt-title comic-text">TRACE TO VECTOR.</h2>
            <p className="vt-intro">
              Turn a logo, icon or drawing into a clean SVG that stays sharp at any size. Every shape becomes a real path: tune the trace, recolour it, edit the code, download.
            </p>
          </div>
          <div className="vt-local-badge" aria-label="Runs in your browser">
            <i className="ph ph-shield-check" aria-hidden="true" />
            <span>Runs in your browser</span>
          </div>
        </header>

        <div className="vt-workbench">
          <div className="vt-topbar">
            <div className="vt-view-tabs" role="tablist" aria-label="Preview">
              {VIEWS.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  role="tab"
                  aria-selected={view === v.id}
                  className={`vt-view-tab ${view === v.id ? 'active' : ''}`}
                  onClick={() => setView(v.id)}
                >
                  {v.label}
                </button>
              ))}
            </div>
            <div className="vt-status" aria-live="polite">
              <span className={`vt-dot ${busy || autoPicking ? 'busy' : ''}`} />
              <span>{status}</span>
            </div>
          </div>

          {(error || traceError) && (
            <div className="vt-error" role="alert">
              <span>{error || traceError}</span>
              {error && <button type="button" onClick={() => setError(null)} aria-label="Dismiss error">×</button>}
            </div>
          )}

          <div className="vt-drop-shell">
            <div
              className={`vt-dropzone ${!source ? 'is-empty' : ''} ${isDragging ? 'active' : ''}`}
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
                accept="image/png,image/jpeg,image/webp,image/gif,image/bmp,image/avif,image/svg+xml,.svg"
                style={{ display: 'none' }}
                onChange={(e) => {
                  loadFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <div className="vt-drop-icon">
                <i className="ph ph-bezier-curve" aria-hidden="true" />
              </div>
              <div className="vt-drop-copy">
                {source ? (
                  <>
                    <strong>{source.name}</strong>
                    <span>
                      {source.width}×{source.height} px · {formatBytes(source.bytes)}
                      {source.fromSvg ? ' · drawn as pixels, then traced' : ''}
                      {!source.fromSvg && Math.min(source.width, source.height) < 600 ? ' · small image: fine details may merge or wobble' : ''}
                    </span>
                  </>
                ) : (
                  <>
                    <strong>Drop a PNG, JPG, WebP or SVG here</strong>
                    <span>Or paste an image anywhere in this section. Sharp images around 1000–2000 px with flat colours trace cleanest.</span>
                  </>
                )}
              </div>
              <span className="vt-drop-cta">{source ? 'Choose another' : 'Choose image'}</span>
            </div>

            <div className="vt-sample-bar">
              <span>Try a sample:</span>
              <button type="button" className="vt-pill" onClick={() => loadSample('logo')}>Bolt logo</button>
              <button type="button" className="vt-pill" onClick={() => loadSample('photo')}>Portrait photo</button>
              {source && <button type="button" className="vt-pill vt-pill-quiet" onClick={clearAll}>Start over</button>}
            </div>
          </div>

          <div className="vt-panel-grid">
            <div className="vt-controls">
              <div className="vt-group">
                <div className="vt-group-head"><span>Engine</span></div>
                <div className="vt-engine-grid">
                  {ENGINES.map((e) => (
                    <button
                      key={e.id}
                      type="button"
                      className={`vt-style-btn ${engine === e.id ? 'active' : ''}`}
                      aria-pressed={engine === e.id}
                      onClick={() => setEngine(e.id)}
                    >
                      <strong>
                        {e.label}
                        {scores?.[e.id] && <em className="vt-score">{Math.round(scores[e.id].score * 100)}%</em>}
                      </strong>
                      <small>{e.desc}</small>
                    </button>
                  ))}
                </div>
                <button type="button" className="vt-autopick" onClick={autoPick} disabled={!source || autoPicking}>
                  <i className="ph ph-magic-wand" aria-hidden="true" />
                  {autoPicking ? 'Comparing engines…' : 'Auto-pick best engine'}
                </button>
                <p className="vt-note">{notice || 'Traces with both engines, scores each against your image for accuracy and file size, and keeps the winner.'}</p>
              </div>

              <div className="vt-group">
                <div className="vt-group-head"><span>Style</span></div>
                <div className="vt-style-grid">
                  {STYLES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className={`vt-style-btn ${style === s.id ? 'active' : ''}`}
                      aria-pressed={style === s.id}
                      onClick={() => chooseStyle(s.id)}
                    >
                      <strong>{s.label}</strong>
                      <small>{s.desc}</small>
                    </button>
                  ))}
                </div>
              </div>

              <div className="vt-group">
                <div className="vt-group-head">
                  <span>Fine-tune · {ENGINE_LABEL[engine]}</span>
                  <button type="button" className="vt-link" onClick={resetSettings}>Reset</button>
                </div>
                {sliders.map((sl) => {
                  const lockedLabel = sl.locked?.(style, cfg);
                  const value = cfg[sl.key];
                  return (
                    <label key={sl.key} className={`vt-range ${lockedLabel ? 'disabled' : ''}`}>
                      <span>{sl.label} <b>{lockedLabel || (sl.fmt ? sl.fmt(value) : value)}</b></span>
                      <input
                        type="range"
                        min={sl.min}
                        max={sl.max}
                        step={sl.step}
                        value={value}
                        disabled={Boolean(lockedLabel)}
                        onChange={(e) => setSetting(sl.key, Number(e.target.value))}
                      />
                      {sl.ends && <small className="vt-range-ends"><span>{sl.ends[0]}</span><span>{sl.ends[1]}</span></small>}
                    </label>
                  );
                })}
                {engine === 'classic' && (
                  <label className="vt-check">
                    <input type="checkbox" checked={classicCfg.sharpCorners} onChange={(e) => setSetting('sharpCorners', e.target.checked)} />
                    <span>Keep corners sharp</span>
                  </label>
                )}
              </div>

              {palette.length > 0 && (
                <div className="vt-group">
                  <div className="vt-group-head">
                    <span>Colours ({palette.length})</span>
                    {isEdited && <button type="button" className="vt-link" onClick={restoreTrace}>Restore trace</button>}
                  </div>
                  <p className="vt-note">Click a swatch to recolour that layer. Remove a layer to drop it, for example a background.</p>
                  <ul className="vt-palette">
                    {palette.slice(0, 32).map((c) => (
                      <li key={c.fill} className="vt-swatch-row">
                        <label className="vt-swatch" style={{ background: c.hex }} title={`Recolour ${c.hex}`}>
                          <input type="color" value={c.hex} onChange={(e) => recolor(c.fill, e.target.value)} aria-label={`Recolour ${c.hex}`} />
                        </label>
                        <span className="vt-swatch-hex">{c.hex.toUpperCase()}</span>
                        <span className="vt-swatch-count">{c.paths} {c.paths === 1 ? 'path' : 'paths'}</span>
                        <button type="button" className="vt-swatch-remove" onClick={() => removeColor(c.fill)} aria-label={`Remove ${c.hex} layer`} title="Remove this colour">
                          <i className="ph ph-trash" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                  {palette.length > 32 && <p className="vt-note">Showing the first 32 colours.</p>}
                </div>
              )}

              {svg && (
                <div className="vt-group">
                  <div className="vt-group-head">
                    <span>Finish</span>
                  </div>
                  <label className={`vt-check ${locked}`}>
                    <input type="checkbox" checked={outlineOn} onChange={toggleOutline} />
                    <span>Outline mode {!isPro && <ProBadge className="tiny" />}</span>
                  </label>
                  {outlineOn ? (
                    <div className="vt-finish-opts">
                      <label className="vt-range">
                        <span>Line width <b>{outlineWidth}</b></span>
                        <input type="range" min={OUTLINE_WIDTH.min} max={OUTLINE_WIDTH.max} step={OUTLINE_WIDTH.step} value={outlineWidth} onChange={(e) => setOutlineWidth(Number(e.target.value))} />
                        <small className="vt-range-ends"><span>Hairline</span><span>Bold</span></small>
                      </label>
                      <div className="vt-inline-pills" role="group" aria-label="Line colour">
                        {OUTLINE_COLOURS.map((c) => (
                          <button key={c.id} type="button" className={`vt-chip ${outlineColour === c.id ? 'active' : ''}`} aria-pressed={outlineColour === c.id} onClick={() => setOutlineColour(c.id)}>
                            {c.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p className="vt-note">Strokes only, no fills. For cutters, plotters and line art.</p>
                  )}
                  <ProHint feature="vector-outline" hint={hint} />
                  <label className={`vt-check ${locked}`}>
                    <input type="checkbox" checked={smallerOn} onChange={toggleSmaller} />
                    <span>Smaller SVG {!isPro && <ProBadge className="tiny" />}</span>
                  </label>
                  {smallerOn ? (
                    <div className="vt-finish-opts">
                      <label className="vt-range">
                        <span>Decimals <b>{precision}</b></span>
                        <input type="range" min={PRECISION.min} max={PRECISION.max} step={1} value={precision} onChange={(e) => setPrecision(Number(e.target.value))} />
                        <small className="vt-range-ends"><span>Smallest</span><span>Finest</span></small>
                      </label>
                      {smallerSaved && (
                        <p className="vt-note" role="status">
                          {formatBytes(smallerSaved.before)} → {formatBytes(svgBytes)}, {smallerSaved.before ? Math.round((smallerSaved.saved / smallerSaved.before) * 100) : 0}% smaller.
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="vt-note">Rounds the numbers, merges same-colour shapes and drops extra markup.</p>
                  )}
                  <ProHint feature="vector-smaller" hint={hint} />
                </div>
              )}
            </div>

            <div className="vt-preview">
              <div className="vt-stats">
                <div className="vt-stat">
                  <span>Original</span>
                  <strong>{source ? formatBytes(source.bytes) : '—'}</strong>
                </div>
                <div className="vt-stat">
                  <span>SVG{isEdited ? ' (edited)' : ''}</span>
                  <strong>{svg ? formatBytes(svgBytes) : '—'}</strong>
                </div>
                <div className="vt-stat highlight">
                  <span>Paths</span>
                  <strong>{svg ? pathCount.toLocaleString() : '—'}</strong>
                </div>
              </div>

              {svg && view !== 'code' && (
                <div className="vt-preview-tools">
                  <div className="vt-inline-pills" role="group" aria-label="Background">
                    {BACKDROPS.map((b) => (
                      <button key={b.id} type="button" className={`vt-chip ${backdrop === b.id ? 'active' : ''}`} aria-pressed={backdrop === b.id} onClick={() => setBackdrop(b.id)}>
                        {b.label}
                      </button>
                    ))}
                  </div>
                  {view === 'vector' && (
                    <div className="vt-zoom" role="group" aria-label="Zoom">
                      <button type="button" onClick={() => stepZoom(-0.25)} disabled={zoom <= ZOOM_MIN} aria-label="Zoom out"><i className="ph ph-minus" aria-hidden="true" /></button>
                      <span>{Math.round(zoom * 100)}%</span>
                      <button type="button" onClick={() => stepZoom(0.25)} disabled={zoom >= ZOOM_MAX} aria-label="Zoom in"><i className="ph ph-plus" aria-hidden="true" /></button>
                      <button type="button" onClick={() => setZoom(1)} disabled={zoom === 1} aria-label="Reset zoom"><i className="ph ph-arrow-counter-clockwise" aria-hidden="true" /></button>
                    </div>
                  )}
                  {view === 'compare' && (
                    <div className="vt-inline-pills" role="group" aria-label="Engine">
                      {ENGINES.map((e) => (
                        <button key={e.id} type="button" className={`vt-chip ${engine === e.id ? 'active' : ''}`} aria-pressed={engine === e.id} onClick={() => setEngine(e.id)}>
                          {e.label}{scores?.[e.id] ? ` · ${Math.round(scores[e.id].score * 100)}%` : ''}
                        </button>
                      ))}
                      <span className="vt-kbd-hint">Press <kbd>C</kbd> to flip</span>
                    </div>
                  )}
                </div>
              )}

              <div
                ref={stageRef}
                className={`vt-stage backdrop-${backdrop} ${view === 'code' ? 'code' : ''} ${view === 'vector' && previewUrl && !renderFailed ? 'vector-view' : ''} ${zoom > 1 ? 'zoomed' : ''} ${canPan ? (isPanning ? 'panning' : 'pannable') : ''}`}
                onPointerDown={onPanStart}
                onPointerMove={onPanMove}
                onPointerUp={onPanEnd}
                onPointerCancel={onPanEnd}
              >
                {!source ? (
                  <div className="vt-placeholder">
                    <i className="ph ph-bezier-curve" aria-hidden="true" />
                    <h3>Drop an image or try a sample</h3>
                    <p>Your SVG appears here. Change the engine, style or sliders and it traces again straight away.</p>
                  </div>
                ) : view === 'original' ? (
                  <img className="vt-image" src={source.dataUrl} alt="Original image" />
                ) : !svg ? (
                  <div className="vt-placeholder">
                    {traceError ? (
                      <>
                        <i className="ph ph-warning" aria-hidden="true" />
                        <h3>No vector for these settings</h3>
                        <p>Try another style or engine.</p>
                      </>
                    ) : (
                      <>
                        <div className="vt-spinner" />
                        <h3>Tracing…</h3>
                      </>
                    )}
                  </div>
                ) : view === 'code' ? (
                  <textarea
                    className="vt-code"
                    value={svg}
                    spellCheck={false}
                    onChange={(e) => updateSvg(e.target.value)}
                    aria-label="SVG code. Edit it and the preview updates."
                  />
                ) : view === 'compare' ? (
                  <div className="vt-slider-wrap">
                    <BeforeAfterSlider
                      beforeImage={source.dataUrl}
                      afterImage={previewUrl}
                      beforeLabel="Original"
                      afterLabel={ENGINE_LABEL[engine]}
                      bgGrid={backdrop}
                    />
                  </div>
                ) : renderFailed ? (
                  <div className="vt-placeholder">
                    <i className="ph ph-warning" aria-hidden="true" />
                    <h3>This SVG code does not render</h3>
                    <p>Fix it in SVG code, or restore the trace.</p>
                    <button type="button" className="vt-pill" onClick={restoreTrace}>Restore trace</button>
                  </div>
                ) : (
                  <div className="vt-zoom-surface" style={{ width: `${Math.max(zoom, 1) * 100}%`, height: `${Math.max(zoom, 1) * 100}%` }}>
                    <img
                      className="vt-image fill"
                      src={previewUrl}
                      alt="Traced vector"
                      draggable="false"
                      onError={() => setRenderFailed(true)}
                      style={{ width: `${Math.min(zoom, 1) * 100}%`, height: `${Math.min(zoom, 1) * 100}%` }}
                    />
                  </div>
                )}
                {(busy || autoPicking) && svg && view !== 'code' && <div className="vt-busy-veil"><div className="vt-spinner" /></div>}
              </div>

              {view === 'code' && svg && (
                <p className="vt-note">Edit the markup and every view updates.{finishOn && ' This is the trace before Finish: outline and size savings apply to the preview and every download.'} {isEdited && <button type="button" className="vt-link" onClick={restoreTrace}>Restore trace</button>}</p>
              )}

              <div className="vt-actions">
                <button type="button" className="vt-btn secondary" onClick={copySvg} disabled={!svg || busy}>
                  {copied ? 'Copied SVG' : 'Copy SVG code'}
                </button>
                <button type="button" className="vt-btn secondary" onClick={downloadPng} disabled={!svg || busy}>
                  Download PNG · {isPro ? pngSize : PNG_EXPORT_SIZE} px
                </button>
                <button type="button" className="vt-btn primary" onClick={downloadSvg} disabled={!svg || busy}>
                  {outSvg ? `Download .SVG (${formatBytes(svgBytes)})` : 'Download SVG'}
                </button>
              </div>
              {svg && (
                <div className="vt-export-extras">
                  <div className="vt-inline-pills" role="group" aria-label="PNG size">
                    <span className="vt-extras-label">PNG size, px</span>
                    {PNG_SIZES.map((o) => {
                      const active = (isPro ? pngSize : PNG_EXPORT_SIZE) === o.px;
                      return (
                        <button key={o.px} type="button" className={`vt-chip ${active ? 'active' : ''} ${o.pro ? locked : ''}`} aria-pressed={active} onClick={() => choosePngSize(o)}>
                          {o.px} {o.pro && !isPro && <ProBadge className="tiny" />}
                        </button>
                      );
                    })}
                  </div>
                  <button type="button" className={`vt-btn secondary vt-layers-btn ${locked}`} onClick={downloadLayers} disabled={busy || layersBusy || palette.length < 1}>
                    {layersBusy ? 'Building layers…' : <>Colour layers (ZIP) {!isPro && <ProBadge className="tiny" />}</>}
                  </button>
                  <ProHint feature="vector-png" hint={hint} />
                  <ProHint feature="vector-layers" hint={hint} />
                </div>
              )}

              {batch.length > 1 && (
                <div className="vt-batch" role="group" aria-label="All dropped images">
                  <div className="vt-batch-copy">
                    <strong>{batch.length} images dropped</strong>
                    <span>
                      {isPro
                        ? `Trace all ${batch.length} with ${ENGINE_LABEL[engine]}, this style and these sliders, in one ZIP. Colour edits apply only to the preview.`
                        : `The preview traces the first one, free as always. Pro traces all ${batch.length} at once, in one ZIP.`}
                    </span>
                  </div>
                  <button type="button" className={`vt-btn secondary vt-batch-btn ${locked}`} onClick={traceBatch} disabled={Boolean(batchProgress) || autoPicking}>
                    {batchProgress
                      ? `Tracing ${batchProgress.done + 1} of ${batchProgress.total}…`
                      : <>Trace all {batch.length} (ZIP) {!isPro && <ProBadge className="tiny" />}</>}
                  </button>
                  <ProHint feature="vector-batch" hint={hint} />
                  {batchNotice && <p className={`vt-batch-notice ${batchNotice.tone}`} role="status">{batchNotice.text}</p>}
                </div>
              )}
              {svg && <PostExportLine tool="vector" className="vt-tip-line" />}
            </div>
          </div>
        </div>
      </div>

      <style>{`
        .vector-section {
          position: relative;
          padding: 6.5rem 0 5.5rem;
          background: var(--bg-primary);
          color: var(--text-primary);
          scroll-margin-top: 80px;
          --vt-surface: #070C17;
          --vt-surface-soft: #0C1324;
          --vt-border: rgba(255, 255, 255, 0.14);
          --vt-text: #FFFFFF;
          --vt-muted: rgba(255, 255, 255, 0.7);
          --vt-green: #00E676;
          --vt-cyan: #00E5FF;
        }
        body.light-theme .vector-section {
          --vt-surface: #FFFFFF;
          --vt-surface-soft: #F3F5F8;
          --vt-border: rgba(0, 0, 0, 0.16);
          --vt-text: #0A0D14;
          --vt-muted: rgba(10, 13, 20, 0.7);
          --vt-green: #0B875B;
          --vt-cyan: #0057D9;
        }
        .vector-section.drag-active::after {
          content: 'DROP IMAGE TO TRACE';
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
        .vt-container { position: relative; z-index: 1; }
        .vt-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-end;
          flex-wrap: wrap;
          gap: 1.5rem;
          margin-bottom: 2rem;
        }
        .vt-title {
          margin: 1rem 0 .65rem;
          font-family: var(--font-heading);
          font-size: clamp(2.8rem, 6vw, 5.2rem);
          line-height: .88;
          letter-spacing: 2px;
          transform: skewX(-8deg);
        }
        .vt-intro { margin: 0; max-width: 640px; color: var(--text-secondary); font-size: 1rem; line-height: 1.55; }
        .vt-local-badge {
          display: inline-flex;
          align-items: center;
          gap: .45rem;
          padding: .55rem 1rem;
          border: 2px solid var(--vt-green);
          color: var(--vt-green);
          background: color-mix(in srgb, var(--vt-green) 10%, transparent);
          font: 700 .85rem var(--font-body);
          box-shadow: 4px 4px 0 #000;
        }

        .vt-workbench {
          border: 3px solid var(--vt-text);
          background: var(--vt-surface);
          color: var(--vt-text);
          box-shadow: 12px 12px 0 var(--secondary-blue);
        }
        .vt-topbar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: .8rem;
          padding: .8rem 1.2rem;
          border-bottom: 2px solid var(--vt-border);
          background: var(--vt-surface-soft);
        }
        .vt-view-tabs { display: flex; flex-wrap: wrap; gap: .45rem; }
        .vt-view-tab {
          padding: .52rem 1.1rem;
          border: 2px solid var(--vt-border);
          background: transparent;
          color: var(--vt-text);
          font: 700 .9rem var(--font-body);
          cursor: pointer;
          transition: all .15s ease;
        }
        .vt-view-tab:hover { border-color: var(--primary-orange); }
        .vt-view-tab.active {
          border-color: #000;
          background: var(--primary-orange);
          color: #000;
          box-shadow: 3px 3px 0 var(--secondary-blue);
        }
        .vt-status { display: flex; align-items: center; gap: .5rem; font: 600 .8rem var(--font-body); color: var(--vt-muted); }
        .vt-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--vt-green); }
        .vt-dot.busy { background: var(--primary-orange); animation: vtPulse .8s ease-in-out infinite alternate; }
        @keyframes vtPulse { to { opacity: .3; } }
        .vt-error {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: .7rem 1.2rem;
          background: rgba(255, 77, 79, 0.14);
          border-bottom: 1px solid #FF4D4F;
          color: #FF7875;
          font: 600 .85rem var(--font-body);
        }
        .vt-error button { border: 0; background: none; color: inherit; font-size: 1.25rem; cursor: pointer; }

        .vt-drop-shell { padding: 1.15rem 1.25rem; border-bottom: 2px solid var(--vt-border); }
        .vt-dropzone {
          display: grid;
          grid-template-columns: auto 1fr auto;
          align-items: center;
          gap: 1rem;
          padding: 1rem 1.15rem;
          border: 2px dashed var(--vt-border);
          background: var(--vt-surface-soft);
          cursor: pointer;
          transition: all .18s ease;
        }
        .vt-dropzone.is-empty { border-color: var(--primary-orange); }
        .vt-dropzone:hover, .vt-dropzone:focus-visible, .vt-dropzone.active { border-color: var(--primary-orange); outline: none; }
        .vt-drop-icon {
          width: 44px;
          height: 44px;
          display: grid;
          place-items: center;
          border: 2px solid var(--vt-text);
          color: var(--primary-orange);
          font-size: 1.45rem;
          box-shadow: 3px 3px 0 var(--primary-orange);
        }
        .vt-drop-copy { min-width: 0; }
        .vt-drop-copy strong { display: block; font: 700 .98rem var(--font-body); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .vt-drop-copy span { display: block; margin-top: .15rem; font: .8rem var(--font-body); color: var(--vt-muted); }
        .vt-drop-cta {
          padding: .5rem .95rem;
          border: 2px solid #000;
          background: var(--primary-orange);
          color: #000;
          font: 700 .84rem var(--font-body);
          white-space: nowrap;
        }
        .vt-sample-bar {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: .5rem;
          margin-top: .75rem;
          font: 600 .78rem var(--font-body);
          color: var(--vt-muted);
        }
        .vt-pill {
          padding: .3rem .7rem;
          border: 1px solid var(--vt-border);
          background: transparent;
          color: var(--vt-text);
          font: 600 .76rem var(--font-body);
          cursor: pointer;
        }
        .vt-pill:hover { border-color: var(--primary-orange); color: var(--primary-orange); }
        .vt-pill-quiet { margin-left: auto; color: var(--vt-muted); }

        .vt-panel-grid { display: grid; grid-template-columns: minmax(300px, 400px) minmax(0, 1fr); }
        .vt-controls {
          padding: 1.25rem;
          border-right: 2px solid var(--vt-border);
          display: flex;
          flex-direction: column;
          gap: 1.5rem;
        }
        .vt-preview { padding: 1.25rem; display: flex; flex-direction: column; gap: 1rem; min-width: 0; }
        .vt-group { display: flex; flex-direction: column; gap: .75rem; }
        .vt-group-head {
          display: flex;
          justify-content: space-between;
          align-items: center;
          font: 700 .85rem var(--font-body);
          color: var(--primary-orange);
        }
        .vt-link {
          border: 0;
          background: none;
          padding: 0;
          color: var(--vt-muted);
          font: 600 .78rem var(--font-body);
          text-decoration: underline;
          cursor: pointer;
        }
        .vt-link:hover { color: var(--vt-text); }
        .vt-note { margin: 0; font: .76rem/1.45 var(--font-body); color: var(--vt-muted); }

        .vt-engine-grid, .vt-style-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .45rem; }
        .vt-style-btn {
          text-align: left;
          padding: .6rem .75rem;
          border: 1px solid var(--vt-border);
          background: var(--vt-surface-soft);
          color: var(--vt-text);
          cursor: pointer;
          transition: all .15s ease;
        }
        .vt-style-btn strong { display: flex; justify-content: space-between; gap: .4rem; font: 700 .9rem var(--font-body); }
        .vt-style-btn small { display: block; font: .72rem/1.35 var(--font-body); color: var(--vt-muted); }
        .vt-style-btn:hover { border-color: var(--primary-orange); }
        .vt-style-btn.active {
          border-color: var(--primary-orange);
          background: color-mix(in srgb, var(--primary-orange) 14%, var(--vt-surface-soft));
          box-shadow: 3px 3px 0 var(--primary-orange);
        }
        .vt-score { font-style: normal; color: var(--vt-green); }
        .vt-autopick {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: .5rem;
          min-height: 40px;
          border: 2px solid var(--vt-cyan);
          background: transparent;
          color: var(--vt-cyan);
          font: 700 .86rem var(--font-body);
          cursor: pointer;
        }
        .vt-autopick:hover:not(:disabled) { background: var(--vt-cyan); color: #000; }
        .vt-autopick:disabled { opacity: .45; cursor: not-allowed; }

        .vt-range { display: flex; flex-direction: column; gap: .3rem; font: 600 .8rem var(--font-body); }
        .vt-range > span { display: flex; justify-content: space-between; gap: .5rem; }
        .vt-range b { color: var(--vt-muted); font-weight: 600; }
        .vt-range input { width: 100%; accent-color: var(--primary-orange); }
        .vt-range.disabled { opacity: .5; }
        .vt-range-ends { display: flex; justify-content: space-between; font: .7rem var(--font-body); color: var(--vt-muted); }
        .vt-check { display: inline-flex; align-items: center; gap: .5rem; font: 600 .8rem var(--font-body); cursor: pointer; }
        .vt-check input { accent-color: var(--primary-orange); width: 16px; height: 16px; }
        .vt-check span { display: inline-flex; align-items: center; gap: .4rem; }
        .vt-finish-opts { display: flex; flex-direction: column; gap: .75rem; padding: 0 0 .25rem 1.5rem; }

        .vt-palette { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: .35rem; max-height: 300px; overflow-y: auto; }
        .vt-swatch-row {
          display: grid;
          grid-template-columns: auto 1fr auto auto;
          align-items: center;
          gap: .6rem;
          padding: .35rem .5rem;
          border: 1px solid var(--vt-border);
          background: var(--vt-surface-soft);
        }
        .vt-swatch {
          position: relative;
          width: 28px;
          height: 28px;
          border: 2px solid var(--vt-text);
          box-shadow: 2px 2px 0 var(--primary-orange);
          cursor: pointer;
        }
        .vt-swatch input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
        .vt-swatch:focus-within { outline: 2px solid var(--vt-cyan); outline-offset: 2px; }
        .vt-swatch-hex { font: 600 .8rem ui-monospace, SFMono-Regular, Menlo, monospace; }
        .vt-swatch-count { font: .72rem var(--font-body); color: var(--vt-muted); }
        .vt-swatch-remove {
          width: 28px;
          height: 28px;
          display: grid;
          place-items: center;
          border: 1px solid var(--vt-border);
          background: transparent;
          color: var(--vt-text);
          cursor: pointer;
        }
        .vt-swatch-remove:hover { background: #FF4D4F; border-color: #FF4D4F; color: #000; }

        .vt-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .6rem; }
        .vt-stat { padding: .65rem .8rem; border: 1px solid var(--vt-border); background: var(--vt-surface-soft); }
        .vt-stat span { display: block; font: 600 .74rem var(--font-body); color: var(--vt-muted); }
        .vt-stat strong { display: block; margin-top: .15rem; font: 700 1.02rem var(--font-body); }
        .vt-stat.highlight strong { color: var(--vt-green); }

        .vt-preview-tools { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: .6rem; }
        .vt-inline-pills { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem; }
        .vt-chip {
          padding: .35rem .7rem;
          border: 1px solid var(--vt-border);
          background: var(--vt-surface-soft);
          color: var(--vt-text);
          font: 600 .78rem var(--font-body);
          cursor: pointer;
        }
        .vt-chip.active { border-color: var(--primary-orange); background: var(--primary-orange); color: #000; }
        .vt-kbd-hint { font: .74rem var(--font-body); color: var(--vt-muted); }
        .vt-kbd-hint kbd { padding: 0 .35rem; border: 1px solid var(--vt-border); font: 700 .72rem ui-monospace, monospace; color: var(--vt-text); }
        .vt-zoom { display: inline-flex; align-items: center; border: 1px solid var(--vt-border); background: var(--vt-surface-soft); }
        .vt-zoom span { min-width: 3.4rem; text-align: center; font: 600 .76rem ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--vt-muted); }
        .vt-zoom button {
          width: 32px;
          height: 30px;
          display: grid;
          place-items: center;
          border: 0;
          background: transparent;
          color: var(--vt-text);
          cursor: pointer;
        }
        .vt-zoom button:hover:not(:disabled) { background: var(--primary-orange); color: #000; }
        .vt-zoom button:disabled { opacity: .35; cursor: not-allowed; }

        .vt-stage {
          position: relative;
          height: 480px;
          display: grid;
          place-items: center;
          padding: 1rem;
          border: 1px solid var(--vt-border);
          background: var(--vt-surface-soft);
          overflow: hidden;
        }
        .vt-stage.vector-view { display: block; padding: 0; }
        .vt-stage.vector-view.zoomed { overflow: auto; }
        .vt-stage.pannable { cursor: grab; }
        .vt-stage.panning { cursor: grabbing; user-select: none; }
        .vt-stage.backdrop-checker {
          background-color: #fff;
          background-image:
            linear-gradient(45deg, #d9dce1 25%, transparent 25%),
            linear-gradient(-45deg, #d9dce1 25%, transparent 25%),
            linear-gradient(45deg, transparent 75%, #d9dce1 75%),
            linear-gradient(-45deg, transparent 75%, #d9dce1 75%);
          background-size: 20px 20px;
          background-position: 0 0, 0 10px, 10px -10px, -10px 0;
        }
        .vt-stage.backdrop-light { background: #FFFFFF; }
        .vt-stage.backdrop-dark { background: #05070D; }
        .vt-stage.code { background: var(--vt-surface-soft); padding: 0; display: block; }
        .vt-stage .vt-placeholder { background: var(--vt-surface); border: 1px solid var(--vt-border); }
        .vt-zoom-surface { box-sizing: border-box; display: grid; grid-template: 100% / 100%; place-items: center; padding: 1rem; touch-action: none; }
        .vt-image { display: block; max-width: 100%; max-height: 446px; object-fit: contain; }
        .vt-image.fill { max-width: none; max-height: none; }
        .vt-slider-wrap { width: 100%; margin: 0 auto; }
        .vt-slider-wrap .slider-container { height: 446px; max-height: none; }
        .vt-code {
          display: block;
          width: 100%;
          height: 100%;
          margin: 0;
          padding: .9rem;
          border: 0;
          outline: none;
          resize: none;
          background: transparent;
          color: var(--vt-text);
          font: .74rem/1.5 ui-monospace, SFMono-Regular, Menlo, monospace;
          white-space: pre-wrap;
          word-break: break-all;
        }
        .vt-code:focus-visible { box-shadow: inset 0 0 0 2px var(--primary-orange); }
        .vt-placeholder { text-align: center; max-width: 400px; color: var(--vt-muted); padding: 1.5rem; }
        .vt-placeholder i { font-size: 2.8rem; color: var(--primary-orange); display: block; margin-bottom: .6rem; }
        .vt-placeholder h3 { margin: 0 0 .4rem; color: var(--vt-text); font: 700 1.05rem var(--font-body); }
        .vt-placeholder p { margin: 0 0 .6rem; font: .86rem/1.5 var(--font-body); }
        .vt-busy-veil { position: absolute; inset: 0; display: grid; place-items: center; background: rgba(0, 0, 0, 0.25); pointer-events: none; }
        .vt-spinner {
          width: 34px;
          height: 34px;
          margin: 0 auto .8rem;
          border: 3px solid var(--vt-border);
          border-top-color: var(--primary-orange);
          border-radius: 50%;
          animation: vtSpin .75s linear infinite;
        }
        @keyframes vtSpin { to { transform: rotate(360deg); } }

        .vt-actions { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: .65rem; }
        .vt-export-extras { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: .65rem 1rem; }
        .vt-export-extras .vt-chip { display: inline-flex; align-items: center; gap: .35rem; min-height: 32px; white-space: nowrap; }
        .vt-extras-label { align-self: center; margin-right: .2rem; font: 700 .78rem var(--font-body); color: var(--vt-muted); }
        .vt-layers-btn, .vt-batch-btn { display: inline-flex; align-items: center; justify-content: center; gap: .45rem; white-space: nowrap; }
        .vt-batch {
          display: grid;
          grid-template-columns: minmax(0, 1fr) auto;
          align-items: center;
          gap: .65rem 1rem;
          padding: .85rem 1rem;
          border: 2px dashed var(--vt-border);
        }
        .vt-batch-copy strong { display: block; font: 700 .9rem var(--font-body); }
        .vt-batch-copy span { display: block; margin-top: .15rem; font: .8rem/1.45 var(--font-body); color: var(--vt-muted); }
        .vt-batch-notice { grid-column: 1 / -1; margin: 0; font: 600 .8rem/1.45 var(--font-body); color: var(--vt-text); }
        .vt-batch-notice.ok { color: var(--vt-green); }
        .vt-btn {
          min-height: 44px;
          padding: .65rem 1.2rem;
          font: 700 .88rem var(--font-body);
          cursor: pointer;
          transition: transform .15s ease, box-shadow .15s ease;
        }
        .vt-btn.primary { border: 2px solid #000; background: var(--primary-orange); color: #000; box-shadow: 4px 4px 0 var(--secondary-blue); }
        .vt-btn.primary:hover:not(:disabled) { transform: translate(-2px, -2px); box-shadow: 6px 6px 0 var(--secondary-blue); }
        .vt-btn.secondary { border: 2px solid var(--vt-cyan); background: transparent; color: var(--vt-cyan); }
        .vt-btn.secondary:hover:not(:disabled) { background: var(--vt-cyan); color: #000; }
        .vt-btn:disabled { opacity: .45; cursor: not-allowed; box-shadow: none; }

        @media (prefers-reduced-motion: reduce) {
          .vt-dot.busy, .vt-spinner { animation: none; }
        }
        @media (max-width: 980px) {
          .vt-panel-grid { grid-template-columns: 1fr; }
          .vt-controls { border-right: 0; border-bottom: 2px solid var(--vt-border); }
        }
        @media (max-width: 640px) {
          .vt-batch { grid-template-columns: 1fr; }
          .vt-export-extras { flex-direction: column; align-items: stretch; }
          .vt-extras-label { flex-basis: 100%; }
          .vt-export-extras .vt-chip { flex: 1; justify-content: center; }
          .vt-batch-btn { white-space: normal; }
          .vt-dropzone { grid-template-columns: 1fr; text-align: center; justify-items: center; }
          .vt-drop-copy strong { white-space: normal; }
          .vt-stage { height: 360px; }
          .vt-image { max-height: 326px; }
          .vt-slider-wrap .slider-container { height: 326px; }
          .vt-pill-quiet { margin-left: 0; }
          .vt-actions .vt-btn { flex: 1 1 100%; }
        }
      `}</style>
    </section>
  );
};

export default VectorTool;
