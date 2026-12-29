// AI styles in the site: the Pro lock, the question before the first time, the layer it makes, limits, failures and undo.
// The gateway is a stand-in, so this costs nothing. Doesn't need the models. Chrome only, like check-fill.mjs.
// Usage: EDITOR_URL=http://localhost:4173/photo-editor node scripts/check-ai-styles.mjs <out folder>
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const out = process.argv[2];
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-webgpu'] });
const page = await (await browser.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
page.setDefaultTimeout(20000);
const problems = [];
const sent = [];
const asks = [];
let answer;
page.on('pageerror', (e) => problems.push(e.message));
page.on('dialog', (d) => d.accept());
await page.addInitScript(() => { delete window.showSaveFilePicker; });
await page.route(/\/api\/send/, (r) => { sent.push(r.request().postData()); return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }); });
const looked = [];
let balance = 30;
await page.route(/\/api\/credits/, (r) => { looked.push(r.request().postData()); return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ left: balance, each: 30, renews: '1 January' }) }); });
await page.route(/\/api\/license/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"valid":true}' }));
await page.route(/\/api\/style/, async (r) => {
  const body = r.request().postDataBuffer();
  const text = body.toString('latin1');
  const field = (n) => text.match(new RegExp(`name="${n}"\\r\\n\\r\\n([^\\r]*)`))?.[1];
  const from = text.indexOf('\x89PNG');
  asks.push({ key: field('key'), style: field('style'), width: Number(field('width')), height: Number(field('height')), png: body.subarray(from, text.indexOf('IEND', from) + 8) });
  const { status = 200, json, wait = 0 } = answer(asks.at(-1));
  await new Promise((done) => { setTimeout(done, wait); });
  await r.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(json) }).catch(() => {});
});
const ok = (t) => console.log('ok', t);
const shot = (n) => page.screenshot({ path: path.join(out, `ai-styles-${n}.png`) });
const said = (re) => page.waitForFunction((s) => new RegExp(s).test(document.getElementById('status').textContent), re.source);
const pro = (on) => page.evaluate((yes) => {
  const v = yes ? JSON.stringify({ key: 'test-key', instanceId: 'test-device', activatedAt: Date.now(), checkedAt: Date.now() }) : null;
  if (yes) localStorage.setItem('rynell_pro_v1', v); else localStorage.removeItem('rynell_pro_v1');
  dispatchEvent(new StorageEvent('storage', { key: 'rynell_pro_v1', newValue: v }));
}, on);
const print = () => page.evaluate(async () => {
  const { doc } = window.editor.state(); const c = new OffscreenCanvas(doc.w, doc.h).getContext('2d'); window.editor.paint(c);
  return [...new Uint8Array(await crypto.subtle.digest('SHA-1', c.getImageData(0, 0, doc.w, doc.h).data))].slice(0, 8).join('.');
});
const state = () => page.evaluate(() => { const s = window.editor.state(); const { doc } = s; return { steps: s.history.length, crop: doc.crop, w: doc.w, h: doc.h, style: doc.style ?? null, layers: s.layers.map((l) => ({ label: l.label, ai: Boolean(l.ai), text: Boolean(l.text), visible: l.visible, x: l.x, y: l.y, w: l.bitmap.width * l.scale, h: l.bitmap.height * l.scale })) }; });
/** A plain picture of one colour, as the model would answer: base64. */
const plain = (colour) => page.evaluate(async (fill) => {
  const c = new OffscreenCanvas(64, 64); const g = c.getContext('2d'); g.fillStyle = fill; g.fillRect(0, 0, 64, 64);
  return btoa(String.fromCharCode(...new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer())));
}, colour);
const pixels = () => page.evaluate(() => {
  const { doc } = window.editor.state(); const c = new OffscreenCanvas(doc.w, doc.h).getContext('2d'); window.editor.paint(c);
  const f = doc.crop ?? { x: 0, y: 0, w: doc.w, h: doc.h };
  return [[0, 0], [f.w - 1, 0], [0, f.h - 1], [f.w - 1, f.h - 1], [f.w >> 1, f.h >> 1]].map(([x, y]) => [...c.getImageData(f.x + x, f.y + y, 1, 1).data].slice(0, 3).join());
});
const covers = (l, f) => l.x <= f.x + 0.01 && l.y <= f.y + 0.01 && l.x + l.w >= f.x + f.w - 0.01 && l.y + l.h >= f.y + f.h - 0.01;

try {
  await page.goto(process.env.EDITOR_URL); await page.waitForFunction(() => window.editor?.state().ready);
  const red = await plain('#ff0000'); const blue = await plain('#0000ff');
  await page.click('#samples button:nth-child(4)'); await page.waitForSelector('#ai-styles'); await page.waitForTimeout(300);
  assert.match(await page.textContent('#promise'), /AI fill or AI styles/);
  const photo = await print();
  await page.click('#ai-styles summary'); assert.equal(await page.locator('#ai-styles-list button').count(), 8);
  await page.locator('[data-ai=comic]').scrollIntoViewIfNeeded(); await page.waitForFunction(() => [...document.querySelectorAll('#ai-styles-list img')].every((i) => i.complete && i.naturalWidth)); await shot('panel');
  await page.click('[data-ai=anime]'); assert.equal(await page.textContent('#ai-style-go'), 'Redraw as Anime'); assert.equal((await state()).steps, 0);
  await page.click('#ai-style-go'); await page.waitForSelector('#ai-styles-hint .pro-hint'); await page.locator('#ai-styles-hint').scrollIntoViewIfNeeded(); await shot('locked');
  assert.equal(await page.getAttribute('#ai-styles-hint a', 'href'), '/pro#editor-ai-styles'); assert.equal(asks.length + looked.length, 0); assert.equal(await page.textContent('#credits'), ''); assert.equal(await page.isVisible('#ai-style-box'), false); ok('eight examples; without Pro a note, and nothing is sent');

  await pro(true); await page.waitForFunction(() => document.querySelector('.editor').classList.contains('is-pro'));
  await page.waitForFunction(() => document.getElementById('credits').textContent === '30 credits'); assert.match(looked[0], /test-key/); assert.equal(looked.length, 1);
  assert.equal(await page.textContent('#ai-style-cost'), 'Enough for 30 more AI styles or AI fills. You have 30 of 30 left this month.'); ok('Pro sees how many credits are left');
  await page.click('#ai-style-go'); await page.waitForSelector('#ai-style-box[open]'); assert.equal(await page.textContent('#ai-style-left'), 'You have 30 of 30 left this month.'); await shot('ask'); await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.getElementById('ai-style-box').open);
  await page.click('#ai-style-go'); await page.click('#ai-style-no'); assert.equal(asks.length, 0); assert.equal(await page.evaluate(() => localStorage.getItem('editor-ai-style-ok')), null); ok('it asks first, and no means no');
  answer = () => ({ json: { images: [red], left: 29 }, wait: 500 });
  await page.click('#ai-style-go'); await page.click('#ai-style-yes'); await said(/^Redrawing as Anime/); assert.ok(await page.isDisabled('#ai-style-go')); await said(/^Done.*Anime \(AI\).*29 AI credits left/);
  const [a] = asks; assert.deepEqual([asks.length, a.key, a.style], [1, 'test-key', 'anime']); assert.ok(Math.max(a.width, a.height) === 1024 && a.width % 16 === 0 && a.height % 16 === 0);
  await fs.writeFile(path.join(out, 'ai-styles-sent.png'), a.png);
  assert.equal(await page.textContent('#credits'), '29 credits'); assert.match(await page.textContent('#ai-style-cost'), /29 of 30 left/);
  let s = await state(); assert.equal(s.steps, 1); assert.equal(s.layers.length, 1); assert.ok(covers(s.layers[0], { x: 0, y: 0, w: s.w, h: s.h })); assert.deepEqual(new Set(await pixels()), new Set(['255,0,0'])); await shot('done'); ok('a layer over the whole photo, to its very edges');
  await page.click('#undo'); assert.equal(await print(), photo); await page.click('#redo'); ok('one step to undo');

  // A second one: drawn from the photo, not from the first. The first is kept, hidden. A style over it all goes.
  if (!(await page.evaluate(() => document.getElementById('styles').open))) await page.click('#styles summary');
  await page.click('[data-style=ink]'); assert.equal((await state()).style.id, 'ink');
  await page.click('[data-ai=manga]'); answer = () => ({ json: { images: [blue], left: 1 } }); await page.click('#ai-style-go'); await said(/^Done.*1 AI credit left/);
  assert.ok(asks[1].png.equals(asks[0].png)); s = await state(); assert.equal(s.style, null); assert.deepEqual(s.layers.map((l) => l.visible), [false, true]);
  const [r, g, b] = (await pixels())[4].split(','); assert.ok(r === g && g === b); ok('another is drawn from the photo again, the first is kept hidden, and manga is always grey');

  // Texts on top stay on top and are not sent. Only what is inside the crop is.
  await page.keyboard.press('t'); const v = await page.locator('#view').boundingBox(); await page.mouse.click(v.x + v.width / 2, v.y + v.height / 2); await page.fill('#t-string', 'HELLO'); await page.keyboard.press('Escape');
  await page.keyboard.press('v'); await page.click('[data-ai=game]'); answer = () => ({ json: { images: [red], left: 17 } }); await page.click('#ai-style-go'); await said(/^Done.*17/);
  assert.ok(asks[2].png.equals(asks[0].png)); s = await state(); assert.deepEqual(s.layers.map((l) => l.text), [false, false, false, true]); ok('a text on top stays there, and is not sent');
  await page.keyboard.press('c'); await page.selectOption('#ratio', '1:1'); await page.click('#crop-ok'); await page.click('#ai-style-go'); await page.waitForFunction(() => window.editor.state().layers.length === 5);
  s = await state(); assert.deepEqual([asks[3].width, asks[3].height], [1024, 1024]); assert.ok(covers(s.layers[3], s.crop)); ok('only the crop');

  for (const [what, status, json, re] of [['used up', 429, { error: 'You have used all your AI credits. You get 30 new ones on 1 January.' }, /30 new ones on 1 January\. Nothing was changed/], ['a broken answer', 200, {}, /AI styles did not work\. Nothing/], ['no picture', 200, { images: ['AAAA'] }, /AI styles did not work\. Nothing/]]) {
    const before = await print(); answer = () => ({ status, json }); await page.click('#ai-style-go'); await said(re); assert.equal(await print(), before); assert.equal((await state()).layers.length, 5); assert.ok(await page.isEnabled('#ai-style-go')); ok(`${what}: it says so and changes nothing`);
  }
  balance = 0; answer = () => ({ status: 429, json: { error: 'You have used all your AI credits. You get 30 new ones on 1 January.' } }); await page.click('#ai-style-go'); await page.waitForFunction(() => document.getElementById('credits').textContent === '0 credits');
  assert.equal(await page.textContent('#ai-style-cost'), 'No AI credits left. You get 30 new ones on 1 January.'); await page.locator('#ai-style-cost').scrollIntoViewIfNeeded(); await shot('none-left'); const count = asks.length; await page.click('#ai-style-go'); await page.waitForSelector('#credits-box[open]'); assert.equal(await page.textContent('#credits-none'), 'You have used all your AI credits. You get 30 new ones on 1 January.'); assert.equal(asks.length, count); await shot('none-box'); await page.click('#credits-no'); balance = 12; ok('none left: it says when there are new ones, and sends nothing');
  const whole = await print(); await page.click('#save'); const [down] = await Promise.all([page.waitForEvent('download'), page.click('#project-save')]); const file = path.join(out, 'ai-styles.rynell'); await down.saveAs(file); await said(/^Project saved/);
  await page.setInputFiles('#file', file); await said(/^Project opened/); assert.equal(await print(), whole); assert.equal((await state()).layers.filter((l) => l.ai).length, 4); ok('kept in the project file');
  if (!(await page.evaluate(() => document.getElementById('ai-styles').open))) await page.click('#ai-styles summary');
  answer = () => ({ json: { images: [red], left: 5 }, wait: 700 }); await page.click('#ai-style-go'); await page.click('#close'); await page.waitForTimeout(1200); assert.ok(await page.isVisible('#empty')); ok('closing the photo while it draws');
  const events = await page.evaluate(() => (window.__rsEvents ?? []).filter((e) => /ai_style|hint/.test(e.name)).map((e) => [e.name, ...Object.values(e.props)].join(' ')));
  assert.deepEqual(events, ['pro_hint_click editor editor-ai-styles', 'editor_ai_style anime', 'editor_ai_style manga', 'editor_ai_style game', 'editor_ai_style game']); assert.ok(!/test-key/.test(sent.join())); ok('counted, without the key');
  await page.setViewportSize({ width: 390, height: 780 }); await page.click('#samples button:nth-child(4)'); await page.waitForTimeout(400); if (!(await page.evaluate(() => document.getElementById('ai-styles').open))) await page.click('#ai-styles summary'); await page.locator('#ai-style-go').scrollIntoViewIfNeeded(); await shot('phone');
  assert.deepEqual(problems, []); ok('no errors');
} catch (err) { console.log(await page.textContent('#status').catch(() => ''), problems, asks.length); await shot('failed').catch(() => {}); throw err; }
await browser.close();
