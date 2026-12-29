// The first visit on the site's page: the question, stopping, carrying on, and layers under your own work.
// Usage: EDITOR_URL=http://localhost:4173/photo-editor node scripts/check-download.mjs <out folder>
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const out = process.argv[2];
const url = process.env.EDITOR_URL || 'http://localhost:5199/';
const onSite = url.includes('photo-editor');
const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'editor-first-')); // nothing downloaded yet
const ctx = await chromium.launchPersistentContext(profile, { channel: 'chrome', headless: true, viewport: { width: 1400, height: 900 }, args: ['--enable-unsafe-webgpu'] });
await ctx.route(/\/api\/send/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' })); // tests aren't counted
const page = await ctx.newPage();
const problems = [];
const asked = [];
const fetched = [];
page.on('pageerror', (e) => problems.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
page.on('dialog', (d) => { asked.push(d.message()); d.accept(); });
ctx.on('request', (r) => { if (/\.(onnx|wasm)$/.test(r.url())) fetched.push(r.url().split('/').pop()); });
const ok = (t) => console.log('ok', t);
const shot = (n) => page.screenshot({ path: path.join(out, `dl-${n}.png`) });
const status = () => page.textContent('#status');
const state = () => page.evaluate(() => { const s = window.editor.state(); return { crop: s.doc?.crop, steps: s.history.length, layers: s.layers.map((l) => ({ label: l.label, text: Boolean(l.text) })) }; });
try {
  await page.goto(url);
  await page.waitForFunction(() => window.editor?.state().ready, null, { timeout: 20000 });
  await page.locator('.editor').scrollIntoViewIfNeeded();
  if (onSite) await page.evaluate(() => document.querySelector('.editor').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(300);
  await shot('start');
  assert.equal(await page.isVisible('#get'), false);
  assert.ok(await page.isDisabled('#ai')); assert.equal(await page.isVisible('#ai .ed-pro'), onSite); ok(`AI fill waits for something to fill${onSite ? ', and says it is Pro' : ''}`);
  await page.click('#samples button:nth-child(1)');
  await page.waitForSelector('#get-yes');
  await shot('question');
  assert.deepEqual(fetched, []); ok('a photo opens and nothing is downloaded without a yes');

  if (onSite) {
    const [nav, ed] = await page.evaluate(() => ['nav', '.editor'].map((q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.top, r.bottom]; }));
    assert.ok(ed[0] >= nav[1] && ed[1] <= 900, `${nav} ${ed}`); ok('the whole editor is in view under the menu');
  }
  const mid = async (x, y) => { const b = await page.locator('#view').boundingBox(); return [b.x + b.width * x, b.y + b.height * y]; };
  await page.keyboard.press('w');
  await page.mouse.click(...await mid(0.6, 0.75));
  assert.match(await status(), /download first/); assert.ok(await page.isVisible('#get-need')); ok('Pick object asks');
  await page.click('#get-no');
  assert.equal(await page.isVisible('#get-need'), false); assert.ok(await page.isVisible('#get-all')); ok('not now');
  await page.keyboard.press('e');
  await page.mouse.click(...await mid(0.3, 0.3));
  assert.ok(await page.isVisible('#get-need')); assert.equal((await state()).steps, 0); ok('Erase on the background asks');

  await page.keyboard.press('t');
  await page.mouse.click(...await mid(0.3, 0.2));
  await page.fill('#t-string', 'HELLO');
  await page.keyboard.press('Escape');
  await page.keyboard.press('v');
  assert.equal((await state()).layers.filter((l) => l.text).length, 1); ok('text works without the download');

  await page.click('#get-no'); await page.click('#get-all');
  assert.match(await page.textContent('#get-size'), /130 MB/); ok('the size is told before the download');
  // Slow it down, to stop it halfway.
  const cdp = await ctx.newCDPSession(page);
  if (!fetched.length) {
    await ctx.route(/detect_fp16/, async (r) => { await new Promise((d) => setTimeout(d, 3000)); await r.continue().catch(() => {}); });
    await page.click('#get-yes');
    await page.waitForFunction(() => document.getElementById('get-bar').value > 0.1, null, { timeout: 30000 });
    await shot('busy');
    await page.click('#get-stop');
    assert.match(await status(), /stopped/); assert.ok(await page.isVisible('#get-yes')); ok('it can be stopped');
    await ctx.unroute(/detect_fp16/);
  }
  await cdp.detach();
  await page.waitForTimeout(500);
  await page.click('#get-yes');
  await page.waitForFunction(() => window.editor.state().summary?.total, null, { timeout: 90000 });
  let s = await state();
  assert.ok(s.layers.length > 1); assert.equal(s.layers.at(-1).text, true); assert.equal(asked.length, 0); ok(`${s.layers.length - 1} layers, under the text that was there`);
  assert.equal(await page.isVisible('#get'), false);
  await shot('done');
  while ((await state()).steps) await page.keyboard.press('Meta+z');
  s = await state(); assert.ok(s.layers.length && !s.layers.some((l) => l.text)); ok('undo takes the text away and keeps the layers');

  // Again: nothing is downloaded twice.
  const before = fetched.length;
  await page.reload();
  await page.waitForFunction(() => window.editor?.state().ready, null, { timeout: 40000 });
  await page.click('#samples button:nth-child(1)');
  await page.click('#get-yes');
  await page.waitForFunction(() => window.editor.state().summary?.total, null, { timeout: 40000 });
  assert.equal(fetched.length, before); ok('the next visit downloads nothing');

  if (onSite) {
    // The page around it still works like a page.
    const top = () => page.evaluate(() => scrollY);
    await page.evaluate(() => document.querySelector('.editor').scrollIntoView({ block: 'center' }));
    await page.keyboard.press('v');
    await page.mouse.move(...await mid(0.5, 0.5));
    const y = await top();
    await page.mouse.wheel(0, 200); await page.waitForTimeout(500);
    assert.ok(await top() > y + 50); ok('the wheel scrolls the page past a photo that fits');
    await page.evaluate(() => document.querySelector('.editor').scrollIntoView({ block: 'center' }));
    await page.click('#zoom-in'); await page.click('#zoom-in');
    const y2 = await top();
    await page.mouse.move(...await mid(0.5, 0.5)); await page.mouse.wheel(0, 100); await page.waitForTimeout(400);
    assert.equal(await top(), y2); ok('and moves the photo when zoomed in');
    const h = await page.evaluate(() => getComputedStyle([...document.querySelectorAll('h2')].find((x) => !x.closest('.editor, nav, header'))).textTransform);
    assert.equal(h, 'uppercase'); ok('the page keeps its own styles');
    await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(300); await shot('page');
  }
  assert.deepEqual(problems, []); ok('no errors');
} catch (err) {
  await shot('failed');
  console.log('status:', await status().catch(() => ''), problems);
  throw err;
} finally {
  await ctx.close();
  await fs.rm(profile, { recursive: true, force: true });
}
