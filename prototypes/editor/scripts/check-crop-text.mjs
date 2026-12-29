// Cropping and text, up to a finished post. Usage: node scripts/check-crop-text.mjs <out folder>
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
const ok = (t) => console.log('ok', t);
const shot = (name) => page.screenshot({ path: path.join(out, `ct-${name}.png`) });
const state = () => page.evaluate(() => {
  const s = window.editor.state();
  return { zoom: s.zoom.s, crop: s.doc.crop, w: s.doc.w, h: s.doc.h, steps: s.history.length, selected: s.selected, layers: s.layers.map((l) => ({ id: l.id, label: l.label, x: l.x, y: l.y, w: l.bitmap.width, h: l.bitmap.height, scale: l.scale, text: l.text })) };
});
const at = async (x, y) => { const b = await page.locator('#view').boundingBox(); const s = await state(); const f = (await page.getAttribute('#crop', 'aria-pressed')) === 'true' || !s.crop ? { x: 0, y: 0 } : s.crop; return [b.x + (x - f.x) * s.zoom, b.y + (y - f.y) * s.zoom]; };
const drag = async (a, b, last = true) => { await page.mouse.move(...await at(...a)); await page.mouse.down(); await page.mouse.move(...await at(...b), { steps: 5 }); if (last) await page.mouse.up(); };
const undo = () => page.keyboard.press('Meta+z');
const near = (a, b, slack) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) <= slack, `${a} is not near ${b}`));
const text = async () => (await state()).layers.findLast((l) => l.text);
const save = async () => {
  const [d] = await Promise.all([page.waitForEvent('download'), page.click('#save').then(() => page.click('#pic-save'))]);
  const file = path.join(out, 'post.png');
  await d.saveAs(file);
  const b = await (await import('node:fs/promises')).readFile(file);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
};

await page.goto(process.env.EDITOR_URL || 'http://localhost:5199/');
await page.waitForFunction(() => window.editor?.state().ready, null, { timeout: 30000 });
await page.keyboard.press('t'); assert.equal(await page.getAttribute('#move', 'aria-pressed'), 'true'); ok('no text or crop without a photo');
await page.click('#samples button:nth-child(1)');
await page.waitForTimeout(300); await page.click('#get-yes'); // the page has scrolled to the editor by then
await page.waitForFunction(() => window.editor.state().summary?.total, null, { timeout: 40000 });
const start = await state();
const { w: W, h: H } = start;

// Crop: free, by a corner; then a shape.
await page.keyboard.press('c');
await drag([0, 0], [200, 300]);
await page.keyboard.press('Enter');
let s = await state(); near([s.crop.x, s.crop.y, s.crop.w, s.crop.h], [200, 300, W - 200, H - 300], 3); assert.equal(s.steps, 1);
assert.deepEqual(await page.evaluate(() => [document.getElementById('view').width, document.getElementById('view').height]), [s.crop.w, s.crop.h]); ok('crop by a corner');
assert.deepEqual(await save(), [s.crop.w, s.crop.h]); ok('the saved picture has that size');
await page.keyboard.press('c'); await page.selectOption('#ratio', '16:9');
await drag([W / 2, H / 2], [W / 2, H / 2 - 700]); // to the top
await shot('crop');
await page.click('#crop-ok');
s = await state(); near([s.crop.w / s.crop.h, s.crop.w, s.crop.y], [16 / 9, W, 0], 0.01); assert.equal(s.steps, 2); ok('the whole photo is still there for another crop');
await page.keyboard.press('c'); await page.selectOption('#ratio', '1:1');
await drag([W, W + (H - W) / 2], [W - 300, W]); // some corner, keeps its shape
await page.keyboard.press('Escape');
assert.deepEqual((await state()).crop, s.crop); assert.equal((await state()).steps, 2); ok('Escape leaves the crop as it was');
await undo(); await undo(); assert.equal((await state()).crop, null); ok('undo');

// Dragging and picking still land in the right place in a cropped photo.
await page.keyboard.press('c'); await page.selectOption('#ratio', '1:1');
await drag([W / 2, H / 2], [W / 2, H / 2 + 60]);
await page.keyboard.press('Enter');
s = await state(); assert.equal(s.crop.w, s.crop.h); const crop = s.crop;
await drag([600, 700], [650, 660]);
near([(await state()).layers[0].x - start.layers[0].x, (await state()).layers[0].y - start.layers[0].y], [50, -40], 1); ok('dragging in a cropped photo');
await undo();

// Text.
await page.keyboard.press('t');
await page.mouse.click(...await at(crop.x + crop.w / 2, crop.y + 150));
await page.waitForFunction(() => document.activeElement.id === 't-string');
let t = await text(); near([t.x + t.text.ax, t.y + t.h / 2], [crop.x + crop.w / 2, crop.y + 150], 3); ok('a click puts text there, ready to type');
const steps = (await state()).steps;
await page.keyboard.type('LOUD CRAFT, vet å cet');
t = await text(); assert.equal(t.text.string, 'LOUD CRAFT, vet å cet'); assert.equal(t.label, 'LOUD CRAFT, vet å cet'); assert.equal((await state()).steps, steps + 1);
near([t.x + t.text.ax], [crop.x + crop.w / 2], 0.6); ok('typing (tool letters and space too) is one step, and stays centred');
await page.locator('#t-string').fill('LOUD\nCRAFT');
await page.locator('#t-size').fill('230');
await page.selectOption('#t-font', 'marker'); const marker = (await text()).w; await page.selectOption('#t-font', 'bebas'); assert.notEqual((await text()).w, marker); ok('fonts differ');
await page.locator('#t-outline').fill('8'); await page.locator('#t-shadow-colour').fill('#0a6cff');
t = await text(); assert.equal(t.text.shadowColour, '#0a6cff'); assert.equal(t.text.outline, 8);
await page.keyboard.press('Escape');
await page.locator('#view').focus();
// Resizing by the corner: sharp again afterwards.
const c = [t.x + t.w, t.y + t.h];
await drag(c, [c[0] + 60, c[1] + 60]);
const big = await text(); console.log('size', t.text.size, '->', Math.round(big.text.size), 'scale', big.scale); assert.ok(big.text.size > t.text.size * 1.05); assert.equal(big.scale, 1); near([big.x, big.y], [t.x, t.y], 3); ok('a bigger text is drawn again');
await undo(); near([(await text()).text.size], [t.text.size], 0.01);
await shot('text');
// Behind the van: text is a layer like any other.
await page.click('[data-do=down]');
s = await state(); assert.ok(s.layers[0].text); await page.mouse.move(5, 5); await shot('behind');
assert.deepEqual(await save(), [crop.w, crop.h]);
await undo();

// Double-click, and a text without words.
t = await text();
await page.locator('#view').click({ position: { x: 5, y: 5 } }); assert.equal(await page.isVisible('#text-panel'), false);
await page.mouse.dblclick(...await at(t.x + t.w / 2, t.y + t.h / 2)); await page.waitForFunction(() => document.activeElement.id === 't-string'); ok('double-click to change a text');
await page.locator('#t-string').fill(''); await page.keyboard.press('Escape');
assert.equal(await text(), undefined); await undo(); assert.equal((await text()).text.string, 'LOUD\nCRAFT'); ok('empty text goes away, undo brings it back');
// Erasing makes it a picture.
await page.keyboard.press('e'); await page.mouse.click(...await at(t.x + t.w / 2, t.y + t.h / 4));
assert.equal(await text(), undefined); assert.match(await page.textContent('#status'), /picture now/); await undo(); assert.ok(await text()); ok('erased text is a picture');
// A very long one.
await page.keyboard.press('v'); await page.locator('#layers .pickrow').first().click();
await page.locator('#t-string').fill('W'.repeat(300)); t = await text(); assert.ok(t.w <= 8010 && t.scale > 1); near([t.text.size], [230], 0.01); await undo(); ok('very long text');
await page.keyboard.press('Escape'); await page.locator('#view').focus();
while ((await state()).steps) await undo();
s = await state(); assert.deepEqual([s.crop, s.layers.length], [null, start.layers.length]); ok('undo everything');

assert.deepEqual(problems, []); ok('no errors on the page');
await ctx.close();
