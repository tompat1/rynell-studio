// The site recovers when a file is missing for a moment, as can happen right after a new version.
// Usage: SITE=http://localhost:4173 node scripts/check-missing.mjs
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const site = process.env.SITE || 'http://localhost:4173';
const browser = await chromium.launch({ channel: 'chrome' });
/** Answers 404 to the first `times` requests for a file. */
const visit = async (where, pattern, times, ready, name) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  let missed = 0;
  let loads = 0;
  page.on('load', () => { loads++; });
  await ctx.route(pattern, (r) => (missed < times ? (missed++, r.fulfill({ status: 404, body: '' })) : r.continue()));
  await page.goto(site + where);
  await page.waitForFunction(ready, null, { timeout: 25000 });
  assert.equal(missed, times);
  console.log(`ok ${name} (missing ${times}×, page loaded ${loads}×)`);
  await ctx.close();
};
const editor = () => window.editor?.state().ready;
const products = () => document.querySelector('.pp-start');
try {
  await Promise.all([
    visit('/photo-editor', /engine\.worker/, 4, editor, 'the editor’s engine'),
    visit('/photo-editor', /assets\/PhotoEditor-.*\.js/, 1, editor, 'the editor’s code'),
    visit('/photo-editor', /assets\/PhotoEditor-.*\.css/, 1, editor, 'the editor’s styles'),
    visit('/product-photos', /assets\/ProductPhotos-.*\.js/, 3, products, 'Product Photos’ code')
  ]);
  // Missing for good: a message with a button, not a page that loads for ever.
  const page = await browser.newPage();
  let loads = 0;
  page.on('load', () => { loads++; });
  await page.route(/assets\/ProductPhotos-.*\.js/, (r) => r.fulfill({ status: 404, body: '' }));
  await page.goto(`${site}/product-photos`);
  await page.waitForSelector('.section-error-btn', { timeout: 40000 });
  assert.equal(loads, 2); console.log('ok gone for good: a message after one reload');
  console.log('PASS');
} catch (err) { console.log('FAIL', err.message); process.exitCode = 1; } finally { await browser.close(); }
