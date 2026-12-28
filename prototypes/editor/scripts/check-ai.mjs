// AI fill on the sample photos, with the real model: a few fills on Workers AI, about $0.004 each. check-fill.mjs is the free one.
// Usage: node scripts/check-ai.mjs <out folder>   (npm run dev must be running)
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import path from 'node:path';

const out = process.argv[2];
const A = path.resolve(import.meta.dirname, '../../../src/assets/campaigns');
const ctx = await chromium.launchPersistentContext(path.join(out, '.profile'), { channel: 'chrome', headless: true, viewport: { width: 1400, height: 900 }, args: ['--enable-unsafe-webgpu'] });
await ctx.route(/\/api\/send/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' })); // tests aren't counted
const page = await ctx.newPage();
const problems = [];
let calls = 0;
page.on('pageerror', (e) => problems.push(e.message));
page.on('request', (r) => { if (r.url().includes('/api/fill')) calls++; });
page.on('dialog', (d) => d.accept());
const ok = (t) => console.log('ok', t);
const status = () => page.textContent('#status');
/** A number that changes when any pixel of the picture does. */
const print = () => page.evaluate(async () => {
  const { doc } = window.editor.state();
  const c = new OffscreenCanvas(doc.w, doc.h).getContext('2d'); window.editor.paint(c);
  const h = await crypto.subtle.digest('SHA-1', c.getImageData(0, 0, doc.w, doc.h).data);
  return [...new Uint8Array(h)].slice(0, 6).join('.');
});
const open = async (file) => {
  await page.evaluate(() => { window.before = window.editor.state().summary; });
  await page.setInputFiles('#file', `${A}/${file}`);
  await page.waitForTimeout(300); await page.click('#get-yes'); // the page has scrolled to the editor by then
  await page.waitForFunction(() => window.editor.state().summary?.total && window.editor.state().summary !== window.before, null, { timeout: 30000 });
};
const box = async (b) => {
  const v = await page.locator('#view').boundingBox();
  const s = v.width / await page.evaluate(() => window.editor.state().doc.w);
  await page.keyboard.press('w');
  await page.mouse.move(v.x + b[0] * s, v.y + b[1] * s); await page.mouse.down();
  await page.mouse.move(v.x + b[2] * s, v.y + b[3] * s, { steps: 4 }); await page.mouse.up();
  await page.waitForFunction(() => /Made a layer|Could not|went wrong/.test(document.getElementById('status').textContent), null, { timeout: 15000 });
};
const fill = async () => {
  const t = Date.now();
  await page.click('#ai');
  if (await page.isVisible('#ai-box')) await page.click('#ai-yes');
  await page.waitForFunction(() => /^Filled|Nothing was changed|nothing to fill/.test(document.getElementById('status').textContent), null, { timeout: 40000 });
  assert.match(await status(), /^Filled/);
  return Date.now() - t;
};
const shot = (n) => page.locator('#view').screenshot({ path: path.join(out, `ai-${n}.png`) });

await page.goto(process.env.EDITOR_URL || 'http://localhost:5199/');
await page.waitForFunction(() => window.editor?.state().ready, null, { timeout: 40000 });

await open('campaign_06.webp');
const whole = await print();
assert.ok(await page.isDisabled('#ai')); ok('nothing to fill in an untouched photo');
await box([590, 480, 1060, 885]);
await page.keyboard.press('Delete');
await shot('van-logo-before');
const holed = await print();
console.log('van logo:', await fill(), 'ms'); await shot('van-logo');
const filled = await print();
assert.notEqual(filled, holed);
await page.click('#undo'); assert.equal(await print(), holed); ok('undo takes the fill back');
await page.click('#undo'); await page.click('#undo'); assert.equal(await print(), whole); ok('and everything before it');
await page.evaluate(() => { const s = window.editor.state(); window.editor.setSelected([s.layers[0].id]); });
await page.keyboard.press('Delete');
console.log('whole van:', await fill(), 'ms'); await shot('van');
await page.click('#undo'); await page.click('#undo'); assert.equal(await print(), whole); ok('undo after filling the photo itself');

await open('campaign_04.webp');
const merch = await print();
await box([2, 345, 470, 805]);
assert.equal(await print(), merch);
await page.keyboard.press('Delete');
console.log('hoodie:', await fill(), 'ms'); await shot('hoodie');
await page.click('#undo'); await page.click('#undo'); assert.equal(await print(), merch); ok('undo with other layers in place');

await page.route('**/api/fill', (r) => r.fulfill({ status: 502, contentType: 'application/json', body: '{"error":"AI fill has a test failure."}' }));
await page.evaluate(() => { const s = window.editor.state(); window.editor.setSelected([s.layers.at(-1).id]); });
await page.keyboard.press('Delete');
const p = await print();
await page.click('#ai'); await page.waitForFunction(() => /Nothing was changed/.test(document.getElementById('status').textContent));
assert.equal(await print(), p); assert.ok(await page.isEnabled('#undo')); ok('a failed fill changes nothing');
assert.deepEqual(problems, []); console.log('calls:', calls);
await ctx.close();
