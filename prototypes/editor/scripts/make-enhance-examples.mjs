// Makes the pictures for Enhance: photos that are spoiled on purpose for the batch page to try, and the
// before-and-after pictures of the manual, with the enhance code itself. Needs the workbench (npm run dev).
// Usage: node scripts/make-enhance-examples.mjs
import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';

const src = path.resolve(import.meta.dirname, '../../../src');
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
page.on('pageerror', (e) => { throw e; });
await page.goto('http://localhost:5199/');
await page.waitForFunction(() => window.editor?.state().ready);
const made = await page.evaluate(async (from) => {
  const { enhance, measure } = await import(`${from}/editor/enhance.js`);
  const open = async (file) => createImageBitmap(await (await fetch(`${from}/assets/${file}`)).blob());
  const canvas = (w, h) => { const c = new OffscreenCanvas(w, h).getContext('2d'); c.imageSmoothingQuality = 'high'; return c; };
  const save = async ({ canvas: c }, quality) => {
    const blob = await c.convertToBlob({ type: 'image/webp', quality });
    return new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(blob); });
  };
  /** A worse version of a photo: `filter`, and the light in another colour. */
  const spoil = (image, filter, tint) => {
    const c = canvas(image.width, image.height);
    c.filter = filter; c.drawImage(image, 0, 0); c.filter = 'none';
    if (tint) { c.globalCompositeOperation = 'multiply'; c.fillStyle = tint; c.fillRect(0, 0, image.width, image.height); }
    return c.canvas;
  };
  const [van, person, cap, board, hoodie] = await Promise.all(['campaigns/campaign_06.webp', 'thomas-coffee-800.webp', 'merch/cap_merch_tangerine_02.webp', 'campaigns/campaign_05.webp', 'campaigns/campaign_04.webp'].map(open));
  const bad = {
    van: spoil(van, 'brightness(.42)'),
    portrait: spoil(person, 'contrast(.55) brightness(1.05) saturate(.75)'),
    cap: spoil(cap, 'brightness(.72)', 'rgb(255,226,176)'),
    board: spoil(board, 'brightness(.5) contrast(.8)'),
    hoodie: spoil(hoodie, 'blur(1.1px) contrast(.75)')
  };
  const all = {};
  for (const [name, image] of [['van-dark', bad.van], ['portrait-dull', bad.portrait], ['cap-yellow', bad.cap]]) {
    const k = Math.min(1, 1100 / Math.max(image.width, image.height));
    const c = canvas(Math.round(image.width * k), Math.round(image.height * k)); c.drawImage(image, 0, 0, c.canvas.width, c.canvas.height);
    all[`enhance/${name}`] = await save(c, 0.86);
  }
  // Before on the left, after on the right, with a slanted line between them.
  for (const [name, image, size, y] of [['van', bad.van, 640, 0.6], ['portrait', bad.portrait, 400, 0.15], ['cap', bad.cap, 400, 0.5], ['board', bad.board, 400, 0.35], ['hoodie', bad.hoodie, 400, 0.4]]) {
    const after = enhance(image, { recipe: measure(image), strength: 100 }, Math.min(image.width, image.height) / 1000, false);
    const side = Math.min(image.width, image.height); const at = [(image.width - side) / 2, (image.height - side) * y, side, side, 0, 0, size, size];
    const c = canvas(size, size); c.drawImage(image, ...at); c.save(); c.beginPath(); c.moveTo(size * 0.56, 0); c.lineTo(size, 0); c.lineTo(size, size); c.lineTo(size * 0.44, size); c.clip(); c.drawImage(after, ...at); c.restore();
    c.strokeStyle = '#fff'; c.lineWidth = size / 130; c.beginPath(); c.moveTo(size * 0.56, 0); c.lineTo(size * 0.44, size); c.stroke();
    all[`manual/enhance-${name}`] = await save(c, 0.86);
  }
  return all;
}, `/@fs${src}`);
for (const [name, data] of Object.entries(made)) await fs.writeFile(path.join(src, `assets/${name}.webp`), Buffer.from(data, 'base64'));
console.log(Object.keys(made).length, 'pictures');
await browser.close();
