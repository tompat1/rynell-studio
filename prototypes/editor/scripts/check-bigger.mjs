// Bigger and sharper: the size, the free first one, Pro, stopping, see-through parts. Needs files/realesr.onnx.
// Usage: EDITOR_URL=http://localhost:4173/photo-editor node scripts/check-bigger.mjs <out folder>
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const out = process.argv[2];
const ctx = await chromium.launchPersistentContext(path.join(out, '.profile'), { channel: 'chrome', headless: true, viewport: { width: 1400, height: 900 }, args: ['--enable-unsafe-webgpu'] });
const page = await ctx.newPage();
page.setDefaultTimeout(40000);
const problems = [];
page.on('pageerror', (e) => problems.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') problems.push(`${m.text()} ${m.location().url}`); });
page.on('dialog', (d) => d.accept());
await ctx.route(/\/api\/send/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
await ctx.route(/\/api\/credits/, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"left":30,"each":30,"renews":"1 January"}' }));
const url = process.env.EDITOR_URL || 'http://localhost:5199/';
if (/localhost/.test(url)) await ctx.route(/storage\.rynell\.org.*realesr\.onnx/, async (r) => r.fulfill({ status: 200, contentType: 'application/octet-stream', headers: { 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin' }, body: await fs.readFile(new URL('../files/realesr.onnx', import.meta.url)) }));
const ok = (t) => console.log('ok', t);
const shot = (n) => page.screenshot({ path: path.join(out, `bigger-${n}.png`) });
const pro = (on) => page.evaluate((yes) => {
  const v = yes ? JSON.stringify({ key: 'test', instanceId: 'test', activatedAt: Date.now(), checkedAt: Date.now() }) : null;
  if (yes) localStorage.setItem('rynell_pro_v1', v); else localStorage.removeItem('rynell_pro_v1');
  dispatchEvent(new StorageEvent('storage', { key: 'rynell_pro_v1', newValue: v }));
}, on);
const open = async () => { await page.click('#save'); await page.click('#bigger-open'); await page.waitForFunction(() => !document.getElementById('bigger-go').disabled || !document.getElementById('bigger-done').hidden); };
const ready = () => page.waitForSelector('#bigger-done:not([hidden])');
const save = async () => { const [d] = await Promise.all([page.waitForEvent('download'), page.click('#bigger-save')]); const file = path.join(out, `bigger-${d.suggestedFilename()}`); await d.saveAs(file); return { name: d.suggestedFilename(), file }; };
/** Size, how much the picture has moved in colour from the original, how sharp it is, and its corner. */
const measure = async (file) => page.evaluate(async (b64) => {
  const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
  const { doc } = window.editor.state();
  const at = (draw, w, h) => { const c = new OffscreenCanvas(w, h).getContext('2d'); c.imageSmoothingQuality = 'high'; draw(c, w, h); return c.getImageData(0, 0, w, h).data; };
  const one = new OffscreenCanvas(doc.w, doc.h); window.editor.paint(one.getContext('2d'));
  const [a, b] = [bmp, one].map((i) => at((c, w, h) => c.drawImage(i, 0, 0, w, h), 200, 200));
  let off = 0; for (let i = 0; i < a.length; i++) off += Math.abs(a[i] - b[i]);
  const edge = (i) => { const d = at((c, w, h) => c.drawImage(i, 0, 0, w, h), bmp.width, bmp.height); let s = 0; for (let k = 0; k < d.length - 4; k += 4) s += Math.abs(d[k + 1] - d[k + 5]); return s / (d.length / 4); };
  return { w: bmp.width, h: bmp.height, off: off / a.length, sharper: edge(bmp) / edge(one), corner: [...at((c) => c.drawImage(bmp, 0, 0), 1, 1)] };
}, (await fs.readFile(file)).toString('base64'));
try {
  await page.goto(url); await page.waitForFunction(() => window.editor?.state().ready);
  const site = !/5199/.test(url); // the workbench has everything unlocked
  await page.evaluate(async () => { localStorage.removeItem('editor-bigger-tried'); const c = await caches.open('editor-files-v1'); for (const k of await c.keys()) if (/realesr/.test(k.url)) await c.delete(k); }); await page.reload(); await page.waitForFunction(() => window.editor?.state().ready);
  if (site) await pro(false);
  await page.click('#samples button:nth-child(4)'); await page.waitForTimeout(500);
  const size = await page.evaluate(() => { const { doc } = window.editor.state(); return [doc.w, doc.h]; });
  await open(); await shot('start'); assert.match(await page.textContent('#bigger-go'), /Download \d+ MB/); ok('asks before the download');
  let t = Date.now(); await page.click('#bigger-go'); await ready(); console.log(`${size.join(' x ')} to 2x: ${Date.now() - t} ms, with the download and set-up`); await page.waitForTimeout(100); await shot('done');
  let s = await save(); let m = await measure(s.file); console.log(s.name, m);
  assert.deepEqual([m.w, m.h], size.map((v) => v * 2)); assert.ok(m.off < 4); assert.ok(m.sharper > 1.05); assert.match(s.name, /-2x\.png$/); ok('twice as big, sharper, in the same colours');
  await open(); if (site) assert.match(await page.textContent('#bigger-free'), /You have saved/);
  await page.click('[data-size="4"]'); t = Date.now(); await page.click('#bigger-go'); await ready(); console.log('4x:', Date.now() - t, 'ms');
  if (site) {
    await page.click('#bigger-save'); await page.waitForSelector('#bigger-hint .pro-hint'); await page.locator('#bigger-hint').scrollIntoViewIfNeeded(); await shot('locked'); ok('the first is free, the second asks for Pro');
    await page.click('#bigger-hint button'); await page.waitForSelector('.pro-dialog-backdrop'); assert.equal(await page.isVisible('#bigger-box'), false); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    await pro(true); await page.waitForFunction(() => document.querySelector('.editor').classList.contains('is-pro'));
    await open(); assert.ok(await page.isVisible('#bigger-done')); ok('after unlocking Pro the picture is still there');
  }
  s = await save(); m = await measure(s.file); console.log(s.name, m); assert.deepEqual([m.w, m.h], size.map((v) => v * 4)); ok('four times as big');
  await open(); await page.click('[data-size="1"]'); await page.click('#bigger-go'); await ready(); s = await save(); m = await measure(s.file); console.log(s.name, m); assert.deepEqual([m.w, m.h], size); ok('the same size');

  // An odd size with a see-through part, and stopping halfway.
  const odd = await page.evaluate(async () => { const c = new OffscreenCanvas(1501, 1103); const g = c.getContext('2d'); g.fillStyle = '#e33'; g.beginPath(); g.arc(750, 550, 400, 0, 7); g.fill(); const b = await c.convertToBlob(); return new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(b); }); });
  await page.setInputFiles('#file', { name: 'round.png', mimeType: 'image/png', buffer: Buffer.from(odd, 'base64') }); await page.waitForFunction(() => window.editor.state().doc.w === 1501);
  await open(); await page.click('#bigger-go'); await page.waitForFunction(() => document.getElementById('bigger-bar').value > 0); await page.click('#bigger-stop'); assert.ok(await page.isVisible('#bigger-go')); assert.match(await page.textContent('#bigger-note'), /Stopped/); ok('stop');
  await page.click('#bigger-go'); await ready(); s = await save(); m = await measure(s.file); assert.deepEqual([m.w, m.h], [3002, 2206]); assert.equal(m.corner[3], 0); assert.ok(m.off < 3, `off ${m.off}`);
  const rim = await page.evaluate(async (b64) => { const b = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob()); const c = new OffscreenCanvas(b.width, b.height).getContext('2d'); c.drawImage(b, 0, 0); const d = c.getImageData(0, 1100, b.width, 1).data; let low = 255; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 120) low = Math.min(low, d[i]); return low; }, (await fs.readFile(s.file)).toString('base64'));
  assert.ok(rim > 205, `dark rim ${rim}`); ok('see-through parts stay that, without a dark rim');
  await open(); await page.click('[data-size="1"]'); await page.click('#bigger-go'); await ready(); s = await save(); m = await measure(s.file); assert.deepEqual([m.w, m.h], [1501, 1103]); assert.ok(m.off < 3); ok('an odd size, made sharper');

  // A big photo.
  const van = (await fs.readFile(new URL('../../../src/assets/campaigns/campaign_06.webp', import.meta.url))).toString('base64');
  const big = await page.evaluate(async (d) => { const i = await createImageBitmap(await (await fetch(`data:image/webp;base64,${d}`)).blob()); const c = new OffscreenCanvas(2000, 2500); c.getContext('2d').drawImage(i, 0, 0, 2000, 2500); const b = await c.convertToBlob({ type: 'image/jpeg', quality: 0.9 }); return new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(b); }); }, van);
  await page.setInputFiles('#file', { name: 'big.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(big, 'base64') }); await page.waitForFunction(() => window.editor.state().doc.w === 2000);
  await open(); assert.ok(await page.isDisabled('[data-size="4"]')); t = Date.now(); await page.click('#bigger-go'); await ready(); console.log('5 to 20 megapixels:', Date.now() - t, 'ms'); await page.waitForTimeout(150); await shot('big'); await page.click('#bigger-close');
  assert.deepEqual(problems, []); ok('no errors');
} catch (err) { console.log(await page.textContent('#bigger-note').catch(() => ''), problems); await shot('failed').catch(() => {}); throw err; }
await ctx.close();
