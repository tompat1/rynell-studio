// Post templates: designs that lay themselves out in any shape, in the colours and fonts of a brand
// kit (brand.js). What comes out are ordinary layers. A photo is never cut: it is the lowest layer, and
// what is drawn over it has a hole or an edge, so it can still be moved and resized.
import { contrast, getsLost } from './brand.js';
import { STYLE, drawText } from './text.js';

const SIDE = { left: 0, center: 0.5, right: 1 };

function shape(c, colour, points) {
  c.fillStyle = colour;
  c.beginPath();
  for (const [x, y] of points) c.lineTo(x, y);
  c.closePath();
  c.fill();
}
/** Rows of dots that shrink away from a corner (`x`, `y`: 0 or 1). `reach`: how far they go. */
function dots(c, w, h, colour, { x = 1, y = 1, reach, step }) {
  c.fillStyle = colour;
  c.beginPath();
  for (let row = 0; row * step * 0.5 < h + step; row++) {
    for (let px = row % 2 ? step / 2 : 0; px < w + step; px += step) {
      const py = row * step * 0.5;
      const r = step * 0.42 * (1 - Math.hypot(px - x * w, py - y * h) / reach);
      if (r < step * 0.03) continue;
      c.moveTo(px + r, py);
      c.arc(px, py, r, 0, 7);
    }
  }
  c.fill();
}
const star = (x, y, r, points, inner, turn = -Math.PI / 2) => Array.from({ length: points * 2 }, (_, i) => {
  const a = turn + (i * Math.PI) / points;
  const long = i % 2 ? r * inner : r;
  return [x + Math.cos(a) * long, y + Math.sin(a) * long];
});

/** Everything a design needs to lay itself out. */
function plan({ kit, w: W, h: H, lead, words, photo }) {
  const { colours } = kit;
  const s = Math.min(W, H) * 0.75 + Math.max(W, H) * 0.25; // sizes go by this
  const m = Math.round(Math.min(W, H) * 0.07);
  const tall = H / W > 1.5;
  const canvas = new OffscreenCanvas(W, H);
  const ground = canvas.getContext('2d');
  const parts = [];
  const on = (colour) => {
    const [best] = [colours.light, colours.dark].sort((a, b) => contrast(b, colour) - contrast(a, colour));
    return contrast(best, colour) >= 3 ? best : ['#ffffff', '#000000'].sort((a, b) => contrast(b, colour) - contrast(a, colour))[0];
  };
  const p = {
    W, H, s, m, tall, wide: W / H > 1.3, colours, parts,
    // A story's top and bottom are under the buttons of the app.
    T: tall ? H * 0.13 : m, B: tall ? H * 0.84 : H - m, L: m, R: W - m,
    on,
    /** A colour for the big areas: the chosen one, or what this design likes. And one that pops on it. */
    surface(liked = 'main') {
      const bg = colours[lead || liked];
      const pop = [colours[lead && lead !== 'main' || liked !== 'main' ? 'main' : 'accent'], colours.accent, colours.main, on(bg)].find((c) => contrast(c, bg) > 1.35) ?? on(bg);
      // Dots: a tint, because two strong colours mixed look muddy.
      const plain = [colours.dark, colours.light].includes(bg);
      return { bg, pop, text: on(bg), dot: plain ? `${pop}66` : `${on(bg)}2b` };
    },
    ground(colour, draw) {
      ground.fillStyle = colour;
      ground.fillRect(0, 0, W, H);
      draw?.(ground);
    },
    photo(x, y, w, h) {
      const scale = Math.max(w / photo.bitmap.width, h / photo.bitmap.height);
      // A tall photo shows more of its top: that is where faces are.
      parts.push({ label: 'photo', bitmap: photo.bitmap, x: x + (w - photo.bitmap.width * scale) / 2, y: y + (h - photo.bitmap.height * scale) * 0.3, scale, slot: { x, y, w, h }, sample: Boolean(photo.sample) });
    },
    art(label, x, y, w, h, draw) {
      const c = new OffscreenCanvas(Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h))).getContext('2d');
      draw(c, c.canvas.width, c.canvas.height);
      parts.push({ label, bitmap: c.canvas.transferToImageBitmap(), x: Math.round(x), y: Math.round(y), scale: 1 });
    },
    /** A text as big as it can be in a box, but not over `max`. */
    text(role, colour, { x, y, w, h }, { align = 'left', v = 'top', max, font = 'heading', one = false }) {
      const first = words.first[role];
      const string = words.own[role] ?? first;
      const text = { ...STYLE, string, font: kit[font], align, colour, outline: 0, outlineColour: colours.dark, shadow: 0, shadowColour: colours.accent, size: max, room: { w, h, max, v, one } };
      const { bitmap, k, ax, ay, size, up, down } = drawText(text);
      const top = { top: y, middle: y + (h - up - down) / 2, bottom: y + h - up - down }[v];
      parts.push({ label: string.split('\n')[0].slice(0, 24), bitmap, x: x + w * SIDE[align] - ax / k, y: top + up - ay / k, scale: 1 / k, text: { ...text, size, k, ax, ay, up, down }, role, first });
    },
    /** The logo, or the name without one. `under`: the colour behind it, or null for a photo. */
    logo(under, { x, y, w, h }, align = 'left') {
      const { logo } = kit;
      const plate = logo ? getsLost(logo, under) : !under;
      const pad = plate ? h * 0.14 : 0;
      const behind = logo && !getsLost(logo, colours.light) ? colours.light : logo && !getsLost(logo, colours.dark) ? colours.dark : colours.light;
      if (!logo) {
        if (plate) p.art('name plate', x, y, w * 0.62, h, (c, a, b) => { c.fillStyle = behind; c.fillRect(0, 0, a, b); });
        p.text('brand', on(under ?? behind), plate ? { x: x + pad * 1.6, y: y + pad, w: w * 0.62 - pad * 3.2, h: h - pad * 2 } : { x, y, w, h }, { align: plate ? 'center' : align, v: 'middle', max: h * 0.62, one: true });
        return;
      }
      const k = Math.min((w - pad * 2) / logo.width, (h - pad * 2) / logo.height);
      const [lw, lh] = [logo.width * k + pad * 2, logo.height * k + pad * 2];
      p.art('logo', x + (w - lw) * SIDE[align], y + (h - lh) / 2, lw, lh, (c, a, b) => {
        if (plate) { c.fillStyle = behind; c.fillRect(0, 0, a, b); }
        c.imageSmoothingQuality = 'high';
        c.drawImage(logo, pad, pad, a - pad * 2, b - pad * 2);
      });
    },
    /** The logo on the left and the web address on the right. Returns where it starts. */
    foot(under, x, w) {
      const h = s * 0.085;
      const y = p.B - h;
      p.logo(under, { x, y, w: w * 0.46, h });
      if (kit.handle) p.text('handle', on(under), { x: x + w * 0.5, y, w: w * 0.5, h }, { align: 'right', v: 'middle', max: s * 0.034, font: 'body', one: true });
      return y - s * 0.035;
    }
  };
  return { p, canvas };
}

export const TEMPLATES = [
  {
    id: 'headline', name: 'Headline', photo: true, free: true, words: { title: 'Big news is here', sub: 'Say a little more about it in one line' },
    draw(p) {
      const { W, H, s, L, R, B, T, colours, wide } = p;
      const ink = contrast(colours.dark, '#ffffff') > 8 ? colours.dark : '#000000';
      const pop = [colours.main, colours.accent].find((c) => contrast(c, ink) > 3) ?? '#ffffff';
      p.ground(ink);
      p.photo(0, 0, W, H);
      p.art('shade', 0, H * 0.3, W, H * 0.7, (c, w, h) => {
        const g = c.createLinearGradient(0, 0, 0, h);
        for (const [at, a] of [[0, '00'], [0.35, '80'], [0.7, 'd9'], [1, 'f2']]) g.addColorStop(at, ink + a);
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
      });
      p.logo(null, { x: L, y: T, w: s * 0.4, h: s * 0.12 });
      const w = wide ? W * 0.64 : R - L;
      const sub = B - s * 0.09;
      p.art('line', L, sub - s * 0.04, s * 0.16, s * 0.014, (c, a, b) => { c.fillStyle = pop; c.fillRect(0, 0, a, b); });
      p.text('title', p.on(ink), { x: L, y: sub - s * 0.075 - H * 0.36, w, h: H * 0.36 }, { v: 'bottom', max: s * 0.2 });
      p.text('sub', p.on(ink), { x: L, y: sub, w, h: s * 0.09 }, { max: s * 0.042, font: 'body' });
    }
  },
  {
    id: 'split', name: 'Split', photo: true, words: { title: 'Meet the people behind it', sub: 'A short line about what you do' },
    draw(p) {
      const { W, H, s, L, R, T, wide } = p;
      const { bg, pop, text } = p.surface();
      p.ground(bg);
      if (wide) p.photo(W * 0.47, 0, W * 0.53, H);
      else p.photo(0, 0, W, H * 0.52);
      p.art('panel', 0, wide ? 0 : H * 0.4, wide ? W * 0.62 : W, wide ? H : H * 0.6, (c, w, h) => {
        const line = s * 0.02;
        const edge = wide ? (d) => [[0, 0], [w * 0.95 + d, 0], [w * 0.78 + d, h], [0, h]] : (d) => [[0, h * 0.17 - d], [w, h * 0.03 - d], [w, h], [0, h]];
        shape(c, pop, edge(line));
        shape(c, bg, edge(0));
      });
      const w = wide ? W * 0.44 - L : R - L;
      const foot = p.foot(bg, L, w);
      const sub = foot - s * 0.085;
      const top = wide ? T : H * 0.535;
      p.text('title', text, { x: L, y: top, w, h: sub - s * 0.04 - top }, { v: 'bottom', max: s * 0.17 });
      p.text('sub', text, { x: L, y: sub, w, h: s * 0.075 }, { max: s * 0.036, font: 'body' });
    }
  },
  {
    id: 'sale', name: 'Sale', photo: true, words: { badge: '30% off', title: 'Weekend sale', sub: 'Ends on Sunday at midnight' },
    draw(p) {
      const { W, H, s, L, R, B, T, tall, colours } = p;
      const { bg, pop, text } = p.surface();
      p.ground(bg);
      const y = H * (tall ? 0.62 : 0.68);
      p.photo(0, 0, W, y + H * 0.05);
      p.art('band', 0, y - H * 0.03, W, H - y + H * 0.03, (c, w, h) => {
        shape(c, colours.dark, [[0, H * 0.055], [w, 0], [w, h], [0, h]]);
        shape(c, bg, [[0, H * 0.075], [w, H * 0.02], [w, h], [0, h]]);
      });
      const r = s * (tall ? 0.23 : 0.19);
      p.art('burst', R - r * 2, T, r * 2.1, r * 2.1, (c) => {
        shape(c, colours.dark, star(r * 1.07, r * 1.07, r, 16, 0.8));
        shape(c, pop, star(r, r, r, 16, 0.8));
      });
      p.text('badge', p.on(pop), { x: R - r * 1.65, y: T + r * 0.45, w: r * 1.3, h: r * 1.1 }, { align: 'center', v: 'middle', max: r * 0.7 });
      p.logo(null, { x: L, y: T, w: s * 0.36, h: s * 0.12 });
      const sub = B - s * 0.055;
      p.text('title', text, { x: L, y: y + H * 0.065, w: R - L, h: sub - s * 0.03 - y - H * 0.065 }, { v: 'middle', max: s * 0.26 });
      p.text('sub', text, { x: L, y: sub, w: R - L, h: s * 0.055 }, { max: s * 0.042, font: 'body' });
    }
  },
  {
    id: 'quote', name: 'Quote', photo: false, free: true, words: { mark: '“', title: 'Write something here that people want to share', sub: 'Name, company' },
    draw(p) {
      const { W, H, s, L, R, T } = p;
      const { bg, pop, text, dot } = p.surface();
      p.ground(bg, (c) => dots(c, W, H, dot, { x: 1, y: 0, reach: s * 0.85, step: s * 0.038 }));
      const foot = p.foot(bg, L, R - L);
      const sub = foot - s * 0.075;
      p.text('mark', pop, { x: L, y: T, w: s * 0.3, h: s * 0.4 }, { max: s * 0.42 });
      p.text('title', text, { x: L, y: T + s * 0.2, w: R - L, h: sub - s * 0.05 - T - s * 0.2 }, { v: 'middle', max: s * 0.16 });
      p.text('sub', text, { x: L, y: sub, w: R - L, h: s * 0.05 }, { max: s * 0.04, font: 'body' });
    }
  },
  {
    id: 'product', name: 'Product', photo: true, words: { badge: '€49', title: 'New in the shop', sub: 'What it is, and why people like it' },
    draw(p) {
      const { W, H, s, m, L, R, T, tall, wide } = p;
      const { bg, pop, text } = p.surface('light');
      const hole = wide ? { x: W * 0.5, y: m, w: W * 0.5 - m, h: H - m * 2 } : { x: L, y: T, w: R - L, h: H * (tall ? 0.46 : 0.52) };
      const d = s * 0.022;
      p.ground(bg);
      p.photo(hole.x, hole.y, hole.w, hole.h);
      p.art('frame', 0, 0, W, H, (c, w, h) => {
        c.fillStyle = bg;
        c.fillRect(0, 0, w, h);
        c.fillStyle = pop;
        c.fillRect(hole.x + d, hole.y + d, hole.w, hole.h);
        c.clearRect(hole.x, hole.y, hole.w, hole.h);
      });
      const w = wide ? hole.x - m * 2 : R - L;
      const pill = { w: s * 0.24, h: s * 0.11 };
      const top = wide ? T : hole.y + hole.h + s * 0.055;
      const foot = p.foot(bg, L, w);
      const sub = foot - s * (wide ? 0.09 : 0.055);
      const at = wide ? { x: L, y: top } : { x: R - pill.w, y: top };
      p.art('price tag', at.x, at.y, pill.w, pill.h, (c, a, b) => { c.fillStyle = pop; c.fillRect(0, 0, a, b); });
      p.text('badge', p.on(pop), { x: at.x + pill.w * 0.08, y: at.y + pill.h * 0.14, w: pill.w * 0.84, h: pill.h * 0.72 }, { align: 'center', v: 'middle', max: pill.h * 0.85 });
      const title = wide ? top + pill.h + s * 0.03 : top;
      p.text('title', text, { x: L, y: title, w: wide ? w : w - pill.w - s * 0.04, h: sub - s * 0.035 - title }, { v: wide ? 'bottom' : 'middle', max: s * 0.16 });
      p.text('sub', text, { x: L, y: sub, w, h: s * (wide ? 0.08 : 0.05) }, { max: s * 0.036, font: 'body' });
    }
  },
  {
    id: 'event', name: 'Event', photo: true, words: { badge: '12\nJune', title: 'Open house', sub: '18:00, the address goes here' },
    draw(p) {
      const { W, H, s, L, R, T, wide } = p;
      const { bg, pop, text, dot } = p.surface('dark');
      p.ground(bg);
      const cut = wide ? W * 0.46 : H * 0.53;
      if (wide) p.photo(cut, 0, W - cut, H);
      else p.photo(0, 0, W, cut);
      p.art('panel', 0, wide ? 0 : cut, wide ? cut : W, wide ? H : H - cut, (c, w, h) => {
        c.fillStyle = bg;
        c.fillRect(0, 0, w, h);
        dots(c, w, h, dot, { x: 0, y: 1, reach: s * 0.5, step: s * 0.034 });
      });
      const side = s * 0.24;
      const at = wide ? { x: cut - side * 0.6, y: T } : { x: L, y: cut - side * 0.4 };
      p.art('date block', at.x, at.y, side, side, (c, a, b) => { c.fillStyle = pop; c.fillRect(0, 0, a, b); });
      p.text('badge', p.on(pop), { x: at.x + side * 0.1, y: at.y + side * 0.13, w: side * 0.8, h: side * 0.74 }, { align: 'center', v: 'middle', max: side * 0.42 });
      const w = wide ? cut - L * 2 : R - L;
      const foot = p.foot(bg, L, w);
      const sub = foot - s * 0.06;
      const title = wide ? { x: L, y: T + side + s * 0.03, w } : { x: L + side + s * 0.045, y: cut + s * 0.045, w: w - side - s * 0.045 };
      p.text('title', text, { ...title, h: sub - s * 0.04 - title.y }, { v: wide ? 'bottom' : 'top', max: s * 0.2 });
      p.text('sub', text, { x: L, y: sub, w, h: s * 0.055 }, { max: s * 0.04, font: 'body' });
    }
  },
  {
    id: 'tips', name: 'Tips', photo: false, words: { badge: '5', title: 'Things I wish I knew when I started', sub: 'Swipe to see them all' },
    draw(p) {
      const { W, H, s, L, R, T, wide } = p;
      const { bg, pop, text, dot } = p.surface('light');
      p.ground(bg, (c) => dots(c, W, H, dot, { x: 1, y: 0, reach: s * 0.95, step: s * 0.038 }));
      const side = s * (wide ? 0.36 : 0.32);
      const foot = p.foot(bg, L, R - L);
      const d = s * 0.022;
      p.art('number block', L, T, side + d, side + d, (c) => {
        c.fillStyle = text;
        c.fillRect(d, d, side, side);
        c.fillStyle = pop;
        c.fillRect(0, 0, side, side);
      });
      p.text('badge', p.on(pop), { x: L + side * 0.1, y: T + side * 0.13, w: side * 0.8, h: side * 0.74 }, { align: 'center', v: 'middle', max: side });
      const sub = foot - s * 0.075;
      const title = wide ? { x: L + side + s * 0.07, y: T, w: R - L - side - s * 0.07 } : { x: L, y: T + side + s * 0.06, w: R - L };
      p.text('title', text, { ...title, h: sub - s * 0.04 - title.y }, { v: wide ? 'middle' : 'top', max: s * 0.19 });
      p.text('sub', text, { x: title.x, y: sub, w: title.w, h: s * 0.055 }, { max: s * 0.042, font: 'body' });
    }
  },
  {
    id: 'review', name: 'Review', photo: true, words: { title: 'They were on time, on budget and a joy to work with', sub: 'Name, company' },
    draw(p) {
      const { W, H, s, m, L, R, T, wide } = p;
      const { bg, pop, text, dot } = p.surface();
      const r = wide ? H * 0.27 : s * 0.17;
      const at = wide ? { x: m + r, y: H * 0.42 } : { x: W / 2, y: T + r };
      p.ground(bg);
      p.photo(at.x - r, at.y - r, r * 2, r * 2);
      p.art('frame', 0, 0, W, H, (c, w, h) => {
        c.fillStyle = bg;
        c.fillRect(0, 0, w, h);
        dots(c, w, h, dot, { x: 0, y: 0, reach: s * 0.75, step: s * 0.036 });
        c.fillStyle = pop;
        c.beginPath();
        c.arc(at.x, at.y, r * 1.08, 0, 7);
        c.fill();
        c.globalCompositeOperation = 'destination-out';
        c.beginPath();
        c.arc(at.x, at.y, r, 0, 7);
        c.fill();
      });
      const x = wide ? at.x + r + s * 0.08 : L;
      const w = R - x;
      const size = s * 0.06;
      const row = size * 5.6;
      const top = wide ? T : at.y + r + s * 0.055;
      p.art('stars', wide ? x : (W - row) / 2, top, row, size, (c) => {
        for (let i = 0; i < 5; i++) shape(c, pop, star(size * (0.5 + i * 1.15), size * 0.53, size * 0.5, 5, 0.42));
      });
      const foot = p.foot(bg, L, R - L);
      const sub = foot - s * 0.065;
      const align = wide ? 'left' : 'center';
      p.text('title', text, { x, y: top + size + s * 0.04, w, h: sub - s * 0.05 - top - size - s * 0.04 }, { align, v: 'middle', max: s * 0.13 });
      p.text('sub', text, { x, y: sub, w, h: s * 0.05 }, { align, max: s * 0.04, font: 'body' });
    }
  }
];

/**
 * Lays a template out. `lead`: the brand colour for the big areas, or '' for what suits the design.
 * `own`: words that someone wrote, by role. `photo`: { bitmap, sample }.
 * Returns { background, parts }: a canvas, and the layers from bottom to top.
 */
export function layOut(template, { kit, w, h, lead = '', own = {}, photo }) {
  const first = { ...template.words, brand: kit.name || 'Your brand', handle: kit.handle };
  const { p, canvas } = plan({ kit, w, h, lead, photo, words: { first, own } });
  template.draw(p);
  return { background: canvas, parts: p.parts };
}

/** Draws a template on a canvas of any size, for the small pictures. */
export function sketch(c, template, options) {
  const { width: w, height: h } = c.canvas;
  const { background, parts } = layOut(template, { ...options, w, h });
  c.imageSmoothingQuality = 'high';
  c.drawImage(background, 0, 0);
  for (const { bitmap, x, y, scale } of parts) {
    c.drawImage(bitmap, x, y, bitmap.width * scale, bitmap.height * scale);
    if (bitmap !== options.photo?.bitmap) bitmap.close();
  }
}
