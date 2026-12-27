// The opening page's background: a Rynell Studio poster with slabs of colour, halftone dots and a
// comic star behind the text. Drawn on a canvas, so it is sharp and fills any window size.
const NAVY = '#0A1E3F', BLUE = '#0A6CFF', SKY = '#4DB2F5', ORANGE = '#FF6A00', CREAM = '#F3EDE1';

// The star of the site's 404 page: fixed lengths, so it looks the same every time.
const SPIKES = [1, 0.78, 0.94, 0.72, 1.04, 0.8, 0.9, 0.74, 1.06, 0.82, 0.96, 0.7, 1.02, 0.84, 0.88, 0.76, 1.05, 0.79, 0.93];
const INNER = 0.74;

function star(cx, cy, rx, ry, inner, turn, shift) {
  const n = SPIKES.length;
  return SPIKES.flatMap((_, i) => [[i, SPIKES[(i + shift) % n]], [i + 0.5, inner]].map(([at, k]) => {
    const a = ((at + turn) / n) * Math.PI * 2;
    return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
  }));
}

function trace(g, points) {
  g.beginPath();
  for (const [x, y] of points) g.lineTo(x, y);
  g.closePath();
}

/** Dots on a slanted grid inside a shape, growing from nothing at `from` to touching at `to`. */
function dots(g, points, colour, from, to, step, most = 0.62) {
  g.save();
  trace(g, points);
  g.clip();
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const far = dx * dx + dy * dy;
  g.beginPath();
  for (let row = 0, y = Math.min(...ys); y < Math.max(...ys) + step; row++, y += step / 2) {
    for (let x = Math.min(...xs) + (row % 2) * (step / 2); x < Math.max(...xs) + step; x += step) {
      const t = Math.min(1, ((x - from[0]) * dx + (y - from[1]) * dy) / far);
      const r = t * step * most;
      if (r < 0.6) continue;
      g.moveTo(x + r, y);
      g.arc(x, y, r, 0, 7);
    }
  }
  g.fillStyle = colour;
  g.fill();
  g.restore();
}

/** Draws the poster over the whole canvas. `text` is the size of what must fit inside the star. */
export function drawPoster(canvas, text) {
  const { clientWidth: w, clientHeight: h } = canvas;
  if (!w || !h) return;
  const sharp = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(w * sharp);
  canvas.height = Math.round(h * sharp);
  const g = canvas.getContext('2d');
  g.scale(sharp, sharp);
  const at = (list) => list.map(([x, y]) => [x * w, y * h]);
  const step = Math.max(11, Math.min(20, Math.hypot(w, h) / 75));
  const slab = (list, colour) => { const p = at(list); trace(g, p); g.fillStyle = colour; g.fill(); return p; };

  g.fillStyle = CREAM;
  g.fillRect(0, 0, w, h);

  // Four corners, each with a torn edge pointing at the middle.
  const topLeft = slab([[0, 0], [0.5, 0], [0.37, 0.13], [0.43, 0.13], [0.25, 0.3], [0.31, 0.31], [0.1, 0.5], [0.15, 0.51], [0, 0.66]], NAVY);
  dots(g, topLeft, CREAM, [w * 0.3, h * 0.3], [-w * 0.02, -h * 0.05], step);
  const topRight = slab([[1, 0], [0.57, 0], [0.66, 0.1], [0.62, 0.12], [0.8, 0.27], [0.75, 0.29], [0.93, 0.41], [0.89, 0.43], [1, 0.52]], SKY);
  dots(g, topRight, BLUE, [w * 0.7, h * 0.32], [w * 1.02, -h * 0.02], step);
  const lowRight = slab([[1, 1], [0.46, 1], [0.62, 0.87], [0.57, 0.86], [0.78, 0.72], [0.74, 0.7], [0.93, 0.57], [0.9, 0.55], [1, 0.47]], ORANGE);
  dots(g, lowRight, NAVY, [w * 0.72, h * 0.62], [w * 1.04, h * 1.06], step);
  const lowLeft = slab([[0, 1], [0.41, 1], [0.32, 0.9], [0.37, 0.88], [0.19, 0.76], [0.24, 0.74], [0.07, 0.64], [0.1, 0.62], [0, 0.55]], BLUE);
  dots(g, lowLeft, SKY, [w * 0.28, h * 0.68], [-w * 0.02, h * 1.04], step);

  // Loose shards, like the ones on the campaign posters.
  slab([[0.05, 0], [0.13, 0], [0.19, 0.25]], ORANGE);
  slab([[0, 0.36], [0.26, 0.17], [0.02, 0.46]], ORANGE);
  slab([[0.82, 0], [0.9, 0], [0.77, 0.2]], NAVY);
  slab([[1, 0.2], [1, 0.29], [0.82, 0.33]], CREAM);
  slab([[1, 0.66], [1, 0.73], [0.79, 0.82]], CREAM);
  slab([[0.8, 1], [0.87, 1], [0.76, 0.8]], SKY);
  slab([[0, 0.8], [0, 0.88], [0.21, 0.83]], ORANGE);
  slab([[0.17, 1], [0.23, 1], [0.24, 0.82]], CREAM);

  // The star. Its valleys sit on an oval that just holds the text box.
  const [cx, cy] = [w / 2, h / 2];
  const rx = Math.max(((text.w / 2) * Math.SQRT2) / INNER, w * 0.31), ry = Math.max(((text.h / 2) * Math.SQRT2) / INNER, h * 0.29);
  const line = Math.max(4, Math.min(8, w / 160));
  g.lineJoin = 'miter';
  g.miterLimit = 6;
  const layer = (points, fill, edges) => {
    trace(g, points);
    for (const [colour, width] of edges) { g.strokeStyle = colour; g.lineWidth = width; g.stroke(); }
    g.fillStyle = fill;
    g.fill();
  };
  const back = star(cx, cy, rx * 1.3, ry * 1.32, 0.68, 0.35, 5);
  const mid = star(cx, cy, rx * 1.17, ry * 1.19, 0.7, 0, 0);
  const front = star(cx, cy, rx, ry, INNER, 0.6, 9);
  layer(back.map(([x, y]) => [x + line * 1.6, y + line * 2]), '#000', [['#000', line * 2]]);
  layer(back, ORANGE, [['#fff', line * 4.5], ['#000', line * 2]]);
  dots(g, back, '#FFB400', [cx, cy + ry * 0.2], [cx, cy - ry * 1.5], step * 0.8);
  layer(mid, BLUE, [['#000', line * 2]]);
  dots(g, mid, SKY, [cx, cy], [cx, cy + ry * 1.5], step * 0.8);
  layer(front, NAVY, [['#000', line * 2]]);
  dots(g, front, '#143366', [cx, cy - ry * 0.3], [cx, cy + ry * 1.1], step * 0.8);
}
