// The Enhance button in the toolbar, and a photo that goes from the Enhance photos page to the editor.
// Usage: SITE=http://localhost:4173 node scripts/check-hand.mjs <out folder> [webkit path]
import { chromium, webkit } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const [out, safari] = process.argv.slice(2);
const site = process.env.SITE || 'http://localhost:4173';
await fs.mkdir(out, { recursive: true });
const DARK = path.resolve(import.meta.dirname, '../../../src/assets/enhance/van-dark.webp');
const browser = safari ? await webkit.launch({ executablePath: safari }) : await chromium.launch({ channel: 'chrome' });
const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
await ctx.route(/\/api\//, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"valid":true}' }));
const problems = [];
const watch = (p) => { p.setDefaultTimeout(20000); p.on('pageerror', (e) => problems.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/cdn-cgi/.test(m.location().url)) problems.push(m.text()); }); p.on('dialog', (d) => d.accept()); return p; };
const page = watch(await ctx.newPage());
const ok = (t) => console.log('ok', t);
const ready = (p) => p.waitForFunction(() => window.editor?.state().ready, null, { timeout: 40000 });
const strength = (p) => p.evaluate(() => window.editor.state().doc.fix?.strength ?? null);
const inView = (p) => p.evaluate(() => { const a = document.querySelector('#enhance-on').getBoundingClientRect(); const s = document.querySelector('#side').getBoundingClientRect(); return a.height > 0 && a.top >= s.top - 1 && a.bottom <= s.bottom + 1; });
try {
  await page.goto(`${site}/photo-editor`); await ready(page);
  // The toolbar: on one row wherever it was before, and nothing outside the window.
  const rows = {};
  await page.setInputFiles('#file', DARK); await page.waitForSelector('#enhance-go');
  for (const w of [1000, 1024, 1060, 1100, 1121, 1160, 1200, 1240, 1280, 1366, 1440]) {
    await page.setViewportSize({ width: w, height: 800 }); await page.waitForTimeout(60);
    rows[w] = await page.evaluate(() => new Set([...document.querySelectorAll('.bar button')].filter((b) => b.offsetWidth).map((b) => Math.round((b.getBoundingClientRect().top + b.getBoundingClientRect().bottom) / 20))).size);
  }
  console.log('rows', JSON.stringify(rows)); await page.setViewportSize({ width: 1024, height: 800 }); await page.screenshot({ path: path.join(out, 'hand-1024.png') });
  await page.setViewportSize({ width: 1400, height: 900 });
  assert.ok(Object.values(rows).every((n) => n === 1), 'the toolbar takes two rows');

  await page.click('#enhance-tool'); await page.waitForSelector('#enhance-on:not([hidden])'); assert.equal(await strength(page), 100); assert.ok(await inView(page)); assert.equal(await page.evaluate(() => document.querySelector('#side').scrollTop), 0); await page.screenshot({ path: path.join(out, 'hand-tool.png') });
  await page.click('#enhance-tool'); assert.match(await page.textContent('#status'), /Already enhanced/); assert.equal(await strength(page), 100); await page.keyboard.press('h'); assert.equal(await page.evaluate(() => document.activeElement.id), 'enhance-strength'); await page.keyboard.press('Escape'); await page.focus('#view');
  await page.click('#undo'); assert.equal(await strength(page), null); ok('toolbar button, twice, and undo');
  await page.click('#fold'); await page.keyboard.press('h'); await page.waitForSelector('#enhance-on', { state: 'visible' }); assert.equal(await page.getAttribute('#fold', 'aria-expanded'), 'true'); await page.click('#undo'); ok('H, with the panel folded away');
  await page.click('#crop'); assert.ok(await page.isDisabled('#enhance-tool')); await page.keyboard.press('Escape'); assert.ok(await page.isEnabled('#enhance-tool'));
  await page.click('#restore'); await page.click('#enhance-tool'); await page.waitForSelector('#enhance-on', { state: 'visible' }); ok('not while cropping, and it leaves the brush');
  await page.setViewportSize({ width: 390, height: 844 }); await page.click('#undo'); await page.click('#enhance-tool'); await page.waitForSelector('#enhance-on:not([hidden])'); assert.ok(await inView(page)); await page.screenshot({ path: path.join(out, 'hand-phone.png') }); ok('phone');
  await page.click('#close'); assert.ok(await page.isDisabled('#enhance-tool')); await page.setViewportSize({ width: 1400, height: 900 });

  // From the page for many photos to the editor.
  await page.goto(`${site}/enhance-photos`); await page.waitForSelector('.pp-start');
  await page.setInputFiles('#enhance-photos input[type=file]', [DARK, path.resolve(DARK, '../cap-yellow.webp')]);
  await page.waitForFunction(() => document.querySelectorAll('.pp-card.is-done').length === 2);
  await page.fill('.pp-range input', '60'); await page.screenshot({ path: path.join(out, 'hand-page.png') });
  const [tab] = await Promise.all([ctx.waitForEvent('page'), page.click('.pp-card:nth-child(1) button:has-text("Open in editor")')]);
  watch(tab); await tab.waitForURL(/photo-editor/); await tab.waitForFunction(() => window.editor?.state().doc?.fix); await tab.waitForTimeout(500);
  assert.equal(await strength(tab), 60); assert.match(await tab.textContent('#status'), /open, enhanced/); assert.ok(await tab.evaluate(() => { const { doc } = window.editor.state(); return doc.w === 880 && doc.h === 1100; }));
  await tab.screenshot({ path: path.join(out, 'hand-editor.png') });
  await tab.click('#save'); assert.equal(await tab.inputValue('#save-name'), 'van-dark-edited'); await tab.keyboard.press('Escape');
  await tab.click('#enhance-off'); assert.equal(await strength(tab), null); assert.equal(await page.locator('.pp-card').count(), 2); ok('Open in editor: the original with the same strength, and the other photos stay');
  await tab.reload(); await ready(tab); await tab.waitForTimeout(500); assert.ok(await tab.isVisible('#welcome')); ok('it comes along once');
  await page.evaluate(() => { window.open = () => null; }); await page.click('.pp-card:nth-child(1) button:has-text("Open in editor")'); await page.waitForSelector('.pp-note:has-text("blocked the new tab")'); ok('a blocked tab is told');
  assert.deepEqual(problems, []); ok('no errors in the console');
} catch (err) { await page.screenshot({ path: path.join(out, 'hand-failed.png') }).catch(() => {}); console.error(err, problems); process.exitCode = 1; } finally { await browser.close(); }
