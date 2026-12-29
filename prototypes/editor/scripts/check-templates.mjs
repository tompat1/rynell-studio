// Templates and the brand kit: making a post, changing it, and what is Pro. Needs no models.
// Usage: EDITOR_URL=http://localhost:4173/photo-editor node scripts/check-templates.mjs <out folder>
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const out = process.argv[2];
await fs.mkdir(out, { recursive: true });
const root = path.resolve(import.meta.dirname, '../../..');
const PHOTO = path.join(root, 'src/assets/campaigns/campaign_06.webp');
const LOGO = path.join(root, 'src/assets/brand/rynell-studio-symbol.svg');
const FONT = path.join(root, 'public/fonts/pro/bungee.woff2');
const browser = await chromium.launch({ channel: 'chrome' });
const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
const page = await ctx.newPage();
const problems = []; const asked = [];
page.on('pageerror', (e) => problems.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') problems.push(`${m.text()} ${m.location().url}`); });
page.setDefaultTimeout(12000);
let answer = true;
page.on('dialog', (d) => { asked.push(d.message()); if (d.type() === 'confirm' && !answer) d.dismiss(); else d.accept(); });
await page.route(/\/api\/send/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
await page.route(/\/api\/credits/, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"left":30,"each":30,"renews":"1 January"}' }));
await page.addInitScript(() => { delete window.showSaveFilePicker; });
const ok = (t) => console.log('ok', t);
const shot = (n) => page.screenshot({ path: path.join(out, `templates-${n}.png`) });
const pro = (on) => page.evaluate((yes) => {
  const v = yes ? JSON.stringify({ key: 'test', instanceId: 'test', activatedAt: Date.now(), checkedAt: Date.now() }) : null;
  if (yes) localStorage.setItem('rynell_pro_v1', v); else localStorage.removeItem('rynell_pro_v1');
  dispatchEvent(new StorageEvent('storage', { key: 'rynell_pro_v1', newValue: v })); // as if unlocked in another tab
}, on);
const start = async () => { await page.goto(process.env.EDITOR_URL); await page.waitForFunction(() => window.editor?.state().ready, null, { timeout: 40000 }); };
const pictures = () => page.evaluate(() => [...document.querySelectorAll('#templates canvas')].map((c) => { const s = new OffscreenCanvas(24, 24).getContext('2d'); s.drawImage(c, 0, 0, 24, 24); return `${c.width}x${c.height}:${[...s.getImageData(0, 0, 24, 24).data].join()}`; }));
/** Waits until every small picture is another one than before. */
const redrawn = async (before) => { for (let i = 0; i < 60; i++) { const now = await pictures(); if (now.every((p, j) => p !== before[j])) return now; await page.waitForTimeout(100); } throw new Error('not all pictures changed'); };
const state = () => page.evaluate(() => { const { doc, layers, history, selected } = window.editor.state(); return { w: doc.w, h: doc.h, design: doc.design, steps: history.length, selected, layers: layers.map((l) => ({ id: l.id, label: l.label, role: l.role, x: l.x, y: l.y, w: l.bitmap.width * l.scale, h: l.bitmap.height * l.scale, sample: l.sample, slot: l.slot, text: l.text })) }; });
const role = async (r) => (await state()).layers.find((l) => l.role === r);
const pick = (id) => page.click(`#templates [data-template=${id}]`);
const select = async (r) => { const { id } = await role(r); await page.evaluate((i) => window.editor.setSelected([i]), id); };

try {
  await start(); await pro(false);
  let before = await pictures(); await page.click('#to-templates'); before = await redrawn(before); await shot('window');
  assert.equal(before.length, 8); assert.equal(new Set(before).size, 8); assert.ok(before[0].startsWith('368x460')); ok('eight designs');
  for (const id of ['square', 'story', 'wide', 'link', 'portrait']) { await page.click(`[data-shape=${id}]`); before = await redrawn(before); } ok('in every shape');
  await page.click('[data-lead=dark]'); await page.waitForTimeout(600); assert.notDeepEqual(await pictures(), before); await page.click('[data-lead=""]'); await page.waitForTimeout(600); ok('in another main colour');

  await pick('sale'); await page.waitForSelector('#templates-hint .pro-hint'); assert.ok(await page.isVisible('#templates-box')); await shot('locked'); ok('without Pro: a note, and the window stays');
  await pick('headline'); await page.waitForFunction(() => window.editor.state().doc?.design === 'headline');
  let s = await state(); assert.deepEqual([s.w, s.h, s.steps], [1080, 1350, 0]); assert.ok(s.layers[0].slot && s.layers[0].sample); assert.deepEqual(s.selected, [s.layers[0].id]);
  assert.equal(await page.isVisible('#get'), false); assert.equal(await page.isVisible('#filler-row'), false); assert.ok(await page.isVisible('#swap')); await shot('made'); ok('a free one opens as layers');
  assert.equal(asked.length, 0);

  await page.setInputFiles('#file-swap', PHOTO); await page.waitForFunction(() => window.editor.state().layers[0].sample === false);
  s = await state(); const p = s.layers[0]; assert.ok(p.x <= 0.5 && p.y <= 0.5 && p.x + p.w >= 1079.5 && p.y + p.h >= 1349.5); ok('another photo fills the same place');
  await page.click('#undo'); assert.equal((await state()).layers[0].sample, true); await page.click('#redo'); assert.equal((await state()).layers[0].sample, false); ok('undo and redo of it');

  await select('title'); const t0 = await role('title'); await page.fill('#t-string', 'We are opening three new shops this summer');
  const t1 = await role('title'); const bottom = (t) => t.y + (t.text.ay / t.text.k) + t.text.down;
  assert.ok(t1.text.size < t0.text.size, 'smaller'); assert.ok(t1.w <= 1080 - 150 + 60); assert.ok(Math.abs(bottom(t1) - bottom(t0)) < 2, `${bottom(t0)} ${bottom(t1)}`); assert.equal(t1.text.string, 'We are opening three new shops this summer'); ok('longer words get smaller and more lines, from the same bottom');
  const mid = t1.x + t1.w / 2; await page.selectOption('#t-align', 'right'); let t2 = await role('title'); assert.ok(Math.abs(t2.x + t2.w - (1080 - 76)) < t2.text.size * 0.25, 'right side'); assert.ok(t2.x + t2.w / 2 > mid - 2); await page.selectOption('#t-align', 'left'); t2 = await role('title'); assert.ok(Math.abs(t2.x - t1.x) < 1); ok('aligning stays inside the design');
  await page.fill('#t-size', '60'); t2 = await role('title'); assert.equal(t2.text.size, 60); assert.equal(t2.text.room, null); assert.ok(t2.text.string.includes('\n')); ok('its own size keeps the lines');
  await page.waitForTimeout(200); await shot('changed');

  // Pro: another design with the same words and photo.
  await pro(true); await page.waitForFunction(() => document.querySelector('.editor').classList.contains('is-pro'));
  await page.click('#to-design'); await page.click('#templates-open'); await page.waitForTimeout(700); await page.click('[data-shape=wide]'); await page.waitForTimeout(700);
  answer = false; await pick('event'); await page.waitForTimeout(300); assert.equal((await state()).design, 'headline'); assert.match(asked.at(-1), /words and photo come along/); answer = true;
  await pick('event'); await page.waitForFunction(() => window.editor.state().doc.design === 'event'); s = await state();
  assert.deepEqual([s.w, s.h], [1920, 1080]); assert.equal(s.layers[0].sample, false); assert.equal((await role('title')).text.string, 'We are opening three new shops this summer'); assert.equal((await role('sub')).text.string, '18:00, the address goes here'); await shot('event'); ok('words and photo come along; untouched examples do not');

  // The brand kit.
  await page.click('#to-design'); await page.click('#brand summary'); await page.click('#brand-open'); await page.fill('#brand-name', 'Test & Co'); await page.fill('#brand-handle', '@testco');
  await page.setInputFiles('#file-logo', LOGO); await page.waitForSelector('#brand-logo:not([hidden])'); assert.notEqual(await page.inputValue('#brand-main'), '#ff6a00'); assert.match(await page.textContent('#brand-note'), /from your logo/); ok('colours come from the logo');
  await page.selectOption('#brand-heading', 'add'); await page.setInputFiles('#file-font', PHOTO); await page.waitForFunction(() => /could not be used/.test(document.getElementById('brand-note').textContent));
  await page.selectOption('#brand-heading', 'add'); await page.setInputFiles('#file-font', FONT); await page.waitForFunction(() => document.getElementById('brand-heading').value.startsWith('own-')); await page.waitForTimeout(500); await shot('brand'); ok('their own font, and not a file that is no font');
  const main = await page.inputValue('#brand-main'); await page.click('#brand-save'); await page.waitForSelector('#brand-box', { state: 'hidden' });
  await start(); await page.waitForFunction(() => document.querySelector('#brand-list option')); await page.click('#to-templates'); await page.waitForTimeout(800); await shot('branded'); await pick('review'); await page.waitForFunction(() => window.editor.state().doc?.design === 'review');
  s = await state(); assert.ok(s.layers.some((l) => l.label === 'logo')); assert.equal((await role('handle')).text.string, '@testco'); assert.ok((await role('title')).text.font.startsWith('own-')); await shot('review'); ok('kept, with logo and font, after a new visit');
  await select('sub'); await page.locator('#t-swatches button').first().click(); assert.equal((await role('sub')).text.colour, main); ok('brand colours beside the text colour');
  const n = (await state()).layers.length; await page.click('#to-design'); await page.click('#brand summary'); await page.click('#brand-add'); assert.equal((await state()).layers.length, n + 1); ok('the logo on anything');

  // A project keeps what a template knows.
  await page.click('#save'); const [d] = await Promise.all([page.waitForEvent('download'), page.click('#project-save')]); const file = path.join(out, 'post.rynell'); await d.saveAs(file); assert.match(d.suggestedFilename(), /^review-portrait/);
  await start(); await page.setInputFiles('#file', file); await page.waitForFunction(() => window.editor.state().doc?.design === 'review'); s = await state(); assert.ok(s.layers[0].slot); assert.ok((await role('title')).text.room); assert.equal(await page.isVisible('#get'), false); ok('a project opens as a template');

  // An ordinary photo goes into a template as it looks.
  await start(); await page.setInputFiles('#file', PHOTO); await page.waitForFunction(() => window.editor.state().doc); await page.click('#to-design'); await page.click('#templates-open'); await page.waitForTimeout(700); await pick('product'); await page.waitForFunction(() => window.editor.state().doc.design === 'product'); s = await state(); assert.equal(s.layers[0].sample, false); await shot('product'); ok('from an open photo');
  // Taking it away.
  await page.click('#to-design'); await page.evaluate(() => { document.getElementById('brand').open = true; }); await page.click('#brand-open'); await page.click('#brand-gone'); await page.waitForSelector('#brand-box', { state: 'hidden' }); await start(); await page.waitForTimeout(400); assert.equal(await page.locator('#brand-list option').count(), 0); ok('the kit can be removed');

  // Without Pro: for this visit only.
  await pro(false); await start(); await page.click('#to-templates'); await page.click('#brand-from-templates'); await page.fill('#brand-name', 'Only today'); await page.selectOption('#brand-heading', 'anton'); await page.waitForSelector('#brand-hint .pro-hint'); assert.equal(await page.inputValue('#brand-heading'), 'bebas');
  await page.click('#brand-save'); assert.ok(await page.isVisible('#brand-hint .pro-hint')); await shot('brand-locked'); await page.click('#brand-use'); await page.waitForTimeout(500); await pick('quote'); await page.waitForFunction(() => window.editor.state().doc?.design === 'quote'); assert.equal((await role('brand')).text.string, 'Only today');
  await start(); await page.click('#to-templates'); await page.waitForTimeout(500); assert.equal(await page.textContent('#brand-from-templates'), 'Add your brand'); ok('without Pro: to try, not to keep');
  const events = await page.evaluate(() => (window.__rsEvents ?? []).map((e) => e.name)); assert.ok(!events.includes('editor_template'));
  assert.deepEqual(problems, []); console.log('PASS');
} catch (err) { await shot('failed'); console.log('problems:', problems, 'asked:', asked); throw err; } finally { await browser.close(); }
