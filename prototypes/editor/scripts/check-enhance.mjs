// Enhance: the button in the editor (undo, strength, compare, layers, projects, designs) and the page for
// many photos (free and Pro). Needs no models. Usage: SITE=http://localhost:4173 node scripts/check-enhance.mjs <out folder> [webkit path]
import { chromium, webkit } from 'playwright';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';

const [out, safari] = process.argv.slice(2);
const site = process.env.SITE || 'http://localhost:4173';
await fs.mkdir(out, { recursive: true });
const assets = path.resolve(import.meta.dirname, '../../../src/assets');
const DARK = path.join(assets, 'enhance/van-dark.webp');
const browser = safari ? await webkit.launch({ executablePath: safari }) : await chromium.launch({ channel: 'chrome' });
const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage();
page.setDefaultTimeout(20000);
const problems = [];
page.on('pageerror', (e) => problems.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/cdn-cgi/.test(m.location().url)) problems.push(`${m.text()} ${m.location().url}`); });
page.on('dialog', (d) => d.accept());
await page.route(/\/api\//, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"valid":true}' }));
await page.route(/\/api\/credits/, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"left":30,"each":30,"renews":"1 January"}' }));
await page.addInitScript(() => { delete window.showSaveFilePicker; });
const ok = (t) => console.log('ok', t);
const shot = (n) => page.screenshot({ path: path.join(out, `enhance-${n}.png`) });
/** The average colour of what is saved, or of a part of it (0 to 1), and one row of pixels to compare. */
const look = (at = [0, 0, 1, 1]) => page.evaluate(([x, y, w, h]) => {
  const { doc } = window.editor.state();
  const c = new OffscreenCanvas(doc.w, doc.h).getContext('2d'); window.editor.paint(c);
  const { data } = c.getImageData(Math.floor(x * doc.w), Math.floor(y * doc.h), Math.floor(w * doc.w), Math.floor(h * doc.h));
  let sum = 0; for (let i = 0; i < data.length; i += 4) sum += data[i] + data[i + 1] + data[i + 2];
  return { mean: sum / (data.length * 0.75), hash: data.reduce((a, v) => (a * 31 + v) | 0, 7) };
}, at);
const settle = () => page.waitForFunction(() => !document.querySelector('#status.busy'));
const enhance = async () => { await page.click('#to-design'); await page.click('#enhance-go'); await page.waitForSelector('#enhance-on:not([hidden])'); await settle(); };
const slide = (v) => page.evaluate((n) => { const e = document.querySelector('#enhance-strength'); e.value = n; e.dispatchEvent(new Event('input')); e.dispatchEvent(new Event('change')); }, v);
const start = async () => { await page.goto(`${site}/photo-editor`); await page.waitForFunction(() => window.editor?.state().ready, null, { timeout: 40000 }); };
const saved = async (click) => { const [d] = await Promise.all([page.waitForEvent('download'), click()]); const f = path.join(out, d.suggestedFilename()); await d.saveAs(f); return f; };
try {
  await start();
  await page.setInputFiles('#file', DARK); await page.waitForSelector('#enhance-go');
  const plain = await look();
  await enhance(); await shot('editor');
  const full = await look();
  assert.ok(full.mean > plain.mean * 1.6, `${plain.mean} -> ${full.mean}`); ok(`a dark photo gets lighter: ${plain.mean.toFixed(0)} to ${full.mean.toFixed(0)}`);

  const b = await page.locator('#enhance-before').boundingBox();
  await page.mouse.move(b.x + 10, b.y + 10); await page.mouse.down(); assert.equal((await look()).hash, plain.hash); await page.mouse.up(); assert.equal((await look()).hash, full.hash);
  await page.focus('#enhance-before'); await page.keyboard.down('Space'); assert.equal((await look()).hash, plain.hash); await page.keyboard.up('Space'); assert.equal((await look()).hash, full.hash); ok('Show before, with the mouse and the keyboard');

  await slide(50); const half = await look(); assert.ok(half.mean > plain.mean + 5 && half.mean < full.mean - 5);
  await slide(0); assert.equal((await look()).hash, plain.hash); ok('strength: half is in between, none is the photo itself');
  await page.click('#undo'); await page.click('#undo'); assert.equal((await look()).hash, full.hash);
  await page.click('#undo'); assert.equal((await look()).hash, plain.hash); assert.ok(await page.isVisible('#enhance-go'));
  await page.click('#redo'); assert.equal((await look()).hash, full.hash); ok('undo and redo');
  await page.click('#enhance-off'); assert.equal((await look()).hash, plain.hash); await enhance(); ok('Remove');

  // An image and a text that were added keep their own colours, and the image can be enhanced by itself.
  await page.setInputFiles('#file-add', path.join(assets, 'enhance/cap-yellow.webp')); await page.waitForFunction(() => window.editor.state().layers.length === 1);
  const spot = await page.evaluate(() => { const { doc, layers: [l] } = window.editor.state(); return [(l.x + l.bitmap.width * l.scale * 0.35) / doc.w, (l.y + l.bitmap.height * l.scale * 0.35) / doc.h, 0.05, 0.05]; });
  const cap = await look(spot);
  assert.equal(await page.textContent('#enhance-name'), 'Enhance this image'); assert.ok(await page.isVisible('#enhance-go'));
  await enhance(); assert.notEqual((await look(spot)).hash, cap.hash); await page.click('#undo'); assert.equal((await look(spot)).hash, cap.hash);
  await page.evaluate(() => window.editor.setSelected([])); await page.click('#enhance-off'); assert.equal((await look(spot)).hash, cap.hash); await page.click('#undo'); ok('an added image is on its own');

  // Merging draws it in for good, looks the same, and it is not done twice.
  const before = await look();
  await page.click('#to-layers'); await page.click('#merge-all'); await page.waitForFunction(() => window.editor.state().layers.length === 0); await settle();
  assert.ok(Math.abs((await look()).mean - before.mean) < 0.5); await page.click('#to-design'); assert.ok(await page.isVisible('#enhance-go')); await page.click('#undo'); assert.equal((await look()).hash, before.hash); ok('merge all');

  await page.click('#save'); await page.waitForFunction(() => !document.querySelector('#project-save').disabled);
  const project = await saved(() => page.click('#project-save')); await page.keyboard.press('Escape');
  await page.setInputFiles('#file', project); await page.waitForFunction(() => /Project opened/.test(document.querySelector('#status').textContent)); await page.click('#to-design');
  assert.ok(Math.abs((await look()).mean - before.mean) < 0.5); assert.ok(await page.isVisible('#enhance-on')); ok('a project keeps it');

  // Restoring and erasing use the enhanced photo too.
  await page.click('#crop'); assert.ok(await page.isHidden('#enhance')); await page.keyboard.press('Escape');
  await page.click('.tools #move');

  // In a design only the photo changes.
  await page.click('#to-design'); await page.click('#templates-open'); await page.click('#templates [data-template=headline]'); await page.waitForFunction(() => window.editor.state().doc.design === 'headline');
  await enhance(); const fixed = await page.evaluate(() => window.editor.state().layers.map((l) => [Boolean(l.slot), Boolean(l.fix)])); assert.ok(fixed.every(([a, f]) => a === f) && fixed.some(([a]) => a));
  await page.setInputFiles('#file-swap', DARK); await page.waitForFunction(() => window.editor.state().layers.some((l) => l.slot && !l.sample));
  assert.ok(await page.evaluate(() => window.editor.state().layers.find((l) => l.slot).fix)); await shot('design'); ok('in a design: the photo, not the texts or the logo');

  // The page for many photos.
  await page.goto(`${site}/enhance-photos`); await page.waitForSelector('.pp-start'); await shot('page');
  const input = '#enhance-photos input[type=file]';
  await page.click('.pp-samples button:nth-of-type(1)'); await page.waitForSelector('.pp-card.is-done'); await shot('one');
  // The line between before and after: by mouse, and with the keys. Only that photo's own line moves.
  const line = page.locator('.en-line').first(); const seen = () => page.locator('.en-view canvas').first().evaluate((c) => c.toDataURL().length + c.toDataURL().slice(-400));
  const old = await seen(); const v = await page.locator('.en-view').first().boundingBox(); const y = v.y + 60;
  await page.mouse.move(v.x + v.width / 2, y); await page.mouse.down(); await page.mouse.move(v.x + v.width * 0.2, y, { steps: 4 }); await page.mouse.up(); await page.mouse.move(v.x + v.width * 0.7, y);
  assert.equal(await line.getAttribute('aria-valuenow'), '20'); assert.notEqual(await seen(), old); const l = await line.boundingBox(); assert.ok(Math.abs(l.x + l.width / 2 - v.x - v.width * 0.2) < 2);
  await line.focus(); await page.keyboard.press('End'); assert.equal(await line.getAttribute('aria-valuenow'), '100'); await page.keyboard.press('ArrowLeft'); assert.equal(await line.getAttribute('aria-valuenow'), '95'); ok('the line can be moved'); await shot('line');
  const one = await saved(() => page.click('.pp-bar .main')); assert.equal(path.basename(one), safari ? 'van-enhanced.jpg' : 'van-enhanced.webp'); assert.equal(/can’t make WebP/.test(await page.textContent('.pp-note')), Boolean(safari));
  const size = async (f) => page.evaluate(async (d) => { const i = await createImageBitmap(await (await fetch(d)).blob()); return `${i.width}x${i.height}`; }, `data:image/${path.extname(f).slice(1).replace('jpg', 'jpeg')};base64,${(await fs.readFile(f)).toString('base64')}`);
  assert.equal(await size(one), '880x1100'); ok('free: one photo, same type and size');
  await page.setInputFiles(input, [{ name: 'broken.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('nope') }]); await page.waitForSelector('.is-failed:has-text("can’t be opened")'); await page.click('.is-failed button');
  await page.setInputFiles(input, [{ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('x') }]); await page.waitForSelector('.pp-note:has-text("aren’t photos")'); ok('files that are not photos');
  const buffer = await fs.readFile(DARK);
  await page.setInputFiles(input, Array.from({ length: 51 }, (_, i) => ({ name: i < 2 ? 'same.webp' : `p${i}.webp`, mimeType: 'image/webp', buffer })));
  await page.waitForSelector('.pp-note:has-text("2 photos left out")');
  const t = Date.now(); await page.waitForFunction(() => document.querySelectorAll('.pp-card.is-done').length === 50, null, { timeout: 60000 }); ok(`50 photos in ${((Date.now() - t) / 1000).toFixed(1)} s`); await shot('many');
  await page.click('.pp-bar .main'); await page.waitForSelector('.pro-hint'); assert.equal(await page.getAttribute('.pro-hint a', 'href'), '/pro#editor-enhance');
  assert.ok(await saved(() => page.click('.pp-card:nth-child(3) button:has-text("Save")'))); ok('free: all of them asks for Pro, one of them does not');
  await page.evaluate(() => { const v = JSON.stringify({ key: 'test', instanceId: 'test', activatedAt: Date.now(), checkedAt: Date.now() }); localStorage.setItem('rynell_pro_v1', v); dispatchEvent(new StorageEvent('storage', { key: 'rynell_pro_v1', newValue: v })); });
  await page.waitForFunction(() => !document.querySelector('.pro-hint')); await page.click('.pp-pills label:has-text("JPG")');
  const zip = await saved(() => page.click('.pp-bar .main')); const names = execFileSync('unzip', ['-Z1', zip]).toString().trim().split('\n');
  assert.equal(names.length, 50); assert.equal(new Set(names).size, 50); assert.ok(names.every((n) => n.endsWith('-enhanced.jpg'))); execFileSync('unzip', ['-tq', zip]); ok('Pro: 50 photos in one ZIP');
  await page.setViewportSize({ width: 390, height: 844 }); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await shot('phone');
  await page.click('.pp-bar button:has-text("Start over")'); await page.waitForSelector('.pp-start'); ok('phone width, and Start over');
  assert.deepEqual(problems, []); ok('no errors in the console');
} catch (err) { await shot('failed').catch(() => {}); console.error(err, problems); process.exitCode = 1; } finally { await browser.close(); }
