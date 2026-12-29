// The Pro extras: looks, effects and fonts, without Pro and with it. Needs the models (get-models.mjs).
// Usage: EDITOR_URL=http://localhost:4173/photo-editor node scripts/check-style.mjs <out folder>
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const out = process.argv[2];
const ctx = await chromium.launchPersistentContext(path.join(out, '.profile'), { channel: 'chrome', headless: true, viewport: { width: 1400, height: 900 }, args: ['--enable-unsafe-webgpu'] });
const page = await ctx.newPage();
const problems = [];
const fonts = [];
page.on('pageerror', (e) => problems.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') problems.push(`${m.text()} ${m.location().url}`); });
page.on('dialog', (d) => d.accept());
page.on('request', (r) => { if (/fonts\/pro/.test(r.url())) fonts.push(r.url().split('/').pop()); });
await page.route(/\/api\/send/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
await page.route(/\/api\/credits/, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"left":30,"each":30,"renews":"1 January"}' }));
await page.addInitScript(() => { delete window.showSaveFilePicker; });
const ok = (t) => console.log('ok', t);
const shot = (n) => page.screenshot({ path: path.join(out, `style-${n}.png`) });
const state = () => page.evaluate(() => { const s = window.editor.state(); return { steps: s.history.length, bg: s.doc.look, layers: s.layers.map((l) => ({ id: l.id, look: l.look ?? null, fx: l.fx ?? null, font: l.text?.font })) }; });
/** The picture as it would be saved, and how much of it changed since `keep`, in %; `at` gives one pixel. */
const keep = () => page.evaluate(() => { const { doc } = window.editor.state(); const c = new OffscreenCanvas(doc.w, doc.h).getContext('2d'); window.editor.paint(c); window.was = c.getImageData(0, 0, doc.w, doc.h).data; });
const changed = () => page.evaluate(() => { const { doc } = window.editor.state(); const c = new OffscreenCanvas(doc.w, doc.h).getContext('2d'); window.editor.paint(c); const now = c.getImageData(0, 0, doc.w, doc.h).data; let n = 0; for (let i = 0; i < now.length; i += 4) if (Math.abs(now[i] - window.was[i]) + Math.abs(now[i + 1] - window.was[i + 1]) + Math.abs(now[i + 2] - window.was[i + 2]) > 6) n++; return +(400 * n / now.length).toFixed(3); });
const pixel = (x, y) => page.evaluate(([x, y]) => { const { doc } = window.editor.state(); const c = new OffscreenCanvas(doc.w, doc.h).getContext('2d'); window.editor.paint(c); return [...c.getImageData(Math.round(x * doc.w), Math.round(y * doc.h), 1, 1).data].slice(0, 3); }, [x, y]);
const grey = ([r, g, b]) => Math.max(r, g, b) - Math.min(r, g, b) < 4;
const slide = (id, v) => page.locator(id).fill(String(v));
const undo = () => page.keyboard.press('Meta+z');
const pro = (on) => page.evaluate((yes) => {
  const v = yes ? JSON.stringify({ key: 'test', instanceId: 'test', activatedAt: Date.now(), checkedAt: Date.now() }) : null;
  if (yes) localStorage.setItem('rynell_pro_v1', v); else localStorage.removeItem('rynell_pro_v1');
  dispatchEvent(new StorageEvent('storage', { key: 'rynell_pro_v1', newValue: v })); // as if unlocked in another tab
}, on);
const start = async () => { await page.goto(process.env.EDITOR_URL); await page.waitForFunction(() => window.editor?.state().ready, null, { timeout: 40000 }); };
try {
  await start(); await pro(false);
  await page.click('#samples button:nth-child(1)'); await page.waitForTimeout(400); await page.click('#get-yes');
  await page.waitForFunction(() => window.editor.state().summary?.total, null, { timeout: 40000 });
  const van = (await state()).layers.at(-1).id;
  const row = (key) => page.locator(`[data-key="${key}-row"]`).click();
  await keep();

  // Without Pro.
  assert.equal(await page.isVisible('#style'), false); await row(`l${van}`); await page.click('#style summary');
  await page.click('#fx-sticker'); await page.waitForSelector('#style-hint .pro-hint');
  assert.match(await page.textContent('#style-hint'), /Layer effects.*part of Pro/); assert.equal(await page.isChecked('#fx-sticker'), false); assert.equal((await state()).steps, 0); await shot('locked');
  assert.equal(await page.getAttribute('#style-hint a', 'href'), '/pro#editor-effects'); ok('without Pro: a note, and nothing changes');
  await page.selectOption('#s-look', 'bw'); assert.match(await page.textContent('#style-hint'), /Looks for each layer/);
  await page.click('#style-hint button'); await page.waitForSelector('.pro-dialog-backdrop'); await page.keyboard.press('Escape'); await page.waitForTimeout(200); ok('I have a key opens the Pro window');
  assert.equal(await page.evaluate(() => (window.__rsEvents ?? []).filter((e) => e.name === 'pro_hint_click').map((e) => Object.values(e.props).join(' ')).join()), 'editor editor-effects,editor editor-looks'); assert.deepEqual(fonts, []);

  // With Pro, unlocked while the editor is open.
  await pro(true); await page.waitForFunction(() => document.querySelector('.editor').classList.contains('is-pro'));
  assert.equal(await page.locator('.pro-hint').count(), 0); assert.equal(await page.isVisible('.ed-pro'), false); assert.ok(!/Pro/.test(await page.textContent('#s-look'))); ok('unlocked in another tab: ready here at once');
  const before = await changed(); assert.equal(before, 0);
  const seen = {};
  for (const kind of ['sticker', 'outline', 'pop', 'block', 'shadow', 'glow', 'innerShadow', 'innerGlow']) { await page.check(`#fx-${kind}`); seen[kind] = await changed(); assert.ok(seen[kind] > 0.3 && seen[kind] < 45, `${kind} ${seen[kind]}`); await page.waitForTimeout(80); await shot(kind); await page.uncheck(`#fx-${kind}`); assert.equal((await state()).layers.at(-1).fx, null); }
  console.log(seen); ok('eight effects'); await page.check('#fx-sticker');
  let n = (await state()).steps;
  for (const v of [20, 30, 40]) await slide('#fx-sticker-size', v);
  await page.locator('#fx-sticker-size').dispatchEvent('change'); const steps = (await state()).steps - n; assert.ok(steps >= 1 && steps <= 3);
  while ((await state()).steps) await undo();
  assert.equal(await changed(), 0); ok('undo takes it all off, to the pixel');

  await row('bg'); assert.equal(await page.isVisible('#fx-list'), false);
  await page.selectOption('#s-look', 'bw');
  await page.waitForTimeout(80); await shot('bw-background');
  assert.ok(grey(await pixel(0.85, 0.15)), 'tree'); assert.ok(!grey(await pixel(0.742, 0.61)), 'logo'); await page.waitForTimeout(80); ok('black-and-white background, van in colour');
  await slide('#s-strength', 40); await page.locator('#s-strength').dispatchEvent('change'); assert.ok(!grey(await pixel(0.85, 0.15)));
  await row(`l${van}`); await page.selectOption('#s-look', 'duotone'); assert.ok(await page.isVisible('#s-tint')); await page.check('#fx-sticker');
  await page.keyboard.press('v'); await page.locator('#view').focus(); await page.keyboard.press('Shift+ArrowRight');
  await page.waitForTimeout(80); await shot('both');

  // A stroke on a layer with an effect: the edge follows.
  const v = await page.locator('#view').boundingBox(); await page.keyboard.press('e'); await page.mouse.move(v.x + v.width * 0.5, v.y + v.height * 0.5); await page.mouse.down(); await page.mouse.move(v.x + v.width * 0.6, v.y + v.height * 0.5, { steps: 5 }); await shot('erasing'); await page.mouse.up(); await undo(); await page.keyboard.press('v');

  // Saved and opened again; and by someone without Pro.
  await keep(); const mine = await state();
  await page.click('#save'); const [d] = await Promise.all([page.waitForEvent('download'), page.click('#project-save')]);
  const file = path.join(out, 'style.rynell'); await fs.copyFile(await d.path(), file); await page.waitForFunction(() => /^Project saved/.test(document.getElementById('status').textContent));
  await pro(false); await page.setInputFiles('#file', file); await page.waitForFunction(() => window.editor.state().summary?.reopened);
  const again = await state(); assert.deepEqual([again.bg, again.layers], [mine.bg, mine.layers]); assert.equal(await changed(), 0); ok('a project keeps them, also without Pro');
  await row(`l${van}`); await page.uncheck('#fx-sticker'); assert.equal((await state()).layers.at(-1).fx, null); ok('and they can always be taken off'); await undo();
  await page.click('#merge-all'); await page.waitForFunction(() => window.editor.state().layers.length === 0); assert.equal(await changed(), 0); assert.equal((await state()).bg, null); ok('merge all keeps what you see');
  await undo(); await page.waitForFunction(() => window.editor.state().layers.length > 0); assert.equal(await changed(), 0);

  // Fonts.
  await page.keyboard.press('t'); await page.mouse.click(v.x + v.width * 0.4, v.y + v.height * 0.12); await page.waitForFunction(() => document.activeElement.id === 't-string');
  await page.selectOption('#t-font', 'bungee'); await page.waitForSelector('#font-hint .pro-hint'); assert.equal((await state()).layers.at(-1).font, 'bebas'); assert.deepEqual(fonts, []); ok('a Pro font without Pro: a note, no download');
  await pro(true); const looks = new Set();
  for (const f of ['bangers', 'anton', 'bungee', 'archivo']) { await page.selectOption('#t-font', f); await page.waitForFunction((id) => window.editor.state().layers.at(-1).text.font === id, f); looks.add(await page.evaluate(() => window.editor.state().layers.at(-1).bitmap.width)); }
  assert.equal(looks.size, 4); assert.equal(fonts.length, 4); await page.waitForTimeout(80); await shot('fonts'); ok('four fonts');
  await page.click('#t-more'); assert.ok(await page.isVisible('#fx-shadow')); await page.check('#fx-glow'); await page.waitForTimeout(80); await shot('text-glow');
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300); await shot('phone');
  assert.deepEqual(problems, []); ok('no errors');
} catch (err) {
  await shot('failed'); console.log('status:', await page.textContent('#status').catch(() => ''), problems); throw err;
} finally {
  await pro(false).catch(() => {});
  await ctx.close();
}
