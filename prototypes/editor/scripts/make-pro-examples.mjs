// Makes the example pictures on /pro with the tools' own code, so they show what the tools really do.
// Usage: npx vite --port 4180 in the site's folder, then: node scripts/make-pro-examples.mjs [profile|gif|convert|vector]…
import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';

const to = path.resolve(import.meta.dirname, '../../../src/assets/pro');
const only = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome' });
const page = await b.newPage();
page.on('pageerror', (e) => console.log(e.message));
await page.goto('http://localhost:4180/refunds');
await page.evaluate(() => {
  const A = '/src/assets/';
  const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(`no ${src}`)); i.src = src; });
  const canvas = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const text = (blob) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(blob); });
  const webp = async (c, q = 0.84) => text(await new Promise((ok) => { c.toBlob(ok, 'image/webp', q); }));
  /** Draws an image so it covers a square; `x`, `y`: where to look, `zoom` how close. */
  const cover = (g, i, size, { x = 0.5, y = 0.5, zoom = 1 } = {}) => {
    const [w, h] = [i.naturalWidth || i.width, i.naturalHeight || i.height];
    const s = Math.min(w, h) / zoom;
    g.imageSmoothingQuality = 'high';
    g.drawImage(i, Math.min(w - s, Math.max(0, x * w - s / 2)), Math.min(h - s, Math.max(0, y * h - s / 2)), s, s, 0, 0, size, size);
  };
  window.kit = { A, load, canvas, text, webp, cover };
});

const make = {
  profile: () => page.evaluate(async () => {
    const { A, load, canvas, webp, text, cover } = window.kit;
    const F = await import('/src/pro/premiumFrames.jsx');
    const L = await import('/src/pro/photoLooks.js');
    const B = await import('/src/pro/banner.js');
    const G = await import('/src/pro/gifExtras.js');
    const { cutOutPerson } = await import('/src/utils/personSegmenter.js');
    await Promise.all(['studio', 'bangers', 'anton', 'bungee', 'archivo-black'].map(F.ensureBadgeFont));
    const src = `${A}studio_portrait.jpg`;
    const whole = await load(src);
    const cut = await load(await cutOutPerson(src));
    const at = { x: 0.62, y: 0.31, zoom: 1.16 };
    const draw = (g, size, { frame, words = '', one, two, ink = '#FFFFFF', font = 'studio', backdrop, look, phase = 0, base = null, tint }) => {
      const tone = (i, key) => (look ? L.applyPhotoLook(i, key, { look, tint: tint ?? one }) : i);
      if (backdrop) L.drawBackdrop(g, size, { backdrop, base, primary: one, secondary: two, drawPhoto: (c, s) => cover(c, whole, s, at) });
      cover(g, tone(backdrop ? cut : whole, backdrop ? 'cut' : 'whole'), size, at);
      if (!frame) return;
      g.save();
      const k = 1 - 0.03 * (1 - Math.cos(phase * Math.PI * 2)) / 2;
      g.translate(size / 2, size / 2); g.scale(k, k); g.translate(-size / 2, -size / 2);
      F.drawPremiumFrame(g, { frameStyle: frame, size, scale: size / 1000, arcWidth: 0.136 * size, fontSize: 0.056 * size, text: words, hasCopy: Boolean(words), arcColor: one, secondaryColor: two, textColor: ink, font: F.badgeFontSpec(font), phase, textAngle: 0 });
      g.restore();
    };
    const out = {};
    const shots = {
      halftone: { frame: 'halftone', words: '#DESIGNER', one: '#FF6A00', two: '#FFB400', font: 'bangers' },
      comic: { frame: 'comic', words: '#NOWHIRING', one: '#0A4FD6', two: '#FFB400', font: 'anton', backdrop: 'halftone', base: '#0A4FD6' },
      split: { frame: 'split', words: '#FREELANCE', one: '#FF2D75', two: '#0A1E3F', font: 'archivo-black' },
      bungee: { frame: 'neon', words: '#OPENTOWORK', one: '#39FF14', two: '#00E5FF', font: 'bungee' },
      spotlight: { backdrop: 'spotlight', one: '#FF6A00', two: '#FFB400', base: '#0A4FD6' },
      gradient: { backdrop: 'gradient', one: '#FF6A00', two: '#FF2D75' },
      duotone: { look: 'duotone', one: '#00E5FF', two: '#000000' },
      bw: { look: 'bw', frame: 'split', words: '#STUDIO', one: '#FF6A00', two: '#FFB400', ink: '#000000', font: 'anton' }
    };
    for (const [id, o] of Object.entries(shots)) { const c = canvas(1000); draw(c.getContext('2d'), 1000, o); const s = canvas(400); cover(s.getContext('2d'), c, 400); out[`profile-${id}.webp`] = await webp(s); }
    const frames = [];
    for (let i = 0; i < 12; i++) { const c = canvas(440); const g = c.getContext('2d'); draw(g, 440, { frame: 'neon', words: '#THOMAS', one: '#FF6A00', two: '#00E5FF', font: 'bangers', backdrop: 'halftone', base: '#0A1E3F', phase: i / 12 }); frames.push({ imageData: g.getImageData(0, 0, 440, 440), delayMs: 140 }); if (!i) out['profile-animated-still.webp'] = await webp(c); }
    out['profile-animated.webp'] = await text(await G.encodeAnimatedWebp(frames, { width: 440, height: 440, quality: 0.6 }));
    const c = canvas(1);
    B.drawBanner(c, { size: B.BANNER_SIZES[0], text: 'Design that hits', fontSpec: F.badgeFontSpec('bangers'), primary: '#FF6A00', secondary: '#00E5FF', textColor: '#FFFFFF', base: '#0A1E3F' });
    const s = canvas(1188, 297); s.getContext('2d').imageSmoothingQuality = 'high'; s.getContext('2d').drawImage(c, 0, 0, 1188, 297);
    out['profile-banner.webp'] = await webp(s);
    return out;
  }),

  gif: () => page.evaluate(async () => {
    const { A, load, canvas, webp, text, cover } = window.kit;
    const F = await import('/src/pro/premiumFrames.jsx');
    const L = await import('/src/pro/photoLooks.js');
    const C = await import('/src/pro/captions.js');
    const G = await import('/src/pro/gifExtras.js');
    await Promise.all(['studio', 'bangers', 'anton', 'bungee', 'archivo-black'].map(F.ensureBadgeFont));
    const out = {};
    const film = async (id, size, shots, { look, tint, caption, quality = 0.58 } = {}) => {
      const frames = [];
      for (const [n, { image, ms = 120, ...where }] of shots.entries()) {
        const c = canvas(size); const g = c.getContext('2d', { willReadFrequently: true });
        if (where.whole) g.drawImage(image, 0, 0, size, size); else cover(g, image, size, where);
        const px = g.getImageData(0, 0, size, size);
        if (look) { L.applyLookToImageData(px, { look, tint }); g.putImageData(px, 0, 0); }
        if (caption) C.drawCaption(g, size, size, typeof caption === 'function' ? caption(n) : caption);
        frames.push({ imageData: g.getImageData(0, 0, size, size), delayMs: ms });
        if (!n) out[`gif-${id}-still.webp`] = await webp(c);
      }
      out[`gif-${id}.webp`] = await text(await G.encodeAnimatedWebp(frames, { width: size, height: size, quality }));
    };
    const styles = await Promise.all(['original', 'game', 'manga', 'anime', 'cyber', 'eighties', 'sixties', 'soul', 'comic'].map((n) => load(`${A}styles/${n}.webp`)));
    await film('styles', 560, styles.map((image, n) => ({ image, ms: n ? 420 : 900 })), { caption: (n) => ({ text: n ? 'EIGHT STYLES' : 'ONE PHOTO', position: 'bottom', fontId: 'anton', styleId: n ? 'orange' : 'light' }), quality: 0.68 });
    const [van, board, merch, poster, coffee] = await Promise.all(['campaigns/campaign_06.webp', 'campaigns/campaign_05.webp', 'campaigns/campaign_04.webp', 'campaigns/campaign_02.webp', 'thomas-coffee-800.webp'].map((n) => load(A + n)));
    const N = 8;
    /** Goes from one view to another and back, softly. */
    const move = (image, a, z) => Array.from({ length: N }, (_, i) => { const t = (1 - Math.cos((i / N) * 2 * Math.PI)) / 2; const mix = (k) => a[k] + (z[k] - a[k]) * t; return { image, x: mix('x'), y: mix('y'), zoom: mix('zoom') }; });
    await film('bangers', 300, move(van, { x: 0.5, y: 0.5, zoom: 1 }, { x: 0.72, y: 0.5, zoom: 1.8 }), { caption: { text: 'WE DELIVER!', position: 'top', fontId: 'bangers', styleId: 'orange' } });
    await film('bungee', 300, move(board, { x: 0.5, y: 0.45, zoom: 1 }, { x: 0.45, y: 0.42, zoom: 1.35 }), { caption: { text: 'THINK BIG', position: 'bottom', fontId: 'bungee', styleId: 'light' } });
    await film('duotone', 300, move(van, { x: 0.2, y: 0.5, zoom: 1.5 }, { x: 0.8, y: 0.5, zoom: 1.5 }), { look: 'duotone', tint: '#FF6A00' });
    await film('bw', 300, move(coffee, { x: 0.5, y: 0.35, zoom: 1.1 }, { x: 0.45, y: 0.55, zoom: 1.9 }), { look: 'bw' });
    await film('punchy', 300, move(poster, { x: 0.5, y: 0.2, zoom: 1 }, { x: 0.5, y: 0.75, zoom: 1.1 }), { look: 'punchy' });
    await film('cool', 300, move(board, { x: 0.3, y: 0.3, zoom: 1.4 }, { x: 0.7, y: 0.4, zoom: 1.4 }), { look: 'cool' });
    await film('crop', 300, move(merch, { x: 0.3, y: 0.55, zoom: 2 }, { x: 0.65, y: 0.6, zoom: 2 }));
    // On nothing: WebP and APNG keep that.
    const pulse = await Promise.all([1, 2, 3, 4].map((n) => load(`${A}brand/pulse-${n}.svg`)));
    await film('clear', 300, [0, 1, 2, 3, 2, 1].map((n) => ({ image: pulse[n], whole: true, ms: 130 })), { quality: 0.8 });
    return out;
  }),

  convert: () => page.evaluate(async () => {
    const { A, load, canvas, webp } = window.kit;
    const X = await import('/src/pro/convertExtras.js');
    const van = await load(`${A}campaigns/campaign_06.webp`);
    const c = canvas(van.naturalWidth, van.naturalHeight); c.getContext('2d').drawImage(van, 0, 0);
    const png = await new Promise((ok) => { c.toBlob(ok, 'image/png'); });
    const url = URL.createObjectURL(png);
    const out = {}; const facts = { png: png.size, w: c.width, h: c.height };
    const small = async (id, blob, size = 400) => { const i = await load(URL.createObjectURL(blob)); const k = size / Math.max(i.naturalWidth, i.naturalHeight); const s = canvas(Math.round(i.naturalWidth * k), Math.round(i.naturalHeight * k)); s.getContext('2d').imageSmoothingQuality = 'high'; s.getContext('2d').drawImage(i, 0, 0, s.width, s.height); out[`convert-${id}.webp`] = await webp(s, 0.88); };
    await small('photo', png, 640);
    for (const [id, mime, kb] of [['jpg', 'image/jpeg', 500], ['webp', 'image/webp', 100], ['tiny', 'image/jpeg', 30]]) { const r = await X.encodeUnderSize(url, { mime, targetBytes: kb * 1000 }); facts[id] = [r.blob.size, r.width, r.height, r.quality]; await small(id, r.blob); }
    for (const [id, resize] of [['square', { mode: 'exact', width: 1080, height: 1080 }], ['wide', { mode: 'exact', width: 1200, height: 630 }], ['half', { mode: 'percent', percent: 50 }]]) { const r = await X.resizeImageFile(url, 'van.png', resize); facts[id] = [r.width, r.height]; await small(id, r.file); }
    const files = await Promise.all(['campaigns/campaign_04.webp', 'campaigns/campaign_01.webp'].map(async (n) => new File([await (await fetch(A + n)).blob()], n.split('/')[1], { type: 'image/webp' })));
    const pdf = await X.imagesToPdf(files, { pageSize: 'a4', margin: 'wide' });
    const blob = pdf.blob ?? pdf; const pages = await X.pdfToImages(new File([blob], 'posters.pdf', { type: 'application/pdf' }), { format: 'png', dpi: 150 });
    const list = pages.files ?? pages; facts.pages = list.length;
    for (const [n, p] of list.entries()) await small(`page${n + 1}`, p.blob ?? p);
    console.log(JSON.stringify(facts)); out.facts = JSON.stringify(facts);
    return out;
  }),

  vector: () => page.evaluate(async () => {
    const { A, load, canvas, webp } = window.kit;
    const T = await import('/src/utils/sharpTrace.js');
    const E = await import('/src/pro/svgExtras.js');
    const logo = await load(`${A}brand/rynell-studio-sticker.svg`);
    const [w, h] = [logo.naturalWidth, logo.naturalHeight];
    const c = canvas(w, h); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(logo, 0, 0);
    const flat = T.sharpPresets.find((p) => p.id === 'flat').settings;
    const svg = await T.sharpTraceDataUrl(c.toDataURL(), { ...flat, colors: 6 });
    const root = (s) => new DOMParser().parseFromString(s, 'image/svg+xml').documentElement;
    const count = {}; for (const p of root(svg).querySelectorAll('path')) { const f = p.getAttribute('fill'); count[f] = (count[f] ?? 0) + 1; }
    const out = {};
    const show = async (id, s, size, { x = 0, y = 0, part = 1, paper = '#fff' } = {}) => {
      const r = root(s); if (!r.getAttribute('viewBox')) r.setAttribute('viewBox', `0 0 ${r.getAttribute('width')} ${r.getAttribute('height')}`); const [, , vw, vh] = r.getAttribute('viewBox').split(/[ ,]+/).map(Number);
      const big = Math.max(vw, vh); const side = big * part; r.setAttribute('viewBox', `${x * vw - (part === 1 ? (big - vw) / 2 : 0)} ${y * vh - (part === 1 ? (big - vh) / 2 : 0)} ${side} ${side}`); r.setAttribute('width', size); r.setAttribute('height', size);
      const i = await load(URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(r)], { type: 'image/svg+xml' })));
      const o = canvas(size); const og = o.getContext('2d'); og.fillStyle = paper; og.fillRect(0, 0, size, size); og.drawImage(i, 0, 0, size, size); out[`vector-${id}.webp`] = await webp(o, 0.88);
    };
    await show('trace', svg, 640);
    // The same spot in the logo, as pixels and as a vector.
    const spot = { x: 0.445, y: 0.6, part: 0.1 };
    await show('close', svg, 400, spot);
    const o = canvas(400); const og = o.getContext('2d'); og.imageSmoothingEnabled = false; const side = w * spot.part; og.drawImage(c, spot.x * w, spot.y * h, side, side, 0, 0, 400, 400); out['vector-pixels.webp'] = await webp(o, 0.88);
    await show('outline', E.outlineSvg(svg, { width: 2, colour: 'black' }), 400);
    await show('lines', E.outlineSvg(svg, { width: 4, colour: 'layers' }), 400);
    const only = (fill) => { const r = root(svg); for (const p of [...r.querySelectorAll('path')]) if (p.getAttribute('fill') !== fill) p.remove(); return new XMLSerializer().serializeToString(r); };
    // The four that say most: not the white and the grey.
    const wanted = Object.keys(count).slice(1, 5);
    for (const [n, fill] of wanted.entries()) await show(`layer${n + 1}`, only(fill), 400);
    out.facts = JSON.stringify({ count, bytes: svg.length, smaller: E.optimizeSvg(svg).length ?? E.optimizeSvg(svg).svg?.length });
    return out;
  })
};
for (const [name, run] of Object.entries(make)) {
  if (only.length && !only.includes(name)) continue;
  const { facts, ...files } = await run();
  let sum = 0;
  for (const [file, data] of Object.entries(files)) { const bytes = Buffer.from(data, 'base64'); sum += bytes.length; await fs.writeFile(path.join(to, file), bytes); }
  console.log(name, Object.keys(files).length, 'files', Math.round(sum / 1000), 'kB', facts ?? '');
}
await b.close();
