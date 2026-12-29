// The shapes of the Select tool: outlines as lists of points in photo pixels, and the magnetic lasso.

/** A circle or oval in a box. So many corners that it is round in the biggest photo. */
export const oval = ({ x, y, w, h }) => Array.from({ length: 360 }, (_, i) => {
  const t = (i * Math.PI) / 180;
  return { x: x + (w / 2) * (1 + Math.cos(t)), y: y + (h / 2) * (1 + Math.sin(t)) };
});
export const corners = ({ x, y, w, h }) => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];

/** The box around points. */
export function boxOf(points) {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of points) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** How much an outline goes around. */
export function areaOf(points) {
  let sum = 0;
  points.forEach((p, i) => { const q = points[(i + 1) % points.length]; sum += p.x * q.y - q.x * p.y; });
  return Math.abs(sum) / 2;
}

/** The outline as something to draw or to test points with. */
export function pathOf(points, closed = true) {
  const path = new Path2D();
  points.forEach((p, i) => (i ? path.lineTo(p.x, p.y) : path.moveTo(p.x, p.y)));
  if (closed) path.closePath();
  return path;
}

/** Takes the staircase out of a line that was found from pixel to pixel. */
export function smooth(points) {
  const n = points.length;
  if (n < 12) return points;
  let now = points;
  for (let round = 0; round < 2; round++) {
    const was = now;
    now = was.map((_, i) => {
      let x = 0;
      let y = 0;
      for (let k = -2; k <= 2; k++) { const p = was[(i + k + n) % n]; x += p.x; y += p.y; }
      return { x: x / 5, y: y / 5 };
    });
  }
  return now;
}

// --- the magnetic lasso -----------------------------------------------------------------------------
// "Intelligent scissors": from the last fixed point, the cheapest way to every spot around it, where a
// step along a clear edge costs little. The line to the mouse is then only a matter of walking back.
const R = 140; // how far a window reaches from its middle, in its own pixels
const SIDE = R * 2 + 1;
const FLAT = 40; // what a step costs where there is no edge at all; along the clearest it costs 1

/** How clear the edge is at each pixel, 0 to 1. */
function edges(px) {
  const n = SIDE * SIDE;
  const out = new Float32Array(n);
  const soft = new Float32Array(n);
  for (let k = 0; k < 3; k++) {
    for (let y = 1; y < SIDE - 1; y++) for (let x = 1; x < SIDE - 1; x++) {
      const i = y * SIDE + x;
      const at = (j) => px[j * 4 + k];
      soft[i] = (at(i) * 4 + (at(i - 1) + at(i + 1) + at(i - SIDE) + at(i + SIDE)) * 2 + at(i - SIDE - 1) + at(i - SIDE + 1) + at(i + SIDE - 1) + at(i + SIDE + 1)) / 16;
    }
    for (let y = 2; y < SIDE - 2; y++) for (let x = 2; x < SIDE - 2; x++) {
      const i = y * SIDE + x;
      const [a, b, c, d, e, f, g, h] = [soft[i - SIDE - 1], soft[i - SIDE], soft[i - SIDE + 1], soft[i - 1], soft[i + 1], soft[i + SIDE - 1], soft[i + SIDE], soft[i + SIDE + 1]];
      out[i] = Math.max(out[i], Math.hypot(c + 2 * e + h - a - 2 * d - f, f + 2 * g + h - a - 2 * b - c));
    }
  }
  // Outside the picture there is nothing, and its border isn't an edge.
  for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) {
    const i = y * SIDE + x;
    if (x < 2 || y < 2 || x >= SIDE - 2 || y >= SIDE - 2 || [i, i - 2, i + 2, i - SIDE * 2, i + SIDE * 2].some((j) => px[j * 4 + 3] < 255)) out[i] = 0;
  }
  // Clear compared with the rest of what is near. In a dull spot, noise doesn't count as clear.
  const top = Math.max(60, Float32Array.from(out).sort()[Math.floor(n * 0.97)]);
  return out.map((v) => Math.min(1, v / top));
}

/**
 * The cheapest way from the middle to pixel `goal`: for each pixel, the one before it. `trail`: where the
 * mouse went. More than `reach` from it, a step costs more, so a stronger edge further off can't take over.
 */
function ways(edge, goal, trail, reach) {
  const n = edge.length;
  const cost = new Float32Array(n); // filled in where it is needed
  const best = new Float32Array(n).fill(Infinity);
  const from = new Int32Array(n).fill(-1);
  const costOf = (j) => {
    if (cost[j]) return cost[j];
    const x = j % SIDE;
    const y = (j - x) / SIDE;
    let far = Infinity;
    for (let k = 1; k < trail.length; k++) far = Math.min(far, toSegment(x, y, trail[k - 1], trail[k]));
    cost[j] = 1 + (FLAT - 1) * (1 - edge[j]) ** 2 + Math.max(0, Math.sqrt(far) - reach) * 4;
    return cost[j];
  };
  const steps = [[-1, 1], [1, 1], [-SIDE, 1], [SIDE, 1], [-SIDE - 1, Math.SQRT2], [-SIDE + 1, Math.SQRT2], [SIDE - 1, Math.SQRT2], [SIDE + 1, Math.SQRT2]];
  // A queue in rounds: everything of about the same cost waits in the same list.
  const lists = [[R * SIDE + R]];
  best[R * SIDE + R] = 0;
  for (let c = 0; c < lists.length && c <= best[goal]; c++) {
    for (let k = 0; k < (lists[c]?.length ?? 0); k++) {
      const i = lists[c][k];
      if (Math.floor(best[i]) !== c) continue; // a cheaper way was found since
      const x = i % SIDE;
      const y = (i - x) / SIDE;
      if (x < 1 || y < 1 || x > SIDE - 2 || y > SIDE - 2) continue;
      for (const [d, far] of steps) {
        const j = i + d;
        if (best[j] <= best[i]) continue;
        const sum = best[i] + costOf(j) * far;
        if (sum >= best[j]) continue;
        best[j] = sum;
        from[j] = i;
        (lists[Math.floor(sum)] ??= []).push(j);
      }
    }
    lists[c] = null;
  }
  return from;
}
/** The squared distance from a pixel to a piece of a line. */
function toSegment(x, y, a, b) {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return (x - a.x - dx * t) ** 2 + (y - a.y - dy * t) ** 2;
}

/**
 * A line that clings to edges. `look()` gives { source, x, y, k }: the picture as it is seen, where its
 * corner is in the photo, and how many window pixels go in a photo pixel. `reach`: how far from the
 * mouse it looks for an edge, in window pixels.
 */
export function createMagnet(look, first, reach) {
  const c = new OffscreenCanvas(SIDE, SIDE).getContext('2d', { willReadFrequently: true });
  let win; // around the last fixed point: { p, k, edge }
  let line = [first]; // fixed
  let live = []; // from there to the mouse
  let trail = [first]; // where the mouse went since then
  let nodes = [{ n: 1, click: true }]; // the fixed points: how long the line is there
  let loose = false; // nodes were released, and the mouse isn't back at the end of the line yet
  let releasedAt = null;

  function centre(p) {
    const { source, x, y, k } = look();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, SIDE, SIDE);
    c.imageSmoothingQuality = 'high';
    c.setTransform(k, 0, 0, k, R + 0.5 - (p.x - x) * k, R + 0.5 - (p.y - y) * k);
    c.drawImage(source, 0, 0);
    win = { p, k, edge: edges(c.getImageData(0, 0, SIDE, SIDE).data) };
    // The trail goes on from the place nearest to here.
    let near = 0;
    trail.forEach((q, i) => { if (Math.hypot(q.x - p.x, q.y - p.y) < Math.hypot(trail[near].x - p.x, trail[near].y - p.y)) near = i; });
    trail = [p, ...trail.slice(near + 1)];
  }
  const inWindow = (p) => ({ x: Math.round((p.x - win.p.x) * win.k) + R, y: Math.round((p.y - win.p.y) * win.k) + R });
  const inPhoto = (i) => ({ x: win.p.x + ((i % SIDE) - R) / win.k, y: win.p.y + (Math.floor(i / SIDE) - R) / win.k });
  /** The clearest edge near a pixel, the nearer the better. */
  function snap({ x, y }) {
    let best = y * SIDE + x;
    let most = 0.25;
    for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
      const far = Math.hypot(dx, dy) / reach;
      const [X, Y] = [x + dx, y + dy];
      if (far > 1 || X < 1 || Y < 1 || X > SIDE - 2 || Y > SIDE - 2) continue;
      const v = win.edge[Y * SIDE + X] * (1 - far * 0.5);
      if (v > most) { most = v; best = Y * SIDE + X; }
    }
    return best;
  }
  function way(i) {
    const from = ways(win.edge, i, (trail.length > 1 ? trail : [trail[0], inPhoto(i)]).map(inWindow), reach);
    const out = [];
    for (let j = i; j >= 0 && from[j] >= 0; j = from[j]) out.push(inPhoto(j));
    return out.reverse();
  }
  /** Makes points a fixed part of the line, with a node at the end. */
  function fix(points, click = false) {
    if (points.length) {
      line = [...line, ...points];
      nodes.push({ n: line.length, click });
      centre(line.at(-1));
    } else if (click && nodes.length > 1) nodes.at(-1).click = true;
    live = [];
  }
  /** Brings the line to p. What is far enough behind the mouse doesn't change any more. */
  function to(p, exact) {
    if (loose) {
      // Only a straight line to the mouse. Following an edge from here would bring back what was let go.
      if (gap(line.at(-1), p) > R * 0.5) { live = [p]; return; }
      if (releasedAt && gap(releasedAt, p) >= 4) loose = false;
    }
    if (gap(p, trail.at(-1)) > 3) trail.push(p);
    for (let n = 0; n < 60; n++) {
      const at = inWindow(p);
      const far = Math.hypot(at.x - R, at.y - R);
      if (far < R * 0.55) {
        live = way(exact ? at.y * SIDE + at.x : snap(at));
        if (live.length < R) return;
        fix(live.slice(0, Math.floor(live.length / 2)));
        continue;
      }
      // Too far for one window: part of the way there.
      const t = (R * 0.5) / far;
      const part = way(snap({ x: Math.round(R + (at.x - R) * t), y: Math.round(R + (at.y - R) * t) }));
      if (!part.length) return;
      fix(part.slice(0, Math.max(1, Math.ceil(part.length * 0.7))));
    }
  }
  centre(first);
  const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) * win.k;
  const placeOf = (node) => line[node.n - 1];
  /**
   * Where the line was before the mouse went back over it, as a number of points. Going back lays the
   * line on top of itself, and nobody wants that part. All of the line if it didn't go back.
   */
  function beforeTurning() {
    const all = [...line, ...live];
    const tip = all.at(-1);
    const near = reach * 0.6;
    for (let e = 0; e < all.length - 24; e++) {
      if (gap(all[e], tip) > near) continue;
      const half = Math.floor((e + all.length) / 2);
      const there = all.slice(e, half + 12);
      const back = Array.from({ length: 8 }, (_, i) => all[Math.min(all.length - 1, half + 12 + Math.floor(((all.length - half - 13) * i) / 7))]);
      if (back.every((q) => there.some((r) => gap(q, r) <= near))) return e + 1;
    }
    return all.length;
  }
  /** Which node goes next: the one closest to the mouse. While drawing that is the latest one. */
  function nextToGo(p) {
    const kept = loose ? line.length : beforeTurning();
    let last = nodes.length - 1;
    while (last > 0 && nodes[last].n > kept) last--;
    if (last < 1) return last;
    // Close to the start, the first nodes are near as well. The end of the line goes first.
    if (!loose || gap(placeOf(nodes[last]), p) < R * 0.6 || (releasedAt && gap(releasedAt, p) < 4)) return last;
    let best = last;
    for (let i = last - 1; i > 0; i--) if (gap(placeOf(nodes[i]), p) < gap(placeOf(nodes[best]), p) - 4) best = i;
    return best;
  }
  return {
    get points() { return [...line, ...live]; },
    /** The nodes: where they are, if they were clicked, and which one goes when `release` is called at p. */
    nodes(p) {
      const next = nextToGo(p);
      return nodes.map((node, i) => ({ ...placeOf(node), click: node.click, next: i > 0 && i === next }));
    },
    /** `held`: drawn with the button down. Then nobody can click, so going on makes the line cling again. */
    move(p, held) {
      const end = line.at(-1);
      if (held && loose && gap(end, p) > gap(end, releasedAt) + R * 0.2) loose = false;
      to(p, false);
    },
    /** A click: here the line stays. */
    pin(p) {
      loose = false;
      to(p, false);
      fix(live, true);
    },
    /**
     * Lets go of the node closest to p, and of the line after it. The line then hangs loose from the node
     * before. Again in the same place: one more node back. False if only the start is left.
     */
    release(p) {
      const i = nextToGo(p);
      if (nodes.length < 2) return false;
      nodes = nodes.slice(0, Math.max(1, i));
      line = line.slice(0, nodes.at(-1).n);
      trail = [line.at(-1)];
      centre(line.at(-1));
      loose = true;
      releasedAt = p;
      to(p, false);
      return true;
    },
    /** Back to where it began. Gives the whole outline. */
    close() {
      loose = false;
      fix(live);
      to(first, true);
      return smooth([...line, ...live]);
    }
  };
}
