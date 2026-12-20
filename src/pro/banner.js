// Profile Pic (Pro): a cover banner in the same colours and font as the frame.
// Both apps put the profile picture over the lower left of the banner, so the text sits on the
// right and the frame's arc "continues" behind where the picture lands.

export const BANNER_SIZES = [
  { id: 'linkedin', label: 'LinkedIn cover', w: 1584, h: 396, avatarX: 0.12 },
  { id: 'x', label: 'X header', w: 1500, h: 500, avatarX: 0.1 }
];

export const BANNER_TEXT_MAX = 48;

const parseHex = (hex, fallback) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgba = ([r, g, b], a = 1) => `rgba(${r}, ${g}, ${b}, ${a})`;
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

/**
 * Draws the banner onto `canvas` at full size.
 * fontSpec(px) returns a canvas font string (the badge font).
 */
export const drawBanner = (canvas, { size, text, fontSpec, primary, secondary, textColor, base }) => {
  const { w, h, avatarX } = size;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const p = parseHex(primary, [255, 106, 0]);
  const s2 = parseHex(secondary, [0, 229, 255]);
  const b = parseHex(base && base !== 'transparent' ? base : null, [11, 15, 26]);

  // Base, washed toward the frame colour on the right.
  const wash = ctx.createLinearGradient(0, 0, w, 0);
  wash.addColorStop(0, rgba(b));
  wash.addColorStop(1, rgba(mix(b, p, 0.38)));
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, w, h);

  // Halftone dots in the second colour, growing toward the top right.
  const step = h / 14;
  ctx.fillStyle = rgba(s2, 0.5);
  for (let y = step / 2; y < h; y += step) {
    for (let x = step / 2; x < w; x += step) {
      const t = 1 - Math.hypot(w - x, y) / (w * 0.62);
      if (t <= 0.05) continue;
      ctx.beginPath();
      ctx.arc(x, y, step * 0.46 * t, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // The frame's arc, centred where the profile picture overlaps the banner.
  const cx = w * avatarX + h * 0.25;
  const cy = h * 1.02;
  ctx.lineCap = 'round';
  ctx.strokeStyle = rgba(p);
  ctx.lineWidth = h * 0.15;
  ctx.beginPath();
  ctx.arc(cx, cy, h * 0.78, Math.PI * 1.02, Math.PI * 1.98);
  ctx.stroke();
  ctx.strokeStyle = rgba(s2, 0.9);
  ctx.lineWidth = h * 0.028;
  ctx.beginPath();
  ctx.arc(cx, cy, h * 0.98, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();

  // One line of text on the right, shrunk to fit.
  const line = String(text || '').trim().toUpperCase();
  if (line) {
    const right = w * 0.95;
    const maxWidth = w * 0.56;
    let px = Math.round(h * 0.3);
    ctx.font = fontSpec(px);
    while (px > 12 && ctx.measureText(line).width > maxWidth) {
      px -= 2;
      ctx.font = fontSpec(px);
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const y = h * 0.5;
    const off = Math.max(3, Math.round(px * 0.07));
    ctx.fillStyle = rgba(mix(b, [0, 0, 0], 0.55));
    ctx.fillText(line, right + off, y + off);
    ctx.fillStyle = textColor || '#FFFFFF';
    ctx.fillText(line, right, y);
  }
};
