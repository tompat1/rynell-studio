// The sums for the crop box. A box is { x, y, w, h } in photo pixels; `all` is the photo's { w, h }.
export const HANDLES = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
const LEAST = 16;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export const handleAt = (b, [hx, hy]) => ({ x: b.x + (b.w * (hx + 1)) / 2, y: b.y + (b.h * (hy + 1)) / 2 });

/** The box after dragging one handle to p. With a ratio (width / height) the shape is kept. */
export function resize(b, [hx, hy], p, ratio, all) {
  // What stays put: the opposite corner or side, and the middle for the direction not dragged in.
  const ax = b.x + (b.w * (1 - hx)) / 2;
  const ay = b.y + (b.h * (1 - hy)) / 2;
  const roomX = hx > 0 ? all.w - ax : hx < 0 ? ax : 2 * Math.min(ax, all.w - ax);
  const roomY = hy > 0 ? all.h - ay : hy < 0 ? ay : 2 * Math.min(ay, all.h - ay);
  let w = hx ? (p.x - ax) * hx : b.w;
  let h = hy ? (p.y - ay) * hy : b.h;
  if (ratio) {
    w = hx && hy ? Math.max(w, h * ratio) : hx ? w : h * ratio;
    w = clamp(w, Math.min(LEAST * Math.max(1, ratio), roomX), Math.min(roomX, roomY * ratio));
    h = w / ratio;
  } else {
    w = clamp(w, Math.min(LEAST, roomX), roomX);
    h = clamp(h, Math.min(LEAST, roomY), roomY);
  }
  return { x: ax - (w * (1 - hx)) / 2, y: ay - (h * (1 - hy)) / 2, w, h };
}

export function move(b, dx, dy, all) {
  return { ...b, x: clamp(b.x + dx, 0, all.w - b.w), y: clamp(b.y + dy, 0, all.h - b.h) };
}

/** The biggest box of a shape that fits in the photo, as near to the middle of `b` as it can be. */
export function shaped(b, ratio, all) {
  const w = Math.min(all.w, all.h * ratio);
  const h = w / ratio;
  return move({ x: b.x + b.w / 2 - w / 2, y: b.y + b.h / 2 - h / 2, w, h }, 0, 0, all);
}

/** Whole pixels, inside the photo. */
export function whole(b, all) {
  const w = clamp(Math.round(b.w), 1, all.w);
  const h = clamp(Math.round(b.h), 1, all.h);
  return { x: clamp(Math.round(b.x), 0, all.w - w), y: clamp(Math.round(b.y), 0, all.h - h), w, h };
}
