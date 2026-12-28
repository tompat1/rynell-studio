// Saving pictures and projects, and carrying on with a project. Usage: node scripts/check-save.mjs <out folder>
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const out = process.argv[2];
const ctx = await chromium.launchPersistentContext(path.join(out, '.profile'), { channel: 'chrome', headless: true, viewport: { width: 1400, height: 900 }, args: ['--enable-unsafe-webgpu'] });
await ctx.route(/\/api\/send/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' })); // tests aren't counted
const problems = [];
const asked = [];
let answer = true;
async function editor() {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`${m.text()} ${m.location().url}`); });
  page.on('dialog', (d) => { asked.push(d.type()); return answer ? d.accept() : d.dismiss(); });
  // The browser's own "save as" window can't be clicked here: without it, projects are downloaded.
  await page.addInitScript(() => { delete window.showSaveFilePicker; });
  await page.goto(process.env.EDITOR_URL || 'http://localhost:5199/');
  await page.waitForFunction(() => window.editor?.state().ready, null, { timeout: 30000 });
  return page;
}
const ok = (t) => console.log('ok', t);
let page = await editor();
const state = () => page.evaluate(() => {
  const s = window.editor.state();
  return { crop: s.doc.crop, groups: s.groups, holes: s.holes, steps: s.history.length, layers: s.layers.map(({ bitmap, patch, src, ...l }) => ({ ...l, w: bitmap.width, h: bitmap.height, patch: patch && [patch.x, patch.y], src: [src.x, src.y] })), cuts: s.cuts.map((c) => ({ ...c, order: String(c.order), shape: [c.shape.x, c.shape.y] })) };
});
const look = () => page.evaluate(() => {
  const { doc } = window.editor.state();
  const c = new OffscreenCanvas(doc.w, doc.h).getContext('2d');
  window.editor.paint(c);
  return Array.from(c.getImageData(0, 0, doc.w, doc.h).data);
});
/** Share of pixels, in %, and the biggest step. */
const differ = (a, b) => { let n = 0, most = 0; assert.equal(a.length, b.length); for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); if (d) n++; most = Math.max(most, d); } return { share: +(100 * n / a.length).toFixed(3), most }; };
const at = async (x, y) => { const b = await page.locator('#view').boundingBox(); const s = await page.evaluate(() => { const e = window.editor.state(); return [e.zoom.s, e.doc.crop?.x ?? 0, e.doc.crop?.y ?? 0]; }); return [b.x + (x - s[1]) * s[0], b.y + (y - s[2]) * s[0]]; };
const drag = async (a, b) => { await page.mouse.move(...await at(...a)); await page.mouse.down(); await page.mouse.move(...await at(...b), { steps: 5 }); await page.mouse.up(); };
const idle = () => page.waitForFunction(() => !document.getElementById('undo').disabled, null, { timeout: 20000 });
const get = async (click, name) => {
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), click()]);
  const file = path.join(out, name);
  await d.saveAs(file);
  return { file, name: d.suggestedFilename(), bytes: await fs.readFile(file) };
};

await page.click('#samples button:nth-child(1)');
await page.waitForTimeout(300); await page.click('#get-yes'); // the page has scrolled to the editor by then
await page.waitForFunction(() => window.editor.state().summary?.total, null, { timeout: 40000 });

// A bit of everything: a part cut out of the van, a moved van, a rubbed out lamp, text in a group, a crop.
await page.keyboard.press('w'); await drag([590, 480], [1060, 885]); await page.waitForFunction(() => window.editor.state().layers.length === 2, null, { timeout: 20000 }); await idle();
const van = (await state()).layers[0];
await page.locator(`[data-key="l${van.id}-row"]`).click(); await page.keyboard.press('e'); await drag([300, 700], [330, 700]);
await page.locator('[data-key="bg-row"]').click(); await drag([195, 340], [230, 340]);
await page.waitForFunction(() => window.editor.state().history.length === 3, null, { timeout: 20000 }); await idle();
await page.keyboard.press('v'); await drag([150, 750], [120, 800]);
await page.keyboard.press('t'); await page.mouse.click(...await at(500, 200)); await page.waitForFunction(() => document.activeElement.id === 't-string');
await page.keyboard.type('Bold åäö'); await page.keyboard.press('Escape');
await page.locator('#layers .pickrow').nth(1).click({ modifiers: ['Meta'] }); await page.keyboard.press('Meta+g');
await page.keyboard.press('c'); await page.selectOption('#ratio', '1:1'); await page.keyboard.press('Enter');
const before = await state(), seen = await look();
console.log('layers:', before.layers.map((l) => l.label).join(', '), '| cuts', before.cuts.length, '| steps', before.steps);

// Pictures.
await page.click('#save'); await page.waitForFunction(() => !document.getElementById('pic-save').disabled);
await page.screenshot({ path: path.join(out, 'save-window.png') });
const sizes = {};
for (const [type, magic] of [['png', '89504e47'], ['jpg', 'ffd8ff'], ['webp', '52494646']]) {
  if (!await page.isVisible('#save-box')) await page.click('#save');
  await page.selectOption('#pic-type', type); await page.waitForFunction(() => !document.getElementById('pic-save').disabled);
  const f = await get(() => page.click('#pic-save'), `save.${type}`);
  assert.ok(f.bytes.toString('hex').startsWith(magic)); assert.ok(f.name.endsWith(`-edited.${type}`)); sizes[type] = f.bytes.length;
}
console.log(sizes); assert.ok(sizes.jpg < sizes.png / 2 && sizes.webp < sizes.jpg); ok('PNG, JPG and WebP');
await page.click('#save'); await page.selectOption('#pic-type', 'jpg'); await page.waitForFunction(() => !document.getElementById('pic-save').disabled);
await page.locator('#pic-quality').fill('50'); await page.waitForTimeout(250); await page.waitForFunction(() => !document.getElementById('pic-save').disabled);
assert.ok((await get(() => page.click('#pic-save'), 'small.jpg')).bytes.length < sizes.jpg); ok('lower quality, smaller file');

// The name.
const saveAs = async (name, how) => { await page.click('#save'); await page.waitForFunction(() => !document.getElementById('pic-save').disabled); await page.fill('#save-name', name); return (await get(how, 'named')).name; };
const press = () => page.keyboard.press('Enter');
assert.equal(await saveAs('Summer van', () => page.click('#pic-save')), 'Summer van.jpg');
assert.equal(await saveAs('Åre: vinter/2026.png', press), 'Åre- vinter-2026.jpg');
assert.equal(await saveAs('  ', press), 'picture.jpg');
assert.equal(await saveAs('My van', () => page.click('#project-save')), 'My van.rynell');
await page.click('#save'); assert.equal(await page.inputValue('#save-name'), 'My van'); await page.screenshot({ path: path.join(out, 'save-name.png') }); await page.keyboard.press('Escape'); ok('a name of your own, for the picture and the project');

// A project, opened in a new tab.
let t = Date.now();
const project = await get(() => page.keyboard.press('Meta+s'), 'test.rynell');
console.log('project', (project.bytes.length / 1e6).toFixed(1), 'MB in', Date.now() - t, 'ms'); assert.ok(project.name.endsWith('.rynell'));
asked.length = 0; await page.close({ runBeforeUnload: true }); await new Promise((r) => { setTimeout(r, 500); });
assert.ok(page.isClosed()); assert.deepEqual(asked, []); ok('saved work closes without a question');
page = await editor();
t = Date.now();
await page.setInputFiles('#file', project.file);
await page.waitForFunction(() => window.editor.state().summary, null, { timeout: 20000 }); console.log('opened in', Date.now() - t, 'ms');
const after = await state();
const plain = (v) => JSON.parse(JSON.stringify({ ...v, steps: 0 })); // without the empty fields
assert.deepEqual(plain(after), plain(before)); assert.equal(after.steps, 0);
const d = differ(seen, await look()); console.log('differs:', d); assert.ok(d.most <= 2); ok('a project comes back the same, layers and all');

// Everything still works on it: text, reset, restoring erased bits, the engine, AI fill's holes.
await page.locator('#layers .pickrow').filter({ hasText: 'Bold' }).last().click(); await page.locator('#t-string').fill('Louder'); await page.keyboard.press('Escape');
assert.ok((await state()).layers.some((l) => l.text?.string === 'Louder')); ok('text can still be changed');
await page.keyboard.press('r'); await page.locator(`[data-key="l${van.id}-row"]`).click();
const hurt = await look(); await drag([270, 750], [300, 750]); assert.ok(differ(hurt, await look()).share > 0.05); ok('restore still has the original photo');
await page.locator('[data-key="bg-row"]').click(); await page.keyboard.press('e'); let n = (await state()).steps;
await drag([600, 1200], [640, 1200]); await page.waitForFunction((k) => window.editor.state().history.length === k, n + 1, { timeout: 30000 }); await idle(); ok('the engine carries on');
const now = await look();
for (let i = 0; i < n + 1; i++) await page.keyboard.press('Meta+z');
assert.ok(differ(seen, await look()).most <= 2); assert.ok(differ(now, seen).share > 0); ok('undo, back to the opened project');

// Questions before work is lost.
await page.locator('#layers .pickrow').first().click(); await page.click('[data-do=delete]');
asked.length = 0; answer = false; n = (await state()).layers.length;
await page.setInputFiles('#file', project.file); await page.waitForTimeout(1500);
assert.deepEqual(asked, ['confirm']); assert.equal((await state()).layers.length, n); ok('asks before opening something else');
await page.close({ runBeforeUnload: true }); await new Promise((r) => { setTimeout(r, 500); });
assert.deepEqual(asked, ['confirm', 'beforeunload']); assert.equal(page.isClosed(), false); ok('asks before closing the tab');
answer = true;
// A broken file changes nothing.
await fs.writeFile(path.join(out, 'broken.rynell'), project.bytes.subarray(0, 200000));
await page.setInputFiles('#file', path.join(out, 'broken.rynell')); await page.waitForFunction(() => /damaged/.test(document.getElementById('status').textContent));
assert.equal((await state()).layers.length, n); ok('a damaged file is refused');

// With the browser's "save as" window (a stand-in): asks once, then writes to the same file.
await page.evaluate(() => {
  window.log = [];
  const file = { createWritable: async () => ({ write: async (b) => window.log.push(b.size), close: async () => window.log.push('closed') }) };
  window.showSaveFilePicker = async (o) => { window.log.push(o.suggestedName); if (window.cancel) throw new DOMException('no', 'AbortError'); return file; };
  window.cancel = true;
});
const saved = (text) => page.waitForFunction((t) => document.getElementById('status').textContent.startsWith(t), text);
await page.click('#save'); await page.click('#project-save'); await saved('Not saved');
await page.evaluate(() => { window.cancel = false; window.log = []; });
await page.keyboard.press('Meta+s'); await saved('Project saved');
await page.evaluate(() => { document.getElementById('status').textContent = ''; });
await page.keyboard.press('Meta+s'); await saved('Project saved');
const log = await page.evaluate(() => window.log);
assert.equal(log.length, 5); assert.equal(log[0], 'test.rynell'); console.log(log); assert.ok(log[1] > 1e6 && Math.abs(log[3] - log[1]) < 10); assert.deepEqual([log[2], log[4]], ["closed", "closed"]); ok('saving again goes to the same file');

assert.deepEqual(problems, []); ok('no errors on the page');
await ctx.close();
