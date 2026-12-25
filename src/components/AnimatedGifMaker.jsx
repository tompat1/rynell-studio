import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { encodeFramesToAnimatedGif } from '../utils/gifEncoder';
import { extractArchive } from '../utils/archiveExtractor';
import { BG_COLOR_MAP, DEMO_SEQUENCES, getDefaultFrames } from '../utils/gifSequencePresets';
import { trackExport, trackToolStart } from '../utils/analytics';
import PostExportLine from './PostExportLine';
import { usePro } from '../pro/ProContext';
import ProBadge from '../pro/ProBadge';
import ProHint, { useProHint } from '../pro/ProHint';
import { ensureBadgeFont } from '../pro/premiumFrames';
import { CAPTION_FONTS, CAPTION_MAX_LENGTH, CAPTION_POSITIONS, CAPTION_STYLES, drawCaption } from '../pro/captions';
import { pickVideoType, recordFrameSequence } from '../pro/animatedExport';
import { triggerBlobDownload } from '../utils/downloadHelper';
import { PHOTO_LOOKS, applyLookToImageData } from '../pro/photoLooks';
import {
  CROP_FOCUS,
  GIF_SIZE_TARGETS,
  MAX_VIDEO_FRAMES,
  VIDEO_FPS_OPTIONS,
  VIDEO_WIDTH_OPTIONS,
  canEncodeWebp,
  clipFrameCount,
  encodeAnimatedWebp,
  encodeApng,
  extractVideoFrames,
  fitGifToSize,
  isVideoFile,
  loadVideo
} from '../pro/gifExtras';

const MAX_FILE_SIZE_BYTES = 200 * 1024 * 1024; // 200MB

// Unique ids for frames added from files (a counter, so ids never collide within a session).
let frameSeq = 0;
const nextFrameId = () => `frame_${Date.now().toString(36)}_${(frameSeq++).toString(36)}`;

// Resolve true only if the browser can actually decode the image at this URL.
// Files that fail here (corrupt data, or formats like HEIC/PDF the browser can't
// render) would otherwise throw in canvas drawImage and take the page down.
const canDecodeImage = (url) => new Promise((resolve) => {
  const img = new Image();
  img.onload = () => resolve(true);
  img.onerror = () => resolve(false);
  img.src = url;
});

const AVATAR_CANVAS_PRESETS = [
  { label: '32×32 Pixel / Favicon', w: 32, h: 32 },
  { label: '48×48 Slack Emoji', w: 48, h: 48 },
  { label: '64×64 Discord Emoji', w: 64, h: 64 },
  { label: '80×80 Forum PFP', w: 80, h: 80 },
  { label: '100×100 Sticker / PFP', w: 100, h: 100 },
  { label: '128×128 Discord / Steam', w: 128, h: 128 },
  { label: '160×160 Web Avatar', w: 160, h: 160 },
  { label: '200×200 Square Avatar', w: 200, h: 200 },
  { label: '256×256 HD Nitro PFP', w: 256, h: 256 }
];

const STANDARD_CANVAS_PRESETS = [
  { label: '320×320 Mobile Drop', w: 320, h: 320 },
  { label: '480×480 Square', w: 480, h: 480 },
  { label: '500×500 Studio Drop', w: 500, h: 500 },
  { label: '600×600 Square', w: 600, h: 600 },
  { label: '800×800 HD Square', w: 800, h: 800 },
  { label: '1080×1080 Feed (1:1)', w: 1080, h: 1080 },
  { label: '1280×720 HD (16:9)', w: 1280, h: 720 },
  { label: '720×1280 Reel (9:16)', w: 720, h: 1280 }
];

// convertOnPage: false on pages without Convert, where "Send to Convert" would have nowhere to go.
const AnimatedGifMaker = ({ convertOnPage = true }) => {
  // Frame sequence state
  const [frames, setFrames] = useState(getDefaultFrames);
  const [globalDelayMs, setGlobalDelayMs] = useState(250);
  const [loopCount, setLoopCount] = useState(0); // 0 = infinite
  const [canvasSizeMode, setCanvasSizeMode] = useState('first'); // 'first' | 'max' | 'square' | 'custom'
  const [customWidth, setCustomWidth] = useState(600);
  const [customHeight, setCustomHeight] = useState(600);
  const [firstFrameDim, setFirstFrameDim] = useState({ width: 640, height: 640 });
  const [fitMode, setFitMode] = useState('contain'); // 'contain' | 'cover' | 'stretch'
  const [canvasBg, setCanvasBg] = useState('transparent'); // 'transparent' | 'black' | 'white' | 'orange'
  const [isPingPong, setIsPingPong] = useState(false);

  // Transitions state
  const [transitionType, setTransitionType] = useState('none'); // 'none' | 'crossfade' | 'slide-left' | 'slide-right' | 'slide-up' | 'fade-black' | 'zoom' | 'wipe-left'
  const [transitionSteps, setTransitionSteps] = useState(2); // 1 | 2 | 3 | 4
  const [transitionDelayMs, setTransitionDelayMs] = useState(70); // 40 | 70 | 100 | 140

  // Live Animation Player State
  const [isPlaying, setIsPlaying] = useState(true);
  const [currentFrameIndex, setCurrentFrameIndex] = useState(0);
  const [currentTweenStep, setCurrentTweenStep] = useState(0); // 0 = main frame, >0 = tween step
  const playerCanvasRef = useRef(null);
  const playTimerRef = useRef(null);
  const imageCacheRef = useRef(new Map());

  // Encoding & Results state
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState(0);
  const [outputGifUrl, setOutputGifUrl] = useState(null);
  const [outputGifBlob, setOutputGifBlob] = useState(null);
  const [outputStats, setOutputStats] = useState(null);
  const [readyTime, setReadyTime] = useState(null);
  const resultsRef = useRef(null);
  const [errorNotice, setErrorNotice] = useState(null);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [optimizationNotice, setOptimizationNotice] = useState(null);
  const [sentNotice, setSentNotice] = useState(false);
  const rawFramesRef = useRef([]);

  // ---- Pro: captions and video export ----
  const { isPro } = usePro();
  const { hint, showHint, locked } = useProHint('gif');
  const [captionText, setCaptionText] = useState('');
  const [captionPosition, setCaptionPosition] = useState('bottom');
  const [captionFont, setCaptionFont] = useState('anton');
  const [captionStyle, setCaptionStyle] = useState('light');
  const [captionFontTick, setCaptionFontTick] = useState(0); // bumps when a caption font finishes loading
  const [videoProgress, setVideoProgress] = useState(null); // null | 0–100 while recording
  const [videoNotice, setVideoNotice] = useState(null);
  const videoType = useMemo(() => pickVideoType(), []);
  // ---- Pro: video to GIF, look & crop, size limit, WebP / APNG ----
  const [videoClip, setVideoClip] = useState(null); // { url, video, duration, width, height, start, end, name }
  const [clipFps, setClipFps] = useState(10);
  const [clipWidth, setClipWidth] = useState(480);
  const [clipProgress, setClipProgress] = useState(null);
  const [importNotice, setImportNotice] = useState(null);
  const videoInputRef = useRef(null);
  const [lookId, setLookId] = useState('none');
  const [lookStrength, setLookStrength] = useState(100);
  const [lookTint, setLookTint] = useState('#FF6A00');
  const [cropZoom, setCropZoom] = useState(1);
  const [cropFocus, setCropFocus] = useState('center');
  const [fitTargetId, setFitTargetId] = useState('discord-emoji');
  const [fitCustomKb, setFitCustomKb] = useState(500);
  const [fitStatus, setFitStatus] = useState(null);
  const [fitNotice, setFitNotice] = useState(null);
  const [altExport, setAltExport] = useState(null); // { format, done, total } while encoding
  const [altNotice, setAltNotice] = useState(null);
  const rawDimsRef = useRef(null); // size of the frames in rawFramesRef (the GIF on screen may be a fitted, smaller one)
  // Like captions, these only apply with Pro.
  const activeLook = useMemo(
    () => (isPro && lookId !== 'none' ? { look: lookId, strength: lookStrength, tint: lookTint } : null),
    [isPro, lookId, lookStrength, lookTint]
  );
  const activeCrop = useMemo(() => {
    if (!isPro || (cropZoom <= 1 && cropFocus === 'center')) return null;
    const focus = CROP_FOCUS.find((f) => f.id === cropFocus) || CROP_FOCUS[0];
    return { zoom: cropZoom, x: focus.x, y: focus.y };
  }, [isPro, cropZoom, cropFocus]);
  // Captions only apply with Pro; free users see the control, which opens the Pro panel.
  const activeCaption = useMemo(
    () => (isPro && captionText.trim()
      ? { text: captionText.trim(), position: captionPosition, fontId: captionFont, styleId: captionStyle }
      : null),
    [isPro, captionText, captionPosition, captionFont, captionStyle]
  );
  useEffect(() => {
    if (!activeCaption) return undefined;
    let live = true;
    ensureBadgeFont(activeCaption.fontId).then(() => { if (live) setCaptionFontTick((t) => t + 1); });
    return () => { live = false; };
  }, [activeCaption]);
  const [isDragging, setIsDragging] = useState(false);

  const activeObjectUrlsRef = useRef([]);
  const fileInputRef = useRef(null);

  // Track blob URLs for cleanup
  const registerUrl = useCallback((url) => {
    if (url && url.startsWith('blob:')) {
      activeObjectUrlsRef.current.push(url);
    }
    return url;
  }, []);

  const cleanupUrls = useCallback(() => {
    activeObjectUrlsRef.current.forEach(u => {
      try { 
        URL.revokeObjectURL(u); 
      } catch (err) {
        console.warn('Failed to revoke object URL:', err);
      }
    });
    activeObjectUrlsRef.current = [];
  }, []);

  // Reset function
  const handleClearAll = useCallback(() => {
    cleanupUrls();
    setVideoClip(null);
    setImportNotice(null);
    setFrames([]);
    setOutputGifUrl(null);
    setOutputStats(null);
    setCurrentFrameIndex(0);
    setCurrentTweenStep(0);
    setErrorNotice(null);
  }, [cleanupUrls]);

  // Release blob URLs when the section unmounts
  useEffect(() => {
    return () => cleanupUrls();
  }, [cleanupUrls]);

  // Load sample sequence
  const handleLoadDemoSequence = useCallback((demoId) => {
    trackToolStart('gif');
    const demo = DEMO_SEQUENCES.find(d => d.id === demoId) || DEMO_SEQUENCES[0];
    setErrorNotice(null);
    setOutputGifUrl(null);
    setOutputStats(null);

    const loadedFrames = demo.frames.map((item, index) => ({
      id: `frame_${index}_${item.name}`,
      name: item.name,
      url: item.url,
      delayMs: item.delayMs || demo.delayMs,
      transform: item.transform || 'none',
      width: 600,
      height: 600
    }));

    setFrames(loadedFrames);
    setGlobalDelayMs(demo.delayMs);
    // Each demo picks its canvas; demos without a preference use the default "Fit source"
    setCanvasSizeMode(demo.canvasSizeMode || 'first');
    setCurrentFrameIndex(0);
    setCurrentTweenStep(0);
  }, []);

  // Parse incoming files (supports bulk images and ZIP/TAR archives)
  const processIncomingFiles = async (incoming) => {
    setErrorNotice(null);
    setImportNotice(null);
    if (!incoming || incoming.length === 0) return;
    trackToolStart('gif');
    // Videos go to the clip panel (Pro); everything else goes on the timeline as before.
    const all = Array.from(incoming);
    const videos = all.filter(isVideoFile);
    const fileList = all.filter((f) => !isVideoFile(f));
    if (videos.length) {
      if (isPro) openVideoClip(videos[0]);
      else showHint('gif-from-video', { clicked: false });
    }
    if (fileList.length === 0) return;

    // Check aggregate size limit (200MB)
    let totalSize = 0;
    for (let i = 0; i < fileList.length; i++) totalSize += fileList[i].size;

    if (totalSize > MAX_FILE_SIZE_BYTES) {
      setErrorNotice(`These files add up to ${(totalSize / (1024 * 1024)).toFixed(1)} MB. GIF Maker works with files up to 200 MB in total.`);
      return;
    }

    const newFrameItems = [];
    let archiveError = null;

    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      const lowerName = file.name.toLowerCase();

      // Check if archive (ZIP, TAR)
      if (lowerName.endsWith('.zip') || lowerName.endsWith('.tar') || lowerName.endsWith('.7z') || lowerName.endsWith('.rar')) {
        try {
          const extracted = await extractArchive(file);
          for (const item of extracted) {
            const url = registerUrl(URL.createObjectURL(item.blob));
            newFrameItems.push({
              id: nextFrameId(),
              name: item.name,
              url,
              delayMs: globalDelayMs,
              sizeBytes: item.size
            });
          }
        } catch (err) {
          archiveError = err.message || `Could not extract archive ${file.name}`;
        }
      } else {
        // Regular image file (PNG, JPG, APNG, WebP, AVIF, GIF, SVG, BMP, etc.)
        const url = registerUrl(URL.createObjectURL(file));
        newFrameItems.push({
          id: nextFrameId(),
          name: file.name,
          url,
          delayMs: globalDelayMs,
          sizeBytes: file.size
        });
      }
    }

    // Drop anything the browser can't decode before it reaches the timeline
    const decodable = await Promise.all(newFrameItems.map(item => canDecodeImage(item.url)));
    const goodItems = newFrameItems.filter((_, idx) => decodable[idx]);
    const skippedNames = newFrameItems.filter((_, idx) => !decodable[idx]).map(item => item.name);
    newFrameItems.forEach((item, idx) => {
      if (!decodable[idx]) {
        try { URL.revokeObjectURL(item.url); } catch { /* already released */ }
      }
    });

    const notices = [];
    if (archiveError) notices.push(archiveError);
    if (skippedNames.length > 0) {
      const shown = skippedNames.slice(0, 3).join(', ');
      const more = skippedNames.length > 3 ? ` and ${skippedNames.length - 3} more` : '';
      notices.push(`Skipped ${skippedNames.length === 1 ? 'a file' : `${skippedNames.length} files`} this browser can’t open as an image: ${shown}${more}.`);
    }
    if (notices.length > 0) setErrorNotice(notices.join(' '));

    if (goodItems.length > 0) {
      setFrames(prev => [...prev, ...goodItems]);
    }
  };

  const openVideoClip = async (file) => {
    const url = registerUrl(URL.createObjectURL(file));
    try {
      const meta = await loadVideo(url);
      setVideoClip({ ...meta, url, name: file.name, start: 0, end: Math.min(meta.duration, 5) });
    } catch (err) {
      setErrorNotice(err.message);
    }
  };

  const chooseVideo = () => {
    if (!isPro) {
      showHint('gif-from-video');
      return;
    }
    videoInputRef.current?.click();
  };

  const handleAddClipFrames = async () => {
    if (!videoClip || clipProgress) return;
    setErrorNotice(null);
    try {
      const { blobs, delayMs } = await extractVideoFrames(videoClip.video, {
        start: videoClip.start,
        end: videoClip.end,
        fps: clipFps,
        maxWidth: clipWidth,
        onProgress: (done, total) => setClipProgress({ done, total })
      });
      const base = (videoClip.name || 'video').replace(/\.[^.]+$/, '');
      const stamp = Date.now();
      const items = blobs.map((blob, i) => ({
        id: `frame_${stamp}_v${i}`,
        name: `${base}-${String(i + 1).padStart(3, '0')}.jpg`,
        url: registerUrl(URL.createObjectURL(blob)),
        delayMs,
        sizeBytes: blob.size
      }));
      const wasEmpty = frames.length === 0;
      setFrames((prev) => [...prev, ...items]);
      if (wasEmpty) {
        setGlobalDelayMs(delayMs);
        setCanvasSizeMode('first');
        setCurrentFrameIndex(0);
        setCurrentTweenStep(0);
      }
      setVideoClip(null);
      setImportNotice(`${items.length} frames added from ${videoClip.name}, ${delayMs} ms each.`);
    } catch (err) {
      setErrorNotice(err.message || 'The video frames could not be read.');
    } finally {
      setClipProgress(null);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processIncomingFiles(e.dataTransfer.files);
    }
  };

  // Reorder frames
  const handleMoveFrame = (index, delta) => {
    const target = index + delta;
    if (target < 0 || target >= frames.length) return;
    setFrames(prev => {
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[target];
      copy[target] = temp;
      return copy;
    });
  };

  const handleDeleteFrame = (index) => {
    setFrames(prev => prev.filter((_, i) => i !== index));
    if (currentFrameIndex >= frames.length - 1) {
      setCurrentFrameIndex(Math.max(0, frames.length - 2));
    }
  };

  const handleDuplicateFrame = (index) => {
    setFrames(prev => {
      const copy = [...prev];
      const orig = copy[index];
      copy.splice(index + 1, 0, {
        ...orig,
        id: `frame_${Date.now()}_dup`,
        name: `${orig.name} (Copy)`
      });
      return copy;
    });
  };

  const handleReverseFrames = () => {
    setFrames(prev => [...prev].reverse());
  };

  const handleApplyDelayToAll = (newDelay) => {
    setGlobalDelayMs(newDelay);
    setFrames(prev => prev.map(f => ({ ...f, delayMs: newDelay })));
  };

  const handleFrameDelayChange = (index, newDelay) => {
    setFrames(prev => {
      const copy = [...prev];
      copy[index] = { ...copy[index], delayMs: Math.max(10, parseInt(newDelay, 10) || 10) };
      return copy;
    });
  };

  // Get image from cache or instantiate
  const getImage = useCallback((url) => {
    if (!url) return null;
    if (imageCacheRef.current.has(url)) {
      return imageCacheRef.current.get(url);
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = url;
    imageCacheRef.current.set(url, img);
    return img;
  }, []);

  // Preload frame images into memory cache
  useEffect(() => {
    frames.forEach(f => {
      if (f.url && !imageCacheRef.current.has(f.url)) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.src = f.url;
        imageCacheRef.current.set(f.url, img);
      }
    });
  }, [frames]);

  // Live Canvas Animation Playback Loop with Transition Tweens
  useEffect(() => {
    if (!isPlaying || frames.length === 0) return;

    if (transitionType === 'none' || frames.length <= 1) {
      const currentFrame = frames[currentFrameIndex];
      const delay = (currentFrame?.delayMs || globalDelayMs) || 200;

      playTimerRef.current = setTimeout(() => {
        setCurrentFrameIndex(prev => (prev + 1) % frames.length);
        setCurrentTweenStep(0);
      }, delay);
    } else if (currentTweenStep === 0) {
      const currentFrame = frames[currentFrameIndex];
      const delay = (currentFrame?.delayMs || globalDelayMs) || 200;

      playTimerRef.current = setTimeout(() => {
        setCurrentTweenStep(1);
      }, delay);
    } else if (currentTweenStep < transitionSteps) {
      playTimerRef.current = setTimeout(() => {
        setCurrentTweenStep(prev => prev + 1);
      }, transitionDelayMs);
    } else {
      playTimerRef.current = setTimeout(() => {
        setCurrentTweenStep(0);
        setCurrentFrameIndex(prev => (prev + 1) % frames.length);
      }, transitionDelayMs);
    }

    return () => {
      if (playTimerRef.current) clearTimeout(playTimerRef.current);
    };
  }, [
    isPlaying,
    currentFrameIndex,
    currentTweenStep,
    frames,
    globalDelayMs,
    transitionType,
    transitionSteps,
    transitionDelayMs
  ]);

  // Automatically detect natural source dimensions from the first frame
  useEffect(() => {
    if (frames.length > 0 && frames[0]?.url) {
      const img = new Image();
      img.onload = () => {
        if (img.naturalWidth && img.naturalHeight) {
          setFirstFrameDim({ width: img.naturalWidth, height: img.naturalHeight });
        }
      };
      img.src = frames[0].url;
    }
  }, [frames]);

  // Determine output canvas dimensions with safe fallback
  const computedDimensions = useMemo(() => {
    if (canvasSizeMode === 'square') return { width: 600, height: 600 };
    if (canvasSizeMode === 'custom') {
      const w = Math.min(4096, Math.max(1, parseInt(customWidth, 10) || 600));
      const h = Math.min(4096, Math.max(1, parseInt(customHeight, 10) || 600));
      return { width: w, height: h };
    }
    return firstFrameDim;
  }, [canvasSizeMode, customWidth, customHeight, firstFrameDim]);

  // Helper to draw an image onto canvas with aspect ratio rules and optional transform
  const drawFrameHelper = useCallback((ctx, img, targetW, targetH, fit, transform = 'none') => {
    if (!img) return;
    const imgW = img.naturalWidth || img.width || targetW;
    const imgH = img.naturalHeight || img.height || targetH;

    const scale = fit === 'cover'
      ? Math.max(targetW / imgW, targetH / imgH)
      : fit === 'stretch'
      ? 1
      : Math.min(targetW / imgW, targetH / imgH);

    let dw = fit === 'stretch' ? targetW : imgW * scale;
    let dh = fit === 'stretch' ? targetH : imgH * scale;
    let dx = (targetW - dw) / 2;
    let dy = (targetH - dh) / 2;
    if (activeCrop) {
      // Pro crop: zoom in, then slide the image toward the chosen edge.
      dw *= activeCrop.zoom;
      dh *= activeCrop.zoom;
      dx = (targetW - dw) * activeCrop.x;
      dy = (targetH - dh) * activeCrop.y;
    }

    ctx.save();
    if (transform && transform !== 'none') {
      ctx.translate(targetW / 2, targetH / 2);
      if (transform.includes('scale(')) {
        const match = transform.match(/scale\(([^)]+)\)/);
        if (match) {
          const s = parseFloat(match[1]);
          if (!isNaN(s)) ctx.scale(s, s);
        }
      }
      if (transform.includes('rotate(')) {
        const match = transform.match(/rotate\(([^)]+)\)/);
        if (match) {
          const deg = parseFloat(match[1]);
          if (!isNaN(deg)) ctx.rotate((deg * Math.PI) / 180);
        }
      }
      if (transform.includes('skewX(')) {
        const match = transform.match(/skewX\(([^)]+)\)/);
        if (match) {
          const deg = parseFloat(match[1]);
          if (!isNaN(deg)) ctx.transform(1, 0, Math.tan((deg * Math.PI) / 180), 1, 0, 0);
        }
      }
      ctx.translate(-targetW / 2, -targetH / 2);
    }
    try {
      ctx.drawImage(img, dx, dy, dw, dh);
    } catch (err) {
      // A broken or not-yet-decoded image must never crash the section
      console.warn('Skipped drawing a frame that could not be rendered:', err);
    }
    ctx.restore();
  }, [activeCrop]);

  // Last touches on every drawn frame: the Pro look over the whole frame, then the caption on top.
  const finishFrame = useCallback((ctx, w, h) => {
    if (activeLook) {
      try {
        const data = ctx.getImageData(0, 0, w, h);
        applyLookToImageData(data, activeLook);
        ctx.putImageData(data, 0, 0);
      } catch {
        // An unreadable canvas keeps its colours
      }
    }
    if (activeCaption) drawCaption(ctx, w, h, activeCaption);
  }, [activeLook, activeCaption]);

  const drawImageToCanvas = useCallback((ctx, img, targetW, targetH, fit, bg, transform = 'none') => {
    ctx.clearRect(0, 0, targetW, targetH);

    if (bg && bg !== 'transparent') {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, targetW, targetH);
    }

    drawFrameHelper(ctx, img, targetW, targetH, fit, transform);
  }, [drawFrameHelper]);

  const drawTransitionToCanvas = useCallback((ctx, imgA, imgB, t, type, targetW, targetH, fit, bg, transformA = 'none', transformB = 'none') => {
    ctx.clearRect(0, 0, targetW, targetH);

    if (bg && bg !== 'transparent') {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, targetW, targetH);
    }

    if (type === 'crossfade') {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - t);
      drawFrameHelper(ctx, imgA, targetW, targetH, fit, transformA);
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = Math.min(1, t);
      drawFrameHelper(ctx, imgB, targetW, targetH, fit, transformB);
      ctx.restore();
    } else if (type === 'slide-left') {
      ctx.save();
      ctx.translate(-t * targetW, 0);
      drawFrameHelper(ctx, imgA, targetW, targetH, fit, transformA);
      ctx.restore();

      ctx.save();
      ctx.translate((1 - t) * targetW, 0);
      drawFrameHelper(ctx, imgB, targetW, targetH, fit, transformB);
      ctx.restore();
    } else if (type === 'slide-right') {
      ctx.save();
      ctx.translate(t * targetW, 0);
      drawFrameHelper(ctx, imgA, targetW, targetH, fit, transformA);
      ctx.restore();

      ctx.save();
      ctx.translate(-(1 - t) * targetW, 0);
      drawFrameHelper(ctx, imgB, targetW, targetH, fit, transformB);
      ctx.restore();
    } else if (type === 'slide-up') {
      ctx.save();
      ctx.translate(0, -t * targetH);
      drawFrameHelper(ctx, imgA, targetW, targetH, fit, transformA);
      ctx.restore();

      ctx.save();
      ctx.translate(0, (1 - t) * targetH);
      drawFrameHelper(ctx, imgB, targetW, targetH, fit, transformB);
      ctx.restore();
    } else if (type === 'fade-black') {
      if (t < 0.5) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - (t * 2));
        drawFrameHelper(ctx, imgA, targetW, targetH, fit, transformA);
        ctx.restore();
      } else {
        ctx.save();
        ctx.globalAlpha = Math.min(1, (t - 0.5) * 2);
        drawFrameHelper(ctx, imgB, targetW, targetH, fit, transformB);
        ctx.restore();
      }
    } else if (type === 'zoom') {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - t);
      const scaleA = 1 + t * 0.18;
      ctx.translate(targetW / 2, targetH / 2);
      ctx.scale(scaleA, scaleA);
      ctx.translate(-targetW / 2, -targetH / 2);
      drawFrameHelper(ctx, imgA, targetW, targetH, fit, transformA);
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = Math.min(1, t);
      const scaleB = 0.82 + t * 0.18;
      ctx.translate(targetW / 2, targetH / 2);
      ctx.scale(scaleB, scaleB);
      ctx.translate(-targetW / 2, -targetH / 2);
      drawFrameHelper(ctx, imgB, targetW, targetH, fit, transformB);
      ctx.restore();
    } else if (type === 'wipe-left') {
      ctx.save();
      drawFrameHelper(ctx, imgA, targetW, targetH, fit, transformA);
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, targetW * t, targetH);
      ctx.clip();
      drawFrameHelper(ctx, imgB, targetW, targetH, fit, transformB);
      ctx.restore();
    } else {
      drawFrameHelper(ctx, imgA, targetW, targetH, fit, transformA);
    }
  }, [drawFrameHelper]);

  // Update live preview canvas when currentFrameIndex or currentTweenStep changes
  useEffect(() => {
    if (!playerCanvasRef.current || frames.length === 0) return;
    const activeFrame = frames[currentFrameIndex];
    if (!activeFrame) return;

    const canvas = playerCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const targetW = canvas.width;
    const targetH = canvas.height;
    const bg = BG_COLOR_MAP[canvasBg] || 'transparent';

    const imgA = getImage(activeFrame.url);
    const nextIdx = (currentFrameIndex + 1) % frames.length;
    const nextFrame = frames[nextIdx];
    const imgB = nextFrame ? getImage(nextFrame.url) : null;

    const render = () => {
      if (transitionType === 'none' || currentTweenStep === 0 || !imgB || frames.length <= 1) {
        drawImageToCanvas(
          ctx,
          imgA,
          targetW,
          targetH,
          fitMode,
          bg,
          activeFrame.transform || 'none'
        );
      } else {
        const t = currentTweenStep / (transitionSteps + 1);
        drawTransitionToCanvas(
          ctx,
          imgA,
          imgB,
          t,
          transitionType,
          targetW,
          targetH,
          fitMode,
          bg,
          activeFrame.transform || 'none',
          nextFrame.transform || 'none'
        );
      }
      finishFrame(ctx, targetW, targetH);
    };

    if (imgA && imgA.complete && (!imgB || imgB.complete)) {
      render();
    } else {
      let isSubscribed = true;
      const onDone = () => {
        if (isSubscribed) render();
      };
      if (imgA && !imgA.complete) imgA.onload = onDone;
      if (imgB && !imgB.complete) imgB.onload = onDone;
      return () => { isSubscribed = false; };
    }
  }, [
    currentFrameIndex,
    currentTweenStep,
    frames,
    fitMode,
    canvasBg,
    transitionType,
    transitionSteps,
    drawImageToCanvas,
    drawTransitionToCanvas,
    getImage,
    finishFrame,
    captionFontTick
  ]);

  // Generate Animated GIF with transitions support
  const handleGenerateGif = async () => {
    if (frames.length === 0) {
      setErrorNotice('Please add at least one image or animation frame.');
      return;
    }
    trackToolStart('gif');

    setIsGenerating(true);
    setGenerationProgress(5);
    setErrorNotice(null);

    try {
      const targetW = computedDimensions.width;
      const targetH = computedDimensions.height;
      const bg = BG_COLOR_MAP[canvasBg] || 'transparent';

      // Prepare sequence (support Ping-Pong loop if enabled)
      let sequenceFrames = [...frames];
      if (isPingPong && frames.length > 2) {
        const reverseSlice = [...frames.slice(1, -1)].reverse();
        sequenceFrames = [...frames, ...reverseSlice];
      }

      // Preload all unique images
      const loadedImageMap = new Map();
      for (const f of sequenceFrames) {
        if (!loadedImageMap.has(f.url)) {
          const img = await new Promise((resolve, reject) => {
            const image = new Image();
            image.crossOrigin = 'anonymous';
            image.onload = () => resolve(image);
            image.onerror = () => reject(new Error(`Failed to load frame ${f.name}`));
            image.src = f.url;
          });
          loadedImageMap.set(f.url, img);
        }
      }

      const encodedFrames = [];
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });

      const totalItems = sequenceFrames.length;
      if (activeCaption) await ensureBadgeFont(activeCaption.fontId);

      for (let i = 0; i < totalItems; i++) {
        setGenerationProgress(Math.round(((i + 1) / totalItems) * 85));
        const f = sequenceFrames[i];
        const nextF = sequenceFrames[(i + 1) % totalItems];
        const imgA = loadedImageMap.get(f.url);
        const imgB = loadedImageMap.get(nextF.url);

        // 1. Draw main frame
        drawImageToCanvas(ctx, imgA, targetW, targetH, fitMode, bg, f.transform || 'none');
        finishFrame(ctx, targetW, targetH);
        encodedFrames.push({
          imageData: ctx.getImageData(0, 0, targetW, targetH),
          delayMs: f.delayMs || globalDelayMs,
          disposal: 2
        });

        // 2. Draw transition tweens if enabled
        if (transitionType !== 'none' && totalItems > 1 && imgB) {
          for (let step = 1; step <= transitionSteps; step++) {
            const t = step / (transitionSteps + 1);
            drawTransitionToCanvas(
              ctx,
              imgA,
              imgB,
              t,
              transitionType,
              targetW,
              targetH,
              fitMode,
              bg,
              f.transform || 'none',
              nextF.transform || 'none'
            );
            finishFrame(ctx, targetW, targetH);
            encodedFrames.push({
              imageData: ctx.getImageData(0, 0, targetW, targetH),
              delayMs: transitionDelayMs,
              disposal: 2
            });
          }
        }
      }

      setGenerationProgress(92);

      // Encode into GIF89a binary
      rawFramesRef.current = encodedFrames;
      rawDimsRef.current = { width: targetW, height: targetH };
      setFitNotice(null);
      setAltNotice(null);
      const gifBlob = encodeFramesToAnimatedGif(encodedFrames, {
        width: targetW,
        height: targetH,
        loopCount
      });

      const gifUrl = registerUrl(URL.createObjectURL(gifBlob));
      setOutputGifBlob(gifBlob);
      setOutputGifUrl(gifUrl);
      setOptimizationNotice(null);
      setOutputStats({
        sizeBytes: gifBlob.size,
        sizeKb: Math.round((gifBlob.size / 1024) * 10) / 10,
        originalSizeKb: Math.round((gifBlob.size / 1024) * 10) / 10,
        frameCount: encodedFrames.length,
        width: targetW,
        height: targetH,
        fps: Math.round(1000 / (globalDelayMs || 200))
      });

      const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      setReadyTime(nowStr);
      setGenerationProgress(100);

      setTimeout(() => {
        resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 250);
    } catch (err) {
      console.error('GIF Generation failed:', err);
      setErrorNotice(err.message || 'Failed to encode animated GIF. Please verify image inputs.');
    } finally {
      setIsGenerating(false);
    }
  };

  // Pro: the same frames as the GIF (captions included), recorded as MP4 or WebM in real time.
  const handleExportVideo = async () => {
    if (!isPro) {
      showHint('gif-video');
      return;
    }
    const encoded = rawFramesRef.current;
    const dims = rawDimsRef.current;
    if (!encoded?.length || !dims || !videoType) return;
    setVideoNotice(null);
    setVideoProgress(0);
    try {
      const background = canvasBg === 'transparent' ? '#000000' : (BG_COLOR_MAP[canvasBg] || '#000000');
      const { blob, ext, durationMs } = await recordFrameSequence({
        frames: encoded,
        width: dims.width,
        height: dims.height,
        background,
        onProgress: (p) => setVideoProgress(Math.round(p * 100))
      });
      triggerBlobDownload(blob, `RYNELL_STUDIO_ANIMATION_${dims.width}x${dims.height}.${ext}`);
      trackExport('gif', ext);
      setVideoNotice(`${ext.toUpperCase()} downloaded · ${(durationMs / 1000).toFixed(1)} s · ${(blob.size / 1048576).toFixed(1)} MB${canvasBg === 'transparent' ? ' · transparent areas are black in video' : ''}`);
    } catch {
      setVideoNotice('This browser could not record the video. Try Chrome, Edge or Safari, and keep this tab open while it records.');
    } finally {
      setVideoProgress(null);
    }
  };

  // Pro: shrink the GIF until it fits a size limit (colours, then canvas size, then frame count).
  const fitTarget = GIF_SIZE_TARGETS.find((t) => t.id === fitTargetId) || GIF_SIZE_TARGETS[1];
  const fitBytes = fitTarget.id === 'custom' ? Math.max(5, Number(fitCustomKb) || 0) * 1024 : fitTarget.bytes;
  const formatKb = (bytes) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`);

  const handleFitSize = async () => {
    if (!isPro) {
      showHint('gif-fit-size');
      return;
    }
    const raw = rawFramesRef.current;
    const dims = rawDimsRef.current;
    if (!raw?.length || !dims || fitStatus) return;
    setFitNotice(null);
    setFitStatus({ colors: 256, width: dims.width, height: dims.height, frames: raw.length });
    try {
      const res = await fitGifToSize(raw, {
        width: dims.width,
        height: dims.height,
        loopCount,
        targetBytes: fitBytes,
        onStep: (step) => setFitStatus(step)
      });
      const url = registerUrl(URL.createObjectURL(res.blob));
      const kb = Math.round((res.blob.size / 1024) * 10) / 10;
      setOutputGifBlob(res.blob);
      setOutputGifUrl(url);
      setOptimizationNotice(null);
      setOutputStats((prev) => ({
        ...prev,
        sizeBytes: res.blob.size,
        sizeKb: kb,
        width: res.width,
        height: res.height,
        frameCount: res.frames,
        activePresetLabel: 'Fitted'
      }));
      const target = fitTarget.id === 'custom' ? formatKb(fitBytes) : `${fitTarget.label} (${formatKb(fitBytes)})`;
      setFitNotice({
        tone: res.met ? 'ok' : 'warn',
        text: res.met
          ? `Fits ${target}: ${formatKb(res.blob.size)} · ${res.colors} colours · ${res.width} × ${res.height} px · ${res.frames} frames.`
          : `Couldn’t get under ${target}. The smallest was ${formatKb(res.blob.size)} at ${res.width} × ${res.height} px with ${res.frames} frames. Try fewer or smaller frames.`
      });
    } catch (err) {
      setFitNotice({ tone: 'warn', text: err.message || 'The GIF could not be re-encoded.' });
    } finally {
      setFitStatus(null);
    }
  };

  // Pro: the same frames as animated WebP or APNG (full colour and transparency, usually smaller than GIF).
  const handleAltExport = async (format) => {
    if (!isPro) {
      showHint('gif-webp-apng');
      return;
    }
    const raw = rawFramesRef.current;
    const dims = rawDimsRef.current;
    if (!raw?.length || !dims || altExport) return;
    setAltNotice(null);
    if (format === 'webp' && !canEncodeWebp()) {
      setAltNotice('This browser can’t save WebP (Safari can’t yet). Use APNG, or open this page in Chrome, Edge or Firefox.');
      return;
    }
    setAltExport({ format, done: 0, total: raw.length });
    try {
      const options = {
        width: dims.width,
        height: dims.height,
        loopCount,
        onProgress: (done, total) => setAltExport({ format, done, total })
      };
      const blob = format === 'webp' ? await encodeAnimatedWebp(raw, options) : await encodeApng(raw, options);
      triggerBlobDownload(blob, `RYNELL_STUDIO_ANIMATION_${dims.width}x${dims.height}.${format === 'webp' ? 'webp' : 'png'}`);
      trackExport('gif', format);
      const label = format === 'webp' ? 'Animated WebP' : 'APNG';
      setAltNotice(`${label} downloaded · ${formatKb(blob.size)} · ${raw.length} frames${format === 'apng' ? ' · saved as .png, which is how APNG files are named' : ''}`);
    } catch (err) {
      setAltNotice(err.message || 'That format could not be saved in this browser.');
    } finally {
      setAltExport(null);
    }
  };

  // Send generated animated GIF directly to StudioCompressor
  const handleSendToCompressor = () => {
    if (!outputGifBlob) return;

    const w = outputStats?.width || 500;
    const h = outputStats?.height || 500;
    const fileName = `rynell_animation_${w}x${h}_${Date.now()}.gif`;
    const file = new File([outputGifBlob], fileName, { type: 'image/gif' });

    window.dispatchEvent(new CustomEvent('rynell:compress-image', {
      detail: { file }
    }));

    setSentNotice(true);
    setTimeout(() => setSentNotice(false), 3500);

    const targetEl = document.getElementById('convert');
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // Re-encode GIF with lower color palette or unified table to crush bytes in-place
  const handleOptimizeInMaker = async (options = {}) => {
    if (!rawFramesRef.current || rawFramesRef.current.length === 0 || !outputStats) return;

    try {
      setIsOptimizing(true);
      setErrorNotice(null);

      const targetColors = options.maxColors || 128;
      const useUnified = options.useGlobalPaletteOnly !== undefined ? options.useGlobalPaletteOnly : false;

      const dims = rawDimsRef.current || outputStats;
      const optimizedBlob = encodeFramesToAnimatedGif(rawFramesRef.current, {
        width: dims.width,
        height: dims.height,
        loopCount,
        maxColors: targetColors,
        useGlobalPaletteOnly: useUnified
      });

      const origKb = outputStats.originalSizeKb || outputStats.sizeKb;
      const newKb = Math.round((optimizedBlob.size / 1024) * 10) / 10;
      const savedKb = Math.round((origKb - newKb) * 10) / 10;
      const savedPercent = origKb > 0 ? Math.round(((origKb - newKb) / origKb) * 100) : 0;

      const newUrl = registerUrl(URL.createObjectURL(optimizedBlob));
      setOutputGifBlob(optimizedBlob);
      setOutputGifUrl(newUrl);
      setFitNotice(null);
      setOutputStats(prev => ({
        ...prev,
        width: dims.width,
        height: dims.height,
        frameCount: rawFramesRef.current.length,
        sizeBytes: optimizedBlob.size,
        sizeKb: newKb,
        originalSizeKb: origKb,
        savedPercent: savedPercent > 0 ? savedPercent : null,
        activePresetLabel: options.label || `${targetColors} Colors`
      }));

      const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      setReadyTime(nowStr);

      setOptimizationNotice(
        savedPercent > 0 
          ? `Saved ${savedPercent}% (${savedKb} KB): ${origKb} KB → ${newKb} KB.`
          : `Re-encoded at ${newKb} KB.`
      );
    } catch (err) {
      console.error('In-maker optimization failed:', err);
      setErrorNotice('Could not optimize GIF: ' + err.message);
    } finally {
      setIsOptimizing(false);
    }
  };

  return (
    <section id="gif" className="studio-gif-section bg-halftone">
      <div className="gif-maker-container">
        
        {/* Section Header */}
        <div className="gif-header-row">
          <div className="section-label">GIF MAKER</div>
          <h2 className="gif-main-title comic-text">GIF MAKER</h2>
          <p className="gif-sub-desc">
            Turn frames into an animated GIF or WebP. Set the timing, add transitions, preview as you go.
          </p>
          <div className="convert-local-badge" aria-label="Runs in your browser">
            <i className="ph ph-shield-check" aria-hidden="true" />
            <span>Runs in your browser</span>
          </div>
        </div>

        {/* Studio Specs & Privacy Notice Bar */}
        <div className="studio-specs-banner">
          <div className="spec-item format-spec">
            <div className="spec-text-block">
              <span className="spec-desc">
                Works with JPG, PNG, WebP, GIF and more. You can also drop in a ZIP of frames.
              </span>
            </div>
          </div>

          <div className="spec-item size-spec">
            <div className="spec-text-block">
              <span className="spec-desc">Works with files up to 200 MB.</span>
            </div>
          </div>
        </div>

        {/* Error Alert */}
        {errorNotice && (
          <div className="gif-error-banner" role="alert">
            <span className="alert-tag">ALERT</span>
            <span className="alert-msg">{errorNotice}</span>
            <button type="button" className="alert-dismiss" onClick={() => setErrorNotice(null)}>✕</button>
          </div>
        )}

        {/* Demo Sequences & Quick Starters */}
        <div className="demo-starter-bar">
          <span className="starter-label">Try a demo:</span>
          <div className="starter-buttons-row">
            {DEMO_SEQUENCES.map((demo) => (
              <button
                key={demo.id}
                type="button"
                className="starter-demo-btn"
                onClick={() => handleLoadDemoSequence(demo.id)}
              >
                {demo.title}
              </button>
            ))}
          </div>
        </div>

        {/* STEP 1: Frame Sequence Timeline & File Dropzone */}
        <div className="timeline-strip-container">
          <div className="timeline-strip-head">
            <div className="step-header-left">
              <div className="step-giant-badge step-1">
                <span className="step-giant-tag">STEP</span>
                <span className="step-giant-num">1</span>
              </div>
              <div className="head-text">
                <span className="timeline-badge">FRAME SEQUENCE TIMELINE</span>
                <h3 className="timeline-title">ARRANGE & FINE-TUNE INDIVIDUAL FRAMES</h3>
              </div>
            </div>

            <div className="timeline-quick-actions">
              <button type="button" className="action-pill-btn" onClick={handleReverseFrames}>
                Reverse order
              </button>
              <button
                type="button"
                className={`action-pill-btn gif-video-in-btn ${locked}`}
                onClick={chooseVideo}
              >
                Video to GIF {!isPro && <ProBadge className="tiny" />}
              </button>
              <button 
                type="button" 
                className="action-pill-btn add-btn"
                onClick={() => fileInputRef.current?.click()}
              >
                Add images
              </button>
            </div>
          </div>

          <input
            ref={videoInputRef}
            type="file"
            accept="video/*,.mp4,.m4v,.mov,.webm"
            style={{ display: 'none' }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) openVideoClip(file);
              e.target.value = '';
            }}
          />

          <ProHint feature="gif-from-video" hint={hint} />
          {importNotice && <p className="gif-import-notice" role="status">{importNotice}</p>}

          {videoClip && (() => {
            const count = clipFrameCount(videoClip.start, videoClip.end, clipFps);
            const capped = Math.floor((videoClip.end - videoClip.start) * clipFps) > MAX_VIDEO_FRAMES;
            return (
              <div className="gif-video-clip" role="group" aria-label="Turn a video into frames">
                <video src={videoClip.url} className="gif-clip-video" controls muted playsInline />
                <div className="gif-clip-controls">
                  <div className="field-label-row">
                    <span className="field-label">VIDEO TO GIF</span>
                    <span className="transition-mode-badge">{videoClip.duration.toFixed(1)} S · {videoClip.width}×{videoClip.height}</span>
                  </div>
                  <label className="gif-clip-range">
                    <span>START</span>
                    <input
                      type="range"
                      className="studio-slider"
                      min="0"
                      max={Math.max(0, videoClip.duration - 0.1).toFixed(2)}
                      step="0.1"
                      value={videoClip.start}
                      onChange={(e) => {
                        const start = Number(e.target.value);
                        setVideoClip((c) => ({ ...c, start, end: Math.max(c.end, Math.min(c.duration, start + 0.1)) }));
                      }}
                    />
                    <b>{videoClip.start.toFixed(1)} s</b>
                  </label>
                  <label className="gif-clip-range">
                    <span>END</span>
                    <input
                      type="range"
                      className="studio-slider"
                      min="0.1"
                      max={videoClip.duration.toFixed(2)}
                      step="0.1"
                      value={videoClip.end}
                      onChange={(e) => {
                        const end = Number(e.target.value);
                        setVideoClip((c) => ({ ...c, end, start: Math.min(c.start, Math.max(0, end - 0.1)) }));
                      }}
                    />
                    <b>{videoClip.end.toFixed(1)} s</b>
                  </label>
                  <div className="subcontrol-row">
                    <span className="subcontrol-label">FRAME RATE:</span>
                    <div className="btn-group-row" role="radiogroup" aria-label="Frame rate">
                      {VIDEO_FPS_OPTIONS.map((fps) => (
                        <button key={fps} type="button" role="radio" aria-checked={clipFps === fps} className={`pill-btn micro ${clipFps === fps ? 'active' : ''}`} onClick={() => setClipFps(fps)}>
                          {fps} FPS
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="subcontrol-row">
                    <span className="subcontrol-label">WIDTH:</span>
                    <div className="btn-group-row" role="radiogroup" aria-label="Frame width">
                      {VIDEO_WIDTH_OPTIONS.filter((w) => w === 0 || w < videoClip.width).map((w) => (
                        <button key={w} type="button" role="radio" aria-checked={clipWidth === w} className={`pill-btn micro ${clipWidth === w ? 'active' : ''}`} onClick={() => setClipWidth(w)}>
                          {w === 0 ? `FULL ${videoClip.width}` : `${w} PX`}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="gif-clip-count">
                    {count} frames{capped ? ` (the most it takes; ${(MAX_VIDEO_FRAMES / clipFps).toFixed(1)} s at ${clipFps} fps)` : ''}. Short clips and small widths make the smallest GIFs.
                  </p>
                  <div className="gif-clip-actions">
                    <button type="button" className="studio-btn-primary gif-clip-add" onClick={handleAddClipFrames} disabled={Boolean(clipProgress)}>
                      {clipProgress ? `Reading frame ${clipProgress.done + 1} of ${clipProgress.total}…` : `Add ${count} frames`}
                    </button>
                    <button type="button" className="action-pill-btn" onClick={() => setVideoClip(null)} disabled={Boolean(clipProgress)}>
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Hidden File Input */}
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,video/*,.mp4,.mov,.webm,.gif,.jpg,.jpeg,.png,.apng,.webp,.avif,.heic,.heif,.mng,.jp2,.jxl,.bmp,.pdf,.anim,.cdxl,.fli,.flc,.bpg,.ase,.aseprite,.svg,.zip,.7z,.tar,.rar"
            style={{ display: 'none' }}
            onChange={(e) => e.target.files && processIncomingFiles(e.target.files)}
          />

          {/* Dropzone Container */}
          <div
            className={`multi-dropzone ${isDragging ? 'drag-over' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
          >
            {frames.length === 0 ? (
              <div className="dropzone-empty-hero" onClick={() => fileInputRef.current?.click()}>
                <span className="drop-icon"><i className="ph ph-images" aria-hidden="true" /></span>
                <span className="drop-text">DROP MULTIPLE IMAGES OR ZIP/TAR ARCHIVE HERE</span>
                <span className="drop-sub">Select multiple files, animated sequences, or archives up to 200 MB</span>
              </div>
            ) : (
              <div className="timeline-cards-row">
                {frames.map((frame, index) => {
                  const isActive = currentFrameIndex === index;
                  return (
                    <div 
                      key={frame.id}
                      className={`frame-card ${isActive ? 'active-frame' : ''}`}
                      onClick={() => {
                        setIsPlaying(false);
                        setCurrentTweenStep(0);
                        setCurrentFrameIndex(index);
                      }}
                    >
                      <div className="frame-card-top">
                        <span className="frame-idx-badge">#{index + 1}</span>
                        <div className="frame-card-mini-actions">
                          <button
                            type="button"
                            className="mini-btn"
                            disabled={index === 0}
                            onClick={(e) => { e.stopPropagation(); handleMoveFrame(index, -1); }}
                            title="Move Left"
                            aria-label={`Move frame ${index + 1} left`}
                          >
                            ◀
                          </button>
                          <button
                            type="button"
                            className="mini-btn"
                            disabled={index === frames.length - 1}
                            onClick={(e) => { e.stopPropagation(); handleMoveFrame(index, 1); }}
                            title="Move Right"
                            aria-label={`Move frame ${index + 1} right`}
                          >
                            ▶
                          </button>
                          <button
                            type="button"
                            className="mini-btn"
                            onClick={(e) => { e.stopPropagation(); handleDuplicateFrame(index); }}
                            title="Duplicate Frame"
                            aria-label="Duplicate frame"
                          >
                            <i className="ph ph-copy" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="mini-btn del"
                            onClick={(e) => { e.stopPropagation(); handleDeleteFrame(index); }}
                            title="Delete Frame"
                            aria-label={`Delete frame ${index + 1}`}
                          >
                            ✕
                          </button>
                        </div>
                      </div>

                      <div className="frame-thumb-viewport">
                        <img src={frame.url} alt={frame.name} draggable="false" />
                      </div>

                      <div className="frame-card-foot" onClick={(e) => e.stopPropagation()}>
                        <label className="frame-delay-label">DELAY:</label>
                        <input
                          type="number"
                          value={frame.delayMs || globalDelayMs}
                          onChange={(e) => handleFrameDelayChange(index, e.target.value)}
                          className="frame-delay-input"
                          aria-label={`Delay for frame ${index + 1}, in milliseconds`}
                          step="10"
                          min="10"
                        />
                        <span className="ms-unit">MS</span>
                      </div>
                    </div>
                  );
                })}

                {/* Add Card Tile */}
                <div className="add-frame-tile" onClick={() => fileInputRef.current?.click()}>
                  <span className="add-glyph">+</span>
                  <span className="add-txt">ADD FILES</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* STEP 2: Interactive Workbench (Live Player Left, Settings Right) */}
        <div className="workbench-section-container">
          <div className="workbench-section-head">
            <div className="step-header-left">
              <div className="step-giant-badge step-2">
                <span className="step-giant-tag">STEP</span>
                <span className="step-giant-num">2</span>
              </div>
              <div className="head-text">
                <span className="timeline-badge">INTERACTIVE WORKBENCH</span>
                <h3 className="timeline-title">LIVE PREVIEW PLAYER & ANIMATION CONTROLS</h3>
              </div>
            </div>

            <div className="workbench-quick-actions">
              <button type="button" className="clear-all-link" onClick={handleClearAll}>
                Clear all
              </button>
            </div>
          </div>

          <div className="gif-workbench-grid">
          
          {/* Column 1: Live Interactive Canvas Player */}
          <div className="workbench-pane player-pane">
            <div className="pane-header">
              <span className="pane-title">LIVE PREVIEW PLAYER</span>
              <span className="frame-counter-pill">
                FRAME {frames.length > 0 ? currentFrameIndex + 1 : 0} OF {frames.length}
                {currentTweenStep > 0 && ` ➔ TRANSITION (${Math.round((currentTweenStep / (transitionSteps + 1)) * 100)}%)`}
              </span>
            </div>

            <div className="player-viewport-wrap">
              <canvas
                ref={playerCanvasRef}
                width={computedDimensions.width}
                height={computedDimensions.height}
                className={`player-canvas bg-${canvasBg}`}
              />

              {frames.length === 0 && (
                <div className="empty-player-overlay">
                  <span>No frames yet</span>
                  <small>Drop images or choose a sample sequence above</small>
                </div>
              )}
            </div>

            {/* Playback Controls Strip */}
            <div className="player-control-strip">
              <div className="playback-btns">
                <button
                  type="button"
                  className="ctrl-btn play-pause-btn"
                  onClick={() => setIsPlaying(!isPlaying)}
                  title={isPlaying ? 'Pause Animation' : 'Play Animation'}
                >
                  {isPlaying ? '⏸ Pause' : '▶ Play'}
                </button>
                <button
                  type="button"
                  className="ctrl-btn step-btn"
                  onClick={() => {
                    setIsPlaying(false);
                    setCurrentTweenStep(0);
                    setCurrentFrameIndex(prev => (prev - 1 + frames.length) % Math.max(1, frames.length));
                  }}
                  title="Previous Frame"
                >
                  ⏮ Back
                </button>
                <button
                  type="button"
                  className="ctrl-btn step-btn"
                  onClick={() => {
                    setIsPlaying(false);
                    setCurrentTweenStep(0);
                    setCurrentFrameIndex(prev => (prev + 1) % Math.max(1, frames.length));
                  }}
                  title="Next Frame"
                >
                  Next ⏭
                </button>
              </div>

              {/* Scrubber slider */}
              {frames.length > 1 && (
                <div className="timeline-scrubber">
                  <input
                    type="range"
                    min="0"
                    max={frames.length - 1}
                    value={currentFrameIndex}
                    onChange={(e) => {
                      setIsPlaying(false);
                      setCurrentTweenStep(0);
                      setCurrentFrameIndex(parseInt(e.target.value, 10));
                    }}
                    className="scrubber-range"
                    aria-label="Preview frame"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Column 2: Parameters & Output Controls */}
          <div className="workbench-pane settings-pane">
            <div className="pane-header">
              <span className="pane-title">ANIMATION CONTROLS</span>
              <button type="button" className="clear-all-link" onClick={handleClearAll}>
                Clear all
              </button>
            </div>

            <div className="settings-stack">
              
              {/* Global Delay & Speed Slider */}
              <div className="param-field">
                <div className="field-label-row">
                  <label htmlFor="global-delay-input">GLOBAL FRAME DELAY:</label>
                  <strong className="field-metric">{globalDelayMs} MS ({Math.round(1000 / (globalDelayMs || 100))} FPS)</strong>
                </div>
                <input
                  id="global-delay-input"
                  type="range"
                  min="30"
                  max="1200"
                  step="10"
                  value={globalDelayMs}
                  onChange={(e) => handleApplyDelayToAll(parseInt(e.target.value, 10))}
                  className="studio-slider"
                />
                <div className="quick-presets-row">
                  {[100, 200, 300, 500, 800].map(d => (
                    <button
                      key={d}
                      type="button"
                      className={`preset-btn ${globalDelayMs === d ? 'active' : ''}`}
                      onClick={() => handleApplyDelayToAll(d)}
                    >
                      {d}ms ({Math.round(1000 / d)}fps)
                    </button>
                  ))}
                </div>
              </div>

              {/* Canvas Resolution & Aspect Ratio */}
              <div className="param-field">
                <label className="field-label">CANVAS DIMENSIONS & FITTING:</label>
                <div className="radio-pill-group">
                  <button
                    type="button"
                    className={`pill-btn ${canvasSizeMode === 'first' ? 'active' : ''}`}
                    onClick={() => setCanvasSizeMode('first')}
                  >
                    Fit source ({firstFrameDim.width}×{firstFrameDim.height})
                  </button>
                  <button
                    type="button"
                    className={`pill-btn avatar-header-btn ${canvasSizeMode === 'custom' && Number(customWidth) === 128 && Number(customHeight) === 128 ? 'active' : ''}`}
                    onClick={() => {
                      setCanvasSizeMode('custom');
                      setCustomWidth(128);
                      setCustomHeight(128);
                    }}
                    title="128x128 Avatar standard (Discord, Steam, GitHub)"
                  >
                    Avatar 128×128
                  </button>
                  <button
                    type="button"
                    className={`pill-btn ${canvasSizeMode === 'square' ? 'active' : ''}`}
                    onClick={() => setCanvasSizeMode('square')}
                  >
                    Square 600×600
                  </button>
                  <button
                    type="button"
                    className={`pill-btn ${canvasSizeMode === 'custom' && (Number(customWidth) !== 128 || Number(customHeight) !== 128) ? 'active' : ''}`}
                    onClick={() => setCanvasSizeMode('custom')}
                  >
                    Custom
                  </button>
                </div>

                {canvasSizeMode === 'custom' && (
                  <div className="custom-size-container">
                    <div className="custom-size-row">
                      <div className="size-input-wrapper">
                        <label className="size-sublabel">WIDTH</label>
                        <input
                          type="number"
                          min="1"
                          max="4096"
                          value={customWidth}
                          onChange={(e) => setCustomWidth(e.target.value)}
                          onBlur={() => {
                            const num = parseInt(customWidth, 10);
                            if (!num || isNaN(num) || num < 1) {
                              setCustomWidth(600);
                            } else {
                              setCustomWidth(Math.min(4096, Math.max(1, num)));
                            }
                          }}
                          placeholder="Width"
                          className="size-input"
                        />
                      </div>
                      <span className="size-times">×</span>
                      <div className="size-input-wrapper">
                        <label className="size-sublabel">HEIGHT</label>
                        <input
                          type="number"
                          min="1"
                          max="4096"
                          value={customHeight}
                          onChange={(e) => setCustomHeight(e.target.value)}
                          onBlur={() => {
                            const num = parseInt(customHeight, 10);
                            if (!num || isNaN(num) || num < 1) {
                              setCustomHeight(600);
                            } else {
                              setCustomHeight(Math.min(4096, Math.max(1, num)));
                            }
                          }}
                          placeholder="Height"
                          className="size-input"
                        />
                      </div>
                      <span className="size-unit">PX</span>
                    </div>

                    {/* Presets Group 1: Avatars & Micro Sizes */}
                    <div className="custom-presets-group">
                      <span className="presets-category-label">AVATARS & MICRO SIZES (RECOMMENDED FOR TINY GIF BYTES):</span>
                      <div className="custom-presets-row">
                        {AVATAR_CANVAS_PRESETS.map(p => (
                          <button
                            key={p.label}
                            type="button"
                            className={`size-preset-pill avatar-pill ${Number(customWidth) === p.w && Number(customHeight) === p.h ? 'active' : ''}`}
                            onClick={() => {
                              setCustomWidth(p.w);
                              setCustomHeight(p.h);
                            }}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Presets Group 2: Standard & Social */}
                    <div className="custom-presets-group">
                      <span className="presets-category-label">STANDARD & SOCIAL SIZES:</span>
                      <div className="custom-presets-row">
                        {STANDARD_CANVAS_PRESETS.map(p => (
                          <button
                            key={p.label}
                            type="button"
                            className={`size-preset-pill ${Number(customWidth) === p.w && Number(customHeight) === p.h ? 'active' : ''}`}
                            onClick={() => {
                              setCustomWidth(p.w);
                              setCustomHeight(p.h);
                            }}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Fit Mode & Background */}
              <div className="param-grid-2">
                <div className="param-field">
                  <label className="field-label">FRAME FIT:</label>
                  <div className="btn-group-row">
                    {['contain', 'cover', 'stretch'].map(m => (
                      <button
                        key={m}
                        type="button"
                        className={`pill-btn small ${fitMode === m ? 'active' : ''}`}
                        onClick={() => setFitMode(m)}
                      >
                        {m.charAt(0).toUpperCase() + m.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="param-field">
                  <label className="field-label">CANVAS BG:</label>
                  <div className="btn-group-row">
                    {['transparent', 'black', 'white', 'orange'].map(bg => (
                      <button
                        key={bg}
                        type="button"
                        className={`pill-btn small ${canvasBg === bg ? 'active' : ''}`}
                        onClick={() => setCanvasBg(bg)}
                      >
                        {bg === 'transparent' ? 'Transparent' : bg.charAt(0).toUpperCase() + bg.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Frame Transitions (Tweens between images) */}
              <div className="param-field transition-control-group">
                <div className="field-label-row">
                  <label className="field-label">TRANSITION BETWEEN IMAGES:</label>
                  <span className="transition-mode-badge">{transitionType.toUpperCase()}</span>
                </div>

                <div className="transition-pills-grid">
                  {[
                    { id: 'none', label: 'Cut (none)' },
                    { id: 'crossfade', label: 'Cross-fade' },
                    { id: 'slide-left', label: 'Slide left' },
                    { id: 'slide-right', label: 'Slide right' },
                    { id: 'slide-up', label: 'Slide up' },
                    { id: 'fade-black', label: 'Dip to black' },
                    { id: 'zoom', label: 'Zoom pulse' },
                    { id: 'wipe-left', label: 'Bar wipe' }
                  ].map(t => (
                    <button
                      key={t.id}
                      type="button"
                      className={`pill-btn small transition-btn ${transitionType === t.id ? 'active' : ''}`}
                      onClick={() => {
                        setTransitionType(t.id);
                        setCurrentTweenStep(0);
                      }}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {transitionType !== 'none' && (
                  <div className="transition-subcontrols">
                    <div className="subcontrol-row">
                      <span className="subcontrol-label">SMOOTHNESS (TWEEN FRAMES):</span>
                      <div className="btn-group-row">
                        {[
                          { val: 1, label: '1 TWEEN (SNAPPY)' },
                          { val: 2, label: '2 TWEENS (SMOOTH)' },
                          { val: 3, label: '3 TWEENS (FLUID)' },
                          { val: 4, label: '4 TWEENS (ULTRA)' }
                        ].map(s => (
                          <button
                            key={s.val}
                            type="button"
                            className={`pill-btn micro ${transitionSteps === s.val ? 'active' : ''}`}
                            onClick={() => {
                              setTransitionSteps(s.val);
                              setCurrentTweenStep(0);
                            }}
                          >
                            {s.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="subcontrol-row">
                      <span className="subcontrol-label">TRANSITION SPEED:</span>
                      <div className="btn-group-row">
                        {[
                          { ms: 40, label: '40MS (FAST)' },
                          { ms: 70, label: '70MS (NORMAL)' },
                          { ms: 100, label: '100MS (CINEMATIC)' },
                          { ms: 140, label: '140MS (SLOW)' }
                        ].map(speed => (
                          <button
                            key={speed.ms}
                            type="button"
                            className={`pill-btn micro ${transitionDelayMs === speed.ms ? 'active' : ''}`}
                            onClick={() => setTransitionDelayMs(speed.ms)}
                          >
                            {speed.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Caption (Pro) */}
              <div className="param-field gif-caption-group">
                <div className="field-label-row">
                  <label className="field-label" htmlFor="gif-caption-text">CAPTION {!isPro && <ProBadge className="tiny" />}</label>
                  {isPro && <span className="transition-mode-badge">{captionText.trim() ? 'ON' : 'OFF'}</span>}
                </div>
                {isPro ? (
                  <div className="gif-caption-controls">
                    <input
                      id="gif-caption-text"
                      type="text"
                      className="gif-caption-input"
                      value={captionText}
                      maxLength={CAPTION_MAX_LENGTH}
                      placeholder="Text over every frame"
                      onChange={(e) => setCaptionText(e.target.value)}
                    />
                    <div className="subcontrol-row">
                      <span className="subcontrol-label">POSITION:</span>
                      <div className="btn-group-row">
                        {CAPTION_POSITIONS.map((pos) => (
                          <button key={pos.id} type="button" className={`pill-btn micro ${captionPosition === pos.id ? 'active' : ''}`} onClick={() => setCaptionPosition(pos.id)}>
                            {pos.label.toUpperCase()}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="subcontrol-row">
                      <span className="subcontrol-label">COLOUR:</span>
                      <div className="btn-group-row">
                        {CAPTION_STYLES.map((st) => (
                          <button key={st.id} type="button" className={`pill-btn micro ${captionStyle === st.id ? 'active' : ''}`} onClick={() => setCaptionStyle(st.id)}>
                            {st.label.toUpperCase()}
                          </button>
                        ))}
                      </div>
                    </div>
                    <label className="subcontrol-row gif-caption-font">
                      <span className="subcontrol-label">FONT:</span>
                      <select value={captionFont} onChange={(e) => setCaptionFont(e.target.value)}>
                        {CAPTION_FONTS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
                      </select>
                    </label>
                  </div>
                ) : (
                  <button type="button" className="pill-btn small gif-caption-locked pro-locked" onClick={() => showHint('gif-captions')}>
                    Add a caption over every frame
                  </button>
                )}
                <ProHint feature="gif-captions" hint={hint} />
              </div>

              {/* Look & crop (Pro) */}
              <div className="param-field gif-caption-group">
                <div className="field-label-row">
                  <span className="field-label">LOOK & CROP {!isPro && <ProBadge className="tiny" />}</span>
                  {isPro && (
                    <span className="transition-mode-badge">
                      {(PHOTO_LOOKS.find((l) => l.id === lookId)?.label || 'None').toUpperCase()}{cropZoom > 1 ? ` · ${cropZoom.toFixed(2)}×` : ''}
                    </span>
                  )}
                </div>
                {isPro ? (
                  <div className="gif-caption-controls">
                    <div className="btn-group-row" role="radiogroup" aria-label="Look on every frame">
                      {PHOTO_LOOKS.map((l) => (
                        <button key={l.id} type="button" role="radio" aria-checked={lookId === l.id} className={`pill-btn micro ${lookId === l.id ? 'active' : ''}`} onClick={() => setLookId(l.id)}>
                          {l.label.toUpperCase()}
                        </button>
                      ))}
                    </div>
                    {lookId !== 'none' && (
                      <label className="gif-clip-range">
                        <span>STRENGTH</span>
                        <input type="range" className="studio-slider" min="10" max="100" step="5" value={lookStrength} onChange={(e) => setLookStrength(Number(e.target.value))} />
                        <b>{lookStrength}%</b>
                      </label>
                    )}
                    {lookId === 'duotone' && (
                      <label className="subcontrol-row gif-tint-row">
                        <span className="subcontrol-label">DUOTONE COLOUR:</span>
                        <input type="color" value={lookTint} onChange={(e) => setLookTint(e.target.value)} aria-label="Duotone colour" />
                        <b>{lookTint.toUpperCase()}</b>
                      </label>
                    )}
                    <label className="gif-clip-range">
                      <span>ZOOM</span>
                      <input type="range" className="studio-slider" min="1" max="3" step="0.05" value={cropZoom} onChange={(e) => setCropZoom(Number(e.target.value))} />
                      <b>{cropZoom.toFixed(2)}×</b>
                    </label>
                    <div className="subcontrol-row">
                      <span className="subcontrol-label">KEEP IN VIEW:</span>
                      <div className="btn-group-row" role="radiogroup" aria-label="Crop focus">
                        {CROP_FOCUS.map((f) => (
                          <button key={f.id} type="button" role="radio" aria-checked={cropFocus === f.id} className={`pill-btn micro ${cropFocus === f.id ? 'active' : ''}`} onClick={() => setCropFocus(f.id)}>
                            {f.label.toUpperCase()}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <button type="button" className="pill-btn small gif-caption-locked pro-locked" onClick={() => showHint('gif-looks')}>
                    Add a look or crop to every frame
                  </button>
                )}
                <ProHint feature="gif-looks" hint={hint} />
              </div>

              {/* Loop & Ping Pong */}
              <div className="param-field">
                <div className="checkbox-options-row">
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={isPingPong}
                      onChange={(e) => setIsPingPong(e.target.checked)}
                    />
                    <span>PING-PONG LOOP (FORWARD THEN REVERSE)</span>
                  </label>
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={loopCount === 0}
                      onChange={(e) => setLoopCount(e.target.checked ? 0 : 3)}
                    />
                    <span>INFINITE LOOP (STANDARD)</span>
                  </label>
                </div>
              </div>

              {/* Generation Trigger */}
              <div className="generate-cta-wrap">
                <button
                  type="button"
                  className="studio-btn-primary make-gif-btn"
                  onClick={handleGenerateGif}
                  disabled={isGenerating || frames.length === 0}
                >
                  {isGenerating 
                    ? `Composing GIF (${generationProgress}%)…` 
                    : `Generate animated GIF (${transitionType !== 'none' && frames.length > 1 ? frames.length * (transitionSteps + 1) : frames.length} frames${transitionType !== 'none' ? ` · ${transitionType.replace(/-/g, ' ')}` : ''})`}
                </button>
              </div>

            </div>
          </div>

        </div>
        </div>

        {/* STEP 3: Results Banner & Download Section */}
        {outputGifUrl && outputStats && (
          <div ref={resultsRef} className="gif-results-card">
            <div className="results-header">
              <div className="step-header-left">
                <div className="step-giant-badge step-3">
                  <span className="step-giant-tag">STEP</span>
                  <span className="step-giant-num">3</span>
                </div>
                <div className="head-text">
                  <span className="results-badge">GENERATION COMPLETE</span>
                  <h3 className="results-title">YOUR ANIMATED GIF IS READY</h3>
                </div>
              </div>

              {readyTime && (
                <div className="ready-timestamp-pill">
                  <span className="ready-dot" />
                  COMPILED AT {readyTime}
                </div>
              )}
            </div>

            <div className="results-body">
              <div className="gif-result-preview-wrap">
                <img src={outputGifUrl} alt="Generated Animated GIF" className="result-gif-img" />
              </div>

              <div className="results-meta-column">
                <div className="stats-grid">
                  <div className="stat-card">
                    <span className="stat-lbl">FILE SIZE</span>
                    <span className="stat-val highlight">{outputStats.sizeKb} KB</span>
                  </div>
                  <div className="stat-card">
                    <span className="stat-lbl">FRAME COUNT</span>
                    <span className="stat-val">{outputStats.frameCount} FRAMES</span>
                  </div>
                  <div className="stat-card">
                    <span className="stat-lbl">CANVAS RESOLUTION</span>
                    <span className="stat-val">{outputStats.width} × {outputStats.height} PX</span>
                  </div>
                  <div className="stat-card">
                    <span className="stat-lbl">APPROX SPEED</span>
                    <span className="stat-val">{outputStats.fps} FPS</span>
                  </div>
                </div>

                {/* Quick In-Maker GIF Compression / Palette Squeezer */}
                <div className="gif-compress-box">
                  <div className="compress-box-header">
                    <span className="compress-box-title">QUICK GIF COMPRESSION & SQUEEZE</span>
                    <span className="compress-box-sub">
                      GIF is ideal for smaller canvases and inflates quickly on large sizes. Squeeze palette depth to crush file size instantly:
                    </span>
                  </div>

                  <div className="compress-presets-actions">
                    <button
                      type="button"
                      className={`compress-action-pill ${outputStats.activePresetLabel === '128 Colors' ? 'active' : ''}`}
                      onClick={() => handleOptimizeInMaker({ maxColors: 128, useGlobalPaletteOnly: false, label: '128 Colors' })}
                      disabled={isOptimizing}
                      title="Quantize to 128 colors (saves ~30-40% file size)"
                    >
                      {isOptimizing ? 'SQUEEZING…' : '128 COLORS (-35%)'}
                    </button>
                    <button
                      type="button"
                      className={`compress-action-pill ${outputStats.activePresetLabel === '64 Colors' ? 'active' : ''}`}
                      onClick={() => handleOptimizeInMaker({ maxColors: 64, useGlobalPaletteOnly: false, label: '64 Colors' })}
                      disabled={isOptimizing}
                      title="Quantize to 64 colors (saves ~55% file size)"
                    >
                      {isOptimizing ? 'SQUEEZING…' : '64 COLORS (-55%)'}
                    </button>
                    <button
                      type="button"
                      className={`compress-action-pill ${outputStats.activePresetLabel === 'Unified Table' ? 'active' : ''}`}
                      onClick={() => handleOptimizeInMaker({ maxColors: 128, useGlobalPaletteOnly: true, label: 'Unified Table' })}
                      disabled={isOptimizing}
                      title="Reuses one unified color table across all frames"
                    >
                      {isOptimizing ? 'SQUEEZING…' : 'UNIFIED PALETTE (-40%)'}
                    </button>
                    <button
                      type="button"
                      className="compress-action-pill reset"
                      onClick={() => handleOptimizeInMaker({ maxColors: 256, useGlobalPaletteOnly: false, label: 'Full 256 Colors' })}
                      disabled={isOptimizing}
                      title="Restore full 256 colors maximum quality"
                    >
                      FULL 256
                    </button>
                  </div>

                  {optimizationNotice && (
                    <div className="opt-notice-badge">
                      {optimizationNotice}
                    </div>
                  )}
                </div>

                {/* Fit a size limit (Pro) */}
                <div className="gif-compress-box gif-fit-box">
                  <div className="compress-box-header">
                    <span className="compress-box-title">FIT A SIZE LIMIT {!isPro && <ProBadge className="tiny" />}</span>
                    <span className="compress-box-sub">
                      Pick a limit and GIF Maker shrinks colours, then size, then frames, until the GIF fits.
                    </span>
                  </div>
                  <div className="compress-presets-actions" role="radiogroup" aria-label="Size limit">
                    {GIF_SIZE_TARGETS.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        role="radio"
                        aria-checked={fitTargetId === t.id}
                        className={`compress-action-pill ${fitTargetId === t.id ? 'active' : ''}`}
                        onClick={() => setFitTargetId(t.id)}
                      >
                        {t.id === 'custom' ? 'CUSTOM' : `${t.label.toUpperCase()} · ${formatKb(t.bytes)}`}
                      </button>
                    ))}
                  </div>
                  {fitTargetId === 'custom' && (
                    <label className="gif-fit-custom">
                      <span>MAX</span>
                      <input type="number" min="5" max="102400" value={fitCustomKb} onChange={(e) => setFitCustomKb(e.target.value)} aria-label="Maximum GIF size in KB" />
                      <span>KB</span>
                    </label>
                  )}
                  <button type="button" className={`action-secondary-btn gif-video-cta gif-fit-btn ${locked}`} onClick={handleFitSize} disabled={Boolean(fitStatus)}>
                    {fitStatus
                      ? `Trying ${fitStatus.colors} colours at ${fitStatus.width}×${fitStatus.height}, ${fitStatus.frames} frames…`
                      : <>Fit to {formatKb(fitBytes)} {!isPro && <ProBadge className="tiny" />}</>}
                  </button>
                  <ProHint feature="gif-fit-size" hint={hint} />
                  {fitNotice && <div className={`opt-notice-badge gif-fit-notice ${fitNotice.tone}`} role="status">{fitNotice.text}</div>}
                </div>

                {/* Animated Attention-Grabbing Ready Box & Hero Download CTA */}
                <div className="download-ready-box">
                  <div className="ready-indicator-bar">
                    <div className="beacon-cluster">
                      <div className="beacon-wrap">
                        <span className="beacon-wave" />
                        <span className="beacon-core" />
                      </div>
                      <span className="beacon-text">READY FOR EXPORT</span>
                    </div>
                    <span className="ready-time-tag">
                      {readyTime ? `COMPILED AT ${readyTime}` : 'READY NOW'} • {outputStats.sizeKb} KB
                    </span>
                  </div>

                  <a
                    href={outputGifUrl}
                    download="RYNELL_STUDIO_ANIMATION.gif"
                    className="studio-download-hero-btn"
                    onClick={() => {
                      trackExport('gif', 'gif');
                    }}
                  >
                    <span className="dl-icon-bob">⬇</span>
                    <span className="dl-hero-text">Download GIF</span>
                    <span className="dl-hero-badge">{outputStats.sizeKb} KB</span>
                  </a>

                  <div className="results-secondary-actions">
                    <button
                      type="button"
                      className={`action-secondary-btn gif-video-cta ${locked}`}
                      onClick={handleExportVideo}
                      disabled={videoProgress !== null || (isPro && !videoType)}
                      title={videoType ? 'Save the same animation as a video' : 'This browser can’t record video'}
                    >
                      {videoProgress !== null
                        ? `Recording video… ${videoProgress}%`
                        : <>Save as {videoType ? videoType.ext.toUpperCase() : 'video'} {!isPro && <ProBadge className="tiny" />}</>}
                    </button>
                    {['webp', 'apng'].map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        className={`action-secondary-btn gif-video-cta ${locked}`}
                        onClick={() => handleAltExport(fmt)}
                        disabled={Boolean(altExport)}
                        title={fmt === 'webp' ? 'Animated WebP: full colour, usually much smaller than GIF' : 'Animated PNG: full colour and transparency'}
                      >
                        {altExport?.format === fmt
                          ? `Encoding ${altExport.done + 1} of ${altExport.total}…`
                          : <>Save as {fmt === 'webp' ? 'WebP' : 'APNG'} {!isPro && <ProBadge className="tiny" />}</>}
                      </button>
                    ))}
                    {convertOnPage && (
                    <button
                      type="button"
                      className="action-secondary-btn compress-cta"
                      onClick={handleSendToCompressor}
                      title="Send this GIF directly to Convert to shrink or transcode it"
                    >
                      Send to Convert
                    </button>
                    )}
                    <button
                      type="button"
                      className="action-secondary-btn tab-cta"
                      onClick={() => {
                        const w = window.open('');
                        w?.document.write(`<img src="${outputGifUrl}" style="background:#000;display:block;margin:auto;" />`);
                      }}
                    >
                      Open in new tab
                    </button>
                  </div>
                  <ProHint feature="gif-video" hint={hint} />
                  <ProHint feature="gif-webp-apng" hint={hint} />
                  {videoNotice && <p className="gif-video-notice" role="status">{videoNotice}</p>}
                  {altNotice && <p className="gif-video-notice" role="status">{altNotice}</p>}
                  <PostExportLine tool="gif-maker" className="gif-tip-line" />
                </div>

                {sentNotice && (
                  <div className="sent-compressor-pill">
                    GIF sent to Convert.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

      </div>

      <style>{`
        .studio-gif-section {
          scroll-margin-top: 80px;
          padding: 6rem 2rem;
          background-color: var(--bg-primary);
          color: var(--text-primary);
          border-bottom: 4px solid var(--border-color);
        }

        .gif-maker-container {
          max-width: 1300px;
          margin: 0 auto;
          display: flex;
          flex-direction: column;
          gap: 2rem;
        }

        .studio-gif-section { --cv-green: #00E676; }
        body.light-theme .studio-gif-section { --cv-green: #0B875B; }

        .gif-header-row {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          gap: 0.75rem;
        }

        .gif-main-title {
          font-family: var(--font-heading);
          font-size: 3.2rem;
          line-height: 1;
          letter-spacing: 2px;
          text-transform: uppercase;
          transform: skewX(-10deg);
          margin: 0;
        }

        .gif-sub-desc {
          font-family: var(--font-body);
          font-size: 1.05rem;
          color: var(--text-secondary);
          max-width: 860px;
          line-height: 1.6;
          margin: 0;
        }

        /* Specs & Policy Banner */
        .studio-specs-banner {
          display: grid;
          grid-template-columns: 1fr auto;
          align-items: center;
          gap: 1rem;
          background: var(--bg-card);
          border: 3px solid var(--text-primary);
          box-shadow: 6px 6px 0 var(--primary-orange);
          padding: 1rem 1.25rem;
        }

        .spec-item {
          display: flex;
          align-items: flex-start;
          gap: 0.85rem;
        }


        .spec-text-block {
          display: flex;
          flex-direction: column;
          gap: 0.2rem;
        }


        .spec-desc {
          font-family: var(--font-body);
          font-size: 0.82rem;
          color: var(--text-secondary);
          line-height: 1.4;
        }

        /* Error Alert */
        .gif-error-banner {
          display: flex;
          align-items: center;
          gap: 1rem;
          background: #ffebe8;
          border: 3px solid #ff3b30;
          color: #900;
          padding: 0.85rem 1.25rem;
          box-shadow: 4px 4px 0 #ff3b30;
        }

        .alert-tag {
          font-family: var(--font-heading);
          background: #ff3b30;
          color: #fff;
          padding: 0.2rem 0.5rem;
          font-size: 0.8rem;
          letter-spacing: 1px;
        }

        .alert-msg {
          flex: 1;
          font-family: var(--font-body);
          font-size: 0.9rem;
          font-weight: 600;
        }

        .alert-dismiss {
          background: none;
          border: none;
          font-size: 1.2rem;
          cursor: pointer;
        }

        /* Starter Bar */
        .demo-starter-bar {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 0.75rem;
          background: var(--bg-card);
          border: 2px solid var(--border-color);
          padding: 0.75rem 1.25rem;
        }

        .starter-label {
          font-family: var(--font-heading);
          font-size: 0.85rem;
          letter-spacing: 1px;
          color: var(--text-secondary);
        }

        .starter-buttons-row {
          display: flex;
          flex-wrap: wrap;
          gap: 0.6rem;
        }

        .starter-demo-btn {
          font-family: var(--font-body);
          font-weight: 600;
          font-size: 0.82rem;
          letter-spacing: normal;
          padding: 0.4rem 0.85rem;
          background: transparent;
          border: 2px solid var(--text-primary);
          color: var(--text-primary);
          box-shadow: 2px 2px 0 var(--text-primary);
          cursor: pointer;
          transition: all 0.15s ease;
        }

        .starter-demo-btn:hover {
          background: var(--primary-orange);
          color: #fff;
          border-color: var(--primary-orange);
          transform: translateY(-2px);
        }

        /* Workbench Grid */
        .gif-workbench-grid {
          display: grid;
          grid-template-columns: 1.1fr 1fr;
          gap: 1.5rem;
        }

        .workbench-pane {
          background: var(--bg-card);
          border: 3px solid var(--text-primary);
          box-shadow: 8px 8px 0 var(--primary-orange);
          padding: 1.5rem;
          display: flex;
          flex-direction: column;
          gap: 1.25rem;
        }

        .pane-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          border-bottom: 2px solid var(--border-color);
          padding-bottom: 0.75rem;
        }

        .pane-title {
          font-family: var(--font-heading);
          font-size: 1.2rem;
          letter-spacing: 1.5px;
          text-transform: uppercase;
        }

        .frame-counter-pill {
          font-family: monospace;
          font-size: 0.75rem;
          font-weight: 700;
          color: var(--primary-orange);
          background: rgba(255, 106, 0, 0.12);
          border: 1px solid rgba(255, 106, 0, 0.35);
          padding: 0.2rem 0.5rem;
        }

        .clear-all-link {
          font-family: var(--font-body);
          font-weight: 600;
          font-size: 0.8rem;
          letter-spacing: normal;
          background: none;
          border: none;
          color: var(--text-secondary);
          cursor: pointer;
        }

        .clear-all-link:hover {
          color: #ff3b30;
        }

        /* Live Player */
        .player-viewport-wrap {
          width: 100%;
          min-height: 380px;
          background: #000;
          border: 2px solid var(--border-color);
          display: flex;
          align-items: center;
          justify-content: center;
          position: relative;
          overflow: hidden;
        }

        .player-canvas {
          max-width: 100%;
          max-height: 420px;
          object-fit: contain;
          display: block;
        }

        .player-canvas.bg-transparent {
          background-image: 
            linear-gradient(45deg, #1c1c1c 25%, transparent 25%), 
            linear-gradient(-45deg, #1c1c1c 25%, transparent 25%), 
            linear-gradient(45deg, transparent 75%, #1c1c1c 75%), 
            linear-gradient(-45deg, transparent 75%, #1c1c1c 75%);
          background-size: 16px 16px;
          background-position: 0 0, 0 8px, 8px -8px, -8px 0px;
          background-color: #0d0d0d;
        }

        .player-canvas.bg-black { background: #000; }
        .player-canvas.bg-white { background: #fff; }
        .player-canvas.bg-orange { background: #ff6a00; }

        .empty-player-overlay {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 0.5rem;
          color: var(--text-secondary);
          font-family: var(--font-heading);
          letter-spacing: 1px;
        }

        .player-control-strip {
          display: flex;
          flex-direction: column;
          gap: 0.75rem;
        }

        .playback-btns {
          display: flex;
          gap: 0.5rem;
        }

        .ctrl-btn {
          font-family: var(--font-body);
          font-weight: 600;
          font-size: 0.85rem;
          letter-spacing: normal;
          padding: 0.5rem 1rem;
          background: var(--bg-primary);
          border: 2px solid var(--border-color);
          color: var(--text-primary);
          cursor: pointer;
          white-space: nowrap;
        }

        .play-pause-btn {
          background: var(--primary-orange);
          color: #fff;
          border-color: #000;
          box-shadow: 2px 2px 0 #000;
        }

        .timeline-scrubber {
          width: 100%;
        }

        .scrubber-range {
          width: 100%;
          accent-color: var(--primary-orange);
          cursor: pointer;
        }

        /* Settings Stack */
        .settings-stack {
          display: flex;
          flex-direction: column;
          gap: 1.25rem;
        }

        .param-field {
          display: flex;
          flex-direction: column;
          gap: 0.5rem;
        }

        .field-label-row, .field-label {
          display: flex;
          justify-content: space-between;
          font-family: var(--font-heading);
          font-size: 0.85rem;
          letter-spacing: 1px;
          color: var(--text-secondary);
        }

        .field-metric {
          color: var(--primary-orange);
          font-family: monospace;
        }

        .quick-presets-row, .radio-pill-group, .btn-group-row {
          display: flex;
          gap: 0.4rem;
          flex-wrap: wrap;
        }

        .preset-btn, .pill-btn {
          font-family: var(--font-body);
          font-weight: 600;
          font-size: 0.8rem;
          letter-spacing: normal;
          padding: 0.35rem 0.75rem;
          background: var(--bg-primary);
          border: 2px solid var(--border-color);
          color: var(--text-primary);
          cursor: pointer;
        }

        .pill-btn.small {
          font-size: 0.75rem;
          padding: 0.3rem 0.6rem;
        }

        .preset-btn.active, .pill-btn.active {
          background: var(--text-primary);
          color: var(--bg-primary);
          border-color: var(--text-primary);
        }

        .custom-size-container {
          display: flex;
          flex-direction: column;
          gap: 0.6rem;
          margin-top: 0.5rem;
          background: rgba(255, 255, 255, 0.02);
          border: 1px solid rgba(255, 255, 255, 0.08);
          padding: 0.65rem 0.8rem;
        }

        .custom-size-row {
          display: flex;
          align-items: center;
          gap: 0.6rem;
          font-family: monospace;
          font-size: 0.85rem;
        }

        .size-input-wrapper {
          display: flex;
          flex-direction: column;
          gap: 0.2rem;
        }

        .size-sublabel {
          font-family: var(--font-heading);
          font-size: 0.62rem;
          letter-spacing: 1px;
          color: #94a3b8;
        }

        .size-times {
          font-weight: 700;
          color: #64748b;
          margin-top: 0.85rem;
        }

        .size-unit {
          font-family: var(--font-heading);
          font-size: 0.75rem;
          letter-spacing: 1px;
          color: #94a3b8;
          margin-top: 0.85rem;
        }

        .size-input {
          width: 95px;
          padding: 0.4rem 0.6rem;
          background: var(--bg-primary);
          border: 2px solid var(--border-color);
          color: var(--text-primary);
          font-family: monospace;
          font-size: 0.9rem;
          font-weight: 700;
          outline: none;
          transition: border-color 0.2s;
        }

        .size-input:focus {
          border-color: var(--primary-orange);
        }

        .custom-presets-row {
          display: flex;
          flex-wrap: wrap;
          gap: 0.35rem;
          margin-top: 0.25rem;
        }

        .size-preset-pill {
          font-family: monospace;
          font-size: 0.68rem;
          padding: 0.25rem 0.5rem;
          background: #0f172a;
          border: 1px solid rgba(255, 255, 255, 0.12);
          color: #94a3b8;
          cursor: pointer;
          transition: all 0.15s ease;
        }

        .custom-presets-group {
          display: flex;
          flex-direction: column;
          gap: 0.35rem;
          margin-top: 0.35rem;
        }

        .presets-category-label {
          font-family: var(--font-heading);
          font-size: 0.65rem;
          letter-spacing: 0.8px;
          color: var(--primary-orange);
          font-weight: 700;
        }

        .avatar-header-btn {
          border-color: rgba(56, 189, 248, 0.4);
          color: #38bdf8;
        }

        .avatar-header-btn:hover {
          border-color: #38bdf8;
          color: #fff;
        }

        .size-preset-pill.avatar-pill {
          background: #06111f;
          border-color: rgba(56, 189, 248, 0.35);
          color: #38bdf8;
        }

        .size-preset-pill.avatar-pill:hover {
          background: #0c213d;
          border-color: #38bdf8;
          color: #fff;
        }

        .size-preset-pill.avatar-pill.active {
          background: rgba(56, 189, 248, 0.25);
          border-color: #38bdf8;
          color: #38bdf8;
          font-weight: 700;
        }

        .size-preset-pill:hover {
          background: #1e293b;
          color: #fff;
          border-color: rgba(255, 255, 255, 0.3);
        }

        .size-preset-pill.active {
          background: rgba(255, 106, 0, 0.15);
          color: var(--primary-orange);
          border-color: var(--primary-orange);
          font-weight: 700;
        }

        .param-grid-2 {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 1rem;
        }

        /* Transitions UI */
        .transition-control-group {
          background: rgba(255, 106, 0, 0.05);
          border: 2px dashed rgba(255, 106, 0, 0.4);
          padding: 0.9rem;
          margin: 0.25rem 0;
        }

        .transition-mode-badge {
          font-family: monospace;
          font-size: 0.72rem;
          font-weight: 700;
          color: var(--primary-orange);
          background: rgba(255, 106, 0, 0.15);
          border: 1px solid rgba(255, 106, 0, 0.45);
          padding: 0.15rem 0.5rem;
          letter-spacing: 0.5px;
        }

        .transition-pills-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 0.4rem;
        }

        @media (max-width: 600px) {
          .transition-pills-grid {
            grid-template-columns: repeat(2, 1fr);
          }
        }

        .transition-btn {
          text-align: center;
          font-weight: 600;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .transition-btn.active {
          background: var(--primary-orange) !important;
          color: #fff !important;
          border-color: #000 !important;
          box-shadow: 2px 2px 0 #000;
        }

        .transition-subcontrols {
          display: flex;
          flex-direction: column;
          gap: 0.65rem;
          margin-top: 0.65rem;
          padding-top: 0.65rem;
          border-top: 1px dashed var(--border-color);
        }

        .subcontrol-row {
          display: flex;
          flex-direction: column;
          gap: 0.3rem;
        }

        .subcontrol-label {
          font-family: var(--font-heading);
          font-size: 0.75rem;
          letter-spacing: 0.8px;
          color: var(--text-secondary);
        }

        .pill-btn.micro {
          font-size: 0.72rem;
          padding: 0.25rem 0.5rem;
          font-family: monospace;
        }

        .pill-btn.micro.active {
          background: var(--primary-orange);
          color: #fff;
          border-color: #000;
          box-shadow: 2px 2px 0 #000;
        }

        .checkbox-options-row {
          display: flex;
          flex-direction: column;
          gap: 0.5rem;
        }

        .checkbox-label {
          display: flex;
          align-items: center;
          gap: 0.6rem;
          font-family: var(--font-heading);
          font-size: 0.82rem;
          letter-spacing: 0.8px;
          cursor: pointer;
        }

        .generate-cta-wrap {
          margin-top: 0.5rem;
        }

        .studio-btn-primary {
          font-family: var(--font-body);
          font-weight: 700;
          letter-spacing: normal;
          background: var(--primary-orange);
          color: #000;
          border: 3px solid #000;
          box-shadow: 4px 4px 0 #000;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          transition: transform 0.15s, box-shadow 0.15s, background-color 0.15s;
        }

        .studio-btn-primary:hover:not(:disabled) {
          transform: translate(-2px, -2px);
          box-shadow: 6px 6px 0 #000;
          background: #ff7b1a;
        }

        .studio-btn-primary:active:not(:disabled) {
          transform: translate(2px, 2px);
          box-shadow: 2px 2px 0 #000;
        }

        .studio-btn-primary:disabled {
          opacity: 0.55;
          cursor: not-allowed;
          filter: grayscale(0.5);
        }

        .make-gif-btn {
          width: 100%;
          font-size: 1.05rem;
          letter-spacing: normal;
          padding: 0.9rem;
          text-align: center;
          justify-content: center;
        }

        /* Step Indicators & Giant Badges */
        .step-header-left {
          display: flex;
          align-items: center;
          gap: 1.25rem;
        }

        .step-giant-badge {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          width: 58px;
          height: 58px;
          min-width: 58px;
          background: var(--primary-orange);
          color: #000;
          border: 3px solid #000;
          box-shadow: 4px 4px 0 #000;
          transform: skewX(-6deg);
          user-select: none;
          transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.2s;
        }

        .step-giant-badge:hover {
          transform: skewX(-6deg) translateY(-2px);
          box-shadow: 6px 6px 0 #000;
        }

        .step-giant-tag {
          font-family: var(--font-heading);
          font-size: 0.65rem;
          font-weight: 800;
          letter-spacing: 2px;
          line-height: 1;
          color: #000;
          margin-top: 2px;
          opacity: 0.85;
        }

        .step-giant-num {
          font-family: var(--font-heading);
          font-size: 2.3rem;
          font-weight: 900;
          line-height: 0.9;
          letter-spacing: -1px;
          color: #000;
        }

        .step-giant-badge.step-1 {
          background: var(--primary-orange);
        }

        .step-giant-badge.step-2 {
          background: #007bff;
          color: #fff;
        }
        .step-giant-badge.step-2 .step-giant-tag,
        .step-giant-badge.step-2 .step-giant-num {
          color: #fff;
        }

        .step-giant-badge.step-3 {
          background: #00e676;
          color: #000;
        }
        .step-giant-badge.step-3 .step-giant-tag,
        .step-giant-badge.step-3 .step-giant-num {
          color: #000;
        }

        /* Workbench Section Container (Step 2) */
        .workbench-section-container {
          display: flex;
          flex-direction: column;
          gap: 1.25rem;
        }

        .workbench-section-head {
          background: var(--bg-card);
          border: 3px solid var(--text-primary);
          box-shadow: 8px 8px 0 var(--secondary-blue);
          padding: 1.25rem 1.5rem;
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 1rem;
        }

        /* Timeline Strip */
        .timeline-strip-container {
          background: var(--bg-card);
          border: 3px solid var(--text-primary);
          box-shadow: 8px 8px 0 var(--primary-orange);
          padding: 1.5rem;
          display: flex;
          flex-direction: column;
          gap: 1.25rem;
        }

        .timeline-strip-head {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 1rem;
          border-bottom: 2px solid var(--border-color);
          padding-bottom: 0.75rem;
        }

        .timeline-badge {
          font-family: var(--font-heading);
          font-size: 0.75rem;
          letter-spacing: 2px;
          color: var(--primary-orange);
        }

        .timeline-title {
          font-family: var(--font-heading);
          font-size: 1.6rem;
          letter-spacing: 1.5px;
          margin: 0;
        }

        .timeline-quick-actions {
          display: flex;
          gap: 0.6rem;
        }

        .action-pill-btn {
          font-family: var(--font-body);
          font-weight: 600;
          font-size: 0.82rem;
          letter-spacing: normal;
          padding: 0.45rem 0.9rem;
          background: transparent;
          border: 2px solid var(--text-primary);
          color: var(--text-primary);
          box-shadow: 2px 2px 0 var(--text-primary);
          cursor: pointer;
        }

        .action-pill-btn.add-btn {
          background: var(--secondary-blue);
          color: #fff;
          border-color: #000;
          box-shadow: 2px 2px 0 #000;
        }

        /* Multi Dropzone */
        .multi-dropzone {
          border: 3px dashed var(--border-color);
          background: rgba(0, 0, 0, 0.2);
          padding: 1.25rem;
          min-height: 200px;
          transition: all 0.2s ease;
        }

        .multi-dropzone.drag-over {
          border-color: var(--primary-orange);
          background: rgba(255, 106, 0, 0.08);
        }

        .dropzone-empty-hero {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 0.5rem;
          padding: 3rem 1rem;
          cursor: pointer;
        }

        .drop-icon {
          font-size: 2.2rem;
        }

        .drop-text {
          font-family: var(--font-heading);
          font-size: 1.3rem;
          letter-spacing: 1.5px;
        }

        .drop-sub {
          font-family: var(--font-body);
          font-size: 0.85rem;
          color: var(--text-secondary);
        }

        .timeline-cards-row {
          display: flex;
          gap: 1rem;
          overflow-x: auto;
          padding-bottom: 0.75rem;
          scrollbar-width: thin;
        }

        .frame-card {
          flex: 0 0 160px;
          background: var(--bg-primary);
          border: 2px solid var(--border-color);
          display: flex;
          flex-direction: column;
          cursor: pointer;
          transition: all 0.15s ease;
        }

        .frame-card:hover {
          border-color: var(--text-primary);
          transform: translateY(-2px);
        }

        .frame-card.active-frame {
          border-color: var(--primary-orange);
          box-shadow: 4px 4px 0 var(--primary-orange);
          transform: translateY(-2px);
        }

        .frame-card-top {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 0.35rem 0.5rem;
          background: var(--bg-card);
          border-bottom: 1px solid var(--border-color);
        }

        .frame-idx-badge {
          font-family: monospace;
          font-size: 0.75rem;
          font-weight: 700;
          color: var(--primary-orange);
        }

        .frame-card-mini-actions {
          display: flex;
          gap: 0.2rem;
        }

        .mini-btn {
          background: none;
          border: none;
          color: var(--text-primary);
          font-size: 0.7rem;
          cursor: pointer;
          padding: 0.1rem 0.2rem;
          min-width: 24px;
          min-height: 24px;
        }

        .mini-btn:hover { color: var(--primary-orange); }
        .mini-btn.del:hover { color: #ff3b30; }

        .frame-thumb-viewport {
          width: 100%;
          height: 120px;
          background: #000;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
        }

        .frame-thumb-viewport img {
          max-width: 100%;
          max-height: 100%;
          object-fit: contain;
        }

        .frame-card-foot {
          display: flex;
          align-items: center;
          gap: 0.3rem;
          padding: 0.4rem 0.5rem;
          background: var(--bg-card);
          border-top: 1px solid var(--border-color);
          font-family: monospace;
          font-size: 0.72rem;
        }

        .frame-delay-input {
          width: 55px;
          padding: 0.15rem 0.3rem;
          background: var(--bg-primary);
          border: 1px solid var(--border-color);
          color: var(--text-primary);
          font-family: monospace;
          font-size: 0.75rem;
        }

        .add-frame-tile {
          flex: 0 0 140px;
          border: 2px dashed var(--border-color);
          background: transparent;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 0.3rem;
          cursor: pointer;
          transition: all 0.15s ease;
        }

        .add-frame-tile:hover {
          border-color: var(--primary-orange);
          background: rgba(255, 106, 0, 0.06);
        }

        .add-glyph { font-size: 2rem; color: var(--primary-orange); }
        .add-txt { font-family: var(--font-heading); font-size: 0.85rem; letter-spacing: 1px; }

        /* Results Card */
        .gif-results-card {
          background: var(--bg-card);
          border: 4px solid var(--text-primary);
          box-shadow: 10px 10px 0 var(--primary-orange);
          padding: 1.75rem;
          display: flex;
          flex-direction: column;
          gap: 1.5rem;
        }

        .results-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 1rem;
          border-bottom: 2px solid var(--border-color);
          padding-bottom: 0.75rem;
        }

        .results-badge {
          font-family: var(--font-heading);
          font-size: 0.75rem;
          letter-spacing: 2px;
          color: var(--primary-orange);
        }

        .results-title {
          font-family: var(--font-heading);
          font-size: 2rem;
          letter-spacing: 1.5px;
          margin: 0;
        }

        .ready-timestamp-pill {
          font-family: monospace;
          font-size: 0.8rem;
          font-weight: 700;
          color: #00e676;
          background: rgba(0, 230, 118, 0.1);
          border: 1px solid rgba(0, 230, 118, 0.35);
          padding: 0.35rem 0.75rem;
          display: flex;
          align-items: center;
          gap: 0.55rem;
        }

        .ready-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #00e676;
          box-shadow: 0 0 6px #00e676;
        }

        .results-body {
          display: grid;
          grid-template-columns: 1fr 1.2fr;
          gap: 2rem;
          align-items: center;
        }

        .gif-result-preview-wrap {
          background: #000;
          border: 3px solid var(--text-primary);
          box-shadow: 6px 6px 0 #000;
          display: flex;
          align-items: center;
          justify-content: center;
          min-height: 320px;
          max-height: 440px;
          overflow: hidden;
        }

        .result-gif-img {
          max-width: 100%;
          max-height: 420px;
          object-fit: contain;
        }

        .results-meta-column {
          display: flex;
          flex-direction: column;
          gap: 1.5rem;
        }

        .stats-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 1rem;
        }

        .stat-card {
          background: var(--bg-primary);
          border: 2px solid var(--border-color);
          padding: 0.85rem;
          display: flex;
          flex-direction: column;
          gap: 0.2rem;
        }

        .stat-lbl {
          font-family: var(--font-heading);
          font-size: 0.72rem;
          letter-spacing: 1px;
          color: var(--text-secondary);
        }

        .stat-val {
          font-family: monospace;
          font-size: 1.15rem;
          font-weight: 700;
        }

        .stat-val.highlight {
          color: var(--primary-orange);
        }

        /* Animated Attention-Grabbing Download Ready Box */
        .download-ready-box {
          background: linear-gradient(135deg, rgba(0, 230, 118, 0.08) 0%, rgba(255, 106, 0, 0.08) 100%), #050b14;
          border: 3px solid #00e676;
          box-shadow: 6px 6px 0 #000, 0 0 20px rgba(0, 230, 118, 0.25);
          padding: 1.25rem;
          display: flex;
          flex-direction: column;
          gap: 1rem;
          animation: readyBoxPop 0.45s cubic-bezier(0.16, 1, 0.3, 1), readyBorderPulse 3s infinite ease-in-out;
          position: relative;
          overflow: hidden;
        }

        @keyframes readyBoxPop {
          0% {
            transform: scale(0.96) translateY(6px);
            opacity: 0.6;
          }
          100% {
            transform: scale(1) translateY(0);
            opacity: 1;
          }
        }

        @keyframes readyBorderPulse {
          0%, 100% {
            border-color: #00e676;
            box-shadow: 6px 6px 0 #000, 0 0 16px rgba(0, 230, 118, 0.25);
          }
          50% {
            border-color: var(--primary-orange);
            box-shadow: 6px 6px 0 #000, 0 0 26px rgba(255, 106, 0, 0.35);
          }
        }

        .ready-indicator-bar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 0.75rem;
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
          padding-bottom: 0.75rem;
        }

        .beacon-cluster {
          display: flex;
          align-items: center;
          gap: 0.65rem;
        }

        .beacon-wrap {
          position: relative;
          width: 14px;
          height: 14px;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .beacon-core {
          width: 10px;
          height: 10px;
          background: #00e676;
          border-radius: 50%;
          box-shadow: 0 0 8px #00e676;
          position: relative;
          z-index: 2;
        }

        .beacon-wave {
          position: absolute;
          top: 50%;
          left: 50%;
          width: 10px;
          height: 10px;
          margin: -5px 0 0 -5px;
          border-radius: 50%;
          border: 2px solid #00e676;
          animation: beaconPulse 1.8s cubic-bezier(0.25, 0.46, 0.45, 0.94) infinite;
        }

        @keyframes beaconPulse {
          0% {
            transform: scale(1);
            opacity: 1;
          }
          100% {
            transform: scale(3.2);
            opacity: 0;
          }
        }

        .beacon-text {
          font-family: var(--font-heading);
          font-size: 0.95rem;
          letter-spacing: 1.5px;
          color: #00e676;
          font-weight: 700;
        }

        .ready-time-tag {
          font-family: monospace;
          font-size: 0.78rem;
          color: #cbd5e1;
          background: rgba(255, 255, 255, 0.06);
          padding: 0.25rem 0.6rem;
          border: 1px solid rgba(255, 255, 255, 0.12);
          letter-spacing: 0.5px;
        }

        /* Proper Hero Download Button */
        .studio-download-hero-btn {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 0.9rem;
          width: 100%;
          padding: 1rem 1.75rem;
          background: var(--primary-orange);
          color: #000;
          border: 3px solid #000;
          box-shadow: 6px 6px 0 #000;
          text-decoration: none;
          font-family: var(--font-body);
          font-size: 1.1rem;
          letter-spacing: normal;
          font-weight: 700;
          cursor: pointer;
          transform: skewX(-4deg);
          transition: transform 0.15s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.15s, background-color 0.15s;
          animation: dlButtonThrob 3s infinite ease-in-out;
        }

        @keyframes dlButtonThrob {
          0%, 100% {
            box-shadow: 6px 6px 0 #000;
          }
          50% {
            box-shadow: 6px 6px 0 #000, 0 0 22px rgba(255, 106, 0, 0.45);
          }
        }

        .studio-download-hero-btn:hover {
          background: #ff7f24;
          color: #000;
          transform: skewX(-4deg) translate(-3px, -3px);
          box-shadow: 9px 9px 0 #000;
        }

        .studio-download-hero-btn:active {
          transform: skewX(-4deg) translate(2px, 2px);
          box-shadow: 2px 2px 0 #000;
        }

        .dl-icon-bob {
          display: inline-block;
          font-size: 1.4rem;
          animation: arrowBob 1.2s infinite ease-in-out;
        }

        @keyframes arrowBob {
          0%, 100% {
            transform: translateY(0);
          }
          50% {
            transform: translateY(4px);
          }
        }

        .dl-hero-text {
          letter-spacing: normal;
        }

        .dl-hero-badge {
          font-family: monospace;
          font-size: 0.85rem;
          font-weight: 800;
          background: #000;
          color: #fff;
          padding: 0.2rem 0.55rem;
          border: 1px solid rgba(255, 255, 255, 0.3);
          letter-spacing: 0.5px;
        }

        /* Secondary Actions inside Ready Box */
        .results-secondary-actions {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
          gap: 0.85rem;
        }

        /* Pro: video export and captions */
        /* Secondary to the GIF download: outlined, not filled. */
        .action-secondary-btn.gif-video-cta {
          background: var(--bg-primary);
          color: var(--text-primary);
          border-color: var(--primary-orange);
        }
        .action-secondary-btn.gif-video-cta:hover:not(:disabled) {
          color: var(--primary-orange);
          transform: translateY(-2px);
          box-shadow: 6px 6px 0 #000;
        }
        .action-secondary-btn:disabled { opacity: 0.6; cursor: not-allowed; }
        .gif-video-notice {
          margin: 0.75rem 0 0;
          font-family: var(--font-body);
          font-size: 0.875rem;
          color: var(--text-secondary);
        }
        .gif-caption-controls {
          display: flex;
          flex-direction: column;
          gap: 0.65rem;
        }
        .gif-caption-input {
          width: 100%;
          min-height: 44px;
          padding: 0.55rem 0.75rem;
          background: var(--bg-primary);
          border: 2px solid var(--border-color);
          color: var(--text-primary);
          font-family: var(--font-body);
          font-size: 1rem;
        }
        .gif-caption-input:focus { outline: none; border-color: var(--primary-orange); }
        .gif-caption-font select {
          min-height: 40px;
          padding: 0.35rem 0.5rem;
          background: var(--bg-primary);
          border: 2px solid var(--border-color);
          color: var(--text-primary);
          font-family: var(--font-body);
          font-size: 0.9rem;
        }
        .gif-caption-locked {
          align-self: flex-start;
          display: inline-flex;
          align-items: center;
          gap: 0.4rem;
          min-height: 40px;
        }
        .gif-caption-locked:hover { border-color: var(--primary-orange); color: var(--primary-orange); }

        /* Pro: video to GIF, look & crop, size limit */
        .gif-import-notice {
          margin: 0 0 0.75rem;
          font-family: var(--font-body);
          font-size: 0.9rem;
          font-weight: 600;
          color: #34d399;
        }
        .gif-video-clip {
          display: grid;
          grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr);
          gap: 1.1rem;
          align-items: start;
          margin: 0 0 1rem;
          padding: 1rem;
          border: 2px solid var(--primary-orange);
          background: var(--bg-primary);
          box-shadow: 5px 5px 0 #000;
        }
        .gif-clip-video { width: 100%; max-height: 360px; background: #000; display: block; }
        .gif-clip-controls { display: flex; flex-direction: column; gap: 0.7rem; min-width: 0; }
        .gif-clip-range {
          display: grid;
          grid-template-columns: 5.5rem minmax(0, 1fr) 4.5rem;
          align-items: center;
          gap: 0.6rem;
          font-family: var(--font-body);
          font-size: 0.78rem;
          font-weight: 700;
          letter-spacing: 0.04em;
          color: var(--text-secondary);
        }
        .gif-clip-range b { text-align: right; color: var(--text-primary); font-variant-numeric: tabular-nums; }
        .gif-clip-count { margin: 0; font-family: var(--font-body); font-size: 0.85rem; color: var(--text-secondary); }
        .gif-clip-actions { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
        .gif-clip-add { width: auto; padding-inline: 1.4rem; }
        .gif-tint-row { display: flex; align-items: center; gap: 0.6rem; }
        .gif-tint-row input[type="color"] { width: 44px; height: 32px; padding: 0; border: 2px solid var(--border-color); background: none; cursor: pointer; }
        .gif-tint-row b { font-family: var(--font-body); font-size: 0.8rem; }
        .gif-fit-box { margin-top: 0.9rem; }
        .gif-fit-custom {
          display: inline-flex;
          align-items: center;
          gap: 0.5rem;
          margin-top: 0.6rem;
          font-family: var(--font-body);
          font-size: 0.8rem;
          font-weight: 700;
        }
        .gif-fit-custom input {
          width: 7ch;
          box-sizing: content-box;
          padding: 0.35rem 0.5rem;
          background: var(--bg-primary);
          border: 2px solid var(--border-color);
          color: var(--text-primary);
          font: 600 0.9rem var(--font-body);
        }
        .action-secondary-btn.gif-fit-btn { display: inline-flex; align-items: center; gap: 0.45rem; width: auto; margin-top: 0.75rem; padding-inline: 1.2rem; }
        .gif-fit-notice { display: block; margin-top: 0.65rem; font-family: var(--font-body); line-height: 1.45; }
        .gif-fit-notice.warn { color: #fbbf24; background: rgba(120, 53, 15, 0.35); border-color: rgba(251, 191, 36, 0.45); }
        @media (max-width: 760px) {
          .gif-video-clip { grid-template-columns: 1fr; }
          .gif-clip-range { grid-template-columns: 4.2rem minmax(0, 1fr) 4rem; }
        }

        .action-secondary-btn {
          font-family: var(--font-body);
          font-weight: 600;
          font-size: 0.95rem;
          letter-spacing: normal;
          padding: 0.75rem 1rem;
          border: 2px solid #000;
          box-shadow: 4px 4px 0 #000;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 0.5rem;
          transition: transform 0.15s, box-shadow 0.15s, background-color 0.15s;
        }

        .action-secondary-btn.compress-cta {
          background: #007bff;
          color: #fff;
        }

        .action-secondary-btn.compress-cta:hover {
          background: #1a8aff;
          transform: translateY(-2px);
          box-shadow: 6px 6px 0 #000;
        }

        .action-secondary-btn.tab-cta {
          background: var(--bg-primary);
          color: var(--text-primary);
          border-color: var(--border-color);
        }

        .action-secondary-btn.tab-cta:hover {
          background: #1e293b;
          transform: translateY(-2px);
          box-shadow: 6px 6px 0 #000;
        }

        /* Quick GIF Compression Box & Send to Compressor */
        .gif-compress-box {
          background: #090e18;
          border: 1px solid rgba(255, 106, 0, 0.35);
          box-shadow: 4px 4px 0 rgba(0, 0, 0, 0.4);
          padding: 0.9rem 1rem;
          display: flex;
          flex-direction: column;
          gap: 0.65rem;
        }

        .compress-box-header {
          display: flex;
          flex-direction: column;
          gap: 0.25rem;
        }

        .compress-box-title {
          font-family: var(--font-heading);
          font-size: 0.88rem;
          letter-spacing: 1px;
          color: var(--primary-orange);
        }

        .compress-box-sub {
          font-size: 0.75rem;
          color: #94a3b8;
          line-height: 1.4;
        }

        .compress-presets-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 0.5rem;
        }

        .compress-action-pill {
          font-family: monospace;
          font-size: 0.72rem;
          font-weight: 700;
          padding: 0.35rem 0.65rem;
          background: #111a2e;
          border: 1px solid rgba(255, 255, 255, 0.15);
          color: #e2e8f0;
          cursor: pointer;
          transition: all 0.15s ease;
        }

        .compress-action-pill:hover:not(:disabled) {
          background: #1e293b;
          border-color: var(--primary-orange);
          color: #fff;
        }

        .compress-action-pill.active {
          background: rgba(255, 106, 0, 0.2);
          border-color: var(--primary-orange);
          color: var(--primary-orange);
        }

        .compress-action-pill.reset {
          background: #0a0f1d;
          border-color: rgba(255, 255, 255, 0.1);
          color: #94a3b8;
        }

        .opt-notice-badge {
          font-family: monospace;
          font-size: 0.75rem;
          font-weight: 700;
          color: #34d399;
          background: rgba(6, 78, 59, 0.35);
          border: 1px solid rgba(52, 211, 153, 0.4);
          padding: 0.35rem 0.65rem;
          border-radius: 2px;
          display: inline-block;
        }

        .send-compressor-btn {
          background: #0284c7 !important;
          color: #fff !important;
          border: 2px solid #000 !important;
          box-shadow: 4px 4px 0 #000 !important;
          font-size: 1.05rem;
          padding: 0.85rem 1.4rem;
          cursor: pointer;
          transition: all 0.15s ease;
        }

        .send-compressor-btn:hover {
          background: #0369a1 !important;
          transform: translate(-2px, -2px);
          box-shadow: 6px 6px 0 #000 !important;
        }

        .sent-compressor-pill {
          font-family: monospace;
          font-size: 0.8rem;
          font-weight: 700;
          color: #38bdf8;
          background: #0c1b33;
          border: 1px solid rgba(56, 189, 248, 0.4);
          padding: 0.5rem 0.85rem;
          text-align: center;
          animation: fadeIn 0.2s ease;
        }

        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(-4px); }
          to { opacity: 1; transform: translateY(0); }
        }

        @media (max-width: 1024px) {
          .studio-specs-banner {
            grid-template-columns: 1fr;
          }
          .gif-workbench-grid {
            grid-template-columns: 1fr;
          }
          .results-body {
            grid-template-columns: 1fr;
          }
          .gif-main-title {
            font-size: 2.4rem;
          }
        }

        @media (max-width: 480px) {
          .studio-download-hero-btn {
            gap: 0.6rem;
            padding: 0.9rem 1rem;
            font-size: 1rem;
          }
          .dl-hero-text,
          .dl-hero-badge {
            white-space: nowrap;
          }
          .ctrl-btn {
            padding: 0.5rem 0.75rem;
          }
        }

        @media (max-width: 768px) {
          .studio-gif-section {
            padding: 4rem 1rem;
          }
          .param-grid-2 {
            grid-template-columns: 1fr;
          }
          .stats-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </section>
  );
};

export default AnimatedGifMaker;
