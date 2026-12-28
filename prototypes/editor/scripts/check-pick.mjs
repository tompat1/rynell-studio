// One object as a layer without finding all of them, with half the download.
// Usage: EDITOR_URL=http://localhost:4173/photo-editor node scripts/check-pick.mjs <out folder>
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const out = process.argv[2];
const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'editor-pick-')); // nothing downloaded yet
const ctx = await chromium.launchPersistentContext(profile, { channel: 'chrome', headless: true, viewport: { width: 1400, height: 900 }, args: ['--enable-unsafe-webgpu'] });
await ctx.route(/\/api\/send/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' })); // tests aren't counted
const page = await ctx.newPage();
const problems = [];
const asked = [];
const fetched = new Set();
page.on('pageerror', (e) => problems.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
page.on('dialog', (d) => { asked.push(d.message()); d.accept(); });
ctx.on('request', (r) => { if (/\.(onnx|wasm)$/.test(r.url())) fetched.add(r.url().split('/').pop()); });
const ok = (t) => console.log('ok', t);
const shot = (n) => page.screenshot({ path: path.join(out, `pick-${n}.png`) });
const seen = (id) => page.isVisible(id);
const state = () => page.evaluate(() => { const s = window.editor.state(); return { steps: s.history.length, total: s.summary?.total, layers: s.layers.map((l) => l.label), zoom: s.zoom.s }; });
const layers = (n) => page.waitForFunction((k) => window.editor.state().layers.length === k && !document.getElementById('undo').disabled, n, { timeout: 60000 });
const mid = async (x, y) => { const b = await page.locator('#view').boundingBox(); return [b.x + b.width * x, b.y + b.height * y]; };
const open = async (n) => { await page.click(`#samples button:nth-child(${n})`); await page.waitForSelector('#get-ask', { state: 'visible' }); };
try {
  await page.goto(process.env.EDITOR_URL || 'http://localhost:5199/');
  await page.waitForFunction(() => window.editor?.state().ready, null, { timeout: 20000 });
  assert.ok(!await seen('#side') && await page.evaluate(() => document.getElementById('stage').clientWidth === document.querySelector('.editor').clientWidth)); ok('no layers panel before there is a photo');
  await open(1); assert.ok(await seen('#side'));
  await page.keyboard.press('w');
  await page.mouse.click(...await mid(0.6, 0.75));
  assert.ok(await seen('#get-need')); await shot('need');
  await page.click('#get-some');
  await layers(1);
  assert.ok(!fetched.has('detect_fp16.onnx') && fetched.size === 4, [...fetched].join()); ok('a click, then Download: that one thing becomes a layer, with half the files');
  await shot('one');
  assert.ok(await seen('#get-all')); assert.equal((await state()).total, undefined);
  await page.keyboard.press('Meta+z');
  assert.equal((await state()).layers.length, 0); ok('undo');

  await page.click('#get-all');
  assert.match(await page.textContent('#get-size'), /63 MB/); ok('finding all tells what it still has to download');
  await page.click('#get-yes');
  await page.waitForFunction(() => window.editor.state().summary?.total, null, { timeout: 60000 });
  assert.ok(fetched.has('detect_fp16.onnx')); assert.equal(await seen('#get'), false); ok(`then all: ${(await state()).layers.join(', ')}`);

  // With everything on the device it still asks first.
  await page.reload();
  await page.waitForFunction(() => window.editor?.state().ready, null, { timeout: 40000 });
  await open(3);
  assert.equal(await seen('#get-size'), false); await page.waitForTimeout(1500); assert.equal((await state()).layers.length, 0); ok('nothing is split without asking');
  await page.click('#get-pick');
  await page.mouse.click(...await mid(0.5, 0.45));
  await layers(1); ok('picked one');
  await page.keyboard.press('w');
  const a = await mid(0.05, 0.55); const b = await mid(0.3, 0.98);
  await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(...b, { steps: 4 }); await page.mouse.up();
  await page.waitForFunction(() => /Made a layer|Could not/.test(document.getElementById('status').textContent) && !document.getElementById('undo').disabled, null, { timeout: 20000 });
  ok(`and a box: ${(await state()).layers.join(', ')}`);
  assert.equal(asked.length, 0);
  await page.click('#get-all');
  await page.waitForFunction(() => window.editor.state().summary?.total, null, { timeout: 60000 });
  assert.equal(asked.length, 1); assert.match(asked[0], /starts again/); assert.equal((await state()).steps, 0); ok('finding all after picks asks first, then starts again');

  assert.deepEqual(problems, []); ok('no errors');
} catch (err) {
  await shot('failed');
  console.log('status:', await page.textContent('#status').catch(() => ''), problems);
  throw err;
} finally {
  await ctx.close();
  await fs.rm(profile, { recursive: true, force: true });
}
