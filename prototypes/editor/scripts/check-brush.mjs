// The eraser and the restore brush, on the van sample. Usage: node scripts/check-brush.mjs <out folder>
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import path from 'node:path';

const out = process.argv[2];
const ctx = await chromium.launchPersistentContext(path.join(out, '.profile'), { channel: 'chrome', headless: true, viewport: { width: 1400, height: 900 }, args: ['--enable-unsafe-webgpu'] });
await ctx.route(/\/api\/send/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' })); // tests aren't counted
const page = await ctx.newPage();
const problems = [];
page.on('pageerror', (e) => problems.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') problems.push(`${m.text()} ${m.location().url}`); });
page.on('dialog', (d) => d.accept());
const ok = (t) => console.log('ok', t);
const shot = (name) => page.screenshot({ path: path.join(out, `brush-${name}.png`) });
const state = () => page.evaluate(() => {
  const s = window.editor.state();
  return { w: s.doc.w, h: s.doc.h, steps: s.history.length, selected: s.selected, holes: s.holes, layers: s.layers.map((l) => ({ id: l.id, label: l.label, x: l.x, y: l.y, w: l.bitmap.width, h: l.bitmap.height, scale: l.scale })) };
});
/** Compares the picture with a kept one: share changed in %, inside and outside a circle (photo pixels). */
const keep = (name) => page.evaluate((n) => {
  const { doc } = window.editor.state();
  const c = new OffscreenCanvas(doc.w, doc.h).getContext('2d');
  window.editor.paint(c);
  (window.kept ??= {})[n] = c.getImageData(0, 0, doc.w, doc.h).data;
}, name);
const changed = (name, x = 0, y = 0, r = 0) => page.evaluate(([n, x, y, r]) => {
  const { doc } = window.editor.state();
  const c = new OffscreenCanvas(doc.w, doc.h).getContext('2d');
  window.editor.paint(c);
  const a = c.getImageData(0, 0, doc.w, doc.h).data, b = window.kept[n];
  const count = { in: 0, out: 0 }, all = { in: 1, out: 1 };
  for (let i = 0; i < a.length; i += 4) {
    const side = Math.hypot((i / 4) % doc.w + 0.5 - x, Math.floor(i / 4 / doc.w) + 0.5 - y) < r ? 'in' : 'out';
    all[side]++;
    if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 8) count[side]++;
  }
  return { in: +(100 * count.in / all.in).toFixed(3), out: +(100 * count.out / all.out).toFixed(3) };
}, [name, x, y, r]);
const alpha = (id, x, y) => page.evaluate(([id, x, y]) => {
  const l = window.editor.state().layers.find((o) => o.id === id);
  const c = new OffscreenCanvas(1, 1).getContext('2d');
  c.drawImage(l.bitmap, -Math.floor((x - l.x) / l.scale), -Math.floor((y - l.y) / l.scale));
  return c.getImageData(0, 0, 1, 1).data[3];
}, [id, x, y]);
let S;
const at = async (x, y) => { const b = await page.locator('#view').boundingBox(); return [b.x + (x * b.width) / S.w, b.y + (y * b.height) / S.h]; };
const go = async (...points) => {
  await page.mouse.move(...await at(...points[0]));
  await page.mouse.down();
  for (const p of points.slice(1)) await page.mouse.move(...await at(...p), { steps: 6 });
};
const brush = async (...points) => { await go(...points); await page.mouse.up(); };
const size = (css) => page.locator('#size').fill(String(css));
const undo = () => page.keyboard.press('Meta+z');
const idle = () => page.waitForFunction(() => !document.getElementById('undo').disabled, null, { timeout: 20000 });
const row = (key) => page.locator(`[data-key="${key}-row"]`).click();

await page.goto(process.env.EDITOR_URL || 'http://localhost:5199/');
await page.waitForFunction(() => window.editor?.state().ready, null, { timeout: 30000 });
await page.click('#samples button:nth-child(1)');
await page.waitForTimeout(300); await page.click('#get-yes'); // the page has scrolled to the editor by then
await page.waitForFunction(() => window.editor.state().summary?.total, null, { timeout: 40000 });
S = await state();
const van = S.layers.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a));
console.log('layers:', S.layers.map((l) => `${l.label} ${l.w}x${l.h}`).join(', '));
const css = (await page.locator('#view').boundingBox()).width / S.w;
const R = 40 / 2 / css + 3;
await keep('start');

const mid = [van.x + van.w * 0.6, van.y + van.h * 0.45];
await page.keyboard.press('e');
assert.equal(await page.isVisible('#brush'), true);
await size(40);
await brush(mid);
let c = await changed('start', ...mid, R);
console.log('erased a dot:', c);
assert.ok(c.in > 50); assert.equal(c.out, 0); assert.equal(await alpha(van.id, ...mid), 0);
assert.deepEqual((await state()).selected, [van.id]); ok('erase takes a dot out of the layer under it, and nothing else');
await shot('erase');
assert.ok((await state()).holes.includes(van.id)); assert.equal(await page.isDisabled('#ai'), false); ok('AI fill can redo what shows through');
await page.keyboard.press('r');
await brush(mid, [mid[0] + 5, mid[1]]);
c = await changed('start'); console.log('restored:', c); assert.ok(c.out < 0.02); assert.ok(await alpha(van.id, ...mid) > 250); ok('restore brings it back');
await undo(); await undo(); assert.equal((await changed('start')).out, 0); assert.equal((await state()).steps, 0); ok('undo, one step per stroke');

// Past the edge: a bit of wall above the bonnet comes along.
const wall = [van.x + 12, van.y + 12];
assert.equal(await alpha(van.id, ...wall), 0);
await brush([van.x + 60, van.y + 60], wall, [van.x - 15, van.y - 25]);
let l = (await state()).layers.find((o) => o.id === van.id);
console.log('grew from', van.w, van.h, 'to', l.w, l.h, 'at', l.x - van.x, l.y - van.y);
assert.ok(l.x < van.x && l.y < van.y && l.w > van.w && l.w < van.w + 60); assert.ok(await alpha(van.id, ...wall) > 250);
c = await changed('start'); assert.ok(c.out < 0.02); ok('restore reaches past the edge, and the picture stays the same');
await page.keyboard.press('v');
await brush(mid, [mid[0] + 50, mid[1] + 30]);
assert.ok(await alpha(van.id, wall[0] + 50, wall[1] + 30) > 250); ok('the new part moves with the layer');
await shot('moved');
// Erase while it is away from home; it must still be gone after Reset.
await page.keyboard.press('e');
await brush([mid[0] + 50, mid[1] + 30]);
await page.click('#reset');
c = await changed('start', ...mid, R); console.log('erased away from home, then reset:', c); assert.ok(c.in > 50 && c.out < 0.02); ok('reset keeps what was erased');
for (let i = 0; i < 4; i++) await undo();
assert.equal((await changed('start')).out, 0); assert.equal((await state()).steps, 0); ok('undo all of it');

// Escape, and a stroke that misses.
await go(mid, [mid[0] + 40, mid[1]]); await page.keyboard.press('Escape'); await page.mouse.up();
assert.equal((await changed('start')).out, 0); assert.equal((await state()).steps, 0); ok('Escape drops the stroke');
await row(`l${van.id}`); await brush([S.w * 0.1, S.h * 0.05]);
assert.match(await page.textContent('#status'), /didn’t touch/); assert.equal((await state()).steps, 0); ok('a stroke beside the layer says so');

// The background: take the lamp off the wall.
await row('bg');
assert.match(await page.textContent('#brush-on'), /Background/);
const lamp = [S.w * 0.188, S.h * 0.243];
await size(64);
const t = Date.now();
await go([lamp[0] - 15, lamp[1]], [lamp[0] + 15, lamp[1]]); await shot('background-during'); await page.mouse.up();
await brush([S.w * 0.6, S.h * 0.85]); // a second one while the first is still running
await page.waitForFunction(() => window.editor.state().history.length === 2, null, { timeout: 20000 }); await idle();
console.log('two spots filled in', Date.now() - t, 'ms');
c = await changed('start', ...lamp, 75); console.log('lamp:', c); assert.ok(c.in > 5 && c.out < 0.6); await shot('background');
await undo(); await keep('lamp');
await brush([S.w * 0.1, S.h * 0.92], [S.w * 0.9, S.h * 0.9]); await page.waitForFunction(() => window.editor.state().history.length === 2, null, { timeout: 20000 }); await idle();
await undo(); assert.equal((await changed('lamp')).out, 0); ok('a long stroke is one step');
await page.keyboard.press('r');
await brush([lamp[0] - 25, lamp[1]], [lamp[0] + 25, lamp[1]]); await idle();
await page.waitForFunction(() => window.editor.state().history.length === 2, null, { timeout: 20000 });
c = await changed('start'); console.log('lamp restored:', c); assert.ok(c.out < 0.1); ok('background: erase fills in, restore brings the photo back');
await undo(); assert.equal((await changed('lamp')).out, 0); await undo(); assert.equal((await changed('start')).out, 0); ok('undo on the background');

// A part cut out of the van stays in its place when the van grows.
await page.keyboard.press('w');
await brush([van.x + van.w * 0.52, van.y + van.h * 0.12], [van.x + van.w * 0.97, van.y + van.h * 0.85]);
await page.waitForFunction((n) => window.editor.state().layers.length > n, S.layers.length, { timeout: 20000 }); await idle();
const before = await state(); await keep('split');
assert.equal(before.layers.length, S.layers.length + 1); assert.deepEqual(before.holes, []);
await row(`l${van.id}`); await page.keyboard.press('r'); await size(40);
await brush([van.x + 60, van.y + 60], [van.x - 15, van.y - 25]);
assert.deepEqual((await state()).holes, []);
const part = before.layers.find((o) => !S.layers.some((k) => k.id === o.id));
await row(`l${part.id}`); await brush([part.x + 10, part.y + 10], [part.x - 20, part.y - 20]);
assert.deepEqual((await state()).holes, []); c = await changed('split'); console.log('van and part both grew:', c); assert.ok(c.out < 0.05);
await undo(); await undo(); assert.equal((await changed('split')).out, 0); ok('a part and its layer can both grow');

assert.deepEqual(problems, []); ok('no errors on the page');
await ctx.close();
