// The ways to select: the menu, exact shapes, the lassos, and how well the magnetic one follows an edge.
// Usage: EDITOR_URL=http://localhost:4173/photo-editor node scripts/check-select.mjs <out folder> [webkit path]
import { chromium, webkit } from 'playwright';
import assert from 'node:assert/strict';
import path from 'node:path';

const [out, safari] = process.argv.slice(2);
const options = { headless: true, viewport: { width: 1400, height: 900 } };
const ctx = safari ? await webkit.launchPersistentContext(path.join(out, '.profile-wk'), { ...options, executablePath: safari }) : await chromium.launchPersistentContext(path.join(out, '.profile'), { ...options, channel: 'chrome', args: ['--enable-unsafe-webgpu'] });
await ctx.route(/\/api\/send/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' })); // tests aren't counted
const page = await ctx.newPage();
page.setDefaultTimeout(30000);
const problems = [];
page.on('pageerror', (e) => problems.push(e.message));
page.on('dialog', (d) => d.accept());
const ok = (t) => console.log('ok', t);
const shot = (n) => page.screenshot({ path: path.join(out, `select-${n}.png`) });
const count = () => page.evaluate(() => window.editor.state().layers.length);
const layers = (n) => page.waitForFunction((k) => window.editor.state().layers.length === k && !document.getElementById('undo').disabled, n, { timeout: 90000 });
const undo = async (n) => { await page.keyboard.press('Meta+z'); await page.waitForFunction((k) => window.editor.state().layers.length === k, n); };
const status = () => page.textContent('#status');
const mode = async (name) => { await page.click('#pick'); await page.click(`[data-mode=${name}]`); assert.equal(await page.isVisible('#modes'), false); assert.equal(await page.getAttribute('#pick', 'aria-pressed'), 'true'); };
let v; let s;
const measure = async () => { v = await page.locator('#view').boundingBox(); s = v.width / await page.evaluate(() => window.editor.state().doc.w); };
const at = ([x, y]) => [v.x + x * s, v.y + y * s];
const drag = async (points, keys = []) => {
  for (const k of keys) await page.keyboard.down(k);
  await page.mouse.move(...at(points[0])); await page.mouse.down();
  for (const p of points.slice(1)) await page.mouse.move(...at(p));
  await page.mouse.up(); for (const k of keys) await page.keyboard.up(k);
};
/** The selected layer: its box, and how much of the box is solid. */
const cut = () => page.evaluate(() => {
  const st = window.editor.state(); const l = st.layers.find((o) => o.id === st.selected[0]); const { width: w, height: h } = l.bitmap;
  const c = new OffscreenCanvas(w, h).getContext('2d'); c.drawImage(l.bitmap, 0, 0); const d = c.getImageData(0, 0, w, h).data; let n = 0; for (let i = 3; i < d.length; i += 4) n += d[i] / 255;
  return { label: l.label, x: l.x, y: l.y, w, h, full: n / (w * h) };
});
const near = (a, b, d) => assert.ok(Math.abs(a - b) <= d, `${a} should be about ${b}`);
/** Two pictures are the same: the photo, and what the editor shows. */
const changed = () => page.evaluate(() => {
  const { photo, doc } = window.editor.state(); const px = (f) => { const c = new OffscreenCanvas(doc.w, doc.h).getContext('2d'); f(c); return c.getImageData(0, 0, doc.w, doc.h).data; };
  const a = px((c) => c.drawImage(photo, 0, 0)); const b = px((c) => window.editor.paint(c)); let n = 0; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 8) n++; return (100 * n) / a.length;
});

try {
  await page.goto(process.env.EDITOR_URL); await page.waitForFunction(() => window.editor?.state().ready, null, { timeout: 60000 });
  // A blob with a known outline on a restless background.
  const blob = await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 1200; c.height = 900; const g = c.getContext('2d'); const d = g.createImageData(1200, 900); let r = 7;
    for (let i = 0; i < d.data.length; i += 4) { r = (r * 16807) % 2147483647; const x = (i / 4) % 1200; const n = (r % 40) + 90 + 25 * Math.sin(x / 90); d.data.set([n, n + 10, n + 30, 255], i); }
    g.putImageData(d, 0, 0); g.beginPath(); for (let t = 0; t < 360; t++) { const a = (t * Math.PI) / 180; const q = 260 + 45 * Math.sin(3 * a); g.lineTo(600 + q * Math.cos(a), 450 + q * Math.sin(a)); } g.fillStyle = '#c8642d'; g.fill();
    return c.toDataURL().split(',')[1];
  });
  await page.setInputFiles('#file', { name: 'blob.png', mimeType: 'image/png', buffer: Buffer.from(blob, 'base64') }); await page.waitForFunction(() => window.editor.state().doc?.w === 1200); await page.waitForTimeout(400); await measure();

  await page.hover('#pick'); await page.waitForSelector('#modes', { state: 'visible' }); await shot('menu');
  await page.mouse.move(...at([600, 850])); await page.waitForSelector('#modes', { state: 'hidden' }); assert.equal(await page.getAttribute('#pick', 'aria-pressed'), 'false'); ok('the menu opens when the mouse rests on it, and goes away');
  await page.focus('#pick'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); assert.equal(await page.evaluate(() => document.activeElement.dataset.mode), 'box'); await page.keyboard.press('Escape'); assert.equal(await page.isVisible('#modes'), false); assert.equal(await page.evaluate(() => document.activeElement.id), 'pick');
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('End'); await page.keyboard.press('Enter'); assert.match(await status(), /^Magnetic/); assert.equal(await page.getAttribute('[data-mode=magnet]', 'aria-checked'), 'true'); await page.keyboard.press('Shift+W'); assert.match(await status(), /Click what you want/); await page.keyboard.press('Shift+W'); assert.match(await status(), /^Rectangle/); ok('with the keyboard, and Shift+W for the next one');

  await mode('box'); await drag([[100, 100], [200, 220], [300, 260]]);
  if (await page.isVisible('#get-need')) await page.click('#get-some');
  await layers(1); let l = await cut(); near(l.x, 100, 2); near(l.y, 100, 2); near(l.w, 200, 3); near(l.h, 160, 3); assert.ok(l.full > 0.98); assert.equal(l.label, 'selection'); assert.ok(await changed() < 0.05, `${await changed()}`); await undo(0); assert.equal(await changed(), 0); ok('rectangle: exactly that, nothing looks different, and undo');
  await mode('oval'); await drag([[100, 100], [250, 180], [300, 220]], ['Shift']); await layers(1); l = await cut(); near(l.w, 200, 3); near(l.h, 200, 3); near(l.full, Math.PI / 4, 0.02); await undo(0); ok('circle, round with Shift');
  await mode('oval'); await page.mouse.click(...at([100, 100])); assert.match(await status(), /too small/); assert.equal(await count(), 0); await drag([[2, 2], [600, 400], [1198, 898]]); await layers(1); await undo(0); await mode('box'); await drag([[0, 0], [600, 400], [1200, 900]]); assert.match(await status(), /nearly the whole/); ok('too small and too big');

  await mode('lasso'); await page.mouse.move(...at([100, 600])); await page.mouse.down(); for (const p of [[200, 580], [300, 700], [220, 820]]) await page.mouse.move(...at(p)); await shot('lasso'); await page.keyboard.press('Escape'); await page.mouse.up(); assert.equal(await count(), 0);
  await drag([[100, 600], [300, 600], [300, 800], [100, 800]]); await layers(1); l = await cut(); near(l.w, 200, 3); near(l.h, 200, 3); await undo(0); ok('lasso, and Escape');

  await mode('polygon'); for (const p of [[100, 100], [300, 100], [340, 340], [300, 300]]) await page.mouse.click(...at(p)); await page.mouse.move(...at([200, 200])); await page.keyboard.press('Backspace'); await page.keyboard.press('Meta+z'); await page.mouse.click(...at([300, 300])); await page.mouse.move(...at([200, 300])); await shot('polygon'); await page.waitForTimeout(450); await page.mouse.click(...at([101, 101]));
  await layers(1); l = await cut(); near(l.w, 200, 3); near(l.h, 200, 3); near(l.full, 0.5, 0.02); await undo(0); ok('polygon: corners, two taken back, finished at the first');
  await mode('polygon'); for (const p of [[100, 100], [300, 100]]) await page.mouse.click(...at(p)); await page.waitForTimeout(500); await page.mouse.dblclick(...at([300, 300])); await layers(1); near((await cut()).full, 0.5, 0.03); await undo(0); ok('a double click finishes too'); await page.waitForTimeout(450);

  // How much of the cut-out and the real blob is the same (1 is perfect).
  const match = () => page.evaluate(() => {
    const st = window.editor.state(); const k = st.layers.find((o) => o.id === st.selected[0]); const draw = (f) => { const c = new OffscreenCanvas(1200, 900).getContext('2d'); f(c); return c.getImageData(0, 0, 1200, 900).data; };
    const a = draw((c) => c.drawImage(k.bitmap, k.x, k.y)); const b = draw((c) => { c.beginPath(); for (let t = 0; t < 360; t++) { const n = (t * Math.PI) / 180; const q = 260 + 45 * Math.sin(3 * n); c.lineTo(600 + q * Math.cos(n), 450 + q * Math.sin(n)); } c.fill(); });
    let and = 0; let or = 0; for (let i = 3; i < a.length; i += 4) { and += a[i] > 127 && b[i] > 127; or += a[i] > 127 || b[i] > 127; } return and / or;
  });
  const sloppy = Array.from({ length: 121 }, (_, i) => { const a = (i * 3 * Math.PI) / 180; const q = 260 + 45 * Math.sin(3 * a) + 9 * Math.sin(i * 1.7); return [600 + q * Math.cos(a), 450 + q * Math.sin(a)]; });
  await mode('lasso'); await drag(sloppy); await layers(1); const free = await match(); await undo(0);
  await mode('magnet'); let t = Date.now(); await drag(sloppy); const took = Date.now() - t; await layers(1); const held = await match(); await shot('magnet-done'); await undo(0); await page.waitForTimeout(450);
  await mode('magnet'); await page.mouse.click(...at(sloppy[0])); for (const [i, p] of sloppy.slice(0, -1).entries()) { await page.mouse.move(...at(p)); if (i && i % 40 === 0) await page.mouse.click(...at(p)); if (i === 90) await shot('magnet'); } await page.mouse.click(...at(sloppy[0])); await layers(1); const clicked = await match(); await undo(0);
  console.log(`the same shape as the real one: by hand ${free.toFixed(4)}, magnetic ${held.toFixed(4)}, with clicks ${clicked.toFixed(4)}; ${(took / 121).toFixed(1)} ms a move`);
  assert.ok(held > 0.985 && clicked > 0.985 && held > free); assert.ok(took / 121 < 60); ok('the magnetic lasso clings to the edge');
  // Nodes: the line drops them by itself, and Esc lets go of the closest one, then more along the line.
  const nodes = () => page.evaluate(() => window.editor.state().trace?.nodes ?? null); const follow = async (a, b) => { for (const p of sloppy.slice(a, b)) await page.mouse.move(...at(p)); }; const esc = () => page.keyboard.press('Escape');
  await page.waitForTimeout(450); await mode('magnet'); await page.mouse.click(...at(sloppy[0])); await follow(1, 60); let n = await nodes(); assert.ok(n.length > 8, `${n.length} nodes`); assert.equal(n.filter((q) => q.next).length, 1); assert.ok(n.at(-1).next); const before = n.length;
  for (const p of [[300, 470], [260, 520], [210, 600], [200, 700]]) await page.mouse.move(...at(p), { steps: 4 }); const wrong = (await nodes()).length; assert.ok(wrong > before); await shot('magnet-wrong');
  await esc(); assert.equal((await nodes()).length, wrong - 1); for (let k = 0; k < 40 && (await nodes()).length > before - 2; k++) await esc(); n = await nodes(); assert.equal(n.length, before - 2); await shot('magnet-released');
  await page.mouse.move(...at([250, 600]), { steps: 3 }); assert.equal((await nodes()).length, n.length); ok('a wrong turn: Esc takes it back node by node, and the loose line makes no new ones');
  const last = (await nodes()).at(-1); const from = sloppy.reduce((b, p, k) => (Math.hypot(p[0] - last.x, p[1] - last.y) < Math.hypot(sloppy[b][0] - last.x, sloppy[b][1] - last.y) ? k : b), 0);
  await follow(from + 2, 121); await page.mouse.click(...at(sloppy[0])); await layers(1); const mended = await match(); assert.ok(mended > 0.985, `${mended}`); await undo(0); ok(`and then on along the edge: ${mended.toFixed(4)}`);
  // Going back over the line to where it went wrong: one press releases everything after that spot.
  await page.waitForTimeout(450); await mode('magnet'); await page.mouse.click(...at(sloppy[0])); await follow(1, 60); const all = (await nodes()).length; for (let k = 58; k >= 30; k--) await page.mouse.move(...at(sloppy[k])); await esc(); n = await nodes(); assert.ok(n.length < all * 0.62 && n.length > all * 0.3, `${n.length} of ${all}`); ok('back along the line, Esc lets go from there');
  // Loose, the closest one goes, wherever the mouse is.
  await page.mouse.move(...at([600, 450])); await page.mouse.move(...at(sloppy[12])); const c = (await nodes()).findIndex((q) => q.next); assert.ok(c > 0 && c < n.length - 1); await esc(); assert.equal((await nodes()).length, c); ok('the closest node to the mouse');
  for (let k = 0; k < 30 && await nodes(); k++) await esc(); assert.equal(await nodes(), null); assert.equal(await page.getAttribute('#pick', 'aria-pressed'), 'true'); ok('all the way back to nothing');
  await page.mouse.move(...at(sloppy[0])); await page.mouse.down(); await follow(1, 40); const down = (await nodes()).length; await esc(); await esc(); assert.equal((await nodes()).length, down - 2); await follow(38, 121); await page.mouse.up(); await layers(1); assert.ok(await match() > 0.98, `${await match()}`); await undo(0); ok('also with the button held down');

  // From a layer: only the part.
  await mode('box'); await drag([[400, 250], [600, 400], [800, 650]]); await layers(1); await mode('oval'); await drag([[500, 350], [600, 400], [700, 550]]); await layers(2); l = await cut(); assert.match(l.label, /^part of/); near(l.w, 200, 3); assert.ok(await changed() < 0.3, `${await changed()}`); await undo(1); await undo(0); ok('out of another layer');

  // Zoomed in and cropped, the shape still lands where it was drawn.
  await page.keyboard.press('v'); await mode('box'); await page.click('#zoom-in'); await page.click('#zoom-in'); await measure(); await drag([[500, 400], [600, 450], [650, 520]]); await layers(1); l = await cut(); near(l.x, 500, 2); near(l.w, 150, 3); await undo(0); ok('zoomed in');

  await page.setViewportSize({ width: 390, height: 780 }); await page.waitForTimeout(400); await page.click('#pick'); const m = await page.locator('#modes').boundingBox(); assert.ok(m.x >= 0 && m.x + m.width <= 390); assert.ok(await page.evaluate(() => [...document.querySelectorAll('#modes button')].every((b) => { const r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); })), 'something covers the menu'); await shot('phone'); await page.click('[data-mode=lasso]'); ok('on a phone');
  assert.deepEqual(problems, []); ok('no errors');
} catch (err) { console.log(await status().catch(() => ''), problems); await shot('failed').catch(() => {}); throw err; }
await ctx.close();
