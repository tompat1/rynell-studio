import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import samplePortrait from '../assets/studio_portrait.jpg';
import { createZipArchive } from '../utils/imageCompressor';
import { triggerBlobDownload } from '../utils/downloadHelper';
import PostExportLine from './PostExportLine';
import { trackExport, trackToolStart } from '../utils/analytics';
import { DEFAULT_BADGE_FONT, curvedTextGeometry, curvedTextSweep, drawRoundedRectPath, drawCurvedText, ensureHashtag, hexToRgba } from '../utils/frameDrawing';
import {
  BADGE_FONTS,
  PREMIUM_FRAME_IDS,
  PREMIUM_FRAME_STYLES,
  badgeFontSpec,
  drawCredit,
  drawPremiumFrame,
  ensureBadgeFont,
  isProBadgeFont
} from '../pro/premiumFrames';
import { ANIMATION_MOTIONS, pickVideoType, recordAnimatedVideo, renderAnimatedGif } from '../pro/animatedExport';
import { usePro } from '../pro/ProContext';
import ProBadge from '../pro/ProBadge';
import ProHint, { useProHint } from '../pro/ProHint';
import { MAX_SAVED_PRESETS, readSavedPresets, writeSavedPresets } from '../pro/presetStore';
import { PHOTO_BACKDROPS, PHOTO_LOOKS, applyPhotoLook, drawBackdrop } from '../pro/photoLooks';
import { BANNER_SIZES, BANNER_TEXT_MAX, drawBanner } from '../pro/banner';

const OUTPUT_SIZE = 1080;
const MAX_PHOTOS = 6;
const DEFAULT_EDGE_SOFTNESS = 35;

const FRAME_STYLES = [
  { id: 'arc', label: 'Arc', icon: <i className="ph ph-circle-half" aria-hidden="true" />, desc: 'Tapered bottom arc with curved #badge copy' },
  { id: 'ring', label: 'Ring', icon: <i className="ph ph-circle" aria-hidden="true" />, desc: 'Full 360° perimeter ring with curved #badge copy' },
  { id: 'badge', label: 'Badge', icon: <i className="ph ph-tag" aria-hidden="true" />, desc: 'Bottom pill tag badge with crisp horizontal #copy' },
  { id: 'gradient', label: 'Gradient', icon: <i className="ph ph-circle-dashed" aria-hidden="true" />, desc: 'Multi-stop gradient perimeter ring (no text)' },
  { id: 'none', label: 'None', icon: <i className="ph ph-prohibit" aria-hidden="true" />, desc: 'Clean portrait with no frame or text overlay' }
];

const ALL_FRAME_STYLES = [...FRAME_STYLES, ...PREMIUM_FRAME_STYLES];

const FRAME_PRESETS = [
  { id: 'open', label: '#OPEN TO WORK', text: '#OPEN TO WORK', color: '#18864B', secondaryColor: '#00E5FF', textColor: '#FFFFFF' },
  { id: 'hiring', label: '#HIRING', text: '#HIRING', color: '#7B45E7', secondaryColor: '#FF4D6D', textColor: '#FFFFFF' },
  { id: 'freelance', label: '#FREELANCE', text: '#FREELANCE', color: '#FF6A00', secondaryColor: '#FFB400', textColor: '#FFFFFF' },
  { id: 'connect', label: '#CONNECT', text: '#CONNECT', color: '#0A66C2', secondaryColor: '#00E5FF', textColor: '#FFFFFF' },
  { id: 'creator', label: '#CREATOR', text: '#CREATOR', color: '#22A559', secondaryColor: '#FFB400', textColor: '#FFFFFF' },
  { id: 'speaker', label: '#SPEAKER', text: '#SPEAKER', color: '#E11D48', secondaryColor: '#FF6A00', textColor: '#FFFFFF' },
  { id: 'mentor', label: '#MENTOR', text: '#MENTOR', color: '#D97706', secondaryColor: '#7B45E7', textColor: '#FFFFFF' }
];

const BG_COLOR_SWATCHES = [
  { id: 'transparent', label: 'TRANSPARENT', value: 'transparent' },
  { id: 'white', label: 'WHITE', value: '#FFFFFF' },
  { id: 'black', label: 'BLACK', value: '#0B0D13' },
  { id: 'orange', label: 'ORANGE', value: '#FF6A00' },
  { id: 'blue', label: 'BLUE', value: '#0A66C2' },
  { id: 'purple', label: 'PURPLE', value: '#7B45E7' },
  { id: 'green', label: 'GREEN', value: '#18864B' },
  { id: 'yellow', label: 'GOLD', value: '#FFB400' },
  { id: 'cyan', label: 'CYAN', value: '#00B8D9' },
  { id: 'rose', label: 'ROSE', value: '#E11D48' },
  { id: 'slate', label: 'SLATE', value: '#CBD5E1' }
];

const SOCIAL_ICONS = {
  linkedin: <i className="ph ph-linkedin-logo" aria-hidden="true" />,
  instagram: <i className="ph ph-instagram-logo" aria-hidden="true" />,
  tiktok: <i className="ph ph-tiktok-logo" aria-hidden="true" />,
  slack: <i className="ph ph-slack-logo" aria-hidden="true" />,
  facebook: <i className="ph ph-facebook-logo" aria-hidden="true" />,
  x: <i className="ph ph-x-logo" aria-hidden="true" />,
  threads: <i className="ph ph-threads-logo" aria-hidden="true" />,
  discord: <i className="ph ph-discord-logo" aria-hidden="true" />,
  whatsapp: <i className="ph ph-whatsapp-logo" aria-hidden="true" />,
  youtube: <i className="ph ph-youtube-logo" aria-hidden="true" />
};

const SOCIAL_PLATFORMS = [
  {
    id: 'linkedin',
    name: 'LinkedIn',
    shortName: 'IN',
    size: 1080,
    shape: 'circle',
    safeScale: 1,
    accent: '#0A66C2',
    bio: 'Helping founders tell their story | Carousels, content and personal brand',
    meta: 'Stockholm, Sweden · 500+ connections',
    actionPrimary: 'Open to',
    actionSecondary: 'Add section'
  },
  {
    id: 'instagram',
    name: 'Instagram',
    shortName: 'IG',
    size: 1080,
    shape: 'circle',
    safeScale: 0.96,
    storyRing: true,
    accent: '#E1306C',
    bio: 'Visual Systems & Brutalist Brand Direction ⚡ New drops weekly',
    meta: '14.8K followers · 312 posts',
    actionPrimary: 'Follow',
    actionSecondary: 'Message'
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    shortName: 'TT',
    size: 1080,
    shape: 'circle',
    safeScale: 0.97,
    accent: '#00F2FE',
    bio: 'Daily design breakdowns & creative workflows 🎬',
    meta: '84.2K Followers · 1.2M Likes',
    actionPrimary: 'Follow',
    actionSecondary: 'Share'
  },
  {
    id: 'slack',
    name: 'Slack',
    shortName: 'SL',
    size: 1024, // Slack's help: 512–1024 px
    shape: 'rounded-square',
    safeScale: 0.92,
    statusDot: '#2BAC76',
    accent: '#FFFFFF',
    bio: 'Staff Product & Brand Designer — Available for design reviews',
    meta: '🟢 Active · Local time 14:30 CET',
    actionPrimary: 'Message',
    actionSecondary: 'Huddle'
  },
  {
    id: 'facebook',
    name: 'Facebook',
    shortName: 'FB',
    size: 1080,
    shape: 'circle',
    safeScale: 0.96,
    accent: '#1877F2',
    bio: 'Creative Director & Founder at Rynell Studio.',
    meta: '4.9K friends · Stockholm',
    actionPrimary: 'Add friend',
    actionSecondary: 'Message'
  },
  {
    id: 'x',
    name: 'X',
    shortName: 'X',
    size: 1080,
    shape: 'circle',
    safeScale: 0.98,
    accent: '#1D9BF0',
    bio: 'Building visual tools, AI workflows & sharp brand systems.',
    meta: 'Joined March 2019 · 18.4K Followers',
    actionPrimary: 'Follow',
    actionSecondary: 'Notify'
  },
  {
    id: 'threads',
    name: 'Threads',
    shortName: 'TH',
    size: 1080,
    shape: 'circle',
    safeScale: 0.96,
    accent: '#FFFFFF',
    bio: 'Short thoughts on design systems, typography & creative direction.',
    meta: '9,420 followers · rynell.studio',
    actionPrimary: 'Follow',
    actionSecondary: 'Mention'
  },
  {
    id: 'discord',
    name: 'Discord',
    shortName: 'DC',
    size: 1080,
    shape: 'circle',
    safeScale: 0.94,
    statusDot: '#23A55A',
    accent: '#5865F2',
    bio: 'Design lab lead · Sharing shaders, vectors & UI kits in #showcase',
    meta: 'Online · Playing Figma / Vite',
    actionPrimary: 'Send Message',
    actionSecondary: 'Add Friend'
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    shortName: 'WA',
    size: 1080,
    shape: 'circle',
    safeScale: 0.97,
    accent: '#25D366',
    bio: 'Hey there! I am using WhatsApp for studio client check-ins.',
    meta: '+46 70 123 45 67 · Business Account',
    actionPrimary: 'Message',
    actionSecondary: 'Voice Call'
  },
  {
    id: 'youtube',
    name: 'YouTube',
    shortName: 'YT',
    size: 1080,
    shape: 'circle',
    safeScale: 0.98,
    accent: '#FF0000',
    bio: 'Tutorials on brutalist web design, AI creative tooling & motion.',
    meta: '@yourname · 42.5K subscribers · 94 videos',
    actionPrimary: 'Subscribe',
    actionSecondary: 'Join'
  }
];

const createPhotoEntry = ({
  id,
  name,
  src,
  zoom = 1,
  offsetX = 0,
  offsetY = 0,
  rotation = 0,
  mirrorX = false,
  mirrorY = false,
  bgRemoved = false,
  bgColor = 'transparent',
  edgeSoftness = DEFAULT_EDGE_SOFTNESS
}) => ({
  backdrop: null, // Pro: a PHOTO_BACKDROPS id drawn behind the cut-out
  look: 'none', // Pro: a PHOTO_LOOKS id
  lookStrength: 100,
  id,
  name,
  originalSrc: src,
  cutoutSrc: null,
  zoom,
  offsetX,
  offsetY,
  rotation,
  mirrorX,
  mirrorY,
  bgRemoved,
  bgColor,
  edgeSoftness
});

/**
 * Generates a high-contrast monochrome studio variant of the sample portrait
 * so the user immediately has 2 photos to compare out of the box (as in the reference UI),
 * while still allowing up to 6 custom photo uploads.
 */
const createMonochromeSampleVariant = (src) =>
  new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const w = img.naturalWidth || 640;
        const h = img.naturalHeight || 640;
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          const contrasted = Math.max(0, Math.min(255, (lum - 128) * 1.28 + 136));
          d[i] = contrasted;
          d[i + 1] = contrasted;
          d[i + 2] = contrasted;
        }
        ctx.putImageData(imgData, 0, 0);
        resolve(canvas.toDataURL('image/jpeg', 0.9));
      } catch {
        resolve(src);
      }
    };
    img.onerror = () => resolve(src);
    img.src = src;
  });

/**
 * 100% In-Browser Portrait Background Removal Engine.
 * Combines perimeter background color clustering, edge-connected flood fill,
 * portrait spatial silhouette weighting, and soft alpha edge feathering.
 */
// Fallback when the person model can't run here: removes pixels matching the edge colours.
const removeBackgroundByEdgeColour = (imageSrc, tolerance = 38) =>
  new Promise((resolve) => {
    if (!imageSrc) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const origW = img.naturalWidth || img.width || 600;
        const origH = img.naturalHeight || img.height || 600;
        const maxSegDim = 560;
        const scale = Math.min(1, maxSegDim / Math.max(origW, origH));
        const w = Math.max(64, Math.round(origW * scale));
        const h = Math.max(64, Math.round(origH * scale));

        const segCanvas = document.createElement('canvas');
        segCanvas.width = w;
        segCanvas.height = h;
        const segCtx = segCanvas.getContext('2d', { willReadFrequently: true });
        segCtx.drawImage(img, 0, 0, w, h);

        const imgData = segCtx.getImageData(0, 0, w, h);
        const data = imgData.data;

        // 1. Sample background pixels along top, left, right, and upper-bottom edges
        const samples = [];
        const step = Math.max(2, Math.floor(Math.min(w, h) / 36));
        const pushSample = (x, y) => {
          const idx = (y * w + x) * 4;
          if (data[idx + 3] < 32) return;
          samples.push([data[idx], data[idx + 1], data[idx + 2]]);
        };

        for (let x = 0; x < w; x += step) {
          pushSample(x, 0);
          pushSample(x, Math.min(h - 1, 2));
        }
        for (let y = 0; y < Math.floor(h * 0.82); y += step) {
          pushSample(0, y);
          pushSample(w - 1, y);
        }

        if (samples.length === 0) {
          resolve(imageSrc);
          return;
        }

        // Build representative background clusters via simple k-means-like bucketing
        const clusters = [];
        const clusterRadius = 28;
        for (const s of samples) {
          let found = false;
          for (const c of clusters) {
            const dr = s[0] - c.r;
            const dg = s[1] - c.g;
            const db = s[2] - c.b;
            const dist = Math.sqrt(dr * dr + dg * dg + db * db);
            if (dist < clusterRadius) {
              c.r = (c.r * c.count + s[0]) / (c.count + 1);
              c.g = (c.g * c.count + s[1]) / (c.count + 1);
              c.b = (c.b * c.count + s[2]) / (c.count + 1);
              c.count += 1;
              found = true;
              break;
            }
          }
          if (!found) {
            clusters.push({ r: s[0], g: s[1], b: s[2], count: 1 });
          }
        }
        clusters.sort((a, b) => b.count - a.count);
        const topClusters = clusters.slice(0, 5);

        const colorDistToBg = (r, g, b) => {
          let minD = Infinity;
          for (let i = 0; i < topClusters.length; i++) {
            const c = topClusters[i];
            const dr = r - c.r;
            const dg = g - c.g;
            const db = b - c.b;
            // Perceptual weighted Euclidean distance
            const d = Math.sqrt(0.3 * dr * dr + 0.59 * dg * dg + 0.11 * db * db);
            if (d < minD) minD = d;
          }
          return minD;
        };

        // 2. Flood-fill from outer border with portrait silhouette protection
        const visited = new Uint8Array(w * h);
        const bgMask = new Float32Array(w * h); // 1 = background, 0 = foreground
        const queue = new Int32Array(w * h);
        let qHead = 0;
        let qTail = 0;

        const enqueue = (x, y) => {
          if (x < 0 || x >= w || y < 0 || y >= h) return;
          const pos = y * w + x;
          if (visited[pos]) return;
          visited[pos] = 1;
          queue[qTail++] = pos;
        };

        // Seed top, left, right edges, and bottom corners (leaving center bottom for torso)
        for (let x = 0; x < w; x++) {
          enqueue(x, 0);
          if (x < w * 0.16 || x > w * 0.84) {
            enqueue(x, h - 1);
          }
        }
        for (let y = 0; y < h; y++) {
          enqueue(0, y);
          enqueue(w - 1, y);
        }

        const baseThreshold = Math.max(12, Math.min(85, tolerance));

        while (qHead < qTail) {
          const pos = queue[qHead++];
          const x = pos % w;
          const y = (pos - x) / w;
          const idx = pos * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];

          // Spatial prior: protect central head & shoulders ellipse
          const nx = (x / w - 0.5) / 0.34;
          const nyHead = (y / h - 0.42) / 0.32;
          const nyTorso = (y / h - 0.86) / 0.36;
          const inHeadCore = nx * nx + nyHead * nyHead < 0.55;
          const inTorsoCore = (x / w - 0.5) * (x / w - 0.5) / (0.42 * 0.42) + nyTorso * nyTorso < 0.58;

          const localMultiplier = (inHeadCore || inTorsoCore) ? 0.52 : 1.08;
          const distBg = colorDistToBg(r, g, b);

          if (distBg <= baseThreshold * localMultiplier) {
            bgMask[pos] = 1;
            enqueue(x + 1, y);
            enqueue(x - 1, y);
            enqueue(x, y + 1);
            enqueue(x, y - 1);
          }
        }

        // 3. Soften & feather the mask boundary (2-pass box blur on alpha)
        const alpha = new Float32Array(w * h);
        for (let i = 0; i < w * h; i++) {
          alpha[i] = 1 - bgMask[i];
        }

        const smoothed = new Float32Array(w * h);
        for (let y = 1; y < h - 1; y++) {
          for (let x = 1; x < w - 1; x++) {
            const p = y * w + x;
            const sum =
              alpha[p] * 4 +
              alpha[p - 1] * 2 +
              alpha[p + 1] * 2 +
              alpha[p - w] * 2 +
              alpha[p + w] * 2 +
              alpha[p - w - 1] +
              alpha[p - w + 1] +
              alpha[p + w - 1] +
              alpha[p + w + 1];
            smoothed[p] = sum / 16;
          }
        }

        for (let i = 0; i < w * h; i++) {
          const a = smoothed[i];
          data[i * 4 + 3] = Math.round(Math.max(0, Math.min(1, (a - 0.12) / 0.82)) * 255);
        }
        segCtx.putImageData(imgData, 0, 0);

        // Render full-resolution cutout using compositing
        const outCanvas = document.createElement('canvas');
        outCanvas.width = origW;
        outCanvas.height = origH;
        const outCtx = outCanvas.getContext('2d');
        outCtx.imageSmoothingEnabled = true;
        outCtx.imageSmoothingQuality = 'high';
        outCtx.drawImage(segCanvas, 0, 0, origW, origH);
        outCtx.globalCompositeOperation = 'source-in';
        outCtx.drawImage(img, 0, 0, origW, origH);

        resolve(outCanvas.toDataURL('image/png'));
      } catch {
        resolve(imageSrc);
      }
    };
    img.onerror = () => resolve(imageSrc);
    img.src = imageSrc;
  });

// Background removal: the MediaPipe person model (src/utils/personSegmenter.js) first, the
// edge-colour method only if the model can't load or run in this browser.
const removeImageBackgroundLocal = async (imageSrc, softness = DEFAULT_EDGE_SOFTNESS) => {
  try {
    const { cutOutPerson } = await import('../utils/personSegmenter');
    return await cutOutPerson(imageSrc, softness);
  } catch {
    return removeBackgroundByEdgeColour(imageSrc);
  }
};

const segmenterNeedsDownload = async () => {
  try {
    const { isSegmenterReady } = await import('../utils/personSegmenter');
    return !isSegmenterReady();
  } catch {
    return false;
  }
};

/** Draws the portrait with its zoom, pan, rotation and mirroring, covering a size × size square. */
const drawPortrait = (ctx, imageElement, size, { zoom = 1, offsetX = 0, offsetY = 0, rotation = 0, mirrorX = false, mirrorY = false }) => {
  const center = size / 2;
  const imgW = imageElement.naturalWidth || imageElement.width || size;
  const imgH = imageElement.naturalHeight || imageElement.height || size;
  const coverScale = Math.max(size / imgW, size / imgH) * zoom;
  const drawWidth = imgW * coverScale;
  const drawHeight = imgH * coverScale;
  const travelX = Math.max(0, (drawWidth - size) / 2) + size * 0.24;
  const travelY = Math.max(0, (drawHeight - size) / 2) + size * 0.24;
  const panX = (offsetX / 100) * travelX;
  const panY = (offsetY / 100) * travelY;

  ctx.save();
  ctx.translate(center + panX, center + panY);
  if (rotation) {
    ctx.rotate((rotation * Math.PI) / 180);
  }
  if (mirrorX || mirrorY) {
    ctx.scale(mirrorX ? -1 : 1, mirrorY ? -1 : 1);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(imageElement, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
  ctx.restore();
};

/**
 * Core deterministic frame & portrait renderer.
 * Supports all 5 frame styles (arc, ring, badge, gradient, none),
 * rotation, horizontal/vertical mirroring, background removal, background color,
 * outer border ring, and platform-specific safe scaling.
 */
const renderFrameToCanvas = (canvas, imageElement, config) => {
  const {
    size = OUTPUT_SIZE,
    frameStyle = 'arc',
    badgeText = '#OPEN TO WORK',
    arcColor = '#18864B',
    secondaryColor = '#00E5FF',
    textColor = '#FFFFFF',
    zoom = 1,
    offsetX = 0,
    offsetY = 0,
    rotation = 0,
    mirrorX = false,
    mirrorY = false,
    arcWidth = 136,
    fontSize = 56,
    bgColor = 'transparent',
    borderWidth = 0,
    borderColor = '#FFFFFF',
    includeGuide = false,
    guideShape = 'circle',
    safeScale = 1,
    badgeFont = 'studio',
    textAngle = 0, // degrees the curved badge text (and the arc band) is turned from its default
    motion = null,
    phase = 0,
    credit = false,
    backdrop = null, // Pro: drawn instead of the flat colour, behind a cut-out
    backdropImage = null // the original photo, for the 'blur' backdrop
  } = config;
  const font = badgeFontSpec(badgeFont);

  const ctx = canvas.getContext('2d');
  if (!ctx || !imageElement) return;

  canvas.width = size;
  canvas.height = size;
  ctx.clearRect(0, 0, size, size);

  const scaleRatio = size / OUTPUT_SIZE;
  const center = size / 2;

  const transform = { zoom, offsetX, offsetY, rotation, mirrorX, mirrorY };

  // 1. Background: a Pro backdrop, or the flat colour
  if (backdrop) {
    drawBackdrop(ctx, size, {
      backdrop,
      base: bgColor,
      primary: arcColor,
      secondary: secondaryColor,
      drawPhoto: backdropImage ? (c, s) => drawPortrait(c, backdropImage, s, transform) : null
    });
  } else if (bgColor && bgColor !== 'transparent') {
    ctx.save();
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, size, size);
    ctx.restore();
  }

  // 2. Transformed Portrait (Zoom, Pan, Rotate, Mirror)
  drawPortrait(ctx, imageElement, size, transform);

  // 3. Frame Overlay (scaled by platform safeScale so Slack rounded squares or small avatars never clip)
  const effectiveScale = scaleRatio * safeScale;
  const scaledArcWidth = arcWidth * effectiveScale;
  const scaledFontSize = fontSize * effectiveScale;
  const formattedText = ensureHashtag(badgeText);
  const hasCopy = formattedText.length > 1;

  // Animated export (Pro): move the whole frame layer, never the photo.
  ctx.save();
  if (motion === 'spin' || motion === 'pulse') {
    ctx.translate(center, center);
    if (motion === 'spin') {
      ctx.rotate(phase * Math.PI * 2);
    } else {
      const k = 1 - 0.03 * (1 - Math.cos(phase * Math.PI * 2)) / 2;
      ctx.scale(k, k);
    }
    ctx.translate(-center, -center);
  }

  if (PREMIUM_FRAME_IDS.has(frameStyle)) {
    drawPremiumFrame(ctx, {
      frameStyle,
      size,
      scale: effectiveScale,
      arcWidth: scaledArcWidth,
      fontSize: scaledFontSize,
      text: formattedText,
      hasCopy,
      arcColor,
      secondaryColor,
      textColor,
      font,
      phase: motion ? phase : 0,
      textAngle
    });
  } else if (frameStyle === 'arc') {
    // Left-oriented bottom arc matching official creator frame + curved left-oriented #copy
    const arcRadius = 492 * effectiveScale - scaledArcWidth / 2;
    const turn = (textAngle * Math.PI) / 180;
    ctx.save();
    // The band travels with its text, so dragging the copy moves the whole arc.
    ctx.translate(center, center);
    ctx.rotate(turn);
    ctx.translate(-center, -center);
    let grad;
    if (typeof ctx.createConicGradient === 'function') {
      grad = ctx.createConicGradient(0, center, center);
      grad.addColorStop(0.05, hexToRgba(arcColor, 0));
      grad.addColorStop(0.12, hexToRgba(arcColor, 0.45));
      grad.addColorStop(0.20, hexToRgba(arcColor, 0.92));
      grad.addColorStop(0.26, hexToRgba(arcColor, 1));
      grad.addColorStop(0.38, hexToRgba(arcColor, 1));
      grad.addColorStop(0.46, hexToRgba(arcColor, 0.75));
      grad.addColorStop(0.53, hexToRgba(arcColor, 0));
    } else {
      grad = ctx.createLinearGradient(
        center - arcRadius * 0.85,
        center - arcRadius * 0.2,
        center + arcRadius * 0.75,
        center + arcRadius * 0.55
      );
      grad.addColorStop(0, hexToRgba(arcColor, 0));
      grad.addColorStop(0.2, hexToRgba(arcColor, 0.85));
      grad.addColorStop(0.55, hexToRgba(arcColor, 1));
      grad.addColorStop(0.85, hexToRgba(arcColor, 0.7));
      grad.addColorStop(1, hexToRgba(arcColor, 0));
    }

    ctx.strokeStyle = grad;
    ctx.lineWidth = scaledArcWidth;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.arc(center, center, arcRadius, Math.PI * 0.12, Math.PI * 1.04, false);
    ctx.stroke();
    ctx.restore();

    if (hasCopy) {
      drawCurvedText(ctx, formattedText, {
        centerX: center,
        centerY: center,
        radius: arcRadius,
        fontSize: scaledFontSize,
        color: textColor,
        centerAngle: Math.PI * 0.63 + turn,
        font
      });
    }
  } else if (frameStyle === 'ring') {
    // Pure 360° uniform perimeter ring (no separate bottom arc) with curved #copy
    const ringStroke = scaledArcWidth;
    const ringRadius = 492 * effectiveScale - ringStroke / 2;

    ctx.save();
    ctx.strokeStyle = arcColor;
    ctx.lineWidth = ringStroke;
    ctx.beginPath();
    ctx.arc(center, center, ringRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    if (hasCopy) {
      drawCurvedText(ctx, formattedText, {
        centerX: center,
        centerY: center,
        radius: ringRadius,
        fontSize: scaledFontSize,
        color: textColor,
        centerAngle: Math.PI / 2 + (textAngle * Math.PI) / 180,
        font
      });
    }
  } else if (frameStyle === 'badge') {
    // A crisp bottom pill badge with horizontal #copy, no ring
    if (hasCopy) {
      ctx.save();
      const pillFontSize = Math.round(scaledFontSize * 0.88);
      ctx.font = (font || DEFAULT_BADGE_FONT)(pillFontSize);
      const textMetrics = ctx.measureText(formattedText);
      const padX = Math.max(44 * effectiveScale, scaledArcWidth * 0.45);
      const pillH = Math.max(88 * effectiveScale, scaledArcWidth * 0.78);
      const pillW = Math.min(size * 0.86, Math.max(280 * effectiveScale, textMetrics.width + padX * 2));
      const pillX = center - pillW / 2;
      const pillY = center + 365 * effectiveScale - pillH / 2;

      ctx.shadowColor = 'rgba(0, 0, 0, 0.38)';
      ctx.shadowBlur = 18 * effectiveScale;
      ctx.shadowOffsetY = 6 * effectiveScale;
      ctx.fillStyle = arcColor;
      drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, pillH / 2);
      ctx.fill();

      ctx.shadowColor = 'transparent';
      ctx.lineWidth = 4 * effectiveScale;
      ctx.strokeStyle = textColor;
      ctx.stroke();

      ctx.fillStyle = textColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(formattedText, center, pillY + pillH / 2 + 2 * effectiveScale);
      ctx.restore();
    }
  } else if (frameStyle === 'gradient') {
    // Pure 360° gradient perimeter ring with NO text
    ctx.save();
    let ringGrad;
    if (typeof ctx.createConicGradient === 'function') {
      ringGrad = ctx.createConicGradient(-Math.PI / 2, center, center);
      ringGrad.addColorStop(0, arcColor);
      ringGrad.addColorStop(0.5, secondaryColor || '#00E5FF');
      ringGrad.addColorStop(1, arcColor);
    } else {
      ringGrad = ctx.createLinearGradient(0, 0, size, size);
      ringGrad.addColorStop(0, arcColor);
      ringGrad.addColorStop(1, secondaryColor || '#00E5FF');
    }

    const ringStroke = scaledArcWidth;
    const ringRadius = 492 * effectiveScale - ringStroke / 2;

    ctx.strokeStyle = ringGrad;
    ctx.lineWidth = ringStroke;
    ctx.beginPath();
    ctx.arc(center, center, ringRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();

  // 4. Optional inner/outer border accent ring
  if (borderWidth > 0) {
    const bw = borderWidth * effectiveScale;
    ctx.save();
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = bw;
    if (guideShape === 'rounded-square') {
      const inset = bw / 2 + 12 * effectiveScale;
      drawRoundedRectPath(ctx, inset, inset, size - inset * 2, size - inset * 2, (size - inset * 2) * 0.22);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(center, center, 492 * effectiveScale - bw / 2, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (credit) drawCredit(ctx, size);

  // 5. Optional Crop Guide (never included in exports)
  if (includeGuide) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = Math.max(2, 3 * scaleRatio);
    ctx.setLineDash([14 * scaleRatio, 12 * scaleRatio]);
    if (guideShape === 'rounded-square') {
      const boxSize = 960 * scaleRatio;
      const offset = (size - boxSize) / 2;
      drawRoundedRectPath(ctx, offset, offset, boxSize, boxSize, boxSize * 0.22);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(center, center, 492 * scaleRatio, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
};

// Analytics: exports with a cut-out count for the background remover.
const exportTool = (photos) => (photos.some((p) => p?.bgRemoved) ? 'remove-bg' : 'profile-pic');

const LinkedInProfileMaker = ({ initialPreset = null, initialPlatform = 'linkedin' }) => {
  const startPreset = FRAME_PRESETS.find((p) => p.id === initialPreset) || null;
  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);
  const imageCacheRef = useRef(new Map());

  const [photos, setPhotos] = useState(() => [
    createPhotoEntry({
      id: 'photo-1',
      name: 'STUDIO SAMPLE 01',
      src: samplePortrait
    })
  ]);
  const [activePhotoId, setActivePhotoId] = useState('photo-1');
  const [renderedThumbs, setRenderedThumbs] = useState({});

  // Frame & Design state
  const [frameStyle, setFrameStyle] = useState('arc'); // 'arc' | 'ring' | 'badge' | 'gradient' | 'none'
  const [badgeText, setBadgeText] = useState(startPreset?.text || '#OPEN TO WORK');
  const [arcColor, setArcColor] = useState(startPreset?.color || '#18864B');
  const [secondaryColor, setSecondaryColor] = useState(startPreset?.secondaryColor || '#00E5FF');
  const [textColor, setTextColor] = useState(startPreset?.textColor || '#FFFFFF');
  const [arcWidth, setArcWidth] = useState(136);
  const [fontSize, setFontSize] = useState(56);
  const [textAngle, setTextAngle] = useState(0);
  const [borderWidth, setBorderWidth] = useState(0);
  const [borderColor, setBorderColor] = useState('#FFFFFF');
  const [showGuide, setShowGuide] = useState(true);
  const [badgeFont, setBadgeFont] = useState('studio');
  const [addCredit, setAddCredit] = useState(false);
  const [motion, setMotion] = useState('pulse');
  const [proExporting, setProExporting] = useState(null); // null | 'gif' | 'video' | 'batch'
  const [savedPresets, setSavedPresets] = useState(readSavedPresets);
  const [presetName, setPresetName] = useState('');
  const [bannerText, setBannerText] = useState('');
  const [bannerSizeId, setBannerSizeId] = useState('linkedin');
  const bannerCanvasRef = useRef(null);
  const { isPro } = usePro();
  const { hint, showHint, locked } = useProHint('profile-pic');

  // Pro looks only apply while Pro is active, so a free export can never contain them.
  const frameSettings = useMemo(() => ({
    frameStyle: !isPro && PREMIUM_FRAME_IDS.has(frameStyle) ? 'arc' : frameStyle,
    badgeFont: !isPro && isProBadgeFont(badgeFont) ? 'studio' : badgeFont,
    badgeText,
    arcColor,
    secondaryColor,
    textColor,
    arcWidth,
    fontSize,
    textAngle,
    borderWidth,
    borderColor
  }), [isPro, frameStyle, badgeFont, badgeText, arcColor, secondaryColor, textColor, arcWidth, fontSize, textAngle, borderWidth, borderColor]);

  // Preview & Social optimization state
  const [previewTab, setPreviewTab] = useState('apps'); // 'apps' | 'compare' | 'profile'
  const [previewTheme, setPreviewTheme] = useState('split'); // 'light' | 'dark' | 'split'
  const [selectedPlatformId, setSelectedPlatformId] = useState(initialPlatform);
  const [isRemovingBg, setIsRemovingBg] = useState(false);
  const [showBgInfo, setShowBgInfo] = useState(false);
  const bgInfoBtnRef = useRef(null);

  // Escape closes the smart cut-out info panel and hands focus back to its (i) button.
  useEffect(() => {
    if (!showBgInfo) return undefined;
    const onKey = (event) => {
      if (event.key !== 'Escape') return;
      setShowBgInfo(false);
      bgInfoBtnRef.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [showBgInfo]);
  const [isExportingPack, setIsExportingPack] = useState(false);
  const [notice, setNotice] = useState('Ready · runs in your browser');
  const [isDragging, setIsDragging] = useState(false);

  // Add the second sample variation on initial mount so the user can immediately test Compare
  useEffect(() => {
    let active = true;
    createMonochromeSampleVariant(samplePortrait).then((monoSrc) => {
      if (!active || !monoSrc) return;
      setPhotos((prev) => {
        if (prev.length > 1) return prev;
        return [
          ...prev,
          createPhotoEntry({
            id: 'photo-2',
            name: 'STUDIO B&W 02',
            src: monoSrc
          })
        ];
      });
    });
    return () => {
      active = false;
    };
  }, []);

  const activePhoto = useMemo(
    () => photos.find((p) => p.id === activePhotoId) || photos[0],
    [photos, activePhotoId]
  );

  const selectedPlatform = useMemo(
    () => SOCIAL_PLATFORMS.find((p) => p.id === selectedPlatformId) || SOCIAL_PLATFORMS[0],
    [selectedPlatformId]
  );

  const updateActivePhoto = useCallback(
    (updater) => {
      setPhotos((prev) =>
        prev.map((photo) => {
          if (photo.id !== activePhoto.id) return photo;
          const patch = typeof updater === 'function' ? updater(photo) : updater;
          return { ...photo, ...patch };
        })
      );
    },
    [activePhoto]
  );

  const loadImageElement = useCallback((src) => {
    if (!src) return Promise.resolve(null);
    const cached = imageCacheRef.current.get(src);
    if (cached && cached.complete && cached.naturalWidth > 0) {
      return Promise.resolve(cached);
    }
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        imageCacheRef.current.set(src, img);
        resolve(img);
      };
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }, []);

  /**
   * What to draw for one photo: the portrait image (with its Pro look) and the per-photo render
   * settings (with its Pro backdrop). Pro extras only apply while Pro is active, like premium frames.
   */
  const photoLayers = useCallback(
    async (photo) => {
      if (!photo) return null;
      const src = photo.bgRemoved && photo.cutoutSrc ? photo.cutoutSrc : photo.originalSrc;
      let img = await loadImageElement(src);
      if (!img) return null;
      const look = isPro && photo.look && photo.look !== 'none' ? photo.look : null;
      const backdrop = isPro && photo.bgRemoved && photo.cutoutSrc && photo.backdrop ? photo.backdrop : null;
      let backdropImage = backdrop === 'blur' ? await loadImageElement(photo.originalSrc) : null;
      if (look) {
        const opts = { look, strength: photo.lookStrength ?? 100, tint: frameSettings.arcColor };
        img = applyPhotoLook(img, src, opts);
        if (backdropImage) backdropImage = applyPhotoLook(backdropImage, photo.originalSrc, opts);
      }
      return {
        img,
        props: {
          zoom: photo.zoom,
          offsetX: photo.offsetX,
          offsetY: photo.offsetY,
          rotation: photo.rotation,
          mirrorX: photo.mirrorX,
          mirrorY: photo.mirrorY,
          bgColor: photo.bgColor,
          backdrop,
          backdropImage
        }
      };
    },
    [frameSettings.arcColor, isPro, loadImageElement]
  );

  // Render active photo to the interactive main canvas
  const renderMainCanvas = useCallback(
    async (includeGuideOverride = showGuide) => {
      const canvas = canvasRef.current;
      if (!canvas || !activePhoto) return false;
      const layers = await photoLayers(activePhoto);
      if (!layers) {
        setNotice('Could not read that image.');
        return false;
      }

      renderFrameToCanvas(canvas, layers.img, {
        size: OUTPUT_SIZE,
        ...frameSettings,
        ...layers.props,
        includeGuide: includeGuideOverride,
        credit: addCredit,
        guideShape: selectedPlatform.shape,
        safeScale: selectedPlatform.safeScale
      });
      return true;
    },
    [activePhoto, addCredit, frameSettings, photoLayers, selectedPlatform, showGuide]
  );

  // Render clean preview thumbnails for all uploaded photos (used in slot bar, All Apps, Compare, and On a Profile)
  useEffect(() => {
    let cancelled = false;
    const renderAllPreviews = async () => {
      if (document.fonts?.ready) {
        try {
          await document.fonts.ready;
        } catch {
          // Proceed if font promise rejects
        }
      }
      await ensureBadgeFont(frameSettings.badgeFont);
      if (cancelled) return;
      await renderMainCanvas(showGuide);

      const offCanvas = document.createElement('canvas');
      const nextThumbs = {};

      for (const photo of photos) {
        const layers = await photoLayers(photo);
        if (!layers || cancelled) continue;

        renderFrameToCanvas(offCanvas, layers.img, {
          size: 512,
          ...frameSettings,
          ...layers.props,
          includeGuide: false,
          guideShape: selectedPlatform.shape,
          safeScale: selectedPlatform.safeScale
        });
        nextThumbs[photo.id] = offCanvas.toDataURL('image/png');
      }

      if (!cancelled) {
        setRenderedThumbs(nextThumbs);
      }
    };

    renderAllPreviews();
    return () => {
      cancelled = true;
    };
  }, [
    photos,
    frameSettings,
    selectedPlatform,
    showGuide,
    renderMainCanvas,
    photoLayers
  ]);

  const handleFilesSelected = (fileList) => {
    if (!fileList || fileList.length === 0) return;
    trackToolStart('profile-pic');
    const incomingFiles = Array.from(fileList);

    incomingFiles.forEach((file) => {
      if (!file.type.startsWith('image/')) {
        setNotice('Choose a JPG, PNG, WebP or AVIF image.');
        return;
      }
      if (file.size > 20 * 1024 * 1024) {
        setNotice('That image is over the 20 MB limit.');
        return;
      }

      const reader = new FileReader();
      reader.onload = (event) => {
        const resultSrc = event.target?.result;
        if (typeof resultSrc !== 'string') return;
        const newId = `photo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const newEntry = createPhotoEntry({
          id: newId,
          name: file.name.toUpperCase(),
          src: resultSrc,
          bgColor: activePhoto?.bgColor || 'transparent'
        });

        setPhotos((prev) => {
          if (prev.length >= MAX_PHOTOS) {
            // Replace active photo if at max capacity
            return prev.map((p) => (p.id === activePhotoId ? { ...newEntry, id: p.id } : p));
          }
          return [...prev, newEntry];
        });
        setActivePhotoId((prevId) => (photos.length >= MAX_PHOTOS ? prevId : newId));
        setNotice(`Added ${file.name}. Compare it or tune the frame.`);
      };
      reader.onerror = () => setNotice('Could not read that image.');
      reader.readAsDataURL(file);
    });
  };

  const removePhotoSlot = (photoId, event) => {
    event.stopPropagation();
    if (photos.length <= 1) {
      setNotice('Keep at least one photo.');
      return;
    }
    setPhotos((prev) => {
      const filtered = prev.filter((p) => p.id !== photoId);
      if (activePhotoId === photoId && filtered.length > 0) {
        setActivePhotoId(filtered[0].id);
      }
      return filtered;
    });
    setNotice('Photo removed.');
  };

  const addSamplePhoto = async () => {
    if (photos.length >= MAX_PHOTOS) {
      setNotice(`You can compare up to ${MAX_PHOTOS} photos.`);
      return;
    }
    const newId = `photo-sample-${Date.now()}`;
    const useMono = photos.length % 2 === 1;
    const src = useMono ? await createMonochromeSampleVariant(samplePortrait) : samplePortrait;
    setPhotos((prev) => [
      ...prev,
      createPhotoEntry({
        id: newId,
        name: useMono ? `STUDIO B&W 0${prev.length + 1}` : `STUDIO SAMPLE 0${prev.length + 1}`,
        src
      })
    ]);
    setActivePhotoId(newId);
    setNotice('Sample portrait added.');
  };

  const softnessRunRef = useRef(0);
  const handleToggleRemoveBg = async () => {
    if (!activePhoto) return;
    if (activePhoto.bgRemoved) {
      updateActivePhoto({ bgRemoved: false });
      setNotice('Original background restored.');
      return;
    }

    trackToolStart('remove-bg');
    setIsRemovingBg(true);
    setNotice(
      (await segmenterNeedsDownload())
        ? 'Loading the background tool (about 4 MB, first time only). Your photo stays on this device…'
        : 'Removing the background in your browser…'
    );
    const cutout = await removeImageBackgroundLocal(activePhoto.originalSrc, activePhoto.edgeSoftness);
    setIsRemovingBg(false);
    if (cutout) {
      updateActivePhoto((photo) => ({
        bgRemoved: true,
        cutoutSrc: cutout,
        bgColor: photo.bgColor === 'transparent' ? '#FF6A00' : photo.bgColor
      }));
      setNotice('Background removed. Pick any background color.');
    } else {
      setNotice('Could not remove the background from this photo.');
    }
  };

  const handleSoftnessChange = async (newSoftness) => {
    if (!activePhoto) return;
    updateActivePhoto({ edgeSoftness: newSoftness });
    if (activePhoto.bgRemoved) {
      const run = ++softnessRunRef.current;
      const cutout = await removeImageBackgroundLocal(activePhoto.originalSrc, newSoftness);
      // While the slider is dragged, only the newest result may land.
      if (cutout && run === softnessRunRef.current) {
        updateActivePhoto({ cutoutSrc: cutout });
      }
    }
  };

  const handleSelectBgColor = async (colorValue) => {
    if (!activePhoto) return;
    if (colorValue !== 'transparent' && !activePhoto.bgRemoved) {
      trackToolStart('remove-bg');
      setIsRemovingBg(true);
      setNotice(
        (await segmenterNeedsDownload())
          ? 'Loading the background tool (about 4 MB, first time only). Your photo stays on this device…'
          : 'Separating the portrait to apply the color…'
      );
      const cutout = activePhoto.cutoutSrc || (await removeImageBackgroundLocal(activePhoto.originalSrc, activePhoto.edgeSoftness));
      setIsRemovingBg(false);
      updateActivePhoto({
        bgRemoved: true,
        cutoutSrc: cutout,
        bgColor: colorValue,
        backdrop: null
      });
      setNotice(`Background color ${colorValue.toUpperCase()} applied.`);
    } else {
      updateActivePhoto({ bgColor: colorValue, backdrop: null });
      setNotice(
        colorValue === 'transparent'
          ? 'Transparent background selected.'
          : `Background color ${colorValue.toUpperCase()} applied.`
      );
    }
  };

  const applyPreset = (preset) => {
    setBadgeText(ensureHashtag(preset.text));
    setArcColor(preset.color);
    if (preset.secondaryColor) setSecondaryColor(preset.secondaryColor);
    setTextColor(preset.textColor);
    if (frameStyle === 'none') setFrameStyle('arc');
    setNotice(`${ensureHashtag(preset.label)} preset applied.`);
  };

  const resetPhotoTransform = () => {
    updateActivePhoto({
      zoom: 1,
      offsetX: 0,
      offsetY: 0,
      rotation: 0,
      mirrorX: false,
      mirrorY: false
    });
    setNotice('Position, rotation and mirror reset.');
  };

  const resetDesign = () => {
    setFrameStyle('arc');
    setBadgeText('#OPEN TO WORK');
    setArcColor('#18864B');
    setSecondaryColor('#00E5FF');
    setTextColor('#FFFFFF');
    setArcWidth(136);
    setFontSize(56);
    setTextAngle(0);
    setBorderWidth(0);
    setBorderColor('#FFFFFF');
    setShowGuide(true);
    updateActivePhoto({
      zoom: 1,
      offsetX: 0,
      offsetY: 0,
      rotation: 0,
      mirrorX: false,
      mirrorY: false,
      bgRemoved: false,
      bgColor: 'transparent',
      edgeSoftness: DEFAULT_EDGE_SOFTNESS,
      backdrop: null,
      look: 'none',
      lookStrength: 100
    });
    setBannerText('');
    setNotice('All frame and photo settings reset.');
  };

  const renderPlatformBlob = useCallback(
    async (platform = selectedPlatform, photo = activePhoto) => {
      if (!photo) return null;
      await ensureBadgeFont(frameSettings.badgeFont);
      const layers = await photoLayers(photo);
      if (!layers) return null;

      const exportCanvas = document.createElement('canvas');
      renderFrameToCanvas(exportCanvas, layers.img, {
        size: platform.size,
        ...frameSettings,
        ...layers.props,
        includeGuide: false,
        credit: addCredit,
        guideShape: platform.shape,
        safeScale: platform.safeScale
      });

      return new Promise((resolve) => {
        exportCanvas.toBlob((blob) => resolve(blob || null), 'image/png');
      });
    },
    [activePhoto, addCredit, frameSettings, photoLayers, selectedPlatform]
  );

  const exportPlatformImage = useCallback(
    async (platform = selectedPlatform) => {
      if (!activePhoto) return false;
      const blob = await renderPlatformBlob(platform);
      if (!blob) {
        setNotice('Export failed. The image isn’t ready yet.');
        return false;
      }
      triggerBlobDownload(blob, `rynell-${platform.id}-profile-${platform.size}x${platform.size}.png`);
      trackExport(exportTool([activePhoto]), 'png');
      setNotice(`${platform.name} PNG downloaded · ${platform.size} × ${platform.size} px`);
      return true;
    },
    [activePhoto, renderPlatformBlob, selectedPlatform]
  );

  const downloadAllSocialsPack = async () => {
    if (isExportingPack || !activePhoto) return;
    setIsExportingPack(true);
    setNotice('Packing all 10 profile pictures into one ZIP…');
    try {
      const zipEntries = [];
      for (let i = 0; i < SOCIAL_PLATFORMS.length; i++) {
        const platform = SOCIAL_PLATFORMS[i];
        const blob = await renderPlatformBlob(platform);
        if (blob) {
          zipEntries.push({
            name: `rynell-${platform.id}-profile-${platform.size}x${platform.size}.png`,
            blob
          });
        }
      }
      if (!zipEntries.length) {
        setNotice('Export failed. No images are ready yet.');
        return;
      }
      const zipBlob = await createZipArchive(zipEntries);
      triggerBlobDownload(zipBlob, 'rynell-all-10-socials.zip');
      trackExport(exportTool([activePhoto]), 'zip');
      setNotice(`All ${zipEntries.length} profile pictures downloaded as a ZIP.`);
    } catch {
      setNotice('ZIP export failed. Try again.');
    } finally {
      setIsExportingPack(false);
    }
  };

  // ---- Pro features (Profile Pic) ----
  const videoType = useMemo(() => pickVideoType(), []);

  /** Pro features stay visible; for free users the control opens a short note under it instead. */
  const requirePro = (featureId) => {
    if (isPro) return true;
    showHint(featureId);
    return false;
  };

  const selectFrameStyle = (style) => {
    if (PREMIUM_FRAME_IDS.has(style.id) && !requirePro('frames')) return;
    trackToolStart('profile-pic');
    setFrameStyle(style.id);
    setNotice(`${style.label} frame selected.`);
  };

  const selectBadgeFont = (font) => {
    if (font.pro && !requirePro('fonts')) return;
    trackToolStart('profile-pic');
    setBadgeFont(font.id);
    setNotice(`${font.label} badge font selected.`);
  };

  const saveCurrentPreset = () => {
    if (!requirePro('presets')) return;
    const name = presetName.trim().slice(0, 32) || `Preset ${savedPresets.length + 1}`;
    const settings = { frameStyle, badgeFont, badgeText, arcColor, secondaryColor, textColor, arcWidth, fontSize, textAngle, borderWidth, borderColor };
    const next = [
      { id: `p-${Date.now().toString(36)}`, name, settings },
      ...savedPresets.filter((preset) => preset.name !== name)
    ].slice(0, MAX_SAVED_PRESETS);
    setSavedPresets(next);
    setPresetName('');
    setNotice(writeSavedPresets(next) ? `Preset “${name}” saved on this device.` : 'Couldn’t save: this browser blocks local storage.');
  };

  const applySavedPreset = (preset) => {
    if (!requirePro('presets')) return;
    const st = preset.settings || {};
    const str = (v) => typeof v === 'string';
    const num = (v) => typeof v === 'number' && Number.isFinite(v);
    if (str(st.frameStyle) && ALL_FRAME_STYLES.some((f) => f.id === st.frameStyle)) setFrameStyle(st.frameStyle);
    if (str(st.badgeFont) && BADGE_FONTS.some((f) => f.id === st.badgeFont)) setBadgeFont(st.badgeFont);
    if (str(st.badgeText)) setBadgeText(ensureHashtag(st.badgeText).slice(0, 28));
    if (str(st.arcColor)) setArcColor(st.arcColor);
    if (str(st.secondaryColor)) setSecondaryColor(st.secondaryColor);
    if (str(st.textColor)) setTextColor(st.textColor);
    if (num(st.arcWidth)) setArcWidth(st.arcWidth);
    if (num(st.fontSize)) setFontSize(st.fontSize);
    setTextAngle(num(st.textAngle) ? Math.max(-180, Math.min(180, Math.round(st.textAngle))) : 0);
    if (num(st.borderWidth)) setBorderWidth(st.borderWidth);
    if (str(st.borderColor)) setBorderColor(st.borderColor);
    setNotice(`Preset “${preset.name}” applied.`);
  };

  const deleteSavedPreset = (preset) => {
    const next = savedPresets.filter((item) => item.id !== preset.id);
    setSavedPresets(next);
    writeSavedPresets(next);
    setNotice(`Preset “${preset.name}” deleted.`);
  };

  // Backdrops sit behind a cut-out, so choosing one removes the background first if needed.
  const selectBackdrop = async (backdrop) => {
    if (!activePhoto || !requirePro('backdrops') || isRemovingBg) return;
    if (activePhoto.backdrop === backdrop.id && activePhoto.bgRemoved) {
      updateActivePhoto({ backdrop: null });
      setNotice('Backdrop off. Back to the flat background colour.');
      return;
    }
    let cutout = activePhoto.cutoutSrc;
    if (!cutout) {
      trackToolStart('remove-bg');
      setIsRemovingBg(true);
      setNotice(
        (await segmenterNeedsDownload())
          ? 'Loading the background tool (about 4 MB, first time only). Your photo stays on this device…'
          : 'Separating the portrait to put a backdrop behind it…'
      );
      cutout = await removeImageBackgroundLocal(activePhoto.originalSrc, activePhoto.edgeSoftness);
      setIsRemovingBg(false);
      if (!cutout) {
        setNotice('Could not remove the background from this photo.');
        return;
      }
    }
    updateActivePhoto({ bgRemoved: true, cutoutSrc: cutout, backdrop: backdrop.id });
    setNotice(`${backdrop.label} backdrop applied.`);
  };

  const selectLook = (look) => {
    if (!activePhoto || (look.id !== 'none' && !requirePro('looks'))) return;
    updateActivePhoto({ look: look.id });
    setNotice(look.id === 'none' ? 'Photo look off.' : `${look.label} look applied.`);
  };

  // ---- Matching banner (Pro download; the preview is free to look at) ----
  const bannerSize = BANNER_SIZES.find((b) => b.id === bannerSizeId) || BANNER_SIZES[0];
  const defaultBannerText = ensureHashtag(badgeText).replace(/^#/, '').trim() || 'YOUR NAME';
  const bannerLine = (bannerText.trim() || defaultBannerText).slice(0, BANNER_TEXT_MAX);
  const bannerBase = activePhoto?.bgColor && activePhoto.bgColor !== 'transparent' ? activePhoto.bgColor : null;

  const paintBanner = useCallback(
    (canvas, size) =>
      drawBanner(canvas, {
        size,
        text: bannerLine,
        fontSpec: badgeFontSpec(frameSettings.badgeFont),
        primary: frameSettings.arcColor,
        secondary: frameSettings.secondaryColor,
        textColor: frameSettings.textColor,
        base: bannerBase
      }),
    [bannerBase, bannerLine, frameSettings.arcColor, frameSettings.badgeFont, frameSettings.secondaryColor, frameSettings.textColor]
  );

  useEffect(() => {
    let cancelled = false;
    ensureBadgeFont(frameSettings.badgeFont).then(() => {
      if (!cancelled && bannerCanvasRef.current) paintBanner(bannerCanvasRef.current, bannerSize);
    });
    return () => {
      cancelled = true;
    };
  }, [bannerSize, frameSettings.badgeFont, paintBanner]);

  const exportBanner = async () => {
    if (!requirePro('banner')) return;
    await ensureBadgeFont(frameSettings.badgeFont);
    const canvas = document.createElement('canvas');
    paintBanner(canvas, bannerSize);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) {
      setNotice('Banner export failed. Try again.');
      return;
    }
    triggerBlobDownload(blob, `rynell-${bannerSize.id}-banner-${bannerSize.w}x${bannerSize.h}.png`);
    trackExport('profile-pic', 'png');
    setNotice(`${bannerSize.label} downloaded · ${bannerSize.w} × ${bannerSize.h} px`);
  };

  const buildAnimationDrawer = async () => {
    if (!activePhoto) return null;
    await ensureBadgeFont(frameSettings.badgeFont);
    const photo = activePhoto;
    const layers = await photoLayers(photo);
    if (!layers) return null;
    const settings = frameSettings;
    return (canvas, phase) => renderFrameToCanvas(canvas, layers.img, {
      size: canvas.width,
      ...settings,
      ...layers.props,
      // GIF and video have no transparency
      bgColor: photo.bgColor && photo.bgColor !== 'transparent' ? photo.bgColor : '#FFFFFF',
      includeGuide: false,
      guideShape: 'circle',
      safeScale: 1,
      credit: addCredit,
      motion,
      phase
    });
  };

  const exportAnimated = async (kind) => {
    if (!requirePro('animated') || proExporting) return;
    const draw = await buildAnimationDrawer();
    if (!draw) {
      setNotice('Add a photo first.');
      return;
    }
    setProExporting(kind);
    try {
      if (kind === 'gif') {
        setNotice('Rendering animated GIF…');
        const blob = await renderAnimatedGif({ drawFrame: draw, size: 480, frameCount: 30, delayMs: 60 });
        triggerBlobDownload(blob, `rynell-profile-animated-${motion}-480x480.gif`);
        trackExport(exportTool([activePhoto]), 'gif');
        setNotice(`Animated GIF downloaded · 480 × 480 px · ${(blob.size / 1048576).toFixed(1)} MB`);
      } else {
        setNotice('Recording video (about 6 seconds)…');
        const { blob, ext } = await recordAnimatedVideo({ drawFrame: draw, size: 720, loopMs: 2000, loops: 3 });
        triggerBlobDownload(blob, `rynell-profile-animated-${motion}-720x720.${ext}`);
        trackExport(exportTool([activePhoto]), ext);
        setNotice(`${ext.toUpperCase()} video downloaded · 720 × 720 px`);
      }
    } catch {
      setNotice(kind === 'video' ? 'This browser couldn’t record the video. Try the GIF.' : 'Animated export failed. Try again.');
    } finally {
      setProExporting(null);
    }
  };

  const exportBatchZip = async () => {
    if (!requirePro('batch') || proExporting || isExportingPack) return;
    setProExporting('batch');
    try {
      const entries = [];
      for (const [index, photo] of photos.entries()) {
        setNotice(`Rendering photo ${index + 1} of ${photos.length}…`);
        for (const platform of SOCIAL_PLATFORMS) {
          const blob = await renderPlatformBlob(platform, photo);
          if (blob) {
            entries.push({ name: `photo-${index + 1}/rynell-${platform.id}-profile-${platform.size}x${platform.size}.png`, blob });
          }
        }
      }
      if (!entries.length) {
        setNotice('Export failed. No images are ready yet.');
        return;
      }
      const zipBlob = await createZipArchive(entries);
      triggerBlobDownload(zipBlob, `rynell-profile-batch-${photos.length}-photos.zip`);
      trackExport(exportTool(photos), 'zip');
      setNotice(`${entries.length} profile pictures (${photos.length} photo${photos.length === 1 ? '' : 's'} × ${SOCIAL_PLATFORMS.length} sizes) downloaded as a ZIP.`);
    } catch {
      setNotice('Batch export failed. Try again.');
    } finally {
      setProExporting(null);
    }
  };

  // Pointer position on the editor canvas: canvas px plus angle (radians) and distance from the centre.
  const canvasPoint = (event) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - bounds.left) / bounds.width) * OUTPUT_SIZE - OUTPUT_SIZE / 2;
    const y = ((event.clientY - bounds.top) / bounds.height) * OUTPUT_SIZE - OUTPUT_SIZE / 2;
    return { angle: Math.atan2(y, x), distance: Math.hypot(x, y) };
  };

  // Is the pointer on the curved badge text (with some slack), so a drag turns the text instead of moving the photo?
  const isOnBadgeText = (event) => {
    const { frameStyle: style, arcWidth: aw, fontSize: fs, textAngle: ta, badgeText: text, badgeFont: fontId } = frameSettings;
    if (ensureHashtag(text).length <= 1) return false;
    const scale = selectedPlatform.safeScale || 1;
    const geometry = curvedTextGeometry(style, { scale, arcWidth: aw * scale, fontSize: fs * scale, textAngle: ta });
    const ctx = canvasRef.current?.getContext('2d');
    if (!geometry || !ctx) return false;
    const { angle, distance } = canvasPoint(event);
    const band = Math.max(geometry.fontSize, aw * scale * 0.5) + 18;
    if (Math.abs(distance - geometry.radius) > band) return false;
    const sweep = curvedTextSweep(ctx, text, { radius: geometry.radius, fontSize: geometry.fontSize, font: badgeFontSpec(fontId) });
    const off = Math.atan2(Math.sin(angle - geometry.centerAngle), Math.cos(angle - geometry.centerAngle));
    return Math.abs(off) <= sweep / 2 + 0.18;
  };

  const textDragRef = useRef(null);
  const [overBadge, setOverBadge] = useState(false);

  const handlePointerDown = (event) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.dataset.pointerX = String(event.clientX);
    event.currentTarget.dataset.pointerY = String(event.clientY);
    const onText = isOnBadgeText(event);
    textDragRef.current = onText
      ? { startPointer: canvasPoint(event).angle, startAngle: textAngle, x: event.clientX, y: event.clientY, moved: false }
      : null;
    setOverBadge(onText);
    setIsDragging(true);
  };

  const handlePointerMove = (event) => {
    if (!isDragging) {
      if (event.pointerType === 'mouse') setOverBadge(isOnBadgeText(event));
      return;
    }
    const target = event.currentTarget;
    const textDrag = textDragRef.current;
    if (textDrag) {
      // A few pixels of wobble is still a tap, not a drag.
      if (!textDrag.moved && Math.hypot(event.clientX - textDrag.x, event.clientY - textDrag.y) < 6) return;
      textDrag.moved = true;
      const delta = canvasPoint(event).angle - textDrag.startPointer;
      let next = textDrag.startAngle + (delta * 180) / Math.PI;
      next = ((next + 540) % 360) - 180; // wrap to -180…180
      if (Math.abs(next) < 4) next = 0; // snap back to the default spot
      setTextAngle(Math.round(next));
      return;
    }
    const previousX = Number(target.dataset.pointerX || event.clientX);
    const previousY = Number(target.dataset.pointerY || event.clientY);
    const bounds = target.getBoundingClientRect();
    const deltaX = ((event.clientX - previousX) / bounds.width) * 120;
    const deltaY = ((event.clientY - previousY) / bounds.height) * 120;

    updateActivePhoto((photo) => ({
      offsetX: Math.max(-100, Math.min(100, photo.offsetX + deltaX)),
      offsetY: Math.max(-100, Math.min(100, photo.offsetY + deltaY))
    }));
    target.dataset.pointerX = String(event.clientX);
    target.dataset.pointerY = String(event.clientY);
  };

  const stopDragging = () => {
    if (isDragging && textDragRef.current?.moved) setNotice(`Badge text turned to ${textAngle}°.`);
    textDragRef.current = null;
    setIsDragging(false);
  };

  // On the Arc frame, a tap on the badge text (no drag) puts the text and band back in the default spot.
  const handlePointerUp = () => {
    const textDrag = textDragRef.current;
    if (isDragging && textDrag && !textDrag.moved && frameSettings.frameStyle === 'arc' && textAngle !== 0) {
      textDragRef.current = null;
      setIsDragging(false);
      setTextAngle(0);
      setNotice('Badge text back in its default spot.');
      return;
    }
    stopDragging();
  };

  const activeThumbUrl = renderedThumbs[activePhoto?.id] || activePhoto?.originalSrc || samplePortrait;

  return (
    <section id="profile-pic" className="profile-maker-section bg-halftone" onChange={() => trackToolStart('profile-pic')}>
      <div className="section-label">PROFILE PIC</div>

      <div className="container profile-maker-container">
        <header className="profile-maker-header">
          <div>
            <div className="profile-kicker"><span /> Free tool · 10 social apps · Runs in your browser</div>
            <h2 className="profile-maker-title">
              MAKE YOUR PROFILE HIT HARDER.
            </h2>
            <p className="profile-maker-subtitle">
              Add a portrait and a badge, then export the right size for 10 apps. Your photo never leaves your browser.
            </p>
          </div>
          <div className="profile-local-stamp">100%<br />LOCAL</div>
        </header>

        <div className="profile-workbench">
          <div className="profile-workbench-bar">
            <span className="profile-status-dot" />
            <span>Preview for 10 apps</span>
            <span className="profile-workbench-meta">
              Exporting for {selectedPlatform.name} · {selectedPlatform.size} × {selectedPlatform.size} px
            </span>
          </div>

          <div className="profile-workbench-grid">
            {/* LEFT PANEL: PHOTO SLOTS, INTERACTIVE STAGE, FRAME, TRANSFORM & BACKGROUND CONTROLS */}
            <div className="profile-control-panel">
              <div className="profile-panel-heading">
                <span>01 / YOUR PHOTOS ({photos.length}/{MAX_PHOTOS})</span>
                <div className="profile-heading-actions">
                  <button type="button" className="profile-reset-btn" onClick={addSamplePhoto}>
                    + TRY SAMPLE
                  </button>
                  <button type="button" className="profile-reset-btn" onClick={resetDesign}>
                    RESET ALL
                  </button>
                </div>
              </div>

              {/* Multi-Photo Upload Slot Bar */}
              <div className="profile-slots-bar">
                <div className="profile-slots-list" role="list" aria-label="Your photos">
                  {photos.map((photo, index) => {
                    const isSelected = photo.id === activePhoto?.id;
                    const thumb = renderedThumbs[photo.id] || photo.originalSrc;
                    return (
                      <div
                        key={photo.id}
                        role="listitem"
                        className={`profile-slot-item ${isSelected ? 'active' : ''}`}
                      >
                        <button
                          type="button"
                          className="profile-slot-thumb-btn"
                          onClick={() => {
                            setActivePhotoId(photo.id);
                            setNotice(`Photo ${index + 1} selected (${photo.name}).`);
                          }}
                          title={`Select photo ${index + 1}: ${photo.name}`}
                        >
                          <img src={thumb} alt={photo.name} />
                          <span className="profile-slot-index">{index + 1}</span>
                        </button>
                        {photos.length > 1 && (
                          <button
                            type="button"
                            className="profile-slot-remove"
                            onClick={(event) => removePhotoSlot(photo.id, event)}
                            aria-label={`Remove photo ${index + 1}`}
                            title="Remove photo"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    );
                  })}

                  {photos.length < MAX_PHOTOS && (
                    <div role="listitem" className="profile-slot-add-item">
                      <button
                        type="button"
                        className="profile-slot-add"
                        onClick={() => fileInputRef.current?.click()}
                        title="Add another portrait to compare"
                        aria-label="Add another photo"
                      >
                        <span>+</span>
                      </button>
                    </div>
                  )}
                </div>

                <div
                  className="profile-upload-zone"
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    handleFilesSelected(event.dataTransfer.files);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  role="button"
                  tabIndex="0"
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') fileInputRef.current?.click();
                  }}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    onChange={(event) => {
                      handleFilesSelected(event.target.files);
                      event.target.value = '';
                    }}
                    hidden
                  />
                  <span className="profile-upload-icon">↥</span>
                  <span>
                    <strong>ADD / COMPARE PORTRAITS</strong>
                    <small>Add up to {MAX_PHOTOS} photos to compare</small>
                  </span>
                  <span className="profile-upload-action">ADD PHOTO</span>
                </div>
              </div>

              {/* Interactive Canvas Stage */}
              <div className="profile-editor-stage-wrap">
                <div
                  className={`profile-canvas-wrap ${selectedPlatform.shape === 'rounded-square' ? 'rounded-square' : ''} ${isDragging ? 'dragging' : ''} ${overBadge ? 'on-badge' : ''}`}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={stopDragging}
                  onPointerLeave={() => { setOverBadge(false); stopDragging(); }}
                >
                  <canvas
                    ref={canvasRef}
                    width={OUTPUT_SIZE}
                    height={OUTPUT_SIZE}
                    aria-label="Interactive profile photo frame canvas"
                  />
                </div>
                <div className="profile-drag-hint">
                  <span><i className="ph ph-arrows-out-cardinal profile-icon" aria-hidden="true" />DRAG TO MOVE · DRAG THE BADGE TEXT TO TURN IT</span>
                  <label className="profile-check-label">
                    <input
                      type="checkbox"
                      checked={showGuide}
                      onChange={(event) => setShowGuide(event.target.checked)}
                    />
                    CROP GUIDE
                  </label>
                </div>
              </div>

              {/* 5 Frame Selector: Arc, Ring, Badge, Gradient, None */}
              <div className="profile-control-block">
                <div className="profile-control-label">
                  <span>FRAME STYLE</span>
                  <span>{ALL_FRAME_STYLES.find((f) => f.id === frameSettings.frameStyle)?.label}</span>
                </div>
                <div className="profile-frame-tabs" role="radiogroup" aria-label="Frame style">
                  {ALL_FRAME_STYLES.map((style) => {
                    const premium = PREMIUM_FRAME_IDS.has(style.id);
                    return (
                      <button
                        key={style.id}
                        type="button"
                        role="radio"
                        aria-checked={frameSettings.frameStyle === style.id}
                        className={`profile-frame-tab ${frameSettings.frameStyle === style.id ? 'active' : ''} ${premium ? `is-pro ${locked}` : ''}`}
                        title={style.desc}
                        onClick={() => selectFrameStyle(style)}
                      >
                        <span className="profile-frame-tab-icon">{style.icon}</span>
                        <span>{style.label}</span>
                        {premium && !isPro && <ProBadge className="tiny" />}
                      </button>
                    );
                  })}
                </div>
                <ProHint feature="frames" hint={hint} />
              </div>

              {/* Badge Copy Input (Always starts with #) + Presets */}
              {frameStyle !== 'none' && frameStyle !== 'gradient' && (
                <div className="profile-control-block">
                  <label className="profile-control-label" htmlFor="profile-badge-text">
                    <span>BADGE COPY (AUTO # PREFIX)</span>
                    <span>{badgeText.length}/28</span>
                  </label>
                  <input
                    id="profile-badge-text"
                    className="profile-text-input"
                    value={badgeText}
                    maxLength={28}
                    onChange={(event) => setBadgeText(ensureHashtag(event.target.value))}
                    placeholder="#YOUR MESSAGE"
                  />
                  <div className="profile-preset-row">
                    {FRAME_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        className={`profile-preset-chip ${badgeText === preset.text ? 'active' : ''}`}
                        onClick={() => applyPreset(preset)}
                      >
                        <span className="profile-chip-dot" style={{ background: preset.color }} />
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {frameSettings.frameStyle !== 'none' && frameSettings.frameStyle !== 'gradient' && (
                <div className="profile-control-block">
                  <div className="profile-control-label">
                    <span>BADGE FONT</span>
                    <span>{BADGE_FONTS.find((f) => f.id === frameSettings.badgeFont)?.label}</span>
                  </div>
                  <div className="profile-preset-row" role="radiogroup" aria-label="Badge font">
                    {BADGE_FONTS.map((font) => (
                      <button
                        key={font.id}
                        type="button"
                        role="radio"
                        aria-checked={frameSettings.badgeFont === font.id}
                        className={`profile-preset-chip ${frameSettings.badgeFont === font.id ? 'active' : ''} ${font.pro ? locked : ''}`}
                        onClick={() => selectBadgeFont(font)}
                      >
                        {font.label}
                        {font.pro && !isPro && <ProBadge className="tiny" />}
                      </button>
                    ))}
                  </div>
                  <ProHint feature="fonts" hint={hint} />
                </div>
              )}

              <div className="profile-control-block">
                <div className="profile-control-label">
                  <span>SAVED PRESETS {!isPro && <ProBadge className="tiny" />}</span>
                  <span>{isPro ? `${savedPresets.length}/${MAX_SAVED_PRESETS}` : ''}</span>
                </div>
                {isPro ? (
                  <>
                    <div className="profile-saved-preset-form">
                      <input
                        className="profile-text-input"
                        value={presetName}
                        maxLength={32}
                        onChange={(event) => setPresetName(event.target.value)}
                        onKeyDown={(event) => { if (event.key === 'Enter') saveCurrentPreset(); }}
                        placeholder="Preset name"
                        aria-label="Preset name"
                      />
                      <button type="button" className="profile-download-pack-btn" onClick={saveCurrentPreset}>SAVE</button>
                    </div>
                    {savedPresets.length > 0 && (
                      <div className="profile-preset-row">
                        {savedPresets.map((preset) => (
                          <span key={preset.id} className="profile-saved-preset">
                            <button type="button" className="profile-preset-chip" onClick={() => applySavedPreset(preset)}>
                              <span style={{ background: preset.settings.arcColor }} />
                              {preset.name}
                            </button>
                            <button
                              type="button"
                              className="profile-saved-preset-delete"
                              onClick={() => deleteSavedPreset(preset)}
                              aria-label={`Delete preset ${preset.name}`}
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <button type="button" className="profile-pro-teaser" onClick={() => requirePro('presets')}>
                    Save your frame, colours, badge text and font as named presets on this device.
                  </button>
                )}
                <ProHint feature="presets" hint={hint} />
              </div>

              {/* Frame Color, Secondary Gradient Color & Text Color + Thickness/Type Size */}
              {frameStyle !== 'none' && (
                <>
                  <div className={`profile-color-grid ${['halftone', 'comic', 'split'].includes(frameSettings.frameStyle) ? 'three-cols' : ''}`}>
                    <label className="profile-color-control">
                      <span>{frameStyle === 'gradient' ? 'GRADIENT START' : 'FRAME COLOR'}</span>
                      <span className="profile-color-value">
                        <input
                          type="color"
                          value={arcColor}
                          onChange={(event) => setArcColor(event.target.value)}
                          aria-label={frameStyle === 'gradient' ? 'Gradient start color' : 'Frame color'}
                        />
                        <strong>{arcColor.toUpperCase()}</strong>
                      </span>
                    </label>
                    {frameStyle === 'gradient' ? (
                      <label className="profile-color-control">
                        <span>GRADIENT END</span>
                        <span className="profile-color-value">
                          <input
                            type="color"
                            value={secondaryColor}
                            onChange={(event) => setSecondaryColor(event.target.value)}
                            aria-label="Gradient end color"
                          />
                          <strong>{secondaryColor.toUpperCase()}</strong>
                        </span>
                      </label>
                    ) : (
                      <>
                      {['halftone', 'comic', 'split'].includes(frameSettings.frameStyle) && (
                        <label className="profile-color-control">
                          <span>{frameSettings.frameStyle === 'split' ? 'SECOND HALF' : 'ACCENT COLOR'}</span>
                          <span className="profile-color-value">
                            <input
                              type="color"
                              value={secondaryColor}
                              onChange={(event) => setSecondaryColor(event.target.value)}
                              aria-label="Accent color"
                            />
                            <strong>{secondaryColor.toUpperCase()}</strong>
                          </span>
                        </label>
                      )}
                      <label className="profile-color-control">
                        <span>TEXT COLOR</span>
                        <span className="profile-color-value">
                          <input
                            type="color"
                            value={textColor}
                            onChange={(event) => setTextColor(event.target.value)}
                            aria-label="Text color"
                          />
                          <strong>{textColor.toUpperCase()}</strong>
                        </span>
                      </label>
                      </>
                    )}
                  </div>

                  <div className="profile-range-grid" style={frameStyle === 'gradient' ? { gridTemplateColumns: '1fr' } : undefined}>
                    <label className="profile-range-control">
                      <span>
                        <b>FRAME THICKNESS</b>
                        <em>{arcWidth} PX</em>
                      </span>
                      <input
                        type="range"
                        min="40"
                        max="196"
                        step="2"
                        value={arcWidth}
                        onChange={(event) => setArcWidth(Number(event.target.value))}
                      />
                    </label>
                    {frameStyle !== 'gradient' && (
                      <label className="profile-range-control">
                        <span>
                          <b>TYPE SIZE</b>
                          <em>{fontSize} PX</em>
                        </span>
                        <input
                          type="range"
                          min="34"
                          max="74"
                          step="1"
                          value={fontSize}
                          onChange={(event) => setFontSize(Number(event.target.value))}
                        />
                      </label>
                    )}
                    {curvedTextGeometry(frameSettings.frameStyle, { scale: 1, arcWidth, fontSize }) && (
                      <label className="profile-range-control">
                        <span>
                          <b>TEXT POSITION</b>
                          <em>{textAngle}°</em>
                        </span>
                        <input
                          type="range"
                          min="-180"
                          max="180"
                          step="1"
                          value={textAngle}
                          aria-describedby="profile-text-position-help"
                          onChange={(event) => setTextAngle(Number(event.target.value))}
                        />
                        <small id="profile-text-position-help" className="profile-help-text">Or drag the text on the photo. 0° is the default spot{frameSettings.frameStyle === 'arc' ? '; tap the text to go back to it' : ''}.</small>
                      </label>
                    )}
                  </div>
                </>
              )}

              {/* Photo Zoom, Rotate & Mirror Controls */}
              <div className="profile-control-block profile-section-divider">
                <div className="profile-control-label">
                  <span>PHOTO ZOOM, ROTATE & MIRROR</span>
                  <button type="button" className="profile-center-btn" onClick={resetPhotoTransform}>
                    <i className="ph ph-arrow-counter-clockwise profile-icon" aria-hidden="true" />RESET TRANSFORM
                  </button>
                </div>

                <label className="profile-range-control">
                  <span>
                    <b>PHOTO ZOOM</b>
                    <em>{(activePhoto?.zoom || 1).toFixed(2)}×</em>
                  </span>
                  <input
                    type="range"
                    min="1"
                    max="2.5"
                    step="0.01"
                    value={activePhoto?.zoom || 1}
                    onChange={(event) => updateActivePhoto({ zoom: Number(event.target.value) })}
                  />
                </label>

                <label className="profile-range-control" style={{ marginTop: '.65rem' }}>
                  <span>
                    <b>FINE ROTATION ANGLE</b>
                    <em>{activePhoto?.rotation || 0}°</em>
                  </span>
                  <input
                    type="range"
                    min="-180"
                    max="180"
                    step="1"
                    value={activePhoto?.rotation || 0}
                    onChange={(event) => updateActivePhoto({ rotation: Number(event.target.value) })}
                  />
                </label>

                <div className="profile-transform-actions">
                  <button
                    type="button"
                    className="profile-action-chip"
                    onClick={() =>
                      updateActivePhoto((p) => {
                        const next = ((p.rotation - 90 + 540) % 360) - 180;
                        return { rotation: next };
                      })
                    }
                  >
                    <i className="ph ph-arrow-counter-clockwise profile-icon" aria-hidden="true" />ROTATE -90°
                  </button>
                  <button
                    type="button"
                    className="profile-action-chip"
                    onClick={() =>
                      updateActivePhoto((p) => {
                        const next = ((p.rotation + 90 + 540) % 360) - 180;
                        return { rotation: next === -180 ? 180 : next };
                      })
                    }
                  >
                    <i className="ph ph-arrow-clockwise profile-icon" aria-hidden="true" />ROTATE +90°
                  </button>
                  <button
                    type="button"
                    className={`profile-action-chip ${activePhoto?.mirrorX ? 'active' : ''}`}
                    onClick={() => updateActivePhoto((p) => ({ mirrorX: !p.mirrorX }))}
                  >
                    <i className="ph ph-flip-horizontal profile-icon" aria-hidden="true" />MIRROR H
                  </button>
                  <button
                    type="button"
                    className={`profile-action-chip ${activePhoto?.mirrorY ? 'active' : ''}`}
                    onClick={() => updateActivePhoto((p) => ({ mirrorY: !p.mirrorY }))}
                  >
                    <i className="ph ph-flip-vertical profile-icon" aria-hidden="true" />MIRROR V
                  </button>
                </div>
              </div>

              {/* Background Removal & Background Color Controls */}
              <div className="profile-control-block profile-section-divider">
                <div className="profile-control-label">
                  <span>BACKGROUND REMOVAL & COLOR</span>
                  <span>{activePhoto?.bgRemoved ? 'CUTOUT ACTIVE' : 'ORIGINAL BG'}</span>
                </div>

                <div className="profile-bg-top-row">
                  <button
                    type="button"
                    className={`profile-remove-bg-btn ${activePhoto?.bgRemoved ? 'active' : ''}`}
                    onClick={handleToggleRemoveBg}
                    disabled={isRemovingBg}
                  >
                    <i className="ph ph-magic-wand" aria-hidden="true" />
                    <span>
                      {isRemovingBg
                        ? 'REMOVING BACKGROUND...'
                        : activePhoto?.bgRemoved
                          ? 'BACKGROUND REMOVED (RESTORE)'
                          : 'REMOVE BACKGROUND'}
                    </span>
                  </button>
                  <button
                    ref={bgInfoBtnRef}
                    type="button"
                    className={`profile-bg-info-btn ${showBgInfo ? 'active' : ''}`}
                    aria-expanded={showBgInfo}
                    aria-controls="profile-bg-info"
                    aria-label="How the smart cut-out works"
                    title="How the smart cut-out works"
                    onClick={() => setShowBgInfo((open) => !open)}
                  >
                    <i className={`ph ${showBgInfo ? 'ph-x' : 'ph-info'}`} aria-hidden="true" />
                  </button>
                </div>

                {showBgInfo && (
                  <div
                    id="profile-bg-info"
                    className="profile-bg-info-panel"
                    role="region"
                    aria-label="How the smart cut-out works"
                  >
                    <div className="profile-bg-info-title">SMART CUT-OUT</div>
                    <ul>
                      <li>
                        <i className="ph ph-user-focus" aria-hidden="true" />
                        <span>
                          <b>Finds you, not the colours.</b> A person-detection model picks you out of the photo, so
                          hair, glasses and shoulders stay put, even against a wall the same shade as your hair.
                        </span>
                      </li>
                      <li>
                        <i className="ph ph-shield-check" aria-hidden="true" />
                        <span>
                          <b>Never uploaded.</b> It runs entirely in your browser. Your portrait doesn’t leave this
                          device.
                        </span>
                      </li>
                      <li>
                        <i className="ph ph-sliders-horizontal" aria-hidden="true" />
                        <span>
                          <b>Tune the edge.</b> After removing, use Edge softness for crisper or softer edges, then pick a
                          new background colour.
                        </span>
                      </li>
                      <li>
                        <i className="ph ph-download-simple" aria-hidden="true" />
                        <span>
                          <b>About 4 MB, once.</b> The first cut-out downloads the model; after that it’s much quicker.
                        </span>
                      </li>
                    </ul>
                  </div>
                )}

                {activePhoto?.bgRemoved && (
                  <label className="profile-range-control" style={{ marginTop: '.7rem' }}>
                    <span>
                      <b>EDGE SOFTNESS</b>
                      <em>{activePhoto.edgeSoftness ?? DEFAULT_EDGE_SOFTNESS}</em>
                    </span>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      step="5"
                      aria-label="Edge softness"
                      value={activePhoto.edgeSoftness ?? DEFAULT_EDGE_SOFTNESS}
                      onChange={(event) => handleSoftnessChange(Number(event.target.value))}
                    />
                  </label>
                )}

                <div className="profile-bg-swatches" role="radiogroup" aria-label="Background color">
                  {BG_COLOR_SWATCHES.map((swatch) => {
                    const isSelected = (activePhoto?.bgColor || 'transparent') === swatch.value;
                    return (
                      <button
                        key={swatch.id}
                        type="button"
                        className={`profile-bg-swatch ${swatch.value === 'transparent' ? 'checker' : ''} ${isSelected ? 'active' : ''}`}
                        style={swatch.value !== 'transparent' ? { background: swatch.value } : undefined}
                        onClick={() => handleSelectBgColor(swatch.value)}
                        title={`Background: ${swatch.label}`}
                        aria-label={`Background: ${swatch.label}`}
                      />
                    );
                  })}
                  <label className="profile-bg-custom-picker" title="Custom background color">
                    <input
                      type="color"
                      value={
                        activePhoto?.bgColor && activePhoto.bgColor !== 'transparent'
                          ? activePhoto.bgColor
                          : '#FF6A00'
                      }
                      onChange={(event) => handleSelectBgColor(event.target.value)}
                      aria-label="Custom background color"
                    />
                    <i className="ph ph-eyedropper" aria-hidden="true" />
                  </label>
                </div>

                <div className="profile-control-label profile-sub-label">
                  <span>BACKDROPS {!isPro && <ProBadge className="tiny" />}</span>
                  <span>{isPro && activePhoto?.backdrop ? PHOTO_BACKDROPS.find((b) => b.id === activePhoto.backdrop)?.label.toUpperCase() : ''}</span>
                </div>
                <div className="profile-preset-row" role="group" aria-label="Backdrop behind the cut-out">
                  {PHOTO_BACKDROPS.map((backdrop) => {
                    const on = isPro && activePhoto?.bgRemoved && activePhoto?.backdrop === backdrop.id;
                    return (
                      <button
                        key={backdrop.id}
                        type="button"
                        aria-pressed={Boolean(on)}
                        className={`profile-preset-chip ${on ? 'active' : ''} ${locked}`}
                        onClick={() => selectBackdrop(backdrop)}
                        disabled={isRemovingBg}
                        title={backdrop.hint}
                      >
                        <span className={`profile-backdrop-dot ${backdrop.id}`} aria-hidden="true" />
                        {backdrop.label}
                      </button>
                    );
                  })}
                </div>
                <ProHint feature="backdrops" hint={hint} />

              </div>

              {/* Photo look (Pro) */}
              <div className="profile-control-block profile-section-divider">
                <div className="profile-control-label">
                  <span>PHOTO LOOK {!isPro && <ProBadge className="tiny" />}</span>
                  <span>{isPro && activePhoto?.look !== 'none' ? PHOTO_LOOKS.find((l) => l.id === activePhoto?.look)?.label.toUpperCase() : ''}</span>
                </div>
                <div className="profile-preset-row" role="radiogroup" aria-label="Photo look">
                  {PHOTO_LOOKS.map((look) => {
                    const current = isPro ? activePhoto?.look || 'none' : 'none';
                    return (
                      <button
                        key={look.id}
                        type="button"
                        role="radio"
                        aria-checked={current === look.id}
                        className={`profile-preset-chip ${current === look.id ? 'active' : ''} ${look.id === 'none' ? '' : locked}`}
                        onClick={() => selectLook(look)}
                      >
                        {look.label}
                      </button>
                    );
                  })}
                </div>
                <ProHint feature="looks" hint={hint} />
                {isPro && activePhoto && activePhoto.look !== 'none' && (
                  <label className="profile-range-control" style={{ marginTop: '.7rem' }}>
                    <span>
                      <b>STRENGTH</b>
                      <em>{activePhoto.lookStrength ?? 100}%</em>
                    </span>
                    <input
                      type="range"
                      min="10"
                      max="100"
                      step="5"
                      aria-label="Look strength"
                      value={activePhoto.lookStrength ?? 100}
                      onChange={(event) => updateActivePhoto({ lookStrength: Number(event.target.value) })}
                    />
                  </label>
                )}
                {activePhoto?.look === 'duotone' && isPro && <p className="profile-help-text">Duotone uses your frame colour.</p>}
              </div>

              {/* Border Ring Accent */}
              <div className="profile-control-block profile-section-divider">
                <div className="profile-control-label">
                  <span>OUTER BORDER RING</span>
                  <span>{borderWidth} PX</span>
                </div>
                <div className="profile-border-row">
                  <input
                    type="range"
                    min="0"
                    max="28"
                    step="2"
                    aria-label="Outer border width"
                    value={borderWidth}
                    onChange={(event) => setBorderWidth(Number(event.target.value))}
                  />
                  <input
                    type="color"
                    value={borderColor}
                    onChange={(event) => {
                      setBorderColor(event.target.value);
                      if (borderWidth === 0) setBorderWidth(12);
                    }}
                    aria-label="Outer border color"
                  />
                </div>
              </div>

              {/* Profile Picture Quality Diagnostics */}
              <div className="profile-quality-card">
                <div className="profile-quality-title">✓ IS THIS A GOOD PROFILE PICTURE?</div>
                <ul>
                  <li>
                    <span className="profile-quality-dot" aria-hidden="true">●</span> Sharp: Optimized export is {selectedPlatform.size} × {selectedPlatform.size} px for {selectedPlatform.name}.
                  </li>
                  <li>
                    <span className="profile-quality-dot" aria-hidden="true">●</span> {frameStyle === 'gradient' ? 'Frame style: Gradient 360° ring without text overlay.' : frameStyle === 'none' ? 'Clean portrait mode with no frame or text overlay.' : <span>Copy starts with <strong>{badgeText}</strong> and stays legible down to 32 px.</span>}
                  </li>
                  <li>
                    <span className="profile-quality-dot" aria-hidden="true">●</span> Contrasts cleanly in both light and dark mode across all 10 social apps.
                  </li>
                </ul>
              </div>
            </div>

            {/* RIGHT PANEL: ALL APPS, COMPARE & ON A PROFILE PREVIEWS + MULTI-SOCIAL OPTIMIZER */}
            <div className="profile-preview-panel">
              <div className="profile-preview-toolbar">
                <div className="profile-view-tabs" role="tablist" aria-label="Preview view mode">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={previewTab === 'apps'}
                    className={`profile-view-tab ${previewTab === 'apps' ? 'active' : ''}`}
                    onClick={() => setPreviewTab('apps')}
                  >
                    <i className="ph ph-squares-four" aria-hidden="true" /> ALL APPS
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={previewTab === 'compare'}
                    className={`profile-view-tab ${previewTab === 'compare' ? 'active' : ''}`}
                    onClick={() => setPreviewTab('compare')}
                  >
                    <i className="ph ph-columns" aria-hidden="true" /> COMPARE ({photos.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={previewTab === 'profile'}
                    className={`profile-view-tab ${previewTab === 'profile' ? 'active' : ''}`}
                    onClick={() => setPreviewTab('profile')}
                  >
                    <i className="ph ph-device-mobile" aria-hidden="true" /> ON A PROFILE
                  </button>
                </div>

                <div className="profile-preview-right-actions">
                  <div className="profile-phone-tab-group" role="radiogroup" aria-label="Select mobile profile app">
                    {[
                      { id: 'linkedin', label: 'LinkedIn' },
                      { id: 'instagram', label: 'Instagram' },
                      { id: 'tiktok', label: 'TikTok' }
                    ].map((app) => {
                      const isSelected = previewTab === 'profile' && selectedPlatformId === app.id;
                      return (
                        <button
                          key={app.id}
                          type="button"
                          className={`profile-phone-tab-btn ${isSelected ? 'active' : ''}`}
                          onClick={() => {
                            setSelectedPlatformId(app.id);
                            setPreviewTab('profile');
                            setNotice(`Showing the ${app.label} profile preview.`);
                          }}
                          title={`Preview on ${app.label} mobile profile`}
                        >
                          {SOCIAL_ICONS[app.id]}
                        </button>
                      );
                    })}
                  </div>

                  <div className="profile-theme-pills" role="group" aria-label="Preview theme mode">
                    <button
                      type="button"
                      className={previewTheme === 'light' ? 'active' : ''}
                      onClick={() => setPreviewTheme('light')}
                      title="Light mode"
                    >
                      <i className="ph ph-sun" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className={previewTheme === 'dark' ? 'active' : ''}
                      onClick={() => setPreviewTheme('dark')}
                      title="Dark mode"
                    >
                      <i className="ph ph-moon" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className={previewTheme === 'split' ? 'active' : ''}
                      onClick={() => setPreviewTheme('split')}
                      title="Split light & dark mode"
                    >
                      <i className="ph ph-circle-half" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Social Optimization Target Bar (All 10 Socials) */}
              <div className="profile-social-target-bar">
                <div className="profile-social-target-header">
                  <span>OPTIMIZE & EXPORT FOR SOCIAL PLATFORM:</span>
                  <button
                    type="button"
                    className="profile-export-all-inline"
                    onClick={downloadAllSocialsPack}
                    disabled={isExportingPack}
                  >
                    {isExportingPack ? 'EXPORTING 10 PNGS...' : '⬇ DOWNLOAD ALL 10 SOCIALS PACK'}
                  </button>
                </div>
                <div className="profile-social-pills">
                  {SOCIAL_PLATFORMS.map((platform) => {
                    const isCurrent = platform.id === selectedPlatform.id;
                    return (
                      <button
                        key={platform.id}
                        type="button"
                        className={`profile-social-pill ${isCurrent ? 'active' : ''} ${platform.id}`}
                        onClick={() => {
                          setSelectedPlatformId(platform.id);
                          setNotice(`Exporting for ${platform.name} · ${platform.size} × ${platform.size} px`);
                        }}
                      >
                        <span
                          className={`profile-social-badge ${platform.id}`}
                          style={platform.id === 'slack' || platform.id === 'threads' ? undefined : { color: platform.accent }}
                        >
                          {SOCIAL_ICONS[platform.id]}
                        </span>
                        <span>{platform.name}</span>
                        <small>{platform.size}px</small>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* VIEW 1: ALL APPS (LinkedIn, Instagram, TikTok, Slack, Facebook, X, Threads, Discord, WhatsApp, YouTube) */}
              {previewTab === 'apps' && (
                <div className="profile-apps-scroll">
                  {SOCIAL_PLATFORMS.map((platform) => {
                    const isRoundedSquare = platform.shape === 'rounded-square';
                    const modes =
                      previewTheme === 'light'
                        ? ['light']
                        : previewTheme === 'dark'
                          ? ['dark']
                          : ['light', 'dark'];

                    return (
                      <article key={platform.id} className={`profile-social-card ${platform.id}`}>
                        <header className="profile-social-card-head">
                          <div className="profile-social-card-title">
                            <span
                              className={`profile-app-brand-icon ${platform.id}`}
                              style={platform.id === 'slack' || platform.id === 'threads' ? undefined : { color: platform.accent }}
                            >
                              {SOCIAL_ICONS[platform.id]}
                            </span>
                            <strong>{platform.name}</strong>
                            <span className="profile-social-spec">
                              {platform.size} × {platform.size} PX · {isRoundedSquare ? 'ROUNDED SQUARE' : 'CIRCLE'}
                            </span>
                          </div>
                          <button
                            type="button"
                            className="profile-social-export-btn"
                            onClick={() => exportPlatformImage(platform)}
                          >
                            EXPORT {platform.name.toUpperCase()} PNG ↓
                          </button>
                        </header>

                        <div className={`profile-social-modes ${modes.length === 1 ? 'single-mode' : ''}`}>
                          {modes.map((mode) => (
                            <div key={mode} className={`profile-social-pane ${mode}`}>
                              {/* Main Profile Row */}
                              <div className="profile-mock-hero">
                                <div
                                  className={`profile-avatar-shell lg ${isRoundedSquare ? 'rounded-square' : ''} ${platform.storyRing ? 'story-ring' : ''}`}
                                >
                                  <img src={activeThumbUrl} alt={`${platform.name} profile preview`} />
                                  {platform.statusDot && (
                                    <span
                                      className="profile-status-indicator"
                                      style={{ background: platform.statusDot }}
                                    />
                                  )}
                                </div>
                                <div className="profile-mock-user">
                                  <strong>Your Name</strong>
                                  <span>@yourname</span>
                                </div>
                              </div>

                              {/* Post + Story Row */}
                              <div className="profile-mock-row">
                                {platform.storyRing && (
                                  <div className="profile-mock-story">
                                    <div className="profile-avatar-shell md story-ring">
                                      <img src={activeThumbUrl} alt="Story ring preview" />
                                    </div>
                                    <small>STORY</small>
                                  </div>
                                )}
                                <div className="profile-mock-item">
                                  <div className="profile-mock-inline">
                                    <div className={`profile-avatar-shell sm ${isRoundedSquare ? 'rounded-square' : ''}`}>
                                      <img src={activeThumbUrl} alt="Post avatar" />
                                    </div>
                                    <div>
                                      <strong>Your Name</strong>
                                      <span>@yourname</span>
                                    </div>
                                  </div>
                                  <small>POST · 48 PX</small>
                                </div>
                              </div>

                              {/* Comment Row */}
                              <div className="profile-mock-item">
                                <div className="profile-mock-inline">
                                  <div className={`profile-avatar-shell xs ${isRoundedSquare ? 'rounded-square' : ''}`}>
                                    <img src={activeThumbUrl} alt="Comment avatar" />
                                  </div>
                                  <div className="profile-mock-bubble">
                                    <strong>yourname</strong> Love this 🙌
                                  </div>
                                </div>
                                <small>COMMENT · 32 PX</small>
                              </div>

                              {/* Chats / DM Row */}
                              <div className="profile-mock-item">
                                <div className="profile-mock-inline">
                                  <div className={`profile-avatar-shell sm ${isRoundedSquare ? 'rounded-square' : ''}`}>
                                    <img src={activeThumbUrl} alt="Chat avatar" />
                                  </div>
                                  <div>
                                    <strong>Your Name</strong>
                                    <span>Sounds good, see you t...</span>
                                  </div>
                                </div>
                                <small>CHATS · 40 PX</small>
                              </div>
                            </div>
                          ))}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

              {/* VIEW 2: COMPARE UPLOADED PHOTOS SIDE BY SIDE (128px, 72px, 48px, 32px, 24px in Light & Dark) */}
              {previewTab === 'compare' && (
                <div className="profile-compare-wrap">
                  {(previewTheme === 'light'
                    ? ['light']
                    : previewTheme === 'dark'
                      ? ['dark']
                      : ['light', 'dark']
                  ).map((mode) => (
                    <div key={mode} className={`profile-compare-card ${mode}`}>
                      <div
                        className="profile-compare-header"
                        style={{ gridTemplateColumns: `84px repeat(${photos.length}, minmax(110px, 1fr))` }}
                      >
                        <span className="profile-compare-mode-tag">{mode.toUpperCase()}</span>
                        {photos.map((photo, idx) => {
                          const isChosen = photo.id === activePhoto?.id;
                          return (
                            <div key={photo.id} className="profile-compare-col-head">
                              <button
                                type="button"
                                className={`profile-compare-choose-btn ${isChosen ? 'chosen' : ''}`}
                                onClick={() => {
                                  setActivePhotoId(photo.id);
                                  setNotice(`Photo ${idx + 1} selected.`);
                                }}
                              >
                                {isChosen ? 'CHOSEN' : `USE PHOTO ${idx + 1}`}
                              </button>
                            </div>
                          );
                        })}
                      </div>

                      {[128, 72, 48, 32, 24].map((pxSize) => (
                        <div
                          key={pxSize}
                          className="profile-compare-row"
                          style={{ gridTemplateColumns: `84px repeat(${photos.length}, minmax(110px, 1fr))` }}
                        >
                          <span className="profile-compare-px">{pxSize} px</span>
                          {photos.map((photo, idx) => {
                            const thumb = renderedThumbs[photo.id] || photo.originalSrc;
                            const isRoundedSquare = selectedPlatform.shape === 'rounded-square';
                            return (
                              <div key={photo.id} className="profile-compare-cell">
                                <img
                                  src={thumb}
                                  alt={`Photo ${idx + 1} at ${pxSize}px`}
                                  style={{
                                    width: `${pxSize}px`,
                                    height: `${pxSize}px`,
                                    borderRadius: isRoundedSquare ? '22%' : '50%'
                                  }}
                                />
                              </div>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}

              {/* VIEW 3: ON A PROFILE (Mobile Phone Mockup across any selected social platform) */}
              {previewTab === 'profile' && (
                <div className="profile-phone-stage">
                  {selectedPlatformId === 'instagram' ? (
                    /* Instagram Mobile Profile Mockup matching user reference */
                    <div className={`profile-phone-mockup instagram ${previewTheme === 'dark' ? 'dark' : 'light'}`}>
                      <div className="profile-phone-statusbar">
                        <span>9:41</span>
                        <div className="profile-phone-island" />
                        <div className="profile-phone-status-icons">
                          <span>5G ▮</span>
                        </div>
                      </div>

                      <div className="profile-ig-header-bar">
                        <div className="profile-ig-handle-dropdown">
                          <strong>yourname</strong>
                          <span>▾</span>
                        </div>
                        <div className="profile-ig-header-actions">
                          <button type="button" aria-label="Create post">＋</button>
                          <button type="button" aria-label="Menu">☰</button>
                        </div>
                      </div>

                      <div className="profile-ig-main-row">
                        <div className="profile-avatar-shell lg story-ring">
                          <img src={activeThumbUrl} alt="Instagram profile avatar" />
                        </div>
                        <div className="profile-ig-stats-row">
                          <div className="profile-ig-stat">
                            <strong>128</strong>
                            <span>posts</span>
                          </div>
                          <div className="profile-ig-stat">
                            <strong>1.3K</strong>
                            <span>followers</span>
                          </div>
                          <div className="profile-ig-stat">
                            <strong>312</strong>
                            <span>following</span>
                          </div>
                        </div>
                      </div>

                      <div className="profile-ig-bio">
                        <h4>Your Name</h4>
                        <p>Sharing what I learn, one post at a time ✨</p>
                        <p>New carousel every Tuesday</p>
                      </div>

                      <div className="profile-ig-actions">
                        <button type="button">Edit profile</button>
                        <button type="button">Share profile</button>
                      </div>

                      <div className="profile-ig-highlights">
                        <div className="profile-ig-highlight-item">
                          <div className="profile-ig-highlight-circle" />
                          <span>Tips</span>
                        </div>
                        <div className="profile-ig-highlight-item">
                          <div className="profile-ig-highlight-circle" />
                          <span>Behind</span>
                        </div>
                        <div className="profile-ig-highlight-item">
                          <div className="profile-ig-highlight-circle" />
                          <span>Reviews</span>
                        </div>
                        <div className="profile-ig-highlight-item">
                          <div className="profile-ig-highlight-circle plus">＋</div>
                          <span>New</span>
                        </div>
                      </div>

                      <div className="profile-ig-tabs">
                        <button type="button" className="active" title="Posts grid">
                          <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M3 3h7v7H3V3zm11 0h7v7h-7V3zm-11 11h7v7H3v-7zm11 0h7v7h-7v-7z"/></svg>
                        </button>
                        <button type="button" title="Reels">
                          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="2" width="20" height="20" rx="3"/><line x1="7" y1="2" x2="7" y2="8"/><line x1="17" y1="2" x2="17" y2="8"/><line x1="2" y1="8" x2="22" y2="8"/></svg>
                        </button>
                        <button type="button" title="Tagged">
                          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="7" r="4"/><path d="M5.5 21a6.5 6.5 0 0 1 13 0"/></svg>
                        </button>
                      </div>

                      <div className="profile-ig-grid">
                        <div className="profile-ig-grid-cell" />
                        <div className="profile-ig-grid-cell" />
                        <div className="profile-ig-grid-cell" />
                        <div className="profile-ig-grid-cell" />
                        <div className="profile-ig-grid-cell" />
                        <div className="profile-ig-grid-cell" />
                      </div>

                      <div className="profile-ig-bottom-nav">
                        <span>🏠</span>
                        <span>🔍</span>
                        <span>⊞</span>
                        <span>🎬</span>
                        <div className="profile-ig-nav-avatar">
                          <img src={activeThumbUrl} alt="Mini nav avatar" />
                        </div>
                      </div>
                    </div>
                  ) : selectedPlatformId === 'tiktok' ? (
                    /* TikTok Mobile Profile Mockup */
                    <div className={`profile-phone-mockup tiktok ${previewTheme === 'dark' ? 'dark' : 'light'}`}>
                      <div className="profile-phone-statusbar">
                        <span>9:41</span>
                        <div className="profile-phone-island" />
                        <div className="profile-phone-status-icons">
                          <span>5G ▮</span>
                        </div>
                      </div>

                      <div className="profile-tt-header-bar">
                        <div className="profile-tt-handle-dropdown">
                          <strong>yourname</strong>
                          <span>▾</span>
                        </div>
                        <div className="profile-tt-header-actions">
                          <button type="button" aria-label="Saved">🔖</button>
                          <button type="button" aria-label="Menu">☰</button>
                        </div>
                      </div>

                      <div className="profile-tt-center-head">
                        <div className="profile-avatar-shell lg">
                          <img src={activeThumbUrl} alt="TikTok profile avatar" />
                        </div>
                        <strong>@yourname</strong>
                      </div>

                      <div className="profile-tt-stats">
                        <div><strong>142</strong><span>Following</span></div>
                        <div><strong>84.2K</strong><span>Followers</span></div>
                        <div><strong>1.2M</strong><span>Likes</span></div>
                      </div>

                      <div className="profile-tt-actions">
                        <button type="button">Edit profile</button>
                        <button type="button">Share profile</button>
                      </div>

                      <div className="profile-tt-bio">
                        <p>Daily design breakdowns & creative workflows 🎬</p>
                        <small>rynell.studio</small>
                      </div>

                      <div className="profile-tt-tabs">
                        <button type="button" className="active">▥</button>
                        <button type="button">🔒</button>
                        <button type="button">♡</button>
                      </div>

                      <div className="profile-tt-grid">
                        <div className="profile-tt-video-card"><span>▶ 42.1K</span></div>
                        <div className="profile-tt-video-card"><span>▶ 18.5K</span></div>
                        <div className="profile-tt-video-card"><span>▶ 95.3K</span></div>
                      </div>

                      <div className="profile-tt-bottom-nav">
                        <span>Home</span>
                        <span>Friends</span>
                        <span className="profile-tt-create-btn">＋</span>
                        <span>Inbox</span>
                        <span className="active">Profile</span>
                      </div>
                    </div>
                  ) : (
                    /* LinkedIn Mobile Profile Mockup matching user reference */
                    <div className={`profile-phone-mockup linkedin ${previewTheme === 'dark' ? 'dark' : 'light'}`}>
                      <div className="profile-phone-statusbar">
                        <span>9:41</span>
                        <div className="profile-phone-island" />
                        <div className="profile-phone-status-icons">
                          <span>5G ▮</span>
                        </div>
                      </div>

                      <div className="profile-li-searchbar">
                        <div className="profile-li-search-avatar">
                          <img src={activeThumbUrl} alt="Mini search avatar" />
                        </div>
                        <div className="profile-li-search-box">
                          <span>🔍</span>
                          <span>Search</span>
                        </div>
                        <span className="profile-li-chat-icon">💬</span>
                      </div>

                      <div className="profile-li-banner" />

                      <div className="profile-li-body">
                        <div className="profile-li-avatar-wrapper">
                          <div className="profile-avatar-shell lg" style={{ border: '4px solid #FFF' }}>
                            <img src={activeThumbUrl} alt="LinkedIn phone avatar" />
                          </div>
                        </div>

                        <div className="profile-li-meta">
                          <h3>Your Name</h3>
                          <p>Helping founders tell their story | Carousels, content and personal brand</p>
                          <div className="profile-li-location">Barcelona, Spain · <a>Contact info</a></div>
                          <div className="profile-li-connections">500+ connections</div>
                        </div>

                        <div className="profile-li-actions">
                          <button type="button" className="profile-li-btn-open">Open to</button>
                          <button type="button" className="profile-li-btn-outline">Add section</button>
                          <button type="button" className="profile-li-btn-circle">···</button>
                        </div>

                        <div className="profile-li-feed-section">
                          <div className="profile-phone-feed-label">POST · 48 PX</div>
                          <div className="profile-li-post-card">
                            <div className="profile-avatar-shell sm">
                              <img src={activeThumbUrl} alt="Post 48px avatar" />
                            </div>
                            <div className="profile-li-post-details">
                              <strong>Your Name · You</strong>
                              <span className="profile-li-post-desc">Helping founders tell their story | Carousels, co...</span>
                              <span className="profile-li-post-time">2h · 🌐</span>
                              <div className="profile-phone-skeleton-lines">
                                <span />
                                <span />
                              </div>
                            </div>
                          </div>

                          <div className="profile-phone-feed-label">COMMENT · 32 PX</div>
                          <div className="profile-li-comment-card">
                            <div className="profile-avatar-shell xs">
                              <img src={activeThumbUrl} alt="Comment 32px avatar" />
                            </div>
                            <div className="profile-li-comment-bubble">
                              <strong>Your Name</strong>
                              <span>Helping founders tell their story | Carousels, c...</span>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="profile-li-bottom-nav">
                        <div className="profile-li-nav-item active">
                          <span>🏠</span>
                          <small>Home</small>
                        </div>
                        <div className="profile-li-nav-item">
                          <span>👥</span>
                          <small>My Network</small>
                        </div>
                        <div className="profile-li-nav-item">
                          <span>➕</span>
                          <small>Post</small>
                        </div>
                        <div className="profile-li-nav-item">
                          <span>🔔</span>
                          <small>Notifications</small>
                        </div>
                        <div className="profile-li-nav-item">
                          <span>💼</span>
                          <small>Jobs</small>
                        </div>
                      </div>
                    </div>
                  )}

                  <p className="profile-preview-note">
                    {selectedPlatformId === 'linkedin'
                      ? 'Your picture on your LinkedIn profile on a phone, next to a post (48 px) and a comment (40 px): the sizes where a frame has to stay readable.'
                      : 'Your picture on a LinkedIn, Instagram or TikTok profile.'}
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="profile-export-bar">
            <span className="profile-notice" aria-live="polite">{notice}</span>
            <div className="profile-privacy-note">
              <span>●</span> Your photos never leave this device
            </div>
            <div className="profile-export-buttons">
              <button
                type="button"
                className="profile-download-pack-btn"
                onClick={downloadAllSocialsPack}
                disabled={isExportingPack}
              >
                {isExportingPack ? 'EXPORTING PACK...' : 'EXPORT ALL 10 SOCIALS'}
              </button>
              <button
                type="button"
                className="profile-download-btn"
                onClick={() => exportPlatformImage(selectedPlatform)}
              >
                DOWNLOAD {selectedPlatform.name.toUpperCase()} ({selectedPlatform.size}×{selectedPlatform.size}) <span>↓</span>
              </button>
            </div>
            <label className="profile-credit-toggle">
              <input type="checkbox" checked={addCredit} onChange={(event) => setAddCredit(event.target.checked)} />
              Add a small “made with studio.rynell.org” credit
            </label>
            <PostExportLine tool="profile-pic" className="profile-tip-line" />
            <div className="profile-pro-exports" aria-label="Pro exports">
              <span className="profile-pro-exports-label">PRO EXPORTS {!isPro && <ProBadge className="tiny" />}</span>
              <label className="profile-motion-select">
                <span>MOTION</span>
                <select value={motion} onChange={(event) => setMotion(event.target.value)}>
                  {ANIMATION_MOTIONS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                </select>
              </label>
              <button type="button" className={`profile-download-pack-btn ${locked}`} onClick={() => exportAnimated('gif')} disabled={Boolean(proExporting)}>
                {proExporting === 'gif' ? 'RENDERING GIF…' : 'ANIMATED GIF'}
              </button>
              <button
                type="button"
                className={`profile-download-pack-btn ${locked}`}
                onClick={() => exportAnimated('video')}
                disabled={Boolean(proExporting) || (isPro && !videoType)}
                title={videoType ? undefined : 'This browser can’t record video'}
              >
                {proExporting === 'video' ? 'RECORDING…' : `ANIMATED ${videoType ? videoType.ext.toUpperCase() : 'VIDEO'}`}
              </button>
              <button type="button" className={`profile-download-pack-btn ${locked}`} onClick={exportBatchZip} disabled={Boolean(proExporting) || isExportingPack}>
                {proExporting === 'batch' ? 'PACKING…' : `ALL ${photos.length} PHOTO${photos.length === 1 ? '' : 'S'} × 10 SIZES`}
              </button>
              <ProHint feature="animated" hint={hint} />
              <ProHint feature="batch" hint={hint} />
            </div>
            <div className="profile-banner-block" role="group" aria-label="Matching banner">
              <div className="profile-banner-head">
                <span className="profile-pro-exports-label">MATCHING BANNER {!isPro && <ProBadge className="tiny" />}</span>
                <div className="profile-preset-row" role="radiogroup" aria-label="Banner size">
                  {BANNER_SIZES.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      role="radio"
                      aria-checked={bannerSizeId === b.id}
                      className={`profile-preset-chip ${bannerSizeId === b.id ? 'active' : ''}`}
                      onClick={() => setBannerSizeId(b.id)}
                    >
                      {b.label} · {b.w}×{b.h}
                    </button>
                  ))}
                </div>
              </div>
              <canvas
                ref={bannerCanvasRef}
                className="profile-banner-canvas"
                role="img"
                aria-label={`${bannerSize.label} preview: ${bannerLine}`}
              />
              <div className="profile-banner-form">
                <input
                  className="profile-text-input"
                  value={bannerText}
                  maxLength={BANNER_TEXT_MAX}
                  onChange={(event) => setBannerText(event.target.value)}
                  placeholder={defaultBannerText}
                  aria-label="Banner text"
                />
                <button type="button" className={`profile-download-pack-btn ${locked}`} onClick={exportBanner}>
                  DOWNLOAD BANNER {!isPro && <ProBadge className="tiny" />}
                </button>
              </div>
              <ProHint feature="banner" hint={hint} />
              <p className="profile-help-text">Same colours and font as your frame. The text stays on the right, clear of where your profile picture covers the banner.</p>
            </div>
          </div>
        </div>

        <div className="profile-steps">
          <span><b>01</b> UPLOAD & COMPARE MULTIPLE PORTRAITS</span>
          <span><b>02</b> PICK FRAME, #COPY, ROTATION & BG COLOR</span>
          <span><b>03</b> EXPORT OPTIMIZED FOR ALL 10 SOCIALS</span>
        </div>
        <p className="profile-disclaimer">
          Independent creator tool. Not affiliated with or endorsed by LinkedIn, Instagram, TikTok, Slack, Facebook, X, Threads, Discord, WhatsApp, or YouTube.
        </p>
      </div>

      <style>{`
        .profile-maker-section { position: relative; padding: 8rem 0 6rem; background: var(--bg-primary); color: var(--text-primary); overflow: hidden; scroll-margin-top: 80px; }
        .profile-maker-container { position: relative; z-index: 1; }
        .profile-maker-header { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: end; gap: 2rem; margin-bottom: 2.4rem; }
        .profile-kicker { display: flex; align-items: center; gap: .6rem; font: 800 .78rem/1 var(--font-body); letter-spacing: 1.5px; color: var(--studio-accent-cyan); }
        .profile-kicker span { width: 28px; height: 3px; background: var(--primary-orange); }
        .profile-maker-title { max-width: 1040px; margin: 1rem 0 .8rem; font-size: clamp(3.6rem, 7.6vw, 7.8rem); letter-spacing: 1px; line-height: .84; transform: skewX(-7deg); text-wrap: balance; }
        .profile-maker-title::first-line { color: var(--primary-orange); }
        .profile-maker-subtitle { max-width: 780px; color: var(--text-secondary); font-size: 1rem; }
        .profile-local-stamp { padding: 1rem 1.15rem .85rem; border: 3px solid var(--primary-orange); color: var(--primary-orange); box-shadow: 6px 6px 0 var(--secondary-blue); font: 2rem/.8 var(--font-heading); letter-spacing: 1px; text-align: center; transform: rotate(4deg); }
        /* Type roles for the editor (Bebas caps for labels and controls, Inter for help text). 14px floor except the PRO tag. */
        .profile-maker-section { --pp-type-label: .875rem; --pp-type-control: 1rem; --pp-type-help: .9375rem; --pp-type-tag: .75rem; }
        .profile-workbench { border: 3px solid var(--studio-text); background: var(--studio-surface); color: var(--studio-text); box-shadow: 12px 12px 0 var(--primary-orange); }
        .profile-workbench-bar, .profile-panel-heading, .profile-export-bar { display: flex; align-items: center; gap: .7rem; font: var(--pp-type-label)/1 var(--font-heading); letter-spacing: .06em; }
        .profile-workbench-bar > span:not(.profile-status-dot), .profile-notice, .profile-privacy-note { font: 500 var(--pp-type-help)/1.3 var(--font-body); letter-spacing: normal; }
        .profile-workbench-bar { min-height: 48px; padding: .8rem 1.1rem; border-bottom: 2px solid var(--studio-border); background: var(--studio-surface-raised); }
        .profile-status-dot { width: 9px; height: 9px; border-radius: 50%; background: var(--studio-accent-green); }
        .profile-workbench-meta { margin-left: auto; color: var(--studio-text-muted); }
        .profile-workbench-grid { display: grid; grid-template-columns: minmax(380px, .88fr) minmax(460px, 1.12fr); }
        .profile-control-panel, .profile-preview-panel { min-width: 0; padding: 1.25rem; }
        .profile-control-panel { border-right: 2px solid var(--studio-border); }
        .profile-panel-heading { justify-content: space-between; min-height: 28px; margin-bottom: .85rem; color: var(--studio-accent-orange); }
        .profile-heading-actions { display: flex; align-items: center; gap: .75rem; }
        .profile-reset-btn, .profile-center-btn { display: inline-flex; align-items: center; min-height: 28px; padding: 0 .15rem; border: 0; background: none; color: var(--studio-text-muted); font: var(--pp-type-control) var(--font-heading); letter-spacing: .04em; cursor: pointer; }
        .profile-reset-btn:hover, .profile-center-btn:hover { color: var(--studio-accent-orange); }

        /* Multi-Photo Slot Bar */
        .profile-slots-bar { display: grid; gap: .75rem; }
        .profile-slot-add-item { display: contents; }
        .profile-slots-list { display: flex; align-items: center; flex-wrap: wrap; gap: .65rem; }
        .profile-slot-item { position: relative; width: 58px; height: 58px; }
        .profile-slot-thumb-btn { position: relative; width: 100%; height: 100%; padding: 0; border-radius: 50%; border: 2px solid var(--studio-border); background: var(--studio-surface-soft); overflow: hidden; cursor: pointer; transition: transform .15s ease, border-color .15s ease; }
        .profile-slot-item.active .profile-slot-thumb-btn { border: 3px solid var(--primary-orange); box-shadow: 0 0 0 2px var(--secondary-blue); transform: scale(1.04); }
        .profile-slot-thumb-btn img { width: 100%; height: 100%; object-fit: cover; display: block; }
        .profile-slot-index { position: absolute; bottom: 1px; left: 2px; min-width: 18px; height: 18px; padding: 0 4px; border-radius: 999px; background: var(--black); color: var(--white); font: var(--pp-type-tag)/18px var(--font-heading); text-align: center; }
        .profile-slot-remove { position: absolute; top: -6px; right: -6px; width: 24px; height: 24px; border-radius: 50%; border: 1px solid var(--studio-text); background: var(--studio-surface); color: var(--studio-text); font: 700 var(--pp-type-tag)/1 var(--font-body); cursor: pointer; display: grid; place-items: center; }
        .profile-slot-remove:hover { background: var(--studio-accent-danger); color: #FFF; }
        .profile-slot-add { width: 56px; height: 56px; border-radius: 50%; border: 2px dashed var(--studio-border); background: var(--studio-surface-raised); color: var(--studio-text); font: 1.5rem/1 var(--font-heading); cursor: pointer; display: grid; place-items: center; transition: border-color .15s ease, color .15s ease; }
        .profile-slot-add:hover { border-color: var(--studio-accent-cyan); color: var(--studio-accent-cyan); }

        .profile-upload-zone { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: .8rem; min-height: 70px; padding: .65rem .9rem; border: 2px dashed var(--studio-border); background: var(--studio-surface-raised); cursor: pointer; transition: border-color .2s ease; }
        .profile-upload-zone:hover, .profile-upload-zone:focus-visible { border-color: var(--studio-accent-cyan); outline: none; }
        .profile-upload-icon { display: grid; place-items: center; width: 38px; height: 38px; border: 2px solid var(--studio-text); color: var(--studio-accent-orange); font: 1.45rem/1 var(--font-heading); box-shadow: 3px 3px 0 var(--studio-accent-orange); }
        .profile-upload-zone strong, .profile-upload-zone small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .profile-upload-zone strong { font: var(--pp-type-control) var(--font-heading); letter-spacing: .04em; }
        .profile-upload-zone small { margin-top: .14rem; color: var(--studio-text-muted); font: var(--pp-type-help) var(--font-body); }
        .profile-upload-action { padding: .45rem .65rem; border: 2px solid var(--studio-text); font: var(--pp-type-control) var(--font-heading); letter-spacing: .04em; }

        /* Interactive Canvas Stage inside Left Panel */
        .profile-editor-stage-wrap { margin-top: 1rem; padding: 1rem; border: 1px solid var(--studio-border); background-image: linear-gradient(45deg, var(--studio-surface-soft) 25%, transparent 25%), linear-gradient(-45deg, var(--studio-surface-soft) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, var(--studio-surface-soft) 75%), linear-gradient(-45deg, transparent 75%, var(--studio-surface-soft) 75%); background-size: 20px 20px; background-position: 0 0, 0 10px, 10px -10px, -10px 0; display: grid; place-items: center; }
        .profile-canvas-wrap { width: min(100%, 300px); aspect-ratio: 1; border: 3px solid var(--studio-text); border-radius: 50%; overflow: hidden; box-shadow: 7px 7px 0 var(--studio-accent-orange); cursor: grab; touch-action: none; user-select: none; transition: border-radius .2s ease; }
        .profile-canvas-wrap.rounded-square { border-radius: 22%; }
        .profile-canvas-wrap.dragging { cursor: grabbing; }
        .profile-canvas-wrap.on-badge { cursor: move; }
        .profile-canvas-wrap canvas { display: block; width: 100%; height: 100%; }
        .profile-drag-hint { width: 100%; display: flex; justify-content: space-between; align-items: center; gap: .6rem; margin-top: .8rem; color: var(--studio-text-muted); font: var(--pp-type-label) var(--font-heading); letter-spacing: .06em; }

        .profile-control-block { margin-top: 1.05rem; }
        .profile-section-divider { padding-top: 1rem; border-top: 1px solid var(--studio-border); }
        .profile-control-label, .profile-range-control > span { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin-bottom: .45rem; color: var(--studio-text-muted); font: var(--pp-type-label) var(--font-heading); letter-spacing: .06em; }

        /* 5 Frame Selector Tabs */
        .profile-frame-tabs { display: grid; grid-template-columns: repeat(5, 1fr); gap: .35rem; padding: .3rem; background: var(--studio-surface-raised); border: 1px solid var(--studio-border); }
        .profile-frame-tab { display: flex; align-items: center; justify-content: center; gap: .3rem; min-height: 36px; border: 1px solid transparent; background: transparent; color: var(--studio-text-muted); font: var(--pp-type-control) var(--font-heading); letter-spacing: .04em; cursor: pointer; transition: all .15s ease; }
        .profile-frame-tab:hover { color: var(--studio-text); }
        .profile-frame-tab.active { background: var(--studio-surface); color: var(--studio-text); border-color: var(--primary-orange); box-shadow: 2px 2px 0 var(--primary-orange); }
        .profile-frame-tab-icon { font-size: .88rem; }

        .profile-text-input { width: 100%; height: 46px; border: 2px solid var(--studio-border); border-radius: 0; background: var(--studio-field); color: var(--studio-text); padding: 0 .85rem; outline: none; font: 1.08rem var(--font-heading); letter-spacing: 1.2px; text-transform: uppercase; }
        .profile-text-input:focus { border-color: var(--studio-accent-cyan); box-shadow: 4px 4px 0 var(--studio-accent-cyan); }
        .profile-preset-row { display: flex; flex-wrap: wrap; gap: .4rem; margin-top: .6rem; }
        .profile-preset-chip { display: flex; align-items: center; gap: .32rem; padding: .34rem .5rem; border: 1px solid var(--studio-border); background: var(--studio-surface-soft); color: var(--studio-text); font: var(--pp-type-control) var(--font-heading); letter-spacing: .04em; cursor: pointer; }
        .profile-preset-chip:hover, .profile-preset-chip.active { border-color: var(--primary-orange); background: var(--studio-surface-active); }
        .profile-chip-dot { width: 8px; height: 8px; border-radius: 50%; border: 1px solid var(--studio-text); }

        .profile-color-grid { display: grid; grid-template-columns: 1fr 1fr; gap: .6rem; margin-top: .95rem; }
        .profile-color-grid.three-cols { grid-template-columns: repeat(3, 1fr); }
        .profile-color-control { padding: .6rem; border: 1px solid var(--studio-border); color: var(--studio-text-muted); font: var(--pp-type-label) var(--font-heading); letter-spacing: .06em; }
        .profile-color-value { display: flex; align-items: center; gap: .45rem; margin-top: .35rem; color: var(--studio-text); }
        .profile-color-value input { width: 30px; height: 26px; padding: 0; border: 2px solid var(--studio-text); border-radius: 0; background: none; cursor: pointer; }
        .profile-color-value strong { font-size: var(--pp-type-control); }

        .profile-range-grid { display: grid; grid-template-columns: 1fr 1fr; gap: .75rem; margin-top: .9rem; }
        .profile-range-control > span { margin-bottom: .2rem; }
        .profile-range-control b, .profile-range-control em { font-weight: 400; font-style: normal; }
        .profile-range-control em { color: var(--studio-accent-cyan); }
        .profile-range-control input { width: 100%; accent-color: var(--studio-accent-orange); cursor: ew-resize; }

        /* Transform Action Buttons (Rotate & Mirror) */
        .profile-transform-actions { display: grid; grid-template-columns: repeat(4, 1fr); gap: .4rem; margin-top: .65rem; }
        .profile-action-chip { min-height: 34px; padding: .35rem .4rem; border: 1px solid var(--studio-border); background: var(--studio-surface-soft); color: var(--studio-text); font: var(--pp-type-control) var(--font-heading); letter-spacing: .04em; cursor: pointer; transition: all .15s ease; }
        .profile-action-chip:hover { border-color: var(--studio-accent-cyan); }
        .profile-action-chip.active { border-color: var(--primary-orange); background: var(--primary-orange); color: var(--black); box-shadow: 2px 2px 0 var(--secondary-blue); }

        /* Background Removal & Swatches */
        .profile-bg-top-row { display: flex; gap: .5rem; }
        .profile-remove-bg-btn { width: 100%; display: flex; align-items: center; justify-content: center; gap: .5rem; min-height: 40px; padding: .5rem .8rem; border: 2px solid var(--studio-border); background: var(--studio-surface-raised); color: var(--studio-text); font: var(--pp-type-control) var(--font-heading); letter-spacing: .04em; cursor: pointer; transition: all .18s ease; }
        .profile-remove-bg-btn:hover:not(:disabled) { border-color: var(--studio-accent-cyan); box-shadow: 3px 3px 0 var(--studio-accent-cyan); }
        .profile-remove-bg-btn.active { border-color: var(--studio-accent-green); background: color-mix(in srgb, var(--studio-accent-green) 14%, var(--studio-surface)); }
        .profile-remove-bg-btn:disabled { opacity: .65; cursor: wait; }

        .profile-bg-swatches { display: flex; flex-wrap: wrap; align-items: center; gap: .42rem; margin-top: .75rem; }
        .profile-bg-swatch { width: 28px; height: 28px; border-radius: 50%; border: 2px solid var(--studio-border); cursor: pointer; transition: transform .15s ease, border-color .15s ease; }
        .profile-bg-swatch.checker { background-image: linear-gradient(45deg, #777 25%, transparent 25%), linear-gradient(-45deg, #777 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #777 75%), linear-gradient(-45deg, transparent 75%, #777 75%); background-size: 8px 8px; background-position: 0 0, 0 4px, 4px -4px, -4px 0; background-color: #333; }
        .profile-bg-swatch.active { transform: scale(1.16); border-color: var(--primary-orange); box-shadow: 0 0 0 2px var(--studio-text); }
        .profile-bg-custom-picker { position: relative; width: 28px; height: 28px; border-radius: 50%; border: 2px dashed var(--studio-text); display: grid; place-items: center; cursor: pointer; font-size: .72rem; overflow: hidden; }
        .profile-bg-custom-picker input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
        .profile-bg-info-btn { flex: 0 0 auto; width: 44px; min-height: 40px; display: grid; place-items: center; border: 2px solid var(--studio-border); background: var(--studio-surface-raised); color: var(--studio-text); font-size: 1.3rem; cursor: pointer; transition: border-color .15s ease, color .15s ease, box-shadow .15s ease; }
        .profile-bg-info-btn:hover, .profile-bg-info-btn:focus-visible, .profile-bg-info-btn.active { border-color: var(--primary-orange); color: var(--primary-orange); box-shadow: 3px 3px 0 var(--primary-orange); }
        .profile-bg-info-panel { margin: .7rem 0 1.1rem; padding: 1rem 1.1rem; border: 2px solid var(--primary-orange); background: var(--studio-surface-raised); box-shadow: 5px 5px 0 var(--secondary-blue); color: var(--studio-text); }
        .profile-bg-info-title { margin: 0 0 .75rem; font: 400 1.35rem/1 var(--font-heading); letter-spacing: 1.5px; transform: skewX(-8deg); transform-origin: left; color: var(--primary-orange); }
        .profile-bg-info-panel ul { list-style: none; margin: 0; padding: 0; display: grid; gap: .7rem; }
        .profile-bg-info-panel li { display: grid; grid-template-columns: 1.4rem 1fr; gap: .55rem; align-items: start; margin: 0; font: var(--pp-type-help)/1.45 var(--font-body); color: var(--studio-text-muted); }
        .profile-bg-info-panel li i { font-size: 1.2rem; color: var(--primary-orange); line-height: 1.2; }
        .profile-bg-info-panel li b { color: var(--studio-text); font-weight: 600; }

        .profile-border-row { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: .65rem; }
        .profile-border-row input[type="range"] { width: 100%; accent-color: var(--studio-accent-orange); }
        .profile-border-row input[type="color"] { width: 34px; height: 28px; border: 2px solid var(--studio-text); background: none; padding: 0; cursor: pointer; }

        .profile-check-label { display: flex; align-items: center; gap: .4rem; color: var(--studio-text-muted); font: var(--pp-type-label) var(--font-heading); letter-spacing: .06em; cursor: pointer; }
        .profile-check-label input { width: 14px; height: 14px; accent-color: var(--studio-accent-orange); }

        /* Quality Checklist Card */
        .profile-quality-card { margin-top: 1.1rem; padding: .85rem 1rem; border: 1px solid var(--studio-border); background: var(--studio-surface-raised); }
        .profile-quality-title { color: var(--studio-accent-green); font: var(--pp-type-control) var(--font-heading); letter-spacing: .04em; margin-bottom: .45rem; }
        .profile-quality-card ul { list-style: none; display: grid; gap: .3rem; font: var(--pp-type-help)/1.35 var(--font-body); color: var(--studio-text-muted); }
        .profile-quality-card li { display: flex; align-items: baseline; gap: .45rem; }
        .profile-quality-card li { font: inherit; }
        .profile-quality-dot { color: var(--studio-accent-green); font-size: .6rem; }

        /* RIGHT PANEL: PREVIEW TABS, SOCIAL TARGET BAR & MOCKUPS */
        .profile-preview-panel { background: var(--studio-surface-raised); display: flex; flex-direction: column; gap: 1rem; }
        .profile-preview-toolbar { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: .7rem; }
        .profile-view-tabs, .profile-theme-pills { display: flex; gap: .3rem; padding: .28rem; background: var(--studio-surface); border: 1px solid var(--studio-border); }
        .profile-view-tab, .profile-theme-pills button { padding: .42rem .75rem; border: 1px solid transparent; background: transparent; color: var(--studio-text-muted); font: var(--pp-type-control) var(--font-heading); letter-spacing: .04em; cursor: pointer; }
        .profile-view-tab.active, .profile-theme-pills button.active { background: var(--primary-orange); color: var(--black); border-color: var(--black); box-shadow: 2px 2px 0 var(--secondary-blue); }

        .profile-preview-right-actions { display: flex; align-items: center; gap: .65rem; }
        .profile-phone-tab-group { display: flex; gap: .25rem; padding: .25rem; background: var(--studio-surface); border: 1px solid var(--studio-border); }
        .profile-phone-tab-btn { width: 34px; height: 32px; border: 1px solid transparent; background: transparent; color: var(--studio-text-muted); cursor: pointer; display: grid; place-items: center; transition: all .15s ease; }
        .profile-phone-tab-btn:hover { color: var(--studio-text); background: var(--studio-surface-soft); }
        .profile-phone-tab-btn.active { background: var(--primary-orange); color: #000; border-color: #000; box-shadow: 2px 2px 0 var(--secondary-blue); }
        .profile-phone-tab-btn i.ph { font-size: 18px; line-height: 1; }
        .profile-theme-pills button i.ph { font-size: 15px; line-height: 1; display: block; }
        .profile-view-tab i.ph { font-size: 15px; margin-right: .35rem; vertical-align: middle; }
        .profile-frame-tab-icon i.ph { font-size: 15px; line-height: 1; display: block; }

        .profile-app-brand-icon { display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; flex-shrink: 0; font-size: 20px; }
        .profile-app-brand-icon i.ph { font-size: 20px; line-height: 1; }

        /* White on black version for Slack & Threads in dark mode */
        .profile-app-brand-icon.slack,
        .profile-app-brand-icon.threads {
          background: #000000 !important;
          color: #FFFFFF !important;
          border: 1px solid rgba(255, 255, 255, 0.35);
          border-radius: 6px;
          box-shadow: 0 1px 4px rgba(0, 0, 0, 0.6);
          padding: 2px;
        }
        .profile-app-brand-icon.slack i.ph,
        .profile-app-brand-icon.threads i.ph {
          font-size: 16px;
          line-height: 1;
          color: #FFFFFF !important;
        }

        .profile-social-target-bar { padding: .8rem .95rem; border: 1px solid var(--studio-border); background: var(--studio-surface); }
        .profile-social-target-header { display: flex; justify-content: space-between; align-items: center; gap: .6rem; margin-bottom: .6rem; font: var(--pp-type-label) var(--font-heading); letter-spacing: .06em; color: var(--studio-text-muted); }
        .profile-export-all-inline { padding: .32rem .65rem; border: 1px solid var(--studio-accent-cyan); background: transparent; color: var(--studio-accent-cyan); font: var(--pp-type-control) var(--font-heading); letter-spacing: .04em; cursor: pointer; }
        .profile-export-all-inline:hover:not(:disabled) { background: var(--studio-accent-cyan); color: #000; }
        .profile-social-pills { display: flex; flex-wrap: wrap; gap: .4rem; }
        .profile-social-pill { display: inline-flex; align-items: center; gap: .38rem; padding: .34rem .55rem; border: 1px solid var(--studio-border); background: var(--studio-surface-soft); color: var(--studio-text); font: var(--pp-type-control) var(--font-heading); letter-spacing: .04em; cursor: pointer; transition: all .15s ease; }
        .profile-social-pill:hover { border-color: var(--studio-text); }
        .profile-social-pill.active { border-color: var(--primary-orange); background: var(--studio-surface-active); box-shadow: 2px 2px 0 var(--primary-orange); }
        .profile-social-badge { display: inline-grid; place-items: center; width: 18px; height: 18px; border-radius: 4px; color: #FFF; font-size: 13px; line-height: 1; }
        .profile-social-badge i.ph { font-size: 13px; line-height: 1; }

        .profile-social-badge.slack,
        .profile-social-badge.threads {
          background: #000000 !important;
          color: #FFFFFF !important;
          border: 1px solid rgba(255, 255, 255, 0.35);
          border-radius: 4px;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.6);
        }
        .profile-social-badge.slack i.ph,
        .profile-social-badge.threads i.ph {
          color: #FFFFFF !important;
          font-size: 12px;
          line-height: 1;
        }

        body.light-theme .profile-app-brand-icon.slack,
        body.light-theme .profile-app-brand-icon.threads,
        body.light-theme .profile-social-badge.slack,
        body.light-theme .profile-social-badge.threads {
          background: #000000 !important;
          color: #FFFFFF !important;
          border-color: #000000;
        }
        .profile-social-pill small { color: var(--studio-text-muted); font-size: var(--pp-type-tag); }

        /* All Apps Grid */
        .profile-apps-scroll { display: flex; flex-direction: column; gap: 1.5rem; max-height: 860px; overflow-y: auto; overflow-x: hidden; padding-right: .5rem; min-height: 0; }
        /* Side by side, the app list fills the preview column down to the bottom of the editor
           instead of stopping at 860px. contain: size keeps the list's own length out of the row
           height, so the left panel sets how tall the tool is and the list scrolls inside it. */
        @media (min-width: 1081px) {
          .profile-apps-scroll { flex: 1 1 0; max-height: none; min-height: 560px; contain: size; }
        }
        .profile-social-card { flex-shrink: 0; border: 1px solid var(--studio-border); border-radius: 16px; background: var(--studio-surface); overflow: hidden; box-shadow: 0 4px 18px rgba(0, 0, 0, 0.14); }
        .profile-social-card-head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: .6rem; padding: .8rem 1.25rem; border-bottom: 1px solid var(--studio-border); background: var(--studio-surface-soft); }
        .profile-social-card-title { display: flex; align-items: center; gap: .65rem; font: var(--pp-type-control) var(--font-heading); letter-spacing: .04em; }
        .profile-social-spec { color: var(--studio-text-muted); font-size: var(--pp-type-label); }
        .profile-social-export-btn { padding: .35rem .75rem; border: 1px solid var(--primary-orange); background: var(--primary-orange); color: var(--black); font: var(--pp-type-control) var(--font-heading); letter-spacing: .04em; border-radius: 4px; cursor: pointer; }
        .profile-social-export-btn:hover { box-shadow: 2px 2px 0 var(--secondary-blue); }

        .profile-social-modes { display: grid; grid-template-columns: 1fr 1fr; }
        .profile-social-modes.single-mode { grid-template-columns: 1fr; }
        .profile-social-pane { padding: 1.5rem 1.7rem; display: flex; flex-direction: column; gap: 1.25rem; min-height: 440px; }
        .profile-social-pane.light { background: #FFFFFF; color: #111318; }
        .profile-social-pane.dark { background: #111318; color: #F3F5F8; border-left: 1px solid #232733; }
        .profile-mock-hero { display: flex; align-items: center; gap: .95rem; }
        .profile-mock-user strong { display: block; font: 700 1rem/1.2 var(--font-body); }
        .profile-mock-user span { font: .76rem var(--font-body); opacity: .65; }

        .profile-avatar-shell { position: relative; border-radius: 50%; overflow: hidden; flex-shrink: 0; }
        .profile-avatar-shell.rounded-square { border-radius: 22%; }
        .profile-avatar-shell.story-ring { padding: 3px; background: linear-gradient(45deg, #f09433, #e6683c, #dc2743, #cc2366, #bc1888); }
        .profile-avatar-shell.story-ring img { border-radius: inherit; border: 2px solid #FFF; }
        .profile-avatar-shell img { width: 100%; height: 100%; object-fit: cover; display: block; }
        .profile-avatar-shell.lg { width: 96px; height: 96px; }
        .profile-avatar-shell.md { width: 54px; height: 54px; }
        .profile-avatar-shell.sm { width: 40px; height: 40px; }
        .profile-avatar-shell.xs { width: 30px; height: 30px; }
        .profile-status-indicator { position: absolute; right: 2px; bottom: 2px; width: 14px; height: 14px; border-radius: 50%; border: 2px solid #12151C; }

        .profile-mock-row { display: flex; align-items: center; gap: 1.2rem; flex-wrap: wrap; }
        .profile-mock-story { display: grid; justify-items: center; gap: .25rem; }
        .profile-mock-story small, .profile-mock-item small { display: block; margin-top: .28rem; font: 600 var(--pp-type-label) var(--font-heading); letter-spacing: .06em; opacity: .55; }
        .profile-mock-inline { display: flex; align-items: center; gap: .65rem; }
        .profile-mock-inline strong { display: block; font: 600 .8rem/1.15 var(--font-body); }
        .profile-mock-inline span { display: block; font: .7rem var(--font-body); opacity: .68; }
        .profile-mock-bubble { padding: .42rem .85rem; border-radius: 14px; background: rgba(128, 128, 128, 0.14); font: .74rem var(--font-body); }

        /* Compare Matrix */
        .profile-compare-wrap { display: grid; gap: 1rem; }
        .profile-compare-card { padding: 1rem; border: 2px solid var(--studio-border); overflow-x: auto; }
        .profile-compare-card.light { background: #FFFFFF; color: #111318; }
        .profile-compare-card.dark { background: #0B0D13; color: #F3F5F8; }
        .profile-compare-header, .profile-compare-row { display: grid; align-items: center; gap: .75rem; padding: .6rem 0; border-bottom: 1px solid rgba(128, 128, 128, 0.2); }
        .profile-compare-row:last-child { border-bottom: 0; }
        .profile-compare-mode-tag { font: var(--pp-type-label) var(--font-heading); letter-spacing: .06em; opacity: .7; }
        .profile-compare-col-head { display: flex; justify-content: center; }
        .profile-compare-choose-btn { padding: .35rem .75rem; border-radius: 999px; border: 1px solid rgba(128, 128, 128, 0.4); background: transparent; color: inherit; font: 600 var(--pp-type-control) var(--font-body); cursor: pointer; }
        .profile-compare-choose-btn.chosen { background: var(--primary-orange); color: #000; border-color: #000; font-weight: 700; }
        .profile-compare-px { font: var(--pp-type-label) var(--font-body); opacity: .65; }
        .profile-compare-cell { display: flex; justify-content: center; align-items: center; }
        .profile-compare-cell img { display: block; object-fit: cover; }

        /* On a Profile Mobile Phone Mockup */
        .profile-phone-stage { display: grid; place-items: center; padding: 1.2rem; border: 1px solid var(--studio-border); background: var(--studio-surface); }
        .profile-phone-mockup { width: min(100%, 375px); border-radius: 42px; border: 8px solid #1C1F26; overflow: hidden; box-shadow: 0 20px 48px rgba(0, 0, 0, 0.48); display: flex; flex-direction: column; }
        .profile-phone-mockup.light { background: #FFFFFF; color: #111318; }
        .profile-phone-mockup.dark { background: #10131A; color: #F3F5F8; }
        .profile-phone-statusbar { display: flex; justify-content: space-between; align-items: center; padding: .6rem 1.3rem .4rem; font: 700 .74rem var(--font-body); }
        .profile-phone-island { width: 92px; height: 22px; border-radius: 999px; background: #000; }
        .profile-phone-status-icons { font: 600 .7rem var(--font-body); }

        /* LinkedIn Specific Phone Elements */
        .profile-li-searchbar { display: grid; grid-template-columns: 32px 1fr auto; align-items: center; gap: .65rem; padding: .4rem 1.1rem .65rem; }
        .profile-li-search-avatar { width: 32px; height: 32px; border-radius: 50%; overflow: hidden; flex-shrink: 0; }
        .profile-li-search-avatar img { width: 100%; height: 100%; object-fit: cover; }
        .profile-li-search-box { display: flex; align-items: center; gap: .45rem; padding: .4rem .8rem; border-radius: 4px; background: rgba(128, 128, 128, 0.14); font: .74rem var(--font-body); opacity: .8; }
        .profile-li-chat-icon { font-size: 1.1rem; opacity: .8; }
        .profile-li-banner { height: 86px; background: #8E9CA8; }
        .profile-li-body { padding: 0 1.2rem 1.2rem; }
        .profile-li-avatar-wrapper { margin-top: -50px; margin-bottom: .6rem; }
        .profile-li-meta h3 { font: 700 1.25rem var(--font-body); }
        .profile-li-meta p { margin-top: .25rem; font: .76rem/1.38 var(--font-body); opacity: .88; }
        .profile-li-location { margin-top: .3rem; font: .7rem var(--font-body); opacity: .68; }
        .profile-li-location a { color: #0A66C2; font-weight: 600; }
        .profile-li-connections { margin-top: .25rem; color: #0A66C2; font: 600 .72rem var(--font-body); }
        .profile-li-actions { display: flex; align-items: center; gap: .5rem; margin-top: .85rem; }
        .profile-li-btn-open { padding: .42rem 1.1rem; border-radius: 999px; border: 0; background: #0A66C2; color: #FFF; font: 600 .76rem var(--font-body); cursor: pointer; }
        .profile-li-btn-outline { padding: .42rem 1.1rem; border-radius: 999px; border: 1.5px solid #0A66C2; background: transparent; color: #0A66C2; font: 600 .76rem var(--font-body); cursor: pointer; }
        .profile-li-btn-circle { width: 34px; height: 34px; border-radius: 50%; border: 1.5px solid rgba(128, 128, 128, 0.5); background: transparent; color: inherit; font: 700 .9rem var(--font-body); cursor: pointer; display: grid; place-items: center; }
        .profile-li-feed-section { margin-top: 1.2rem; padding-top: .9rem; border-top: 1px solid rgba(128, 128, 128, 0.2); display: grid; gap: .75rem; }
        .profile-li-post-card, .profile-li-comment-card { display: flex; align-items: flex-start; gap: .65rem; }
        .profile-li-post-details strong { display: block; font: 600 .78rem var(--font-body); }
        .profile-li-post-desc { display: block; font: .7rem var(--font-body); opacity: .8; }
        .profile-li-post-time { display: block; font: .64rem var(--font-body); opacity: .55; margin-top: .15rem; }
        .profile-li-comment-bubble { padding: .5rem .8rem; border-radius: 12px; background: rgba(128, 128, 128, 0.12); flex: 1; font: .72rem var(--font-body); }
        .profile-li-comment-bubble strong { display: block; font-size: .76rem; margin-bottom: .15rem; }
        .profile-li-bottom-nav { display: flex; justify-content: space-around; align-items: center; padding: .65rem .4rem; border-top: 1px solid rgba(128, 128, 128, 0.2); }
        .profile-li-nav-item { display: flex; flex-direction: column; align-items: center; gap: .15rem; opacity: .65; font: .58rem var(--font-body); }
        .profile-li-nav-item.active { opacity: 1; color: #0A66C2; font-weight: 600; }
        .profile-li-nav-item span { font-size: 1.15rem; }

        /* Instagram Specific Phone Elements */
        .profile-ig-header-bar { display: flex; justify-content: space-between; align-items: center; padding: .5rem 1.2rem; }
        .profile-ig-handle-dropdown { display: flex; align-items: center; gap: .35rem; font: 700 1.1rem var(--font-body); }
        .profile-ig-header-actions { display: flex; align-items: center; gap: .85rem; font-size: 1.25rem; }
        .profile-ig-header-actions button { border: 0; background: none; color: inherit; font-size: 1.3rem; cursor: pointer; }
        .profile-ig-main-row { display: flex; align-items: center; gap: 1.4rem; padding: .6rem 1.2rem; }
        .profile-ig-stats-row { display: flex; justify-content: space-around; flex: 1; text-align: center; }
        .profile-ig-stat strong { display: block; font: 700 1.05rem var(--font-body); }
        .profile-ig-stat span { display: block; font: .72rem var(--font-body); opacity: .7; }
        .profile-ig-bio { padding: 0 1.2rem; }
        .profile-ig-bio h4 { font: 700 .86rem var(--font-body); margin-bottom: .2rem; }
        .profile-ig-bio p { font: .74rem/1.35 var(--font-body); opacity: .88; margin: 0; }
        .profile-ig-actions { display: flex; gap: .5rem; padding: .75rem 1.2rem; }
        .profile-ig-actions button { flex: 1; padding: .45rem 0; border-radius: 8px; border: 0; background: rgba(128, 128, 128, 0.16); color: inherit; font: 600 .74rem var(--font-body); cursor: pointer; }
        .profile-ig-highlights { display: flex; gap: .9rem; padding: 0 1.2rem .75rem; overflow-x: auto; }
        .profile-ig-highlight-item { display: flex; flex-direction: column; align-items: center; gap: .3rem; font: .66rem var(--font-body); opacity: .85; }
        .profile-ig-highlight-circle { width: 54px; height: 54px; border-radius: 50%; border: 1px solid rgba(128, 128, 128, 0.35); background: rgba(128, 128, 128, 0.1); }
        .profile-ig-highlight-circle.plus { display: grid; place-items: center; font-size: 1.3rem; opacity: .7; }
        .profile-ig-tabs { display: flex; justify-content: space-around; border-top: 1px solid rgba(128, 128, 128, 0.2); }
        .profile-ig-tabs button { flex: 1; padding: .65rem 0; border: 0; background: none; color: inherit; opacity: .5; cursor: pointer; display: grid; place-items: center; }
        .profile-ig-tabs button.active { opacity: 1; border-bottom: 2px solid currentColor; }
        .profile-ig-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 2px; background: rgba(128, 128, 128, 0.1); }
        .profile-ig-grid-cell { aspect-ratio: 1; background: rgba(128, 128, 128, 0.18); }
        .profile-ig-bottom-nav { display: flex; justify-content: space-around; align-items: center; padding: .65rem 1rem; border-top: 1px solid rgba(128, 128, 128, 0.2); font-size: 1.15rem; }
        .profile-ig-nav-avatar { width: 26px; height: 26px; border-radius: 50%; overflow: hidden; border: 1px solid currentColor; }
        .profile-ig-nav-avatar img { width: 100%; height: 100%; object-fit: cover; }

        /* TikTok Specific Phone Elements */
        .profile-tt-header-bar { display: flex; justify-content: space-between; align-items: center; padding: .5rem 1.2rem; }
        .profile-tt-handle-dropdown { display: flex; align-items: center; gap: .35rem; font: 700 1.05rem var(--font-body); }
        .profile-tt-header-actions { display: flex; align-items: center; gap: .8rem; font-size: 1.2rem; }
        .profile-tt-header-actions button { border: 0; background: none; color: inherit; font-size: 1.15rem; cursor: pointer; }
        .profile-tt-center-head { display: flex; flex-direction: column; align-items: center; gap: .45rem; margin-top: .4rem; }
        .profile-tt-center-head strong { font: 600 .86rem var(--font-body); opacity: .85; }
        .profile-tt-stats { display: flex; justify-content: center; gap: 1.8rem; text-align: center; margin-top: .75rem; }
        .profile-tt-stats div strong { display: block; font: 700 .98rem var(--font-body); }
        .profile-tt-stats div span { display: block; font: .68rem var(--font-body); opacity: .65; }
        .profile-tt-actions { display: flex; justify-content: center; gap: .55rem; margin-top: .8rem; padding: 0 1.2rem; }
        .profile-tt-actions button { flex: 1; max-width: 140px; padding: .45rem 0; border-radius: 6px; border: 0; background: rgba(128, 128, 128, 0.16); color: inherit; font: 600 .74rem var(--font-body); cursor: pointer; }
        .profile-tt-bio { text-align: center; margin-top: .75rem; padding: 0 1.2rem; }
        .profile-tt-bio p { font: .74rem var(--font-body); opacity: .88; margin: 0; }
        .profile-tt-bio small { color: #00F2FE; font: 600 .68rem var(--font-body); }
        .profile-tt-tabs { display: flex; justify-content: space-around; margin-top: .9rem; border-top: 1px solid rgba(128, 128, 128, 0.2); }
        .profile-tt-tabs button { flex: 1; padding: .6rem 0; border: 0; background: none; color: inherit; opacity: .5; cursor: pointer; font-size: 1.1rem; }
        .profile-tt-tabs button.active { opacity: 1; border-bottom: 2px solid currentColor; }
        .profile-tt-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 2px; min-height: 140px; background: rgba(128, 128, 128, 0.1); }
        .profile-tt-video-card { aspect-ratio: 9/14; background: rgba(128, 128, 128, 0.18); display: flex; align-items: flex-end; padding: .4rem; }
        .profile-tt-video-card span { font: 600 .62rem var(--font-body); color: #FFF; text-shadow: 0 1px 3px rgba(0,0,0,0.8); }
        .profile-tt-bottom-nav { display: flex; justify-content: space-around; align-items: center; padding: .65rem .6rem; border-top: 1px solid rgba(128, 128, 128, 0.2); font: 600 .68rem var(--font-body); }
        .profile-tt-bottom-nav span { opacity: .65; cursor: pointer; }
        .profile-tt-bottom-nav span.active { opacity: 1; }
        .profile-tt-create-btn { width: 34px; height: 26px; border-radius: 7px; background: #FFF; color: #000; display: grid; place-items: center; font-size: 1.1rem; box-shadow: -2px 0 0 #00F2FE, 2px 0 0 #FE2C55; }

        .profile-preview-note { display: flex; align-items: center; gap: .5rem; max-width: 540px; margin-top: 1rem; color: var(--studio-text-muted); font: var(--pp-type-help)/1.4 var(--font-body); letter-spacing: .2px; text-align: center; }
        .profile-preview-note span { color: var(--studio-accent-cyan); font-size: 1rem; }

        /* Bottom Export Bar */
        .profile-export-bar { min-height: 76px; padding: 1rem 1.3rem; border-top: 2px solid var(--studio-border); flex-wrap: wrap; }
        .profile-notice { color: var(--studio-accent-cyan); }
        .profile-privacy-note { display: flex; gap: .4rem; margin-left: auto; color: var(--studio-text-muted); font-size: var(--pp-type-help); }
        .profile-privacy-note span { color: var(--studio-accent-green); }
        .profile-export-buttons { display: flex; align-items: center; gap: .65rem; flex-wrap: wrap; }
        .profile-download-pack-btn { min-height: 46px; padding: .65rem .95rem; border: 2px solid var(--studio-accent-cyan); background: transparent; color: var(--studio-accent-cyan); font: var(--pp-type-control) var(--font-heading); letter-spacing: .04em; cursor: pointer; transition: all .18s ease; }
        .profile-download-pack-btn:hover:not(:disabled) { background: var(--studio-accent-cyan); color: #000; }
        .profile-download-btn { display: flex; align-items: center; gap: .8rem; min-height: 46px; padding: .65rem 1rem; border: 2px solid var(--black); background: var(--primary-orange); color: var(--black); box-shadow: 4px 4px 0 var(--secondary-blue); font: var(--pp-type-control) var(--font-heading); letter-spacing: .04em; cursor: pointer; transition: transform .18s ease, box-shadow .18s ease; }
        .profile-download-btn:hover { transform: translate(-2px, -2px); box-shadow: 6px 6px 0 var(--secondary-blue); }
        .profile-download-btn span { font-size: 1.2rem; }

        .profile-frame-tab .pro-badge, .profile-preset-chip .pro-badge, .profile-control-label .pro-badge, .profile-pro-exports-label .pro-badge { margin-left: .25rem; }
        .pro-badge.tiny { padding: 0 .25rem; border-width: 1px; font-size: var(--pp-type-tag); letter-spacing: .06em; box-shadow: 1px 1px 0 var(--secondary-blue); }
        .profile-frame-tab.is-pro:not(.active) .profile-frame-tab-icon { color: var(--primary-orange); }
        .profile-saved-preset-form { display: grid; grid-template-columns: 1fr auto; gap: .5rem; }
        .profile-saved-preset-form .profile-text-input { text-transform: none; }
        .profile-saved-preset { display: inline-flex; }
        .profile-saved-preset-delete { width: 26px; border: 1px solid var(--studio-border); border-left: 0; background: var(--studio-surface-soft); color: var(--studio-text-muted); cursor: pointer; font-size: .95rem; }
        .profile-saved-preset-delete:hover { color: var(--studio-text); }
        .profile-pro-teaser { width: 100%; padding: .65rem .8rem; border: 1px dashed var(--studio-border); background: transparent; color: var(--studio-text-muted); font: 500 var(--pp-type-help)/1.4 var(--font-body); text-align: left; cursor: pointer; }
        .profile-pro-teaser:hover { color: var(--studio-text); border-color: var(--primary-orange); }
        .profile-credit-toggle { display: flex; align-items: center; gap: .45rem; flex-basis: 100%; color: var(--studio-text-muted); font: 500 var(--pp-type-help)/1.3 var(--font-body); letter-spacing: normal; cursor: pointer; }
        .profile-pro-exports { display: flex; align-items: center; gap: .55rem; flex-wrap: wrap; flex-basis: 100%; padding-top: .75rem; border-top: 1px dashed var(--studio-border); }
        .profile-pro-exports-label { color: var(--studio-text-muted); font: var(--pp-type-label) var(--font-heading); letter-spacing: .06em; }
        .profile-pro-exports .profile-download-pack-btn { min-height: 40px; font-size: var(--pp-type-control); }
        .profile-pro-exports .profile-download-pack-btn:disabled { opacity: .5; cursor: not-allowed; }
        .profile-motion-select { display: flex; align-items: center; gap: .35rem; color: var(--studio-text-muted); font: var(--pp-type-control) var(--font-heading); letter-spacing: .04em; }
        .profile-motion-select select { height: 40px; border: 2px solid var(--studio-border); border-radius: 0; background: var(--studio-field); color: var(--studio-text); padding: 0 .5rem; font: 500 var(--pp-type-control) var(--font-body); }

        .profile-steps { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1rem; margin-top: 2.8rem; }
        .profile-steps span { display: flex; align-items: center; gap: .8rem; padding: .8rem 1rem; border-top: 2px solid var(--border-color); color: var(--text-secondary); font: var(--pp-type-label) var(--font-heading); letter-spacing: .06em; }
        .profile-steps b { color: var(--primary-orange); font-size: 1.25rem; }
        .profile-disclaimer { margin-top: 1.2rem; color: var(--text-secondary); font-size: var(--pp-type-help); opacity: .7; }

        @media (max-width: 1080px) {
          .profile-workbench-grid { grid-template-columns: 1fr; }
          .profile-control-panel { border-right: 0; border-bottom: 2px solid var(--studio-border); }
          .profile-export-bar { align-items: flex-start; }
          .profile-privacy-note { margin-left: 0; }
        }
        @media (max-width: 680px) {
          .profile-maker-section { padding-top: 6.5rem; }
          .profile-maker-header { grid-template-columns: 1fr; align-items: start; }
          .profile-local-stamp { display: none; }
          .profile-maker-title { font-size: clamp(3.2rem, 15vw, 5rem); }
          .profile-workbench { box-shadow: 7px 7px 0 var(--primary-orange); }
          .profile-workbench-meta { display: none; }
          .profile-control-panel, .profile-preview-panel { padding: .9rem; }
          .profile-frame-tabs { grid-template-columns: repeat(3, 1fr); }
          .profile-transform-actions { grid-template-columns: repeat(2, 1fr); }
          .profile-color-grid, .profile-color-grid.three-cols, .profile-range-grid { grid-template-columns: 1fr; }
          .profile-social-modes { grid-template-columns: 1fr; }
          .profile-social-pane.dark { border-left: 0; border-top: 1px solid #262B38; }
          .profile-export-buttons { width: 100%; flex-direction: column; align-items: stretch; }
          .profile-download-btn, .profile-download-pack-btn { justify-content: center; width: 100%; }
          .profile-steps { grid-template-columns: 1fr; gap: .2rem; }
        }
        /* Icons inside text buttons and hints. */
        .profile-icon { margin-right: .35em; font-size: 1.1em; vertical-align: -.14em; }
        /* Pro: backdrops, photo looks, matching banner */
        .profile-sub-label { margin-top: .9rem; }
        .profile-preset-chip:disabled { opacity: .5; cursor: wait; }
        .profile-backdrop-dot { width: 14px; height: 14px; flex: none; border: 1px solid var(--studio-border); border-radius: 50%; }
        .profile-backdrop-dot.gradient { background: linear-gradient(135deg, var(--primary-orange), var(--studio-accent-cyan)); }
        .profile-backdrop-dot.spotlight { background: radial-gradient(circle at 50% 40%, #fff 0, var(--primary-orange) 45%, #3a1800 100%); }
        .profile-backdrop-dot.halftone { background: radial-gradient(circle, var(--studio-accent-cyan) 32%, transparent 36%) 0 0 / 5px 5px, var(--primary-orange); }
        .profile-backdrop-dot.blur { background: radial-gradient(circle at 35% 40%, #c9a27c, #4b5563 70%); filter: blur(.6px); }
        .profile-help-text { margin: .5rem 0 0; color: var(--studio-text-muted); font: 500 var(--pp-type-help)/1.45 var(--font-body); }
        .profile-banner-block { display: grid; gap: .65rem; flex-basis: 100%; padding-top: .75rem; border-top: 1px dashed var(--studio-border); }
        .profile-banner-block > * { max-width: 820px; }
        .profile-banner-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: .5rem .75rem; }
        .profile-banner-head .profile-preset-row { margin-top: 0; }
        .profile-banner-canvas { display: block; width: 100%; height: auto; border: 2px solid var(--studio-border); background: var(--studio-field); }
        .profile-banner-form { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: .55rem; }
        .profile-banner-form .profile-text-input { text-transform: none; }
        .profile-banner-form .profile-download-pack-btn { display: inline-flex; align-items: center; gap: .3rem; white-space: nowrap; }
        @media (max-width: 640px) {
          .profile-banner-form { grid-template-columns: 1fr; }
        }

        /* One themed keyboard focus ring for every editor control. */
        .profile-workbench :is(button, select, input, label, [role="radio"]):focus-visible { outline: 2px solid var(--studio-accent-cyan); outline-offset: 2px; }
        .profile-text-input:focus-visible { outline: none; }
        .profile-bg-custom-picker:focus-within { outline: 2px solid var(--studio-accent-cyan); outline-offset: 2px; }
        /* Touch screens: 44px targets (swatches 40px, spaced apart). */
        @media (pointer: coarse) {
          .profile-preset-chip, .profile-social-pill, .profile-social-export-btn, .profile-action-chip, .profile-frame-tab,
          .profile-reset-btn, .profile-center-btn, .profile-phone-tab-btn, .profile-view-tab, .profile-theme-pills button,
          .profile-remove-bg-btn, .profile-bg-info-btn, .profile-motion-select select { min-height: 44px; }
          .profile-phone-tab-btn { width: 44px; height: 44px; }
          .profile-bg-swatch, .profile-bg-custom-picker { width: 40px; height: 40px; }
          .profile-bg-swatches { gap: .5rem; }
        }
        @media (prefers-reduced-motion: reduce) {
          .profile-upload-zone, .profile-download-btn, .profile-slot-thumb-btn { transition: none; }
        }
      `}</style>
    </section>
  );
};

export default LinkedInProfileMaker;
