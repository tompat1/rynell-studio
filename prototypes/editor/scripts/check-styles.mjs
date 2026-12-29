// Photo styles and redo. Needs the models. Usage: EDITOR_URL=http://localhost:4173/photo-editor node scripts/check-styles.mjs <out folder>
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
page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
page.on('dialog', (d) => d.accept());
await page.route(/\/api\/send/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
await page.route(/\/api\/credits/, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"left":30,"each":30,"renews":"1 January"}' }));
await page.addInitScript(() => { delete window.showSaveFilePicker; });
const ok = (t) => console.log('ok', t);
const shot = (n) => page.screenshot({ path: path.join(out, `styles-${n}.png`) });
const print = () => page.evaluate(async () => {
  const { doc } = window.editor.state();
  const c = new OffscreenCanvas(doc.w, doc.h).getContext('2d'); window.editor.paint(c);
  return [...new Uint8Array(await crypto.subtle.digest('SHA-1', c.getImageData(0, 0, doc.w, doc.h).data))].slice(0, 8).join('.');
});
const state = () => page.evaluate(() => { const s = window.editor.state(); return { steps: s.history.length, future: s.future, style: s.doc.style ?? null, layers: s.layers.map((l) => ({ id: l.id, look: l.look ?? null })) }; });
const undo = () => page.keyboard.press('Meta+z');
const redo = () => page.keyboard.press('Meta+Shift+z');
const idle = () => page.waitForFunction(() => !document.getElementById('undo').disabled);
const pro = (on) => page.evaluate((yes) => {
  const v = yes ? JSON.stringify({ key: 'test', instanceId: 'test', activatedAt: Date.now(), checkedAt: Date.now() }) : null;
  if (yes) localStorage.setItem('rynell_pro_v1', v); else localStorage.removeItem('rynell_pro_v1');
  dispatchEvent(new StorageEvent('storage', { key: 'rynell_pro_v1', newValue: v }));
}, on);
try {
  await page.goto(process.env.EDITOR_URL); await page.waitForFunction(() => window.editor?.state().ready); await pro(false);
  await page.click('#samples button:nth-child(4)'); await page.waitForTimeout(400);
  await page.waitForTimeout(1200);
  const pictures = await page.evaluate(() => new Set([...document.querySelectorAll('#styles-list canvas')].map((c) => c.toDataURL())).size);
  assert.equal(pictures, 9); await shot('previews'); ok('nine different previews of the photo itself');
  const plain = await print();
  assert.equal(await page.locator('#styles .ed-pro').count(), 0); // all of it without Pro
  const all = new Set([plain]);
  for (const id of ['posterize', 'ink', 'cel', 'twotone', 'scanline', 'screen', 'sepia', 'halftone']) { await page.click(`[data-style=${id}]`); all.add(await print()); await page.locator('#view').screenshot({ path: path.join(out, `styles-face-${id}.png`) }); }
  assert.equal(all.size, 9); assert.equal((await state()).steps, 8); assert.equal(await page.locator('.pro-hint').count(), 0); ok('eight styles on the whole picture, without Pro');
  const last = await print();
  await page.locator('#styles-strength').fill('40'); await page.locator('#styles-strength').dispatchEvent('change');
  const half = await print(); assert.ok(!all.has(half)); assert.equal((await state()).style.strength, 40); await undo(); assert.equal(await print(), last); ok('strength, as one step');
  await redo(); assert.equal(await print(), half); for (let i = 0; i < 9; i++) await undo(); assert.equal(await print(), plain); assert.ok(await page.isDisabled('#undo')); assert.equal((await state()).future, 9);
  await page.click('#redo'); await page.click('[data-style=screen]'); assert.equal((await state()).future, 0); assert.ok(await page.isDisabled('#redo')); ok('redo, and a new change ends it');
  await page.click('[data-style=""]'); assert.equal(await print(), plain);

  // With layers: redo also has to bring back what the engine cut out.
  await page.click('#close'); await page.waitForTimeout(300);
  await page.click('#samples button:nth-child(1)'); await page.waitForTimeout(400); await page.click('#get-yes');
  await page.waitForFunction(() => window.editor.state().summary?.total);
  const whole = await print();
  const v = await page.locator('#view').boundingBox(); const s = v.width / await page.evaluate(() => window.editor.state().doc.w);
  await page.keyboard.press('w'); await page.mouse.move(v.x + 590 * s, v.y + 480 * s); await page.mouse.down(); await page.mouse.move(v.x + 1060 * s, v.y + 885 * s, { steps: 4 }); await page.mouse.up();
  await page.waitForFunction(() => /Made a layer/.test(document.getElementById('status').textContent)); await idle();
  await page.keyboard.press('v'); await page.locator('#view').focus(); await page.keyboard.press('Delete'); const gone = await print(); assert.notEqual(gone, whole);
  const n = (await state()).steps; for (let i = 0; i < n; i++) await undo(); assert.equal(await print(), whole);
  for (let i = 0; i < n; i++) await redo(); assert.equal(await print(), gone); for (let i = 0; i < n; i++) await undo(); assert.equal(await print(), whole);
  for (let i = 0; i < n; i++) await redo(); await undo(); ok('redo of a pick and a delete, twice, is exact');
  // The engine's own picture must have been redone too: merging and picking there still works.
  await page.keyboard.press('Meta+Shift+E'); await page.waitForFunction(() => /one picture now/.test(document.getElementById('status').textContent)); await idle(); assert.equal((await state()).layers.length, 0); const flat = await print();
  await undo(); assert.ok((await state()).layers.length > 0); await redo(); assert.equal((await state()).layers.length, 0); assert.equal(await print(), flat); await undo(); ok('redo of merge all');

  // On one layer or the background.
  await page.evaluate(() => window.editor.setSelected([window.editor.state().layers.at(-1).id]));
  assert.equal(await page.getAttribute('#to-layers', 'aria-selected'), 'true'); await page.click('#to-design'); await page.click('[data-on=some]'); await page.waitForTimeout(900); await page.click('[data-style=halftone]');
  let now = await state(); assert.equal(now.style, null); assert.equal(now.layers.at(-1).look.id, 'halftone'); await shot('one-layer'); ok('a style on one layer');
  await page.click('#to-layers'); await page.locator('[data-key=bg-row]').click(); await page.click('#to-design'); await page.click('[data-style=twotone]'); assert.equal(await page.evaluate(() => window.editor.state().doc.look.id), 'twotone'); await shot('mixed');
  await page.click('[data-on=all]'); await page.click('[data-style=scanline]'); const mix = await print(); ok('and another on the background, and one over it all');
  await page.click('#save'); const [down] = await Promise.all([page.waitForEvent('download'), page.click('#project-save')]); const file = path.join(out, 'styles.rynell'); await down.saveAs(file);
  await page.waitForFunction(() => /^Project saved/.test(document.getElementById('status').textContent)); await page.setInputFiles('#file', file); await page.waitForFunction(() => /^Project opened/.test(document.getElementById('status').textContent)); assert.equal(await print(), mix); ok('kept in the project file');
  // The same project with the names the styles had until December 2026.
  const now2 = await fs.readFile(file); const size = now2.readUInt32LE(8);
  const json = Buffer.from(now2.subarray(12, 12 + size).toString().replace('"id":"scanline"', '"id":"eighties"').replace('"id":"twotone"', '"id":"cyber"').replace('"id":"halftone"', '"id":"comic"'));
  assert.ok(/eighties/.test(json) && /cyber/.test(json) && /comic/.test(json));
  const head = Buffer.from(now2.subarray(0, 12)); head.writeUInt32LE(json.length, 8);
  await page.evaluate(() => document.querySelector('[data-style=ink]').click()); assert.notEqual(await print(), mix); await page.setInputFiles('#file', { name: 'old.rynell', mimeType: 'application/octet-stream', buffer: Buffer.concat([head, json, now2.subarray(12 + size)]) });
  await page.waitForFunction(() => window.editor.state().doc?.style?.id === 'scanline'); assert.equal(await print(), mix); ok('a project with the old names opens the same');
  await page.click('#save'); await page.waitForFunction(() => !document.getElementById('pic-save').disabled); const [pic] = await Promise.all([page.waitForEvent('download'), page.click('#pic-save')]); await pic.saveAs(path.join(out, 'styles-saved.png'));

  // Speed on a 24 megapixel photo.
  const van = (await fs.readFile(new URL('../../../src/assets/campaigns/campaign_06.webp', import.meta.url))).toString('base64');
  const url = await page.evaluate(async (data) => {
    const img = await createImageBitmap(await (await fetch(`data:image/webp;base64,${data}`)).blob());
    const c = new OffscreenCanvas(4400, 5500); c.getContext('2d').drawImage(img, 0, 0, 4400, 5500);
    const blob = await c.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
    return new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob); });
  }, van);
  await page.setInputFiles('#file', { name: 'big.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(url.split(',')[1], 'base64') });
  await page.waitForFunction(() => window.editor.state().doc?.w === 4400);
  const ms = await page.evaluate(async () => { const t = {}; for (const id of ['ink', 'halftone']) { const at = performance.now(); document.querySelector(`[data-style=${id}]`).click(); const c = new OffscreenCanvas(1, 1).getContext('2d'); c.drawImage(document.getElementById('view'), 0, 0); c.getImageData(0, 0, 1, 1); t[id] = Math.round(performance.now() - at); } const at = performance.now(); window.editor.update(); t.again = Math.round(performance.now() - at); return t; });
  console.log('24 megapixels:', ms, 'ms'); assert.ok(ms.ink < 4000); await shot('big');
  assert.deepEqual(problems, []); ok('no errors');
} catch (err) { console.log(await page.textContent('#status').catch(() => ''), problems); await shot('failed').catch(() => {}); throw err; }
await ctx.close();
