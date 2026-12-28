// Makes the pictures of the quick manual under the Photo Editor, with the editor itself. Needs the workbench
// (npm run dev) and the models. Usage: node scripts/make-manual-examples.mjs <folder with .profile>
import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';

const assets = path.resolve(import.meta.dirname, '../../../src/assets');
const to = path.join(assets, 'manual');
const ctx = await chromium.launchPersistentContext(path.join(process.argv[2], '.profile'), { channel: 'chrome', headless: true, viewport: { width: 1400, height: 1000 }, args: ['--enable-unsafe-webgpu'] });
const page = await ctx.newPage();
page.setDefaultTimeout(40000);
page.on('pageerror', (e) => console.log(e.message));
page.on('dialog', (d) => d.accept());
await page.goto('http://localhost:5199/');
await page.waitForFunction(() => window.editor?.state().ready);

/** Saves the picture as it is now. `square`: cut to a square around x, y (0 to 1), `zoom` how close. */
const keep = async (name, size = 400, { square = true, x = 0.5, y = 0.5, zoom = 1, from = null } = {}) => {
  const data = await page.evaluate(async ([px, o]) => {
    const { doc } = window.editor.state();
    const f = o.from ?? doc.crop ?? { x: 0, y: 0, w: doc.w, h: doc.h };
    const c = new OffscreenCanvas(f.w, f.h); const g = c.getContext('2d'); g.translate(-f.x, -f.y); window.editor.paint(g);
    const s = o.square ? Math.min(f.w, f.h) / o.zoom : 0;
    const [w, h] = o.square ? [s, s] : [f.w, f.h];
    const k = px / Math.max(w, h);
    const out = new OffscreenCanvas(Math.round(w * k), Math.round(h * k)); const og = out.getContext('2d'); og.imageSmoothingQuality = 'high';
    const at = (all, part, room) => Math.min(all - room, Math.max(0, part * all - room / 2));
    og.drawImage(c, at(f.w, o.x, w), at(f.h, o.y, h), w, h, 0, 0, out.width, out.height);
    const blob = await out.convertToBlob({ type: 'image/webp', quality: 0.84 });
    return new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(blob); });
  }, [size, { square, x, y, zoom, from }]);
  await fs.writeFile(path.join(to, `${name}.webp`), Buffer.from(data, 'base64'));
};
/** Changes layers for one picture and puts them back. `change` gets { doc, layers, main }: main is the biggest layer. */
const once = async (change, name, size, how) => {
  await page.evaluate((code) => {
    const { doc, layers } = window.editor.state();
    window.before = { doc: { ...doc }, layers: layers.map((l) => ({ ...l })) };
    const main = [...layers].filter((l) => !l.text).sort((a, b) => b.bitmap.width * b.bitmap.height - a.bitmap.width * a.bitmap.height)[0];
    new Function('doc', 'layers', 'main', code)(doc, layers, main);
    window.editor.update();
  }, change);
  await keep(name, size, how);
  await page.evaluate(() => { const { doc, layers } = window.editor.state(); for (const k of ['look', 'style', 'crop']) doc[k] = window.before.doc[k]; for (const l of layers) Object.assign(l, window.before.layers.find((o) => o.id === l.id), { look: window.before.layers.find((o) => o.id === l.id)?.look, fx: window.before.layers.find((o) => o.id === l.id)?.fx }); window.editor.update(); });
};
const open = async (file) => { const old = await page.evaluate(() => window.editor.state().history.length); await page.setInputFiles('#file', path.join(assets, file)); await page.waitForFunction((n) => window.editor.state().doc && (n === 0 || window.editor.state().history.length === 0), old); await page.waitForTimeout(500); };

// The eight effects.
await open('styles/original.webp');
await keep('effect-none', 640);
for (const id of ['posterize', 'ink', 'cel', 'twotone', 'scanline', 'screen', 'sepia', 'halftone']) { await page.click(`[data-style=${id}]`); await keep(`effect-${id}`); }
await page.click('[data-style=""]');

// Layers.
await open('campaigns/campaign_06.webp');
const van = { x: 0.5, y: 0.52 };
await keep('move-photo', 640, van);
await page.selectOption('#filler', 'lama'); // the Calm fill, for a plain wall
await page.click('#get-pick');
const v = await page.locator('#view').boundingBox();
const at = (x, y) => [v.x + v.width * x, v.y + v.height * y];
await page.mouse.move(...at(0.01, 0.29)); await page.mouse.down(); await page.mouse.move(...at(0.99, 0.75), { steps: 4 }); await page.mouse.up();
await page.waitForFunction(() => window.editor.state().layers.length === 1 && !document.getElementById('undo').disabled);
await page.keyboard.press('v'); await page.waitForTimeout(400);
await page.screenshot({ path: path.join(process.argv[2], 'picked.png') });
// The van by itself, with nothing behind it.
const alone = await page.evaluate(async () => {
  const b = window.editor.state().layers[0].bitmap; const c = new OffscreenCanvas(400, 400); const k = 368 / Math.max(b.width, b.height); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
  g.drawImage(b, 200 - b.width * k / 2, 200 - b.height * k / 2, b.width * k, b.height * k);
  const blob = await c.convertToBlob({ type: 'image/webp', quality: 0.86 }); return new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(blob); });
});
await fs.writeFile(path.join(to, 'move-layer.webp'), Buffer.from(alone, 'base64'));
await once('for (const l of layers) l.visible = false;', 'move-gone', 400, van);
await once('main.scale *= .55; main.x += doc.w * .2; main.y += doc.h * .17;', 'move-moved', 400, van);
// The van twice: Add image takes any picture, so also one of your own.
await page.setInputFiles('#file-add', path.join(assets, 'lightning_bolt_sticker_vector.svg')); await page.waitForFunction(() => window.editor.state().layers.length === 2);
await once('const b = layers.at(-1); b.scale = doc.w * .34 / b.bitmap.width; b.x = doc.w * .06; b.y = doc.h * .14;', 'move-added', 400, van);
await page.keyboard.press('Meta+z'); await page.waitForFunction(() => window.editor.state().layers.length === 1);
// What Pro adds to a layer.
await once('doc.look = { id: "bw", strength: 100 }; main.fx = { kind: "sticker", colour: "#ffffff", size: 12 };', 'pro-colour', 640, van);
await once('main.fx = { kind: "sticker", colour: "#ffffff", size: 14 };', 'pro-sticker', 400, van);
await once('main.fx = { kind: "glow", colour: "#00e5ff", size: 30 }; doc.look = { id: "cool", strength: 100 };', 'pro-glow', 400, van);
await once('main.fx = { kind: "pop", colour: "#ff6a00", size: 26 };', 'pro-pop', 400, van);
await once('doc.look = { id: "duotone", strength: 100, tint: "#ff2d75" };', 'pro-look', 400, van);

// Text and shapes.
const write = async (words, x, y, size, set = {}) => {
  await page.keyboard.press('t'); const b = await page.locator('#view').boundingBox();
  await page.mouse.click(b.x + b.width * x, b.y + b.height * y); await page.waitForFunction(() => document.activeElement.id === 't-string');
  await page.keyboard.type(words);
  for (const [id, value] of Object.entries({ 't-size': size, ...set })) await page.evaluate(([i, val]) => { const e = document.getElementById(i); e.value = val; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, [id, String(value)]);
  await page.waitForTimeout(500); await page.keyboard.press('Escape');
};
await write('NEW VAN', 0.5, 0.16, 190, { 't-font': 'bangers', 't-colour': '#ff6a00', 't-outline': 8, 't-outline-colour': '#ffffff' });
await page.waitForTimeout(500); await keep('pro-font', 400, { x: 0.5, y: 0.3 });
await open('campaigns/campaign_05.webp');
const FREE = await page.evaluate(() => document.getElementById('t-font').options[0].value);
await write('BIG NEWS', 0.5, 0.86, 130, { 't-font': FREE, 't-colour': '#ffffff', 't-outline': 6, 't-outline-colour': '#000000', 't-shadow-colour': '#000000' });
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(process.argv[2], 'text.png') });
await keep('post-text', 640, { x: 0.5, y: 1 });
const { w, h } = await page.evaluate(() => { const { doc } = window.editor.state(); return { w: doc.w, h: doc.h }; });
const shape = (ratio) => { const cw = Math.min(w, h * ratio); const ch = cw / ratio; return { x: Math.round((w - cw) / 2), y: Math.round(h - ch), w: Math.round(cw), h: Math.round(ch) }; };
await keep('post-square', 400, { square: false, from: shape(1) });
await keep('post-portrait', 400, { square: false, from: shape(4 / 5) });
await keep('post-story', 400, { square: false, from: { ...shape(9 / 16) } });
await keep('post-wide', 400, { square: false, from: { ...shape(16 / 9), y: Math.round(h * 0.17) } });

// Before and after, straight from the window that makes it bigger.
await open('thomas-coffee-800.webp');
await page.click('#save'); await page.click('#bigger-open'); await page.waitForFunction(() => !document.getElementById('bigger-go').disabled);
await page.click('[data-size="4"]'); await page.click('#bigger-go'); await page.waitForSelector('#bigger-done:not([hidden])');
const b = await page.locator('#bigger-view').boundingBox();
for (let n = 0; n < 2; n++) { await page.mouse.move(b.x + 200, b.y + 20); await page.mouse.down(); for (let i = 0; i < 6; i++) await page.mouse.move(b.x + 200 + i * 20, b.y + 20 + i * 50); await page.mouse.up(); }
await page.waitForTimeout(300);
const seen = await page.evaluate(async () => { const v = document.getElementById('bigger-view'); const c = new OffscreenCanvas(400, 400); const s = v.height; c.getContext('2d').drawImage(v, (v.width - s) / 2, 0, s, s, 0, 0, 400, 400); const blob = await c.convertToBlob({ type: 'image/webp', quality: 0.86 }); return new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(blob); }); });
await fs.writeFile(path.join(to, 'pro-bigger.webp'), Buffer.from(seen, 'base64'));
await ctx.close();
console.log((await fs.readdir(to)).length, 'files');
