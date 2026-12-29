// Clicks through the editor like a person would. Usage: node scripts/check.mjs <out folder> <photo> <second photo>
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const [out, photo, second] = process.argv.slice(2);
const ctx = await chromium.launchPersistentContext(path.join(out, '.profile'), { channel: 'chrome', headless: true, viewport: { width: 1400, height: 900 }, args: ['--enable-unsafe-webgpu'] });
await ctx.route(/\/api\/send/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' })); // tests aren't counted
const page = await ctx.newPage();
const problems = [];
page.on('pageerror', (e) => problems.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
page.on('dialog', (d) => d.accept());
const state = () => page.evaluate(() => { const s = window.editor.state(); return { selected: s.selected, w: s.doc.w, h: s.doc.h, layers: s.layers.map((l) => ({ id: l.id, label: l.label, x: l.x, y: l.y, w: l.bitmap.width * l.scale, h: l.bitmap.height * l.scale, visible: l.visible })) }; });
const done = (label, timeout = 25000) => page.waitForFunction((l) => document.getElementById('status').textContent.match(l), label, { timeout });
const at = async (x, y) => { const b = await page.locator('#view').boundingBox(); const s = await state(); return [b.x + (x * b.width) / s.w, b.y + (y * b.height) / s.h]; };
const ok = (t) => console.log('ok', t);

await page.goto(process.env.EDITOR_URL || 'http://localhost:5199/');
await page.waitForFunction(() => window.editor?.state().ready, null, { timeout: 30000 });
await page.setInputFiles('#file', photo);
await page.waitForTimeout(300); await page.click('#get-yes'); // the page has scrolled to the editor by then
await done('^Found \\d');
const start = await state();
const top = start.layers.at(-1);
const mid = await at(top.x + top.w / 2, top.y + top.h / 2);

await page.mouse.move(...mid); await page.mouse.down(); await page.mouse.move(mid[0] + 90, mid[1] + 40, { steps: 4 }); await page.mouse.up();
let s = await state();
assert.deepEqual(s.selected, [top.id]); assert.ok(s.layers.at(-1).x > top.x + 20); ok('drag moves the object');
await page.screenshot({ path: path.join(out, 'moved.png') });
await page.keyboard.press('Meta+z');
assert.deepEqual((await state()).layers, start.layers); ok('undo puts it back');

await page.mouse.click(...mid);
s = (await state()).layers.at(-1);
const corner = await at(s.x + s.w, s.y + s.h);
await page.mouse.move(...corner); await page.mouse.down(); await page.mouse.move(corner[0] - 40, corner[1] - 40, { steps: 3 }); await page.mouse.up();
assert.ok((await state()).layers.at(-1).w < s.w); ok('corner resizes');
await page.click('#reset');
assert.deepEqual((await state()).layers, start.layers); ok('reset');

await page.click('[data-do=copy]'); assert.equal((await state()).layers.length, start.layers.length + 1); ok('duplicate');
await page.click('[data-do=merge]'); assert.equal((await state()).layers.length, start.layers.length); ok('merge down');
await page.click('[data-do=delete]'); assert.equal((await state()).layers.length, start.layers.length - 1); ok('delete');
await page.screenshot({ path: path.join(out, 'deleted.png') });
for (let i = 0; i < 3; i++) await page.click('#undo');
assert.equal((await state()).layers.length, start.layers.length);

await page.setInputFiles('#file-add', second);
await page.waitForFunction((n) => window.editor.state().layers.length === n, start.layers.length + 1); ok('second image added as a layer');
await page.click('#undo');

await page.click('#pick');
await page.mouse.click(...await at(+(process.env.PX || 0.9) * start.w, +(process.env.PY || 0.1) * start.h));
await done('Made a layer|Could not find');
s = await state();
console.log('pick:', await page.textContent('#status'), s.layers[0].label);
assert.equal(s.layers.length, start.layers.length + 1); ok('pick makes a layer');
assert.equal(await page.getAttribute('#move', 'aria-pressed'), 'true'); ok('back to Move after a pick');
await page.keyboard.press('w'); assert.equal(await page.getAttribute('#pick', 'aria-pressed'), 'true');
await page.keyboard.press('v'); assert.equal(await page.getAttribute('#move', 'aria-pressed'), 'true'); ok('V and W switch tools');
await page.waitForFunction(() => getComputedStyle(document.getElementById('status')).visibility === 'hidden', null, { timeout: 7000 }); ok('message hides itself');
for (const sel of ['#open', '#add', '#move', '#erase', 'label:has(#filler)', '#undo', '#save', '#reset']) {
  await page.hover(sel); await page.waitForTimeout(550);
  const tip = await page.locator(sel).evaluate((el) => { const c = getComputedStyle(el, '::after'); return c.visibility === 'visible' && c.content.length > 20; });
  assert.ok(tip, sel);
  if (sel === '#erase' || sel === '#reset') await page.screenshot({ path: path.join(out, `tip-${sel.slice(1)}.png`) });
}
ok('every tool has a tooltip');

const [file] = await Promise.all([page.waitForEvent('download'), page.click('#save').then(() => page.click('#pic-save'))]);
const png = await fs.readFile(await file.path());
assert.equal(png.readUInt32BE(16), start.w); assert.equal(png.readUInt32BE(20), start.h); ok('saved PNG has the photo\'s size');

await page.selectOption('#filler', 'lama');
await page.waitForFunction(() => !window.editor.state().summary);
await done('^(Found \\d|No clear)', 45000); ok('calm fill runs'); // its model alone takes about 15 s to set up
 console.log(await page.textContent('#status'));
await page.screenshot({ path: path.join(out, 'calm.png') });
assert.deepEqual(problems, []); ok('no errors on the page');
await ctx.close();
