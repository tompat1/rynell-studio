// Makes the pictures that are built from the logo files in src/assets/brand: the pop-art sticker, the four
// frames of the GIF Maker's sample, the .ico and phone icons, and the home page's big picture (dark: from a PNG, light: drawn here).
// Usage: node scripts/make-brand.mjs <the dark picture.png>
import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';

const brand = path.resolve(import.meta.dirname, '../../../src/assets/brand');
const TOP = [[85, 0], [242, 0], [84, 147], [139, 147], [105, 187], [0, 187]];
const LOW = [[190, 77], [282, 77], [196, 283], [47, 283], [210, 120], [151, 120]];
const d = (p, dx = 0, dy = 0) => `M${p.map(([x, y]) => `${x + dx} ${y + dy}`).join('L')}Z`;
const n = (v) => Number(v.toFixed(1));

/** How deep inside the shape a point is; negative outside. */
const depth = (p, x, y) => {
  let inside = false; let near = Infinity;
  p.forEach(([ax, ay], i) => {
    const [bx, by] = p[(i + 1) % p.length];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
    near = Math.min(near, Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)));
  });
  return inside ? near : -near;
};
/** Halftone inside a shape, biggest along its middle. */
const dots = (p, colour, step, reach) => {
  let out = '';
  for (let row = 0, y = 0; y < 310; y += step / 2, row++) for (let x = (row % 2) * (step / 2); x < 310; x += step) {
    const deep = depth(p, x, y); const r = Math.min(step * 0.36, (deep / reach) * step * 0.4);
    if (r > 0.7 && deep > r + 5) out += `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0Z`;
  }
  return `<path fill="${colour}" d="${out}"/>`;
};
/** The side of a shape pushed `h` down. */
const side = (p, colour, h) => `<path fill="${colour}" d="${p.map(([ax, ay], i) => { const [bx, by] = p[(i + 1) % p.length]; const q = [[ax, ay], [bx, by], [bx, by + h], [ax, ay + h]]; const area = q.reduce((s, [x, y], k) => { const [u, v] = q[(k + 1) % 4]; return s + x * v - u * y; }, 0); return d(area < 0 ? q.reverse() : q); }).join('')}${d(p, 0, h)}"/>`;

const symbol = (step = 13, top = TOP, low = LOW, thick = 9) => `${side(top, '#A62E00', thick)}${side(low, '#0A4FD6', thick)}
  <path fill="#FE7424" d="${d(top)}"/>${dots(top, '#E8400A', step, 34)}
  <path fill="#64D0F9" d="${d(low)}"/>${dots(low, '#1C8CEB', step, 30)}`;
// In the sticker the edges and shadows eat into the gap, which should read as a white bolt:
// the two parts stand further apart than in the logo, and the gap itself stays clean.
const APART = [27, 21];
const LOW_APART = LOW.map(([x, y]) => [x + APART[0], y + APART[1]]);
const both = (dx, dy) => d(TOP, dx, dy) + d(LOW_APART, dx, dy);
const toward = ([ax, ay], [bx, by], t) => [n(ax + (bx - ax) * t), n(ay + (by - ay) * t)];
// Fills the gap, except its two ends: there the round outline does it better.
const GAP = d([toward(TOP[1], TOP[2], 0.5), TOP[2], TOP[3], TOP[4], toward(LOW_APART[3], LOW_APART[4], 0.5), LOW_APART[4], LOW_APART[5], LOW_APART[0]]);
const swept = [0, 2, 4, 6, 8].map((h) => both(0, h)).join('');
const sticker = `<path fill="#fff" stroke="#fff" stroke-width="46" stroke-linejoin="round" d="${swept}"/><path fill="#fff" d="${GAP}"/>
  <path fill="#0A1D36" stroke="#0A1D36" stroke-width="11" stroke-linejoin="round" d="${swept}"/>
  ${symbol(13, TOP, LOW_APART, 8)}`;
const svg = (box, body, w, h) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${box}">\n${body}\n</svg>\n`;
await fs.writeFile(path.join(brand, 'rynell-studio-sticker.svg'), svg('-24 -24 357 360', sticker, 1071, 1080));

// The sample GIF: the sticker grows, and rays of ink come out.
const RAYS = [8, 47, 83, 128, 172, 214, 259, 301, 338];
const beat = [[0.76, 0], [0.9, 0.55], [1, 1], [0.83, 0.3]];
for (const [i, [size, out]] of beat.entries()) {
  const rays = out ? RAYS.map((a, k) => { const from = 172 + (k % 2) * 8; const to = from + out * (k % 2 ? 40 : 58); const at = (r, s) => { const t = ((a + s) * Math.PI) / 180; return `${n(144 + r * Math.cos(t))} ${n(149 + r * Math.sin(t))}`; }; return `<path fill="${k % 2 ? '#FE7424' : '#1C8CEB'}" stroke="#0A1D36" stroke-width="4" stroke-linejoin="round" d="M${at(from, -5)}L${at(to, 0)}L${at(from, 5)}Z"/>`; }).join('') : '';
  await fs.writeFile(path.join(brand, `pulse-${i + 1}.svg`), svg('-106 -101 500 500', `${rays}<g transform="translate(144 149) scale(${size}) translate(-154.5 -156)">${sticker}</g>`, 1000, 1000));
}

// The light picture, laid out like the dark one.
const W = 1774; const H = 887;
const primary = await fs.readFile(path.join(brand, 'rynell-studio-primary.svg'), 'utf8');
const words = primary.match(/<path fill="#FFFFFF"[^>]* d="([^"]+)"/)[1];
const studio = primary.match(/<path fill="#0A1D36"[^>]* d="([^"]+)"/)[1];
let blue = ''; let orange = '';
for (let row = 0, y = 0; y < H + 14; y += 7, row++) for (let x = (row % 2) * 7; x < W + 14; x += 14) {
  const along = (x - 560 - (H - y) * 0.2) / 300; // a band from the bottom left to the top middle
  const b = Math.max(0, 1 - Math.abs(along - 0.55) / 0.62) * (0.45 + 0.55 * Math.abs(y / H - 0.42) * 2);
  const o = Math.max(0, 1 - Math.hypot((W - x) / 620, Math.min(y, H - y) / 640));
  const c = (r) => `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0Z`;
  if (o > 0.08) orange += c(o * 8.6); else if (b > 0.14) blue += c(b * 5);
}
const deepWords = Array.from({ length: 13 }, (_, i) => `<path fill="#0A4FD6" fill-rule="evenodd" d="${words}" transform="translate(974 ${559 - i}) scale(2.14 1.8)"/>`).join('');
const box = [[1012, 660], [1450, 660], [1410, 733], [965, 733]];
const light = svg(`0 0 ${W} ${H}`, `<rect width="${W}" height="${H}" fill="#fff"/><path fill="#5AA9FF" opacity=".7" d="${blue}"/><path fill="#FF8A3D" d="${orange}"/>
  <g transform="translate(1006 46) scale(1.68)"><g stroke-linejoin="round"><path fill="#fff" stroke="#fff" stroke-width="16" d="${d(TOP)}${d(LOW)}${d(TOP, 0, 9)}${d(LOW, 0, 9)}"/></g>${symbol(9)}</g>
  <path fill="#fff" stroke="#fff" stroke-width="12" stroke-linejoin="round" fill-rule="evenodd" d="${words}" transform="translate(974 552) scale(2.14 1.8)"/>
  ${deepWords}<path fill="#0A1D36" fill-rule="evenodd" d="${words}" transform="translate(974 546) scale(2.14 1.8)"/>
  <path fill="#fff" stroke="#fff" stroke-width="22" stroke-linejoin="round" d="${d(box, 0, 6)}"/>${side(box, '#0A4FD6', 13)}<path fill="#64D0F9" d="${d(box)}"/>
  <path fill="#0A1D36" fill-rule="evenodd" d="${studio}" transform="translate(1037 673) scale(1.86 1.5)"/>`, W, H);

const b = await chromium.launch({ channel: 'chrome' }); const page = await b.newPage();
const uri = async (f) => `data:image/png;base64,${(await fs.readFile(f)).toString('base64')}`;
for (const [name, src] of [['hero-dark', await uri(process.argv[2])], ['hero-light', `data:image/svg+xml;base64,${Buffer.from(light).toString('base64')}`]]) for (const w of [1774, 900]) {
  const data = await page.evaluate(async ([s, width]) => { const i = new Image(); i.src = s; await i.decode(); const c = new OffscreenCanvas(width, width / 2); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, width, width / 2); const blob = await c.convertToBlob({ type: 'image/webp', quality: 0.82 }); return new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(blob); }); }, [src, w]);
  await fs.writeFile(path.join(brand, `${name}-${w}.webp`), Buffer.from(data, 'base64'));
}

// The tab icon as .ico (16, 32 and 48 pixels) and as a picture for phone home screens, from favicon.svg.
const site = path.join(brand, '../../../public');
const icon = await fs.readFile(path.join(site, 'favicon.svg'), 'utf8');
const png = async (markup, size) => Buffer.from(await page.evaluate(async ([s, px]) => { const i = new Image(); i.src = s; await i.decode(); const c = document.createElement('canvas'); c.width = px; c.height = px; c.getContext('2d').drawImage(i, 0, 0, px, px); return c.toDataURL('image/png').split(',')[1]; }, [`data:image/svg+xml;base64,${Buffer.from(markup).toString('base64')}`, size]), 'base64');
const sizes = [16, 32, 48]; const icons = await Promise.all(sizes.map((s) => png(icon, s)));
const head = Buffer.alloc(6 + 16 * sizes.length); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
let at = head.length;
sizes.forEach((s, i) => { const o = 6 + 16 * i; head[o] = s; head[o + 1] = s; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(icons[i].length, o + 8); head.writeUInt32LE(at, o + 12); at += icons[i].length; });
await fs.writeFile(path.join(site, 'favicon.ico'), Buffer.concat([head, ...icons]));
await fs.writeFile(path.join(site, 'apple-touch-icon.png'), await png(icon.replace(' rx="4"', ''), 180)); // phones round the corners themselves
const sheet = await b.newPage({ viewport: { width: 1500, height: 900 } });
if (process.argv[3]) {
  const pics = await Promise.all(['rynell-studio-sticker', 'pulse-1', 'pulse-2', 'pulse-3', 'pulse-4', 'rynell-studio-primary-on-light'].map(async (f) => `<img style="height:240px;max-width:240px;object-fit:contain" src="data:image/svg+xml;base64,${(await fs.readFile(path.join(brand, `${f}.svg`))).toString('base64')}">`));
  await sheet.setContent(`<body style="margin:0;background:#9ab">${pics.join('')}<img style="width:1240px;display:block" src="data:image/svg+xml;base64,${Buffer.from(light).toString('base64')}">`); await sheet.waitForTimeout(500); await sheet.screenshot({ path: process.argv[3] });
}
await b.close();
