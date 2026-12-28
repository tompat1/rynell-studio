// Drags boxes with Pick object and saves a sheet for each: photo | the picture without the new layer | the new layer.
// Usage: node scripts/check-box.mjs <out folder> [extra photo, x0, y0, x1, y1 in pixels]
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const [out, extra, ...eb] = process.argv.slice(2);
const A = path.resolve(import.meta.dirname, '../../../src/assets/campaigns');
const cases = [
  ['billboard', `${A}/campaign_05.webp`, [185, 225, 625, 590]],
  ['van', `${A}/campaign_06.webp`, [590, 480, 1060, 885]],
  ['hoodie', `${A}/campaign_04.webp`, [2, 345, 470, 805]],
  ...(extra ? [['extra', extra, eb.map(Number)]] : [])
];
const ctx = await chromium.launchPersistentContext(path.join(out, '.profile'), { channel: 'chrome', headless: true, viewport: { width: 1400, height: 900 }, args: ['--enable-unsafe-webgpu'] });
await ctx.route(/\/api\/send/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' })); // tests aren't counted
const page = await ctx.newPage();
const problems = [];
page.on('pageerror', (e) => problems.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
const ids = () => page.evaluate(() => window.editor.state().layers.map((l) => l.id));
const changed = () => page.evaluate(() => {
  const { photo, doc } = window.editor.state();
  const px = (f) => { const c = new OffscreenCanvas(doc.w, doc.h).getContext('2d'); f(c); return c.getImageData(0, 0, doc.w, doc.h).data; };
  const a = px((c) => c.drawImage(photo, 0, 0)), b = px((c) => window.editor.paint(c));
  let n = 0;
  for (let i = 0; i < a.length; i += 4) if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 8) n++;
  return +(100 * n / (doc.w * doc.h)).toFixed(3);
});
await page.goto(process.env.EDITOR_URL || 'http://localhost:5199/');
await page.waitForFunction(() => window.editor?.state().ready, null, { timeout: 40000 });
for (const [name, file, b] of cases) {
  await page.evaluate(() => { window.before = window.editor.state().summary; });
  await page.setInputFiles('#file', file);
  await page.waitForTimeout(300); await page.click('#get-yes'); // the page has scrolled to the editor by then
  await page.waitForFunction(() => window.editor.state().summary?.total && window.editor.state().summary !== window.before, null, { timeout: 30000 });
  const start = await ids();
  const v = await page.locator('#view').boundingBox();
  const w = await page.evaluate(() => window.editor.state().doc.w);
  const s = v.width / w;
  await page.keyboard.press('w');
  await page.mouse.move(v.x + b[0] * s, v.y + b[1] * s); await page.mouse.down();
  await page.mouse.move(v.x + b[2] * s, v.y + b[3] * s, { steps: 4 });
  if (name === 'billboard') await page.screenshot({ path: path.join(out, 'box-drawing.png') });
  await page.mouse.up();
  const t = Date.now();
  await page.waitForFunction(() => /Made a layer|Could not|went wrong/.test(document.getElementById('status').textContent), null, { timeout: 15000 });
  const took = Date.now() - t;
  const now = await ids();
  const sel = await page.evaluate(() => { const st = window.editor.state(); return st.layers.find((l) => l.id === st.selected[0]).label; });
  const joined = start.filter((id) => !now.includes(id)).length;
  assert.equal(now.length, start.length - joined + 1);
  console.log(name, `"${sel}"`, `${took} ms, ${joined} earlier layers joined in, ${await changed()}% changed`);
  const url = await page.evaluate(() => {
    const { photo, doc, layers, selected } = window.editor.state();
    const n = layers.find((l) => l.id === selected[0]);
    const home = n.y; n.y = -5000; const without = new OffscreenCanvas(doc.w, doc.h); window.editor.paint(without.getContext('2d')); n.y = home;
    const c = document.createElement('canvas'); c.width = doc.w * 3; c.height = doc.h;
    const g = c.getContext('2d'); g.fillStyle = '#f0f'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(photo, 0, 0); g.drawImage(without, doc.w, 0); g.drawImage(n.bitmap, doc.w * 2 + n.x, n.y);
    return c.toDataURL('image/jpeg', 0.9);
  });
  await fs.writeFile(path.join(out, `box-${name}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
  await page.click('#undo');
  assert.deepEqual(await ids(), start);
  console.log('  undone:', await changed(), '% changed');
}
assert.deepEqual(problems, []);
await ctx.close();
