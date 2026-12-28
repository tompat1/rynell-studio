// Small mask helpers. A mask is a Uint8Array of 0/1 with a width and height.

export const sigmoid = (x) => 1 / (1 + Math.exp(-x));

export const area = (m) => {
  let n = 0;
  for (let i = 0; i < m.length; i++) n += m[i];
  return n;
};

export const overlap = (a, b) => {
  let n = 0;
  for (let i = 0; i < a.length; i++) n += a[i] & b[i];
  return n;
};

export const iou = (a, b) => {
  let and = 0;
  let or = 0;
  for (let i = 0; i < a.length; i++) {
    and += a[i] & b[i];
    or += a[i] | b[i];
  }
  return or ? and / or : 0;
};

export function bounds(m, w, h) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!m[y * w + x]) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Bilinear sample of region (sx, sy, sw, sh) of a float map into a w × h map. */
export function resample(src, srcW, srcH, sx, sy, sw, sh, w, h) {
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const fy = Math.min(srcH - 1, Math.max(0, sy + ((y + 0.5) * sh) / h - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(srcH - 1, y0 + 1);
    const ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(srcW - 1, Math.max(0, sx + ((x + 0.5) * sw) / w - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(srcW - 1, x0 + 1);
      const tx = fx - x0;
      out[y * w + x] =
        (src[y0 * srcW + x0] * (1 - tx) + src[y0 * srcW + x1] * tx) * (1 - ty) +
        (src[y1 * srcW + x0] * (1 - tx) + src[y1 * srcW + x1] * tx) * ty;
    }
  }
  return out;
}

export const threshold = (f, t) => {
  const m = new Uint8Array(f.length);
  for (let i = 0; i < f.length; i++) m[i] = f[i] > t ? 1 : 0;
  return m;
};

/** Mean over a (2r+1)² window, clamped to the map's edges. */
export function boxMean(src, w, h, r) {
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  for (let y = 0; y < h; y++) {
    let sum = 0;
    let n = 0;
    const row = y * w;
    for (let x = 0; x < Math.min(r, w); x++) { sum += src[row + x]; n++; }
    for (let x = 0; x < w; x++) {
      if (x + r < w) { sum += src[row + x + r]; n++; }
      if (x - r - 1 >= 0) { sum -= src[row + x - r - 1]; n--; }
      tmp[row + x] = sum / n;
    }
  }
  const sums = new Float64Array(w);
  let n = 0;
  for (let y = 0; y < Math.min(r, h); y++) { for (let x = 0; x < w; x++) sums[x] += tmp[y * w + x]; n++; }
  for (let y = 0; y < h; y++) {
    if (y + r < h) { for (let x = 0; x < w; x++) sums[x] += tmp[(y + r) * w + x]; n++; }
    if (y - r - 1 >= 0) { for (let x = 0; x < w; x++) sums[x] -= tmp[(y - r - 1) * w + x]; n--; }
    for (let x = 0; x < w; x++) out[y * w + x] = sums[x] / n;
  }
  return out;
}

export const dilate = (m, w, h, r) => threshold(boxMean(Float32Array.from(m), w, h, r), 1e-6);

/** The same as `resample` of the whole map, one row at a time: gives a function from y to that row. */
export function rows(src, srcW, srcH, w, h) {
  const out = new Float32Array(w);
  const at = Float32Array.from({ length: w }, (_, x) => Math.min(srcW - 1, Math.max(0, ((x + 0.5) * srcW) / w - 0.5)));
  return (y) => {
    const fy = Math.min(srcH - 1, Math.max(0, ((y + 0.5) * srcH) / h - 0.5));
    const y0 = Math.floor(fy) * srcW;
    const y1 = Math.min(srcH - 1, Math.floor(fy) + 1) * srcW;
    const ty = fy - Math.floor(fy);
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor(at[x]);
      const x1 = Math.min(srcW - 1, x0 + 1);
      const tx = at[x] - x0;
      out[x] = (src[y0 + x0] * (1 - tx) + src[y0 + x1] * tx) * (1 - ty) + (src[y1 + x0] * (1 - tx) + src[y1 + x1] * tx) * ty;
    }
    return out;
  };
}

/** Snaps a soft mask to the edges of a grey guide image (He et al., guided filter). */
export function guidedFilter(guide, p, w, h, r, eps) {
  const { a, b } = guided(guide, p, w, h, r, eps);
  return a.map((v, i) => v * guide[i] + b[i]);
}
/** What the filter found, before it is used: the mask is a × guide + b, also for a sharper guide. */
export function guided(guide, p, w, h, r, eps) {
  const mul = (a, b) => a.map((v, i) => v * b[i]);
  const mI = boxMean(guide, w, h, r);
  const mP = boxMean(p, w, h, r);
  const cII = boxMean(mul(guide, guide), w, h, r);
  const cIP = boxMean(mul(guide, p), w, h, r);
  const a = new Float32Array(p.length);
  const b = new Float32Array(p.length);
  for (let i = 0; i < p.length; i++) {
    a[i] = (cIP[i] - mI[i] * mP[i]) / (cII[i] - mI[i] * mI[i] + eps);
    b[i] = mP[i] - a[i] * mI[i];
  }
  return { a: boxMean(a, w, h, r), b: boxMean(b, w, h, r) };
}

/** Drops islands smaller than `share` of the largest one. */
export function dropIslands(m, w, h, share = 0.06) {
  const id = new Int32Array(m.length);
  const sizes = [0];
  const stack = [];
  for (let s = 0; s < m.length; s++) {
    if (!m[s] || id[s]) continue;
    const n = sizes.length;
    let size = 0;
    id[s] = n;
    stack.push(s);
    while (stack.length) {
      const i = stack.pop();
      size++;
      const x = i % w;
      if (x > 0 && m[i - 1] && !id[i - 1]) { id[i - 1] = n; stack.push(i - 1); }
      if (x < w - 1 && m[i + 1] && !id[i + 1]) { id[i + 1] = n; stack.push(i + 1); }
      if (i >= w && m[i - w] && !id[i - w]) { id[i - w] = n; stack.push(i - w); }
      if (i + w < m.length && m[i + w] && !id[i + w]) { id[i + w] = n; stack.push(i + w); }
    }
    sizes.push(size);
  }
  const min = Math.max(...sizes) * share;
  return m.map((v, i) => (v && sizes[id[i]] >= min ? 1 : 0));
}

/** Fills holes smaller than `share` of the mask. Bigger ones, like a mug's handle, stay open. */
export function fillSpecks(m, w, h, share) {
  const holes = m.map((v) => 1 - v);
  const max = area(m) * share;
  const out = m.slice();
  const seen = new Uint8Array(m.length);
  for (let s = 0; s < m.length; s++) {
    if (!holes[s] || seen[s]) continue;
    const part = [s];
    let open = false;
    seen[s] = 1;
    for (let k = 0; k < part.length; k++) {
      const i = part[k];
      const x = i % w;
      if (x === 0 || x === w - 1 || i < w || i + w >= m.length) open = true;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j >= 0 && j < m.length && holes[j] && !seen[j]) { seen[j] = 1; part.push(j); }
      }
    }
    if (!open && part.length <= max) for (const i of part) out[i] = 1;
  }
  return out;
}

/** `count` points well inside the mask and far from each other. */
export function interiorPoints(m, w, h, count) {
  // Depth: city-block distance to the nearest pixel outside the mask (or the frame).
  const d = new Float32Array(m.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (m[i]) d[i] = 1 + Math.min(x ? d[i - 1] : 0, y ? d[i - w] : 0);
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const i = y * w + x;
    if (m[i]) d[i] = Math.min(d[i], 1 + (x < w - 1 ? d[i + 1] : 0), 1 + (y < h - 1 ? d[i + w] : 0));
  }
  const pts = [];
  while (pts.length < count) {
    let best = -1;
    let bestScore = 0;
    for (let i = 0; i < d.length; i++) {
      if (!d[i]) continue;
      let far = 1;
      if (pts.length) {
        far = Infinity;
        for (const p of pts) far = Math.min(far, Math.hypot((i % w) - p.x, Math.floor(i / w) - p.y));
      }
      const score = pts.length ? far * Math.sqrt(d[i]) : d[i];
      if (score > bestScore) { bestScore = score; best = i; }
    }
    if (best < 0) break;
    pts.push({ x: best % w, y: Math.floor(best / w) });
  }
  return pts;
}
