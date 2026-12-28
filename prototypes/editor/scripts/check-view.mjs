// Closing the photo, folding the panel away, and the toolbar that stays in view. Needs the models (get-models.mjs).
// Usage: EDITOR_URL=http://localhost:4173/photo-editor node scripts/check-view.mjs <out folder>
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import path from 'node:path';

const out = process.argv[2];
const profile = path.join(out, '.profile');
const ctx = await chromium.launchPersistentContext(profile, { channel: 'chrome', headless: true, viewport: { width: 1400, height: 900 }, args: ['--enable-unsafe-webgpu'] });
await ctx.route(/\/api\/send/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' })); // tests aren't counted
const page = await ctx.newPage();
const problems = [];
const asked = [];
let answer = true;
page.on('pageerror', (e) => problems.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
page.on('dialog', (d) => { asked.push(d.message()); if (answer) d.accept(); else d.dismiss(); });
const ok = (t) => console.log('ok', t);
const shot = (n) => page.screenshot({ path: path.join(out, `view-${n}.png`) });
const seen = (id) => page.isVisible(id);
const state = () => page.evaluate(() => { const s = window.editor.state(); return { steps: s.history.length, total: s.summary?.total, layers: s.layers.map((l) => l.label), zoom: s.zoom.s }; });
const mid = async (x, y) => { const b = await page.locator('#view').boundingBox(); return [b.x + b.width * x, b.y + b.height * y]; };
const open = async (n) => { await page.click(`#samples button:nth-child(${n})`); await page.waitForSelector('#get-ask', { state: 'visible' }); };
try {
  await page.goto(process.env.EDITOR_URL || 'http://localhost:5199/');
  await page.waitForFunction(() => window.editor?.state().ready, null, { timeout: 20000 });
  await open(3);
  // Closing the photo.
  const start = async () => { assert.ok(await seen('#welcome')); for (const id of ['#side', '#view', '#zoom', '#close']) assert.equal(await seen(id), false, id); assert.equal((await state()).layers.length, 0); assert.ok(await page.isDisabled('#save') && await page.isDisabled('#undo')); };
  asked.length = 0;
  await page.click('#close'); await start(); assert.deepEqual(asked, []); await page.waitForTimeout(400); await shot('closed'); ok('close goes back to the start');
  await open(1); await page.click('#get-yes'); await page.waitForTimeout(150); await page.click('#close'); await page.waitForTimeout(4000);
  await start(); ok('also while objects are being found: nothing turns up later');
  await open(1); await page.keyboard.press('c'); await page.click('#close'); await start(); ok('and while cropping');
  await open(3); await page.keyboard.press('t'); await page.mouse.click(...await mid(0.3, 0.2)); await page.waitForFunction(() => document.activeElement.id === 't-string');
  answer = false; await page.click('#close'); assert.equal(asked.length, 1); assert.match(asked[0], /Close the photo/); assert.ok(await seen('#view'));
  answer = true; await page.click('#close'); await start(); ok('unsaved changes: it asks first');
  await open(3); await page.click('#get-yes'); await page.waitForFunction(() => window.editor.state().summary?.total, null, { timeout: 60000 }); ok('and the next photo works as usual');

  // The panel.
  const wide = () => page.evaluate(() => document.getElementById('stage').clientWidth);
  const [w, z] = [await wide(), (await state()).zoom];
  await page.click('#fold'); await page.waitForTimeout(200);
  assert.equal(await wide(), w + 270); assert.ok((await state()).zoom >= z); assert.ok(!await seen('#layers') && !await seen('#add')); await shot('folded'); ok('folded: the photo has the room');
  await page.keyboard.press('e'); assert.ok(await seen('#size')); await shot('folded-erase'); ok('the brush size is still there');
  await page.keyboard.press('t'); await page.mouse.click(...await mid(0.3, 0.2)); await page.waitForFunction(() => document.activeElement.id === 't-string');
  await page.keyboard.type('Sell'); assert.equal(await page.getAttribute('#fold', 'aria-expanded'), 'false'); await shot('folded-text'); ok('and text can be typed, with an L in it');
  await page.keyboard.press('Escape'); await page.keyboard.press('l'); await page.waitForTimeout(200);
  assert.equal(await wide(), w); assert.ok(await seen('#add')); ok('L brings it back');
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300); await shot('phone');
  const tall = () => page.evaluate(() => document.getElementById('stage').clientHeight);
  const h = await tall(); await page.click('#fold'); await page.waitForTimeout(200); await shot('phone-folded'); assert.ok(await tall() > h); // with the settings of the text under it
  await page.evaluate(() => window.editor.setSelected([])); await page.waitForTimeout(200); assert.ok(await tall() > h * 1.4); ok('on a phone too');
  // Everything about the file on one row, on a phone and a small laptop; messages stay off the zoom buttons and the panel.
  for (const width of [390, 1024]) {
    await page.setViewportSize({ width, height: 800 }); await page.waitForTimeout(200);
    const y = await page.evaluate(() => ['open', 'ai', 'undo', 'redo', 'save', 'close'].map((id) => { const b = document.getElementById(id).getBoundingClientRect(); return b.top + b.height / 2; }));
    assert.ok(Math.max(...y) - Math.min(...y) < 6, `${width}: ${y}`);
    assert.ok(await page.evaluate(() => { const [m, z, s] = ['status', 'zoom', 'stage'].map((id) => document.getElementById(id).getBoundingClientRect()); return m.bottom <= z.top && m.bottom <= s.bottom; }), `${width}: the message covers something`);
  }
  await page.setViewportSize({ width: 390, height: 844 }); ok('one row of file buttons, and messages cover no buttons');
  // The toolbar stays under the menu while the page scrolls, until the editor is out of view.
  for (const [width, height] of [[390, 844], [1400, 900]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => scrollTo({ top: document.querySelector('.editor').getBoundingClientRect().top + scrollY + 150, behavior: 'instant' })); await page.waitForTimeout(700);
    const [menu, top, bottom, ed, hit] = await page.evaluate(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(); const b = document.getElementById('save').getBoundingClientRect(); return [r('nav').bottom, r('.ed-top').top, r('.ed-top').bottom, r('.editor').top, document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.closest('button')?.id]; });
    console.log({ width, menu, top, bottom, ed, hit }); await shot(`sticky-${width}`);
    if (page.url().includes('photo-editor')) { assert.ok(ed < 0 && top <= menu && top > menu - 4 && bottom - top < 115); assert.equal(hit, 'save'); ok(`the toolbar stays in view at ${width}`); }
  }
  await page.click('#full'); await page.waitForTimeout(500);
  assert.ok(await page.evaluate(() => Math.round(document.querySelector('.ed-top').getBoundingClientRect().top)) <= 1); ok('and is at the top in full screen');
  assert.deepEqual(problems, []); ok('no errors');
} catch (err) {
  await shot('failed');
  console.log('status:', await page.textContent('#status').catch(() => ''), problems);
  throw err;
} finally {
  await ctx.close();
}
