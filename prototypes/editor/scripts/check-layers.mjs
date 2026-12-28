// Undoing picks, selecting several layers, merging and grouping, on the billboard sample.
// Usage: node scripts/check-layers.mjs <out folder>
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
page.on('dialog', (d) => d.accept('my logo'));
const ok = (t) => console.log('ok', t);
const state = () => page.evaluate(() => { const s = window.editor.state(); return { selected: s.selected, groups: s.groups, layers: s.layers.map((l) => ({ id: l.id, label: l.label, group: l.group, x: l.x, y: l.y, w: l.bitmap.width * l.scale, h: l.bitmap.height * l.scale })) }; });
/** Share of pixels, in %, that differ from the opened photo. */
const changed = () => page.evaluate(() => {
  const { photo, doc } = window.editor.state();
  const px = (f) => { const c = new OffscreenCanvas(doc.w, doc.h).getContext('2d'); f(c); return c.getImageData(0, 0, doc.w, doc.h).data; };
  const a = px((c) => c.drawImage(photo, 0, 0)), b = px((c) => window.editor.paint(c));
  let n = 0;
  for (let i = 0; i < a.length; i += 4) if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 8) n++;
  return +(100 * n / (doc.w * doc.h)).toFixed(3);
});
const at = async (x, y) => { const b = await page.locator('#view').boundingBox(); return [b.x + x * b.width, b.y + y * b.height]; };
const pick = async (x, y) => {
  const n = (await state()).layers.length;
  await page.keyboard.press('w');
  await page.mouse.click(...await at(x, y));
  assert.ok(await page.isDisabled('#undo'));
  await page.waitForFunction((k) => window.editor.state().layers.length === k + 1 && !document.getElementById('undo').disabled, n, { timeout: 15000 });
  return (await state()).layers[0];
};
const rowOf = (id) => page.locator(`[data-key="l${id}-row"]`);

await page.goto(process.env.EDITOR_URL || 'http://localhost:5199/');
await page.waitForFunction(() => window.editor?.state().ready, null, { timeout: 30000 });
await page.click('#samples button:nth-child(3)');
await page.waitForTimeout(300); await page.click('#get-yes'); // the page has scrolled to the editor by then
await page.waitForFunction(() => window.editor.state().summary?.total, null, { timeout: 40000 });
const start = await state();
assert.equal(await changed(), 0);

const bolt = await pick(0.53, 0.29);
assert.equal(await changed(), 0);
await page.keyboard.press('Meta+z');
assert.deepEqual((await state()).layers, start.layers); assert.equal(await changed(), 0); ok('undo takes a pick back');
const again = await pick(0.53, 0.29);
assert.deepEqual([again.x, again.y, again.w, again.h], [bolt.x, bolt.y, bolt.w, bolt.h]); ok('the engine is back too: the same pick gives the same piece');

const second = await pick(0.55, 0.42);
const third = await pick(0.36, 0.36);
console.log('pieces:', [again, second, third].map((l) => `${l.label} ${l.w}x${l.h}`).join(', '));
await rowOf(again.id).click();
await rowOf(second.id).click({ modifiers: ['Meta'] });
await rowOf(third.id).click({ modifiers: ['Meta'] });
assert.equal((await state()).selected.length, 3); ok('Cmd-click selects several');
await page.screenshot({ path: path.join(out, 'multi.png') });

await page.click('#group');
let s = await state();
assert.equal(new Set(s.layers.filter((l) => l.group).map((l) => l.group)).size, 1); assert.equal(await changed(), 0); ok('group');
await rowOf(start.layers.at(-1).id).click();
const p = await at((again.x + again.w * 0.5) / 819, (again.y + again.h * 0.45) / 1024);
await page.mouse.move(...p); await page.mouse.down(); await page.mouse.move(p[0] + 60, p[1] + 150, { steps: 4 }); await page.mouse.up();
const moved = (await state()).layers.filter((l) => l.group);
const before = s.layers.filter((l) => l.group);
const dx = moved.map((l, i) => Math.round(l.x - before[i].x));
assert.ok(dx[0] > 20 && dx.every((d) => d === dx[0])); ok('dragging one piece moves the whole group');
await page.screenshot({ path: path.join(out, 'group.png') });
await page.click('#undo');
await page.click('[data-key^="g"][data-key$="-row"]');
await page.click('[data-do=up]');
assert.equal(new Set((await state()).layers.filter((l) => l.group).map((l) => l.group)).size, 1); await page.click('#undo'); ok('a group moves in the stack as one');
await page.click('[data-key^="g"][data-key$="-row"]');
await page.click('#group'); assert.ok((await state()).layers.every((l) => !l.group)); ok('ungroup');

await page.click('#merge');
s = await state();
assert.equal(s.layers.length, start.layers.length + 1); assert.equal(await changed(), 0); ok('merge three into one, picture unchanged');
await rowOf(s.selected[0]).dblclick();
assert.ok((await state()).layers.some((l) => l.label === 'my logo')); ok('double-click renames');
const m = await page.locator('#view').boundingBox();
await page.evaluate(() => { const st = window.editor.state(); const l = st.layers.find((q) => q.id === st.selected[0]); l.y += 330; window.editor.update(); });
await page.screenshot({ path: path.join(out, 'merged.png'), clip: m });
await page.evaluate(() => { const st = window.editor.state(); const l = st.layers.find((q) => q.id === st.selected[0]); l.y -= 330; });
let steps = 0;
while (!await page.isDisabled('#undo')) { await page.click('#undo'); steps++; }
assert.deepEqual((await state()).layers, start.layers); assert.equal(await changed(), 0); ok(`undo all the way back (${steps} steps)`);

await rowOf(start.layers[0].id).click();
await rowOf(start.layers[3].id).click({ modifiers: ['Shift'] });
assert.equal((await state()).selected.length, 4); ok('Shift-click in the list takes a range');

// All layers at once.
const free = (n) => page.waitForFunction((k) => window.editor.state().layers.length === k && !document.getElementById('undo').disabled, n, { timeout: 15000 });
const look = () => page.evaluate(async () => { const { doc } = window.editor.state(); const c = new OffscreenCanvas(doc.w, doc.h).getContext('2d'); window.editor.paint(c); return [...new Uint8Array(await crypto.subtle.digest('SHA-1', c.getImageData(0, 0, doc.w, doc.h).data))].join('.'); });
const total = start.layers.length;
await page.mouse.click(m.x - 20, m.y + 40); // nothing selected
assert.equal(await page.isVisible('#actions'), false); assert.ok(await page.isEnabled('#merge-all')); ok('no selection needed');
await page.locator(`[data-key="l${start.layers[1].id}-eye"]`).click();
await rowOf(start.layers.at(-1).id).click(); await page.keyboard.press('Shift+ArrowRight'); await page.keyboard.press('Shift+ArrowRight');
const mixed = await look(), then = await state();
await page.screenshot({ path: path.join(out, 'all-actions.png') });
await page.click('#merge-all'); await free(0);
assert.equal(await look(), mixed); assert.equal(await page.isVisible('#all-actions'), false); assert.deepEqual(await page.evaluate(() => window.editor.state().holes), []); ok('merge all: one picture that looks the same');
await pick(0.53, 0.29); assert.equal(await look(), mixed); ok('and things can be picked from it again');
await page.click('#undo'); await free(0); assert.equal(await look(), mixed);
await page.click('#undo'); await free(total); assert.deepEqual((await state()).layers, then.layers); assert.equal(await look(), mixed); ok('undo brings the layers back');
await page.keyboard.press('Meta+Shift+e'); await free(0); assert.equal(await look(), mixed); await page.click('#undo'); await free(total); ok('with the keyboard too');
await page.click('#delete-all'); assert.equal((await state()).layers.length, 0); assert.notEqual(await look(), mixed); await page.screenshot({ path: path.join(out, 'all-deleted.png') });
await page.click('#undo'); assert.deepEqual((await state()).layers, then.layers); ok('delete all, and undo');
while (!await page.isDisabled('#undo')) await page.click('#undo');
assert.equal(await changed(), 0); await pick(0.53, 0.29); assert.equal(await changed(), 0); ok('the engine is back where it was as well');
assert.deepEqual(problems, []); ok('no errors on the page');
await ctx.close();
