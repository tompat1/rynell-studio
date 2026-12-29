// One design in every post shape (Pro). Needs the models (get-models.mjs).
// Usage: EDITOR_URL=http://localhost:4173/photo-editor node scripts/check-shapes.mjs <out folder>
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { SHAPES, suggest } from '../../../src/editor/shapes.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const out = process.argv[2];
const ctx = await chromium.launchPersistentContext(path.join(out, '.profile'), { channel: 'chrome', headless: true, viewport: { width: 1400, height: 900 }, args: ['--enable-unsafe-webgpu'] });
const page = await ctx.newPage();
const problems = [];
page.on('pageerror', (e) => problems.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') problems.push(`${m.text()} ${m.location().url}`); });
page.on('dialog', (d) => d.accept());
await page.route(/\/api\/send/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
await page.route(/\/api\/credits/, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"left":30,"each":30,"renews":"1 January"}' }));
await page.addInitScript(() => { delete window.showSaveFilePicker; });
const ok = (t) => console.log('ok', t);
const shot = (n) => page.screenshot({ path: path.join(out, `shapes-${n}.png`) });
const pro = (on) => page.evaluate((yes) => {
  const v = yes ? JSON.stringify({ key: 'test', instanceId: 'test', activatedAt: Date.now(), checkedAt: Date.now() }) : null;
  if (yes) localStorage.setItem('rynell_pro_v1', v); else localStorage.removeItem('rynell_pro_v1');
  dispatchEvent(new StorageEvent('storage', { key: 'rynell_pro_v1', newValue: v })); // as if unlocked in another tab
}, on);
const start = async () => { await page.goto(process.env.EDITOR_URL); await page.waitForFunction(() => window.editor?.state().ready, null, { timeout: 40000 }); };
const card = (id, what = '') => page.locator(`#shapes [data-shape=${id}] ${what}`);
const how = async () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#shapes li')].map((li) => [li.dataset.shape, li.choice.fit ? 'all' : Math.round(li.choice.at * 100)])));
const openShapes = async () => { await page.click('#save'); await page.click('#shapes-open'); await page.waitForSelector('#shapes-box[open]'); };
const save = async () => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click('#shapes-save')]); const file = path.join(out, `shapes-${d.suggestedFilename()}`); await fs.copyFile(await d.path(), file); return { name: d.suggestedFilename(), file }; };
const run = promisify(execFile);

// Where a shape goes by itself.
const [square, , , wide] = SHAPES; const tall = { w: 1000, h: 2000 };
const thing = (y0, y1, more) => ({ x0: 100, x1: 900, y0, y1, weight: 1, ...more });
assert.deepEqual(suggest(tall, square, []), { at: 0.5, fit: false });
assert.equal(suggest(tall, square, [thing(0, 300)]).at, 0); assert.equal(suggest(tall, square, [thing(1700, 2000)]).at, 1); assert.equal(suggest(tall, square, [thing(600, 800)]).at, 0.2);
assert.equal(suggest(tall, square, [thing(1200, 1900), thing(0, 200, { text: true, weight: 10 })]).at, 0);
assert.equal(suggest(tall, square, [thing(0, 200, { text: true }), thing(1800, 2000, { text: true })]).fit, true);
assert.equal(suggest({ w: 1000, h: 1000 }, square, [thing(0, 1000, { text: true })]).fit, false); assert.equal(suggest(tall, wide, [thing(0, 900, { text: true })]).fit, true); ok('shapes go around what matters, and never cut a text');
try {
  await start(); await pro(false);
  await page.click('#samples button:nth-child(1)'); await page.waitForTimeout(400);
  await openShapes(); await page.waitForTimeout(100); await shot('plain');
  assert.equal(await page.locator('#shapes li').count(), 5); assert.deepEqual(await how(), { square: 50, portrait: 50, story: 50, wide: 50, link: 50 }); ok('a photo without layers: the middle');
  await page.click('#shapes-save'); await page.waitForSelector('#shapes-hint .pro-hint'); assert.ok(await page.isVisible('#shapes-box')); await shot('locked'); ok('without Pro: a look, and a note when saving');
  await page.click('#shapes-hint button'); await page.waitForSelector('.pro-dialog-backdrop'); assert.equal(await page.isVisible('#shapes-box'), false); await page.keyboard.press('Escape'); await page.waitForTimeout(200); ok('the Pro window is not behind it');
  await pro(true); await page.waitForFunction(() => document.querySelector('.editor').classList.contains('is-pro'));

  await page.click('#get-pick'); const v = await page.locator('#view').boundingBox();
  const at = (x, y) => [v.x + v.width * x, v.y + v.height * y];
  await page.mouse.move(...at(0.01, 0.29)); await page.mouse.down(); await page.mouse.move(...at(0.99, 0.72), { steps: 4 }); await page.mouse.up();
  await page.waitForFunction(() => window.editor.state().layers.length === 1 && !document.getElementById('undo').disabled, null, { timeout: 30000 });
  await openShapes(); let h = await how(); console.log('van:', h); assert.ok(Object.values(h).every((p) => p > 30 && p < 70)); await page.click('#shapes-close');
  await page.keyboard.press('t'); await page.mouse.click(...at(0.5, 0.1)); await page.waitForFunction(() => document.activeElement.id === 't-string');
  await page.keyboard.type('NEW VAN'); await page.keyboard.press('Escape');
  await openShapes(); h = await how(); console.log('with a text on top:', h); await page.waitForTimeout(100); await shot('text');
  const cutText = await page.evaluate(() => { const { doc, layers } = window.editor.state(); const t = layers.at(-1); const y1 = t.y + t.bitmap.height * t.scale; return [...document.querySelectorAll('#shapes li')].filter((li) => { if (li.choice.fit) return false; const r = li.querySelector('canvas'); const ratio = r.width / r.height; const ch = Math.min(doc.h, doc.w / ratio); const top = (doc.h - ch) * li.choice.at; const cw = Math.min(doc.w, doc.h * ratio); const left = (doc.w - cw) * li.choice.at; return t.y < top - 2 || y1 > top + ch + 2 || t.x < left - 2 || t.x + t.bitmap.width * t.scale > left + cw + 2; }).map((li) => li.dataset.shape); });
  assert.deepEqual(cutText, []); ok('no shape cuts the text');

  // By hand.
  await card('square', 'select').selectOption('fill');
  const c = await card('square', 'canvas').boundingBox(); const y0 = (await how()).square;
  await page.mouse.move(c.x + 40, c.y + 60); await page.mouse.down(); await page.mouse.move(c.x + 40, c.y + 160, { steps: 5 }); await page.mouse.up();
  assert.ok((await how()).square < y0 || y0 === 0); await card('square', 'input[type=range]').fill('100'); assert.equal((await how()).square, 100);
  await card('story', 'select').selectOption('fit'); await card('link', 'input[type=checkbox]').uncheck(); assert.match(await page.textContent('#shapes-save'), /4 pictures/);
  await page.waitForTimeout(100); await shot('chosen'); await page.click('#shapes-close');
  await openShapes(); h = await how(); assert.equal(h.square, 100); assert.equal(h.story, 'all'); assert.equal(await card('link', 'input[type=checkbox]').isChecked(), false); ok('dragging, sliding and choosing; it is remembered');

  // The files.
  let f = await save(); assert.equal(f.name, 'picture-edited-posts.zip');
  const dir = path.join(out, 'shapes-files'); await fs.rm(dir, { recursive: true, force: true }); await fs.mkdir(dir); await run('unzip', ['-q', f.file, '-d', dir]);
  const names = (await fs.readdir(dir)).sort(); assert.equal(names.length, 4);
  for (const n of names) { const { stdout } = await run('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', path.join(dir, n)]); const [w, hh] = [...stdout.matchAll(/pixel\w+: (\d+)/g)].map((m) => m[1]); assert.ok(n.endsWith(`-${w}x${hh}.jpg`), `${n} ${w} ${hh}`); }
  console.log(names); ok('a ZIP with every picture in its size');
  await openShapes(); for (const id of ['portrait', 'story', 'wide']) await card(id, 'input[type=checkbox]').uncheck(); assert.match(await page.textContent('#shapes-save'), /1 picture/);
  await page.selectOption('#shapes-type', 'png'); f = await save(); assert.equal(f.name, 'picture-edited-square-1080x1080.png'); ok('one shape is just a picture');
  assert.equal(await page.evaluate(() => (window.__rsEvents ?? []).filter((e) => e.name === 'tool_export').map((e) => e.props.format).join()), 'zip,png');

  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300); await openShapes(); await page.waitForTimeout(100); await shot('phone');
  assert.ok(await page.evaluate(() => { const d = document.getElementById('shapes-box'); return d.scrollWidth <= d.clientWidth && d.getBoundingClientRect().right <= innerWidth; })); ok('fits on a phone');
  assert.deepEqual(problems, []); ok('no errors');
} catch (err) {
  await shot('failed'); console.log('status:', await page.textContent('#status').catch(() => ''), problems); throw err;
} finally {
  await pro(false).catch(() => {});
  await ctx.close();
}
