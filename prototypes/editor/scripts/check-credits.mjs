// Buying AI credits: none left in the editor, the checkout in a new tab, and the new credits back in the editor.
// Polar and the gateway are stand-ins, so nothing is bought. Build the site with CREDITS_CHECKOUT_URL=https://polar.sh/test.
// Usage: SITE=http://localhost:4173 node scripts/check-credits.mjs <out folder> [webkit path]
import { chromium, webkit } from 'playwright';
import assert from 'node:assert/strict';
import path from 'node:path';

const [out, safari] = process.argv.slice(2);
const SITE = process.env.SITE;
const REF = 'ab'.repeat(32);
const browser = safari ? await webkit.launch({ executablePath: safari }) : await chromium.launch({ channel: 'chrome' });
const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
ctx.setDefaultTimeout(20000);
const problems = [];
const frames = [];
const sent = [];
let has = { left: 0, extra: 0 };
let answers = true;
const json = (body, status = 200) => ({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(body) });
await ctx.route(/\/api\/send/, (r) => { sent.push(r.request().postData()); return r.fulfill(json({})); });
await ctx.route(/\/api\/license/, (r) => r.fulfill(json({ valid: true })));
await ctx.route(/\/api\/credits/, (r) => r.fulfill(answers ? json({ ...has, each: 30, renews: '1 January', ref: REF }) : json({ error: 'x' }, 503)));
// Polar's form: says it has loaded, and that it was paid when the button is pressed.
await ctx.route(/^https:\/\/polar\.sh\//, (r) => {
  frames.push(r.request().url());
  return r.fulfill({ status: 200, contentType: 'text/html', body: `<button id="pay">Pay €5</button><script>
    const tell = (event) => parent.postMessage({ type: 'POLAR_CHECKOUT', event }, '*'); tell('loaded');
    document.getElementById('pay').onclick = () => { tell('confirmed'); setTimeout(() => tell('success'), 200); };</script>` });
});
const watch = (page) => page.on('pageerror', (e) => problems.push(e.message));
const ok = (t) => console.log('ok', t);
const shot = (page, n) => page.screenshot({ path: path.join(out, `credits-${n}.png`) });
/** The parts of the ring that are filled, in percent. */
const rings = (page) => page.evaluate(() => [...document.querySelectorAll('#ai-styles .ring.big circle[class]')].map((c) => `${c.getAttribute('class')} ${Math.round(parseFloat(c.getAttribute('stroke-dasharray')))}`));
const pay = async (page) => { const f = page.frameLocator('.checkout-pay iframe'); await f.locator('#pay').click(); };

const page = await ctx.newPage(); watch(page);
try {
  await page.goto(`${SITE}/pro`);
  assert.equal(await page.getByRole('button', { name: /AI credits/ }).count(), 0);
  await page.goto(`${SITE}/pro?credits`); await page.waitForTimeout(500);
  assert.equal(await page.locator('.checkout').count(), 0); ok('without Pro nobody is offered credits');
  await page.evaluate(() => localStorage.setItem('rynell_pro_v1', JSON.stringify({ key: 'test-key', instanceId: 'test-device', activatedAt: Date.now(), checkedAt: Date.now() })));

  await page.goto(`${SITE}/photo-editor`); await page.waitForFunction(() => window.editor?.state().ready);
  await page.click('#samples button:nth-child(4)');
  await page.waitForFunction(() => document.getElementById('credits').textContent === '0 credits');
  await page.click('#ai-styles summary'); assert.equal(await page.textContent('#credits-about'), '150 credits are enough for 150 AI styles or 150 spots with AI fill, or any mix of the two. That is 5 times what Pro gives you in a month.'); assert.deepEqual(await rings(page), []); assert.equal(await page.textContent('#credits-buy'), 'Get 150 more for €5');
  await page.click('#ai-style-go'); await page.waitForSelector('#credits-box[open]'); await shot(page, 'none');
  assert.equal(await page.textContent('#credits-none'), 'You have used all your AI credits. You get 30 new ones on 1 January.');
  const [shop] = await Promise.all([ctx.waitForEvent('page'), page.click('#credits-more')]); watch(shop);
  await shop.waitForSelector('.checkout-pay iframe:not(.waiting)'); assert.equal(new URL(shop.url()).search, '');
  const asked = new URL(frames[0]); assert.equal(asked.searchParams.get('reference_id'), REF); assert.equal(asked.searchParams.get('embed'), 'true'); assert.ok(!frames.join().includes('test-key'));
  assert.match(await shop.textContent('#checkout-title'), /150 AI credits/); assert.match(await shop.textContent('.checkout-offer'), /150 AI styles or 150 spots.*5 times/); assert.match(await shop.textContent('.checkout-offer'), /€5 once.*haven’t used any/); await shot(shop, 'checkout'); ok('the checkout opens beside the editor, with the scrambled key and never the key itself');
  await pay(shop); await shop.getByText('Adding your credits').waitFor(); await shot(shop, 'adding');
  has = { left: 0, extra: 150 }; await shop.getByText('You have 150 AI credits now').waitFor(); await shot(shop, 'added');
  assert.ok((await shop.evaluate(() => window.__rsEvents.map((e) => e.name))).join().includes('credits_checkout_start,credits_bought')); await shop.getByRole('button', { name: 'Close', exact: true }).click(); await shop.close(); ok('paid: it waits for the credits and says so');
  await page.bringToFront(); await page.evaluate(() => dispatchEvent(new Event('focus')));
  await page.waitForFunction(() => /150 AI credits added\. You have 150 now/.test(document.getElementById('status').textContent)); assert.equal(await page.isVisible('#credits-box'), false);
  assert.equal(await page.textContent('#ai-style-cost'), 'Enough for 150 more AI styles or AI fills. You have 150 bought credits.'); assert.deepEqual(await rings(page), ['extra 83']); await page.locator('#credits-about').scrollIntoViewIfNeeded(); await shot(page, 'back'); ok('back in the editor they are there, and the photo still is');
  await page.click('#ai-style-go'); await page.waitForSelector('#ai-style-box[open]'); assert.equal(await page.textContent('#ai-style-left'), 'You have 150 bought credits.'); ok('and can be used');

  await page.click('#ai-style-no');
  for (const [now, arcs, n] of [[{ left: 21, extra: 0 }, ['month 70'], 'month'], [{ left: 12, extra: 90 }, ['month 7', 'extra 50'], 'both']]) {
    has = now; await page.click('#close'); await page.click('#samples button:nth-child(4)'); await page.waitForFunction((t) => document.querySelector('.ring.big text')?.textContent === t, String(now.left + now.extra));
    assert.deepEqual(await rings(page), arcs); if (!(await page.evaluate(() => document.getElementById('ai-styles').open))) await page.click('#ai-styles summary'); await page.locator('#credits-about').scrollIntoViewIfNeeded(); await shot(page, `ring-${n}`);
    assert.deepEqual(await page.evaluate(() => ['#credits', '#ai-styles .credits-row'].map((s) => Math.round(document.querySelector(`${s} svg`).getBoundingClientRect().width))), [18, 58]);
  }
  ok('the ring shows what is left, monthly and bought');

  has = { left: 12, extra: 150 }; const pro = await ctx.newPage(); watch(pro); await pro.goto(`${SITE}/pro`);
  await pro.getByRole('button', { name: 'Get 150 AI credits · €5' }).first().scrollIntoViewIfNeeded(); await shot(pro, 'pro');
  answers = false; await pro.getByRole('button', { name: 'Get 150 AI credits · €5' }).first().click(); await pro.getByText('could not be checked right now').waitFor(); assert.equal(await pro.locator('.checkout iframe').count(), 0); await shot(pro, 'unknown'); ok('if the key can’t be checked, nothing can be bought');
  await pro.getByRole('button', { name: 'Cancel' }).click(); answers = true;
  await pro.setViewportSize({ width: 390, height: 780 }); await pro.goto(`${SITE}/pro?credits`); await pro.waitForSelector('.checkout-pay iframe:not(.waiting)'); await shot(pro, 'phone'); ok('on a phone');
  assert.match(await (await ctx.request.get(`${SITE}/refunds`)).text(), /AI credits/);
  assert.ok(!/test-key/.test(sent.join())); assert.deepEqual(problems, []); ok('no errors');
} catch (err) { console.log(problems, frames); for (const p of ctx.pages()) await shot(p, `failed-${ctx.pages().indexOf(p)}`).catch(() => {}); throw err; }
await browser.close();
