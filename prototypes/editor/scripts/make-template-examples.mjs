// Makes the template pictures of the manual under the Photo Editor, with the templates' own code.
// Needs the workbench (npm run dev). Usage: node scripts/make-template-examples.mjs
import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';

const src = path.resolve(import.meta.dirname, '../../../src');
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
page.on('pageerror', (e) => { throw e; });
await page.goto('http://localhost:5199/');
await page.waitForFunction(() => window.editor?.state().ready);
const svg = await fs.readFile(path.join(src, 'assets/brand/rynell-studio-symbol.svg'), 'utf8');
const made = await page.evaluate(async ([from, svg]) => {
  const { TEMPLATES, sketch } = await import(`${from}/editor/templates.js`);
  const { NO_BRAND, coloursOf, readLogo, readyFonts } = await import(`${from}/editor/brand.js`);
  const logo = await readLogo(new File([svg], 'logo.svg', { type: 'image/svg+xml' }));
  const kit = await readyFonts({ ...NO_BRAND, logo, name: 'Rynell Studio', handle: 'studio.rynell.org', colours: { ...NO_BRAND.colours, ...coloursOf(logo), dark: '#0a1e3f' } });
  await document.fonts.ready;
  const picture = async (file) => ({ bitmap: await createImageBitmap(await (await fetch(`${from}/assets/${file}`)).blob()) });
  const [van, person, merch, board] = await Promise.all(['campaigns/campaign_06.webp', 'thomas-coffee-800.webp', 'campaigns/campaign_04.webp', 'campaigns/campaign_05.webp'].map(picture));
  const photos = { headline: board, sale: merch, product: van, event: van, split: person, review: person, quote: van, tips: van };
  const save = async (c, size) => {
    const out = new OffscreenCanvas(size, size).getContext('2d'); out.imageSmoothingQuality = 'high'; out.drawImage(c, 0, 0, size, size);
    const blob = await out.canvas.convertToBlob({ type: 'image/webp', quality: 0.86 });
    return new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(blob); });
  };
  const all = {};
  for (const t of TEMPLATES) { const c = new OffscreenCanvas(1080, 1080).getContext('2d'); sketch(c, t, { kit, photo: photos[t.id] }); all[`template-${t.id}`] = await save(c.canvas, 400); }
  // The kit itself: the logo, the four colours and the fonts.
  const c = new OffscreenCanvas(1080, 1080).getContext('2d');
  c.fillStyle = kit.colours.light; c.fillRect(0, 0, 1080, 1080);
  const k = Math.min(420 / logo.width, 400 / logo.height); c.imageSmoothingQuality = 'high'; c.drawImage(logo, 90, 80, logo.width * k, logo.height * k);
  c.fillStyle = kit.colours.dark; c.font = "400 210px 'Bebas Neue'"; c.fillText('Aa Bb', 560, 250); c.font = "500 74px Inter"; c.fillText('Aa Bb Cc 123', 560, 400);
  Object.values(kit.colours).forEach((v, i) => { c.fillStyle = v; c.fillRect(90 + i * 230, 560, 210, 330); c.lineWidth = 6; c.strokeStyle = kit.colours.dark; c.strokeRect(90 + i * 230, 560, 210, 330); });
  all['template-kit'] = await save(c.canvas, 640);
  return all;
}, [`/@fs${src}`, svg]);
for (const [name, data] of Object.entries(made)) await fs.writeFile(path.join(src, `assets/manual/${name}.webp`), Buffer.from(data, 'base64'));
console.log(Object.keys(made).length, 'pictures');
await browser.close();
