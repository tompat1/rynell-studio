// The effects around layers and texts: each setting does what it says, they combine, and they are saved.
// Usage: EDITOR_URL=http://localhost:4173/photo-editor node scripts/check-effects.mjs <out folder> [webkit path]
import { chromium, webkit } from 'playwright';
import assert from 'node:assert/strict';
import path from 'node:path';

const [out, safari] = process.argv.slice(2);
const browser = safari ? await webkit.launch({ executablePath: safari }) : await chromium.launch({ channel: 'chrome' });
const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
const page = await ctx.newPage();
page.setDefaultTimeout(20000);
const problems = [];
page.on('pageerror', (e) => problems.push(e.message)); page.on('dialog', (d) => d.accept());
await page.route(/\/api\/(send|license|credits)/, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"valid":true,"left":30,"each":30,"renews":"1 January"}' }));
await page.addInitScript(() => { delete window.showSaveFilePicker; });
const ok = (t) => console.log('ok', t);
const shot = (n) => page.screenshot({ path: path.join(out, `effects-${n}.png`) });
const pro = (on) => page.evaluate((yes) => { const v = yes ? JSON.stringify({ key: 'k', instanceId: 'i', activatedAt: Date.now(), checkedAt: Date.now() }) : null; if (yes) localStorage.setItem('rynell_pro_v1', v); else localStorage.removeItem('rynell_pro_v1'); dispatchEvent(new StorageEvent('storage', { key: 'rynell_pro_v1', newValue: v })); }, on);
const set = async (id, v) => { await page.locator(id).fill(String(v)); await page.locator(id).dispatchEvent('change'); };
/** A pixel of the finished picture. The photo is white, 1000 × 1000, with a red square from 400 to 600. */
const at = (x, y) => page.evaluate(([X, Y]) => { const c = new OffscreenCanvas(1000, 1000).getContext('2d'); window.editor.paint(c); return [...c.getImageData(X, Y, 1, 1).data].slice(0, 3); }, [x, y]);
const dark = async (x, y) => 255 - (await at(x, y))[1];
const picture = (w, h, colour) => page.evaluate(async ([W, H, c]) => { const e = document.createElement('canvas'); e.width = W; e.height = H; const g = e.getContext('2d'); g.fillStyle = c; g.fillRect(0, 0, W, H); return e.toDataURL().split(',')[1]; }, [w, h, colour]).then((b) => ({ name: 'p.png', mimeType: 'image/png', buffer: Buffer.from(b, 'base64') }));
const fx = () => page.evaluate(() => window.editor.state().layers.at(-1).fx ?? null);
const undo = () => page.keyboard.press('Meta+z');
try {
  await page.goto(process.env.EDITOR_URL); await page.waitForFunction(() => window.editor?.state().ready, null, { timeout: 40000 });
  await page.setInputFiles('#file', await picture(1000, 1000, '#ffffff')); await page.waitForFunction(() => window.editor.state().doc);
  await page.setInputFiles('#file-add', await picture(200, 200, '#ff0000')); await page.waitForFunction(() => window.editor.state().layers.length === 1); assert.deepEqual(await page.evaluate(() => { const l = window.editor.state().layers[0]; return [l.x, l.y, l.scale]; }), [400, 400, 1]);
  await page.click('#to-layers'); await page.click('#style summary');

  // Opacity of the layer is free; the effects aren't.
  await set('#s-opacity', 50); let p = await at(500, 500); assert.ok(p[0] === 255 && Math.abs(p[1] - 127) < 3, p.join()); assert.equal(await page.textContent('#s-opacity-now'), '50%'); await page.waitForTimeout(100); await shot('opacity'); await undo(); assert.deepEqual(await at(500, 500), [255, 0, 0]); assert.equal(await fx(), null); ok('opacity of a layer, free');
  await page.click('#fx-shadow'); await page.waitForSelector('#style-hint .pro-hint'); assert.equal(await fx(), null); assert.equal(await page.isChecked('#fx-shadow'), false); ok('an effect without Pro: a note'); await pro(true); await page.waitForFunction(() => document.querySelector('.editor').classList.contains('is-pro'));

  // Drop shadow: a hard one first, to see where it is.
  await page.check('#fx-shadow'); assert.ok(await page.isVisible('#fx-shadow-angle')); await set('#fx-shadow-size', 0); await set('#fx-shadow-opacity', 100); await set('#fx-shadow-distance', 100); await set('#fx-shadow-angle', 0);
  assert.ok(await dark(680, 500) > 250 && await dark(320, 500) === 0 && await dark(500, 680) === 0); await set('#fx-shadow-angle', 90); assert.ok(await dark(500, 680) > 250 && await dark(680, 500) === 0); await set('#fx-shadow-angle', 180); assert.ok(await dark(320, 500) > 250); ok('angle and distance');
  await set('#fx-shadow-opacity', 40); assert.ok(Math.abs(await dark(320, 500) - 102) < 4, `${await dark(320, 500)}`); await set('#fx-shadow-opacity', 100); await set('#fx-shadow-size', 40); const soft = await dark(300, 500); assert.ok(soft > 90 && soft < 165, `${soft}`); await set('#fx-shadow-spread', 100); assert.ok(await dark(300, 500) > soft + 40); ok('opacity, size and spread');
  await set('#fx-shadow-colour', '#0000ff'); p = await at(320, 500); assert.ok(p[2] > 200 && p[0] < 90, p.join()); await page.uncheck('#fx-shadow'); assert.equal(await dark(320, 500), 0);

  await page.check('#fx-glow'); await set('#fx-glow-size', 40); const g = [await dark(385, 500), await dark(615, 500), await dark(500, 385), await dark(500, 615)]; assert.ok(Math.max(...await Promise.all([[385, 500], [500, 615]].map(([x, y]) => at(x, y).then((q) => q[0])))) < 200); assert.ok(Math.max(...g) - Math.min(...g) < 4); await shot('halo'); await page.uncheck('#fx-glow'); ok('halo: the same all around');
  await page.check('#fx-block'); await set('#fx-block-distance', 100); await set('#fx-block-angle', 0); assert.ok((await at(620, 500))[2] > 200 && (await at(690, 500))[2] > 200 && await dark(720, 500) === 0); await page.uncheck('#fx-block'); ok('3D block: solid all the way');
  await page.check('#fx-innerShadow'); await set('#fx-innerShadow-distance', 40); await set('#fx-innerShadow-angle', 0); await set('#fx-innerShadow-size', 4); await set('#fx-innerShadow-opacity', 100); assert.ok((await at(410, 500))[0] < 20 && (await at(560, 500))[0] > 250 && await dark(380, 500) === 0); await page.uncheck('#fx-innerShadow'); await page.check('#fx-innerGlow'); assert.ok((await at(402, 500))[1] > 60 && (await at(500, 500))[1] < 10 && await dark(395, 500) === 0); await page.uncheck('#fx-innerGlow'); ok('inner shadow and inner glow stay inside');

  // Together: the shadow follows the edge around the layer.
  await page.check('#fx-outline'); await set('#fx-outline-size', 20); await set('#fx-outline-colour', '#00ff00'); await page.check('#fx-shadow'); await set('#fx-shadow-size', 0); await set('#fx-shadow-opacity', 100); await set('#fx-shadow-angle', 0); await set('#fx-shadow-distance', 50);
  p = await at(610, 500); assert.ok(p[1] > 250 && p[0] < 5, p.join()); assert.ok(await dark(660, 500) > 250 && await dark(680, 500) === 0); assert.equal((await fx()).length, 2); await shot('together'); assert.equal(await page.locator('.fx-more:visible').count(), 1); ok('several at once');
  const steps = () => page.evaluate(() => window.editor.state().history.length); const n = await steps(); for (const v of [60, 70, 80]) await page.locator('#fx-shadow-distance').fill(String(v)); await page.locator('#fx-shadow-distance').dispatchEvent('change'); assert.ok(await steps() - n <= 3); while (await steps() > n) await undo(); assert.equal((await fx()).find((e) => e.kind === 'shadow').distance, 50);

  // A project keeps them; one from before the list still looks as it did.
  const now = JSON.stringify(await fx()); await page.click('#save'); const [d] = await Promise.all([page.waitForEvent('download'), page.click('#project-save')]); const file = path.join(out, 'fx.rynell'); await d.saveAs(file); await page.keyboard.press('Escape'); await page.setInputFiles('#file', file); await page.waitForFunction(() => window.editor.state().summary?.reopened); assert.equal(JSON.stringify(await fx()), now); assert.ok(await dark(660, 500) > 250); ok('saved in a project');
  await page.evaluate(() => { const l = window.editor.state().layers.at(-1); l.fx = { kind: 'pop', size: 30, colour: '#0000ff' }; window.editor.setSelected([l.id]); }); assert.ok((await at(625, 500))[2] > 250 && (await at(625, 500))[0] < 5 && await dark(635, 500) === 0); await page.waitForTimeout(100); assert.ok(await page.isChecked('#fx-pop')); ok('an effect from an old project');
  await page.click('#merge-all'); await page.waitForFunction(() => !window.editor.state().layers.length); assert.ok((await at(625, 500))[2] > 250); await undo();

  // A text.
  await page.keyboard.press('t'); const v = await page.locator('#view').boundingBox(); await page.mouse.click(v.x + v.width / 2, v.y + v.height * 0.22); await page.fill('#t-string', 'HALO'); await page.click('#t-more'); await page.check('#fx-glow'); await set('#fx-glow-size', 40); await page.check('#fx-shadow'); await page.waitForTimeout(100); assert.equal((await fx()).length, 2); await shot('text'); await page.fill('#t-string', 'STILL'); assert.equal((await fx()).length, 2); ok('on a text, also after changing the words');
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300); await page.locator('#fx-shadow').scrollIntoViewIfNeeded(); const wide = await page.evaluate(() => { const r = document.getElementById('side').getBoundingClientRect().right; return [...document.querySelectorAll('#fx-list *')].every((e) => e.getBoundingClientRect().right <= r + 1); }); assert.ok(wide); await shot('phone');
  assert.deepEqual(problems, []); ok('no errors');
} catch (err) { console.log(problems); await shot('failed').catch(() => {}); throw err; }
await browser.close();
