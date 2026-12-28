// Zoom, pan, pinch and full screen, and the tools while zoomed in. Usage: node scripts/check-zoom.mjs <out folder>
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import path from 'node:path';

const out = process.argv[2];
const ctx = await chromium.launchPersistentContext(path.join(out, '.profile'), { channel: 'chrome', headless: true, viewport: { width: 1400, height: 900 }, args: ['--enable-unsafe-webgpu'] });
await ctx.route(/\/api\/send/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' })); // tests aren't counted
const page = await ctx.newPage();
const problems = [];
page.on('pageerror', (e) => problems.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
const ok = (t) => console.log('ok', t);
const shot = (name) => page.screenshot({ path: path.join(out, `zoom-${name}.png`) });
const state = () => page.evaluate(() => {
  const s = window.editor.state();
  return { zoom: s.zoom, w: s.doc.w, h: s.doc.h, steps: s.history.length, selected: s.selected, layers: s.layers.map((l) => ({ id: l.id, x: l.x, y: l.y, w: l.bitmap.width, h: l.bitmap.height, scale: l.scale })) };
});
const boxOf = (sel) => page.locator(sel).boundingBox();
/** Window position to photo pixels, and back. */
const under = async (x, y) => { const b = await boxOf('#view'); const { zoom: z } = await state(); return [(x - b.x) / z.s, (y - b.y) / z.s]; };
const near = (a, b, slack) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) <= slack, `${a} is not near ${b}`));
const wheel = async (dx, dy, key) => { if (key) await page.keyboard.down(key); await page.mouse.wheel(dx, dy); await page.waitForTimeout(60); if (key) await page.keyboard.up(key); };

await page.goto(process.env.EDITOR_URL || 'http://localhost:5199/');
await page.waitForFunction(() => window.editor?.state().ready, null, { timeout: 30000 });
assert.equal(await page.isVisible('#zoom'), false);
await page.click('#samples button:nth-child(1)');
await page.waitForTimeout(300); await page.click('#get-yes'); // the page has scrolled to the editor by then
await page.waitForFunction(() => window.editor.state().summary?.total, null, { timeout: 40000 });
const start = await state();
const stage = await boxOf('#stage');
const v = await boxOf('#view');
near([v.x - stage.x, v.y - stage.y], [stage.width - v.width - (v.x - stage.x), 16], 1); ok('a photo opens fitted, in the middle');

const spot = [Math.round(v.x + 640 * start.zoom.s), Math.round(v.y + 560 * start.zoom.s)]; // the van's side
await page.mouse.move(...spot);
await wheel(0, -50, 'Control');
const p = await under(...spot); // from here on, rounding to screen pixels is less than a photo pixel
for (let i = 0; i < 3; i++) await wheel(0, -50, 'Control');
let z = (await state()).zoom.s;
console.log('zoom', start.zoom.s.toFixed(2), '->', z.toFixed(2)); assert.ok(z > start.zoom.s * 5);
near(await under(...spot), p, 0.8); ok('zooming keeps what is under the mouse there');
let a = await boxOf('#view');
await wheel(40, 70);
let b = await boxOf('#view'); near([b.x - a.x, b.y - a.y], [-40, -70], 1); ok('the wheel moves the photo');

// Space: with the Erase button still focused from a click, it must pan and not press the button.
await page.click('#erase');
await page.mouse.move(...spot);
await page.keyboard.down('Space');
assert.equal(await page.getAttribute('#stage', 'data-cursor'), 'grab');
await page.mouse.down(); await page.mouse.move(spot[0] + 60, spot[1] + 30, { steps: 3 }); await page.mouse.up(); await page.keyboard.up('Space');
a = await boxOf('#view'); near([a.x - b.x, a.y - b.y], [60, 30], 1);
assert.equal((await state()).steps, 0); assert.equal(await page.getAttribute('#stage', 'data-cursor'), 'brush'); ok('Space and drag moves the photo, then the brush is back');
await page.mouse.down({ button: 'middle' }); await page.mouse.move(spot[0] + 30, spot[1] + 10, { steps: 3 }); await page.mouse.up({ button: 'middle' });
b = await boxOf('#view'); near([b.x - a.x, b.y - a.y], [-30, -20], 1); ok('so does the middle button');

// A brush of the same size on screen is finer in the photo.
await page.locator('#layers .pickrow').first().click();
const hit = [spot[0] + 40, spot[1] + 40];
const q = (await under(...hit)).map(Math.round);
await page.mouse.move(...hit); await page.mouse.down(); await shot('erase'); await page.mouse.up();
const gone = await page.evaluate(() => {
  const { doc, photo } = window.editor.state();
  const px = (f) => { const c = new OffscreenCanvas(doc.w, doc.h).getContext('2d'); f(c); return c.getImageData(0, 0, doc.w, doc.h).data; };
  const one = px((c) => c.drawImage(photo, 0, 0)), two = px((c) => window.editor.paint(c));
  let x0 = 1e9, x1 = 0, y0 = 1e9, y1 = 0;
  for (let i = 0; i < one.length; i += 4) if (Math.abs(one[i] - two[i]) + Math.abs(one[i + 1] - two[i + 1]) > 8) {
    const x = (i / 4) % doc.w, y = Math.floor(i / 4 / doc.w);
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  return [x0, x1, y0, y1];
});
z = (await state()).zoom.s;
console.log('erased', gone, 'around', q, 'with a radius of', (18 / z).toFixed(1));
near([gone[0], gone[1], gone[2], gone[3]], [q[0] - 18 / z, q[0] + 18 / z, q[1] - 18 / z, q[1] + 18 / z], 3); ok('the brush lands where the ring is');
await page.keyboard.press('Meta+z'); assert.equal((await state()).steps, 0);

// Moving a layer while zoomed in: the screen distance divided by the zoom.
await page.keyboard.press('v');
await page.mouse.move(...hit); await page.mouse.down(); await page.mouse.move(hit[0] + 80, hit[1] + 40, { steps: 4 }); await page.mouse.up();
let s = await state(); near([s.layers[0].x - start.layers[0].x, s.layers[0].y - start.layers[0].y], [80 / z, 40 / z], 0.1); ok('dragging follows the mouse');
await page.keyboard.press('Meta+z');

// Keys and buttons.
await page.keyboard.press('1'); assert.equal(await page.textContent('#zoom-now'), '100%');
await page.keyboard.press('+'); assert.equal(await page.textContent('#zoom-now'), '150%');
await page.click('#zoom-out'); await page.click('#zoom-out'); assert.equal(await page.textContent('#zoom-now'), '67%');
await page.keyboard.press('Meta+0'); near([(await state()).zoom.s], [start.zoom.s], 0.001); assert.equal(await page.getAttribute('#zoom-fit', 'aria-pressed'), 'true');
assert.equal((await state()).steps, 0); ok('keys and buttons');
await page.setViewportSize({ width: 1100, height: 700 }); await page.waitForTimeout(150);
assert.ok((await state()).zoom.s < start.zoom.s); near([(await boxOf('#view')).y - (await boxOf('#stage')).y], [16], 1); ok('a fitted photo follows the window size');
// The photo can't be lost: scroll far away.
await page.keyboard.press('1'); await page.mouse.move(400, 400); await wheel(9000, 9000);
a = await boxOf('#view'); b = await boxOf('#stage'); assert.ok(a.x + a.width >= b.x + b.width / 2 - 1 && a.y + a.height >= b.y + b.height / 2 - 1); ok('the photo cannot be scrolled out of sight');
await page.keyboard.press('0');

// The corner of a layer that reaches outside the photo can still be grabbed.
await page.keyboard.press('v'); await page.setViewportSize({ width: 1400, height: 900 }); await page.waitForTimeout(150);
await page.locator('#layers .pickrow').first().click();
const corner = async () => { const n = await state(); const c = await boxOf('#view'); const l = n.layers[0]; return [c.x + (l.x + l.w * l.scale) * n.zoom.s, c.y + (l.y + l.h * l.scale) * n.zoom.s]; };
const from = await corner();
await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move(from[0] + 60, from[1] + 30, { steps: 3 }); await page.mouse.up();
const far = await corner(); assert.ok(far[0] > (await boxOf('#view')).x + (await boxOf('#view')).width);
await shot('corner');
const big = (await state()).layers[0].scale;
await page.mouse.move(...far); await page.mouse.down(); await page.mouse.move(far[0] - 60, far[1] - 30, { steps: 3 }); await page.mouse.up();
assert.ok((await state()).layers[0].scale < big); ok('a corner outside the photo can be dragged');
while ((await state()).steps) await page.keyboard.press('Meta+z');

// Two fingers, starting while one of them already draws.
const cdp = await ctx.newCDPSession(page);
const touch = (type, ...points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
await page.keyboard.press('e');
const c = [stage.x + stage.width / 2, stage.y + stage.height / 2];
z = (await state()).zoom.s;
await touch('touchStart', [c[0] - 50, c[1]]);
await touch('touchStart', [c[0] - 50, c[1]], [c[0] + 50, c[1]]);
for (const d of [80, 120, 150]) await touch('touchMove', [c[0] - d, c[1]], [c[0] + d, c[1]]);
await touch('touchEnd');
s = await state(); console.log('pinch', z.toFixed(2), '->', s.zoom.s.toFixed(2)); near([s.zoom.s / z], [3], 0.1); assert.equal(s.steps, 0); ok('two fingers zoom, without leaving a mark');
await page.keyboard.press('0');

// Full screen.
await page.click('#full'); await page.waitForFunction(() => document.fullscreenElement && document.getElementById('full').getAttribute('aria-pressed') === 'true');
await page.waitForTimeout(200); await shot('full');
assert.equal(await page.isVisible('#layers'), true);
await page.keyboard.press('f'); await page.waitForFunction(() => !document.fullscreenElement); ok('full screen, on and off');

assert.deepEqual(problems, []); ok('no errors on the page');
await ctx.close();
