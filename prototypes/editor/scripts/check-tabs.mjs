// The tabs of the panel: what is in them, when they change by themselves, the keyboard, folding and phones.
// Usage: EDITOR_URL=http://localhost:4173/photo-editor node scripts/check-tabs.mjs <out folder> [webkit path]
import { chromium, webkit } from 'playwright';
import assert from 'node:assert/strict';
import path from 'node:path';

const [out, safari] = process.argv.slice(2);
const browser = safari ? await webkit.launch({ executablePath: safari }) : await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-webgpu'] });
const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
const page = await ctx.newPage();
page.setDefaultTimeout(20000);
const problems = [];
page.on('pageerror', (e) => problems.push(e.message));
page.on('dialog', (d) => d.accept());
const json = (body) => ({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(body) });
await page.route(/\/api\/(send|license)/, (r) => r.fulfill(json({ valid: true })));
await page.route(/\/api\/credits/, (r) => r.fulfill(json({ left: 21, extra: 0, each: 30, renews: '1 January' })));
const ok = (t) => console.log('ok', t);
const shot = (n) => page.screenshot({ path: path.join(out, `tabs-${n}.png`) });
/** The open tab. It must be the only one that says so, and the only one with its content in view. */
const open = () => page.evaluate(() => {
  const on = [...document.querySelectorAll('#tabs [aria-selected=true]')].map((b) => b.dataset.tab);
  const seen = [...document.querySelectorAll('.ed-side [role=tabpanel]')].filter((p) => p.offsetHeight).map((p) => p.id.slice(4));
  return on.join() === seen.join() ? on.join() : `${on} but shows ${seen}`;
});
const pro = (on) => page.evaluate((yes) => {
  const v = yes ? JSON.stringify({ key: 'k', instanceId: 'i', activatedAt: Date.now(), checkedAt: Date.now() }) : null;
  if (yes) localStorage.setItem('rynell_pro_v1', v); else localStorage.removeItem('rynell_pro_v1');
  dispatchEvent(new StorageEvent('storage', { key: 'rynell_pro_v1', newValue: v }));
}, on);
/** Nothing sticks out of the panel, and every tab is wide enough for its name. */
const fits = () => page.evaluate(() => {
  const side = document.getElementById('side');
  const right = side.getBoundingClientRect().right + 1;
  return getComputedStyle(side).overflowX === 'hidden' && [...side.querySelectorAll('*')].every((e) => !e.offsetWidth || e.getBoundingClientRect().right <= right) && [...document.querySelectorAll('#tabs button')].every((b) => b.scrollWidth <= b.clientWidth + 1);
});

try {
  await page.goto(process.env.EDITOR_URL); await page.waitForFunction(() => window.editor?.state().ready);
  assert.equal(await page.isVisible('#tabs'), false);
  await page.click('#samples button:nth-child(4)'); await page.waitForTimeout(600);
  assert.equal(await open(), 'design'); assert.ok(await page.isVisible('#styles-list')); assert.ok(await fits()); await shot('design'); ok('a new photo begins with Design');
  await page.click('#to-ai'); assert.equal(await open(), 'ai'); assert.ok(await page.isVisible('#ai-free')); assert.equal(await page.isVisible('#get'), false); assert.equal(await page.isVisible('#tab-ai .credits-row'), false); assert.ok(await page.isDisabled('#ai-fill-go')); await page.waitForFunction(() => [...document.querySelectorAll('#ai-styles-list img')].slice(0, 3).every((i) => i.naturalWidth)); await shot('ai-free');
  assert.equal(await page.getAttribute('#ai-free a', 'href'), '/pro#editor-ai-styles'); ok('AI without Pro: what it is, and where to get it');
  await pro(true); await page.waitForFunction(() => document.querySelector('#credits b').textContent === '21'); assert.equal(await page.isVisible('#ai-free'), false); assert.equal(await page.getAttribute('#to-ai', 'aria-label'), 'AI, 21 credits left'); assert.ok(await fits()); await shot('ai-pro'); ok('with Pro the ring is on the tab');
  await page.click('#to-layers'); assert.equal(await open(), 'layers'); await shot('layers');

  await page.focus('#to-layers'); await page.keyboard.press('ArrowRight'); assert.equal(await open(), 'design'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); assert.equal(await open(), 'ai'); assert.equal(await page.evaluate(() => document.activeElement.id), 'to-ai');
  await page.keyboard.press('Home'); assert.equal(await open(), 'layers'); await page.keyboard.press('End'); assert.equal(await open(), 'ai'); assert.equal(await page.evaluate(() => document.querySelectorAll('#tabs [tabindex="0"]').length), 1); ok('arrow keys, Home and End');

  // The brushes and the crop need the layers, and give the tab back.
  await page.keyboard.press('e'); assert.equal(await open(), 'layers'); assert.ok(await page.isVisible('#size')); await shot('erase'); await page.keyboard.press('v'); assert.equal(await open(), 'ai');
  await page.keyboard.press('c'); assert.equal(await open(), 'layers'); assert.ok(await page.isVisible('#ratio')); await page.click('#to-design'); assert.equal(await open(), 'design'); assert.equal(await page.isVisible('#ratio'), false); ok('brush and crop show the layers; a tab puts them down');
  await page.click('#to-ai'); await page.click('#enhance-tool'); await page.waitForSelector('#enhance-on:not([hidden])'); assert.equal(await open(), 'design'); ok('Enhance shows what it did');
  await page.click('#to-ai'); await page.keyboard.press('t'); const v = await page.locator('#view').boundingBox(); await page.mouse.click(v.x + v.width / 2, v.y + v.height / 2); await page.fill('#t-string', 'HELLO'); assert.equal(await open(), 'ai'); assert.ok(await page.isVisible('#text-panel')); await shot('text'); await page.keyboard.press('Escape'); ok('the settings of a text show in every tab');
  await page.click('#to-design'); await page.click('#styles summary'); await page.click('#brand summary'); await page.evaluate(() => { document.getElementById('side').scrollTop = 9999; }); const at = await page.evaluate(() => [document.getElementById('tabs').getBoundingClientRect().top - document.getElementById('side').getBoundingClientRect().top]); assert.ok(at[0] >= 0 && at[0] < 3); ok('the tabs stay when the panel scrolls');

  await page.click('#to-ai'); await page.click('#fold'); assert.equal(await page.isVisible('#tabs') || await page.isVisible('#tab-ai'), false); await page.keyboard.press('e'); assert.ok(await page.isVisible('#size')); await page.keyboard.press('v'); await page.keyboard.press('l'); assert.equal(await open(), 'ai'); ok('folded away and back');
  await page.setViewportSize({ width: 390, height: 780 }); await page.waitForTimeout(300); for (const t of ['layers', 'design', 'ai']) { await page.click(`#to-${t}`); assert.equal(await open(), t); assert.ok(await fits()); await page.waitForTimeout(150); await shot(`phone-${t}`); } ok('on a phone');
  await page.setViewportSize({ width: 1400, height: 900 }); await page.click('#close'); await page.click('#samples button:nth-child(2)'); await page.waitForFunction(() => window.editor.state().doc && !document.getElementById('tab-design').hidden); assert.equal(await open(), 'design'); await page.keyboard.press('w'); assert.equal(await open(), 'layers'); ok('Pick object goes to the layers');
  assert.deepEqual(problems, []); ok('no errors');
} catch (err) { console.log(await open().catch(() => ''), problems); await shot('failed').catch(() => {}); throw err; }
await browser.close();
