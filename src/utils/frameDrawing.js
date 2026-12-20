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
  let angle = centerAngle + (totalAngle / 2);

  characters.forEach((character, index) => {
    const characterAngle = characterWidths[index] / radius;
    angle -= characterAngle / 2;
    context.save();
    context.translate(
      centerX + Math.cos(angle) * radius,
      centerY + Math.sin(angle) * radius
    );
    context.rotate(angle - (Math.PI / 2));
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
    angle -= characterAngle / 2;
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
