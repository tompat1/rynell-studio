// Runs photos through the prototype in Chrome and saves a contact sheet for each:
// original | background with everything removed | the layers on their own.
// Usage: node scripts/try.mjs <out folder> <photo>…   (the dev server must be running)
import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';

const [out, ...photos] = process.argv.slice(2);
await fs.mkdir(out, { recursive: true });
// A profile that is kept, so the models are only fetched once.
const ctx = await chromium.launchPersistentContext(path.join(out, '.profile'), {
  channel: 'chrome', headless: true, viewport: { width: 1400, height: 900 }, args: ['--enable-unsafe-webgpu']
});
await ctx.route(/\/api\/send/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' })); // tests aren't counted
const page = await ctx.newPage();
page.on('console', (m) => { if (['error', 'warning', 'info'].includes(m.type())) console.log('  console:', m.text().slice(0, 200)); });
page.on('pageerror', (e) => console.log('  page error:', e.message));
const end = Date.now() + 55000; // the whole run stops after about a minute
await page.goto(process.env.EDITOR_URL || 'http://localhost:5199/');
const t0 = Date.now();
await page.waitForFunction(() => window.editor?.state().ready, null, { timeout: 40000 });
console.log(`ready in ${Date.now() - t0} ms`);
for (const p of photos) {
  if (Date.now() > end - 3000) { console.log('out of time, skipped:', p); continue; }
  await page.evaluate(() => { window.before = window.editor.state().summary; });
  await page.selectOption('#filler', process.env.FILL || 'migan');
  await page.setInputFiles('#file', p);
  await page.waitForTimeout(300); await page.click('#get-yes'); // the page has scrolled to the editor by then
  try {
    await page.waitForFunction(() => (window.editor.state().summary?.total && window.editor.state().summary !== window.before) || /went wrong|could not/i.test(document.getElementById('status').textContent), null, { timeout: Math.max(1000, end - Date.now()) });
  } catch { console.log('  timed out'); }
  const r = await page.evaluate(async () => {
    const { photo, doc, layers, summary } = window.editor.state();
    const s = Math.min(1, 640 / Math.max(doc.w, doc.h));
    const w = Math.round(doc.w * s), h = Math.round(doc.h * s);
    const c = document.createElement('canvas');
    c.width = w * 3; c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = '#f0f'; g.fillRect(0, 0, c.width, h);
    // Layers over background must equal the original.
    const flat = new OffscreenCanvas(doc.w, doc.h); window.editor.paint(flat.getContext('2d'));
    const o = new OffscreenCanvas(doc.w, doc.h).getContext('2d'); o.drawImage(photo, 0, 0);
    const A = o.getImageData(0, 0, doc.w, doc.h).data, B = flat.getContext('2d').getImageData(0, 0, doc.w, doc.h).data;
    let changed = 0;
    for (let i = 0; i < A.length; i += 4) if (Math.max(Math.abs(A[i] - B[i]), Math.abs(A[i + 1] - B[i + 1]), Math.abs(A[i + 2] - B[i + 2])) > 24) changed++;
    g.drawImage(flat, 0, 0, w, h);
    g.drawImage(doc.background.flat(), w, 0, w, h);
    for (const l of layers) g.drawImage(l.bitmap, w * 2 + l.x * s, l.y * s, l.bitmap.width * s, l.bitmap.height * s);
    return { url: c.toDataURL('image/png'), status: document.getElementById('status').textContent, summary, changed: (100 * changed / (doc.w * doc.h)).toFixed(2), size: [doc.w, doc.h], layers: layers.map((l) => `${l.label} ${l.info?.fit}${l.info?.sam ? '' : ' rough'}`) };
  });
  const name = path.basename(p).replace(/\.\w+$/, '');
  await fs.writeFile(path.join(out, `${name}.png`), Buffer.from(r.url.split(',')[1], 'base64'));
  console.log(name, r.size.join('x'), `| ${r.changed}% of pixels visibly changed |`, r.status, '\n  ', r.layers.join(', '), '\n  ', JSON.stringify(r.summary?.timings));
}
await ctx.close();
