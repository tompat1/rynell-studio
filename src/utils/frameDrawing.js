// Canvas helpers shared by the Profile Pic renderer and the Pro frames.

export const ensureHashtag = (raw = '') => {
  const cleaned = String(raw ?? '')
    .replace(/^#+/, '')
    .toUpperCase();
  return `#${cleaned}`;
};

export const hexToRgba = (hex, alpha = 1) => {
  const clean = String(hex || '#18864B').replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

/** The free "Studio" badge type: Inter ExtraBold, the site's self-hosted body face (variable,
    so 800 is a real weight). ensureBadgeFont loads it before any canvas draw. Pro fonts swap in
    their own spec. */
export const DEFAULT_BADGE_FONT = (px) => `800 ${px}px Inter, Arial, sans-serif`;

export const drawCurvedText = (context, text, options) => {
  const {
    centerX,
    centerY,
    radius,
    fontSize,
    color,
    centerAngle = Math.PI / 2,
    font = DEFAULT_BADGE_FONT,
    strokeColor = null,
    strokeWidth = 0,
    glowColor = null,
    glowBlur = 0
  } = options;
  const formatted = ensureHashtag(text).trim();
  if (!formatted || formatted === '#') return;
  const characters = [...formatted];

  context.save();
  context.fillStyle = color;
  context.font = font(fontSize);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.lineJoin = 'round';

  const tracking = fontSize * 0.13;
  const characterWidths = characters.map((character) => context.measureText(character).width + tracking);
  const totalAngle = characterWidths.reduce((total, width) => total + width, 0) / radius;
  // Text dragged into the top half runs clockwise instead, so it never reads upside down.
  const flip = Math.sin(centerAngle) < -0.01;
  const dir = flip ? 1 : -1;
  let angle = centerAngle - dir * (totalAngle / 2);

  characters.forEach((character, index) => {
    const characterAngle = characterWidths[index] / radius;
    angle += dir * characterAngle / 2;
    context.save();
    context.translate(
      centerX + Math.cos(angle) * radius,
      centerY + Math.sin(angle) * radius
    );
    context.rotate(angle + (flip ? Math.PI / 2 : -Math.PI / 2));
    if (strokeColor && strokeWidth > 0) {
      context.strokeStyle = strokeColor;
      context.lineWidth = strokeWidth;
      context.strokeText(character, 0, 0);
    }
    if (glowColor && glowBlur > 0) {
      context.shadowColor = glowColor;
      context.shadowBlur = glowBlur;
    }
    context.fillText(character, 0, 0);
    context.restore();
    angle += dir * characterAngle / 2;
  });

  context.restore();
};

export const drawRoundedRectPath = (ctx, x, y, width, height, radius) => {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
};

/** Base angle (radians, 0 = 3 o'clock, clockwise) of each frame's curved badge text. */
const CURVED_TEXT_BASE = {
  arc: Math.PI * 0.63,
  ring: Math.PI / 2,
  halftone: Math.PI / 2,
  neon: Math.PI / 2,
  split: Math.PI * 0.42
};

/**
 * Where a frame's curved badge text sits: radius, type size and centre angle, in canvas px.
 * `arcWidth` and `fontSize` are already scaled; `textAngle` (degrees) is the user's drag offset.
 * Returns null for frames whose text isn't curved (badge pill, comic caption, gradient, none).
 */
export const curvedTextGeometry = (frameStyle, { scale, arcWidth, fontSize, textAngle = 0 }) => {
  if (!(frameStyle in CURVED_TEXT_BASE)) return null;
  const outerR = 492 * scale;
  let radius = outerR - arcWidth / 2;
  let size = fontSize;
  if (frameStyle === 'halftone') radius = outerR - (arcWidth * 1.15) / 2;
  if (frameStyle === 'neon') {
    const tubeW = Math.max(6, arcWidth * 0.16);
    radius = outerR - arcWidth * 0.32 - tubeW * 1.1 - fontSize * 0.55;
    size = fontSize * 0.92;
  }
  return {
    radius,
    fontSize: size,
    centerAngle: CURVED_TEXT_BASE[frameStyle] + (textAngle * Math.PI) / 180
  };
};

/** The angle (radians) the text covers along its circle, measured like drawCurvedText. */
export const curvedTextSweep = (context, text, { radius, fontSize, font = DEFAULT_BADGE_FONT }) => {
  const formatted = ensureHashtag(text).trim();
  context.save();
  context.font = font(fontSize);
  const tracking = fontSize * 0.13;
  const width = [...formatted].reduce((total, ch) => total + context.measureText(ch).width + tracking, 0);
  context.restore();
  return width / radius;
};
