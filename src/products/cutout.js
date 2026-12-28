// From what the model says to a clean cut-out. No model and no page in here, only numbers.
import { bounds, boxMean, dilate, guided, rows, threshold } from '../editor/masks.js';

/** Groups of touching pixels with this value (0 or 1). `open`: it reaches the edge of the picture. */
function groups(m, w, value) {
  const seen = new Uint8Array(m.length);
  const found = [];
  for (let s = 0; s < m.length; s++) {
    if (m[s] !== value || seen[s]) continue;
    const spots = [s];
    let open = false;
    seen[s] = 1;
    for (let k = 0; k < spots.length; k++) {
      const i = spots[k];
      const x = i % w;
      if (x === 0 || x === w - 1 || i < w || i >= m.length - w) open = true;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j >= 0 && j < m.length && m[j] === value && !seen[j]) { seen[j] = 1; spots.push(j); }
      }
    }
    found.push({ spots, open });
  }
  return found;
}

const colourOf = (px, spots) => {
  const sum = [0, 0, 0];
  for (const i of spots) for (let k = 0; k < 3; k++) sum[k] += px[i * 4 + k];
  return sum.map((v) => v / spots.length);
};

/**
 * Cleans the model's answer `p` (0 to 1, w × h) and returns the product, or null if there is none.
 * `px`: the same picture as RGBA. A model sometimes leaves out a logo or a stripe; a real hole, such
 * as in a mug's handle, shows the background, so a hole in another colour than that is filled.
 */
export function clean(p, px, w, h) {
  const n = w * h;
  let top = 0;
  for (let i = 0; i < n; i++) if (p[i] > top) top = p[i];
  if (top < 0.5) return null;
  const solid = threshold(p, 0.5);
  // Smudges the model isn't sure of: a shadow or a stain on the table.
  const [first, ...rest] = groups(solid, w, 1).sort((a, b) => b.spots.length - a.spots.length);
  for (const { spots } of rest) {
    const sure = spots.reduce((sum, i) => sum + (p[i] > 0.85 ? 1 : 0), 0) / spots.length;
    if (sure < 0.5 || spots.length < first.spots.length * 0.05) for (const i of spots) solid[i] = 0;
  }
  const soft = Float32Array.from(p);
  for (const { spots, open } of groups(solid, w, 0)) {
    if (open) continue;
    let fill = spots.length < n * 0.0004;
    if (!fill) {
      let [x0, y0, x1, y1] = [w, h, 0, 0];
      for (const i of spots) { const x = i % w; const y = (i - x) / w; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      // The background nearest to it, in a wider and wider frame.
      const near = [];
      for (let r = Math.round(w * 0.1); r <= w && near.length < 400; r *= 2) {
        near.length = 0;
        for (let y = Math.max(0, y0 - r); y <= Math.min(h - 1, y1 + r); y += 3) for (let x = Math.max(0, x0 - r); x <= Math.min(w - 1, x1 + r); x += 3) if (p[y * w + x] < 0.03) near.push(y * w + x);
      }
      const outside = near.filter((i) => p[i] < 0.03 && !solid[i]);
      const inner = new Set(spots);
      const back = outside.filter((i) => !inner.has(i));
      if (back.length > 50) {
        const a = colourOf(px, spots);
        const nearest = Math.min(...[0, 1, 2, 3].map((q) => {
          const part = back.filter((_, k) => Math.floor((k * 4) / back.length) === q);
          const b = colourOf(px, part);
          return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        }));
        fill = nearest > 60;
      }
    }
    if (fill) for (const i of spots) { solid[i] = 1; soft[i] = 1; }
  }
  const share = solid.reduce((sum, v) => sum + v, 0) / n;
  if (share < 0.002) return null;
  const near = dilate(solid, w, h, 6);
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) out[i] = near[i] ? Math.round(Math.min(1, soft[i]) * 255) : 0;
  const b = bounds(solid, w, h);
  // Where the product runs out of the photo, it will end in a straight line.
  const edges = { left: b.x < 2, right: b.x + b.w > w - 2, top: b.y < 2, bottom: b.y + b.h > h - 2 };
  return { mask: out, share, cut: Object.values(edges).some(Boolean) };
}

/** Grey, 0 to 1, of RGBA pixels. */
const greyOf = (px) => {
  const g = new Float32Array(px.length / 4);
  for (let i = 0; i < g.length; i++) g[i] = (px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11) / 255;
  return g;
};

/**
 * The see-through part for a picture of w × h: the model's mask (mw × mh) with its edge moved to where
 * the picture has one. `small` is the picture at the mask's size, `px` at full size, both RGBA.
 */
export function edge({ mask, mw, mh, small, px, w, h }) {
  const p = Float32Array.from(mask, (v) => v / 255);
  const fit = guided(greyOf(small), p, mw, mh, 4, 0.0006);
  const sure = threshold(p, 0.9);
  // Well inside it is solid, well outside there is nothing. Only between them the picture decides.
  const inside = boxMean(Float32Array.from(sure), mw, mh, 3).map((v) => (v > 0.999 ? 1 : 0));
  const around = dilate(threshold(p, 0.15), mw, mh, 3);
  const [ra, rb, rp, ri, ro] = [fit.a, fit.b, p, Float32Array.from(inside), Float32Array.from(around)].map((m) => rows(m, mw, mh, w, h));
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const [a, b, q, i, o] = [ra(y), rb(y), rp(y), ri(y), ro(y)];
    for (let x = 0; x < w; x++) {
      if (o[x] === 0) continue;
      const k = y * w + x;
      const g = (px[k * 4] * 0.3 + px[k * 4 + 1] * 0.59 + px[k * 4 + 2] * 0.11) / 255;
      const v = Math.min(1, Math.max(0, (a[x] * g + b[x]) * 0.7 + q[x] * 0.3));
      const t = Math.min(1, Math.max(0, (v - 0.2) / 0.6)) * Math.min(1, o[x] * 2);
      out[k] = Math.round(Math.max(i[x], t * t * (3 - 2 * t)) * 255);
    }
  }
  return out;
}
