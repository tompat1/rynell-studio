// The eraser and restore brush: the pixel work. What gets brushed, and undo, are in main.js.
//
// A layer has `src`: { bitmap, x, y }, the picture it was cut from and where the layer's own top
// left corner is in it. Restore paints from there, also past the edge of the cut.
import { draw } from './sheet.js';

const blank = (w, h) => new OffscreenCanvas(w, h).getContext('2d');

/** A soft-edged round tip, drawn with whatever blending the context has. */
function tip(c, x, y, r) {
  const fade = c.createRadialGradient(x, y, r * 0.75, x, y, r);
  fade.addColorStop(0, '#000');
  fade.addColorStop(1, '#0000');
  c.fillStyle = fade;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

/** Calls `dab` along a line, close enough together to look like one stroke. */
export function along(a, b, r, dab) {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / Math.max(0.5, r * 0.25)));
  for (let i = 1; i <= n; i++) dab({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n });
}

export function addTo(c, p, r) {
  tip(c, p.x, p.y, r);
}

const copyOf = (image, x, y, w, h) => {
  const c = blank(w, h);
  c.drawImage(image, x, y);
  return c;
};
/** The box around two boxes, in whole pixels. */
const join = (a, b) => {
  const x = Math.floor(Math.min(a.x, b.x));
  const y = Math.floor(Math.min(a.y, b.y));
  return { x, y, w: Math.ceil(Math.max(a.x + a.w, b.x + b.w)) - x, h: Math.ceil(Math.max(a.y + a.h, b.y + b.h)) - y };
};
const sizeOf = (image, x = 0, y = 0) => ({ x, y, w: image.width, h: image.height });

/** Moves a layer's own top left corner, without moving what you see. */
function moveCorner(l, x, y) {
  l.x += x * l.scale;
  l.y += y * l.scale;
  l.home = { ...l.home, x: l.home.x + x * l.home.scale, y: l.home.y + y * l.home.scale };
  l.src = { ...l.src, x: l.src.x + x, y: l.src.y + y };
}

/** Makes a layer ready to be brushed: its pictures become canvases, with room to grow for Restore. */
export function openLayer(l, restore) {
  const saved = { ...l };
  const own = sizeOf(l.bitmap);
  const room = restore ? join(own, sizeOf(l.src.bitmap, -l.src.x, -l.src.y)) : own;
  // The patch is what is drawn while the layer is in its place, so it has to change as well.
  if (l.patch) {
    const old = sizeOf(l.patch.bitmap, l.patch.x, l.patch.y);
    const all = restore ? join(old, { ...room, x: room.x + l.home.x, y: room.y + l.home.y }) : old;
    l.patch = { bitmap: copyOf(l.patch.bitmap, old.x - all.x, old.y - all.y, all.w, all.h).canvas, x: all.x, y: all.y };
  }
  l.bitmap = copyOf(l.bitmap, -room.x, -room.y, room.w, room.h).canvas;
  if (room.x || room.y) moveCorner(l, room.x, room.y);
  return { l, saved, room, restore };
}

/** One touch of the brush at p, in photo pixels. */
export function dab({ l, restore }, p, radius) {
  const r = radius / l.scale;
  const x = (p.x - l.x) / l.scale;
  const y = (p.y - l.y) / l.scale;
  const places = [[l.bitmap, x, y]];
  if (l.patch) places.push([l.patch.bitmap, x + l.home.x - l.patch.x, y + l.home.y - l.patch.y]);
  let paint = null;
  let left = 0;
  let top = 0;
  if (restore) {
    left = Math.floor(x - r);
    top = Math.floor(y - r);
    const side = Math.ceil(r * 2) + 2;
    paint = blank(side, side);
    tip(paint, x - left, y - top, r);
    paint.globalCompositeOperation = 'source-in';
    draw(paint, l.src.bitmap, -l.src.x - left, -l.src.y - top);
  }
  for (const [canvas, px, py] of places) {
    const c = canvas.getContext('2d');
    if (restore) c.drawImage(paint.canvas, left + px - x, top + py - y);
    else {
      c.globalCompositeOperation = 'destination-out';
      tip(c, px, py, r);
    }
  }
}

/**
 * Finishes a stroke that covered `area` (photo pixels). Returns how far the layer's corner moved, or
 * null if the stroke missed the layer, which is then as it was.
 */
export function closeLayer(work, area) {
  const { l, saved, room, restore } = work;
  const hit = {
    x: (area.x0 - l.x) / l.scale + room.x, y: (area.y0 - l.y) / l.scale + room.y,
    w: (area.x1 - area.x0) / l.scale, h: (area.y1 - area.y0) / l.scale
  };
  const own = sizeOf(saved.bitmap);
  const reach = { x: room.x, y: room.y, w: room.w, h: room.h };
  if (hit.x >= reach.x + reach.w || hit.y >= reach.y + reach.h || hit.x + hit.w <= reach.x || hit.y + hit.h <= reach.y) {
    Object.assign(l, saved);
    return null;
  }
  if (!restore) {
    l.bitmap = l.bitmap.transferToImageBitmap();
    if (l.patch) l.patch = { ...l.patch, bitmap: l.patch.bitmap.transferToImageBitmap() };
    return { x: 0, y: 0 };
  }
  // Cut away the room that wasn't used.
  const inside = (b, max) => {
    const x = Math.max(b.x, max.x);
    const y = Math.max(b.y, max.y);
    return { x, y, w: Math.min(b.x + b.w, max.x + max.w) - x, h: Math.min(b.y + b.h, max.y + max.h) - y };
  };
  const keep = inside(join(own, hit), reach);
  l.bitmap = copyOf(l.bitmap, room.x - keep.x, room.y - keep.y, keep.w, keep.h).canvas.transferToImageBitmap();
  if (l.patch) {
    const all = sizeOf(l.patch.bitmap, l.patch.x, l.patch.y);
    const part = inside(join(sizeOf(saved.patch.bitmap, saved.patch.x, saved.patch.y), { ...hit, x: hit.x + saved.home.x, y: hit.y + saved.home.y }), all);
    l.patch = { bitmap: copyOf(l.patch.bitmap, all.x - part.x, all.y - part.y, part.w, part.h).canvas.transferToImageBitmap(), x: part.x, y: part.y };
  }
  // Back from the roomy corner to the saved one first, so rounding can't move the layer.
  Object.assign(l, { x: saved.x, y: saved.y, home: saved.home, src: saved.src });
  if (keep.x || keep.y) moveCorner(l, keep.x, keep.y);
  return { x: keep.x, y: keep.y };
}
