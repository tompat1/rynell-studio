// AI fill in the site: the Pro lock, the question before the first time, the limits, failures and undo.
// The gateway is a stand-in, so this costs nothing. check-ai.mjs asks the real model. Needs the models.
// In WebKit, Playwright leaves the picture out of what a stand-in gets, so it can only run in Chrome and Firefox.
// Usage: [BROWSER=firefox] EDITOR_URL=http://localhost:4173/photo-editor node scripts/check-fill.mjs <out folder>
import * as browsers from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const out = process.argv[2];
const which = process.env.BROWSER || 'chromium'; // or firefox
const ctx = await browsers[which].launchPersistentContext(path.join(out, `.profile${which === 'chromium' ? '' : `-${which}`}`), { headless: true, viewport: { width: 1400, height: 900 }, ...(which === 'chromium' && { channel: 'chrome', args: ['--enable-unsafe-webgpu'] }) });
const page = await ctx.newPage();
page.setDefaultTimeout(which === 'chromium' ? 40000 : 90000);
const problems = [];
const sent = [];
const asks = []; // what goes to the gateway
let answer = () => ({ status: 200, json: {} });
page.on('pageerror', (e) => problems.push(e.message));
page.on('dialog', (d) => d.accept());
await page.route(/\/api\/send/, (r) => { sent.push(r.request().postData()); return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }); });
await page.route(/\/api\/credits/, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"left":30,"each":30,"renews":"1 January"}' }));
await page.route(/\/api\/license/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"valid":true}' }));
await page.route(/\/api\/fill/, async (r) => {
  const body = r.request().postDataBuffer();
  const text = body.toString('latin1');
  const field = (n) => text.match(new RegExp(`name="${n}"\\r\\n\\r\\n([^\\r]*)`))?.[1];
  const from = text.indexOf('\x89PNG');
  asks.push({ key: field('key'), instanceId: field('instanceId'), width: Number(field('width')), height: Number(field('height')), png: body.subarray(from, text.indexOf('IEND', from) + 8) });
  const { status, json } = answer(asks.at(-1));
  await r.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(json) }).catch(() => {});
});
const ok = (t) => console.log('ok', t);
const shot = (n) => page.screenshot({ path: path.join(out, `fill-${n}.png`) });
const said = (re) => page.waitForFunction((s) => new RegExp(s).test(document.getElementById('status').textContent), re.source);
const pro = (on) => page.evaluate((yes) => {
  const v = yes ? JSON.stringify({ key: 'test-key', instanceId: 'test-device', activatedAt: Date.now(), checkedAt: Date.now() }) : null;
  if (yes) localStorage.setItem('rynell_pro_v1', v); else localStorage.removeItem('rynell_pro_v1');
  dispatchEvent(new StorageEvent('storage', { key: 'rynell_pro_v1', newValue: v }));
}, on);
const keep = (n) => page.evaluate((k) => { const { doc } = window.editor.state(); const c = new OffscreenCanvas(doc.w, doc.h).getContext('2d', { willReadFrequently: true }); window.editor.paint(c); (window.kept ??= {})[k] = c.getImageData(0, 0, doc.w, doc.h).data; }, n);
const differs = (n) => page.evaluate((k) => { const { doc } = window.editor.state(); const c = new OffscreenCanvas(doc.w, doc.h).getContext('2d', { willReadFrequently: true }); window.editor.paint(c); const a = c.getImageData(0, 0, doc.w, doc.h).data; const b = window.kept[k]; let d = 0; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 2) d++; return d; }, n);
const events = () => page.evaluate(() => (window.__rsEvents ?? []).filter((e) => /fill|hint/.test(e.name)).map((e) => [e.name, ...Object.values(e.props)].join(' ')));
const idle = () => page.waitForFunction(() => !document.getElementById('undo').disabled);
/** The gateway gives back what it got, so the shape of the fill can be checked. */
const echo = (left) => (a) => ({ status: 200, json: { images: [a.png.toString('base64')], left } });

try {
  await page.goto(process.env.EDITOR_URL);
  await page.waitForFunction(() => window.editor?.state().ready);
  await page.evaluate(() => localStorage.removeItem('editor-ai-ok')); await pro(false); // also after an earlier run
  await page.reload(); await page.waitForFunction(() => window.editor?.state().ready);
  assert.match(await page.textContent('#promise'), /unless you use AI fill/);
  await page.click('#samples button:nth-child(1)'); await page.waitForTimeout(400); await page.click('#get-yes');
  await page.waitForFunction(() => window.editor.state().summary?.total);
  assert.ok(await page.isDisabled('#ai')); await keep('whole');
  await page.evaluate(() => window.editor.setSelected([window.editor.state().layers.at(-1).id])); await page.locator('#view').focus(); await page.keyboard.press('Delete'); await keep('hole');

  await page.click('#ai'); await page.waitForSelector('#ai-hint .pro-hint'); await shot('locked');
  assert.match(await page.textContent('#ai-hint'), /AI fill.*part of Pro/); assert.equal(await page.getAttribute('#ai-hint a', 'href'), '/pro#editor-ai-fill'); assert.equal(asks.length, 0); assert.equal(await page.isVisible('#ai-box'), false); ok('without Pro: a note, and nothing is sent');
  await page.click('#undo'); await page.waitForFunction(() => !document.querySelector('.pro-hint')); await page.locator('#view').focus();
  await page.evaluate(() => window.editor.setSelected([window.editor.state().layers.at(-1).id])); await page.keyboard.press('Delete'); ok('the note goes when there is nothing to fill');

  await pro(true); await page.waitForFunction(() => document.querySelector('.editor').classList.contains('is-pro'));
  await page.click('#ai'); await page.waitForSelector('#ai-box[open]'); await shot('ask'); await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.getElementById('ai-box').open);
  await page.click('#ai'); await page.click('#ai-no'); assert.equal(asks.length, 0); assert.equal(await page.evaluate(() => localStorage.getItem('editor-ai-ok')), null); ok('it asks first, and no means no');
  answer = echo(29); await page.click('#ai'); await page.click('#ai-yes'); await said(/^Filled/);
  assert.match(await page.textContent('#status'), /29 AI credits left this month/); await shot('filled');
  assert.deepEqual([asks.length, asks[0].key, asks[0].instanceId], [1, 'test-key', 'test-device']); assert.ok(asks[0].width <= 1024 && asks[0].height <= 1024 && asks[0].width % 16 === 0);
  await fs.writeFile(path.join(out, 'fill-sent.png'), asks[0].png);
  assert.ok(await differs('hole') > 10000); await page.click('#undo'); assert.equal(await differs('hole'), 0); ok('one request with the key, the number left, and undo is exact');
  answer = echo(1); await page.click('#ai'); await said(/^Filled.*1 AI credit left/); assert.equal(asks.length, 2); await page.click('#undo'); ok('it asks only once');

  // The fill takes the shadow around the object too. Put back in its place, everything is as it was.
  await page.click('#undo'); assert.equal(await differs('whole'), 0);
  await page.evaluate(() => { const { layers } = window.editor.state(); window.editor.setSelected([layers.at(-1).id]); }); await page.locator('#view').focus();
  for (let i = 0; i < 6; i++) await page.keyboard.press('Shift+ArrowLeft');
  assert.ok(await differs('whole') > 10000); answer = echo(28); await page.click('#ai'); await said(/^Filled.*28 AI credits left/); await shot('moved');
  await page.click('#reset'); const left = await differs('whole'); assert.equal(left, 0, `${left} differ after going home`);
  for (let i = 0; i < 12 && await page.isEnabled('#undo'); i++) await page.click('#undo');
  assert.equal(await differs('whole'), 0); ok('back in its place after a fill, and undo, are exact'); asks.pop();
  await page.evaluate(() => window.editor.setSelected([window.editor.state().layers.at(-1).id])); await page.locator('#view').focus(); await page.keyboard.press('Delete'); assert.equal(await differs('hole'), 0);

  for (const [what, status, json, re] of [['used up', 429, { error: 'You have used all your AI credits. You get 30 new ones on 1 January.' }, /30 new ones on 1 January\. Nothing was changed/], ['a broken answer', 200, {}, /did not work\. Nothing/], ['no picture', 200, { images: ['AAAA'], left: 3 }, /did not work\. Nothing/]]) {
    answer = () => ({ status, json }); await page.click('#ai'); await said(re); assert.equal(await differs('hole'), 0); assert.ok(await page.isEnabled('#undo')); if (status === 429) await shot('used-up'); ok(`${what}: it says so and changes nothing`);
  }
  answer = (a) => echo(5)(a); await page.click('#ai'); await page.click('#close'); await page.waitForTimeout(600);
  assert.ok(await page.isVisible('#empty')); ok('closing the photo while it fills');
  assert.deepEqual(await events(), ['pro_hint_click editor editor-ai-fill', 'editor_ai_fill', 'editor_ai_fill', 'editor_ai_fill']); assert.ok(!/test-key/.test(sent.join())); ok('counted, without the key');

  // A 24 megapixel photo with a hole over most of it.
  const van = (await fs.readFile(new URL('../../../src/assets/campaigns/campaign_06.webp', import.meta.url))).toString('base64');
  const url = await page.evaluate(async (data) => {
    const img = await createImageBitmap(await (await fetch(`data:image/webp;base64,${data}`)).blob());
    const c = new OffscreenCanvas(4400, 5500); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, 4400, 5500);
    const blob = await c.convertToBlob({ type: 'image/jpeg', quality: 0.92 });
    return new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob); });
  }, van);
  await page.setInputFiles('#file', { name: 'big.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(url.split(',')[1], 'base64') });
  await page.waitForFunction(() => window.editor.state().doc?.w === 4400); await page.waitForTimeout(400);
  await page.click('#get-pick'); const v = await page.locator('#view').boundingBox();
  await page.mouse.move(v.x + 2, v.y + v.height * 0.29); await page.mouse.down(); await page.mouse.move(v.x + v.width - 2, v.y + v.height * 0.72, { steps: 5 }); await page.mouse.up();
  await page.waitForFunction(() => window.editor.state().layers.length === 1); await idle(); await page.keyboard.press('Delete'); await keep('big');
  answer = echo(50); const t = Date.now(); const long = page.evaluate(() => new Promise((r) => { let worst = 0; let last = performance.now(); const id = setInterval(() => { const n = performance.now(); worst = Math.max(worst, n - last); last = n; if (/^Filled/.test(document.getElementById('status').textContent)) { clearInterval(id); r(Math.round(worst)); } }, 10); }));
  await page.click('#ai'); await said(/^Filled/); const ms = Date.now() - t; console.log('24 megapixels, without the wait for the AI:', ms, 'ms, longest freeze', await long, 'ms'); assert.ok(ms < 6000);
  await shot('big'); assert.ok(await differs('big') > 1e6); await page.click('#undo'); assert.equal(await differs('big'), 0); ok('a big photo, quickly, and undo is exact');
  assert.deepEqual(problems, []); ok('no errors');
} catch (err) {
  console.log('status:', await page.textContent('#status').catch(() => ''), problems, asks.length);
  await shot('failed').catch(() => {});
  throw err;
}
await ctx.close();
