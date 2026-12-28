// What the site counts about the editor, and that nothing of the photo is in it. Needs the models (get-models.mjs).
// Usage: EDITOR_URL=http://localhost:4173/photo-editor node scripts/check-count.mjs <out folder>
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import path from 'node:path';

const ctx = await chromium.launchPersistentContext(path.join(process.argv[2], '.profile'), { channel: 'chrome', headless: true, viewport: { width: 1400, height: 900 }, args: ['--enable-unsafe-webgpu'] });
const page = await ctx.newPage();
const problems = [];
const sent = []; // what goes to Umami on the live site; stopped here, so a test isn't counted
page.on('pageerror', (e) => problems.push(e.message));
page.on('dialog', (d) => d.accept());
await page.route(/\/api\/send/, (r) => { sent.push(r.request().postDataJSON()?.payload); return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }); });
await page.addInitScript(() => { delete window.showSaveFilePicker; });
const ok = (t) => console.log('ok', t);
const events = () => page.evaluate(() => (window.__rsEvents ?? []).map((e) => [e.name, ...Object.values(e.props)].join(' ')));
const stored = () => page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
const mid = async (x, y) => { const b = await page.locator('#view').boundingBox(); return [b.x + b.width * x, b.y + b.height * y]; };
const open = async (n) => { await page.click(`#samples button:nth-child(${n})`); await page.waitForTimeout(400); };
const save = async (how, name) => {
  await page.click('#save'); await page.fill('#save-name', name); await page.waitForFunction(() => !document.getElementById('pic-save').disabled);
  await Promise.all([page.waitForEvent('download'), page.click(how)]);
};
const picked = (n) => page.waitForFunction((k) => window.editor.state().layers.length === k && !document.getElementById('undo').disabled, n, { timeout: 30000 });

await page.goto(process.env.EDITOR_URL);
await page.waitForFunction(() => window.editor?.state().ready, null, { timeout: 40000 });
const before = await stored();
assert.deepEqual(await events(), []); ok('nothing until something is opened');
await open(3);
assert.deepEqual(await events(), ['tool_start editor']); ok('a photo is opened');
await page.click('#get-pick'); await page.mouse.click(...await mid(0.5, 0.45)); await picked(1);
await page.keyboard.press('w'); await page.mouse.click(...await mid(0.86, 0.93)); await picked(2);
await save('#pic-save', 'secret name');
await page.click('#save'); await page.selectOption('#pic-type', 'jpg'); await page.click('#save-close'); await save('#pic-save', 'secret name');
await save('#project-save', 'secret name'); await page.waitForFunction(() => /^Project saved/.test(document.getElementById('status').textContent));
assert.deepEqual((await events()).slice(1), ['editor_layers pick', 'tool_export editor png', 'tool_export editor jpg', 'tool_export editor project']); ok('picking counts once for a photo, and every save counts');
await page.click('#close'); await open(1); await page.click('#get-yes');
await page.waitForFunction(() => window.editor.state().summary?.total, null, { timeout: 40000 });
assert.deepEqual((await events()).slice(5), ['editor_layers all']); ok('another photo: all objects. Opening counts once for a visit');
assert.equal((await stored()).replace(/"rs-export-nudge":"(\\.|[^"\\])*",?/, '').replace(',}', '}'), before.replace(/"rs-export-nudge":"(\\.|[^"\\])*",?/, '').replace(',}', '}')); ok('nothing is stored, except how many pictures were saved');
await page.waitForTimeout(500);
const named = sent.filter((p) => p?.name);
if (/^https/.test(process.env.EDITOR_URL)) { assert.equal(named.length, 6); console.log(named.map((p) => `${p.name} ${JSON.stringify(p.data)}`).join('\n')); ok('Umami gets the same six'); }
assert.ok(!/secret/.test(JSON.stringify([sent, await page.evaluate(() => window.__rsEvents)]))); ok('without the file name');
assert.deepEqual(problems, []); ok('no errors');
await ctx.close();
