// Full-size photos: nothing is lost, undo and projects are exact, and the limits. Needs the models.
// Usage: EDITOR_URL=… [OLD=<project saved before full-size photos>] node scripts/check-big.mjs <out folder>
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const out = process.argv[2];
const options = { channel: 'chrome', headless: true, viewport: { width: 1400, height: 900 }, args: ['--enable-unsafe-webgpu'] };
const ctx = await chromium.launchPersistentContext(path.join(out, '.profile'), options);
await ctx.route(/\/api\/send/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' })); // tests aren't counted
const problems = [];
const ok = (t) => console.log('ok', t);
const van = (await fs.readFile(new URL('../../../src/assets/campaigns/campaign_06.webp', import.meta.url))).toString('base64');
const newPage = async (from) => {
  const page = await from.newPage();
  page.setDefaultTimeout(40000);
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  page.on('dialog', (d) => d.accept());
  await page.addInitScript(() => { delete window.showSaveFilePicker; });
  await page.goto(process.env.EDITOR_URL);
  await page.waitForFunction(() => window.editor?.state().ready);
  return page;
};
/** The van at another size, with some grain, and see-through on the left if asked. */
const photo = async (page, w, h, type = 'image/jpeg', clear = 0) => {
  const url = await page.evaluate(async ([data, w, h, type, clear]) => {
    const img = await createImageBitmap(await (await fetch(`data:image/webp;base64,${data}`)).blob());
    const c = new OffscreenCanvas(w, h); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, w, h);
    const n = new OffscreenCanvas(256, 256); const ng = n.getContext('2d'); const d = ng.createImageData(256, 256);
    for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.random() * 255; d.data[i + 3] = 14; }
    ng.putImageData(d, 0, 0); g.fillStyle = g.createPattern(n, 'repeat'); g.fillRect(0, 0, w, h);
    if (clear) { g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#0008'; g.fillRect(0, 0, clear, h); }
    const blob = await c.convertToBlob({ type, quality: 0.92 });
    return new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob); });
  }, [van, w, h, type, clear]);
  return { name: 'big.' + type.split('/')[1], mimeType: type, buffer: Buffer.from(url.split(',')[1], 'base64') };
};
const open = async (page, file) => {
  await page.evaluate(() => { window.before = window.editor.state().photo; });
  await page.setInputFiles('#file', file);
  await page.waitForFunction(() => window.editor.state().photo && window.editor.state().photo !== window.before);
  await page.waitForTimeout(300);
  return page.evaluate(() => { const { doc } = window.editor.state(); return [doc.w, doc.h]; });
};
const page = await newPage(ctx);
const keep = (name) => page.evaluate((n) => { const { doc } = window.editor.state(); const c = new OffscreenCanvas(doc.w, doc.h).getContext('2d', { willReadFrequently: true }); window.editor.paint(c); (window.kept ??= {})[n] = c.getImageData(0, 0, doc.w, doc.h).data; }, name);
/** How many values differ from what was kept, by more than rounding. */
const differs = (name) => page.evaluate((n) => { const { doc } = window.editor.state(); const c = new OffscreenCanvas(doc.w, doc.h).getContext('2d', { willReadFrequently: true }); window.editor.paint(c); const a = c.getImageData(0, 0, doc.w, doc.h).data; const b = window.kept[n]; let k = 0; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 2) k++; return k; }, name);
const undo = async () => { await page.waitForFunction(() => !document.getElementById('undo').disabled); await page.click('#undo'); };
const idle = () => page.waitForFunction(() => !document.getElementById('undo').disabled);
const tiles = () => page.evaluate(() => { const { doc, history, layers } = window.editor.state(); const all = new Set(); for (const s of [doc.background, ...history.map((x) => x.background), ...layers.map((l) => l.src.bitmap)]) for (const t of s.tiles?.values() ?? []) all.add(t); return all.size; });

try {
  assert.deepEqual(await open(page, await photo(page, 4000, 5000)), [4000, 5000]); ok('20 megapixels stay 20 megapixels');
  await keep('photo');
  const v = await page.locator('#view').boundingBox();
  const at = (x, y) => [v.x + v.width * x, v.y + v.height * y];
  const line = async (a, b) => { await page.mouse.move(...at(...a)); await page.mouse.down(); await page.mouse.move(...at(...b), { steps: 12 }); await page.mouse.up(); };

  await page.click('#get-pick'); await line([0.01, 0.29], [0.99, 0.72]);
  await page.waitForFunction(() => window.editor.state().layers.length === 1); await idle();
  assert.equal(await differs('photo'), 0); ok('a pick changes nothing until it is moved');
  const size = await page.evaluate(() => { const { bitmap } = window.editor.state().layers[0]; return [bitmap.width, bitmap.height]; }); console.log('van:', size); assert.ok(size[0] > 3000);
  await line([0.5, 0.5], [0.6, 0.45]); assert.ok(await differs('photo') > 1e6); await undo(); assert.equal(await differs('photo'), 0);

  await page.click('[data-key=bg-row]'); await page.click('#erase'); await line([0.1, 0.9], [0.25, 0.9]);
  await page.waitForFunction(() => window.editor.state().cuts.length === 2); await idle(); const gone = await differs('photo'); assert.ok(gone > 1000); await keep('erased');
  await page.click('#restore'); await line([0.1, 0.9], [0.25, 0.9]); await page.waitForTimeout(200); await idle();
  const rim = await differs('photo'); console.log('changed by erasing:', gone, 'left after restoring with the same brush:', rim); assert.ok(rim < gone * 0.35); // the fill reaches a little past the stroke
  await undo(); assert.equal(await differs('erased'), 0); ok('erase and restore on the background');

  await page.click('#move'); await line([0.5, 0.5], [0.55, 0.45]); await keep('moved');
  const n = await tiles(); console.log('tiles kept:', n, 'of 80 for each background'); assert.ok(n < 160);
  const [d] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Meta+s')]); const file = path.join(out, 'big.rynell'); await fs.copyFile(await d.path(), file);
  for (let i = 0; i < 3; i++) await undo(); assert.equal(await differs('photo'), 0); ok('undo all the way back');
  await page.setInputFiles('#file', file); await page.waitForFunction(() => window.editor.state().summary?.reopened); assert.equal(await differs('moved'), 0); ok('a project is exact');
  await page.click('#merge-all'); await page.waitForFunction(() => !window.editor.state().layers.length); assert.equal(await differs('moved'), 0); ok('merge all is exact');
  await page.click('#save'); await page.waitForFunction(() => !document.getElementById('pic-save').disabled); assert.match(await page.textContent('#pic-info'), /4000 × 5000/); await page.click('#save-close'); ok('saved at full size');

  await open(page, await photo(page, 1500, 1900, 'image/png', 700)); await keep('clear');
  await page.click('[data-key=bg-row]'); await page.click('#erase'); await line([0.7, 0.93], [0.8, 0.93]); await page.waitForFunction(() => window.editor.state().cuts.length === 1); await idle();
  const left = await page.evaluate(() => { const { doc } = window.editor.state(); const c = new OffscreenCanvas(doc.w, doc.h).getContext('2d'); window.editor.paint(c); const a = c.getImageData(0, 0, 700, doc.h).data; let bad = 0; for (let y = 0; y < doc.h; y++) for (let x = 0; x < 690; x++) { const i = (y * 700 + x) * 4 + 3; if (Math.abs(a[i] - window.kept.clear[(y * doc.w + x) * 4 + 3]) > 1) bad++; } return bad; });
  assert.equal(left, 0); await undo(); ok('see-through parts stay as they are');

  let big = await open(page, await photo(page, 6000, 7500)); console.log('45 megapixels become', big, '|', await page.textContent('#status'));
  assert.ok(big[0] * big[1] <= 24.7e6 && big[0] * big[1] > 24.3e6); assert.match(await page.textContent('#status'), /6000 × 7500/);
  big = await open(page, await photo(page, 9000, 1500)); assert.equal(big[0], 7000); ok('bigger ones are made smaller, and it says so');
  if (process.env.OLD) {
    await page.setInputFiles('#file', process.env.OLD); await page.waitForFunction(() => window.editor.state().summary?.reopened);
    await keep('old'); await idle().catch(() => {}); await page.click('#merge-all'); await page.waitForFunction(() => !window.editor.state().layers.length); assert.equal(await differs('old'), 0); ok('an older project still opens');
  }
  await ctx.close();

  const browser = await chromium.launch(options);
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
  await phone.route(/\/api\/send/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  const small = await newPage(phone); assert.deepEqual(await open(small, await photo(small, 4000, 5000)), [1638, 2048]); await browser.close(); ok('a phone stays at 2048');
  assert.deepEqual(problems, []); ok('no errors');
} catch (err) {
  console.log('status:', await page.textContent('#status').catch(() => ''), problems);
  await page.screenshot({ path: path.join(out, 'big-failed.png') }).catch(() => {});
  throw err;
}
