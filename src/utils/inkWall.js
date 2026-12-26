// Ink that flies out of a point and sticks to a canvas. Used by the 404 page.
const COLORS = ['#FF6A00', '#FF6A00', '#0A6CFF', '#0A6CFF', '#FFFFFF', '#FFB400'];
const FLIGHT_MS = 420;
const MAX_MARKS = 420;

const rand = (min, max) => min + Math.random() * (max - min);
const easeOut = (t) => 1 - (1 - t) ** 4;

const drawDrop = (ctx, m, t) => {
  const k = easeOut(t);
  // Long tail in flight, short one once it has landed.
  const tail = m.r * (m.tail + (1 - k) * 9);
  ctx.save();
  ctx.translate(m.x0 + (m.x - m.x0) * k, m.y0 + (m.y - m.y0) * k);
  ctx.rotate(m.angle);
  ctx.beginPath();
  ctx.moveTo(-tail, 0);
  ctx.quadraticCurveTo(-m.r * 0.6, -m.r * 0.75, 0, -m.r);
  ctx.arc(0, 0, m.r, -Math.PI / 2, Math.PI / 2);
  ctx.quadraticCurveTo(-m.r * 0.6, m.r * 0.75, -tail, 0);
  ctx.fill();
  ctx.restore();
};

// A patch of halftone: dots on a grid, smaller toward the edge.
const drawHalftone = (ctx, m, t) => {
  const step = 9;
  const reach = m.r * easeOut(t);
  for (let y = -m.r; y <= m.r; y += step) {
    for (let x = -m.r; x <= m.r; x += step) {
      const d = Math.hypot(x, y);
      const r = (1 - d / m.r) * 4.4;
      if (d > reach || r < 0.5) continue;
      ctx.beginPath();
      ctx.arc(m.x + x, m.y + y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
};

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ keepClear: () => DOMRect[], still: () => boolean }} options keepClear: boxes no ink
 *   may land in (the text), in viewport coordinates; still: true draws without the flight.
 */
export function createInkWall(canvas, { keepClear, still }) {
  const ctx = canvas.getContext('2d');
  let marks = [];
  let frame = 0;
  let width = 0;
  let height = 0;

  const draw = (now) => {
    frame = 0;
    ctx.clearRect(0, 0, width, height);
    let flying = false;
    marks.forEach((m) => {
      const t = Math.min(1, Math.max(0, (now - m.born) / FLIGHT_MS));
      if (t < 1) flying = true;
      ctx.fillStyle = m.color;
      (m.halftone ? drawHalftone : drawDrop)(ctx, m, t);
    });
    if (flying) frame = requestAnimationFrame(draw);
  };
  const redraw = () => { if (!frame) frame = requestAnimationFrame(draw); };

  const resize = () => {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h || (w === width && h === height)) return;
    // Marks keep their place relative to the wall when the window changes size.
    if (width) marks.forEach((m) => { m.x *= w / width; m.y *= h / height; });
    width = w;
    height = h;
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    redraw();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  return {
    /** Throw ink from a point given in viewport coordinates. */
    splash(clientX, clientY) {
      const box = canvas.getBoundingClientRect();
      const x0 = clientX - box.left;
      const y0 = clientY - box.top;
      const clear = keepClear().map((r) => ({
        left: r.left - box.left, right: r.right - box.left, top: r.top - box.top, bottom: r.bottom - box.top
      }));
      const blocked = (x, y, r) => clear.some((c) => x + r > c.left && x - r < c.right && y + r > c.top && y - r < c.bottom);
      const born = still() ? -Infinity : performance.now();
      const scale = Math.min(1, Math.max(0.55, width / 1300));
      const add = (halftone) => {
        for (let attempt = 0; attempt < 8; attempt++) {
          const angle = rand(0, Math.PI * 2);
          const reach = rand(0.3, 1.05);
          const x = x0 + Math.cos(angle) * reach * width * 0.52;
          const y = y0 + Math.sin(angle) * reach * height * 0.62;
          const r = halftone ? rand(38, 80) * scale : (Math.random() < 0.22 ? rand(12, 26) : rand(2.5, 9)) * scale;
          const padding = halftone ? r : r * 2;
          if (x < 0 || y < 0 || x > width || y > height || blocked(x, y, padding)) continue;
          marks.push({
            x, y, x0, y0, r, halftone, born, tail: rand(1.2, 4),
            angle: Math.atan2(y - y0, x - x0), color: COLORS[Math.floor(Math.random() * COLORS.length)]
          });
          return;
        }
      };
      add(true);
      add(true);
      for (let i = 0; i < 44; i++) add(false);
      if (marks.length > MAX_MARKS) marks = marks.slice(-MAX_MARKS);
      redraw();
    },
    destroy() {
      observer.disconnect();
      cancelAnimationFrame(frame);
    }
  };
}
