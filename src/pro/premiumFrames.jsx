// Pro frames and badge fonts for Profile Pic. Drawing only: gating lives in the UI.
import { DEFAULT_BADGE_FONT, curvedTextGeometry, drawCurvedText, drawRoundedRectPath, hexToRgba } from '../utils/frameDrawing';

export const PREMIUM_FRAME_STYLES = [
  { id: 'halftone', label: 'Halftone', icon: <i className="ph ph-dots-nine" aria-hidden="true" />, desc: 'Halftone burst ring with outlined #copy' },
  { id: 'comic', label: 'Comic', icon: <i className="ph ph-chat-centered-text" aria-hidden="true" />, desc: 'Comic panel ring with a caption box' },
  { id: 'neon', label: 'Neon', icon: <i className="ph ph-lightning" aria-hidden="true" />, desc: 'Glowing neon outline with glowing #copy' },
  { id: 'split', label: 'Split', icon: <i className="ph ph-circle-half-tilt" aria-hidden="true" />, desc: 'Two-tone split ring in your two colours' }
];

export const PREMIUM_FRAME_IDS = new Set(PREMIUM_FRAME_STYLES.map((f) => f.id));

// All four are SIL Open Font License 1.1 (embedding allowed). Files and licences: public/fonts/pro/.
export const BADGE_FONTS = [
  { id: 'studio', label: 'Studio', pro: false },
  { id: 'bangers', label: 'Bangers', family: 'RS Bangers', file: '/fonts/pro/bangers.woff2', pro: true },
  { id: 'anton', label: 'Anton', family: 'RS Anton', file: '/fonts/pro/anton.woff2', pro: true },
  { id: 'bungee', label: 'Bungee', family: 'RS Bungee', file: '/fonts/pro/bungee.woff2', pro: true, scale: 0.82 },
  { id: 'archivo-black', label: 'Archivo Black', family: 'RS Archivo Black', file: '/fonts/pro/archivo-black.woff2', pro: true, scale: 0.9 }
];

export const isProBadgeFont = (fontId) => Boolean(BADGE_FONTS.find((f) => f.id === fontId)?.pro);

/** Returns `(px) => css font` for a badge font id. Unknown ids fall back to the free font. */
export const badgeFontSpec = (fontId) => {
  const font = BADGE_FONTS.find((f) => f.id === fontId);
  if (!font || !font.family) return DEFAULT_BADGE_FONT;
  const scale = font.scale || 1;
  return (px) => `400 ${Math.round(px * scale)}px "${font.family}", Arial, sans-serif`;
};

const fontLoads = new Map();

/** Loads a Pro badge font on first use (nothing is downloaded for people who never pick one). */
export const ensureBadgeFont = (fontId) => {
  if (typeof document === 'undefined') return Promise.resolve();
  const font = BADGE_FONTS.find((f) => f.id === fontId);
  if (!font || !font.family) {
    // Free font: Inter is declared in brand.css, but a canvas doesn't trigger a web-font load,
    // so request weight 800 in both subsets (latin + latin-ext, e.g. "ł") before drawing.
    if (!document.fonts?.load) return Promise.resolve();
    if (!fontLoads.has('default')) {
      fontLoads.set('default', document.fonts.load('800 32px Inter', 'Aa\u0100').then(() => {}).catch(() => {}));
    }
    return fontLoads.get('default');
  }
  if (typeof FontFace === 'undefined') return Promise.resolve();
  if (!fontLoads.has(font.id)) {
    const face = new FontFace(font.family, `url(${font.file}) format("woff2")`, { display: 'swap' });
    fontLoads.set(
      font.id,
      face.load().then((loaded) => { document.fonts.add(loaded); }).catch(() => {})
    );
  }
  return fontLoads.get(font.id);
};

const mixWithWhite = (hex, amount) => {
  const clean = String(hex || '#ffffff').replace('#', '').padEnd(6, '0').slice(0, 6);
  const n = parseInt(clean, 16);
  const ch = (shift) => Math.round(((n >> shift) & 255) + (255 - ((n >> shift) & 255)) * amount);
  return `rgb(${ch(16)}, ${ch(8)}, ${ch(0)})`;
};

/**
 * Draws one Pro frame on top of the portrait.
 * `phase` (0–1) is the animation position; static exports pass 0.
 */
export const drawPremiumFrame = (ctx, opts) => {
  const {
    frameStyle,
    size,
    scale: s,
    arcWidth,
    fontSize,
    text,
    hasCopy,
    arcColor,
    secondaryColor,
    textColor,
    font,
    phase = 0,
    textAngle = 0
  } = opts;
  const c = size / 2;
  const outerR = 492 * s;
  const curved = curvedTextGeometry(frameStyle, { scale: s, arcWidth, fontSize, textAngle });

  if (frameStyle === 'halftone') {
    const band = arcWidth * 1.15;
    const innerR = outerR - band;

    ctx.save();
    ctx.beginPath();
    ctx.arc(c, c, outerR, 0, Math.PI * 2);
    ctx.arc(c, c, innerR, 0, Math.PI * 2, true);
    ctx.clip();

    // Burst rays under the dots
    const rays = 28;
    ctx.fillStyle = hexToRgba(secondaryColor, 0.55);
    for (let i = 0; i < rays; i += 2) {
      const a0 = (i / rays) * Math.PI * 2 + phase * Math.PI * 2 / rays * 2;
      const a1 = ((i + 1) / rays) * Math.PI * 2 + phase * Math.PI * 2 / rays * 2;
      ctx.beginPath();
      ctx.moveTo(c, c);
      ctx.arc(c, c, outerR + 4, a0, a1);
      ctx.closePath();
      ctx.fill();
    }

    // Halftone dots, growing towards the edge
    const step = Math.max(6, 17 * s);
    ctx.fillStyle = arcColor;
    for (let y = c - outerR; y <= c + outerR; y += step) {
      const row = Math.round((y - (c - outerR)) / step);
      for (let x = c - outerR + (row % 2 ? step / 2 : 0); x <= c + outerR; x += step) {
        const d = Math.hypot(x - c, y - c);
        if (d < innerR - step || d > outerR + step) continue;
        const t = Math.min(1, Math.max(0, (d - innerR) / band));
        const r = step * 0.62 * (0.25 + 0.75 * t);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = arcColor;
    ctx.lineWidth = Math.max(3, 10 * s);
    ctx.beginPath();
    ctx.arc(c, c, outerR - ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    if (hasCopy) {
      drawCurvedText(ctx, text, {
        centerX: c,
        centerY: c,
        radius: curved.radius,
        fontSize,
        centerAngle: curved.centerAngle,
        color: textColor,
        font,
        strokeColor: '#0B0F14',
        strokeWidth: Math.max(3, fontSize * 0.2)
      });
    }
    return;
  }

  if (frameStyle === 'comic') {
    const ringW = arcWidth * 0.42;
    const ringR = outerR - ringW / 2 - 12 * s;
    const ink = '#0B0F14';
    const off = 12 * s;

    ctx.save();
    // Hard offset shadow ring (the studio's offset-shadow look)
    ctx.strokeStyle = secondaryColor;
    ctx.lineWidth = ringW;
    ctx.beginPath();
    ctx.arc(c + off * 0.7, c + off * 0.7, ringR, 0, Math.PI * 2);
    ctx.stroke();
    // Ink outline + colour ring
    ctx.strokeStyle = ink;
    ctx.lineWidth = ringW + 14 * s;
    ctx.beginPath();
    ctx.arc(c, c, ringR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = arcColor;
    ctx.lineWidth = ringW;
    ctx.stroke();
    ctx.restore();

    if (hasCopy) {
      const capFont = Math.round(fontSize * 0.92);
      ctx.save();
      ctx.font = font(capFont);
      const w = Math.min(size * 0.8, ctx.measureText(text).width + 64 * s);
      const h = capFont * 1.7;
      const bounce = Math.sin(phase * Math.PI * 2) * 8 * s;
      ctx.translate(c, c + 352 * s + bounce);
      ctx.rotate(-0.05);
      // shadow, box, outline
      ctx.fillStyle = secondaryColor;
      ctx.fillRect(-w / 2 + off, -h / 2 + off, w, h);
      ctx.fillStyle = arcColor;
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.lineWidth = 7 * s;
      ctx.strokeStyle = ink;
      ctx.strokeRect(-w / 2, -h / 2, w, h);
      ctx.fillStyle = textColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 0, 2 * s, w - 32 * s);
      ctx.restore();
    }
    return;
  }

  if (frameStyle === 'neon') {
    const pulse = 0.75 + 0.25 * Math.cos(phase * Math.PI * 2);
    const tubeW = Math.max(6, arcWidth * 0.16);
    const tubeR = outerR - arcWidth * 0.32;

    ctx.save();
    // Dark band so the glow reads on any photo
    ctx.strokeStyle = 'rgba(5, 8, 14, 0.5)';
    ctx.lineWidth = arcWidth * 0.9;
    ctx.beginPath();
    ctx.arc(c, c, outerR - arcWidth * 0.45, 0, Math.PI * 2);
    ctx.stroke();

    ctx.shadowColor = arcColor;
    ctx.lineCap = 'round';
    for (const [blur, width, colour] of [
      [60 * s * pulse, tubeW * 1.6, hexToRgba(arcColor, 0.55 * pulse)],
      [28 * s * pulse, tubeW, arcColor],
      [8 * s, tubeW * 0.38, mixWithWhite(arcColor, 0.75)]
    ]) {
      ctx.shadowBlur = blur;
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(c, c, tubeR, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    if (hasCopy) {
      drawCurvedText(ctx, text, {
        centerX: c,
        centerY: c,
        radius: curved.radius,
        fontSize: curved.fontSize,
        centerAngle: curved.centerAngle,
        color: mixWithWhite(textColor, 0.2),
        font,
        glowColor: arcColor,
        glowBlur: 26 * s * pulse
      });
    }
    return;
  }

  if (frameStyle === 'split') {
    const ringW = arcWidth;
    const ringR = outerR - ringW / 2;
    const tilt = -0.08 * Math.PI;

    ctx.save();
    ctx.lineWidth = ringW;
    ctx.strokeStyle = arcColor;
    ctx.beginPath();
    ctx.arc(c, c, ringR, tilt, tilt + Math.PI);
    ctx.stroke();
    ctx.strokeStyle = secondaryColor;
    ctx.beginPath();
    ctx.arc(c, c, ringR, tilt + Math.PI, tilt + Math.PI * 2);
    ctx.stroke();

    // Crisp seams where the colours meet
    ctx.strokeStyle = '#0B0F14';
    ctx.lineWidth = Math.max(2, 6 * s);
    for (const a of [tilt, tilt + Math.PI]) {
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * (ringR - ringW / 2), c + Math.sin(a) * (ringR - ringW / 2));
      ctx.lineTo(c + Math.cos(a) * (ringR + ringW / 2), c + Math.sin(a) * (ringR + ringW / 2));
      ctx.stroke();
    }
    ctx.restore();

    if (hasCopy) {
      drawCurvedText(ctx, text, {
        centerX: c,
        centerY: c,
        radius: curved.radius,
        fontSize,
        color: textColor,
        font,
        centerAngle: curved.centerAngle
      });
    }
  }
};

/** Small optional credit, the same for free and Pro, off unless the user ticks it. */
export const drawCredit = (ctx, size) => {
  const px = Math.max(9, Math.round(size * 0.02));
  const label = 'made with studio.rynell.org';
  ctx.save();
  ctx.font = `600 ${px}px Inter, Arial, sans-serif`;
  const w = ctx.measureText(label).width + px * 1.4;
  const h = px * 1.8;
  const x = size / 2 - w / 2;
  // Top of the ring: solid colour on every frame, away from the badge text at the bottom.
  const y = size * 0.1 - h / 2;
  ctx.fillStyle = 'rgba(5, 8, 14, 0.62)';
  drawRoundedRectPath(ctx, x, y, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, size / 2, y + h / 2 + px * 0.05);
  ctx.restore();
};
