// GIF Maker captions (Pro). Drawing only: gating lives in the UI.
// Fonts are the Profile Pic badge fonts (SIL OFL 1.1, embedding allowed), loaded on first use.
import { badgeFontSpec } from './premiumFrames';

export const CAPTION_FONTS = [
  { id: 'anton', label: 'Anton' },
  { id: 'bangers', label: 'Bangers' },
  { id: 'bungee', label: 'Bungee' },
  { id: 'archivo-black', label: 'Archivo Black' },
  { id: 'studio', label: 'Inter' }
];

export const CAPTION_POSITIONS = [
  { id: 'top', label: 'Top' },
  { id: 'bottom', label: 'Bottom' }
];

export const CAPTION_STYLES = [
  { id: 'light', label: 'White', fill: '#ffffff', stroke: '#000000' },
  { id: 'dark', label: 'Black', fill: '#000000', stroke: '#ffffff' },
  { id: 'orange', label: 'Orange', fill: '#FF6A00', stroke: '#000000' }
];

export const CAPTION_MAX_LENGTH = 60;

/**
 * Draws one line of caption across the frame: as large as fits (up to 13% of the height),
 * shrunk to 92% of the width, with an outline so it reads on any picture.
 * `caption`: { text, position: 'top' | 'bottom', fontId, styleId }
 */
export function drawCaption(ctx, width, height, caption) {
  const text = String(caption?.text || '').trim();
  if (!text) return;
  const spec = badgeFontSpec(caption.fontId);
  const style = CAPTION_STYLES.find((s) => s.id === caption.styleId) || CAPTION_STYLES[0];

  const maxWidth = width * 0.92;
  let size = Math.max(10, Math.round(Math.min(height * 0.13, width * 0.16)));
  ctx.save();
  ctx.font = spec(size);
  const measured = ctx.measureText(text).width;
  if (measured > maxWidth) {
    size = Math.max(10, Math.floor(size * (maxWidth / measured)));
    ctx.font = spec(size);
  }

  const pad = Math.max(6, Math.round(height * 0.04));
  const y = caption.position === 'top' ? pad + size / 2 : height - pad - size / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  ctx.lineWidth = Math.max(2, size * 0.16);
  ctx.strokeStyle = style.stroke;
  ctx.fillStyle = style.fill;
  ctx.strokeText(text, width / 2, y);
  ctx.fillText(text, width / 2, y);
  ctx.restore();
}
