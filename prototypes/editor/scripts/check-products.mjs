// Product Photos: download, cut out, free and Pro saving, fixing a cut-out, bad files.
// Usage: SITE=http://localhost:4173 node scripts/check-products.mjs <out folder> [webkit path]   PHOTOS=<folder of jpgs> for more photos
import { chromium, webkit } from 'playwright';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';

const [out, safari] = process.argv.slice(2);
const site = process.env.SITE || 'http://localhost:4173';
await fs.mkdir(out, { recursive: true });
const browser = safari ? await webkit.launch({ executablePath: safari }) : await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-webgpu'] });
const page = await (await browser.newContext({ viewport: { width: 1400, height: 950 }, acceptDownloads: true })).newPage();
page.setDefaultTimeout(60000);
const problems = [];
page.on('pageerror', (e) => problems.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
await page.route(/\/api\//, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"valid":true}' }));
await page.route(/\/api\/credits/, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"left":30,"each":30,"renews":"1 January"}' }));
const ok = (t) => console.log('ok', t);
const shot = (n, full = false) => page.screenshot({ path: path.join(out, `products-${n}.png`), fullPage: full });
const pro = (on) => page.evaluate((yes) => {
  const v = yes ? JSON.stringify({ key: 'test', instanceId: 'test', activatedAt: Date.now(), checkedAt: Date.now() }) : null;
  if (yes) localStorage.setItem('rynell_pro_v1', v); else localStorage.removeItem('rynell_pro_v1');
  dispatchEvent(new StorageEvent('storage', { key: 'rynell_pro_v1', newValue: v }));
}, on);
const settled = (n) => page.waitForFunction((k) => document.querySelectorAll('.pp-card').length === k && !document.querySelector('.is-new, .is-working'), n);
const download = async (click) => { const [d] = await Promise.all([page.waitForEvent('download'), click()]); const f = path.join(out, d.suggestedFilename()); await d.saveAs(f); return f; };
/** Size, and the colour of some spots (0 to 1), of a saved picture. */
const look = async (file, spots) => page.evaluate(async ([data, at]) => {
  const b = await createImageBitmap(await (await fetch(data)).blob());
  const g = new OffscreenCanvas(b.width, b.height).getContext('2d'); g.drawImage(b, 0, 0);
  return { w: b.width, h: b.height, at: at.map(([x, y]) => [...g.getImageData(Math.floor(x * (b.width - 1)), Math.floor(y * (b.height - 1)), 1, 1).data]) };
}, [`data:image/${path.extname(file).slice(1).replace('jpg', 'jpeg')};base64,${(await fs.readFile(file)).toString('base64')}`, spots]);
const CORNERS = [[0, 0], [1, 0], [0, 1], [1, 1]];
try {
  await page.goto(`${site}/product-photos`);
  await page.waitForSelector('.pp-start'); await shot('start');
  await page.click('.pp-samples button:nth-of-type(1)');
  await page.waitForSelector('.pp-get'); await shot('download'); ok('asks before the download');
  await page.click('.pp-get .main');
  await settled(1); assert.equal(await page.locator('.is-done').count(), 1); ok('one product cut out');

  const one = await download(() => page.click('.pp-bar .main'));
  assert.equal(path.basename(one), 'cap-square.jpg');
  let seen = await look(one, [...CORNERS, [0.5, 0.45]]);
  assert.deepEqual([seen.w, seen.h], [2048, 2048]);
  for (const c of seen.at.slice(0, 4)) assert.ok(Math.min(...c.slice(0, 3)) >= 253, `corner ${c}`);
  assert.ok(Math.min(...seen.at[4].slice(0, 3)) < 235); ok('free: one photo in one size, on white');

  await page.click('.pp-pills:has-text("See-through") label:has-text("See-through")');
  const clear = await download(() => page.click('.pp-bar .main'));
  assert.equal(path.extname(clear), '.png'); seen = await look(clear, [...CORNERS, [0.5, 0.45]]);
  assert.ok(seen.at.slice(0, 4).every((c) => c[3] === 0) && seen.at[4][3] === 255); ok('see-through, as a PNG');
  await page.click('.pp-pills label:has-text("Studio")');

  await page.setInputFiles('.pp input[type=file]', [{ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('x') }]);
  await page.waitForSelector('.pp-note:has-text("pictures")');
  await page.setInputFiles('.pp input[type=file]', [{ name: 'broken.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('nope') }]);
  await page.waitForSelector('.is-failed:has-text("can’t be opened")'); await page.click('.is-failed button:has-text("Remove")'); ok('files that are not pictures');

  const folder = process.env.PHOTOS;
  const more = folder ? (await fs.readdir(folder)).filter((f) => f.endsWith('.jpg')).map((f) => path.join(folder, f)) : [one];
  const t = Date.now();
  await page.setInputFiles('.pp input[type=file]', more); await settled(1 + more.length);
  const done = await page.locator('.is-done').count();
  ok(`${more.length} more photos in ${((Date.now() - t) / 1000).toFixed(1)} s, ${done - 1} with a product`);
  await shot('many', true);

  await page.click('.pp-bar .main'); await page.waitForSelector('.pro-hint');
  assert.equal(await page.getAttribute('.pro-hint a', 'href'), '/pro#editor-products'); ok('several photos: a note about Pro, nothing saved');
  await pro(true); await page.waitForFunction(() => !document.querySelector('.pro-hint'));
  for (const name of ['Amazon', 'Etsy', 'eBay', 'Instagram']) await page.click(`.pp-size:has-text("${name}")`);
  const keep = 4; // a few photos in all sizes are enough
  while (await page.locator('.pp-card').count() > keep) await page.click('.pp-card:last-child button:has-text("Remove")');
  const n = await page.locator('.is-done').count();
  const t2 = Date.now();
  const zip = await download(() => page.click('.pp-bar .main'));
  const names = execFileSync('unzip', ['-Z1', zip]).toString().trim().split('\n');
  assert.equal(names.length, n * 5); assert.equal(new Set(names).size, names.length); execFileSync('unzip', ['-tq', zip]);
  ok(`Pro: ${names.length} pictures in one ZIP in ${((Date.now() - t2) / 1000).toFixed(1)} s`);
  execFileSync('unzip', ['-oq', zip, '-d', path.join(out, 'zip')]);
  const amazon = await look(path.join(out, 'zip', 'amazon', 'cap.jpg'), CORNERS);
  assert.ok(amazon.w === 2000 && amazon.at.every((c) => c[0] >= 254 && c[1] >= 254 && c[2] >= 254)); ok('Amazon stays white on another background');

  const before = await page.locator('.pp-card canvas').first().evaluate((c) => c.toDataURL());
  await page.click('.pp-card:first-child button:has-text("Fix cut-out")');
  await page.waitForFunction(() => document.querySelector('.pp-box-photo img')?.complete); await page.waitForTimeout(100);
  const b = await page.locator('.pp-box-photo').boundingBox();
  await page.mouse.move(b.x + b.width * 0.05, b.y + b.height * 0.05); await page.mouse.down(); await page.mouse.move(b.x + b.width * 0.55, b.y + b.height * 0.95, { steps: 5 }); await page.mouse.up(); await shot('box');
  await page.click('.pp-dialog .main'); await settled(await page.locator('.pp-card').count());
  await page.waitForFunction((old) => document.querySelector('.pp-card canvas')?.toDataURL() !== old, before); ok('a box around the product');
  assert.deepEqual(problems.filter((p) => !/InvalidStateError|source image|can’t be opened/.test(p)), []);
  console.log('PASS');
} catch (err) {
  await shot('failed').catch(() => {}); console.log('FAIL', err.message, problems.slice(0, 5)); process.exitCode = 1;
} finally { await browser.close(); }
