// One design in every shape a post can have. A shape is either filled (cut from the picture, slid
// along to what matters) or shows the whole picture on a blurred copy of itself.
export const SHAPES = [
  { id: 'square', name: 'Square', w: 1080, h: 1080 },
  { id: 'portrait', name: 'Portrait', w: 1080, h: 1350 },
  { id: 'story', name: 'Story', w: 1080, h: 1920 },
  { id: 'wide', name: 'Wide', w: 1920, h: 1080 },
  { id: 'link', name: 'Link', w: 1200, h: 628 }
];

/** The biggest box of the shape in the picture; `at` (0 to 1) is where along the free side. */
export function cutFor(size, shape, at) {
  const ratio = shape.w / shape.h;
  const w = Math.min(size.w, size.h * ratio);
  const h = w / ratio;
  return { x: (size.w - w) * at, y: (size.h - h) * at, w, h };
}
/** Can it be slid at all? Not if the picture already has this shape. */
export const canSlide = (size, shape) => {
  const cut = cutFor(size, shape, 0);
  return size.w - cut.w > 1 || size.h - cut.h > 1;
};

/**
 * How to show a shape when nobody has chosen: filled, with as much as possible of `things` in it. If
 * that would cut a text, the whole picture. things: [{ x0, y0, x1, y1, weight, text }].
 */
export function suggest(size, shape, things) {
  const share = (t, cut) => {
    const w = Math.min(t.x1, cut.x + cut.w) - Math.max(t.x0, cut.x);
    const h = Math.min(t.y1, cut.y + cut.h) - Math.max(t.y0, cut.y);
    return w > 0 && h > 0 ? (w * h) / ((t.x1 - t.x0) * (t.y1 - t.y0)) : 0;
  };
  const total = things.reduce((sum, t) => sum + t.weight, 0) || 1;
  // All else equal, what matters is in the middle.
  const middle = (a, b, all) => (things.length ? things.reduce((sum, t) => sum + (t.weight * (t[a] + t[b])) / 2, 0) / total : all / 2);
  const { w, h } = cutFor(size, shape, 0);
  const wish = size.w - w > 1 ? (middle('x0', 'x1', size.w) - w / 2) / (size.w - w) : size.h - h > 1 ? (middle('y0', 'y1', size.h) - h / 2) / (size.h - h) : 0.5;
  const want = Math.min(1, Math.max(0, wish));
  let best = null;
  for (let i = 0; i <= 50; i++) {
    const at = i / 50;
    const cut = cutFor(size, shape, at);
    const score = things.reduce((sum, t) => sum + t.weight * share(t, cut), 0) / total - Math.abs(at - want) * 0.05;
    if (!best || score > best.score) best = { at, score, cut };
  }
  return { at: best.at, fit: things.some((t) => t.text && share(t, best.cut) < 0.99) };
}

/** Blurred by drawing it tiny and big again: looks the same in every browser. */
function blurred(picture, w, h) {
  const cut = cutFor({ w: picture.width, h: picture.height }, { w, h }, 0.5);
  let from = picture;
  let area = [cut.x, cut.y, cut.w, cut.h];
  const long = Math.max(w, h);
  for (const side of [long / 4, long / 16, long / 64, long / 32, long / 8]) {
    const c = new OffscreenCanvas(Math.max(2, Math.round((w * side) / long)), Math.max(2, Math.round((h * side) / long)));
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(from, ...area, 0, 0, c.width, c.height);
    from = c;
    area = [0, 0, c.width, c.height];
  }
  return from;
}

/** Draws a shape to fill the context's canvas. */
export function drawShape(g, picture, shape, { fit, at }) {
  const { width: w, height: h } = g.canvas;
  const size = { w: picture.width, h: picture.height };
  g.imageSmoothingQuality = 'high';
  g.fillStyle = '#fff'; // under see-through parts
  g.fillRect(0, 0, w, h);
  if (!fit) {
    const cut = cutFor(size, shape, at);
    g.drawImage(picture, cut.x, cut.y, cut.w, cut.h, 0, 0, w, h);
    return;
  }
  g.drawImage(blurred(picture, w, h), 0, 0, w, h);
  g.fillStyle = '#0003';
  g.fillRect(0, 0, w, h);
  const s = Math.min(w / size.w, h / size.h);
  g.drawImage(picture, (w - size.w * s) / 2, (h - size.h * s) / 2, size.w * s, size.h * s);
}
